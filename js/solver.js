/**
 * Pure game rules, bit-packed solver, AI opponent, and Coach analytics
 * for Colour Code (Mastermind / John Lewis Code Breaker).
 *
 * Encoding: each peg colour (0..7) occupies 3 bits, LSB = position 0.
 * Codes up to length 6 fit comfortably inside an 18-bit signed integer.
 */

const _secretCounts = new Int8Array(8);
const _guessCounts = new Int8Array(8);

/**
 * Pack an array of colour indices into a 3-bit-per-peg integer.
 */
export function packCode(arr) {
  let packed = 0;
  for (let i = 0; i < arr.length; i++) {
    packed |= (arr[i] & 7) << (i * 3);
  }
  return packed;
}

/**
 * Unpack a bit-packed integer into an array of colour indices.
 */
export function unpackCode(packed, length) {
  const arr = new Array(length);
  for (let i = 0; i < length; i++) {
    arr[i] = (packed >> (i * 3)) & 7;
  }
  return arr;
}

/**
 * Pack a { black, white } feedback pair into a small integer bucket index.
 * Bucket ID = black * 7 + white (since length <= 6).
 */
export function packFeedback(black, white) {
  return black * 7 + white;
}

/**
 * Score two array codes accurately (handles duplicate colours without double-counting).
 * Returns { black, white }.
 */
export function scoreCodes(secret, guess) {
  const len = secret.length;
  let black = 0;
  _secretCounts.fill(0);
  _guessCounts.fill(0);

  for (let i = 0; i < len; i++) {
    const s = secret[i];
    const g = guess[i];
    if (s === g) {
      black++;
    } else {
      _secretCounts[s]++;
      _guessCounts[g]++;
    }
  }

  let white = 0;
  for (let c = 0; c < 8; c++) {
    const sc = _secretCounts[c];
    const gc = _guessCounts[c];
    white += sc < gc ? sc : gc;
  }

  return { black, white };
}

/**
 * Fast bit-packed scorer returning black * 7 + white.
 * Zero allocations.
 */
export function scorePackedInt(secretInt, guessInt, length) {
  let black = 0;
  _secretCounts.fill(0);
  _guessCounts.fill(0);

  let sTmp = secretInt;
  let gTmp = guessInt;
  for (let i = 0; i < length; i++) {
    const s = sTmp & 7;
    const g = gTmp & 7;
    sTmp >>= 3;
    gTmp >>= 3;
    if (s === g) {
      black++;
    } else {
      _secretCounts[s]++;
      _guessCounts[g]++;
    }
  }

  let white = 0;
  for (let c = 0; c < 8; c++) {
    const sc = _secretCounts[c];
    const gc = _guessCounts[c];
    white += sc < gc ? sc : gc;
  }

  return black * 7 + white;
}

/**
 * Bit-packed scorer returning { black, white }.
 */
export function scorePacked(secretInt, guessInt, length) {
  const fb = scorePackedInt(secretInt, guessInt, length);
  return { black: (fb / 7) | 0, white: fb % 7 };
}

/**
 * Compute exact mathematical size of the search space without allocating.
 */
export function getSearchSpaceSize(config) {
  const { codeLength, numColours, allowDuplicates } = config;
  let total = 1;
  if (allowDuplicates) {
    for (let i = 0; i < codeLength; i++) total *= numColours;
  } else {
    for (let i = 0; i < codeLength; i++) total *= (numColours - i);
  }
  return total;
}

/**
 * Generate all valid codes matching config as an Int32Array.
 */
export function generateSearchSpace(config) {
  const { codeLength, numColours, allowDuplicates } = config;
  const total = getSearchSpaceSize(config);
  const result = new Int32Array(total);
  let idx = 0;

  if (allowDuplicates) {
    const stack = new Array(codeLength).fill(0);
    const recurse = (pos, packed) => {
      if (pos === codeLength) {
        result[idx++] = packed;
        return;
      }
      const shift = pos * 3;
      for (let c = 0; c < numColours; c++) {
        stack[pos] = c;
        recurse(pos + 1, packed | (c << shift));
      }
    };
    recurse(0, 0);
  } else {
    let usedMask = 0;
    const recurse = (pos, packed) => {
      if (pos === codeLength) {
        result[idx++] = packed;
        return;
      }
      const shift = pos * 3;
      for (let c = 0; c < numColours; c++) {
        const bit = 1 << c;
        if (usedMask & bit) continue;
        usedMask |= bit;
        recurse(pos + 1, packed | (c << shift));
        usedMask &= ~bit;
      }
    };
    recurse(0, 0);
  }

  return result;
}

