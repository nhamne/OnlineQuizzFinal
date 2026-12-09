# Báo cáo Đánh giá Phản biện & Đề xuất Bảo mật Trước Deploy — OnlineQuizz

- **Tên miền triển khai mục tiêu:** `https://nguyenthithuynham.id.vn`
- **Phạm vi rà soát:** Toàn bộ mã nguồn Backend (`Express + Prisma + PostgreSQL`), Frontend (`Vue 3 + TypeScript + Vite`), script vận hành & tài liệu bảo mật hiện có.
- **Mục tiêu đối chiếu:** 10 yêu cầu bảo mật đồ án (HTTPS, Chính sách bảo mật, Cập nhật thư viện, Bảo mật web cơ bản, WAF, DDoS, Bảo vệ tài khoản quản trị, Phân quyền & Audit, Backup/Restore, Giám sát liên tục).
- **Trạng thái rà soát:** Chỉ đọc (Read-only) — chưa chỉnh sửa mã nguồn, gói thư viện hoặc cơ sở dữ liệu.

---

## 1. Bảng tổng hợp đánh giá 8 hạng mục

| STT | Hạng mục | Hiện trạng thực tế trong code | Đánh giá mức cần thiết | Lý do & Đề xuất tối giản nhất | File sẽ tác động | Rủi ro ảnh hưởng tính năng cũ |
| :-: | --- | --- | :---: | --- | --- | :---: |
| 1 | **Chuẩn hóa Production & Secret** | • Còn fallback secret yếu cứng `"123123"` và `"refresh_123123"` tại `Backend/src/middlewares/auth.middleware.js` (dòng 3) và `Backend/src/services/auth.service.js` (dòng 9–10).<br>• `trust proxy` đang cố định `1` (`Backend/index.js`, dòng 23).<br>• `CORS` đọc `FRONTEND_URL` tách dấu phẩy; cookie refresh token đã bật `HttpOnly`, `Secure`, `SameSite=none` ở production (`Backend/src/controllers/auth.controller.js`, dòng 5–18) — đã ổn.<br>• Ảnh avatar/cover lưu cục bộ tại `Backend/uploads/users/` (`Backend/src/services/user.service.js`, dòng 8) sẽ **mất file sau mỗi lần PaaS (Render Free) restart/redeploy**. | **Bắt buộc** | • **Fail-fast secret**: ở `NODE_ENV=production`, bắt buộc báo lỗi dừng khởi động khi thiếu `JWT_SECRET`/`JWT_REFRESH_SECRET` hoặc độ dài `< 32` ký tự.<br>• Cho phép cấu hình `TRUST_PROXY_HOPS` qua biến môi trường (Cloudflare + Render là 2 lớp proxy → cần đặt `2` để `req.ip` và Rate Limit nhận đúng IP người dùng).<br>• Ảnh avatar/cover: nếu deploy Render Free không có Persistent Disk, đổi sang lưu ảnh nén Base64 Data URL (≤ 500KB) hoặc Cloudinary/Supabase Storage; nếu dùng VPS có ổ cứng thật thì giữ nguyên. | `Backend/src/middlewares/auth.middleware.js`<br>`Backend/src/services/auth.service.js`<br>`Backend/index.js`<br>`Backend/src/services/user.service.js` *(nếu đổi lưu ảnh)* | **Thấp** *(riêng đổi cơ chế lưu ảnh: TB)* |
| 2 | **Gói phụ thuộc & Bề mặt tấn công** | • **Lỗi chặn deploy**: `@prisma/client` đang nằm nhầm trong `devDependencies` (`Backend/package.json`, dòng 28–35), và `postinstall` chưa chạy `prisma generate`.<br>• `Frontend/package.json` (dòng 17) dư gói `mammoth` (`^1.13.0`) không import ở bất kỳ file nào.<br>• Backend hiện có cảnh báo lỗ hổng từ `npm audit` (3 moderate, 1 high). | **Bắt buộc** | • Chuyển `@prisma/client` sang `dependencies` và cập nhật `postinstall` thành `"prisma generate"` để server không crash khi build production trên Render/Railway.<br>• Gỡ `mammoth` khỏi Frontend để giảm kích thước & bề mặt tấn công.<br>• Chạy `npm audit` và chỉ nâng cấp bản vá không breaking (`npm audit fix`, tránh `--force` gây hỏng Prisma/Vite). | `Backend/package.json`<br>`Frontend/package.json`<br>`package-lock.json` | **Thấp** |
| 3 | **Xác thực đầu vào (Input Validation) & Upload** | • Các service đã validate thủ công khá đầy đủ kiểu dữ liệu, độ dài và quy tắc nghiệp vụ.<br>• **Lỗ hổng DoS RAM**: `Backend/index.js` (dòng 52) áp dụng `express.json({ limit: "25mb" })` **toàn cục cho mọi route**.<br>• **Lỗ hổng giả mạo file**: `user.service.js` (dòng 9–15) chỉ tin chuỗi `data:image/...` từ client; `aiExamParser.service.js` chỉ kiểm tra đuôi tên file (`.pdf`, `.docx`, `.png`...) chứ chưa kiểm tra **magic bytes** thật của buffer. | • Vá giới hạn JSON & Magic bytes: **Bắt buộc**<br>• Cài thêm `zod` toàn dự án: **Không cần thiết** | • **Không cần cài `zod`**: viết lại schema cho ~40 endpoint sẽ phình code và dễ làm lệch format error đang khớp với Frontend.<br>• **Đề xuất tối giản**: hạ global `express.json({ limit: "1mb" })` và chỉ cấp limit lớn (`15mb`/`20mb`) riêng cho 2 route upload (`POST /api/exams/parse-file` và `PUT /api/users/me/media`). Thêm 1 hàm helper ~25 dòng kiểm tra magic bytes thật (JPEG `FF D8 FF`, PNG `89 50 4E 47`, PDF `%PDF`, DOCX `PK\x03\x04`, WebP, GIF). | `Backend/index.js`<br>`Backend/src/routes/exam.route.js`<br>`Backend/src/routes/user.routes.js`<br>`Backend/src/services/user.service.js`<br>`Backend/src/services/aiExamParser.service.js` | **Thấp** |
| 4 | **Bảo vệ tài khoản Admin (Mật khẩu >12 ký tự, không tái sử dụng, 90 ngày, bắt buộc 2FA)** | • Đã có: Mật khẩu Admin ≥ 12 ký tự đủ 4 nhóm ký tự (`Backend/src/helpers/passwordPolicy.js`), có TOTP 2FA QR cho Admin & Giáo viên.<br>• Còn thiếu so với Slide 7:<br>  1. Chưa chặn tái sử dụng mật khẩu cũ (kể cả đặt lại đúng mật khẩu hiện tại trong `changePassword`).<br>  2. Chưa lưu `password_changed_at` để nhắc đổi sau 90 ngày.<br>  3. Admin chưa bật 2FA vẫn đăng nhập thẳng vào `/admin/dashboard`. | **Nên làm để ăn điểm A+** | • Thêm cột `password_changed_at` vào `users` và bảng nhỏ `password_histories` (lưu tối đa 5 hash gần nhất) để chặn tái sử dụng mật khẩu cũ + trả cờ `passwordExpiredWarning` (khi > 90 ngày) hiện banner nhắc trên trang Admin.<br>• **Phản biện về bắt buộc 2FA**: Không nên khóa cứng login ngay nếu Admin chưa bật 2FA (rủi ro hôm bảo vệ đồ án bị kẹt nếu quên/mất app Authenticator). Thay vào đó: thêm banner cảnh báo đỏ yêu cầu thiết lập 2FA trên Admin Dashboard + hỗ trợ biến ENV `REQUIRE_ADMIN_2FA=true` (khi bật mới ép chuyển thẳng tới tab cài 2FA). | `Backend/prisma/schema.prisma`<br>`Backend/src/services/user.service.js`<br>`Backend/src/services/auth.service.js`<br>Frontend trang Admin Dashboard / Security | **Trung bình** *(có thay đổi nhẹ DB schema & luồng đổi mật khẩu)* |
| 5 | **Phân quyền (RBAC) & Kiểm tra Ownership** | • Toàn bộ 10/10 file route đã gắn `verifyToken` và `requireRole` đầy đủ; các module Class, Exam, Session, QuestionBank, IntegrityTimeline đều kiểm tra `teacher_id`/`student_id` rất chặt.<br>• **Phát hiện 2 lỗ hổng bảo mật thực tế nghiêm trọng** ở `report.service.js` và `student.service.js` (xem chi tiết ở Mục 2). | **Bắt buộc** | • Vá lỗ hổng **lộ đáp án đúng (`isCorrect`) + IDOR** trong `Backend/src/services/report.service.js`: ẩn `isCorrect` khỏi response của học sinh khi `show_answers` chưa bật và kiểm tra quyền truy cập `sessionId`/`questionId` trước khi cho phép tạo báo cáo.<br>• Chặn thí sinh đã bị đình chỉ (`suspened`/`suspended`) gọi API nộp bài để ghi đè điểm 0 trong `Backend/src/services/student.service.js`. | `Backend/src/services/report.service.js`<br>`Backend/src/services/student.service.js` | **Thấp** |
| 6 | **Tự động hóa Backup đa nơi** | • Đã có script chạy tay/cron cục bộ `Backend/scripts/backup-db.sh` và `Backend/scripts/restore-db.sh` (nén `.sql.gz`, giữ 14 ngày).<br>• Chưa có workflow GitHub Actions lưu bản sao ra ngoài server DB. | **Nên làm để ăn điểm A+** | • Thêm `.github/workflows/db-backup.yml` (chạy lịch hằng ngày + hỗ trợ chạy tay `workflow_dispatch`, lưu GitHub Artifacts 14 ngày) để đáp ứng chiến lược lưu trữ đa nơi (Slide 9) với **0% rủi ro** lên app.<br>• **Cảnh báo phản biện**: Nếu repo GitHub đang để **Public**, tuyệt đối không upload file `.sql.gz` thô (vì ai cũng có thể tải dump DB chứa email/hash mật khẩu). Cần mã hóa file backup bằng `openssl enc -aes-256-cbc` dùng GitHub Secret `BACKUP_ENCRYPTION_KEY` trước khi upload Artifact (hoặc chuyển repo sang Private). | `.github/workflows/db-backup.yml` *(tạo mới)* | **Thấp (0%)** |
| 7 | **Giám sát, Logging & Healthcheck** | • Đã có bảng `audit_logs` lưu các hành động nhạy cảm (đăng nhập, WAF, khóa user, 2FA...).<br>• Chưa có endpoint `GET /api/health` để Render/UptimeRobot/Cloudflare theo dõi uptime.<br>• Chưa có HTTP access log dạng JSON chuẩn hóa (hiện mới dùng `console.log` rời rạc). | • `GET /api/health`: **Bắt buộc**<br>• HTTP JSON logger tối giản: **Nên làm để ăn điểm A+** | • Thêm `GET /api/health` kiểm tra kết nối Prisma DB (`SELECT 1`), trả `{ status, db, uptime, timestamp }` (không lộ secret/stack trace).<br>• Viết middleware ~25 dòng log HTTP JSON (`timestamp, method, path, statusCode, durationMs, ip, userId`), tự động ẩn `password`, `token`, `authorization`, `cookie`, `base64Data` — **không cần cài thêm Winston/ELK**. | `Backend/index.js`<br>`Backend/src/middlewares/requestLogger.middleware.js` *(tạo mới)* | **Thấp** |
| 8 | **Tài liệu Chính sách Bảo mật (`SECURITY_POLICY.md`)** | • `SECURITY_POLICY.md` hiện dài 29 dòng: mới nêu khái quát 2 bậc mật khẩu, liệt kê ngắn 3 vai trò và 4 bước ứng phó sự cố.<br>• Còn thiếu: Bảng Ma trận phân quyền 3 vai trò, Quy trình ứng phó sự cố chuẩn **6 bước**, Chính sách đổi mật khẩu 90 ngày / không tái sử dụng, và Kế hoạch đào tạo nhận thức + Audit định kỳ. | **Nên làm để ăn điểm A+** | • Mở rộng trực tiếp file `SECURITY_POLICY.md` bổ sung đủ 4 phần còn thiếu để bám sát 100% nội dung Slide 2, Slide 7, Slide 8 và Slide 10 khi trình bày báo cáo/hội đồng. | `SECURITY_POLICY.md` | **Thấp (0%)** |

