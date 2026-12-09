/**
 * Quản lý kết nối Server-Sent Events (SSE) theo từng userId và bộ nhớ đệm trạng thái hoạt động
 * để đẩy sự kiện khóa tài khoản ngay lập tức (real-time) tới mọi tab/thiết bị đang đăng nhập.
 */

const HEARTBEAT_INTERVAL_MS = 25 * 1000;
const ACTIVE_CACHE_TTL_MS = 15 * 1000;
const MAX_CONNECTIONS_PER_USER = 10;

// userId (number) -> Set<{ res, heartbeatTimer }>
const clientsByUserId = new Map();

// userId (number) -> { isActive: boolean, checkedAt: number }
const activeStatusCache = new Map();

const normalizeUserId = (userId) => {
  const id = Number(userId);
  return Number.isInteger(id) && id > 0 ? id : null;
};

const setUserActiveState = (userId, isActive) => {
  const id = normalizeUserId(userId);
  if (!id) return;
  activeStatusCache.set(id, {
    isActive: Boolean(isActive),
    checkedAt: Date.now(),
  });
};

/**
 * Trả về true/false nếu cache còn hiệu lực, hoặc null nếu cần kiểm tra lại trong DB.
 * Riêng trạng thái bị khóa (false) được ưu tiên trả về ngay cho đến khi admin mở khóa hoặc quá TTL.
 */
const getCachedUserActiveState = (userId) => {
  const id = normalizeUserId(userId);
  if (!id) return null;
  const entry = activeStatusCache.get(id);
  if (!entry) return null;
  if (Date.now() - entry.checkedAt > ACTIVE_CACHE_TTL_MS) {
    activeStatusCache.delete(id);
    return null;
  }
  return entry.isActive;
};

const removeClient = (id, clientEntry) => {
  if (clientEntry.heartbeatTimer) {
    clearInterval(clientEntry.heartbeatTimer);
    clientEntry.heartbeatTimer = null;
  }
  const set = clientsByUserId.get(id);
  if (!set) return;
  set.delete(clientEntry);
  if (set.size === 0) {
    clientsByUserId.delete(id);
  }
};

const subscribe = (userId, req, res) => {
  const id = normalizeUserId(userId);
  if (!id) {
    return res.status(401).end();
  }

  // Tắt Nagle & buffering proxy (Nginx / Cloudflare / Render) để sự kiện đi ra ngay lập tức
  req.socket?.setNoDelay?.(true);
  req.socket?.setKeepAlive?.(true);

  res.status(200);
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  let set = clientsByUserId.get(id);
  if (!set) {
    set = new Set();
    clientsByUserId.set(id, set);
  }

  // Giới hạn số kết nối đồng thời mỗi user để tránh rò rỉ tài nguyên
  if (set.size >= MAX_CONNECTIONS_PER_USER) {
    const oldest = set.values().next().value;
    if (oldest) {
      removeClient(id, oldest);
      try {
        oldest.res.end();
      } catch {
        // ignore
      }
    }
  }

  const clientEntry = { res, heartbeatTimer: null };
  set.add(clientEntry);

  const safeWrite = (chunk) => {
    try {
      if (!res.writableEnded) {
        res.write(chunk);
      }
    } catch {
      removeClient(id, clientEntry);
    }
  };

  safeWrite(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

  clientEntry.heartbeatTimer = setInterval(() => {
    safeWrite(`: heartbeat ${Date.now()}\n\n`);
  }, HEARTBEAT_INTERVAL_MS);

  const cleanup = () => removeClient(id, clientEntry);
  req.on("close", cleanup);
  res.on("close", cleanup);
  res.on("error", cleanup);
};

const notifyAccountLocked = (
  userId,
  message = "Tài khoản của bạn đã bị quản trị viên khóa. Phiên làm việc hiện tại sẽ bị đăng xuất.",
) => {
  const id = normalizeUserId(userId);
  if (!id) return 0;

  setUserActiveState(id, false);

  const set = clientsByUserId.get(id);
  if (!set || set.size === 0) return 0;

  const payload = JSON.stringify({
    code: "ACCOUNT_LOCKED",
    message,
    lockedAt: new Date().toISOString(),
  });
  const frame = `event: account_locked\ndata: ${payload}\n\n`;

  const snapshot = Array.from(set);
  let delivered = 0;

  for (const clientEntry of snapshot) {
    removeClient(id, clientEntry);
    try {
      if (!clientEntry.res.writableEnded) {
        clientEntry.res.write(frame);
        clientEntry.res.end();
        delivered += 1;
      }
    } catch {
      // ignore closed socket
    }
  }

  return delivered;
};

module.exports = {
  setUserActiveState,
  getCachedUserActiveState,
  subscribe,
  notifyAccountLocked,
};
