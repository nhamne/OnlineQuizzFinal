# Mô Tả Kiến Trúc & Hiện Trạng Bảo Mật — Hệ Thống OnlineQuizz

*(Tổng hợp trực tiếp từ mã nguồn thực tế trong repository)*

---

## 1. Tổng quan Tech Stack & Kiến trúc

### Frontend (`Frontend/`)
- **Framework & Ngôn ngữ:** Vue `3.5.32` (Composition API `<script setup>`), TypeScript `~6.0.0`, build tool Vite `^8.0.8`.
- **Thư viện chính:** Vue Router `^5.0.4`, Pinia `^3.0.4`, Tailwind CSS `^4.3.0`, ApexCharts (`apexcharts` + `vue3-apexcharts`), `@vuepic/vue-datepicker`, `qrcode.vue`.
- **Cách gọi API:** Dùng native `fetch` bọc trong wrapper `Frontend/src/api/http.ts` (`fetchWithAuth`) tự gắn header `Authorization: Bearer <token>`, bật `credentials: 'include'` (để gửi cookie `refreshToken`), và tự gọi `/api/auth/refresh` khi nhận HTTP `401`. URL gốc cấu hình tập trung qua `VITE_API_BASE_URL` tại `Frontend/src/api/config.ts` (fallback `http://localhost:3000`).

### Backend (`Backend/`)
- **Framework & Ngôn ngữ:** Node.js (CommonJS), Express `^5.2.1` (JavaScript).
- **ORM & CSDL:** Prisma ORM (`prisma` + `@prisma/client` `^5.22.0`), hệ quản trị CSDL **PostgreSQL 15** (`onlinequizz_db`, 14 bảng trong `Backend/prisma/schema.prisma`).
- **Kiến trúc phân tầng:** `routes/` → `middlewares/` → `controllers/` → `services/` → `Prisma Client` → `PostgreSQL`.

### Cấu trúc thư mục chính
```text
OnlineQuizz/
├── .github/dependabot.yml          # Quét cập nhật bảo mật dependency hàng tuần
├── SECURITY_POLICY.md              # Chính sách bảo mật & quy trình xử lý sự cố
├── Backend/
│   ├── index.js                    # Entrypoint Express (Helmet, CORS, Rate Limit, WAF, Routes)
│   ├── docker-compose.yml          # PostgreSQL 15 + Adminer (môi trường dev)
│   ├── nodemon.json                # Cấu hình auto-reload dev
│   ├── .env.example                # Mẫu biến môi trường production
│   ├── prisma/schema.prisma        # Schema CSDL (14 models)
│   ├── scripts/                    # backup-db.sh, restore-db.sh
│   ├── uploads/                    # Lưu ảnh avatar/cover tải lên (static /uploads)
│   └── src/
│       ├── config/                 # Khởi tạo PrismaClient (db.js)
│       ├── middlewares/            # auth.middleware.js, security.middleware.js
│       ├── helpers/                # apiError.js, passwordPolicy.js
│       ├── routes/                 # 10 file định tuyến REST API
│       ├── controllers/            # 10 controller xử lý HTTP
│       └── services/               # 15 service nghiệp vụ (auth, exam, student, auditLog, integrityTimeline, knowledgeMap, aiExamParser...)
└── Frontend/
    ├── .env.example                # Mẫu biến môi trường VITE_API_BASE_URL, VITE_GOOGLE_CLIENT_ID
    └── src/
        ├── api/                    # config.ts, http.ts + 11 API clients
        ├── stores/                 # authStore.ts (Pinia)
        ├── router/index.ts         # Vue Router + Auth/RBAC Guard + cross-tab refresh bootstrap
        ├── layouts/                # AuthLayout, AdminLayout, TeacherLayout, StudentLayout
        ├── components/             # custom/ & shared/ (KnowledgeMapView, PasswordStrengthMeter...)
        ├── utils/                  # questionParser.ts, passwordPolicy.ts
        └── views/                  # auth/, admin/, teacher/, student/, shared/
```

---

## 2. Hệ thống Tài khoản, Xác thực (Authentication) & Phân quyền (RBAC)

- **Các vai trò & lưu trữ trong DB:**
  - 3 vai trò: `admin`, `teacher`, `student`, lưu ở cột `users.role` (`VARCHAR(20)`), kèm cờ trạng thái `users.is_active` (`Boolean`, mặc định `true`) để khóa/mở tài khoản.
  - Cổng đăng nhập tách riêng: Học sinh/Giáo viên tại `/auth/login`, Quản trị viên tại `/auth/system-admin/login`.
