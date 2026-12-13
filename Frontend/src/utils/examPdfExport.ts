export interface PrintableOption {
  id: string
  content: string
}

export interface PrintableQuestion {
  id: number
  questionNumber: number
  score: string | number
  difficulty?: string
  chapter?: string
  content: string
  options: PrintableOption[]
  correctAnswer: string
}

export interface PrintableVariant {
  id: number
  code: string
  questionIds: number[]
}

export type ExamPdfScope = 'all_variants' | 'current_variant' | 'pool'

export interface ExportExamPdfOptions {
  examCode: string
  examName: string
  subjectName: string
  durationText: string
  createdAt?: string
  totalScore: number
  questions: PrintableQuestion[]
  variants: PrintableVariant[]
  scope: ExamPdfScope
  activeVariantId?: number | null
  showCorrectAnswers: boolean
  includeAnswerKeyTable: boolean
}

const escapeHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

const formatTextWithBreaks = (value: unknown): string => escapeHtml(value).replace(/\r?\n/g, '<br />')

interface ExamSection {
  sectionTitle: string
  variantCodeLabel: string
  shortCode: string
  questions: PrintableQuestion[]
}

const buildOrderedQuestions = (
  questionMap: Map<number, PrintableQuestion>,
  ids: number[],
): PrintableQuestion[] =>
  ids
    .map((id) => questionMap.get(id))
    .filter((q): q is PrintableQuestion => Boolean(q))
    .map((q, idx) => ({
      ...q,
      questionNumber: idx + 1,
    }))

const buildSections = (opts: ExportExamPdfOptions): ExamSection[] => {
  const qMap = new Map(opts.questions.map((q) => [q.id, q]))
  const hasVariants = opts.variants.length > 1

  if (!hasVariants) {
    return [
      {
        sectionTitle: opts.examName,
        variantCodeLabel: `Mã đề: ${opts.examCode}`,
        shortCode: opts.examCode,
        questions: opts.questions.map((q, idx) => ({ ...q, questionNumber: idx + 1 })),
      },
    ]
  }

  if (opts.scope === 'current_variant') {
    const target =
      opts.variants.find((v) => v.id === opts.activeVariantId) || opts.variants[0]
    if (target) {
      return [
        {
          sectionTitle: opts.examName,
          variantCodeLabel: `Mã đề: ${target.code}`,
          shortCode: `Mã ${target.code}`,
          questions: buildOrderedQuestions(qMap, target.questionIds),
        },
      ]
    }
  }

  if (opts.scope === 'pool') {
    return [
      {
        sectionTitle: `${opts.examName} (Toàn bộ kho câu hỏi gốc)`,
        variantCodeLabel: `Bộ đề: ${opts.examCode}`,
        shortCode: 'Kho gốc',
        questions: opts.questions.map((q, idx) => ({ ...q, questionNumber: idx + 1 })),
      },
    ]
  }

  // Mặc định với bộ nhiều mã đề: xuất toàn bộ tất cả các mã đề (mỗi mã 1 section, tự sang trang mới)
  return opts.variants.map((v) => ({
    sectionTitle: opts.examName,
    variantCodeLabel: `Mã đề: ${v.code}`,
    shortCode: `Mã ${v.code}`,
    questions: buildOrderedQuestions(qMap, v.questionIds),
  }))
}