---

## 2. Danh sách chi tiết các lỗ hổng / điểm đáng lưu ý phát hiện thêm ngoài 8 mục

### 2.1. `[NGHIÊM TRỌNG]` Lỗ hổng lộ đáp án đúng của toàn bộ ngân hàng câu hỏi qua API Report (IDOR + Sensitive Data Exposure)
- **Vị trí:** `Backend/src/services/report.service.js` (`formatReport` dòng 53–66; `createReport` & `getMyReports` dòng 102–161).
- **Mô tả:** Bất kỳ học sinh nào đã đăng nhập đều có thể gửi `POST /api/reports` kèm `questionId` tùy ý mà không bị kiểm tra quyền tham gia ca thi đó. Response trả về ngay lập tức (và ở `GET /api/reports/mine`) có đầy đủ `question.answers[].isCorrect: true/false`.
- **Tác động:** Học sinh có thể khai thác để đọc đáp án đúng của **mọi câu hỏi trong CSDL**, kể cả đề đang thi, ca thi đã tắt `show_answers`, hoặc câu hỏi riêng tư trong ngân hàng của giáo viên.

### 2.2. `[CAO]` Thí sinh bị đình chỉ thi vẫn có thể nộp bài để ghi đè điểm 0
- **Vị trí:** `Backend/src/services/student.service.js` (`submitParticipantExam`, dòng 894–959).
- **Mô tả:** Hàm chỉ chặn khi `participant.status === "submitted"`, bỏ sót trạng thái `"suspened"` / `"suspended"`.
- **Tác động:** Khi giáo viên đình chỉ thí sinh (`status: "suspened"`, `score: 0`), thí sinh vẫn có thể gọi `POST /api/student/participants/:id/submit` để ghi đè trạng thái thành `"submitted"` và nhận lại điểm chấm tự động.

