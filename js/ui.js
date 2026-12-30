import { COLOURS, PRESETS, CUSTOM_LIMITS, MODES, AI_LEVELS, THEMES } from './config.js';

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getPegStyleVars(colourId, theme) {
  const c = COLOURS[colourId];
  const isArcade = theme === 'arcade-neon';
  const hi = isArcade ? c.arcadeHi : c.tabletopHi;
  const mid = isArcade ? c.arcade : c.tabletop;
  const lo = isArcade ? c.arcadeLo : c.tabletopLo;
  const glow = isArcade ? c.arcade : 'transparent';
  return `--peg-hi:${hi};--peg-mid:${mid};--peg-lo:${lo};--peg-glow:${glow};--peg-text:${c.textOnPeg};`;
}

export function buildPegElement(colourId, theme, extraClass = '') {
  const c = COLOURS[colourId];
  const peg = document.createElement('span');
  const darkText = c.textOnPeg.toLowerCase() !== '#ffffff';
  peg.className = `peg ${darkText ? 'peg-text-dark' : ''} ${extraClass}`.trim();
  peg.setAttribute('style', getPegStyleVars(colourId, theme));
  peg.setAttribute('aria-hidden', 'true');

  const sym = document.createElement('span');
  sym.className = 'peg-symbol';
  sym.textContent = c.symbol;
  peg.appendChild(sym);
  return peg;
}

export function buildMiniPeg(colourId, theme) {
  const wrap = document.createElement('span');
  wrap.className = 'mini-peg';
  wrap.title = COLOURS[colourId].name;
  wrap.appendChild(buildPegElement(colourId, theme));
  return wrap;
}

export function buildFeedbackCluster(codeLength, feedback) {
  const cluster = document.createElement('div');
  cluster.className = `row-feedback ${codeLength > 4 ? 'cols-3' : ''}`;

  const black = feedback?.black ?? 0;
  const white = feedback?.white ?? 0;

  if (feedback) {
    cluster.setAttribute(
      'aria-label',
      `${black} exact match${black === 1 ? '' : 'es'}, ${white} misplaced`
    );
  } else {
    cluster.setAttribute('aria-label', 'No feedback yet');
  }

  for (let i = 0; i < codeLength; i++) {
    const k = document.createElement('span');
    if (feedback && i < black) {
      k.className = 'key-peg exact';
    } else if (feedback && i < black + white) {
      k.className = 'key-peg misplaced';
    } else {
      k.className = 'key-peg';
    }
    cluster.appendChild(k);
  }

  return cluster;
}

export function colourNameList(ids) {
  return ids.map((id) => COLOURS[id].name).join(', ');
}