const renderExamSectionHtml = (
  section: ExamSection,
  opts: ExportExamPdfOptions,
  sectionIndex: number,
): string => {
  const sectionScore = section.questions.reduce(
    (sum, q) => sum + (Number.parseFloat(String(q.score)) || 0),
    0,
  )
  const displayScore =
    sectionScore > 0
      ? Number.isInteger(sectionScore)
        ? sectionScore
        : Number(sectionScore.toFixed(2))
      : opts.totalScore

  const studentInfoStrip = !opts.showCorrectAnswers
    ? `
      <div class="student-info">
        <div><strong>Họ và tên:</strong> ........................................................</div>
        <div><strong>Lớp:</strong> ............................</div>
        <div><strong>SBD / Mã SV:</strong> ......................</div>
      </div>
    `
    : ''

  const questionsHtml = section.questions
    .map((q) => {
      const metaBits: string[] = []
      const parsedScore = Number.parseFloat(String(q.score))
      if (Number.isFinite(parsedScore) && parsedScore > 0) {
        metaBits.push(`${parsedScore} điểm`)
      }
      if (opts.showCorrectAnswers && q.difficulty) {
        metaBits.push(q.difficulty)
      }
      if (opts.showCorrectAnswers && q.chapter) {
        metaBits.push(q.chapter)
      }
      const metaHtml =
        metaBits.length > 0
          ? `<span class="q-meta">(${escapeHtml(metaBits.join(' • '))})</span>`
          : ''

      const optionsHtml = q.options
        .map((opt) => {
          const isCorrect = opts.showCorrectAnswers && q.correctAnswer === opt.id
          return `
            <div class="opt ${isCorrect ? 'opt-correct' : ''}">
              <span class="opt-letter">${escapeHtml(opt.id)}.</span>
              <span class="opt-text">${formatTextWithBreaks(opt.content)}</span>
              ${isCorrect ? '<span class="opt-check">✓</span>' : ''}
            </div>
          `
        })
        .join('')

      return `
        <div class="question-item">
          <div class="q-header">
            <span class="q-num">Câu ${q.questionNumber}:</span>
            <span class="q-content">${formatTextWithBreaks(q.content)}</span>
            ${metaHtml}
          </div>
          <div class="options-grid">
            ${optionsHtml}
          </div>
        </div>
      `
    })
    .join('')

  return `
    <section class="exam-section ${sectionIndex > 0 ? 'page-break' : ''}">
      <header class="exam-header">
        <div class="header-left">
          <div class="system-name">HỆ THỐNG THI TRẮC NGHIỆM TRỰC TUYẾN ONLINEQUIZZ</div>
          <div class="exam-title">${escapeHtml(section.sectionTitle)}</div>
          <div class="exam-meta">
            <span><strong>Môn học:</strong> ${escapeHtml(opts.subjectName || 'Chung')}</span>
            <span>•</span>
            <span><strong>Thời gian:</strong> ${escapeHtml(opts.durationText)}</span>
            <span>•</span>
            <span><strong>Số câu:</strong> ${section.questions.length} câu</span>
            <span>•</span>
            <span><strong>Thang điểm:</strong> ${displayScore} điểm</span>
          </div>
        </div>
        <div class="header-right">
          <div class="variant-box">${escapeHtml(section.variantCodeLabel)}</div>
          ${opts.showCorrectAnswers ? '<div class="mode-tag">BẢN GIÁO VIÊN (CÓ ĐÁP ÁN)</div>' : '<div class="mode-tag student">ĐỀ THI CHÍNH THỨC</div>'}
        </div>
      </header>
      ${studentInfoStrip}
      <div class="questions-list">
        ${questionsHtml}
      </div>
      <footer class="exam-footer">
        --- HẾT (${escapeHtml(section.variantCodeLabel)}) ---
      </footer>
    </section>
  `
}

