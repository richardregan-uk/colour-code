import { COLOURS, PRESETS, MODES, AI_LEVELS, THEMES } from './config.js';
import {
  packCode,
  scoreCodes,
  generateSearchSpace,
  filterCandidates,
  generateRandomCode,
  chooseNextGuess,
  findContradictions,
  buildCoachHint,
  analyzeGame
} from './solver.js';
import {
  setSoundEnabled,
  playPegPlace,
  playPegRemove,
  playSubmit,
  playWin,
  playLoss,
  playError
} from './audio.js';
import { loadPrefs, savePrefs, loadStats, recordGameResult, clearStats } from './storage.js';
import { attachDragController } from './drag.js';
import {
  buildPegElement,
  buildMiniPeg,
  buildFeedbackCluster,
  colourNameList,
  escapeHtml,
  renderNewGameModal,
  renderSecretPickerModal,
  renderPostGameModal,
  renderStatsModal,
  renderHelpModal
} from './ui.js';

// App Elements
const elHeaderBadges = document.getElementById('header-badges');
const elStatusBanner = document.getElementById('status-banner-slot');
const elGameBoard = document.getElementById('game-board');
const elSecretShield = document.getElementById('secret-shield');
const elRowsList = document.getElementById('rows-list');
const elPaletteTray = document.getElementById('palette-tray');
const elCoachPanel = document.getElementById('coach-panel');
const elAiPanel = document.getElementById('ai-panel');
const elThemePills = document.getElementById('theme-pills');
const elToggleDrag = document.getElementById('toggle-drag-enabled');
const elModalRoot = document.getElementById('modal-root');
const elHandoffRoot = document.getElementById('handoff-root');
const elToastRoot = document.getElementById('toast-root');

const btnInstall = document.getElementById('btn-install');
const btnNewGame = document.getElementById('btn-new-game');
const btnCoachToggle = document.getElementById('btn-coach-toggle');
const btnCbToggle = document.getElementById('btn-cb-toggle');
const btnSoundToggle = document.getElementById('btn-sound-toggle');
const elSoundIcon = document.getElementById('sound-icon');
const btnStats = document.getElementById('btn-stats');
const btnHelp = document.getElementById('btn-help');

// Persisted preferences & runtime state
let prefs = loadPrefs();
let stats = loadStats();
let deferredInstallPrompt = null;
let toastTimer = null;
let autoPlayTimer = null;

function resolveConfig(presetId, customConfig) {
  if (presetId === 'custom') {
    return { ...customConfig, id: 'custom', label: 'Custom' };
  }
  return { ...(PRESETS[presetId] || PRESETS.classic) };
}

const state = {
  mode: prefs.lastMode || 'codebreaker',
  presetId: prefs.lastPreset || 'classic',
  config: resolveConfig(prefs.lastPreset, prefs.customConfig),
  aiLevel: prefs.aiLevel || 'master',
  manualFeedback: Boolean(prefs.manualFeedback),
  secretCode: [],
  history: [], // [{ guess: number[], feedback: { black, white }, aiMeta? }]
  draft: [],
  selectedSlot: 0,
  status: 'playing', // 'setup' | 'handoff' | 'playing' | 'won' | 'lost'
  allCodes: new Int32Array(0),
  candidates: new Int32Array(0),
  contradictions: [],
  coachHint: null,
  coachHintLevel: 0, // 0 = none, 1 = nudge, 2 = explanation, 3 = suggested move
  lastAnalysis: null,
  // Codemaker specific
  pendingAiGuess: null,
  pendingAiMeta: null,
  manualBlack: 0,
  manualWhite: 0,
  manualError: '',
  autoPlaying: false
};

function showToast(msg, duration = 2200) {
  clearTimeout(toastTimer);
  elToastRoot.innerHTML = `<div class="toast">${escapeHtml(msg)}</div>`;
  toastTimer = setTimeout(() => {
    elToastRoot.innerHTML = '';
  }, duration);
}

function stopAutoPlay() {
  if (autoPlayTimer) {
    clearTimeout(autoPlayTimer);
    autoPlayTimer = null;
  }
  state.autoPlaying = false;
}

function applyTheme(themeId, skipRender = false) {
  const valid = THEMES.find((t) => t.id === themeId) ? themeId : 'tabletop-wood';
  prefs.theme = valid;
  document.documentElement.setAttribute('data-theme', valid);
  const meta = THEMES.find((t) => t.id === valid);
  const metaEl = document.getElementById('meta-theme-color');
  if (meta && metaEl) metaEl.setAttribute('content', meta.metaColor);
  savePrefs(prefs);
  renderThemePills();
  if (!skipRender) renderAll();
}

function applyColourblind(enabled) {
  prefs.colourblind = Boolean(enabled);
  document.body.classList.toggle('colourblind', prefs.colourblind);
  btnCbToggle.classList.toggle('active', prefs.colourblind);
  btnCbToggle.setAttribute('aria-pressed', String(prefs.colourblind));
  savePrefs(prefs);
}

function applySound(enabled) {
  prefs.soundEnabled = Boolean(enabled);
  setSoundEnabled(prefs.soundEnabled);
  btnSoundToggle.classList.toggle('active', prefs.soundEnabled);
  btnSoundToggle.setAttribute('aria-pressed', String(prefs.soundEnabled));
  elSoundIcon.textContent = prefs.soundEnabled ? '🔊' : '🔇';
  savePrefs(prefs);
}

function applyCoachToggle(enabled, skipRender = false) {
  prefs.coachEnabled = Boolean(enabled);
  btnCoachToggle.classList.toggle('active', prefs.coachEnabled);
  btnCoachToggle.setAttribute('aria-pressed', String(prefs.coachEnabled));
  savePrefs(prefs);
  if (!skipRender) {
    renderCoachPanel();
    renderStatusBanner();
    renderRows();
  }
}

let dragController = null;
function applyDragEnabled(enabled) {
  prefs.dragEnabled = Boolean(enabled);
  document.body.classList.toggle('drag-disabled', !prefs.dragEnabled);
  if (elToggleDrag) elToggleDrag.checked = prefs.dragEnabled;
  if (!prefs.dragEnabled) {
    dragController?.abort();
  }
  savePrefs(prefs);
}