/**
 * Filter a candidate Int32Array down to those matching { black, white } for guessInt.
 */
export function filterCandidates(candidates, guessInt, feedback, length) {
  const target = packFeedback(feedback.black, feedback.white);
  const tmp = new Int32Array(candidates.length);
  let count = 0;
  for (let i = 0; i < candidates.length; i++) {
    const cand = candidates[i];
    if (scorePackedInt(cand, guessInt, length) === target) {
      tmp[count++] = cand;
    }
  }
  return tmp.slice(0, count);
}

/**
 * Generate a random valid secret code matching config.
 */
export function generateRandomCode(config) {
  const { codeLength, numColours, allowDuplicates } = config;
  if (allowDuplicates) {
    const code = new Array(codeLength);
    for (let i = 0; i < codeLength; i++) {
      code[i] = Math.floor(Math.random() * numColours);
    }
    return code;
  }
  const pool = [];
  for (let c = 0; c < numColours; c++) pool.push(c);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = pool[i];
    pool[i] = pool[j];
    pool[j] = t;
  }
  return pool.slice(0, codeLength);
}

/**
 * Fast O(1) strong opening guess for standard and custom configs.
 */
export function pickOptimalOpening(config) {
  const { codeLength, numColours, allowDuplicates } = config;
  if (!allowDuplicates) {
    const arr = [];
    for (let i = 0; i < codeLength; i++) arr.push(i % numColours);
    return arr;
  }
  if (codeLength === 4) {
    return [0, 0, 1, 1]; // Knuth's classic optimal opener for 4/6
  }
  if (codeLength === 5) {
    return numColours >= 8 ? [0, 0, 1, 1, 2] : [0, 0, 1, 2, 2];
  }
  // codeLength === 6
  return [0, 0, 1, 1, 2, 3];
}

/**
 * Build a deterministic stratified sample from an Int32Array.
 */
function stratifiedSample(arr, maxCount) {
  const n = arr.length;
  if (n <= maxCount) return arr;
  const out = new Int32Array(maxCount);
  const step = n / maxCount;
  for (let i = 0; i < maxCount; i++) {
    out[i] = arr[(i * step) | 0];
  }
  return out;
}

/**
 * Check if a packed integer exists inside a sorted Int32Array (binary search).
 */
function sortedContains(sortedArr, target) {
  let lo = 0;
  let hi = sortedArr.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const v = sortedArr[mid];
    if (v === target) return true;
    if (v < target) lo = mid + 1;
    else hi = mid - 1;
  }
  return false;
}

/**
 * Evaluate a single guess against a set of candidates.
 * Returns { maxBucket, entropy, hitsCandidate }.
 */
const _bucketCounts = new Int32Array(49);
function evaluateGuess(guessInt, candidates, length) {
  _bucketCounts.fill(0);
  const total = candidates.length;
  let maxBucket = 0;

  for (let i = 0; i < total; i++) {
    const b = scorePackedInt(candidates[i], guessInt, length);
    const c = ++_bucketCounts[b];
    if (c > maxBucket) maxBucket = c;
  }

  let entropy = 0;
  for (let b = 0; b < 49; b++) {
    const c = _bucketCounts[b];
    if (c > 0) {
      const p = c / total;
      entropy -= p * Math.log2(p);
    }
  }

  return { maxBucket, entropy };
}

/**
 * Choose the next Master AI guess using exact Knuth Minimax for <= 1,300 codes
 * and fast stratified minimax + Shannon entropy for larger boards (Hard 5/8, Custom 6/8).
 */