const renderAnswerKeyHtml = (sections: ExamSection[], opts: ExportExamPdfOptions): string => {
  if (!opts.includeAnswerKeyTable || sections.length === 0) return ''

  // Nếu chỉ có 1 đề/1 mã -> in bảng đáp án dạng lưới nhiều cột (10 câu/hàng) cực gọn
  if (sections.length === 1) {
    const sec = sections[0]!
    const cellsHtml = sec.questions
      .map(
        (q) => `
          <div class="ak-cell">
            <span class="ak-q">Câu ${q.questionNumber}</span>
            <span class="ak-a">${escapeHtml(q.correctAnswer || '-')}</span>
          </div>
        `,
      )
      .join('')

    return `
      <section class="answer-key-section page-break">
        <div class="ak-title">BẢNG ĐÁP ÁN — ${escapeHtml(opts.examName)} (${escapeHtml(sec.variantCodeLabel)})</div>
        <div class="ak-grid">
          ${cellsHtml}
        </div>
      </section>
    `
  }

  // Nếu nhiều mã đề -> chia nhóm tối đa 10 mã đề mỗi bảng để không bị tràn ngang khổ A4
  const maxRows = Math.max(...sections.map((s) => s.questions.length))
  const CHUNK_SIZE = 10
  const tables: string[] = []

  for (let start = 0; start < sections.length; start += CHUNK_SIZE) {
    const chunk = sections.slice(start, start + CHUNK_SIZE)
    const headers = chunk.map((s) => `<th>${escapeHtml(s.shortCode)}</th>`).join('')
    const rows: string[] = []
    for (let r = 0; r < maxRows; r++) {
      const cols = chunk
        .map((s) => `<td>${escapeHtml(s.questions[r]?.correctAnswer || '-')}</td>`)
        .join('')
      rows.push(`<tr><td class="row-num">Câu ${r + 1}</td>${cols}</tr>`)
    }
    tables.push(`
      <table class="ak-matrix">
        <thead>
          <tr>
            <th class="row-num">Câu</th>
            ${headers}
          </tr>
        </thead>
        <tbody>
          ${rows.join('')}
        </tbody>
      </table>
    `)
  }

  return `
    <section class="answer-key-section page-break">
      <div class="ak-title">BẢNG ĐÁP ÁN TỔNG HỢP — ${escapeHtml(opts.examName)} (${sections.length} mã đề)</div>
      <div class="ak-subtitle">Môn: ${escapeHtml(opts.subjectName || 'Chung')} • Mã bộ đề: ${escapeHtml(opts.examCode)}</div>
      ${tables.join('<div class="table-gap"></div>')}
    </section>
  `
}