function resetSolver() {
  state.allCodes = generateSearchSpace(state.config);
  state.candidates = state.allCodes;
  state.contradictions = [];
  state.coachHint = null;
  state.coachHintLevel = 0;
  state.lastAnalysis = null;
}

function startNewRound({ mode, presetId, customConfig, aiLevel, manualFeedback, presetSecret = null }) {
  stopAutoPlay();

  if (mode) {
    state.mode = mode;
    prefs.lastMode = mode;
  }
  if (presetId) {
    state.presetId = presetId;
    prefs.lastPreset = presetId;
  }
  if (customConfig) {
    prefs.customConfig = { ...customConfig };
  }
  if (aiLevel) {
    state.aiLevel = aiLevel;
    prefs.aiLevel = aiLevel;
  }
  if (manualFeedback !== undefined) {
    state.manualFeedback = Boolean(manualFeedback);
    prefs.manualFeedback = state.manualFeedback;
  }
  savePrefs(prefs);

  state.config = resolveConfig(state.presetId, prefs.customConfig);
  state.history = [];
  state.draft = new Array(state.config.codeLength).fill(null);
  state.selectedSlot = 0;
  state.pendingAiGuess = null;
  state.pendingAiMeta = null;
  state.manualBlack = 0;
  state.manualWhite = 0;
  state.manualError = '';
  elHandoffRoot.innerHTML = '';

  resetSolver();

  if (state.mode === 'codebreaker') {
    state.secretCode = presetSecret || generateRandomCode(state.config);
    state.status = 'playing';
    renderAll();
    scrollToActiveRow();
    return;
  }

  if (state.mode === 'codemaker') {
    if (presetSecret) {
      state.secretCode = presetSecret.slice();
      state.status = 'playing';
      renderAll();
      if (state.manualFeedback) {
        prepareNextAiGuess();
      } else {
        executeAiAutoTurn();
      }
    } else {
      state.secretCode = generateRandomCode(state.config);
      state.status = 'setup';
      renderAll();
      openSecretPicker('codemaker');
    }
    return;
  }

  if (state.mode === 'passplay') {
    if (presetSecret) {
      state.secretCode = presetSecret.slice();
      state.status = 'handoff';
      renderAll();
      showHandoffOverlay();
    } else {
      state.secretCode = [];
      state.status = 'setup';
      renderAll();
      openSecretPicker('passplay');
    }
  }
}

function openSecretPicker(targetMode) {
  const isCodemaker = targetMode === 'codemaker';
  renderSecretPickerModal({
    modalRoot: elModalRoot,
    title: isCodemaker ? 'Set Your Secret Code' : 'Player 1: Set Secret Code',
    subtitle: isCodemaker
      ? `Pick ${state.config.codeLength} pegs for the ${AI_LEVELS[state.aiLevel].label} AI to crack${state.manualFeedback ? ' (you will place feedback pegs each turn)' : ''}.`
      : `Pick ${state.config.codeLength} pegs while the Codebreaker looks away. You’ll get a privacy handoff screen next.`,
    confirmLabel: isCodemaker ? 'Lock Code & Start AI' : 'Lock Secret Code',
    config: state.config,
    theme: prefs.theme,
    generateRandomCode,
    onConfirm: (code) => {
      playSubmit(prefs.theme);
      state.secretCode = code;
      if (isCodemaker) {
        state.status = 'playing';
        renderAll();
        if (state.manualFeedback) {
          prepareNextAiGuess();
        } else {
          executeAiAutoTurn();
        }
      } else {
        state.status = 'handoff';
        renderAll();
        showHandoffOverlay();
      }
    },
    onCancel: () => {
      // Revert to playable Codebreaker game if setup was cancelled
      if (state.status === 'setup') {
        startNewRound({ mode: 'codebreaker' });
      }
    }
  });
}

function showHandoffOverlay() {
  elHandoffRoot.innerHTML = `
    <div class="handoff-overlay" role="dialog" aria-modal="true" aria-labelledby="ho-title">
      <div class="handoff-card">
        <div style="font-size:2.4rem;" aria-hidden="true">🔒</div>
        <h2 id="ho-title">Secret Code Locked!</h2>
        <p>Hand the device to <strong>Player 2 (Codebreaker)</strong>. The secret code stays hidden until the game ends.</p>
        <button type="button" class="btn btn-primary btn-block" id="btn-handoff-ready">Ready to Crack</button>
      </div>
    </div>
  `;
  elHandoffRoot.querySelector('#btn-handoff-ready').addEventListener('click', () => {
    playPegPlace(prefs.theme);
    elHandoffRoot.innerHTML = '';
    state.status = 'playing';
    renderAll();
    scrollToActiveRow();
  });
}

function updateContradictions() {
  if (
    state.mode !== 'codemaker' &&
    prefs.coachEnabled &&
    state.status === 'playing' &&
    state.history.length > 0 &&
    state.draft.every((v) => v !== null)
  ) {
    state.contradictions = findContradictions(state.draft, state.history, state.config.codeLength);
  } else {
    state.contradictions = [];
  }
}

function findNextEmptySlot(fromIdx) {
  const len = state.config.codeLength;
  for (let i = 0; i < len; i++) {
    const idx = (fromIdx + i) % len;
    if (state.draft[idx] === null) return idx;
  }
  return -1;
}

function placeColourInDraft(colourId, slotIndex = state.selectedSlot) {
  if (state.status !== 'playing' || state.mode === 'codemaker') return;
  if (slotIndex < 0 || slotIndex >= state.config.codeLength) return;

  if (!state.config.allowDuplicates) {
    const existingIdx = state.draft.indexOf(colourId);
    if (existingIdx !== -1 && existingIdx !== slotIndex) {
      // Gently swap if dragging/placing a duplicate when duplicates are disallowed
      playError(prefs.theme);
      showToast('Duplicates are off in this difficulty');
      return;
    }
  }

  state.draft[slotIndex] = colourId;
  playPegPlace(prefs.theme);

  const next = findNextEmptySlot(slotIndex + 1);
  state.selectedSlot = next !== -1 ? next : slotIndex;

  updateContradictions();
  renderRows();
  renderPaletteTray();
  renderStatusBanner();
}

