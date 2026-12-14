# Chính Sách Bảo Mật Thông Tin & Quy Trình Ứng Phó Sự Cố — OnlineQuizz

- **Hệ thống áp dụng:** Nền tảng Thi Trực Tuyến **OnlineQuizz** (`https://nguyenthithuynham.id.vn`)
- **Phạm vi áp dụng:** Toàn bộ Quản trị viên (`admin`), Giáo viên (`teacher`), Học sinh (`student`), hạ tầng máy chủ Backend/Frontend, cơ sở dữ liệu PostgreSQL và quy trình CI/CD.
- **Mục tiêu cốt lõi (CIA Triad):** Đảm bảo tính **Bảo mật (Confidentiality)**, **Toàn vẹn (Integrity)** và **Sẵn sàng (Availability)** cho dữ liệu tài khoản, ngân hàng câu hỏi, đề thi, bài làm và nhật ký giám sát.

---

## 1. Chính sách Mật khẩu & Bảo vệ Tài khoản

| Tiêu chí | Học sinh (`student`) | Giáo viên (`teacher`) | Quản trị viên (`admin`) |
| --- | --- | --- | --- |
| **Độ dài tối thiểu** | **≥ 12 ký tự** | **≥ 12 ký tự** | **≥ 12 ký tự** |
| **Độ phức tạp bắt buộc** | **Chữ hoa + Chữ thường + Chữ số + Ký tự đặc biệt** | **Chữ hoa + Chữ thường + Chữ số + Ký tự đặc biệt** | **Chữ hoa + Chữ thường + Chữ số + Ký tự đặc biệt** |
| **Chống tái sử dụng mật khẩu** | Không trùng mật khẩu hiện tại và **5 mật khẩu gần nhất** (`password_histories`) | Không trùng mật khẩu hiện tại và **5 mật khẩu gần nhất** (`password_histories`) | **Bắt buộc** không trùng mật khẩu hiện tại và **5 mật khẩu gần nhất** (`password_histories`); nghiêm cấm dùng lại mật khẩu từ dịch vụ bên ngoài |
| **Chu kỳ đổi mật khẩu** | **Định kỳ tối đa 90 ngày/lần** (hệ thống theo dõi `password_changed_at` và tự động hiển thị cảnh báo quá hạn trên thanh thông báo & trang Bảo mật) | **Định kỳ tối đa 90 ngày/lần** (tự động hiển thị cảnh báo quá hạn trên thanh thông báo & trang Bảo mật) | **Định kỳ tối đa 90 ngày/lần** (tự động hiển thị cảnh báo quá hạn trên Dashboard & trang Bảo mật) |
| **Xác thực đa nhân tố (MFA/2FA)** | Không bắt buộc | Tùy chọn bật TOTP (Google Authenticator), áp dụng cho cả đăng nhập thường và Google OAuth | **Bắt buộc kích hoạt TOTP 2FA** (cảnh báo nổi bật khi chưa bật; có thể khóa cứng truy cập bằng `REQUIRE_ADMIN_2FA=true` trên Production) |
| **Cổng đăng nhập** | `/auth/login` | `/auth/login` | Cổng riêng `/auth/system-admin/login` |
| **Thu hồi phiên sau đổi mật khẩu** | Tự động xóa `refresh_token` | Tự động xóa `refresh_token` | Tự động xóa `refresh_token` |

- **Lưu trữ mật khẩu & bí mật nhạy cảm trong CSDL (`Backend/src/helpers/sensitiveCrypto.js`):**
  - Mật khẩu (`users.password`) & lịch sử 5 mật khẩu gần nhất (`password_histories`) được băm 1 chiều bằng `bcrypt` (cost factor 10).
  - `users.refresh_token` được **băm 1 chiều bằng `HMAC-SHA256`** (so sánh `timingSafeEqual` chống timing attack) trước khi lưu vào DB, tránh chiếm phiên nếu lộ bản dump DB.
  - `users.two_factor_secret` được **mã hóa 2 chiều có xác thực bằng `AES-256-GCM`** (IV ngẫu nhiên 12 bytes, Auth Tag 16 bytes, khóa 32-byte dẫn xuất tách biệt bằng `HKDF-SHA256` từ `DATA_ENCRYPTION_KEY`).