### 2.3. `[TRUNG BÌNH]` Đổi mật khẩu chưa thu hồi Refresh Token cũ
- **Vị trí:** `Backend/src/services/user.service.js` (`changePassword`, dòng 124–147).
- **Mô tả:** Sau khi đổi mật khẩu thành công, hệ thống không đặt `refresh_token: null` (khác với `resetPassword` trong `auth.service.js` đã làm) và chưa chặn đặt mật khẩu mới trùng mật khẩu hiện tại.
- **Tác động:** Nếu Refresh Token bị đánh cắp trước đó, kẻ tấn công vẫn tiếp tục gia hạn được phiên đăng nhập sau khi nạn nhân đã đổi mật khẩu.

### 2.4. `[TRUNG BÌNH]` Đăng nhập Google bỏ qua 2FA của Giáo viên & thiếu Rate Limit riêng cho `/register`
- **Vị trí:** `Backend/src/services/auth.service.js` (`googleLogin`, dòng 426–447) và `Backend/src/routes/auth.route.js` (dòng 7).
- **Mô tả:**
  - `googleLogin` cấp thẳng `accessToken` và `refreshToken` mà không kiểm tra `user.two_factor_enabled`, khiến Giáo viên đã bật 2FA vẫn có thể bị bỏ qua bước xác thực 2FA nếu đăng nhập qua Google.
  - `POST /api/auth/register` chưa gắn rate limiter riêng (hiện chỉ chịu hạn mức chung 300 req / 15 phút → dễ bị spam tạo tài khoản hàng loạt).