export function renderNewGameModal({
  modalRoot,
  prefs,
  currentMode,
  currentPresetId,
  customConfig,
  aiLevel,
  manualFeedback,
  onStart,
  onClose
}) {
  let selMode = currentMode;
  let selPreset = currentPresetId;
  let selCustom = { ...customConfig };
  let selAi = aiLevel;
  let selManual = manualFeedback;

  function draw() {
    modalRoot.innerHTML = `
      <div class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="ng-title">
        <div class="modal-card">
          <div class="modal-header">
            <h2 class="modal-title" id="ng-title">New Game Setup</h2>
            <button type="button" class="modal-close" data-action="close" aria-label="Close">×</button>
          </div>

          <div class="modal-section">
            <div class="modal-label">Game Mode</div>
            <div class="option-grid">
              ${Object.values(MODES)
                .map(
                  (m) => `
                <button type="button" class="option-card ${selMode === m.id ? 'active' : ''}" data-mode="${m.id}">
                  <strong>${escapeHtml(m.label)}</strong>
                  <span>${escapeHtml(m.desc)}</span>
                </button>`
                )
                .join('')}
            </div>
          </div>

          <div class="modal-section">
            <div class="modal-label">Board Rules &amp; Difficulty</div>
            <div class="option-grid">
              ${Object.values(PRESETS)
                .map(
                  (p) => `
                <button type="button" class="option-card ${selPreset === p.id ? 'active' : ''}" data-preset="${p.id}">
                  <strong>${escapeHtml(p.label)}</strong>
                  <span>${escapeHtml(p.shortDesc)}</span>
                </button>`
                )
                .join('')}
              <button type="button" class="option-card ${selPreset === 'custom' ? 'active' : ''}" data-preset="custom">
                <strong>Custom</strong>
                <span>${selCustom.codeLength} pegs · ${selCustom.numColours} colours · ${selCustom.allowDuplicates ? 'Duplicates' : 'No dups'} · ${selCustom.maxAttempts} tries</span>
              </button>
            </div>
          </div>

          ${
            selPreset === 'custom'
              ? `
          <div class="custom-grid">
            <label class="field">
              <span>Code length: <strong>${selCustom.codeLength}</strong> pegs</span>
              <input type="range" min="${CUSTOM_LIMITS.codeLength.min}" max="${CUSTOM_LIMITS.codeLength.max}" value="${selCustom.codeLength}" data-custom="codeLength">
            </label>
            <label class="field">
              <span>Palette size: <strong>${selCustom.numColours}</strong> colours</span>
              <input type="range" min="${CUSTOM_LIMITS.numColours.min}" max="${CUSTOM_LIMITS.numColours.max}" value="${selCustom.numColours}" data-custom="numColours">
            </label>
            <label class="field">
              <span>Max tries: <strong>${selCustom.maxAttempts}</strong></span>
              <input type="range" min="${CUSTOM_LIMITS.maxAttempts.min}" max="${CUSTOM_LIMITS.maxAttempts.max}" value="${selCustom.maxAttempts}" data-custom="maxAttempts">
            </label>
            <label class="toggle-row" style="align-self:end;">
              <span>Allow duplicates</span>
              <input type="checkbox" ${selCustom.allowDuplicates ? 'checked' : ''} data-custom="allowDuplicates">
            </label>
          </div>`
              : ''
          }

          ${
            selMode === 'codemaker'
              ? `
          <div class="modal-section">
            <div class="modal-label">Computer AI Skill</div>
            <div class="option-grid">
              ${Object.values(AI_LEVELS)
                .map(
                  (lvl) => `
                <button type="button" class="option-card ${selAi === lvl.id ? 'active' : ''}" data-ai="${lvl.id}">
                  <strong>${escapeHtml(lvl.label)}</strong>
                  <span>${escapeHtml(lvl.desc)}</span>
                </button>`
                )
                .join('')}
            </div>
            <label class="toggle-row">
              <span>Place feedback pegs manually (verified)</span>
              <input type="checkbox" ${selManual ? 'checked' : ''} data-manual="1">
            </label>
          </div>`
              : ''
          }

          <div class="modal-section">
            <div class="modal-label">Theme &amp; Controls</div>
            <div class="theme-pills">
              ${THEMES.map(
                (t) =>
                  `<button type="button" class="theme-pill ${prefs.theme === t.id ? 'active' : ''}" data-pick-theme="${t.id}">${escapeHtml(t.label)}</button>`
              ).join('')}
            </div>
            <label class="toggle-row" style="margin-top:0.25rem;">
              <span>Drag &amp; drop pegs (tap-only when off)</span>
              <input type="checkbox" ${prefs.dragEnabled !== false ? 'checked' : ''} data-drag-toggle="1">
            </label>
          </div>

          <button type="button" class="btn btn-primary btn-block" data-action="start">
            ${selMode === 'codebreaker' ? 'Start Cracking' : selMode === 'codemaker' ? 'Choose Secret Code →' : 'Player 1: Set Secret →'}
          </button>
        </div>
      </div>
    `;

    modalRoot.querySelector('[data-action="close"]').addEventListener('click', () => {
      modalRoot.innerHTML = '';
      onClose?.();
    });

    modalRoot.querySelector('.modal-backdrop').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) {
        modalRoot.innerHTML = '';
        onClose?.();
      }
    });

    modalRoot.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selMode = btn.dataset.mode;
        draw();
      });
    });

    modalRoot.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selPreset = btn.dataset.preset;
        draw();
      });
    });

    modalRoot.querySelectorAll('[data-ai]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selAi = btn.dataset.ai;
        draw();
      });
    });

    modalRoot.querySelectorAll('[data-custom]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const key = inp.dataset.custom;
        if (key === 'allowDuplicates') {
          selCustom.allowDuplicates = inp.checked;
        } else {
          selCustom[key] = Number(inp.value);
        }
        draw();
      });
    });

    const manualToggle = modalRoot.querySelector('[data-manual]');
    if (manualToggle) {
      manualToggle.addEventListener('change', () => {
        selManual = manualToggle.checked;
      });
    }

    modalRoot.querySelectorAll('[data-pick-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        onStart?.({ previewTheme: btn.dataset.pickTheme });
        draw();
      });
    });

    const dragToggle = modalRoot.querySelector('[data-drag-toggle]');
    if (dragToggle) {
      dragToggle.addEventListener('change', () => {
        onStart?.({ previewDragEnabled: dragToggle.checked });
      });
    }

    modalRoot.querySelector('[data-action="start"]').addEventListener('click', () => {
      modalRoot.innerHTML = '';
      onStart?.({
        mode: selMode,
        presetId: selPreset,
        customConfig: selCustom,
        aiLevel: selAi,
        manualFeedback: selManual
      });
    });
  }

  draw();
}