- **Quản lý Secret Production:** `JWT_SECRET` và `JWT_REFRESH_SECRET` bắt buộc ≥ 32 ký tự ngẫu nhiên; hỗ trợ biến `DATA_ENCRYPTION_KEY` tách biệt cho mã hóa trường nhạy cảm trong DB; máy chủ tự dừng khởi động (fail-fast) nếu thiếu hoặc yếu ở `NODE_ENV=production`.

---

## 2. Nguyên tắc Tối thiểu Quyền (Least Privilege) & Ma trận Phân quyền RBAC

Hệ thống áp dụng kiểm soát truy cập theo vai trò (`verifyToken` + `requireRole`) kết hợp kiểm tra quyền sở hữu tài nguyên (Ownership Check) ở tầng Service để chống lỗ hổng IDOR/leo thang đặc quyền.

| Tài nguyên / Chức năng | Học sinh (`student`) | Giáo viên (`teacher`) | Quản trị viên (`admin`) |
| --- | :---: | :---: | :---: |
| **Thông tin cá nhân, đổi mật khẩu, ảnh đại diện/ảnh bìa** | Chỉ tài khoản của mình | Chỉ tài khoản của mình | Chỉ tài khoản của mình |
| **Thiết lập / Bật / Tắt 2FA (TOTP)** | Không | Tự quản lý cho mình | Tự quản lý (khóa tắt nếu `REQUIRE_ADMIN_2FA=true`) |
| **Lớp học (`classes`)** | Xem lớp đã tham gia, nhập mã lớp | Tạo/sửa/xóa lớp & quản lý học sinh thuộc lớp mình | Chỉ xem thống kê tổng quan |
| **Ngân hàng câu hỏi (`categories`, `chapters`, `questions`)** | **Cấm truy cập** | CRUD dữ liệu của mình; xem/sao chép câu hỏi đã bật `is_shared` | Gỡ trạng thái `is_shared` khi xử lý báo cáo vi phạm |
| **Đề thi & Parse file AI/DOCX/PDF/OCR (`exams`)** | **Cấm truy cập** | CRUD đề thi & parse file thuộc quyền sở hữu của mình | Chỉ xem thống kê tổng quan |
| **Ca thi & Giám sát toàn vẹn (`exam_sessions`, `exam_integrity_logs`)** | Xem ca thi của lớp mình; làm bài, lưu đáp án, nộp bài (chặn nếu bị đình chỉ) | Tạo/sửa/xóa ca thi của mình; theo dõi timeline, đình chỉ, cho thi lại | Chỉ xem thống kê tổng quan |
| **Kết quả & Đáp án đúng (`is_correct`)** | Xem điểm bài mình; **chỉ thấy `is_correct` khi ca thi bật `show_answers`** | Xem điểm & đáp án các ca thi của mình | Chỉ xem thống kê tổng hợp |
| **Báo cáo lỗi & Thông báo hệ thống** | Gửi báo cáo câu hỏi/đáp án trong ca thi tới Giáo viên (ẩn `is_correct` nếu tắt đáp án); nhận **Thông báo bảo mật / bảo trì trực tiếp từ Admin & Hệ thống** | Xem/xử lý báo cáo câu hỏi từ HS; báo vi phạm học liệu trên Kho chia sẻ; nhận **Thông báo bảo mật / bảo trì trực tiếp từ Admin & Hệ thống** | Kiểm duyệt báo cáo học liệu Kho chia sẻ; **chủ động phát Thông báo hệ thống / Cảnh báo bảo mật** xuống GV & HS (`/admin/announcements`) |
| **Quản trị người dùng (xem, khóa/mở, reset mật khẩu)** | **Cấm truy cập** | **Cấm truy cập** | Toàn quyền (trừ tự khóa tài khoản của chính mình) |
| **Nhật ký bảo mật & Giám sát (`audit_logs`)** | **Cấm truy cập** | **Cấm truy cập** | Toàn quyền xem, lọc và theo dõi cảnh báo IP bất thường |

---

## 3. Các Biện pháp Bảo mật Kỹ thuật đang Triển khai

