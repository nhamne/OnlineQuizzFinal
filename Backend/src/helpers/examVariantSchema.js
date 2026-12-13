const prisma = require("../config/db");

let ensurePromise = null;
let schemaReady = false;

/**
 * Đảm bảo bảng exam_variants và các cột hỗ trợ đa mã đề tồn tại trên PostgreSQL
 * kể cả khi server deploy tự động mà chưa chạy prisma db push thủ công.
 * Dùng câu lệnh DDL tĩnh qua Prisma tagged template (không nhận input người dùng).
 */
const ensureExamVariantsSchema = async () => {
  if (schemaReady) return;
  if (ensurePromise) return ensurePromise;

  ensurePromise = (async () => {
    try {
      await prisma.$executeRaw`
        ALTER TABLE public.exams
        ADD COLUMN IF NOT EXISTS variant_count INT NOT NULL DEFAULT 1
      `;
      await prisma.$executeRaw`
        ALTER TABLE public.exams
        ADD COLUMN IF NOT EXISTS questions_per_variant INT NULL
      `;
      await prisma.$executeRaw`
        CREATE TABLE IF NOT EXISTS public.exam_variants (
          id SERIAL PRIMARY KEY,
          exam_id INT NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
          variant_code VARCHAR(32) NOT NULL,
          question_ids JSONB NOT NULL,
          created_at TIMESTAMP(6) NOT NULL DEFAULT NOW(),
          UNIQUE (exam_id, variant_code)
        )
      `;
      await prisma.$executeRaw`
        CREATE INDEX IF NOT EXISTS idx_exam_variants_exam_id
        ON public.exam_variants (exam_id)
      `;
      await prisma.$executeRaw`
        ALTER TABLE public.exam_participants
        ADD COLUMN IF NOT EXISTS variant_id INT NULL REFERENCES public.exam_variants(id) ON DELETE SET NULL
      `;
      await prisma.$executeRaw`
        ALTER TABLE public.exam_sessions
        ADD COLUMN IF NOT EXISTS answer_view_mode VARCHAR(30) NOT NULL DEFAULT 'never'
      `;
      await prisma.$executeRaw`
        UPDATE public.exam_sessions
        SET answer_view_mode = 'after_submit'
        WHERE show_answers = TRUE AND answer_view_mode = 'never'
      `;
      await prisma.$executeRaw`
        ALTER TABLE public.exams
        ADD COLUMN IF NOT EXISTS archived_at TIMESTAMP(6) NULL
      `;
      await prisma.$executeRaw`
        CREATE INDEX IF NOT EXISTS idx_exams_teacher_archived
        ON public.exams (teacher_id, archived_at)
      `;
      schemaReady = true;
    } catch (err) {
      ensurePromise = null;
      console.warn(
        "[ExamVariants] Không thể tự đồng bộ schema đa mã đề:",
        err?.message || err,
      );
    }
  })();

  return ensurePromise;
};

module.exports = {
  ensureExamVariantsSchema,
};
