import { on } from '../core/06-event-bus.js';

const MUTE_STORAGE_KEY = 'arcane_chess_muted';

let audioCtx = null;
let masterGain = null;
let noiseBuffer = null;
let muted = false;
let initialized = false;
let unlocked = false;

function readSavedMute() {
  try {
    return window.localStorage?.getItem(MUTE_STORAGE_KEY) === '1';
  } catch (_) {
    return false;
  }
}

function saveMute(val) {
  try {
    window.localStorage?.setItem(MUTE_STORAGE_KEY, val ? '1' : '0');
  } catch (_) {
    // Ignore storage restriction in strict WebViews
  }
}

function ensureContext() {
  if (typeof window === 'undefined') return null;
  if (audioCtx) {
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;

  try {
    audioCtx = new Ctx();
    const comp = audioCtx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 18;
    comp.ratio.value = 6;
    comp.attack.value = 0.004;
    comp.release.value = 0.12;

    masterGain = audioCtx.createGain();
    masterGain.gain.value = muted ? 0 : 0.28;

    masterGain.connect(comp);
    comp.connect(audioCtx.destination);

    // Pre-generate 1-second 8-bit LFSR-style retro noise buffer ONCE
    const sr = audioCtx.sampleRate;
    const len = sr;
    noiseBuffer = audioCtx.createBuffer(1, len, sr);
    const data = noiseBuffer.getChannelData(0);
    let lfsr = 0x7fff;
    for (let i = 0; i < len; i++) {
      // Hold each 8-bit step for 4 samples for crunchy NES-style timbre
      if ((i & 3) === 0) {
        const bit = ((lfsr >> 0) ^ (lfsr >> 1)) & 1;
        lfsr = (lfsr >> 1) | (bit << 14);
      }
      data[i] = (lfsr & 1) ? 0.75 : -0.75;
    }

    unlocked = true;
    return audioCtx;
  } catch (_) {
    return null;
  }
}

function tone(type, f0, f1, dur, delay = 0, vol = 0.45) {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx || !masterGain) return;

  const t0 = ctx.currentTime + delay;
  const t1 = t0 + dur;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, f0), t0);
  if (f1 !== f0) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t1);
  }

  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.008, dur * 0.2));
  gain.gain.exponentialRampToValueAtTime(0.0001, t1);

  osc.connect(gain);
  gain.connect(masterGain);

  osc.start(t0);
  osc.stop(t1 + 0.01);
}

function noise(dur, delay = 0, vol = 0.35, cutoff = 1800, filterType = 'bandpass') {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx || !masterGain || !noiseBuffer) return;

  const t0 = ctx.currentTime + delay;
  const t1 = t0 + dur;

  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(cutoff, t0);
  filter.Q.value = 1.4;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, t1);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(masterGain);

  src.start(t0);
  src.stop(t1 + 0.01);
}

export function isMuted() {
  return muted;
}

export function setMuted(flag) {
  muted = Boolean(flag);
  saveMute(muted);
  if (masterGain && audioCtx) {
    masterGain.gain.setTargetAtTime(muted ? 0 : 0.28, audioCtx.currentTime, 0.01);
  }
  return muted;
}

export function toggleMute() {
  const next = setMuted(!muted);
  if (!next) {
    ensureContext();
    playSfx('ui_tick');
  }
  return next;
}

/**
 * Plays a named procedural chiptune SFX patch.
 */
