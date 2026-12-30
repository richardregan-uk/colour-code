/**
 * Safe localStorage persistence for preferences, stats, and recent game history.
 */

const PREFS_KEY = 'colour_code_prefs_v1';
const STATS_KEY = 'colour_code_stats_v1';

const DEFAULT_PREFS = {
  theme: 'tabletop-wood',
  colourblind: false,
  soundEnabled: true,
  coachEnabled: true,
  dragEnabled: true,
  lastMode: 'codebreaker',
  lastPreset: 'classic',
  customConfig: {
    id: 'custom',
    label: 'Custom',
    codeLength: 4,
    numColours: 7,
    allowDuplicates: true,
    maxAttempts: 10
  },
  aiLevel: 'master',
  manualFeedback: false
};

function createEmptyBucket() {
  return {
    played: 0,
    won: 0,
    currentStreak: 0,
    bestStreak: 0,
    totalGuessesOnWins: 0,
    guessDistribution: {}
  };
}

function createDefaultStats() {
  return {
    byPreset: {
      easy: createEmptyBucket(),
      classic: createEmptyBucket(),
      hard: createEmptyBucket(),
      custom: createEmptyBucket()
    },
    byMode: {
      codebreaker: createEmptyBucket(),
      codemaker: createEmptyBucket(),
      passplay: createEmptyBucket()
    },
    recentGames: []
  };
}

function safeRead(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function safeWrite(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota or private mode errors
  }
}

export function loadPrefs() {
  const saved = safeRead(PREFS_KEY, {});
  return {
    ...DEFAULT_PREFS,
    ...saved,
    customConfig: {
      ...DEFAULT_PREFS.customConfig,
      ...(saved.customConfig || {})
    }
  };
}

export function savePrefs(prefs) {
  safeWrite(PREFS_KEY, prefs);
}

export function loadStats() {
  const base = createDefaultStats();
  const saved = safeRead(STATS_KEY, null);
  if (!saved) return base;

  const mergeBucket = (target, src) => {
    if (!src) return target;
    return {
      ...target,
      ...src,
      guessDistribution: { ...(src.guessDistribution || {}) }
    };
  };

  for (const key of Object.keys(base.byPreset)) {
    base.byPreset[key] = mergeBucket(base.byPreset[key], saved.byPreset?.[key]);
  }
  for (const key of Object.keys(base.byMode)) {
    base.byMode[key] = mergeBucket(base.byMode[key], saved.byMode?.[key]);
  }
  base.recentGames = Array.isArray(saved.recentGames) ? saved.recentGames.slice(0, 20) : [];
  return base;
}

export function saveStats(stats) {
  safeWrite(STATS_KEY, stats);
}

function applyResultToBucket(bucket, won, guesses) {
  bucket.played += 1;
  if (won) {
    bucket.won += 1;
    bucket.currentStreak += 1;
    if (bucket.currentStreak > bucket.bestStreak) {
      bucket.bestStreak = bucket.currentStreak;
    }
    bucket.totalGuessesOnWins += guesses;
    const key = String(guesses);
    bucket.guessDistribution[key] = (bucket.guessDistribution[key] || 0) + 1;
  } else {
    bucket.currentStreak = 0;
  }
}

export function recordGameResult({ mode, presetId, won, guesses, maxAttempts, aiBenchmark = null, aiLevel = null }) {
  const stats = loadStats();

  // Only count solo Codebreaker games toward streak/guess distribution in preset buckets,
  // while still tracking total played in mode buckets for every mode.
  if (mode === 'codebreaker') {
    const pBucket = stats.byPreset[presetId] || (stats.byPreset[presetId] = createEmptyBucket());
    applyResultToBucket(pBucket, won, guesses);
  }

  const mBucket = stats.byMode[mode] || (stats.byMode[mode] = createEmptyBucket());
  applyResultToBucket(mBucket, won, guesses);

  stats.recentGames.unshift({
    ts: Date.now(),
    mode,
    presetId,
    won,
    guesses,
    maxAttempts,
    aiBenchmark,
    aiLevel
  });
  stats.recentGames = stats.recentGames.slice(0, 20);

  saveStats(stats);
  return stats;
}

export function clearStats() {
  const empty = createDefaultStats();
  saveStats(empty);
  return empty;
}