export function renderSecretPickerModal({
  modalRoot,
  title,
  subtitle,
  confirmLabel,
  config,
  theme,
  generateRandomCode,
  onConfirm,
  onCancel
}) {
  let code = new Array(config.codeLength).fill(null);
  let selectedSlot = 0;

  function firstEmpty(from = 0) {
    for (let i = 0; i < config.codeLength; i++) {
      const idx = (from + i) % config.codeLength;
      if (code[idx] === null) return idx;
    }
    return -1;
  }

  function draw() {
    const complete = code.every((v) => v !== null);
    modalRoot.innerHTML = `
      <div class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="sp-title">
        <div class="modal-card">
          <div class="modal-header">
            <h2 class="modal-title" id="sp-title">${escapeHtml(title)}</h2>
            <button type="button" class="modal-close" data-action="cancel" aria-label="Cancel">×</button>
          </div>
          <p style="margin:0;color:var(--text-secondary);font-size:0.88rem;line-height:1.4;">
            ${escapeHtml(subtitle)}
          </p>
          <div class="picker-slots" id="picker-slots"></div>
          <div class="palette-pegs" id="picker-palette"></div>
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap;justify-content:center;">
            <button type="button" class="btn btn-sm" data-action="random">🎲 Randomize</button>
            <button type="button" class="btn btn-sm" data-action="clear">Clear</button>
          </div>
          <button type="button" class="btn btn-primary btn-block" data-action="confirm" ${complete ? '' : 'disabled'}>
            ${escapeHtml(confirmLabel)}
          </button>
        </div>
      </div>
    `;

    const slotsEl = modalRoot.querySelector('#picker-slots');
    for (let i = 0; i < config.codeLength; i++) {
      const slot = document.createElement('button');
      slot.type = 'button';
      slot.className = `peg-slot ${i === selectedSlot ? 'selected' : ''}`;
      slot.setAttribute('aria-label', `Secret position ${i + 1}`);
      if (code[i] !== null) {
        slot.appendChild(buildPegElement(code[i], theme));
      }
      slot.addEventListener('click', () => {
        if (i === selectedSlot && code[i] !== null) {
          code[i] = null;
        } else {
          selectedSlot = i;
        }
        draw();
      });
      slotsEl.appendChild(slot);
    }

    const palEl = modalRoot.querySelector('#picker-palette');
    for (let c = 0; c < config.numColours; c++) {
      const usedElsewhere = !config.allowDuplicates && code.some((v, idx) => v === c && idx !== selectedSlot);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `palette-peg-btn ${usedElsewhere ? 'used-dup-off' : ''}`;
      btn.title = COLOURS[c].name;
      btn.disabled = usedElsewhere;
      btn.setAttribute('aria-label', COLOURS[c].name);
      btn.appendChild(buildPegElement(c, theme));
      btn.addEventListener('click', () => {
        code[selectedSlot] = c;
        const next = firstEmpty(selectedSlot + 1);
        if (next !== -1) selectedSlot = next;
        draw();
      });
      palEl.appendChild(btn);
    }

    modalRoot.querySelector('[data-action="random"]').addEventListener('click', () => {
      code = generateRandomCode(config);
      selectedSlot = 0;
      draw();
    });

    modalRoot.querySelector('[data-action="clear"]').addEventListener('click', () => {
      code = new Array(config.codeLength).fill(null);
      selectedSlot = 0;
      draw();
    });

    modalRoot.querySelector('[data-action="cancel"]').addEventListener('click', () => {
      modalRoot.innerHTML = '';
      onCancel?.();
    });

    modalRoot.querySelector('[data-action="confirm"]').addEventListener('click', () => {
      if (code.every((v) => v !== null)) {
        modalRoot.innerHTML = '';
        onConfirm?.(code.slice());
      }
    });
  }

  draw();
}

