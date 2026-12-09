-- Migration: Bảo vệ tài khoản Admin (password_changed_at, password_histories) & lưu ảnh Base64 bền vững (avatar_url, cover_url -> TEXT)

-- 1. Thêm cột password_changed_at vào bảng users
ALTER TABLE "users"
ADD COLUMN IF NOT EXISTS "password_changed_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Khởi tạo password_changed_at theo created_at cho tài khoản cũ (nếu có)
UPDATE "users"
SET "password_changed_at" = COALESCE("created_at", CURRENT_TIMESTAMP)
WHERE "password_changed_at" IS NULL;

-- 2. Mở rộng cột avatar_url và cover_url sang TEXT để lưu Base64 Data URL (<= 500KB) bền vững trên PaaS
ALTER TABLE "users"
ALTER COLUMN "avatar_url" TYPE TEXT,
ALTER COLUMN "cover_url" TYPE TEXT;

-- 3. Tạo bảng password_histories lưu tối đa 5 mật khẩu gần nhất nhằm chống tái sử dụng mật khẩu
CREATE TABLE IF NOT EXISTS "password_histories" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_histories_pkey" PRIMARY KEY ("id")
);

-- Index tối ưu truy vấn lịch sử mật khẩu theo user
CREATE INDEX IF NOT EXISTS "password_histories_user_id_created_at_idx"
ON "password_histories"("user_id", "created_at");

-- Khóa ngoại liên kết users (chỉ thêm nếu chưa tồn tại)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'password_histories_user_id_fkey'
    ) THEN
        ALTER TABLE "password_histories"
        ADD CONSTRAINT "password_histories_user_id_fkey"
        FOREIGN KEY ("user_id") REFERENCES "users"("id")
        ON DELETE CASCADE ON UPDATE NO ACTION;
    END IF;
END $$;
