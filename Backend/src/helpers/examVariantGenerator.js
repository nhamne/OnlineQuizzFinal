const MAX_VARIANT_COUNT = 200;
const CAPACITY_CAP = 1_000_000;
const VALID_VARIANT_MODES = new Set(["auto", "max_overlap", "shuffle_only"]);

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
 * Tính giới hạn tối đa số bộ câu hỏi khác nhau, số mã đề không trùng hoàn toàn,
 * số mã đề không trùng câu nào (0% overlap) và số hoán vị từ 1 bộ câu hỏi (shuffle_only).
 */
const calculateMatrixVariantCapacity = (slots) => {
  let questionsPerVariant = 0;
  let maxDistinctSets = 1;
  let maxDisjointVariants = Infinity;

  for (const slot of slots) {
    const requested = Number(slot.requested) || 0;
    const poolSize = Array.isArray(slot.pool) ? slot.pool.length : Number(slot.poolSize) || 0;
    if (requested <= 0) continue;
    questionsPerVariant += requested;
    if (poolSize < requested) {
      return {
        questionsPerVariant,
        maxDistinctSets: 0,
        maxDistinctOrders: 0,
        maxDisjointVariants: 0,
        maxShuffleOnlyVariants: 0,
      };
    }
    const comb = binomialCapped(poolSize, requested, CAPACITY_CAP);
    maxDistinctSets = Math.min(CAPACITY_CAP, maxDistinctSets * comb);
    maxDisjointVariants = Math.min(maxDisjointVariants, Math.floor(poolSize / requested));
  }

  if (questionsPerVariant <= 0) {
    return {
      questionsPerVariant: 0,
      maxDistinctSets: 0,
      maxDistinctOrders: 0,
      maxDisjointVariants: 0,
      maxShuffleOnlyVariants: 0,
    };
  }

  const maxShuffleOnlyVariants = factorialCapped(questionsPerVariant, CAPACITY_CAP);
  const maxDistinctOrders = Math.min(CAPACITY_CAP, maxDistinctSets * maxShuffleOnlyVariants);

  return {
    questionsPerVariant,
    maxDistinctSets,
    maxDistinctOrders,
    maxDisjointVariants: Number.isFinite(maxDisjointVariants) ? maxDisjointVariants : 0,
    maxShuffleOnlyVariants,
  };
};

