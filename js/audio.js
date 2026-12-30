/**
 * Synthesized Web Audio API tactile sound effects + Android haptics.
 * Zero external audio files — works 100% offline.
 */

let audioCtx = null;
let enabled = true;

function getCtx() {
  if (!enabled) return null;
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function setSoundEnabled(value) {
  enabled = Boolean(value);
}

export function isSoundEnabled() {
  return enabled;
}

export function vibrate(pattern = 15) {
  if (!enabled) return;
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // ignore unsupported vibration errors
    }
  }
}

function playTone({ freq, endFreq, duration, type = 'sine', gain = 0.12, delay = 0 }) {
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
  }

  amp.gain.setValueAtTime(0.0001, now);
  amp.gain.linearRampToValueAtTime(gain, now + 0.008);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(amp);
  amp.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playPegPlace(theme = 'tabletop-wood') {
  vibrate(12);
  if (theme === 'arcade-neon') {
    playTone({ freq: 520, endFreq: 760, duration: 0.065, type: 'triangle', gain: 0.1 });
  } else {
    // Warm wooden peg tap
    playTone({ freq: 290, endFreq: 145, duration: 0.06, type: 'triangle', gain: 0.14 });
    playTone({ freq: 620, endFreq: 310, duration: 0.03, type: 'sine', gain: 0.05 });
  }
}

export function playPegRemove(theme = 'tabletop-wood') {
  vibrate(8);
  if (theme === 'arcade-neon') {
    playTone({ freq: 380, endFreq: 210, duration: 0.06, type: 'sine', gain: 0.08 });
  } else {
    playTone({ freq: 220, endFreq: 120, duration: 0.055, type: 'sine', gain: 0.09 });
  }
}

export function playSubmit(theme = 'tabletop-wood') {
  vibrate(20);
  if (theme === 'arcade-neon') {
    playTone({ freq: 440, endFreq: 554, duration: 0.07, type: 'square', gain: 0.06 });
    playTone({ freq: 660, endFreq: 880, duration: 0.09, type: 'square', gain: 0.05, delay: 0.055 });
  } else {
    playTone({ freq: 330, endFreq: 190, duration: 0.07, type: 'triangle', gain: 0.12 });
    playTone({ freq: 440, endFreq: 360, duration: 0.08, type: 'sine', gain: 0.08, delay: 0.05 });
  }
}

export function playError(theme = 'tabletop-wood') {
  vibrate([30, 40, 30]);
  if (theme === 'arcade-neon') {
    playTone({ freq: 200, endFreq: 130, duration: 0.12, type: 'sawtooth', gain: 0.07 });
    playTone({ freq: 150, endFreq: 95, duration: 0.14, type: 'sawtooth', gain: 0.07, delay: 0.09 });
  } else {
    playTone({ freq: 180, endFreq: 145, duration: 0.1, type: 'triangle', gain: 0.11 });
    playTone({ freq: 145, endFreq: 115, duration: 0.12, type: 'triangle', gain: 0.1, delay: 0.08 });
  }
}

export function playWin(theme = 'tabletop-wood') {
  vibrate([25, 40, 25, 40, 50]);
  const notes = theme === 'arcade-neon'
    ? [523.25, 659.25, 783.99, 1046.5]
    : [392.0, 493.88, 587.33, 783.99];
  const wave = theme === 'arcade-neon' ? 'square' : 'triangle';
  const gain = theme === 'arcade-neon' ? 0.065 : 0.11;

  notes.forEach((n, i) => {
    playTone({ freq: n, duration: i === notes.length - 1 ? 0.34 : 0.12, type: wave, gain, delay: i * 0.09 });
  });
}

export function playLoss(theme = 'tabletop-wood') {
  vibrate([40, 50, 80]);
  const notes = [330, 293.66, 246.94, 196];
  const wave = theme === 'arcade-neon' ? 'sawtooth' : 'sine';
  const gain = theme === 'arcade-neon' ? 0.055 : 0.1;

  notes.forEach((n, i) => {
    playTone({ freq: n, duration: i === notes.length - 1 ? 0.3 : 0.14, type: wave, gain, delay: i * 0.11 });
  });
}