function swapDraftSlots(fromIdx, toIdx) {
  if (state.status !== 'playing' || state.mode === 'codemaker') return;
  const tmp = state.draft[toIdx];
  state.draft[toIdx] = state.draft[fromIdx];
  state.draft[fromIdx] = tmp;
  state.selectedSlot = toIdx;
  playPegPlace(prefs.theme);
  updateContradictions();
  renderRows();
  renderPaletteTray();
  renderStatusBanner();
}

function clearDraftSlot(slotIndex) {
  if (state.status !== 'playing' || state.mode === 'codemaker') return;
  if (state.draft[slotIndex] !== null) {
    state.draft[slotIndex] = null;
    playPegRemove(prefs.theme);
  }
  state.selectedSlot = slotIndex;
  updateContradictions();
  renderRows();
  renderPaletteTray();
  renderStatusBanner();
}

function clearEntireDraft() {
  if (state.status !== 'playing' || state.mode === 'codemaker') return;
  state.draft = new Array(state.config.codeLength).fill(null);
  state.selectedSlot = 0;
  state.contradictions = [];
  playPegRemove(prefs.theme);
  renderRows();
  renderPaletteTray();
  renderStatusBanner();
}

function submitGuess() {
  if (state.status !== 'playing' || state.mode === 'codemaker') return;
  if (state.draft.some((v) => v === null)) {
    playError(prefs.theme);
    const activeRow = elRowsList.querySelector('.board-row.active');
    if (activeRow) {
      activeRow.classList.remove('shake');
      void activeRow.offsetWidth;
      activeRow.classList.add('shake');
    }
    showToast(`Fill all ${state.config.codeLength} pegs first`);
    return;
  }

  const guess = state.draft.slice();
  const feedback = scoreCodes(state.secretCode, guess);
  state.history.push({ guess, feedback });
  state.candidates = filterCandidates(state.candidates, packCode(guess), feedback, state.config.codeLength);
  state.coachHint = null;
  state.coachHintLevel = 0;
  state.contradictions = [];
  state.draft = new Array(state.config.codeLength).fill(null);
  state.selectedSlot = 0;

  if (feedback.black === state.config.codeLength) {
    finishGame(true);
    return;
  }

  if (state.history.length >= state.config.maxAttempts) {
    finishGame(false);
    return;
  }

  playSubmit(prefs.theme);
  renderAll();
  scrollToActiveRow();
}

// --- Codemaker AI Logic ---
function prepareNextAiGuess() {
  if (state.status !== 'playing' || state.mode !== 'codemaker') return;
  const choice = chooseNextGuess(state.candidates, state.allCodes, state.config, state.aiLevel, state.history);
  state.pendingAiGuess = choice.guess;
  state.pendingAiMeta = {
    remainingBefore: state.candidates.length,
    method: choice.method,
    worstCase: choice.worstCase
  };
  state.manualBlack = 0;
  state.manualWhite = 0;
  state.manualError = '';
  playPegPlace(prefs.theme);
  renderAll();
  scrollToActiveRow();
}

function executeAiAutoTurn() {
  if (state.status !== 'playing' || state.mode !== 'codemaker') return;

  const choice = chooseNextGuess(state.candidates, state.allCodes, state.config, state.aiLevel, state.history);
  const guess = choice.guess;
  const feedback = scoreCodes(state.secretCode, guess);
  const remainingBefore = state.candidates.length;
  state.candidates = filterCandidates(state.candidates, packCode(guess), feedback, state.config.codeLength);
  const remainingAfter = state.candidates.length;

  state.history.push({
    guess,
    feedback,
    aiMeta: {
      remainingBefore,
      remainingAfter,
      method: choice.method
    }
  });
  state.pendingAiGuess = null;
  state.pendingAiMeta = null;

  if (feedback.black === state.config.codeLength) {
    stopAutoPlay();
    finishGame(true);
    return;
  }

  if (state.history.length >= state.config.maxAttempts) {
    stopAutoPlay();
    finishGame(false);
    return;
  }

  playSubmit(prefs.theme);
  renderAll();
  scrollToActiveRow();

  if (state.autoPlaying) {
    autoPlayTimer = setTimeout(executeAiAutoTurn, 900);
  }
}

function submitManualFeedback() {
  if (state.status !== 'playing' || state.mode !== 'codemaker' || !state.pendingAiGuess) return;

  const expected = scoreCodes(state.secretCode, state.pendingAiGuess);
  const submitted = { black: state.manualBlack, white: state.manualWhite };

  if (submitted.black !== expected.black || submitted.white !== expected.white) {
    playError(prefs.theme);
    state.manualError = 'Check again — count exact position matches first, then misplaced colours (each peg counted once).';
    const activeRow = elRowsList.querySelector('.board-row.active');
    if (activeRow) {
      activeRow.classList.remove('shake');
      void activeRow.offsetWidth;
      activeRow.classList.add('shake');
    }
    renderPaletteTray();
    renderStatusBanner();
    return;
  }

  const guess = state.pendingAiGuess;
  const remainingBefore = state.candidates.length;
  state.candidates = filterCandidates(state.candidates, packCode(guess), submitted, state.config.codeLength);
  const remainingAfter = state.candidates.length;

  state.history.push({
    guess,
    feedback: submitted,
    aiMeta: {
      remainingBefore,
      remainingAfter,
      method: state.pendingAiMeta?.method || 'manual'
    }
  });
  state.pendingAiGuess = null;
  state.pendingAiMeta = null;
  state.manualBlack = 0;
  state.manualWhite = 0;
  state.manualError = '';

  if (submitted.black === state.config.codeLength) {
    finishGame(true);
    return;
  }

  if (state.history.length >= state.config.maxAttempts) {
    finishGame(false);
    return;
  }

  playSubmit(prefs.theme);
  prepareNextAiGuess();
}

function showCorrectManualScore() {
  if (!state.pendingAiGuess) return;
  const expected = scoreCodes(state.secretCode, state.pendingAiGuess);
  state.manualBlack = expected.black;
  state.manualWhite = expected.white;
  state.manualError = '';
  playPegPlace(prefs.theme);
  renderPaletteTray();
  renderStatusBanner();
}

