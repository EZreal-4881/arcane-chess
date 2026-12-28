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

    case 'move': {
      // Piece-weight adaptive stone thud: Pawn light/high, Knight snappy, Rook/Queen heavy/low
      const pt = data?.pieceType || 'p';
      const pitchMap = { p: 320, n: 290, b: 265, k: 220, r: 185, q: 175 };
      const f0 = pitchMap[pt] || 260;
      const f1 = Math.round(f0 * 0.54);
      const heavy = pt === 'r' || pt === 'q';
      tone('triangle', f0, f1, heavy ? 0.075 : 0.052, 0, heavy ? 0.52 : 0.42);
      noise(heavy ? 0.036 : 0.022, 0, heavy ? 0.22 : 0.14, heavy ? 900 : 1450, 'bandpass');
      break;
    }

    case 'promote': {
      const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      for (let i = 0; i < chord.length; i++) {
        tone('triangle', chord[i], chord[i] * 1.02, 0.11, i * 0.045, 0.30);
      }
      break;
    }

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
      // 1. Extended 0.44s twin-stage charge whine + power lock
      tone('sawtooth', 180, 760, 0.22, 0, 0.22);
      tone('sawtooth', 520, 1480, 0.22, 0.22, 0.28);
      tone('square', 360, 1520, 0.42, 0.02, 0.16);
      // 2. Massive plasma blast at 0.44s!
      tone('square', 880, 48, 0.36, 0.44, 0.52);
      tone('sawtooth', 340, 42, 0.38, 0.44, 0.38);
      noise(0.34, 0.44, 0.52, 1400, 'lowpass');
      break;

    case 'aegis_block':
      // Crisp golden shield deflect clang synced at 0.44s impact
      tone('square', 880, 1320, 0.08, 0.44, 0.36);
      tone('triangle', 1760, 1568, 0.18, 0.47, 0.32);
      break;

    case 'void_collapse':
      // Extended 0.50s triangle charge + gravity pull whine -> deep sub-bass singularity implosion
      tone('triangle', 620, 140, 0.26, 0, 0.30);
      tone('triangle', 480, 88, 0.26, 0.24, 0.36);
      tone('sawtooth', 260, 62, 0.48, 0.02, 0.24);
      tone('square', 145, 36, 0.38, 0.50, 0.54);
      noise(0.30, 0.50, 0.46, 650, 'lowpass');
      break;

    case 'chain_light':
      // 0.28s electric charge hum -> high-voltage snapping crackle + icy chime
      tone('sawtooth', 320, 980, 0.26, 0, 0.20);
      tone('square', 1480, 2240, 0.055, 0.28, 0.30);
      tone('square', 1960, 1120, 0.06, 0.33, 0.28);
      tone('square', 2400, 980, 0.07, 0.38, 0.26);
      noise(0.18, 0.28, 0.40, 3400, 'highpass');
      tone('triangle', 1568, 2093, 0.16, 0.40, 0.24);
      break;

    case 'phase_shift':
      // 0.24s inward phase hum -> shimmering ascension
      tone('sine', 280, 560, 0.22, 0, 0.24);
      tone('triangle', 420, 1080, 0.26, 0.24, 0.36);
      tone('sine', 630, 1420, 0.28, 0.27, 0.30);
      break;

    case 'sanctuary_pulse':
      // 0.24s golden bastion charge -> radial pulse blast
      tone('triangle', 293.66, 440, 0.22, 0, 0.26);
      tone('square', 392, 587.3, 0.16, 0.24, 0.30);
      tone('triangle', 587.3, 880, 0.26, 0.29, 0.38);
      noise(0.14, 0.24, 0.26, 1600, 'bandpass');
      break;

    case 'soul_burn':
      // 0.36s sacrificial swirl -> ignition & mana chime
      tone('sawtooth', 220, 440, 0.34, 0, 0.24);
      noise(0.24, 0.36, 0.36, 1300, 'bandpass');
      tone('triangle', 440, 659.25, 0.16, 0.36, 0.34);
      tone('square', 659.25, 987.77, 0.18, 0.44, 0.28);
      break;

    case 'bastion_trigger':
      tone('square', 880, 1174, 0.08, 0, 0.28);
      tone('triangle', 1568, 2093, 0.16, 0.05, 0.28);
      noise(0.12, 0.04, 0.26, 2800, 'highpass');
      break;

    case 'eclipse_drain':
      tone('sine', 740, 310, 0.22, 0, 0.26);
      tone('triangle', 370, 620, 0.18, 0.14, 0.24);
      break;

    case 'siphon_lance':
      tone('sawtooth', 260, 740, 0.28, 0, 0.22);
      tone('square', 660, 180, 0.22, 0.30, 0.36);
      tone('triangle', 523.25, 1046.5, 0.20, 0.36, 0.32);
      break;

    case 'shadow_step':
      noise(0.20, 0, 0.22, 1600, 'bandpass');
      tone('triangle', 580, 220, 0.14, 0.22, 0.30);
      tone('square', 440, 880, 0.12, 0.26, 0.24);
      break;

    case 'quantum_swap':
      tone('triangle', 440, 880, 0.26, 0, 0.24);
      tone('square', 880, 440, 0.14, 0.30, 0.28);
      tone('square', 587.3, 1174.6, 0.18, 0.34, 0.30);
      break;

    case 'prism_parry':
      tone('triangle', 880, 1760, 0.32, 0, 0.22);
      tone('triangle', 1760, 2637, 0.22, 0.36, 0.34);
      tone('square', 1318.5, 1975.5, 0.16, 0.40, 0.22);
      break;

    case 'prism_reflect':
      tone('triangle', 1760, 2637, 0.10, 0.46, 0.38);
      tone('sawtooth', 1200, 180, 0.32, 0.50, 0.44);
      noise(0.26, 0.48, 0.42, 2200, 'bandpass');
      break;

    case 'obelisk_seal':
      noise(0.36, 0, 0.22, 500, 'lowpass');
      tone('sawtooth', 140, 58, 0.34, 0.42, 0.48);
      noise(0.28, 0.42, 0.46, 800, 'lowpass');
      tone('triangle', 392, 587.3, 0.18, 0.46, 0.26);
      break;

    case 'gravity_well':
      tone('triangle', 480, 96, 0.46, 0, 0.30);
      tone('sawtooth', 220, 46, 0.40, 0.48, 0.52);
      noise(0.32, 0.48, 0.46, 620, 'lowpass');
      break;

    case 'blood_coronation':
      tone('triangle', 392, 523.25, 0.18, 0, 0.26);
      tone('triangle', 523.25, 659.25, 0.18, 0.16, 0.28);
      tone('triangle', 659.25, 783.99, 0.18, 0.32, 0.30);
      tone('square', 783.99, 1046.5, 0.28, 0.50, 0.36);
      noise(0.22, 0.50, 0.34, 3200, 'highpass');
      break;

    case 'solar_flare':
      tone('triangle', 330, 660, 0.48, 0, 0.28);
      tone('sine', 495, 990, 0.48, 0.04, 0.24);
      tone('square', 523.25, 1046.5, 0.36, 0.52, 0.40);
      tone('sawtooth', 261.63, 130.81, 0.42, 0.52, 0.38);
      noise(0.34, 0.52, 0.44, 1800, 'bandpass');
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
    if (move?.promotion) playSfx('promote');
    else if (move?.castle) playSfx('castle');
    else if (!move?.capture) playSfx('move', { pieceType: move?.piece?.type });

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
      if (ev.reflected) playSfx('prism_reflect');
      else if (ev.blockedBy === 'AEGIS_WALL' || ev.blockedBy === 'KING') playSfx('aegis_block');
    } else if (t === 'VOID_COLLAPSE') {
      playSfx('void_collapse');
      if (ev.reflected) playSfx('prism_reflect');
    } else if (t === 'CHAIN_LIGHT') playSfx('chain_light');
    else if (t === 'PHASE_SHIFT') playSfx('phase_shift');
    else if (t === 'SANCTUARY_PULSE') playSfx('sanctuary_pulse');
    else if (t === 'BASTION_TRIGGER') playSfx('bastion_trigger');
    else if (t === 'ECLIPSE_DRAIN') playSfx('eclipse_drain');
    else if (t === 'SIPHON_LANCE') playSfx('siphon_lance');
    else if (t === 'SHADOW_STEP') playSfx('shadow_step');
    else if (t === 'QUANTUM_SWAP') playSfx('quantum_swap');
    else if (t === 'PRISM_PARRY') playSfx('prism_parry');
    else if (t === 'OBELISK_SEAL') playSfx('obelisk_seal');
    else if (t === 'GRAVITY_WELL') playSfx('gravity_well');
    else if (t === 'BLOOD_CORONATION') playSfx('blood_coronation');
    else if (t === 'SOLAR_FLARE') playSfx('solar_flare');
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