### 2.5. `[LƯU Ý DEPLOY]` Các điểm cần kiểm tra khi triển khai lên `https://nguyenthithuynham.id.vn`
- **Bắt buộc đặt `NODE_ENV=production`:** Nếu thiếu biến này trên server Backend, hàm `forgotPassword` (`Backend/src/services/auth.service.js`, dòng 476) sẽ trả mã `devOtp` đặt lại mật khẩu thẳng ra JSON response. *(Lưu ý: tính năng quên mật khẩu hiện chỉ in OTP ra log server, chưa tích hợp SMTP gửi email thật).*
- **Audit Log còn sót 1 thao tác Admin:** `Backend/src/controllers/report.controller.js` (`resolveAdminReport`, dòng 76–87) chưa ghi log vào bảng `audit_logs` khi Admin xử lý báo cáo hệ thống.
- **File dung lượng lớn & mật khẩu mẫu local:** Thư mục `Backend/` đang có sẵn 2 file OCR `eng.traineddata` (~5.2MB) và `vie.traineddata` (~1.7MB) nên bổ sung `*.traineddata` vào `.gitignore` nếu không muốn commit vào Git; `Backend/docker-compose.yml` dùng mật khẩu mẫu `123456` chỉ dành cho môi trường local, tuyệt đối không dùng trên production.

---

## 3. Đề xuất thứ tự thực hiện theo từng bước nhỏ

