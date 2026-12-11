/**
 * Cloudflare Worker Cron Trigger — Kích hoạt chính xác backup PostgreSQL lúc 02:00 sáng giờ Việt Nam (19:00 UTC).
 *
 * Cấu hình trên Cloudflare Dashboard (Workers & Pages -> Create Worker -> dán file này):
 * 1. Settings -> Variables and Secrets -> Add Secret:
 *    - GITHUB_BACKUP_TOKEN: Fine-grained GitHub PAT (chỉ cấp quyền Actions: Read and write cho repo nhamne/OnlineQuizzFinal)
 * 2. Settings -> Trigger Events -> Cron Triggers -> Add Cron Trigger:
 *    - Cron expression: 0 19 * * *   (19:00 UTC = 02:00 sáng GMT+7 hằng ngày)
 *
 * Lưu ý bảo mật: Không mở HTTP fetch trigger công khai (trả 404) để người ngoài không thể tự ý kích hoạt backup.
 */

const GITHUB_OWNER = "nhamne";
const GITHUB_REPO = "OnlineQuizzFinal";
const WORKFLOW_FILE = "db-backup.yml";

export default {
  async fetch() {
    return new Response("Not Found", { status: 404 });
  },

  async scheduled(controller, env) {
    const token = String(env.GITHUB_BACKUP_TOKEN || "").trim();
    if (!token) {
      throw new Error("Thiếu Secret GITHUB_BACKUP_TOKEN trên Cloudflare Worker");
    }

    const url = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/actions/workflows/${WORKFLOW_FILE}/dispatches`;
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
        "User-Agent": "onlinequizz-cloudflare-backup-cron",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      body: JSON.stringify({
        ref: "main",
        inputs: {
          trigger_source: `cloudflare-cron-02h-ict (${controller.cron || "0 19 * * *"})`,
        },
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      throw new Error(
        `Không thể kích hoạt GitHub Actions backup (HTTP ${response.status}): ${errText}`,
      );
    }

    console.log(
      `[OnlineQuizz Backup Cron] Đã kích hoạt thành công ${WORKFLOW_FILE} lúc ${new Date().toISOString()}`,
    );
  },
};