1. **HTTPS & Mã hóa Truyền tải:** Triển khai SSL/TLS hợp lệ qua Cloudflare/Render, tự động chuyển hướng HTTP → HTTPS, bật **HSTS** (`maxAge: 31536000; includeSubDomains; preload`) và Security Headers qua `helmet`.
2. **Bảo vệ Phiên (Session & Token):** Access Token thời hạn ngắn (`15m`), Refresh Token lưu trong Cookie `HttpOnly`, `Secure`, `SameSite=None` (production), tự thu hồi khi đăng xuất hoặc đổi/đặt lại mật khẩu.
3. **Phòng chống OWASP Top 10 & DoS:**
   - *SQL Injection:* Truy vấn tham số hóa 100% qua Prisma ORM + lớp lọc WAF ứng dụng (`wafGuard`).
   - *XSS & Clickjacking:* Vue auto-escape + HTTP Security Headers (`helmet`) + WAF.
   - *Brute-force, Botnet & DDoS:* Giới hạn tần suất đa tầng (`globalApiLimiter` 240 req/phút, `authBruteForceLimiter` 15 lần sai/15 phút, `registerLimiter` 15 lượt/giờ), khóa tạm theo Email (`accountLockout` — khóa 15 phút sau 5 lần sai bất kể IP), xác minh chống bot bằng **Cloudflare Turnstile CAPTCHA**, kết hợp nhận diện đúng IP thật sau Cloudflare Proxy (`TRUST_PROXY_HOPS`).
   - *Kiểm soát vùng địa lý (Geo-blocking):* Kết hợp Cloudflare WAF Custom Rules (chặn cứng IP ngoài Việt Nam trên toàn bộ hệ thống cho cả Admin, Giáo viên và Học sinh, chỉ miễn trừ `/api/health`) và middleware `geoGuard` ở Backend (`GEO_BLOCK_MODE=all`) đọc `CF-IPCountry` kèm ghi nhật ký `geo_ip_blocked` vào `audit_logs`.
   - *Chống DoS bộ nhớ, Giả mạo tệp upload & Lưu trữ đám mây cách ly (OWASP File Upload):* Giới hạn `express.json` toàn cục `1mb` (chỉ nới riêng cho route upload), kiểm tra **Deep Content Inspection** toàn cấu trúc tệp thay vì chỉ dừng ở Magic Bytes (duyệt ZIP Central Directory bắt buộc đủ OpenXML `[Content_Types].xml`/`_rels/.rels`/`word/document.xml`, chống **ZIP Bomb**, chặn **Macro VBA/ActiveX**, chặn **XXE** & **Remote Template Injection**, chặn `/JavaScript`/`/Launch`/`/XFA` & dữ liệu Polyglot sau `%%EOF` trong PDF), tái mã hóa ảnh sạch (**CDR bằng `sharp`** xóa EXIF & mã ẩn cuối tệp), quét mã độc (**EICAR + heuristic + VirusTotal SHA-256**), và lưu trữ cách ly 2 vùng **`Quarantine → Clean`** trên **Cloud Object Storage (Cloudflare R2 / S3)** bằng tên **UUID ngẫu nhiên** với `Content-Disposition: attachment` trước khi đưa sang Gemini AI (kèm khung chống Prompt Injection).
4. **Giám sát Liên tục:**
   - Endpoint kiểm tra sức khỏe `GET /api/health` kết nối UptimeRobot/Cloudflare Health Check.
   - HTTP Access Log chuẩn hóa 1 dòng JSON ra `stdout` (ẩn hoàn toàn `password`, `token`, `authorization`, `cookie`, `base64Data`).
   - Bảng `audit_logs` ghi lại toàn bộ sự kiện đăng nhập, 2FA, WAF chặn, vượt Rate Limit, khóa tài khoản, xử lý báo cáo và cảnh báo IP bất thường trong 24h.

---

## 4. Kế hoạch Sao lưu & Phục hồi Dữ liệu (Backup & Recovery)

