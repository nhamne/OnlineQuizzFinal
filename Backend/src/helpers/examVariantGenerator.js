const MAX_VARIANT_COUNT = 200;
const CAPACITY_CAP = 1_000_000;

const shuffleArray = (arr) => {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

const binomialCapped = (n, k, cap = CAPACITY_CAP) => {
  if (k < 0 || k > n) return 0;
  if (k === 0 || k === n) return 1;
  const r = Math.min(k, n - k);
  let result = 1;
  for (let i = 1; i <= r; i++) {
    result = Math.floor((result * (n - r + i)) / i);
    if (result >= cap) return cap;
  }
  return result;
};

const factorialCapped = (n, cap = CAPACITY_CAP) => {
  if (n <= 1) return 1;
  let result = 1;
  for (let i = 2; i <= n; i++) {
    result *= i;
    if (result >= cap) return cap;
  }
  return result;
};

/**
 * Tính giới hạn tối đa số bộ câu hỏi khác nhau (không xét thứ tự)
 * và số mã đề không trùng hoàn toàn (xét cả thứ tự câu hỏi) từ ma trận đã chọn.
 */
const calculateMatrixVariantCapacity = (slots) => {
  let questionsPerVariant = 0;
  let maxDistinctSets = 1;

  for (const slot of slots) {
    const requested = Number(slot.requested) || 0;
    const poolSize = Array.isArray(slot.pool) ? slot.pool.length : Number(slot.poolSize) || 0;
    if (requested <= 0) continue;
    questionsPerVariant += requested;
    if (poolSize < requested) {
      return { questionsPerVariant, maxDistinctSets: 0, maxDistinctOrders: 0 };
    }
    const comb = binomialCapped(poolSize, requested, CAPACITY_CAP);
    maxDistinctSets = Math.min(CAPACITY_CAP, maxDistinctSets * comb);
  }

  if (questionsPerVariant <= 0) {
    return { questionsPerVariant: 0, maxDistinctSets: 0, maxDistinctOrders: 0 };
  }

  const orderFactor = factorialCapped(questionsPerVariant, CAPACITY_CAP);
  const maxDistinctOrders = Math.min(CAPACITY_CAP, maxDistinctSets * orderFactor);

  return {
    questionsPerVariant,
    maxDistinctSets,
    maxDistinctOrders,
  };
};

const pickBalancedSubset = (pool, requested, usageCount) => {
  if (requested >= pool.length) return shuffleArray(pool);

  // Nhóm câu hỏi theo số lần đã dùng, xáo trộn ngẫu nhiên trong từng nhóm rồi ưu tiên câu ít dùng nhất
  const buckets = new Map();
  for (const item of pool) {
    const count = usageCount.get(item.id) || 0;
    if (!buckets.has(count)) buckets.set(count, []);
    buckets.get(count).push(item);
  }

  const sortedCounts = Array.from(buckets.keys()).sort((a, b) => a - b);
  const picked = [];
  for (const count of sortedCounts) {
    const shuffled = shuffleArray(buckets.get(count));
    for (const item of shuffled) {
      picked.push(item);
      if (picked.length === requested) return picked;
    }
  }
  return picked;
};

const getSetSignature = (questions) =>
  questions
    .map((q) => q.id)
    .sort((a, b) => a - b)
    .join(",");

const getOrderSignature = (questions) => questions.map((q) => q.id).join(",");

/**
 * Duyệt tổ hợp tất định cho trường hợp số tổ hợp nhỏ để đảm bảo tìm ra bộ câu hỏi chưa dùng.
 */
function* generateSlotCombinations(pool, requested, start = 0, current = []) {
  if (current.length === requested) {
    yield [...current];
    return;
  }
  for (let i = start; i <= pool.length - (requested - current.length); i++) {
    current.push(pool[i]);
    yield* generateSlotCombinations(pool, requested, i + 1, current);
    current.pop();
  }
}

const findUnusedSetDeterministic = (slots, usedSetSignatures, maxSteps = 2000) => {
  let steps = 0;
  let found = null;

  const backtrack = (slotIdx, acc) => {
    if (found || steps >= maxSteps) return;
    if (slotIdx === slots.length) {
      steps += 1;
      const sig = getSetSignature(acc);
      if (!usedSetSignatures.has(sig)) {
        found = [...acc];
      }
      return;
    }

    const slot = slots[slotIdx];
    for (const combo of generateSlotCombinations(slot.pool, slot.requested)) {
      backtrack(slotIdx + 1, [...acc, ...combo]);
      if (found || steps >= maxSteps) return;
    }
  };

  backtrack(0, []);
  return found;
};

/**
 * Tìm một hoán vị chưa dùng cho danh sách câu hỏi nhỏ bằng thuật toán next-permutation.
 */
const findUnusedOrderDeterministic = (questions, usedOrderSignatures, maxSteps = 2000) => {
  const sorted = [...questions].sort((a, b) => a.id - b.id);
  let steps = 0;

  while (steps < maxSteps) {
    steps += 1;
    if (!usedOrderSignatures.has(getOrderSignature(sorted))) {
      return [...sorted];
    }

    // Next lexicographical permutation theo q.id
    let i = sorted.length - 2;
    while (i >= 0 && sorted[i].id >= sorted[i + 1].id) i--;
    if (i < 0) break;

    let j = sorted.length - 1;
    while (sorted[j].id <= sorted[i].id) j--;
    [sorted[i], sorted[j]] = [sorted[j], sorted[i]];

    let left = i + 1;
    let right = sorted.length - 1;
    while (left < right) {
      [sorted[left], sorted[right]] = [sorted[right], sorted[left]];
      left++;
      right--;
    }
  }
  return null;
};

/**
 * Sinh N mã đề không trùng hợp hoàn toàn từ các nhóm câu hỏi (chapter + level).
 * - Ưu tiên sinh tối đa các bộ câu hỏi khác nhau và phân bổ đều câu hỏi trong kho (ít trùng nhất).
 * - Khi số mã đề > số tổ hợp bộ câu hỏi, đảm bảo khác nhau hoàn toàn về thứ tự câu hỏi.
 */
const generateExamVariantPlans = (slots, variantCount) => {
  const capacity = calculateMatrixVariantCapacity(slots);
  if (capacity.questionsPerVariant <= 0) {
    return { variants: [], capacity, distinctSetCount: 0 };
  }

  const usageCount = new Map();
  const usedSetSignatures = new Set();
  const usedOrderSignatures = new Set();
  const createdSets = [];
  const variants = [];

  for (let v = 0; v < variantCount; v++) {
    let picked = null;

    // Ưu tiên tìm bộ câu hỏi mới chưa xuất hiện ở mã đề nào
    if (usedSetSignatures.size < capacity.maxDistinctSets) {
      for (let attempt = 0; attempt < 40; attempt++) {
        const candidate = [];
        for (const slot of slots) {
          const subset =
            attempt < 8
              ? pickBalancedSubset(slot.pool, slot.requested, usageCount)
              : shuffleArray(slot.pool).slice(0, slot.requested);
          candidate.push(...subset);
        }
        const setSig = getSetSignature(candidate);
        if (!usedSetSignatures.has(setSig)) {
          picked = candidate;
          break;
        }
      }

      if (!picked && capacity.maxDistinctSets <= 5000) {
        picked = findUnusedSetDeterministic(slots, usedSetSignatures);
      }
    }

    // Khi đã dùng hết các tổ hợp bộ câu hỏi khác nhau, tái sử dụng bộ ít dùng nhất với thứ tự câu hỏi mới
    if (!picked && createdSets.length > 0) {
      picked = [...createdSets[v % createdSets.length]];
    }

    if (!picked) {
      picked = slots.flatMap((slot) => shuffleArray(slot.pool).slice(0, slot.requested));
    }

    let ordered = null;
    for (let attempt = 0; attempt < 80; attempt++) {
      const candidateOrder = shuffleArray(picked);
      const orderSig = getOrderSignature(candidateOrder);
      if (!usedOrderSignatures.has(orderSig)) {
        ordered = candidateOrder;
        break;
      }
    }

    if (!ordered) {
      ordered = findUnusedOrderDeterministic(picked, usedOrderSignatures);
    }

    if (!ordered) {
      throw new Error("CAPACITY_EXCEEDED");
    }

    const setSig = getSetSignature(ordered);
    const orderSig = getOrderSignature(ordered);
    if (!usedSetSignatures.has(setSig)) {
      usedSetSignatures.add(setSig);
      createdSets.push(ordered);
    }
    usedOrderSignatures.add(orderSig);

    for (const q of ordered) {
      usageCount.set(q.id, (usageCount.get(q.id) || 0) + 1);
    }

    variants.push({
      variantCode: String(101 + v),
      questions: ordered,
    });
  }

  return {
    variants,
    capacity,
    distinctSetCount: usedSetSignatures.size,
  };
};

module.exports = {
  MAX_VARIANT_COUNT,
  shuffleArray,
  calculateMatrixVariantCapacity,
  generateExamVariantPlans,
};