- **Cơ chế xác thực & token:**
  - **Thuật toán băm mật khẩu:** `bcrypt` (cost factor = `10`).
  - **Access Token:** JWT ký HS256 (`jsonwebtoken`), thời hạn **15 phút**, lưu ở `localStorage` (nếu chọn *Ghi nhớ đăng nhập*) hoặc `sessionStorage` (nếu không chọn), gửi qua header `Authorization: Bearer <token>`.
  - **Refresh Token:** JWT thời hạn **1 ngày** (không ghi nhớ) hoặc **30 ngày** (ghi nhớ), lưu đồng thời ở cột `users.refresh_token` trong DB và trình duyệt dạng **`HttpOnly` Cookie** (`sameSite: 'none'; secure: true` khi `NODE_ENV=production`, `sameSite: 'lax'` ở dev). Hỗ trợ tự cấp lại phiên qua `POST /api/auth/refresh` khi mở tab mới hoặc gặp `401`, và thu hồi token trong DB khi đăng xuất/khóa tài khoản.
  - **Đăng nhập Google & Quên mật khẩu:** Hỗ trợ Google OAuth (`POST /api/auth/google`) và đặt lại mật khẩu qua OTP 6 số hash `bcrypt` lưu in-memory (hiệu lực 10 phút, tối đa 5 lần thử sai).
- **Middleware kiểm tra quyền (RBAC):**
  - Đã áp dụng `Backend/src/middlewares/auth.middleware.js` (`verifyToken` + `requireRole(...)`) cho **toàn bộ** route bảo vệ ở Backend, kết hợp kiểm tra quyền sở hữu tài nguyên (ownership check theo `teacher_id` / `student_id`) ở tầng service và Vue Router guard ở Frontend.
- **2FA/MFA, Chính sách mật khẩu mạnh & Chống Brute-force:**
  - **2FA/MFA (TOTP RFC 6238 — Google Authenticator):** Đã triển khai bằng `otplib` + `qrcode` (lưu `users.two_factor_enabled`, `users.two_factor_secret`). Hỗ trợ bật/tắt bằng mã QR cho **Admin** và tùy chọn cho **Giáo viên**; đăng nhập dùng `tempToken` 5 phút trước khi cấp Access/Refresh Token.
  - **Chính sách mật khẩu 2 bậc** (`Backend/src/helpers/passwordPolicy.js`):
    - `admin`: ≥ 12 ký tự (chữ hoa, chữ thường, chữ số, ký tự đặc biệt).
    - `teacher` / `student`: ≥ 8 ký tự (chữ cái + chữ số), có `PasswordStrengthMeter` trên UI.
  - **Khóa tạm khi đăng nhập sai:** Chưa khóa vĩnh viễn theo từng tài khoản trong DB, nhưng đã có **Rate Limit theo IP** (`authBruteForceLimiter`: chặn **15 phút** sau **15 lần thất bại** trên `/login`, `/login/2fa`, `/forgot-password`, `/reset-password`) và Admin có quyền khóa thủ công (`is_active = false`).

---

## 3. Các luồng nghiệp vụ & API nhạy cảm