function finishGame(won) {
  stopAutoPlay();
  state.status = won ? 'won' : 'lost';

  if (won) playWin(prefs.theme);
  else playLoss(prefs.theme);

  let analysis = null;
  if (state.mode !== 'codemaker') {
    analysis = analyzeGame(state.secretCode, state.history, state.config);
  }
  state.lastAnalysis = analysis;

  stats = recordGameResult({
    mode: state.mode,
    presetId: state.presetId,
    won,
    guesses: state.history.length,
    maxAttempts: state.config.maxAttempts,
    aiBenchmark: analysis?.aiGuessesCount ?? null,
    aiLevel: state.mode === 'codemaker' ? state.aiLevel : null
  });

  renderAll();

  setTimeout(() => {
    renderPostGameModal({
      modalRoot: elModalRoot,
      mode: state.mode,
      won,
      guesses: state.history.length,
      maxAttempts: state.config.maxAttempts,
      secretCode: state.secretCode,
      analysis,
      aiLevel: state.aiLevel,
      theme: prefs.theme,
      onPlayAgain: () => startNewRound({}),
      onChangeSetup: () => openNewGameModal(),
      onClose: () => {}
    });
  }, 420);
}

function requestHintLevel(level, scrollToPanel = false) {
  if (state.status !== 'playing' || state.mode === 'codemaker') return;
  if (!state.coachHint) {
    state.coachHint = buildCoachHint(state.candidates, state.allCodes, state.config, state.history);
  }
  state.coachHintLevel = level;
  playPegPlace(prefs.theme);
  renderCoachPanel();

  if (scrollToPanel && window.innerWidth < 900) {
    elCoachPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  const label =
    level === 1
      ? 'Nudge ready'
      : level === 2
      ? 'Explanation ready'
      : state.candidates.length === 1
      ? 'Answer revealed'
      : 'Suggested move shown';
  showToast(label);
}

function stepHint(scrollToPanel = false) {
  if (state.status !== 'playing' || state.mode === 'codemaker') return;
  // Never auto-jump to Level 3 (Show Move / Reveal Answer) so the answer isn't spoiled accidentally.
  const nextLevel = state.coachHintLevel === 0 ? 1 : 2;
  requestHintLevel(nextLevel, scrollToPanel);
}

function fillHintSuggestion() {
  if (!state.coachHint || state.status !== 'playing' || state.mode === 'codemaker') return;
  state.draft = state.coachHint.suggestedGuess.slice();
  state.selectedSlot = 0;
  playPegPlace(prefs.theme);
  updateContradictions();
  renderRows();
  renderPaletteTray();
  renderStatusBanner();
}

function scrollToActiveRow() {
  requestAnimationFrame(() => {
    const active = elRowsList.querySelector('.board-row.active');
    if (active) {
      active.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  });
}

// --- Rendering ---
function renderHeaderBadges() {
  const modeLabel = MODES[state.mode]?.label || state.mode;
  const presetLabel = state.config.label;
  const badges = [
    `<span class="badge">${escapeHtml(modeLabel)}</span>`,
    `<span class="badge">${escapeHtml(presetLabel)} ${state.config.codeLength}/${state.config.numColours}</span>`
  ];
  if (state.mode === 'codemaker') {
    badges.push(`<span class="badge">${escapeHtml(AI_LEVELS[state.aiLevel].label)} AI</span>`);
  }
  elHeaderBadges.innerHTML = badges.join('');
}

function renderStatusBanner() {
  if (state.status === 'won' || state.status === 'lost') {
    const isWin = state.status === 'won';
    const msg =
      state.mode === 'codemaker'
        ? isWin
          ? `The ${AI_LEVELS[state.aiLevel].label} AI cracked your code in ${state.history.length} tries.`
          : `You stumped the ${AI_LEVELS[state.aiLevel].label} AI for all ${state.config.maxAttempts} tries!`
        : isWin
        ? `Cracked in ${state.history.length}/${state.config.maxAttempts} tries! Open New Game to play again.`
        : `Out of tries — secret code revealed above.`;
    elStatusBanner.innerHTML = `
      <div class="banner ${isWin ? 'success' : 'warning'}">
        <span style="flex:1;">${escapeHtml(msg)}</span>
        <button type="button" class="btn btn-sm btn-primary" id="banner-play-again">Play Again</button>
      </div>
    `;
    elStatusBanner.querySelector('#banner-play-again').addEventListener('click', () => startNewRound({}));
    return;
  }

  if (state.mode === 'codemaker' && state.manualFeedback && state.manualError) {
    elStatusBanner.innerHTML = `
      <div class="banner warning">
        <span style="flex:1;"><strong>Feedback mismatch:</strong> ${escapeHtml(state.manualError)}</span>
      </div>
    `;
    return;
  }

  if (state.contradictions.length > 0 && prefs.coachEnabled && state.mode !== 'codemaker') {
    const rowsText = state.contradictions.map((c) => `#${c.rowIndex + 1}`).join(', ');
    elStatusBanner.innerHTML = `
      <div class="banner warning">
        <span aria-hidden="true">⚠</span>
        <span><strong>Coach alert:</strong> This draft contradicts earlier clue${state.contradictions.length > 1 ? 's' : ''} on row ${escapeHtml(rowsText)}.</span>
      </div>
    `;
    return;
  }

  elStatusBanner.innerHTML = '';
}

function renderSecretShield() {
  const reveal =
    state.status === 'won' ||
    state.status === 'lost' ||
    state.mode === 'codemaker';

  elGameBoard.dataset.length = String(state.config.codeLength);
  elSecretShield.classList.toggle('revealed', reveal && (state.status === 'won' || state.status === 'lost'));

  const labelText =
    state.mode === 'codemaker'
      ? 'Your Code'
      : reveal
      ? 'Secret Code'
      : 'Hidden Code';

  elSecretShield.innerHTML = `
    <span class="secret-label">${labelText}</span>
    <div class="secret-slots" id="secret-slots-inner"></div>
  `;

  const slotsEl = elSecretShield.querySelector('#secret-slots-inner');
  for (let i = 0; i < state.config.codeLength; i++) {
    if (reveal && state.secretCode[i] !== undefined) {
      const slot = document.createElement('div');
      slot.className = 'peg-slot';
      slot.setAttribute('aria-label', COLOURS[state.secretCode[i]].name);
      slot.appendChild(buildPegElement(state.secretCode[i], prefs.theme));
      slotsEl.appendChild(slot);
    } else {
      const cover = document.createElement('div');
      cover.className = 'shield-cover-peg';
      cover.textContent = '?';
      cover.setAttribute('aria-label', 'Hidden peg');
      slotsEl.appendChild(cover);
    }
  }
}

function renderRows() {
  const { codeLength, maxAttempts } = state.config;
  const contradictSet = new Set(state.contradictions.map((c) => c.rowIndex));
  const activeIndex = state.status === 'playing' ? state.history.length : -1;

  elRowsList.innerHTML = '';

  for (let r = 0; r < maxAttempts; r++) {
    const isPast = r < state.history.length;
    const isActive = r === activeIndex;
    const isContradict = contradictSet.has(r);

    const rowEl = document.createElement('div');
    rowEl.className = `board-row ${isActive ? 'active' : ''} ${isContradict ? 'contradict' : ''}`.trim();
    rowEl.dataset.rowIndex = String(r);

    const numEl = document.createElement('div');
    numEl.className = 'row-num';
    numEl.textContent = String(r + 1);
    rowEl.appendChild(numEl);

    const pegsEl = document.createElement('div');
    pegsEl.className = 'row-pegs';

    const rowValues = isPast
      ? state.history[r].guess
      : isActive
      ? state.mode === 'codemaker'
        ? state.pendingAiGuess || new Array(codeLength).fill(null)
        : state.draft
      : new Array(codeLength).fill(null);

    for (let c = 0; c < codeLength; c++) {
      const rawVal = rowValues[c];
      const val = typeof rawVal === 'number' ? rawVal : null;
      const slot = document.createElement('div');
      slot.className = 'peg-slot';

      if (isActive && state.mode !== 'codemaker') {
        slot.dataset.dropSlot = String(c);
        slot.dataset.dropScope = 'board';
        slot.setAttribute('role', 'button');
        slot.setAttribute('tabindex', '0');
        slot.setAttribute(
          'aria-label',
          `Row ${r + 1}, slot ${c + 1}${val !== null ? `, ${COLOURS[val].name}` : ', empty'}`
        );
        if (c === state.selectedSlot) slot.classList.add('selected');

        if (val !== null) {
          slot.classList.add('peg-draggable');
          slot.dataset.dragSource = 'slot';
          slot.dataset.dragScope = 'board';
          slot.dataset.slotIndex = String(c);
          slot.dataset.colourId = String(val);
        } else {
          slot.addEventListener('click', () => {
            state.selectedSlot = c;
            renderRows();
          });
        }
      }

      if (val !== null) {
        slot.appendChild(buildPegElement(val, prefs.theme));
      }

      pegsEl.appendChild(slot);
    }

    rowEl.appendChild(pegsEl);

    const fb = isPast
      ? state.history[r].feedback
      : isActive && state.mode === 'codemaker' && state.pendingAiGuess
      ? { black: state.manualBlack, white: state.manualWhite }
      : null;

    rowEl.appendChild(buildFeedbackCluster(codeLength, fb));
    elRowsList.appendChild(rowEl);
  }
}

function renderPaletteTray() {
  if (state.status === 'won' || state.status === 'lost') {
    elPaletteTray.innerHTML = `
      <div class="palette-inner">
        <div class="tray-actions">
          <button type="button" class="btn btn-primary" id="tray-play-again">Play Again</button>
          <button type="button" class="btn" id="tray-view-summary">${state.lastAnalysis ? 'Breakdown' : 'Setup'}</button>
        </div>
      </div>
    `;
    elPaletteTray.querySelector('#tray-play-again').addEventListener('click', () => startNewRound({}));
    elPaletteTray.querySelector('#tray-view-summary').addEventListener('click', () => {
      if (state.lastAnalysis) {
        renderPostGameModal({
          modalRoot: elModalRoot,
          mode: state.mode,
          won: state.status === 'won',
          guesses: state.history.length,
          maxAttempts: state.config.maxAttempts,
          secretCode: state.secretCode,
          analysis: state.lastAnalysis,
          aiLevel: state.aiLevel,
          theme: prefs.theme,
          onPlayAgain: () => startNewRound({}),
          onChangeSetup: () => openNewGameModal(),
          onClose: () => {}
        });
      } else {
        openNewGameModal();
      }
    });
    return;
  }

  if (state.mode === 'codemaker') {
    if (state.manualFeedback && state.pendingAiGuess) {
      const total = state.manualBlack + state.manualWhite;
      const maxPegs = state.config.codeLength;
      elPaletteTray.innerHTML = `
        <div class="palette-inner manual-feedback-panel">
          <div style="font-size:0.84rem;color:var(--text-secondary);text-align:center;">
            Score the AI's guess above using Exact &amp; Misplaced pegs:
          </div>
          <div class="manual-feedback-row">
            <div class="feedback-counter">
              <span class="key-peg exact" aria-hidden="true"></span>
              <span>Exact</span>
              <button type="button" data-fb="b-" aria-label="Decrease exact">−</button>
              <strong style="min-width:14px;text-align:center;">${state.manualBlack}</strong>
              <button type="button" data-fb="b+" aria-label="Increase exact" ${total >= maxPegs ? 'disabled' : ''}>+</button>
            </div>
            <div class="feedback-counter">
              <span class="key-peg misplaced" aria-hidden="true"></span>
              <span>Misplaced</span>
              <button type="button" data-fb="w-" aria-label="Decrease misplaced">−</button>
              <strong style="min-width:14px;text-align:center;">${state.manualWhite}</strong>
              <button type="button" data-fb="w+" aria-label="Increase misplaced" ${total >= maxPegs ? 'disabled' : ''}>+</button>
            </div>
          </div>
          <div class="tray-actions" style="width:100%;">
            <button type="button" class="btn btn-primary" id="btn-submit-fb">Submit Feedback</button>
            <button type="button" class="btn btn-sm" id="btn-show-fb">Auto-Score</button>
          </div>
        </div>
      `;
      elPaletteTray.querySelector('[data-fb="b-"]').addEventListener('click', () => {
        state.manualBlack = Math.max(0, state.manualBlack - 1);
        state.manualError = '';
        renderRows();
        renderPaletteTray();
      });
      elPaletteTray.querySelector('[data-fb="b+"]').addEventListener('click', () => {
        if (state.manualBlack + state.manualWhite < maxPegs) {
          state.manualBlack += 1;
          state.manualError = '';
          renderRows();
          renderPaletteTray();
        }
      });
      elPaletteTray.querySelector('[data-fb="w-"]').addEventListener('click', () => {
        state.manualWhite = Math.max(0, state.manualWhite - 1);
        state.manualError = '';
        renderRows();
        renderPaletteTray();
      });
      elPaletteTray.querySelector('[data-fb="w+"]').addEventListener('click', () => {
        if (state.manualBlack + state.manualWhite < maxPegs) {
          state.manualWhite += 1;
          state.manualError = '';
          renderRows();
          renderPaletteTray();
        }
      });
      elPaletteTray.querySelector('#btn-submit-fb').addEventListener('click', submitManualFeedback);
      elPaletteTray.querySelector('#btn-show-fb').addEventListener('click', showCorrectManualScore);
      return;
    }

    elPaletteTray.innerHTML = `
      <div class="palette-inner">
        <div class="tray-actions">
          <button type="button" class="btn btn-primary" id="btn-ai-step" ${state.autoPlaying ? 'disabled' : ''}>
            Next Guess (Step)
          </button>
          <button type="button" class="btn" id="btn-ai-auto">
            ${state.autoPlaying ? '⏸ Pause' : '▶ Auto-Play'}
          </button>
        </div>
      </div>
    `;
    elPaletteTray.querySelector('#btn-ai-step').addEventListener('click', executeAiAutoTurn);
    elPaletteTray.querySelector('#btn-ai-auto').addEventListener('click', () => {
      if (state.autoPlaying) {
        stopAutoPlay();
        renderPaletteTray();
      } else {
        state.autoPlaying = true;
        renderPaletteTray();
        autoPlayTimer = setTimeout(executeAiAutoTurn, 350);
      }
    });
    return;
  }

  // Standard Codebreaker / Pass & Play peg palette
  const canSubmit = state.draft.every((v) => v !== null);
  const hasAny = state.draft.some((v) => v !== null);

  elPaletteTray.innerHTML = `
    <div class="palette-inner">
      <div class="palette-pegs" id="palette-pegs-row"></div>
      <div class="tray-actions">
        <button type="button" class="btn btn-sm" id="btn-clear-row" ${hasAny ? '' : 'disabled'}>Clear</button>
        ${prefs.coachEnabled ? `<button type="button" class="btn btn-sm" id="btn-tray-hint">💡 Hint</button>` : ''}
        <button type="button" class="btn btn-primary" id="btn-submit-guess" ${canSubmit ? '' : 'disabled'}>
          Submit Guess
        </button>
      </div>
    </div>
  `;

  const row = elPaletteTray.querySelector('#palette-pegs-row');
  for (let c = 0; c < state.config.numColours; c++) {
    const used = !state.config.allowDuplicates && state.draft.includes(c);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `palette-peg-btn peg-draggable ${used ? 'used-dup-off' : ''}`.trim();
    btn.dataset.dragSource = 'palette';
    btn.dataset.dragScope = 'board';
    btn.dataset.colourId = String(c);
    btn.title = `${COLOURS[c].name} (key ${COLOURS[c].hotkey})`;
    btn.setAttribute('aria-label', `Place ${COLOURS[c].name} peg`);
    btn.appendChild(buildPegElement(c, prefs.theme));

    const hk = document.createElement('span');
    hk.className = 'palette-hotkey';
    hk.textContent = COLOURS[c].hotkey;
    btn.appendChild(hk);

    row.appendChild(btn);
  }

  elPaletteTray.querySelector('#btn-clear-row').addEventListener('click', clearEntireDraft);
  elPaletteTray.querySelector('#btn-submit-guess').addEventListener('click', submitGuess);
  const hintBtn = elPaletteTray.querySelector('#btn-tray-hint');
  if (hintBtn) hintBtn.addEventListener('click', () => stepHint(true));
}

function formatSlotList(positions) {
  const nums = positions.map((p) => p + 1);
  if (nums.length === 1) return `slot ${nums[0]}`;
  if (nums.length === 2) return `slots ${nums[0]} or ${nums[1]}`;
  return `slots ${nums.slice(0, -1).join(', ')}, or ${nums[nums.length - 1]}`;
}

function buildExplanationBullets(exp) {
  const bullets = [];
  if (exp.eliminatedColours.length > 0) {
    const rowSuffix =
      exp.zeroMatchRows.length > 0
        ? ` (including 0-match Row #${exp.zeroMatchRows.join(', #')})`
        : '';
    bullets.push(`Eliminated colours: ${colourNameList(exp.eliminatedColours)}${rowSuffix}.`);
  }
  if (exp.zeroExactRows.length > 0) {
    const label = exp.zeroExactRows.length === 1 ? `Row #${exp.zeroExactRows[0]}` : `Rows #${exp.zeroExactRows.join(', #')}`;
    bullets.push(`${label} had 0 Exact matches — none of those pegs belong in those columns.`);
  }
  if (exp.guaranteedColours.length > 0 && !exp.allColoursKnown) {
    bullets.push(`Confirmed in the code: ${colourNameList(exp.guaranteedColours)}.`);
  }
  if (exp.minColourCounts.length > 0) {
    exp.minColourCounts.forEach(({ colour, minCount }) => {
      bullets.push(`${COLOURS[colour].name} appears at least ${minCount} times.`);
    });
  }
  if (exp.impossiblePositions.length > 0) {
    exp.impossiblePositions.forEach(({ colour, positions }) => {
      bullets.push(`${COLOURS[colour].name} cannot go in ${formatSlotList(positions)}.`);
    });
  }
  if (exp.singleLockedHint) {
    const { position, colour } = exp.singleLockedHint;
    const moreText =
      exp.totalLockedCount > 1
        ? ` (${exp.totalLockedCount - 1} more slot${exp.totalLockedCount - 1 === 1 ? ' is' : 's are'} also deducible)`
        : '';
    bullets.push(`One certain peg: Slot ${position + 1} must be ${COLOURS[colour].name}${moreText}.`);
  }
  if (exp.untestedColours.length > 0 && !exp.allColoursKnown) {
    bullets.push(`Untested colours remaining: ${colourNameList(exp.untestedColours)}.`);
  }
  return bullets;
}

function renderCoachPanel() {
  if (state.mode === 'codemaker') {
    elCoachPanel.hidden = true;
    return;
  }

  elCoachPanel.hidden = !prefs.coachEnabled;
  if (!prefs.coachEnabled) return;

  const remaining = state.candidates.length;
  const total = state.allCodes.length;
  const hint = state.coachHint;
  const level = state.coachHintLevel;
  const moveLabel = remaining === 1 ? 'Reveal' : 'Show Move';
  const disabledAttr = state.status === 'playing' ? '' : 'disabled';

  elCoachPanel.innerHTML = `
    <div class="panel-header">
      <h2 class="panel-title">Coach Suite</h2>
      <span class="metric-pill" title="Remaining codes consistent with all clues">${remaining.toLocaleString()} left</span>
    </div>
    <p style="margin:0;font-size:0.82rem;color:var(--text-secondary);line-height:1.38;">
      ${
        state.history.length === 0
          ? `Starting pool: <strong>${total.toLocaleString()}</strong> valid codes. Start with a nudge, or pick your own opening move.`
          : remaining === 1
          ? `Only <strong>1</strong> possible code matches every clue so far!`
          : `Clues narrowed the pool from <strong>${total.toLocaleString()}</strong> down to <strong>${remaining.toLocaleString()}</strong> possible codes.`
      }
    </p>
    <div class="hint-levels" role="group" aria-label="Hint level">
      <button type="button" class="btn btn-sm ${level === 1 ? 'active' : ''}" id="btn-hint-nudge" ${disabledAttr}>💡 Nudge</button>
      <button type="button" class="btn btn-sm ${level === 2 ? 'active' : ''}" id="btn-hint-explain" ${disabledAttr}>🔍 Explain</button>
      <button type="button" class="btn btn-sm ${level === 3 ? 'active' : ''}" id="btn-hint-move" ${disabledAttr}>🎯 ${moveLabel}</button>
    </div>
    ${hint && level > 0 ? `<div class="hint-box" id="coach-hint-box"></div>` : ''}
  `;

  elCoachPanel.querySelector('#btn-hint-nudge')?.addEventListener('click', () => requestHintLevel(1));
  elCoachPanel.querySelector('#btn-hint-explain')?.addEventListener('click', () => requestHintLevel(2));
  elCoachPanel.querySelector('#btn-hint-move')?.addEventListener('click', () => requestHintLevel(3));

  if (hint && level > 0) {
    const box = elCoachPanel.querySelector('#coach-hint-box');

    if (level === 1) {
      box.innerHTML = `
        <div class="hint-box-header">
          <span class="hint-level-tag nudge">Nudge</span>
        </div>
        <div class="hint-title">${escapeHtml(hint.nudge.title)}</div>
        <p class="hint-message">${escapeHtml(hint.nudge.message)}</p>
        <button type="button" class="hint-step-link" id="btn-step-explain">Want logical deductions? Explain →</button>
      `;
      box.querySelector('#btn-step-explain')?.addEventListener('click', () => requestHintLevel(2));
    } else if (level === 2) {
      const bullets = buildExplanationBullets(hint.explanation);
      box.innerHTML = `
        <div class="hint-box-header">
          <span class="hint-level-tag explain">Explanation</span>
        </div>
        <p class="hint-message">${escapeHtml(hint.explanation.summary)}</p>
        ${bullets.length > 0 ? `<ul class="deduction-list" id="coach-exp-list"></ul>` : ''}
        <button type="button" class="hint-step-link" id="btn-step-move">
          ${remaining === 1 ? 'Still stuck? Reveal Answer →' : 'Still stuck? Show Move →'}
        </button>
      `;
      const ul = box.querySelector('#coach-exp-list');
      if (ul) {
        bullets.forEach((b) => {
          const li = document.createElement('li');
          li.textContent = b;
          ul.appendChild(li);
        });
      }
      box.querySelector('#btn-step-move')?.addEventListener('click', () => requestHintLevel(3));
    } else if (level === 3) {
      const isSolved = remaining === 1;
      const header = document.createElement('div');
      header.className = 'hint-box-header';
      header.innerHTML = `<span class="hint-level-tag move">${isSolved ? 'Solution' : 'Suggested Move'}</span>`;

      const pegsRow = document.createElement('div');
      pegsRow.className = 'hint-pegs';
      hint.suggestedGuess.forEach((c) => pegsRow.appendChild(buildMiniPeg(c, prefs.theme)));

      const caption = document.createElement('p');
      caption.className = 'hint-message';
      caption.textContent = isSolved
        ? 'The only remaining code that fits every clue.'
        : hint.worstCaseAfter
        ? `Optimal move — guarantees ≤ ${hint.worstCaseAfter.toLocaleString()} codes remain after feedback.`
        : 'Recommended opening move for maximum information gain.';

      const fillBtn = document.createElement('button');
      fillBtn.type = 'button';
      fillBtn.className = 'btn btn-sm btn-primary';
      fillBtn.id = 'btn-coach-fill';
      fillBtn.textContent = isSolved ? 'Fill Answer' : 'Fill Suggestion';
      fillBtn.disabled = state.status !== 'playing';
      fillBtn.addEventListener('click', fillHintSuggestion);

      box.append(header, pegsRow, caption, fillBtn);
    }
  }
}

function renderAiPanel() {
  if (state.mode !== 'codemaker') {
    elAiPanel.hidden = true;
    return;
  }
  elAiPanel.hidden = false;

  const lastRow = state.history.length > 0 ? state.history[state.history.length - 1] : null;
  const remaining = state.candidates.length;
  const lvl = AI_LEVELS[state.aiLevel];

  let thoughtText = `Ready to crack your ${state.config.codeLength}-peg code from ${state.allCodes.length.toLocaleString()} possibilities.`;
  if (state.pendingAiGuess) {
    thoughtText = `Waiting for your feedback pegs… (${remaining.toLocaleString()} consistent codes remain).`;
  } else if (state.status === 'won') {
    thoughtText = `Cracked it in ${state.history.length} tries!`;
  } else if (state.status === 'lost') {
    thoughtText = `Out of tries — ${remaining.toLocaleString()} possible codes were still left.`;
  } else if (lastRow?.aiMeta) {
    thoughtText = `That clue narrowed the pool from ${lastRow.aiMeta.remainingBefore.toLocaleString()} down to ${lastRow.aiMeta.remainingAfter.toLocaleString()} possible codes.`;
  }

  elAiPanel.innerHTML = `
    <div class="panel-header">
      <h2 class="panel-title">AI Opponent (${escapeHtml(lvl.label)})</h2>
      <span class="metric-pill">${remaining.toLocaleString()} left</span>
    </div>
    <p style="margin:0;font-size:0.84rem;color:var(--text-secondary);line-height:1.4;">
      ${escapeHtml(thoughtText)}
    </p>
    <div style="font-size:0.78rem;color:var(--text-muted);">
      Scoring mode: <strong>${state.manualFeedback ? 'Manual feedback (verified)' : 'Auto-scored'}</strong>
    </div>
    <button type="button" class="btn btn-sm" id="btn-ai-change-code">Set New Secret Code</button>
  `;

  elAiPanel.querySelector('#btn-ai-change-code').addEventListener('click', () => {
    stopAutoPlay();
    openSecretPicker('codemaker');
  });
}

function renderThemePills() {
  elThemePills.innerHTML = THEMES.map(
    (t) => `
      <button type="button" class="theme-pill ${prefs.theme === t.id ? 'active' : ''}" data-theme-id="${t.id}">
        ${escapeHtml(t.short)}
      </button>`
  ).join('');

  elThemePills.querySelectorAll('[data-theme-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      playPegPlace(btn.dataset.themeId);
      applyTheme(btn.dataset.themeId);
    });
  });
}