- **Chiến lược lưu trữ đa đám mây (3-2-1 Multi-Cloud Backup):**
  1. **Nơi lưu trữ 1 — Nền tảng CSDL chính:** Automated Backup / Point-in-time Recovery của Cloud PostgreSQL (Neon).
  2. **Nơi lưu trữ 2 — GitHub Artifacts (Tự động 2 lớp 02:00 / dự phòng 02:17 sáng giờ VN):** **Cloudflare Workers Cron Trigger** (`infra/cloudflare-backup-cron/worker.js`, lịch `0 19 * * *` UTC = **`02:00 sáng giờ Việt Nam`**) gọi trực tiếp GitHub Actions API (`workflow_dispatch`, dùng Fine-grained PAT tối thiểu quyền `Actions: Read and write`) để kích hoạt `.github/workflows/db-backup.yml` chạy đúng giờ; đồng thời workflow giữ **lịch dự phòng nội bộ GitHub Actions** (`17 19 * * *` UTC = **`02:17 sáng giờ VN`**) kèm cơ chế tự kiểm tra chống trùng (nếu bản lúc 02:00 đã thành công thì bỏ qua, nếu chưa thì tự chạy để không bao giờ sót ngày nào). Dữ liệu `pg_dump` được nén `gzip -9`, **mã hóa AES-256-CBC (`openssl enc -pbkdf2 -salt`)** bằng khóa bí mật `BACKUP_ENCRYPTION_KEY`, lưu trên GitHub Artifacts trong 14 ngày.
  3. **Nơi lưu trữ 3 — Google Drive cá nhân & Ngoại tuyến:** Ngay sau khi tạo file mã hóa `.sql.gz.enc`, workflow tự động chạy `Backend/scripts/upload-gdrive-backup.js` (sử dụng OAuth 2.0 scope tối thiểu quyền `drive.file`) đẩy bản sao lưu mã hóa lên thư mục Google Drive riêng và tự xoay vòng giữ lại **30 bản mới nhất**. Ngoài ra quản trị viên có thể chạy `Backend/scripts/backup-db.sh` để lưu ngoại tuyến.
- **Kiểm thử khôi phục định kỳ:** Hằng tháng tải bản sao lưu `.sql.gz.enc`, giải mã bằng OpenSSL và chạy `Backend/scripts/restore-db.sh` lên môi trường DB thử nghiệm để xác nhận dữ liệu toàn vẹn, khởi động lại hệ thống và đối chiếu số bản ghi.

---

## 5. Quy trình Ứng phó Sự cố Bảo mật (6 Bước Chuẩn)

Khi phát hiện dấu hiệu tấn công (tăng đột biến log `waf_blocked`/`rate_limit_exceeded`, đăng nhập quản trị trái phép, lộ dữ liệu, gián đoạn dịch vụ hoặc nhận báo cáo từ người dùng), đội vận hành thực hiện nghiêm túc 6 bước sau:

1. **Bước 1 — Phát hiện (Detection):**
   - Theo dõi cảnh báo từ UptimeRobot (`/api/health`), Cloudflare Security Events, trang `/admin/audit-logs` (cảnh báo IP ≥ 3 hành vi bất thường/24h), HTTP JSON Logs và hộp thư **Báo cáo hệ thống**.
   - Xác nhận sự cố là thật (loại trừ cảnh báo giả) và ghi nhận mốc thời gian phát hiện.
2. **Bước 2 — Đánh giá tác động (Assessment & Triage):**
   - Phân loại mức độ nghiêm trọng (**Thấp / Trung bình / Cao / Nghiêm trọng**).
   - Xác định phạm vi ảnh hưởng: tài khoản nào bị xâm nhập (Admin/GV/HS), bảng dữ liệu nào có nguy cơ lộ/sửa đổi, dịch vụ nào đang gián đoạn.
3. **Bước 3 — Cách ly hệ thống (Containment):**
   - *Cách ly nhanh:* Khóa ngay tài khoản nghi bị chiếm quyền tại `/admin/users` (tự động thu hồi phiên), chặn dải IP tấn công hoặc bật chế độ *Under Attack Mode* trên Cloudflare.
   - *Nếu nghi lộ secret/token:* Xoay vòng ngay `JWT_SECRET`, `JWT_REFRESH_SECRET`, `DATABASE_URL` và ép toàn bộ người dùng đăng nhập lại.
   - *Trường hợp nghiêm trọng:* Tạm ngắt route hoặc đưa hệ thống vào chế độ bảo trì để ngăn thiệt hại lan rộng.