export function playSfx(name, data = null) {
  if (muted) return;
  if (!ensureContext()) return;

  switch (name) {
    case 'ui_tick':
      tone('square', 660, 880, 0.04, 0, 0.22);
      break;

    case 'move':
      tone('triangle', 260, 145, 0.055, 0, 0.45);
      noise(0.025, 0, 0.16, 1200, 'bandpass');
      break;

    case 'castle':
      tone('triangle', 260, 190, 0.06, 0, 0.4);
      tone('triangle', 330, 240, 0.06, 0.055, 0.4);
      tone('square', 392, 523, 0.09, 0.10, 0.24);
      break;

    case 'capture':
      tone('square', 220, 75, 0.10, 0, 0.42);
      noise(0.085, 0, 0.36, 950, 'bandpass');
      break;

    case 'harvest': {
      const gained = Math.max(1, Math.min(9, data?.manaHarvested || 1));
      const notes = [523.25, 659.25, 783.99, 1046.5];
      const count = gained >= 5 ? 4 : (gained >= 3 ? 3 : 2);
      for (let i = 0; i < count; i++) {
        tone('triangle', notes[i], notes[i] * 1.03, 0.09, 0.07 + i * 0.055, 0.34);
      }
      break;
    }

    case 'tether_block':
      // Dull muted metallic thud when Soul Tether blocks Blood Harvest to 0 Mana
      tone('sawtooth', 165, 82, 0.13, 0.04, 0.30);
      tone('square', 110, 70, 0.11, 0.06, 0.22);
      break;

    case 'railgun':
      // 1. Charge whine (0.00 - 0.16s)
      tone('sawtooth', 220, 1180, 0.16, 0, 0.26);
      tone('square', 440, 1320, 0.15, 0.01, 0.16);
      // 2. Massive plasma blast (0.16s+)
      tone('square', 840, 52, 0.28, 0.16, 0.50);
      tone('sawtooth', 320, 44, 0.30, 0.16, 0.36);
      noise(0.28, 0.16, 0.50, 1400, 'lowpass');
      break;

    case 'aegis_block':
      // Crisp golden shield deflect clang
      tone('square', 880, 1320, 0.07, 0.16, 0.35);
      tone('triangle', 1760, 1568, 0.16, 0.19, 0.30);
      break;

    case 'void_collapse':
      // Gravity pull whine -> deep sub-bass singularity implosion
      tone('triangle', 540, 110, 0.24, 0, 0.34);
      tone('sawtooth', 280, 70, 0.24, 0.02, 0.22);
      tone('square', 140, 38, 0.32, 0.24, 0.52);
      noise(0.24, 0.24, 0.44, 650, 'lowpass');
      break;

    case 'chain_light':
      // High-voltage snapping crackle + icy chime
      tone('square', 1480, 2240, 0.045, 0, 0.28);
      tone('square', 1960, 1120, 0.05, 0.04, 0.26);
      tone('square', 2400, 980, 0.06, 0.08, 0.24);
      noise(0.14, 0, 0.38, 3400, 'highpass');
      tone('triangle', 1568, 2093, 0.12, 0.11, 0.22);
      break;

    case 'phase_shift':
      tone('triangle', 420, 960, 0.18, 0, 0.34);
      tone('sine', 630, 1280, 0.20, 0.03, 0.28);
      break;

    case 'sanctuary_pulse':
      tone('square', 392, 587.3, 0.14, 0, 0.28);
      tone('triangle', 587.3, 784, 0.22, 0.05, 0.36);
      noise(0.10, 0.02, 0.24, 1600, 'bandpass');
      break;

    case 'soul_burn':
      noise(0.18, 0, 0.34, 1300, 'bandpass');
      tone('sawtooth', 293.66, 440, 0.12, 0.02, 0.26);
      tone('triangle', 440, 659.25, 0.14, 0.09, 0.32);
      tone('square', 659.25, 880, 0.14, 0.16, 0.26);
      break;

    case 'ritual_break':
      tone('square', 987.77, 739.99, 0.07, 0.02, 0.28);
      tone('triangle', 1174.66, 1567.98, 0.12, 0.08, 0.30);
      break;

    case 'ritual_armed':
      tone('triangle', 440, 554.37, 0.08, 0.06, 0.22);
      tone('triangle', 659.25, 880, 0.12, 0.13, 0.24);
      break;

    case 'check':
      tone('square', 659.25, 659.25, 0.08, 0.04, 0.32);
      tone('square', 987.77, 987.77, 0.14, 0.13, 0.34);
      break;

    case 'checkmate': {
      const fanfare = [523.25, 659.25, 783.99, 1046.5];
      for (let i = 0; i < fanfare.length; i++) {
        tone('square', fanfare[i], fanfare[i], i === 3 ? 0.36 : 0.11, 0.05 + i * 0.09, 0.30);
        tone('triangle', fanfare[i] * 0.5, fanfare[i] * 0.5, i === 3 ? 0.38 : 0.11, 0.05 + i * 0.09, 0.28);
      }
      break;
    }

    case 'draw':
      tone('triangle', 440, 392, 0.14, 0.04, 0.30);
      tone('triangle', 349.23, 329.63, 0.22, 0.18, 0.30);
      break;

    default:
      break;
  }
}

/**
 * Initializes Web Audio auto-unlock on first user gesture and wires all SFX
 * reactively to core/06-event-bus.js.
 */
export function initAudio() {
  if (initialized) return;
  initialized = true;
  muted = readSavedMute();

  if (typeof window !== 'undefined') {
    const unlock = () => {
      if (unlocked && audioCtx && audioCtx.state === 'running') return;
      ensureContext();
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  on('MOVE_MADE', ({ move, state }) => {
    if (move?.castle) playSfx('castle');
    else if (!move?.capture) playSfx('move');

    if (state?.status === 'CHECK') {
      playSfx('check');
    }
  });

  on('PIECE_CAPTURED', (ev) => {
    if (ev?.cause === 'MOVE') playSfx('capture');
    if (ev?.tetherBlockedMana) {
      playSfx('tether_block');
    } else if ((ev?.manaHarvested || 0) > 0) {
      playSfx('harvest', ev);
    }
  });

  on('SPELL_CAST', (ev) => {
    const t = ev?.spellType;
    if (t === 'RAILGUN') {
      playSfx('railgun');
      if (ev.blockedBy === 'AEGIS_WALL' || ev.blockedBy === 'KING') {
        playSfx('aegis_block');
      }
    } else if (t === 'VOID_COLLAPSE') {
      playSfx('void_collapse');
    } else if (t === 'CHAIN_LIGHT') {
      playSfx('chain_light');
    } else if (t === 'PHASE_SHIFT') {
      playSfx('phase_shift');
    } else if (t === 'SANCTUARY_PULSE') {
      playSfx('sanctuary_pulse');
    }
  });

  on('SOUL_BURN', () => {
    playSfx('soul_burn');
  });

  on('RITUALS_UPDATED', (ev) => {
    if (ev?.disruptedRituals && ev.disruptedRituals.length > 0) {
      playSfx('ritual_break');
    } else if (ev?.armed && ev.armed.some((r) => r.ready && r.hasValidTarget && r.color === ev.state?.turn)) {
      playSfx('ritual_armed');
    }
  });

  on('GAME_OVER', (ev) => {
    if (ev?.status === 'CHECKMATE') playSfx('checkmate');
    else playSfx('draw');
  });
}