function chooseMasterGuess(candidates, allCodes, config, history) {
  const length = config.codeLength;

  if (!history || history.length === 0) {
    const opening = pickOptimalOpening(config);
    return {
      guess: opening,
      guessInt: packCode(opening),
      worstCase: null,
      method: 'optimal-opening'
    };
  }

  if (candidates.length <= 0) {
    const fallback = generateRandomCode(config);
    return { guess: fallback, guessInt: packCode(fallback), worstCase: 0, method: 'fallback' };
  }

  if (candidates.length <= 2) {
    const gInt = candidates[0];
    return {
      guess: unpackCode(gInt, length),
      guessInt: gInt,
      worstCase: 1,
      method: candidates.length === 1 ? 'solved' : 'fifty-fifty'
    };
  }

  const guessedSet = new Set(history.map((h) => packCode(h.guess)));
  let guessPool;
  let evalCandidates;
  let method;

  if (allCodes.length <= 1300 && candidates.length <= 1300) {
    // True Knuth Minimax
    guessPool = allCodes;
    evalCandidates = candidates;
    method = 'knuth-minimax';
  } else if (candidates.length <= 250) {
    // Exact minimax over remaining candidates (fast on mobile)
    guessPool = candidates;
    evalCandidates = candidates;
    method = 'candidate-minimax';
  } else {
    // Large search space: deterministic stratified sample keeps turn < 25ms
    guessPool = stratifiedSample(candidates, 120);
    evalCandidates = stratifiedSample(candidates, 400);
    method = 'sampled-entropy';
  }

  const scaleFactor = candidates.length / evalCandidates.length;
  let bestGuessInt = candidates[0];
  let bestMaxBucket = Infinity;
  let bestIsCandidate = false;
  let bestEntropy = -1;

  for (let i = 0; i < guessPool.length; i++) {
    const gInt = guessPool[i];
    if (guessedSet.has(gInt)) continue;

    const { maxBucket, entropy } = evaluateGuess(gInt, evalCandidates, length);
    const isCand = guessPool === candidates ? true : sortedContains(candidates, gInt);

    // Minimax comparison:
    // 1. Strictly lower worst-case bucket size
    // 2. Prefer a valid remaining candidate (could win immediately!)
    // 3. Higher Shannon entropy (better average elimination)
    let isBetter = false;
    if (maxBucket < bestMaxBucket) {
      isBetter = true;
    } else if (maxBucket === bestMaxBucket) {
      if (isCand && !bestIsCandidate) {
        isBetter = true;
      } else if (isCand === bestIsCandidate && entropy > bestEntropy + 1e-9) {
        isBetter = true;
      }
    }

    if (isBetter) {
      bestGuessInt = gInt;
      bestMaxBucket = maxBucket;
      bestIsCandidate = isCand;
      bestEntropy = entropy;
    }
  }

  return {
    guess: unpackCode(bestGuessInt, length),
    guessInt: bestGuessInt,
    worstCase: Math.ceil(bestMaxBucket * scaleFactor),
    method
  };
}

/**
 * Choose next AI guess for the specified difficulty level: 'novice' | 'logical' | 'master'.
 */
export function chooseNextGuess(candidates, allCodes, config, aiLevel, history = []) {
  const length = config.codeLength;

  if (candidates.length === 0) {
    const fallback = generateRandomCode(config);
    return { guess: fallback, guessInt: packCode(fallback), worstCase: 0, method: 'fallback' };
  }

  if (candidates.length === 1) {
    const gInt = candidates[0];
    return { guess: unpackCode(gInt, length), guessInt: gInt, worstCase: 1, method: 'solved' };
  }

  if (aiLevel === 'master') {
    return chooseMasterGuess(candidates, allCodes, config, history);
  }

  if (aiLevel === 'novice') {
    const guessedSet = new Set(history.map((h) => packCode(h.guess)));
    const allowSlip = history.length > 0 && history.length < config.maxAttempts - 1;
    if (allowSlip && Math.random() < 0.45) {
      // Pick an unguessed valid code that may ignore part of the feedback
      for (let tries = 0; tries < 12; tries++) {
        const idx = Math.floor(Math.random() * allCodes.length);
        const gInt = allCodes[idx];
        if (!guessedSet.has(gInt)) {
          return {
            guess: unpackCode(gInt, length),
            guessInt: gInt,
            worstCase: null,
            method: 'novice-explore'
          };
        }
      }
    }
  }

  // 'logical' (and 'novice' consistent turns): uniform random from candidates
  const idx = Math.floor(Math.random() * candidates.length);
  const gInt = candidates[idx];
  return {
    guess: unpackCode(gInt, length),
    guessInt: gInt,
    worstCase: null,
    method: 'logical-random'
  };
}

