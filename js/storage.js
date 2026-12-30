/**
 * Safe localStorage persistence with strict schema validation and bounds checking
 * so corrupted or tampered storage data cannot cause runtime errors or memory exhaustion.
 */

import { CUSTOM_LIMITS, MODES, PRESETS, AI_LEVELS, THEMES } from './config.js';

const PREFS_KEY = 'colour_code_prefs_v1';
const STATS_KEY = 'colour_code_stats_v1';

const VALID_THEMES = new Set(THEMES.map((t) => t.id));
const VALID_MODES = new Set(Object.keys(MODES));
const VALID_PRESETS = new Set([...Object.keys(PRESETS), 'custom']);
const VALID_AI_LEVELS = new Set(Object.keys(AI_LEVELS));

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

function clampInt(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  const i = Math.trunc(n);
  if (i < min) return min;
  if (i > max) return max;
  return i;
}

function safeNonNegInt(val) {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.trunc(n);
}

function isPlainObject(val) {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function sanitizeCustomConfig(raw) {
  const d = DEFAULT_PREFS.customConfig;
  const src = isPlainObject(raw) ? raw : {};
  return {
    id: 'custom',
    label: 'Custom',
    codeLength: clampInt(src.codeLength, CUSTOM_LIMITS.codeLength.min, CUSTOM_LIMITS.codeLength.max, d.codeLength),
    numColours: clampInt(src.numColours, CUSTOM_LIMITS.numColours.min, CUSTOM_LIMITS.numColours.max, d.numColours),
    allowDuplicates: typeof src.allowDuplicates === 'boolean' ? src.allowDuplicates : d.allowDuplicates,
    maxAttempts: clampInt(src.maxAttempts, CUSTOM_LIMITS.maxAttempts.min, CUSTOM_LIMITS.maxAttempts.max, d.maxAttempts)
  };
}

function sanitizePrefs(raw) {
  const src = isPlainObject(raw) ? raw : {};
  return {
    theme: VALID_THEMES.has(src.theme) ? src.theme : DEFAULT_PREFS.theme,
    colourblind: typeof src.colourblind === 'boolean' ? src.colourblind : DEFAULT_PREFS.colourblind,
    soundEnabled: typeof src.soundEnabled === 'boolean' ? src.soundEnabled : DEFAULT_PREFS.soundEnabled,
    coachEnabled: typeof src.coachEnabled === 'boolean' ? src.coachEnabled : DEFAULT_PREFS.coachEnabled,
    dragEnabled: typeof src.dragEnabled === 'boolean' ? src.dragEnabled : DEFAULT_PREFS.dragEnabled,
    lastMode: VALID_MODES.has(src.lastMode) ? src.lastMode : DEFAULT_PREFS.lastMode,
    lastPreset: VALID_PRESETS.has(src.lastPreset) ? src.lastPreset : DEFAULT_PREFS.lastPreset,
    customConfig: sanitizeCustomConfig(src.customConfig),
    aiLevel: VALID_AI_LEVELS.has(src.aiLevel) ? src.aiLevel : DEFAULT_PREFS.aiLevel,
    manualFeedback: typeof src.manualFeedback === 'boolean' ? src.manualFeedback : DEFAULT_PREFS.manualFeedback
  };
}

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

function sanitizeBucket(raw) {
  const out = createEmptyBucket();
  if (!isPlainObject(raw)) return out;

  out.played = safeNonNegInt(raw.played);
  out.won = safeNonNegInt(raw.won);
  out.currentStreak = safeNonNegInt(raw.currentStreak);
  out.bestStreak = safeNonNegInt(raw.bestStreak);
  out.totalGuessesOnWins = safeNonNegInt(raw.totalGuessesOnWins);

  if (isPlainObject(raw.guessDistribution)) {
    const cleanDist = {};
    for (let g = 1; g <= CUSTOM_LIMITS.maxAttempts.max; g++) {
      const key = String(g);
      if (Object.prototype.hasOwnProperty.call(raw.guessDistribution, key)) {
        const count = safeNonNegInt(raw.guessDistribution[key]);
        if (count > 0) cleanDist[key] = count;
      }
    }
    out.guessDistribution = cleanDist;
  }

  return out;
}

function sanitizeRecentGame(raw) {
  if (!isPlainObject(raw)) return null;
  if (!VALID_MODES.has(raw.mode) || !VALID_PRESETS.has(raw.presetId)) return null;
  const maxAttempts = clampInt(raw.maxAttempts, CUSTOM_LIMITS.maxAttempts.min, CUSTOM_LIMITS.maxAttempts.max, 10);
  const guesses = clampInt(raw.guesses, 0, maxAttempts, 0);
  const aiBenchmark =
    raw.aiBenchmark === null || raw.aiBenchmark === undefined
      ? null
      : clampInt(raw.aiBenchmark, 0, 20, 0);
  const aiLevel = VALID_AI_LEVELS.has(raw.aiLevel) ? raw.aiLevel : null;
  return {
    ts: safeNonNegInt(raw.ts),
    mode: raw.mode,
    presetId: raw.presetId,
    won: Boolean(raw.won),
    guesses,
    maxAttempts,
    aiBenchmark,
    aiLevel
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
  return sanitizePrefs(safeRead(PREFS_KEY, {}));
}

export function savePrefs(prefs) {
  safeWrite(PREFS_KEY, sanitizePrefs(prefs));
}

export function loadStats() {
  const base = createDefaultStats();
  const saved = safeRead(STATS_KEY, null);
  if (!isPlainObject(saved)) return base;

  if (isPlainObject(saved.byPreset)) {
    for (const key of Object.keys(base.byPreset)) {
      if (Object.prototype.hasOwnProperty.call(saved.byPreset, key)) {
        base.byPreset[key] = sanitizeBucket(saved.byPreset[key]);
      }
    }
  }
  if (isPlainObject(saved.byMode)) {
    for (const key of Object.keys(base.byMode)) {
      if (Object.prototype.hasOwnProperty.call(saved.byMode, key)) {
        base.byMode[key] = sanitizeBucket(saved.byMode[key]);
      }
    }
  }
  if (Array.isArray(saved.recentGames)) {
    base.recentGames = saved.recentGames
      .slice(0, 20)
      .map(sanitizeRecentGame)
      .filter(Boolean);
  }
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
  if (mode === 'codebreaker' && VALID_PRESETS.has(presetId)) {
    const pBucket = stats.byPreset[presetId] || (stats.byPreset[presetId] = createEmptyBucket());
    applyResultToBucket(pBucket, won, guesses);
  }

  if (VALID_MODES.has(mode)) {
    const mBucket = stats.byMode[mode] || (stats.byMode[mode] = createEmptyBucket());
    applyResultToBucket(mBucket, won, guesses);
  }

  const entry = sanitizeRecentGame({
    ts: Date.now(),
    mode,
    presetId,
    won,
    guesses,
    maxAttempts,
    aiBenchmark,
    aiLevel
  });
  if (entry) {
    stats.recentGames.unshift(entry);
    stats.recentGames = stats.recentGames.slice(0, 20);
  }

  saveStats(stats);
  return stats;
}

export function clearStats() {
  const empty = createDefaultStats();
  saveStats(empty);
  return empty;
}
