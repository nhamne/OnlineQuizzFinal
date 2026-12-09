export interface ParsedAnswer {
  id: string
  text: string
  isCorrect: boolean
}

export interface ParsedQuestion {
  localId: string
  number: number
  level: string
  content: string
  answers: ParsedAnswer[]
  hasExplicitCorrect: boolean
  points?: number
}

export const distributePointsEvenly = <T extends { points?: number }>(
  questions: T[],
  totalScore = 10,
): void => {
  const count = questions.length
  if (count === 0) return
  const validTotal = Number(totalScore) > 0 ? Number(totalScore) : 10
  const totalCents = Math.round(validTotal * 100)
  const baseCents = Math.floor(totalCents / count)
  const remainder = totalCents - baseCents * count

  questions.forEach((q, idx) => {
    q.points = Number(((baseCents + (idx === count - 1 ? remainder : 0)) / 100).toFixed(2))
  })
}

export const calculateTotalPoints = (questions: { points?: number }[]): number => {
  const sum = questions.reduce((acc, q) => acc + (Number(q.points) || 0), 0)
  return Number(sum.toFixed(2))
}

/**
 * Khi giáo viên sửa điểm 1 câu hỏi (editedId), giữ nguyên các câu đã khóa điểm trước đó
 * và tự động chia đều phần điểm còn lại cho các câu chưa sửa để tổng không vượt quá totalScore.
 */
export const rebalanceQuestionPoints = <T extends { localId: string; points?: number }>(
  questions: T[],
  editedId: string,
  lockedIds: Set<string>,
  totalScore = 10,
): void => {
  if (questions.length === 0) return
  const validTotal = Number(totalScore) > 0 ? Number(totalScore) : 10
  const totalCents = Math.round(validTotal * 100)

  const editedQuestion = questions.find((q) => q.localId === editedId)
  if (!editedQuestion) return

  lockedIds.add(editedId)

  // Nếu tất cả các câu đều đã từng sửa tay, mở khóa các câu khác (chỉ giữ câu vừa sửa) để chia lại phần còn lại
  let unlocked = questions.filter((q) => !lockedIds.has(q.localId))
  if (unlocked.length === 0 && questions.length > 1) {
    lockedIds.clear()
    lockedIds.add(editedId)
    unlocked = questions.filter((q) => q.localId !== editedId)
  }

  const otherLockedCents = questions
    .filter((q) => lockedIds.has(q.localId) && q.localId !== editedId)
    .reduce((sum, q) => sum + Math.max(0, Math.round((Number(q.points) || 0) * 100)), 0)

  const maxAllowedCents = Math.max(0, totalCents - otherLockedCents)
  const rawEditedCents = Math.max(0, Math.round((Number(editedQuestion.points) || 0) * 100))
  const clampedEditedCents = Math.min(rawEditedCents, maxAllowedCents)
  editedQuestion.points = Number((clampedEditedCents / 100).toFixed(2))

  if (unlocked.length === 0) return

  const remainingCents = Math.max(0, totalCents - otherLockedCents - clampedEditedCents)
  const baseCents = Math.floor(remainingCents / unlocked.length)
  const remainder = remainingCents - baseCents * unlocked.length

  unlocked.forEach((q, idx) => {
    q.points = Number(((baseCents + (idx === unlocked.length - 1 ? remainder : 0)) / 100).toFixed(2))
  })
}

const scaleCentsProportionally = (items: { cents: number }[], targetCents: number): number[] => {
  if (items.length === 0) return []
  const sum = items.reduce((acc, it) => acc + Math.max(0, it.cents), 0)
  if (sum <= 0) {
    const base = Math.floor(targetCents / items.length)
    const rem = targetCents - base * items.length
    return items.map((_, idx) => base + (idx === items.length - 1 ? rem : 0))
  }

  const raw = items.map((it) => Math.floor((Math.max(0, it.cents) * targetCents) / sum))
  const currentSum = raw.reduce((acc, v) => acc + v, 0)
  let diff = targetCents - currentSum
  for (let i = raw.length - 1; i >= 0 && diff > 0; i--) {
    raw[i]! += 1
    diff -= 1
  }
  return raw
}

/**
 * Cân bằng điểm khi thêm/sửa 1 câu hỏi (targetIndex) trong đề thi đã có điểm tùy chỉnh:
 * - Giữ nguyên điểm các câu đã khóa hoặc có trọng số cao hơn mức trung bình nếu phần còn lại đủ bù.
 * - Chỉ điều chỉnh tỉ lệ các câu còn lại để tổng điểm luôn bằng totalScore (mặc định 10).
 */