### Các nhóm REST API chính (`/api/*`)
| Nhóm API | Prefix | Phân quyền | Các endpoint chính |
| :--- | :--- | :--- | :--- |
| **Xác thực (Auth)** | `/api/auth` | Public (+ Brute-force limiter) | `POST /register`, `/login`, `/login/2fa`, `/google`, `/refresh`, `/logout`, `/forgot-password`, `/reset-password` |
| **Hồ sơ & 2FA cá nhân** | `/api/users` | Đã đăng nhập (`verifyToken`) | `GET/PUT /me`, `PUT /me/media` (upload base64 ảnh), `PUT /me/password`, `GET/POST /me/2fa/{status,setup,enable,disable}` |
| **Lớp học** | `/api/classes` | `teacher` | CRUD lớp (`GET/POST/PUT/DELETE`), xóa học sinh khỏi lớp |
| **Ngân hàng câu hỏi** | `/api/question-bank` | `teacher` | CRUD môn học, chương, câu hỏi (đơn & bulk), bật/tắt chia sẻ, clone từ kho chia sẻ |
| **Đề thi & AI Parse File** | `/api/exams` | `teacher` | CRUD đề thi, tạo từ ngân hàng (`/from-bank`, `/bank-matrix`), `POST /parse-file` (upload base64 PDF/DOCX/TXT/ảnh tối đa 15MB) |
| **Ca thi & Toàn vẹn thi** | `/api/sessions` | `teacher` | CRUD ca thi, theo dõi thí sinh, hành động hàng loạt (`suspend`, `reset_attempt`, `reset_violations`), `GET /:id/integrity`, `/:id/integrity/:participantId` |
| **Thống kê & Năng lực GV** | `/api/teacher` | `teacher` | `GET /dashboard`, `/reports`, `/students/:id/knowledge-map` |
| **Học sinh & Phòng thi** | `/api/student` | `student` | Tham gia lớp (`/classes/join`), bắt đầu thi (`/sessions/:id/start` — không lộ `is_correct`), lưu từng đáp án (`/answer`), đồng bộ nháp (`/sync-answers`), ghi vi phạm/nhật ký (`/violation`, `/integrity-events`), nộp bài (`/submit`), xem kết quả (`/results/:id` — ẩn `correctAnswer` & `isCorrect` khi `show_answers=false`), `/knowledge-map` |
| **Báo cáo & Review câu hỏi** | `/api/reports` | `student`/`teacher`/`admin` | Gửi báo cáo (`POST /`), xem báo cáo đã gửi (`/mine`), GV review & tự chấm lại điểm (`GET/PUT /teacher`), Admin xử lý (`GET/PUT /admin`) |
| **Quản trị & Giám sát** | `/api/admin` | `admin` | `GET /dashboard`, `/users`, `/users/:id`, `PATCH /users/:id/status`, `POST /users/:id/reset-password`, `GET /audit-logs`, `/security/2fa/*` |

### Xử lý dữ liệu đầu vào & kiểm tra điểm rủi ro mã nguồn
- **Thư viện validation:** Hiện validate thủ công bằng JavaScript thuần ở tầng service (chưa dùng schema validator như `zod`/`joi`/`express-validator`).
- **Truy vấn Raw SQL:** **Không có** (`0` lần gọi `$queryRaw` / `$executeRaw` trong toàn bộ `Backend/src` — 100% dùng Prisma ORM tham số hóa).
- **Render HTML động / Thực thi động:** **Không có** (`0` lần dùng `v-html`, `innerHTML`, `dangerouslySetInnerHTML`, `eval()`, `new Function()` trong toàn bộ `Frontend/src` và `Backend/src`).
- **Upload file:** Không dùng `multer`; nhận base64 qua JSON (`express.json({ limit: "25mb" })`), kiểm tra phần mở rộng file và giới hạn kích thước (15MB cho `parse-file`; ảnh avatar/cover lưu ra `Backend/uploads/`).

---

## 4. Hiện trạng các cơ chế bảo mật & giám sát đang có sẵn

- **HTTP Security Headers & CORS:**
  - Đã bật `helmet` (HSTS 1 năm + `includeSubDomains` + `preload`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `CSP`, ẩn `X-Powered-By`).
  - Đã bật `cors` với whitelist đọc từ `process.env.FRONTEND_URL` (phân tách bằng dấu phẩy) và `credentials: true`.
  - Đã bật `app.set("trust proxy", 1)` để lấy đúng IP thực khi đứng sau Reverse Proxy / Cloudflare.
- **Rate Limiting & Application WAF** (`Backend/src/middlewares/security.middleware.js`):
  - `globalApiLimiter`: 240 req / phút / IP trên toàn `/api`.
  - `authBruteForceLimiter`: 15 lần thất bại / 15 phút / IP trên cụm auth nhạy cảm.
  - `wafGuard`: Chặn mẫu XSS (`<script>`, `javascript:`, `onerror=`), SQLi (`UNION SELECT`, `' OR '1'='1`, `; DROP TABLE`), Path Traversal (`../../`), miễn trừ trường nội dung đề thi (`content`, `questions`, `answers`...).
- **Logging & Giám sát:**
  - Chưa cài `winston`/`morgan` (log console mặc định), **nhưng đã có hệ thống Audit Log lưu trực tiếp trong PostgreSQL**:
    - Bảng `audit_logs` + giao diện `/admin/audit-logs` (`Frontend/src/views/admin/AdminAuditLogs.vue`) ghi nhận đăng nhập, đăng nhập sai, 2FA, đổi mật khẩu, thao tác Admin, WAF/Rate-limit chặn kèm IP + tự cảnh báo IP có ≥ 3 sự kiện rủi ro trong 24h.
    - Bảng `exam_integrity_logs` + giao diện `Frontend/src/views/teacher/ExamIntegrityTimeline.vue` theo dõi toàn vẹn phiên thi.