export function renderPostGameModal({
  modalRoot,
  mode,
  won,
  guesses,
  maxAttempts,
  secretCode,
  analysis,
  aiLevel,
  theme,
  onPlayAgain,
  onChangeSetup,
  onClose
}) {
  const headline =
    mode === 'codemaker'
      ? won
        ? `AI Cracked It in ${guesses}`
        : `Your Code Stumped the AI!`
      : won
      ? `Code Cracked in ${guesses}!`
      : `Out of Tries (${maxAttempts}/${maxAttempts})`;

  const subtext =
    mode === 'codemaker'
      ? `Difficulty: ${AI_LEVELS[aiLevel]?.label || aiLevel}. ${
          won ? 'Try a trickier pattern or switch to a weaker/stronger AI.' : 'Brilliant codemaking!'
        }`
      : won && analysis
      ? guesses <= analysis.aiGuessesCount
        ? `You matched or beat the Master AI (${analysis.aiGuessesCount} ${analysis.aiGuessesCount === 1 ? 'try' : 'tries'})!`
        : `Master AI cracked this exact code in ${analysis.aiGuessesCount} ${analysis.aiGuessesCount === 1 ? 'try' : 'tries'}.`
      : `The secret code is revealed below.`;

  modalRoot.innerHTML = `
    <div class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="pg-title">
      <div class="modal-card">
        <div class="modal-header">
          <h2 class="modal-title" id="pg-title">${escapeHtml(headline)}</h2>
          <button type="button" class="modal-close" data-action="close" aria-label="Close">×</button>
        </div>

        <p style="margin:0;color:var(--text-secondary);font-size:0.9rem;line-height:1.4;">
          ${escapeHtml(subtext)}
        </p>

        <div class="picker-slots" id="pg-secret"></div>

        ${
          analysis && mode !== 'codemaker'
            ? `
        <div class="stat-grid" style="grid-template-columns:repeat(3,1fr);">
          <div class="stat-box">
            <div class="stat-value">${won ? guesses : '—'}</div>
            <div class="stat-label">Your Tries</div>
          </div>
          <div class="stat-box">
            <div class="stat-value">${analysis.aiGuessesCount}</div>
            <div class="stat-label">Master AI</div>
          </div>
          <div class="stat-box">
            <div class="stat-value">${analysis.initialCount.toLocaleString()}</div>
            <div class="stat-label">Total Codes</div>
          </div>
        </div>

        <div class="modal-section">
          <div class="modal-label">Turn-by-Turn Elimination Breakdown</div>
          <div style="overflow-x:auto;">
            <table class="breakdown-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Guess</th>
                  <th>Clue</th>
                  <th>Left</th>
                  <th>Cut</th>
                </tr>
              </thead>
              <tbody id="pg-breakdown-body"></tbody>
            </table>
          </div>
        </div>`
            : ''
        }

        <div style="display:flex;gap:0.5rem;">
          <button type="button" class="btn btn-primary" style="flex:1;" data-action="again">Play Again</button>
          <button type="button" class="btn" data-action="setup">Mode / Rules</button>
        </div>
      </div>
    </div>
  `;

  const secretEl = modalRoot.querySelector('#pg-secret');
  secretCode.forEach((c) => {
    const slot = document.createElement('div');
    slot.className = 'peg-slot';
    slot.appendChild(buildPegElement(c, theme));
    secretEl.appendChild(slot);
  });

  const tbody = modalRoot.querySelector('#pg-breakdown-body');
  if (tbody && analysis) {
    analysis.turnBreakdown.forEach((t) => {
      const tr = document.createElement('tr');
      const tdNum = document.createElement('td');
      tdNum.textContent = String(t.turn);

      const tdGuess = document.createElement('td');
      const pegs = document.createElement('div');
      pegs.className = 'hint-pegs';
      pegs.style.gap = '3px';
      t.guess.forEach((c) => {
        const mp = buildMiniPeg(c, theme);
        mp.style.width = '20px';
        mp.style.height = '20px';
        pegs.appendChild(mp);
      });
      tdGuess.appendChild(pegs);

      const tdClue = document.createElement('td');
      tdClue.style.fontFamily = 'var(--font-mono)';
      tdClue.textContent = `${t.feedback.black}B ${t.feedback.white}W`;

      const tdLeft = document.createElement('td');
      tdLeft.style.fontFamily = 'var(--font-mono)';
      tdLeft.textContent = t.after.toLocaleString();

      const tdCut = document.createElement('td');
      tdCut.style.fontFamily = 'var(--font-mono)';
      tdCut.style.color = t.eliminatedPct >= 75 ? 'var(--success)' : 'var(--text-secondary)';
      tdCut.textContent = `${t.eliminatedPct}%`;

      tr.append(tdNum, tdGuess, tdClue, tdLeft, tdCut);
      tbody.appendChild(tr);
    });
  }

  modalRoot.querySelector('[data-action="close"]').addEventListener('click', () => {
    modalRoot.innerHTML = '';
    onClose?.();
  });
  modalRoot.querySelector('.modal-backdrop').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) {
      modalRoot.innerHTML = '';
      onClose?.();
    }
  });
  modalRoot.querySelector('[data-action="again"]').addEventListener('click', () => {
    modalRoot.innerHTML = '';
    onPlayAgain?.();
  });
  modalRoot.querySelector('[data-action="setup"]').addEventListener('click', () => {
    modalRoot.innerHTML = '';
    onChangeSetup?.();
  });
}