function renderAll() {
  renderHeaderBadges();
  renderStatusBanner();
  renderSecretShield();
  renderRows();
  renderPaletteTray();
  renderCoachPanel();
  renderAiPanel();
}

function openNewGameModal() {
  renderNewGameModal({
    modalRoot: elModalRoot,
    prefs,
    currentMode: state.mode,
    currentPresetId: state.presetId,
    customConfig: prefs.customConfig,
    aiLevel: state.aiLevel,
    manualFeedback: state.manualFeedback,
    onStart: (payload) => {
      if (payload.previewTheme) {
        applyTheme(payload.previewTheme);
        return;
      }
      if (payload.previewDragEnabled !== undefined) {
        applyDragEnabled(payload.previewDragEnabled);
        return;
      }
      startNewRound(payload);
    }
  });
}

// --- Event Listeners ---
btnNewGame.addEventListener('click', openNewGameModal);
btnCoachToggle.addEventListener('click', () => applyCoachToggle(!prefs.coachEnabled));
btnCbToggle.addEventListener('click', () => applyColourblind(!prefs.colourblind));
btnSoundToggle.addEventListener('click', () => applySound(!prefs.soundEnabled));

btnStats.addEventListener('click', () => {
  renderStatsModal({
    modalRoot: elModalRoot,
    stats,
    initialPreset: state.presetId,
    onClear: () => {
      stats = clearStats();
      showToast('Statistics reset');
      return stats;
    }
  });
});