/**
 * Check whether a draft guess (treated as a hypothetical secret code)
 * contradicts any previous row's feedback.
 * Returns array of { rowIndex, expected: {black, white}, actual: {black, white} }.
 */
export function findContradictions(draftCode, history, length) {
  if (!history || history.length === 0) return [];
  const draftInt = packCode(draftCode);
  const contradictions = [];

  for (let i = 0; i < history.length; i++) {
    const row = history[i];
    const guessInt = packCode(row.guess);
    const actual = scorePacked(draftInt, guessInt, length);
    if (actual.black !== row.feedback.black || actual.white !== row.feedback.white) {
      contradictions.push({
        rowIndex: i,
        expected: { black: row.feedback.black, white: row.feedback.white },
        actual
      });
    }
  }

  return contradictions;
}

/**
 * Derive plain-English logical deductions from the current remaining candidates
 * and guess history (without exposing the full answer).
 */
export function deriveDeductions(candidates, config, history = []) {
  const { codeLength, numColours, allowDuplicates } = config;
  const n = candidates.length;

  const untestedMask = new Uint8Array(numColours).fill(1);
  const zeroMatchRows = [];
  const zeroExactRows = [];
  for (let i = 0; i < history.length; i++) {
    const row = history[i];
    for (let p = 0; p < row.guess.length; p++) {
      const c = row.guess[p];
      if (c >= 0 && c < numColours) untestedMask[c] = 0;
    }
    if (row.feedback.black === 0 && row.feedback.white === 0) {
      zeroMatchRows.push(i + 1);
    } else if (row.feedback.black === 0 && row.feedback.white > 0) {
      zeroExactRows.push(i + 1);
    }
  }
  const untestedColours = [];
  for (let c = 0; c < numColours; c++) {
    if (untestedMask[c]) untestedColours.push(c);
  }

  if (n === 0) {
    return {
      lockedPositions: [],
      guaranteedColours: [],
      eliminatedColours: [],
      minColourCounts: [],
      impossiblePositions: [],
      untestedColours,
      allColoursKnown: false,
      zeroMatchRows,
      zeroExactRows,
      isExact: false
    };
  }

  const isExact = n <= 2000;
  const sample = n > 2000 ? stratifiedSample(candidates, 2000) : candidates;
  const sampleLen = sample.length;

  const posPossible = Array.from({ length: codeLength }, () => new Uint8Array(numColours));
  const appearsInAll = new Uint8Array(numColours).fill(1);
  const appearsInAny = new Uint8Array(numColours);
  const minCountArr = new Uint8Array(numColours).fill(codeLength);
  const rowCounts = new Uint8Array(numColours);

  let firstMultisetKey = null;
  let allColoursKnown = isExact;

  for (let i = 0; i < sampleLen; i++) {
    let code = sample[i];
    rowCounts.fill(0);
    for (let p = 0; p < codeLength; p++) {
      const c = code & 7;
      code >>= 3;
      if (c < numColours) {
        posPossible[p][c] = 1;
        rowCounts[c]++;
        appearsInAny[c] = 1;
      }
    }
    if (isExact) {
      for (let c = 0; c < numColours; c++) {
        if (rowCounts[c] === 0) appearsInAll[c] = 0;
        if (rowCounts[c] < minCountArr[c]) minCountArr[c] = rowCounts[c];
      }
      if (allColoursKnown) {
        let key = '';
        for (let c = 0; c < numColours; c++) key += rowCounts[c];
        if (firstMultisetKey === null) firstMultisetKey = key;
        else if (key !== firstMultisetKey) allColoursKnown = false;
      }
    }
  }

  const lockedPositions = [];
  const guaranteedColours = [];
  const eliminatedColours = [];
  const minColourCounts = [];
  const impossiblePositions = [];

  if (isExact) {
    for (let p = 0; p < codeLength; p++) {
      let count = 0;
      let lastC = -1;
      for (let c = 0; c < numColours; c++) {
        if (posPossible[p][c]) {
          count++;
          lastC = c;
        }
      }
      if (count === 1) {
        lockedPositions.push({ position: p, colour: lastC });
      }
    }

    for (let c = 0; c < numColours; c++) {
      if (appearsInAll[c]) guaranteedColours.push(c);
      if (!appearsInAny[c]) eliminatedColours.push(c);
      if (allowDuplicates && minCountArr[c] >= 2) {
        minColourCounts.push({ colour: c, minCount: minCountArr[c] });
      }
    }

    for (const c of guaranteedColours) {
      const positions = [];
      for (let p = 0; p < codeLength; p++) {
        if (!posPossible[p][c]) positions.push(p);
      }
      if (positions.length > 0 && positions.length < codeLength - 1) {
        impossiblePositions.push({ colour: c, positions });
      }
    }
  }

  return {
    lockedPositions,
    guaranteedColours,
    eliminatedColours,
    minColourCounts,
    impossiblePositions,
    untestedColours,
    allColoursKnown,
    zeroMatchRows,
    zeroExactRows,
    isExact
  };
}