export function renderStatsModal({ modalRoot, stats, initialPreset = 'classic', onClear, onClose }) {
  let tab = initialPreset;

  function draw() {
    const bucket = stats.byPreset[tab] || {
      played: 0,
      won: 0,
      currentStreak: 0,
      bestStreak: 0,
      totalGuessesOnWins: 0,
      guessDistribution: {}
    };
    const winRate = bucket.played > 0 ? Math.round((bucket.won / bucket.played) * 100) : 0;
    const avgGuesses = bucket.won > 0 ? (bucket.totalGuessesOnWins / bucket.won).toFixed(1) : '—';
    const distEntries = Object.entries(bucket.guessDistribution).map(([k, v]) => [Number(k), v]);
    const maxDist = Math.max(1, ...distEntries.map(([, v]) => v));
    const maxRow = tab === 'classic' ? 10 : 12;

    modalRoot.innerHTML = `
      <div class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="st-title">
        <div class="modal-card">
          <div class="modal-header">
            <h2 class="modal-title" id="st-title">Statistics &amp; History</h2>
            <button type="button" class="modal-close" data-action="close" aria-label="Close">×</button>
          </div>

          <div class="tab-row">
            ${['easy', 'classic', 'hard', 'custom']
              .map(
                (p) =>
                  `<button type="button" class="tab-btn ${tab === p ? 'active' : ''}" data-tab="${p}">${p.charAt(0).toUpperCase() + p.slice(1)}</button>`
              )
              .join('')}
          </div>

          <div class="stat-grid">
            <div class="stat-box">
              <div class="stat-value">${bucket.played}</div>
              <div class="stat-label">Played</div>
            </div>
            <div class="stat-box">
              <div class="stat-value">${winRate}%</div>
              <div class="stat-label">Win Rate</div>
            </div>
            <div class="stat-box">
              <div class="stat-value">${bucket.currentStreak}</div>
              <div class="stat-label">Streak</div>
            </div>
            <div class="stat-box">
              <div class="stat-value">${avgGuesses}</div>
              <div class="stat-label">Avg Tries</div>
            </div>
          </div>

          <div class="modal-section">
            <div class="modal-label">Guess Distribution (Solo Codebreaker)</div>
            <div class="dist-chart">
              ${Array.from({ length: maxRow }, (_, i) => {
                const g = i + 1;
                const count = bucket.guessDistribution[String(g)] || 0;
                const pct = count > 0 ? Math.max(6, Math.round((count / maxDist) * 100)) : 0;
                return `
                  <div class="dist-row">
                    <span>${g}</span>
                    <div class="dist-track">
                      ${count > 0 ? `<div class="dist-bar" style="width:${pct}%"></div>` : ''}
                    </div>
                    <span style="text-align:right;">${count}</span>
                  </div>`;
              }).join('')}
            </div>
          </div>

          <div class="modal-section">
            <div class="modal-label">Recent Games</div>
            <div class="recent-list">
              ${
                stats.recentGames.length === 0
                  ? `<div style="font-size:0.84rem;color:var(--text-muted);">No completed games yet. Play a round to track your progress!</div>`
                  : stats.recentGames
                      .slice(0, 10)
                      .map((g) => {
                        const modeLabel = MODES[g.mode]?.label || g.mode;
                        const presetLabel = g.presetId.charAt(0).toUpperCase() + g.presetId.slice(1);
                        const outcome = g.mode === 'codemaker'
                          ? (g.won ? `AI won in ${g.guesses}` : 'AI stumped')
                          : (g.won ? `Won in ${g.guesses}/${g.maxAttempts}` : `Lost (${g.maxAttempts})`);
                        return `
                          <div class="recent-item">
                            <span><strong>${escapeHtml(modeLabel)}</strong> · ${escapeHtml(presetLabel)}</span>
                            <span style="color:${g.won ? 'var(--success)' : 'var(--warning)'};font-family:var(--font-mono);font-size:0.76rem;">
                              ${escapeHtml(outcome)}
                            </span>
                          </div>`;
                      })
                      .join('')
              }
            </div>
          </div>

          <div style="display:flex;justify-content:space-between;gap:0.5rem;">
            <button type="button" class="btn btn-danger btn-sm" data-action="clear">Reset Stats</button>
            <button type="button" class="btn btn-sm" data-action="close">Done</button>
          </div>
        </div>
      </div>
    `;

    modalRoot.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        tab = btn.dataset.tab;
        draw();
      });
    });

    modalRoot.querySelectorAll('[data-action="close"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        modalRoot.innerHTML = '';
        onClose?.();
      });
    });

    modalRoot.querySelector('.modal-backdrop').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) {
        modalRoot.innerHTML = '';
        onClose?.();
      }
    });

    modalRoot.querySelector('[data-action="clear"]').addEventListener('click', () => {
      stats = onClear();
      draw();
    });
  }

  draw();
}