- **Backup, Docker, CI/CD, Env & Tài liệu:**
  - **Backup/Restore DB:** Đã có `Backend/scripts/backup-db.sh` (`pg_dump | gzip`, retention 14 ngày) và `Backend/scripts/restore-db.sh`.
  - **Docker:** Có `Backend/docker-compose.yml` cho dev (PostgreSQL 15 + Adminer); chưa có `Dockerfile` ứng dụng và chưa có cấu hình `Nginx`.
  - **CI/CD & Security Automation:** Có `.github/dependabot.yml`; chưa có GitHub Actions workflow build/test/backup tự động.
  - **Biến môi trường & Chính sách:** Đã có `Backend/.env.example`, `Frontend/.env.example` và `SECURITY_POLICY.md`.

### Điểm cần lưu ý thêm khi triển khai Production (rút ra từ quá trình quét code)
1. **Secret mặc định khi thiếu `.env`:** `Backend/src/middlewares/auth.middleware.js` và `Backend/src/services/auth.service.js` đang có fallback `JWT_SECRET || "123123"` và `JWT_REFRESH_SECRET || "refresh_123123"` — bắt buộc phải đặt biến môi trường mạnh trên server production.
2. **Docker dev credentials:** `Backend/docker-compose.yml` dùng `POSTGRES_PASSWORD: 123` và mở cổng `adminer: 8080` — chỉ dùng nội bộ local, không đem lên server công khai.
3. **Vị trí `@prisma/client` & gói thừa:** `@prisma/client` đang nằm trong `devDependencies` của `Backend/package.json` (nên chuyển sang `dependencies` khi deploy production); `mammoth` ở `Frontend/package.json` hiện không còn được import trong `Frontend/src` (có thể gỡ để thu gọn bề mặt phụ thuộc).

---

## 5. Danh sách các gói / thư viện phụ thuộc

### Backend (`Backend/package.json`)
- **Dependencies:**
  - `express`: `^5.2.1`
  - `bcrypt`: `^6.0.0`
  - `jsonwebtoken`: `^9.0.3`
  - `helmet`: `^8.3.1`
  - `express-rate-limit`: `^8.7.5`
  - `cors`: `^2.8.6`
  - `cookie-parser`: `^1.4.7`
  - `dotenv`: `^18.0.5`
  - `otplib`: `^13.6.0`
  - `qrcode`: `^1.5.4`
  - `pdf-parse`: `^2.4.5`
  - `mammoth`: `^1.13.1`
  - `tesseract.js`: `^7.0.0`
- **DevDependencies:**
  - `@prisma/client`: `^5.22.0`
  - `prisma`: `^5.22.0`
  - `nodemon`: `^3.1.14`
  - `@types/bcrypt`: `^6.0.0`
  - `@types/jsonwebtoken`: `^9.0.10`

### Frontend (`Frontend/package.json`)
- **Dependencies:**
  - `vue`: `^3.5.32`
  - `vue-router`: `^5.0.4`
  - `pinia`: `^3.0.4`
  - `apexcharts`: `^5.16.0`
  - `vue3-apexcharts`: `^1.11.1`
  - `@vuepic/vue-datepicker`: `^14.0.0`
  - `qrcode.vue`: `^3.11.0`
  - `tailwind-merge`: `^3.6.0`
  - `mammoth`: `^1.13.0` *(không còn dùng ở Frontend sau khi chuyển sang Backend)*
- **DevDependencies:**
  - `vite`: `^8.0.8`
  - `@vitejs/plugin-vue`: `^6.0.6`
  - `typescript`: `~6.0.0`
  - `vue-tsc`: `^3.2.6`
  - `tailwindcss`: `^4.3.0`
  - `@tailwindcss/vite`: `^4.3.0`
  - `sass-embedded`: `^1.100.0`
  - `prettier`: `3.8.3`
  - `npm-run-all2`: `^8.0.4`
  - `vite-plugin-vue-devtools`: `^8.1.1`
  - `@tsconfig/node24`: `^24.0.4`
  - `@types/node`: `^24.12.2`
  - `@vue/tsconfig`: `^0.9.1`