/**
 * Build a gentle strategic nudge that points the player toward what to think about
 * without revealing the secret code or full suggested guess.
 */
function buildNudge(candidates, config, history, deductions) {
  if (!history || history.length === 0) {
    if (config.allowDuplicates) {
      const pattern =
        config.codeLength === 4
          ? '2 of one colour and 2 of another'
          : config.codeLength === 5
          ? '2 + 2 + 1 across three colours'
          : '2 + 2 + 1 + 1 across four colours';
      return {
        title: 'Opening Strategy',
        message: `With duplicates allowed, a balanced opener like ${pattern} splits the possibilities faster than trying all different colours.`
      };
    }
    return {
      title: 'Opening Strategy',
      message: `Start with ${config.codeLength} distinct colours to quickly test which ones belong in the code.`
    };
  }

  if (candidates.length === 1) {
    return {
      title: 'You Have Enough Clues!',
      message: 'Only 1 code fits every clue so far. Re-check your rows carefully — you can deduce the exact answer without guessing.'
    };
  }

  if (deductions.allColoursKnown) {
    return {
      title: 'Colours Solved — Now Order Them',
      message: 'You have found all the colours in the secret code! Now focus purely on swapping them into the right positions.'
    };
  }

  const lastIdx = history.length - 1;
  const lastRow = history[lastIdx];
  const lastNum = lastIdx + 1;

  if (lastRow.feedback.black === 0 && lastRow.feedback.white === 0) {
    return {
      title: `Big Clue on Row #${lastNum}`,
      message: `Look closely at Row #${lastNum}: a zero-match row eliminates every colour you placed there.`
    };
  }

  if (lastRow.feedback.black === 0 && lastRow.feedback.white > 0) {
    return {
      title: `Position Clue on Row #${lastNum}`,
      message: `Row #${lastNum} has right colours in the wrong spots — none of those pegs can stay in those columns.`
    };
  }

  if (deductions.lockedPositions.length > 0) {
    return {
      title: 'A Slot Is Locked',
      message: 'Your clues already pin down at least one exact position. Check which colour only fits in a single slot.'
    };
  }

  if (deductions.untestedColours.length > 0 && history.length <= 3) {
    const cnt = deductions.untestedColours.length;
    return {
      title: 'Test Unseen Colours',
      message: `You still have ${cnt} untested colour${cnt === 1 ? '' : 's'}. Mixing them into your next guess will rule them in or out quickly.`
    };
  }

  if (deductions.guaranteedColours.length > 0) {
    return {
      title: 'Shift Confirmed Colours',
      message: 'At least one colour is guaranteed to be in the code. Try moving it to a different slot while testing other possibilities.'
    };
  }

  return {
    title: 'Compare Your Clues',
    message: 'Compare your last two rows and notice how changing individual pegs shifted the Exact vs Misplaced count.'
  };
}

/**
 * Build structured logical explanation data derived from the player's own clues.
 * Leaves room for deduction: reveals at most one locked position even when several are known.
 */