export function renderHelpModal({ modalRoot, onClose }) {
  modalRoot.innerHTML = `
    <div class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="hlp-title">
      <div class="modal-card">
        <div class="modal-header">
          <h2 class="modal-title" id="hlp-title">How to Play Colour Code</h2>
          <button type="button" class="modal-close" data-action="close" aria-label="Close">×</button>
        </div>

        <div class="modal-section" style="font-size:0.88rem;line-height:1.48;color:var(--text-secondary);">
          <p style="margin:0;">
            Crack the hidden row of coloured pegs before you run out of tries. After each guess, small feedback pegs tell you how close you are:
          </p>
          <div class="legend-grid" style="margin-top:0.3rem;">
            <div class="legend-item">
              <span class="key-peg exact"></span>
              <span><strong>Exact match</strong> — right colour in the right position.</span>
            </div>
            <div class="legend-item">
              <span class="key-peg misplaced"></span>
              <span><strong>Misplaced match</strong> — right colour, wrong position.</span>
            </div>
            <div class="legend-item">
              <span class="key-peg"></span>
              <span>Feedback pegs are grouped together and do <strong>not</strong> correspond to specific columns.</span>
            </div>
          </div>
        </div>

        <div class="modal-section">
          <div class="modal-label">Tips for Duplicate Colours</div>
          <p style="margin:0;font-size:0.85rem;line-height:1.45;color:var(--text-secondary);">
            Each peg in the secret code can only be matched once. Exact position matches are counted first, then remaining colours are matched for misplaced pegs.
          </p>
        </div>

        <div class="modal-section">
          <div class="modal-label">Controls</div>
          <ul class="deduction-list">
            <li><strong>Tap or Drag</strong> pegs from the bottom tray into any socket in the active row.</li>
            <li><strong>Drag between slots</strong> to swap pegs around before submitting.</li>
            <li><strong>Keyboard (desktop):</strong> Keys <code>1–8</code> place a colour, <code>←/→</code> move the cursor, <code>Backspace</code> removes, <code>Enter</code> submits, and <code>H</code> steps through Coach hints.</li>
          </ul>
        </div>

        <div class="modal-section">
          <div class="modal-label">Modes &amp; Coaching</div>
          <ul class="deduction-list">
            <li><strong>Codebreaker:</strong> Crack the computer's code with the optional Coach Suite — remaining codes counter, contradiction alerts, 3-level progressive hints (<strong>Nudge → Explanation → Show Move</strong>), and post-game AI comparison.</li>
            <li><strong>Codemaker:</strong> Pick a secret code and watch Novice, Logical, or Master AI crack it — automatically or with manual feedback peg scoring.</li>
            <li><strong>Pass &amp; Play:</strong> Two players share one device with a privacy handoff screen.</li>
          </ul>
        </div>

        <button type="button" class="btn btn-primary btn-block" data-action="close">Got It</button>
      </div>
    </div>
  `;

  modalRoot.querySelectorAll('[data-action="close"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      modalRoot.innerHTML = '';
      onClose?.();
    });
  });

  modalRoot.querySelector('.modal-backdrop').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) {
      modalRoot.innerHTML = '';
      onClose?.();
    }
  });
}