4. **Bước 4 — Thu thập bằng chứng (Evidence Collection):**
   - Trích xuất và sao lưu nguyên trạng bản ghi `audit_logs`, HTTP JSON Access Logs trên Render, Cloudflare Firewall Logs, và snapshot CSDL tại thời điểm xảy ra sự cố (bảo toàn mốc thời gian & địa chỉ IP phục vụ điều tra nguyên nhân gốc).
5. **Bước 5 — Khôi phục dữ liệu & Dịch vụ (Eradication & Recovery):**
   - Vá triệt để lỗ hổng nguồn gốc (cập nhật mã nguồn, nâng cấp thư viện theo `npm audit`/Dependabot, bổ sung rule WAF).
   - Nếu dữ liệu bị phá hoại/mã hóa: giải mã bản backup sạch gần nhất và khôi phục bằng `Backend/scripts/restore-db.sh`.
   - Kiểm tra `/api/health`, chạy smoke test các luồng trọng yếu trước khi mở lại dịch vụ công khai và giám sát chặt trong 48–72 giờ tiếp theo.
6. **Bước 6 — Báo cáo & Rút kinh nghiệm (Post-Incident Review):**
   - Lập biên bản sự cố trong vòng 48 giờ sau khi khôi phục: diễn biến theo mốc thời gian, nguyên nhân gốc rễ, thiệt hại thực tế, các biện pháp đã xử lý.
   - Cập nhật quy tắc WAF, bổ sung kiểm thử tự động và điều chỉnh `SECURITY_POLICY.md` để ngăn ngừa tái diễn.

---

## 6. Kế hoạch Đào tạo Nhận thức & Kiểm toán Bảo mật Định kỳ (Audit Plan)

### 6.1. Nâng cao nhận thức người dùng & Quản trị viên
- **Quản trị viên & Giáo viên (định kỳ 6 tháng/lần và khi tiếp nhận tài khoản mới):**
  - Hướng dẫn đặt mật khẩu mạnh duy nhất, kích hoạt và sao lưu mã khôi phục Google Authenticator (2FA), không chia sẻ tài khoản quản trị/giáo viên.
  - Nhận diện email lừa đảo (Phishing), kiểm tra đúng tên miền chính thức `https://nguyenthithuynham.id.vn` trước khi đăng nhập, cẩn trọng khi tải file đề thi từ nguồn bên ngoài.
  - Tập huấn quy trình gửi báo cáo sự cố ngay lập tức khi thấy đăng nhập lạ hoặc gian lận bất thường.
- **Học sinh:** Hiển thị thông điệp nhắc nhở bảo vệ tài khoản, yêu cầu mật khẩu có độ phức tạp cơ bản và quy chế toàn vẹn bài thi trước mỗi ca thi.

### 6.2. Lịch trình Kiểm toán & Rà soát Bảo mật Định kỳ

| Chu kỳ | Hạng mục kiểm tra | Công cụ / Quy trình thực hiện |
| --- | --- | --- |
| **Hằng tuần** | Rà soát lỗ hổng thư viện phụ thuộc & cảnh báo bất thường | GitHub Dependabot (`.github/dependabot.yml`), `npm audit`, kiểm tra mục IP cảnh báo trên `/admin/audit-logs` |
| **Hằng tháng** | Kiểm thử khôi phục bản sao lưu & rà soát tài khoản | Giải mã bản `.sql.gz.enc` mới nhất từ GitHub Artifacts và chạy thử `restore-db.sh` lên DB test; kiểm tra trạng thái 2FA của tài khoản Admin |
| **Hằng quý (90 ngày)** | Đổi mật khẩu quản trị, rà soát phân quyền & quét bảo mật chủ động | Đổi mật khẩu tất cả tài khoản `admin`; rà soát danh sách quyền (thu hồi quyền tài khoản không còn hoạt động); kiểm tra cấu hình HTTPS/Headers bằng **SSL Labs** & **SecurityHeaders.com**; quét lỗ hổng web tự động bằng **OWASP ZAP** |
| **Hằng năm** | Diễn tập ứng phó sự cố & cập nhật Chính sách Bảo mật | Diễn tập giả lập 1 kịch bản sự cố (mất DB hoặc nghi lộ token); rà soát toàn bộ kiến trúc và cập nhật phiên bản mới cho `SECURITY_POLICY.md` |