const buildPrintableDocumentHtml = (opts: ExportExamPdfOptions): string => {
  const sections = buildSections(opts)
  const sectionsHtml = sections
    .map((sec, idx) => renderExamSectionHtml(sec, opts, idx))
    .join('')
  const answerKeyHtml = renderAnswerKeyHtml(sections, opts)

  const docTitle =
    sections.length > 1
      ? `${opts.examName} (${sections.length} mã đề)`
      : `${opts.examName} - ${sections[0]?.shortCode || opts.examCode}`

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(docTitle)}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 14mm 14mm 16mm 14mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #0f172a;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      font-size: 12.5px;
      line-height: 1.5;
    }
    .page-break {
      page-break-before: always;
      break-before: page;
    }
    .exam-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 14px;
      padding-bottom: 10px;
      margin-bottom: 12px;
      border-bottom: 2px solid #0f172a;
    }
    .header-left {
      flex: 1;
      min-width: 0;
    }
    .system-name {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.6px;
      color: #475569;
      margin-bottom: 4px;
    }
    .exam-title {
      font-size: 18px;
      font-weight: 800;
      color: #0f172a;
      line-height: 1.25;
      margin-bottom: 6px;
    }
    .exam-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      font-size: 11.5px;
      color: #334155;
    }
    .header-right {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 5px;
      flex-shrink: 0;
    }
    .variant-box {
      border: 2px solid #0f172a;
      border-radius: 6px;
      padding: 5px 12px;
      font-size: 13px;
      font-weight: 800;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      background: #f8fafc;
      white-space: nowrap;
    }
    .mode-tag {
      font-size: 9.5px;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 4px;
      background: #ecfdf5;
      color: #047857;
      border: 1px solid #a7f3d0;
      white-space: nowrap;
    }
    .mode-tag.student {
      background: #f1f5f9;
      color: #334155;
      border-color: #cbd5e1;
    }
    .student-info {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 10px;
      padding: 8px 12px;
      margin-bottom: 14px;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      background: #f8fafc;
      font-size: 12px;
    }
    .questions-list {
      display: flex;
      flex-direction: column;
      gap: 11px;
    }
    .question-item {
      break-inside: avoid;
      page-break-inside: avoid;
      padding: 8px 10px;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
    }
    .q-header {
      margin-bottom: 6px;
      font-size: 12.5px;
      color: #0f172a;
    }
    .q-num {
      font-weight: 800;
      color: #0f172a;
      margin-right: 4px;
    }
    .q-content {
      font-weight: 600;
    }
    .q-meta {
      margin-left: 6px;
      font-size: 11px;
      color: #64748b;
      font-weight: 400;
    }
    .options-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 5px 14px;
      margin-top: 4px;
    }
    .opt {
      display: flex;
      align-items: flex-start;
      gap: 5px;
      padding: 3px 6px;
      border-radius: 4px;
      font-size: 12px;
      color: #1e293b;
    }
    .opt-correct {
      background: #ecfdf5;
      border: 1px solid #10b981;
      color: #065f46;
      font-weight: 700;
    }
    .opt-letter {
      font-weight: 700;
      flex-shrink: 0;
    }
    .opt-text {
      flex: 1;
      min-width: 0;
    }
    .opt-check {
      font-weight: 800;
      color: #059669;
      flex-shrink: 0;
    }
    .exam-footer {
      margin-top: 16px;
      text-align: center;
      font-weight: 700;
      font-size: 12px;
      color: #475569;
      letter-spacing: 0.5px;
    }
    .ak-title {
      font-size: 16px;
      font-weight: 800;
      text-align: center;
      margin-bottom: 4px;
    }
    .ak-subtitle {
      font-size: 12px;
      color: #475569;
      text-align: center;
      margin-bottom: 12px;
    }
    .ak-grid {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 6px;
      margin-top: 10px;
    }
    .ak-cell {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 5px 9px;
      border: 1px solid #cbd5e1;
      border-radius: 5px;
      font-size: 12px;
    }
    .ak-q {
      color: #475569;
      font-weight: 600;
    }
    .ak-a {
      font-weight: 800;
      color: #047857;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }
    .ak-matrix {
      width: 100%;
      border-collapse: collapse;
      font-size: 11.5px;
      text-align: center;
    }
    .ak-matrix th,
    .ak-matrix td {
      border: 1px solid #cbd5e1;
      padding: 4px 6px;
    }
    .ak-matrix thead th {
      background: #f1f5f9;
      font-weight: 800;
      color: #0f172a;
    }
    .ak-matrix .row-num {
      font-weight: 700;
      background: #f8fafc;
      width: 68px;
    }
    .ak-matrix tbody td:not(.row-num) {
      font-weight: 700;
      color: #047857;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }
    .table-gap {
      height: 16px;
    }
  </style>
</head>
<body>
  ${sectionsHtml}
  ${answerKeyHtml}
</body>
</html>`
}

/**
 * In / Xuất PDF đề thi qua iframe ẩn sạch sẽ (không bị cắt 1/1 trang bởi overflow-y-auto
 * và không dính thanh điều hướng hay sidebar của giao diện web).
 */
export const exportExamToPdf = (opts: ExportExamPdfOptions): boolean => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false
  const html = buildPrintableDocumentHtml(opts)

  const iframe = document.createElement('iframe')
  iframe.setAttribute('aria-hidden', 'true')
  iframe.style.position = 'fixed'
  iframe.style.right = '0'
  iframe.style.bottom = '0'
  iframe.style.width = '0'
  iframe.style.height = '0'
  iframe.style.border = '0'
  iframe.style.visibility = 'hidden'
  document.body.appendChild(iframe)

  const doc = iframe.contentWindow?.document
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe)
    return false
  }

  doc.open()
  doc.write(html)
  doc.close()

  let cleaned = false
  const cleanup = () => {
    if (cleaned) return
    cleaned = true
    setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe)
      }
    }, 300)
  }

  const triggerPrint = () => {
    try {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.addEventListener('afterprint', cleanup, { once: true })
      iframe.contentWindow?.print()
    } catch {
      cleanup()
    }
    // Dự phòng dọn iframe nếu trình duyệt không phát sự kiện afterprint
    setTimeout(cleanup, 60_000)
  }

  setTimeout(triggerPrint, 120)
  return true
}