export const rebalancePointsPreservingWeights = <T extends { points?: number }>(
  questions: T[],
  targetIndex: number,
  lockedIndices: Set<number> = new Set(),
  totalScore = 10,
): void => {
  if (questions.length === 0) return
  const validTotal = Number(totalScore) > 0 ? Number(totalScore) : 10
  const totalCents = Math.round(validTotal * 100)

  if (targetIndex < 0 || targetIndex >= questions.length) {
    const scaled = scaleCentsProportionally(
      questions.map((q) => ({ cents: Math.max(0, Math.round((Number(q.points) || 0) * 100)) })),
      totalCents,
    )
    questions.forEach((q, idx) => {
      q.points = Number(((scaled[idx] ?? 0) / 100).toFixed(2))
    })
    return
  }

  const targetItem = questions[targetIndex]!
  const targetCents = Math.min(totalCents, Math.max(0, Math.round((Number(targetItem.points) || 0) * 100)))
  targetItem.points = Number((targetCents / 100).toFixed(2))

  const others = questions
    .map((q, idx) => ({
      idx,
      cents: Math.max(0, Math.round((Number(q.points) || 0) * 100)),
    }))
    .filter((o) => o.idx !== targetIndex)

  if (others.length === 0) return

  const remainingCents = Math.max(0, totalCents - targetCents)
  const otherTotalCents = others.reduce((acc, o) => acc + o.cents, 0)
  if (otherTotalCents === remainingCents) return

  const avgOtherCents = otherTotalCents / others.length
  const protectedOthers = others.filter((o) => lockedIndices.has(o.idx) || o.cents > avgOtherCents)
  const adjustableOthers = others.filter((o) => !lockedIndices.has(o.idx) && o.cents <= avgOtherCents)

  const protectedSum = protectedOthers.reduce((acc, o) => acc + o.cents, 0)

  if (adjustableOthers.length > 0 && protectedOthers.length > 0 && remainingCents >= protectedSum) {
    const adjustableTarget = remainingCents - protectedSum
    const scaled = scaleCentsProportionally(adjustableOthers, adjustableTarget)
    adjustableOthers.forEach((o, i) => {
      questions[o.idx]!.points = Number(((scaled[i] ?? 0) / 100).toFixed(2))
    })
    return
  }

  const scaledAll = scaleCentsProportionally(others, remainingCents)
  others.forEach((o, i) => {
    questions[o.idx]!.points = Number(((scaledAll[i] ?? 0) / 100).toFixed(2))
  })
}

export interface ParseResult {
  questions: ParsedQuestion[]
  warnings: string[]
}

const VALID_LEVELS = ['Dễ', 'Trung bình', 'Khó', 'Rất khó']

const normalizeLevel = (raw: string | undefined, fallback: string): string => {
  if (!raw) return fallback
  const found = VALID_LEVELS.find((l) => l.toLowerCase() === raw.trim().toLowerCase())
  return found || fallback
}

const extractAnswerKey = (rawText: string): { bodyText: string; answerKey: Record<number, string> } => {
  const answerKey: Record<number, string> = {}
  const keySectionMatch = rawText.match(/(?:^|\n)\s*(?:Bảng\s+)?Đáp\s*án\s*:?\s*([\s\S]+)$/i)

  if (!keySectionMatch || keySectionMatch.index === undefined) {
    return { bodyText: rawText, answerKey }
  }

  const keyBlock = keySectionMatch[1] || ''
  const pairRegex = /(?:Câu\s*)?(\d+)\s*[.:)\-]?\s*([A-D])\b/gi
  let match: RegExpExecArray | null
  let foundCount = 0

  while ((match = pairRegex.exec(keyBlock)) !== null) {
    const qNum = Number(match[1])
    const letter = (match[2] || '').toUpperCase()
    if (qNum > 0 && ['A', 'B', 'C', 'D'].includes(letter)) {
      answerKey[qNum] = letter
      foundCount++
    }
  }

  if (foundCount === 0) {
    return { bodyText: rawText, answerKey }
  }

  return {
    bodyText: rawText.slice(0, keySectionMatch.index).trim(),
    answerKey,
  }
}

const splitInlineOptions = (text: string): string => {
  // Đưa các đáp án nằm cùng 1 dòng (VD: "A. 1   B. 2   C. 3   D. 4") xuống từng dòng riêng
  return text.replace(/([^\n])\s+(\*?\s*[A-D]\s*[.):])/g, '$1\n$2')
}