### Nhóm A — Bắt buộc làm trước khi deploy (Ưu tiên cao nhất)
1. **Bước 1 — Sửa lỗi build & dọn gói phụ thuộc:**
   - Chuyển `@prisma/client` sang `dependencies` và cập nhật `postinstall` thành `"prisma generate"` trong `Backend/package.json`.
   - Gỡ `mammoth` không sử dụng ở `Frontend/package.json`.
   - Chạy `npm audit fix` (chỉ áp dụng bản vá an toàn, không dùng `--force`).
2. **Bước 2 — Chuẩn hóa Production Secrets, Proxy & Healthcheck:**
   - Bỏ fallback secret yếu khi chạy production (fail-fast nếu thiếu hoặc quá ngắn).
   - Hỗ trợ `TRUST_PROXY_HOPS` qua ENV (đặt `2` khi đi qua Cloudflare + Render).
   - Thêm endpoint `GET /api/health` kiểm tra kết nối DB.
3. **Bước 3 — Vá lỗ hổng RBAC & Logic nghiệp vụ nghiêm trọng:**
   - Vá lỗ hổng lộ `isCorrect` + kiểm tra ownership trong `report.service.js`.
   - Chặn thí sinh bị đình chỉ (`suspened`/`suspended`) gọi API nộp bài trong `student.service.js`.
   - Thu hồi `refresh_token: null` khi đổi mật khẩu (`user.service.js`).
   - Bổ sung kiểm tra 2FA khi Giáo viên đăng nhập Google (`auth.service.js`), gắn rate limiter cho `POST /api/auth/register` và ghi `audit_logs` cho `resolveAdminReport`.
4. **Bước 4 — Chống DoS payload & Giả mạo file upload:**
   - Hạ `express.json` toàn cục xuống `1mb`; chỉ cấp limit lớn riêng cho `POST /api/exams/parse-file` và `PUT /api/users/me/media`.
   - Bổ sung hàm kiểm tra **magic bytes** thật cho ảnh (JPEG/PNG/WebP/GIF), PDF và DOCX.

### Nhóm B — Nên làm để hoàn thiện trọn vẹn 10 yêu cầu (Ăn điểm A+)
5. **Bước 5 — Nâng cấp Bảo vệ tài khoản Admin (Slide 7):**
   - Thêm cột `password_changed_at` và bảng `password_histories` (chặn tái sử dụng 5 mật khẩu gần nhất + cảnh báo mềm sau 90 ngày).
   - Thêm banner nhắc bật 2FA cho Admin trên giao diện quản trị + hỗ trợ cờ ENV `REQUIRE_ADMIN_2FA` để linh hoạt khi bảo vệ đồ án.
6. **Bước 6 — HTTP JSON Access Logger (Slide 10):**
   - Thêm middleware tự viết (~25 dòng) ghi log HTTP dạng JSON, tự động ẩn các trường nhạy cảm (`password`, `token`, `authorization`, `cookie`, `base64Data`).
7. **Bước 7 — Tự động hóa Backup đa nơi (Slide 9):**
   - Tạo `.github/workflows/db-backup.yml` chạy định kỳ hằng ngày + hỗ trợ chạy tay, mã hóa file dump bằng `openssl` với Secret `BACKUP_ENCRYPTION_KEY` trước khi lưu Artifact 14 ngày.
8. **Bước 8 — Hoàn thiện tài liệu `SECURITY_POLICY.md` (Slide 2 & Slide 8):**
   - Bổ sung Bảng Ma trận phân quyền 3 vai trò (Admin / Teacher / Student), Quy trình ứng phó sự cố 6 bước, Chính sách mật khẩu 90 ngày / không tái sử dụng, và Kế hoạch đào tạo nhận thức + Audit định kỳ.

### Tùy chọn riêng (chốt theo hạ tầng deploy thực tế)
9. **Bước 9 — Xử lý lưu ảnh Avatar/Cover trên PaaS:**
   - Chỉ cần thực hiện nếu deploy Backend trên **Render Free** (ổ đĩa tạm) bằng cách lưu ảnh đã nén dạng Base64 trong DB hoặc dùng Cloudinary/Supabase Storage. Nếu deploy trên VPS có ổ đĩa bền vững thì **bỏ qua**.

> **Đề xuất không làm:** Không cài thêm `zod` hay `winston` để tránh phải refactor hàng loạt làm tăng rủi ro ảnh hưởng tới các tính năng đang chạy ổn định.