btnHelp.addEventListener('click', () => {
  renderHelpModal({ modalRoot: elModalRoot });
});

// Pointer-based Drag & Drop + Tap handler
dragController = attachDragController({
  rootEl: document.getElementById('app-main'),
  isDragEnabled: () => prefs.dragEnabled,
  buildPegEl: (colourId) => buildPegElement(colourId, prefs.theme),
  onDropColour: (colourId, targetSlot) => placeColourInDraft(colourId, targetSlot),
  onSwapSlots: (fromSlot, toSlot) => swapDraftSlots(fromSlot, toSlot),
  onTapPalette: (colourId) => placeColourInDraft(colourId, state.selectedSlot),
  onTapSlot: (slotIndex) => {
    if (slotIndex === state.selectedSlot) {
      clearDraftSlot(slotIndex);
    } else {
      state.selectedSlot = slotIndex;
      renderRows();
    }
  }
});

if (elToggleDrag) {
  elToggleDrag.addEventListener('change', () => {
    applyDragEnabled(elToggleDrag.checked);
    showToast(prefs.dragEnabled ? 'Drag & drop enabled' : 'Tap-only mode enabled');
  });
}

// Keyboard shortcuts (Chromebook / desktop)
window.addEventListener('keydown', (e) => {
  if (elModalRoot.children.length > 0 || elHandoffRoot.children.length > 0) return;
  if (state.status !== 'playing' || state.mode === 'codemaker') return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;

  const key = e.key;
  if (key >= '1' && key <= '8') {
    const colourId = Number(key) - 1;
    if (colourId < state.config.numColours) {
      e.preventDefault();
      placeColourInDraft(colourId, state.selectedSlot);
    }
  } else if (key === 'ArrowLeft') {
    e.preventDefault();
    state.selectedSlot = (state.selectedSlot - 1 + state.config.codeLength) % state.config.codeLength;
    renderRows();
  } else if (key === 'ArrowRight') {
    e.preventDefault();
    state.selectedSlot = (state.selectedSlot + 1) % state.config.codeLength;
    renderRows();
  } else if (key === 'Backspace' || key === 'Delete') {
    e.preventDefault();
    if (state.draft[state.selectedSlot] !== null) {
      clearDraftSlot(state.selectedSlot);
    } else {
      const prev = Math.max(0, state.selectedSlot - 1);
      clearDraftSlot(prev);
    }
  } else if (key === 'Enter') {
    const activeEl = document.activeElement;
    if (activeEl && activeEl.tagName === 'BUTTON') return;
    e.preventDefault();
    submitGuess();
  } else if (key === 'h' || key === 'H') {
    if (prefs.coachEnabled) {
      e.preventDefault();
      stepHint(true);
    }
  }
});

// PWA Install prompt
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  btnInstall.hidden = false;
});

btnInstall.addEventListener('click', async () => {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  btnInstall.hidden = true;
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  btnInstall.hidden = true;
  showToast('Colour Code installed!');
});

// Service Worker registration
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

// Initial boot
applyTheme(prefs.theme, true);
applyColourblind(prefs.colourblind);
applySound(prefs.soundEnabled);
applyCoachToggle(prefs.coachEnabled, true);
applyDragEnabled(prefs.dragEnabled !== false);
// Start straight into Codebreaker on boot (so reopening always gives an immediate playable board)
startNewRound({ mode: prefs.lastMode === 'passplay' ? 'codebreaker' : prefs.lastMode });