const pickBalancedSubset = (pool, requested, usageCount) => {
  if (requested >= pool.length) return shuffleArray(pool);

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

const countSharedIds = (questions, existingSet) => {
  let shared = 0;
  for (const q of questions) {
    if (existingSet.has(q.id)) shared += 1;
  }
  return shared;
};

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

const findUnusedOrderDeterministic = (questions, usedOrderSignatures, maxSteps = 2000) => {
  const sorted = [...questions].sort((a, b) => a.id - b.id);
  let steps = 0;

  while (steps < maxSteps) {
    steps += 1;
    if (!usedOrderSignatures.has(getOrderSignature(sorted))) {
      return [...sorted];
    }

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

const buildUniqueOrder = (picked, usedOrderSignatures) => {
  for (let attempt = 0; attempt < 80; attempt++) {
    const candidateOrder = shuffleArray(picked);
    if (!usedOrderSignatures.has(getOrderSignature(candidateOrder))) {
      return candidateOrder;
    }
  }
  return findUnusedOrderDeterministic(picked, usedOrderSignatures);
};

/**
 * Thống kê tỷ lệ trùng lặp câu hỏi giữa tất cả các cặp mã đề.
 * Nhận mảng các mã đề dạng { questions: [{ id }] } hoặc { questionIds: number[] }.
 */
const computeVariantOverlapStats = (variants = []) => {
  if (!Array.isArray(variants) || variants.length === 0) {
    return {
      avgOverlapPercent: 0,
      maxOverlapPercent: 0,
      minOverlapPercent: 0,
      distinctSetCount: 0,
    };
  }

  const sets = variants.map((v) => {
    const ids = Array.isArray(v.questionIds)
      ? v.questionIds.map(Number)
      : Array.isArray(v.questions)
        ? v.questions.map((q) => Number(q.id))
        : [];
    return new Set(ids);
  });

  const setSignatures = new Set(
    sets.map((s) => Array.from(s).sort((a, b) => a - b).join(",")),
  );

  if (sets.length < 2) {
    return {
      avgOverlapPercent: 0,
      maxOverlapPercent: 0,
      minOverlapPercent: 0,
      distinctSetCount: setSignatures.size,
    };
  }

  let pairCount = 0;
  let sumPercent = 0;
  let maxPercent = 0;
  let minPercent = 100;

  for (let i = 0; i < sets.length; i++) {
    const setA = sets[i];
    if (setA.size === 0) continue;
    for (let j = i + 1; j < sets.length; j++) {
      const setB = sets[j];
      const denom = Math.max(setA.size, setB.size);
      if (denom === 0) continue;
      let shared = 0;
      for (const id of setA) {
        if (setB.has(id)) shared += 1;
      }
      const pct = (shared / denom) * 100;
      sumPercent += pct;
      if (pct > maxPercent) maxPercent = pct;
      if (pct < minPercent) minPercent = pct;
      pairCount += 1;
    }
  }

  return {
    avgOverlapPercent: pairCount > 0 ? Number((sumPercent / pairCount).toFixed(1)) : 0,
    maxOverlapPercent: pairCount > 0 ? Number(maxPercent.toFixed(1)) : 0,
    minOverlapPercent: pairCount > 0 ? Number(minPercent.toFixed(1)) : 0,
    distinctSetCount: setSignatures.size,
  };
};

/**
 * Sinh N mã đề theo 3 chế độ:
 * - "auto": Tối ưu tự động (phân bổ đều kho câu hỏi để giảm độ trùng tối đa, 0 mã trùng hoàn toàn)
 * - "max_overlap": Giới hạn tỷ lệ trùng câu hỏi tối đa giữa mọi cặp mã đề (0%, 30%, 50%, 70%...)
 * - "shuffle_only": Dùng chung 1 bộ câu hỏi chuẩn từ ma trận, chỉ đảo thứ tự câu (chuẩn THPT)
 */
const generateExamVariantPlans = (slots, variantCount, options = {}) => {
  const mode = VALID_VARIANT_MODES.has(options.mode) ? options.mode : "auto";
  const maxOverlapPercent =
    options.maxOverlapPercent !== undefined && options.maxOverlapPercent !== null
      ? Number(options.maxOverlapPercent)
      : null;

  const capacity = calculateMatrixVariantCapacity(slots);
  if (capacity.questionsPerVariant <= 0) {
    return {
      variants: [],
      capacity,
      distinctSetCount: 0,
      overlapStats: computeVariantOverlapStats([]),
    };
  }

  const usedOrderSignatures = new Set();
  const variants = [];

  // CHẾ ĐỘ 3: Cùng bộ câu hỏi, chỉ đảo thứ tự câu hỏi
  if (mode === "shuffle_only") {
    if (variantCount > capacity.maxShuffleOnlyVariants) {
      const err = new Error("SHUFFLE_CAPACITY_EXCEEDED");
      err.code = "SHUFFLE_CAPACITY_EXCEEDED";
      err.maxAllowed = capacity.maxShuffleOnlyVariants;
      throw err;
    }

    const baseQuestions = slots.flatMap((slot) => shuffleArray(slot.pool).slice(0, slot.requested));
    for (let v = 0; v < variantCount; v++) {
      const ordered = buildUniqueOrder(baseQuestions, usedOrderSignatures);
      if (!ordered) {
        const err = new Error("SHUFFLE_CAPACITY_EXCEEDED");
        err.code = "SHUFFLE_CAPACITY_EXCEEDED";
        err.maxAllowed = variants.length;
        throw err;
      }
      usedOrderSignatures.add(getOrderSignature(ordered));
      variants.push({
        variantCode: String(101 + v),
        questions: ordered,
      });
    }

    const overlapStats = computeVariantOverlapStats(variants);
    return { variants, capacity, distinctSetCount: overlapStats.distinctSetCount, overlapStats };
  }

  // CHẾ ĐỘ 2: Giới hạn tỷ lệ trùng tối đa (%)
  if (mode === "max_overlap") {
    const safePct = Number.isFinite(maxOverlapPercent)
      ? Math.max(0, Math.min(95, maxOverlapPercent))
      : 50;
    const maxSharedQuestions = Math.floor((safePct / 100) * capacity.questionsPerVariant);

    // Trường hợp 0% trùng câu (hoàn toàn tách rời): chia trực tiếp không lặp phần tử
    if (maxSharedQuestions === 0) {
      if (variantCount > capacity.maxDisjointVariants) {
        const err = new Error("OVERLAP_LIMIT_EXCEEDED");
        err.code = "OVERLAP_LIMIT_EXCEEDED";
        err.maxAllowed = capacity.maxDisjointVariants;
        err.maxOverlapPercent = safePct;
        throw err;
      }

      const shuffledPools = slots.map((slot) => ({
        pool: shuffleArray(slot.pool),
        requested: slot.requested,
      }));

      for (let v = 0; v < variantCount; v++) {
        const picked = [];
        for (const sp of shuffledPools) {
          const start = v * sp.requested;
          picked.push(...sp.pool.slice(start, start + sp.requested));
        }
        const ordered = shuffleArray(picked);
        usedOrderSignatures.add(getOrderSignature(ordered));
        variants.push({
          variantCode: String(101 + v),
          questions: ordered,
        });
      }

      const overlapStats = computeVariantOverlapStats(variants);
      return { variants, capacity, distinctSetCount: overlapStats.distinctSetCount, overlapStats };
    }

    // Trường hợp giới hạn % trùng > 0 (VD: <= 30%, <= 50%, <= 70%)
    // Dùng lấy mẫu ngẫu nhiên kết hợp tối ưu hoán đổi cục bộ (local-search swap) + multi-restart
    // để tránh bị kẹt bởi phân hoạch rời rạc quá sớm khi bài toán vẫn có nghiệm tổ hợp.
    let bestProduced = 0;

    const tryBuildOverlapBounded = () => {
      const localOrderSigs = new Set();
      const existingSets = [];
      const localVariants = [];

      const computeExcess = (selectedBySlot) => {
        const flat = selectedBySlot.flat();
        let excess = 0;
        let maxPair = 0;
        for (const prevSet of existingSets) {
          const shared = countSharedIds(flat, prevSet);
          if (shared > maxPair) maxPair = shared;
          if (shared > maxSharedQuestions) excess += shared - maxSharedQuestions;
        }
        return { excess, maxPair };
      };

      for (let v = 0; v < variantCount; v++) {
        let picked = null;

        for (let attempt = 0; attempt < 80; attempt++) {
          const selectedBySlot = slots.map((slot) => shuffleArray(slot.pool).slice(0, slot.requested));
          let { excess, maxPair } = computeExcess(selectedBySlot);

          // Sửa vi phạm bằng hoán đổi từng phần tử trong cùng slot nếu gần đạt giới hạn
          if (excess > 0 && attempt < 25) {
            for (let step = 0; step < 30 && excess > 0; step++) {
              let improved = false;
              for (let sIdx = 0; sIdx < slots.length && excess > 0; sIdx++) {
                const slot = slots[sIdx];
                if (slot.requested >= slot.pool.length) continue;
                const chosen = selectedBySlot[sIdx];
                const chosenIds = new Set(chosen.map((q) => q.id));
                const outsiders = shuffleArray(slot.pool.filter((q) => !chosenIds.has(q.id))).slice(0, 12);

                // Tìm 1 bước đổi làm giảm mạnh nhất độ vượt trần trùng lặp
                let bestSwap = null;
                let bestScore = excess * 1000 + maxPair;

                for (let ci = 0; ci < chosen.length; ci++) {
                  const orig = chosen[ci];
                  for (const cand of outsiders) {
                    chosen[ci] = cand;
                    const res = computeExcess(selectedBySlot);
                    const score = res.excess * 1000 + res.maxPair;
                    if (score < bestScore) {
                      bestScore = score;
                      bestSwap = { ci, cand, res };
                      if (res.excess === 0) break;
                    }
                  }
                  chosen[ci] = orig;
                  if (bestSwap && bestSwap.res.excess === 0) break;
                }

                if (bestSwap) {
                  chosen[bestSwap.ci] = bestSwap.cand;
                  excess = bestSwap.res.excess;
                  maxPair = bestSwap.res.maxPair;
                  improved = true;
                }
              }
              if (!improved) break;
            }
          }

          if (excess === 0) {
            picked = selectedBySlot.flat();
            break;
          }
        }

        if (!picked) {
          if (localVariants.length > bestProduced) bestProduced = localVariants.length;
          return null;
        }

        const ordered = buildUniqueOrder(picked, localOrderSigs);
        if (!ordered) {
          if (localVariants.length > bestProduced) bestProduced = localVariants.length;
          return null;
        }

        localOrderSigs.add(getOrderSignature(ordered));
        existingSets.push(new Set(ordered.map((q) => q.id)));
        localVariants.push({
          variantCode: String(101 + v),
          questions: ordered,
        });
      }

      return localVariants;
    };

    let solvedVariants = null;
    for (let restart = 0; restart < 4; restart++) {
      solvedVariants = tryBuildOverlapBounded();
      if (solvedVariants) break;
    }

    if (!solvedVariants) {
      const err = new Error("OVERLAP_LIMIT_EXCEEDED");
      err.code = "OVERLAP_LIMIT_EXCEEDED";
      err.maxAllowed = bestProduced;
      err.maxOverlapPercent = safePct;
      throw err;
    }

    const overlapStats = computeVariantOverlapStats(solvedVariants);
    return {
      variants: solvedVariants,
      capacity,
      distinctSetCount: overlapStats.distinctSetCount,
      overlapStats,
    };
  }

  // CHẾ ĐỘ 1 (Mặc định "auto"): Tối ưu tự động — ưu tiên tối đa số bộ câu hỏi khác nhau & phân bổ đều
  const usageCount = new Map();
  const usedSetSignatures = new Set();
  const createdSets = [];

  for (let v = 0; v < variantCount; v++) {
    let picked = null;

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

    if (!picked && createdSets.length > 0) {
      picked = [...createdSets[v % createdSets.length]];
    }

    if (!picked) {
      picked = slots.flatMap((slot) => shuffleArray(slot.pool).slice(0, slot.requested));
    }

    const ordered = buildUniqueOrder(picked, usedOrderSignatures);
    if (!ordered) {
      const err = new Error("CAPACITY_EXCEEDED");
      err.code = "CAPACITY_EXCEEDED";
      err.maxAllowed = variants.length;
      throw err;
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

  const overlapStats = computeVariantOverlapStats(variants);
  return {
    variants,
    capacity,
    distinctSetCount: overlapStats.distinctSetCount,
    overlapStats,
  };
};

module.exports = {
  MAX_VARIANT_COUNT,
  VALID_VARIANT_MODES,
  shuffleArray,
  calculateMatrixVariantCapacity,
  computeVariantOverlapStats,
  generateExamVariantPlans,
};