function buildExplanation(candidates, config, history, deductions) {
  let summary;
  if (!history || history.length === 0) {
    summary = 'No clues yet — submit a first guess to start eliminating possibilities.';
  } else if (candidates.length === 1) {
    summary = 'Every other possibility has been eliminated — only 1 code matches all your clues.';
  } else if (deductions.allColoursKnown) {
    summary = `All colours in the secret code are confirmed! ${candidates.length.toLocaleString()} arrangements remain.`;
  } else if (!deductions.isExact) {
    summary = `${candidates.length.toLocaleString()} possibilities remain. Test more colours and watch for 0-match or 0-exact rows.`;
  } else {
    summary = `Your clues narrow the pool to ${candidates.length.toLocaleString()} possible codes.`;
  }

  // Sort impossible positions to show the most informative ones first (at most 2)
  const sortedImpossible = deductions.impossiblePositions
    .slice()
    .sort((a, b) => b.positions.length - a.positions.length)
    .slice(0, 2);

  return {
    summary,
    isExact: deductions.isExact,
    allColoursKnown: deductions.allColoursKnown,
    eliminatedColours: deductions.eliminatedColours,
    zeroMatchRows: deductions.zeroMatchRows,
    zeroExactRows: deductions.zeroExactRows,
    guaranteedColours: deductions.guaranteedColours,
    minColourCounts: deductions.minColourCounts,
    impossiblePositions: sortedImpossible,
    untestedColours: deductions.untestedColours,
    singleLockedHint: deductions.lockedPositions.length > 0 ? deductions.lockedPositions[0] : null,
    totalLockedCount: deductions.lockedPositions.length
  };
}

/**
 * Build a progressive 3-level Coach hint:
 * - nudge (Level 1): strategic prompt with zero peg spoilers
 * - explanation (Level 2): logical deductions from clues (at most 1 locked slot)
 * - suggestedGuess (Level 3): optimal next move / answer when explicitly requested
 */
export function buildCoachHint(candidates, allCodes, config, history) {
  const rec = chooseMasterGuess(candidates, allCodes, config, history);
  const deductions = deriveDeductions(candidates, config, history);
  const nudge = buildNudge(candidates, config, history, deductions);
  const explanation = buildExplanation(candidates, config, history, deductions);
  return {
    suggestedGuess: rec.guess,
    remainingCount: candidates.length,
    worstCaseAfter: rec.worstCase,
    method: rec.method,
    deductions,
    nudge,
    explanation
  };
}

/**
 * Compute post-game efficiency breakdown comparing player's elimination curve
 * against the Master AI cracking the same secret code.
 */
export function analyzeGame(secretCode, history, config) {
  const length = config.codeLength;
  const secretInt = packCode(secretCode);
  const allCodes = generateSearchSpace(config);
  const initialCount = allCodes.length;

  // Replay player's guesses
  let candidates = allCodes;
  const turnBreakdown = [];
  for (let i = 0; i < history.length; i++) {
    const row = history[i];
    const before = candidates.length;
    const gInt = packCode(row.guess);
    const filtered = filterCandidates(candidates, gInt, row.feedback, length);
    const after = filtered.length;
    const eliminatedPct = before > 0 ? Math.round(((before - after) / before) * 100) : 0;
    turnBreakdown.push({
      turn: i + 1,
      guess: row.guess.slice(),
      feedback: { ...row.feedback },
      before,
      after,
      eliminatedPct
    });
    candidates = filtered;
  }

  // Run Master AI against the same secret code
  let aiCandidates = allCodes;
  const aiTurns = [];
  const aiLimit = Math.max(config.maxAttempts, 12);
  let aiWon = false;

  for (let t = 0; t < aiLimit; t++) {
    const choice = chooseNextGuess(aiCandidates, allCodes, config, 'master', aiTurns);
    const fb = scorePacked(secretInt, choice.guessInt, length);
    const before = aiCandidates.length;
    aiCandidates = filterCandidates(aiCandidates, choice.guessInt, fb, length);
    aiTurns.push({
      turn: t + 1,
      guess: choice.guess,
      feedback: fb,
      before,
      after: aiCandidates.length
    });
    if (fb.black === length) {
      aiWon = true;
      break;
    }
  }

  return {
    initialCount,
    turnBreakdown,
    aiGuessesCount: aiTurns.length,
    aiWon,
    aiTurns
  };
}