export const parseQuestionsFromText = (rawText: string, defaultLevel = 'Dễ'): ParseResult => {
  const trimmed = rawText.replace(/\r\n/g, '\n').trim()
  if (!trimmed) {
    return { questions: [], warnings: [] }
  }

  const { bodyText, answerKey } = extractAnswerKey(trimmed)
  const normalizedText = splitInlineOptions(bodyText)
  const lines = normalizedText.split('\n')

  const questionStartRegex = /^(?:Câu|Bài)\s*(\d+)\s*[.:)\-]?\s*(.*)$/i
  const numericStartRegex = /^(\d+)\s*[.)]\s+(.+)$/
  const optionLineRegex = /^(\*?)\s*([A-D])\s*(\*?)\s*[.):]\s*(.+)$/i

  interface RawBlock {
    number: number
    lines: string[]
  }

  const blocks: RawBlock[] = []
  let currentBlock: RawBlock | null = null

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line) continue

    const qMatch = line.match(questionStartRegex)
    const nMatch = !qMatch ? line.match(numericStartRegex) : null

    if (qMatch) {
      if (currentBlock) blocks.push(currentBlock)
      currentBlock = {
        number: Number(qMatch[1]),
        lines: qMatch[2] ? [qMatch[2].trim()] : [],
      }
      continue
    }

    if (nMatch && !optionLineRegex.test(line)) {
      if (currentBlock) blocks.push(currentBlock)
      currentBlock = {
        number: Number(nMatch[1]),
        lines: [nMatch[2]?.trim() || ''],
      }
      continue
    }

    if (currentBlock) {
      currentBlock.lines.push(line)
    } else {
      // Nếu giáo viên dán câu đầu tiên không có chữ "Câu 1:" ở đầu
      currentBlock = {
        number: 1,
        lines: [line],
      }
    }
  }

  if (currentBlock) blocks.push(currentBlock)

  const questions: ParsedQuestion[] = []
  const warnings: string[] = []

  blocks.forEach((block, idx) => {
    const qNumber = block.number || idx + 1
    const contentLines: string[] = []
    const optionsMap: Record<string, { text: string; isCorrect: boolean }> = {}
    let lastOptionLetter: string | null = null

    for (const line of block.lines) {
      const optMatch = line.match(optionLineRegex)
      if (optMatch) {
        const starBefore = Boolean(optMatch[1])
        const letter = (optMatch[2] || '').toUpperCase()
        const starAfter = Boolean(optMatch[3])
        let optText = (optMatch[4] || '').trim()

        let markedCorrect = starBefore || starAfter
        if (/\((?:đúng|correct)\)|\[(?:đúng|correct)\]/i.test(optText)) {
          markedCorrect = true
          optText = optText.replace(/\((?:đúng|correct)\)|\[(?:đúng|correct)\]/gi, '').trim()
        }

        optionsMap[letter] = { text: optText, isCorrect: markedCorrect }
        lastOptionLetter = letter
      } else if (lastOptionLetter) {
        const lastOpt = optionsMap[lastOptionLetter]
        if (lastOpt) {
          lastOpt.text += ` ${line}`
        }
      } else {
        contentLines.push(line)
      }
    }

    let content = contentLines.join(' ').trim()
    let level = defaultLevel
    const leadingLevelMatch = content.match(/^\[(Dễ|Trung bình|Khó|Rất khó)\]\s*/i)
    if (leadingLevelMatch) {
      level = normalizeLevel(leadingLevelMatch[1], defaultLevel)
      content = content.slice(leadingLevelMatch[0].length).trim()
    } else {
      const trailingLevelMatch = content.match(/\s*\[(Dễ|Trung bình|Khó|Rất khó)\]$/i)
      if (trailingLevelMatch) {
        level = normalizeLevel(trailingLevelMatch[1], defaultLevel)
        content = content.slice(0, trailingLevelMatch.index).trim()
      }
    }

    const letters = ['A', 'B', 'C', 'D']
    const missingLetters = letters.filter((l) => !optionsMap[l] || !optionsMap[l].text.trim())
    if (!content) {
      warnings.push(`Câu ${qNumber}: Thiếu nội dung câu hỏi`)
      return
    }
    if (missingLetters.length > 0) {
      warnings.push(`Câu ${qNumber}: Thiếu đáp án ${missingLetters.join(', ')}`)
      return
    }

    const keyLetter = answerKey[qNumber]
    if (keyLetter && optionsMap[keyLetter]) {
      letters.forEach((l) => {
        if (optionsMap[l]) optionsMap[l].isCorrect = l === keyLetter
      })
    }

    const hasExplicitCorrect = letters.some((l) => optionsMap[l]?.isCorrect)
    const answers: ParsedAnswer[] = letters.map((l, aIdx) => ({
      id: String(aIdx + 1),
      text: optionsMap[l]?.text.trim() || '',
      isCorrect: hasExplicitCorrect ? Boolean(optionsMap[l]?.isCorrect) : aIdx === 0,
    }))

    questions.push({
      localId: `parsed-${qNumber}-${idx}-${Date.now()}`,
      number: qNumber,
      level,
      content,
      answers,
      hasExplicitCorrect,
    })
  })

  return { questions, warnings }
}

export const SAMPLE_AZOTA_TEXT = `Câu 1: [Dễ] Giao thức HTTPS sử dụng cổng (port) mặc định nào để truyền tải dữ liệu web được mã hóa?
A. 80
B. 21
*C. 443
D. 22

Câu 2: [Trung bình] Trong mô hình OSI gồm 7 tầng, giao thức IP hoạt động chủ yếu ở tầng nào?
*A. Tầng Mạng (Network Layer)
B. Tầng Liên kết dữ liệu (Data Link Layer)
C. Tầng Giao vận (Transport Layer)
D. Tầng Ứng dụng (Application Layer)

Câu 3: [Khó] Toán tử nào dùng để giải phóng vùng nhớ của một mảng đã được cấp phát động bằng new[] trong C++?
A. free()
B. delete
C. remove[]
*D. delete[]

Câu 4: [Rất khó] Hiện tượng Vanishing Gradient thường xảy ra khi dùng hàm kích hoạt nào trong mạng nơ-ron sâu?
A. ReLU
B. Leaky ReLU
C. GELU
*D. Sigmoid`
