import { GRID, PALETTE } from '../core/01-config.js';
import { on } from '../core/06-event-bus.js';
import { triggerFlash, triggerHitstop, triggerShake } from '../render/10-pixel-canvas.js';
import { drawPiece } from '../render/12-pixel-sprites.js';
import {
  drawDitherRect,
  drawPixelLine,
  isVfxFlipped,
  sqCenterX,
  sqCenterY,
  sqOriginX,
  sqOriginY
} from './20-pixel-draw.js';
import { spawnBurst } from './21-particle-pool.js';

const AFTERIMAGE_POOL_SIZE = 12;
const RIPPLE_POOL_SIZE = 8;
const SCORCH_POOL_SIZE = 8;

const afterimages = new Array(AFTERIMAGE_POOL_SIZE);
const ripples = new Array(RIPPLE_POOL_SIZE);
const scorches = new Array(SCORCH_POOL_SIZE);

const dangerMask = new Uint8Array(64);
const armedCasterMask = new Uint8Array(64);
const summonLanded = new Uint8Array(64);

const summonState = {
  active: false,
  elapsed: 0,
  duration: 0.52
};

const promoPillar = {
  active: false,
  sq: -1,
  color: 'w',
  elapsed: 0,
  duration: 0.42
};

const turnSweep = {
  active: false,
  elapsed: 0,
  duration: 0.24,
  dir: 1
};

const killCam = {
  active: false,
  elapsed: 0,
  duration: 1.05,
  kingSq: -1,
  kingColor: 'b',
  attackerCount: 0,
  attackerSqs: new Int8Array(8),
  escapeCount: 0,
  escapeSqs: new Int8Array(8)
};

// Reused static return object (zero allocation per piece/frame)
const piecePropsOut = {
  offsetY: 0,
  liftPx: 0,
  shakeX: 0,
  squash: 0,
  glintColor: null,
  glintBandY: -1,
  isDanger: false,
  isPromoReady: false,
  hidden: false
};

const sweepOut = {
  progress: -1,
  dir: 1
};

let initialized = false;
let boundToBus = false;
let afterimageCursor = 0;
let rippleCursor = 0;
let scorchCursor = 0;
let emberTimer = 0;
let emberFlip = 0;

function ensurePools() {
  if (initialized) return;
  for (let i = 0; i < AFTERIMAGE_POOL_SIZE; i++) {
    afterimages[i] = { active: 0, piece: null, x: 0, y: 0, life: 0, maxLife: 0.16 };
  }
  for (let i = 0; i < RIPPLE_POOL_SIZE; i++) {
    ripples[i] = { active: 0, cx: 0, cy: 0, life: 0, maxLife: 0.34, maxRadius: 24, color: '#ff4d79' };
  }
  for (let i = 0; i < SCORCH_POOL_SIZE; i++) {
    scorches[i] = { active: 0, sq: -1, life: 0, maxLife: 1.6, color: '#a855f7' };
  }
  initialized = true;
}

export function clearBoardJuice() {
  ensurePools();
  for (let i = 0; i < AFTERIMAGE_POOL_SIZE; i++) afterimages[i].active = 0;
  for (let i = 0; i < RIPPLE_POOL_SIZE; i++) ripples[i].active = 0;
  for (let i = 0; i < SCORCH_POOL_SIZE; i++) scorches[i].active = 0;
  promoPillar.active = false;
  turnSweep.active = false;
  killCam.active = false;
  summonState.active = false;
  summonLanded.fill(0);
}

export function triggerSummonCascade() {
  ensurePools();
  summonState.active = true;
  summonState.elapsed = 0;
  summonLanded.fill(0);
}

export function triggerTurnSweep(dir = 1) {
  turnSweep.active = true;
  turnSweep.elapsed = 0;
  turnSweep.dir = dir >= 0 ? 1 : -1;
}

export function triggerPromotionPillar(sq, color = 'w') {
  if (sq < 0 || sq > 63) return;
  promoPillar.active = true;
  promoPillar.sq = sq;
  promoPillar.color = color;
  promoPillar.elapsed = 0;
  const cx = sqCenterX(sq);
  const cy = sqCenterY(sq);
  spawnBurst(cx, cy, 20, '#fde047', 66, 0.42, 1, -24);
  triggerFlash('#fde047', 2);
  triggerShake(2, 0.14);
}

export function triggerCaptureRipple(sq, color = '#ff4d79') {
  ensurePools();
  if (sq < 0 || sq > 63) return;
  const r = ripples[rippleCursor];
  rippleCursor = (rippleCursor + 1) % RIPPLE_POOL_SIZE;
  r.active = 1;
  r.cx = sqCenterX(sq);
  r.cy = sqCenterY(sq);
  r.life = 0;
  r.maxLife = 0.34;
  r.maxRadius = 24;
  r.color = color;

  const s = scorches[scorchCursor];
  scorchCursor = (scorchCursor + 1) % SCORCH_POOL_SIZE;
  s.active = 1;
  s.sq = sq;
  s.life = 0;
  s.maxLife = 1.65;
  s.color = color;
}

export function spawnAfterimage(piece, x, y, maxLife = 0.14) {
  ensurePools();
  if (!piece) return;
  const slot = afterimages[afterimageCursor];
  afterimageCursor = (afterimageCursor + 1) % AFTERIMAGE_POOL_SIZE;
  slot.active = 1;
  slot.piece = piece;
  slot.x = x | 0;
  slot.y = y | 0;
  slot.life = 0;
  slot.maxLife = maxLife;
}

export function triggerCheckmateKillCam(ev) {
  if (!ev || typeof ev.defeatedKingSq !== 'number' || ev.defeatedKingSq < 0) return;
  killCam.active = true;
  killCam.elapsed = 0;
  killCam.kingSq = ev.defeatedKingSq;
  killCam.kingColor = ev.winner === 'w' ? 'b' : 'w';

  const attackers = ev.attackerSquares || [];
  killCam.attackerCount = Math.min(8, attackers.length);
  for (let i = 0; i < killCam.attackerCount; i++) {
    killCam.attackerSqs[i] = attackers[i];
  }

  const escapes = ev.escapeSquares || [];
  killCam.escapeCount = Math.min(8, escapes.length);
  for (let i = 0; i < killCam.escapeCount; i++) {
    killCam.escapeSqs[i] = escapes[i];
  }

  triggerHitstop(5);
  triggerFlash('#ffffff', 2);
}

export function isKillCamActive() {
  return killCam.active;
}

export function getTurnSweepState() {
  if (!turnSweep.active) {
    sweepOut.progress = -1;
    sweepOut.dir = 1;
    return sweepOut;
  }
  sweepOut.progress = Math.min(1, turnSweep.elapsed / turnSweep.duration);
  sweepOut.dir = turnSweep.dir;
  return sweepOut;
}

/**
 * Recomputes Danger Intuition (!) and Armed Caster Resonance masks once per state change.
 */
export function syncBoardJuiceState(state) {
  dangerMask.fill(0);
  armedCasterMask.fill(0);
  if (!state || !state.board) return;

  const armed = state.rituals?.armed;
  if (!armed || armed.length === 0) return;

  for (let i = 0; i < armed.length; i++) {
    const r = armed[i];
    if (!r.ready || !r.hasValidTarget) continue;

    if (r.casterSquares) {
      for (let j = 0; j < r.casterSquares.length; j++) {
        const csq = r.casterSquares[j];
        if (csq >= 0 && csq < 64) armedCasterMask[csq] = 1;
      }
    }

    // Mark enemy non-King pieces directly threatened by this armed ritual
    if (r.type === 'RAILGUN' && r.rays) {
      for (let j = 0; j < r.rays.length; j++) {
        const victims = r.rays[j].victims;
        if (!victims) continue;
        for (let k = 0; k < victims.length; k++) {
          const vsq = victims[k].sq;
          const vp = state.board[vsq];
          if (vp && vp.type !== 'k') dangerMask[vsq] = 1;
        }
      }
    } else if (r.type === 'VOID_COLLAPSE' && r.targetSquares) {
      for (let j = 0; j < r.targetSquares.length; j++) {
        const vsq = r.targetSquares[j];
        const vp = state.board[vsq];
        if (vp && vp.type !== 'k') dangerMask[vsq] = 1;
      }
    }
  }
}

export function initBoardJuice() {
  ensurePools();
  if (boundToBus) return;
  boundToBus = true;

  on('PIECE_CAPTURED', (ev) => {
    if (!ev || typeof ev.sq !== 'number') return;
    const col = ev.cause === 'VOID_COLLAPSE'
      ? '#c084fc'
      : (ev.cause === 'RAILGUN' ? '#38bdf8' : '#ff4d79');
    triggerCaptureRipple(ev.sq, col);
  });

  on('MOVE_MADE', ({ move, prevState, state }) => {
    if (move?.promotion) {
      triggerPromotionPillar(move.to, prevState?.turn || 'w');
    }
    if (prevState && state && prevState.turn !== state.turn) {
      const nextIsBottom = (state.turn === 'w') !== isVfxFlipped();
      triggerTurnSweep(nextIsBottom ? 1 : -1);
    }
  });

  on('SPELL_CAST', (ev) => {
    if (!ev || !ev.state) return;
    if (ev.spellType === 'RAILGUN' || ev.spellType === 'VOID_COLLAPSE') {
      const nextIsBottom = (ev.state.turn === 'w') !== isVfxFlipped();
      triggerTurnSweep(nextIsBottom ? 1 : -1);
    }
  });

  on('SOUL_BURN', (ev) => {
    if (!ev || !ev.state) return;
    if (typeof ev.sq === 'number') {
      triggerCaptureRipple(ev.sq, '#c084fc');
    }
    const nextIsBottom = (ev.state.turn === 'w') !== isVfxFlipped();
    triggerTurnSweep(nextIsBottom ? 1 : -1);
  });

  on('GAME_OVER', (ev) => {
    if (ev?.status === 'CHECKMATE') {
      triggerCheckmateKillCam(ev);
    }
  });
}

function getSummonDelayForSq(sq) {
  const row = (sq / 8) | 0;
  const col = sq % 8;
  // Back ranks (0 & 7) land first, pawn ranks (1 & 6) immediately after
  const rankOrder = (row === 0 || row === 7) ? 0 : 1;
  return rankOrder * 0.14 + col * 0.022;
}

export function getPieceJuiceProps(sq, piece, elapsed, isSelected, isCheckKing, isLandingSquash) {
  piecePropsOut.offsetY = 0;
  piecePropsOut.liftPx = 0;
  piecePropsOut.shakeX = 0;
  piecePropsOut.squash = isLandingSquash ? 1 : 0;
  piecePropsOut.glintColor = null;
  piecePropsOut.glintBandY = -1;
  piecePropsOut.isDanger = dangerMask[sq] === 1;
  piecePropsOut.isPromoReady = false;
  piecePropsOut.hidden = false;

  // Match-Start Summon Cascade drop
  if (summonState.active) {
    const delay = getSummonDelayForSq(sq);
    const localT = summonState.elapsed - delay;
    if (localT < 0) {
      piecePropsOut.hidden = true;
      return piecePropsOut;
    }
    const dropDur = 0.16;
    if (localT < dropDur) {
      const p = localT / dropDur;
      const inv = 1 - p;
      piecePropsOut.liftPx = Math.round(inv * inv * 12);
      return piecePropsOut;
    }
    if (localT < dropDur + 0.05) {
      piecePropsOut.squash = 1;
    }
    if (!summonLanded[sq]) {
      summonLanded[sq] = 1;
      spawnBurst(sqCenterX(sq), sqOriginY(sq) + 19, 2, piece.color === 'w' ? '#5eead4' : '#ff4d79', 22, 0.16, 1, 0);
    }
  }

  // Selection lift
  if (isSelected) {
    piecePropsOut.liftPx = 2 + ((((elapsed * 5) | 0) & 1) ? 1 : 0);
  } else if (armedCasterMask[sq] === 1) {
    // Ritual caster gently levitates & glows
    piecePropsOut.liftPx = (((elapsed * 4 + sq) | 0) & 1) ? 2 : 1;
    piecePropsOut.glintColor = (((elapsed * 8) | 0) & 1) ? '#ffffff' : '#38bdf8';
  } else if (piece.type === 'k') {
    piecePropsOut.offsetY = Math.round(Math.sin(elapsed * 2.5));
  }

  // Check King micro-tremor (Sovereign Ward tension)
  if (isCheckKing) {
    const t = ((elapsed * 18) | 0) & 3;
    piecePropsOut.shakeX = t === 0 ? -1 : (t === 2 ? 1 : 0);
    piecePropsOut.glintColor = (t & 1) ? '#ffffff' : '#fde047';
  } else if (piecePropsOut.isDanger) {
    // Danger Intuition micro-jitter
    const t = ((elapsed * 12 + sq) | 0) & 7;
    if (t === 0) piecePropsOut.shakeX = -1;
    else if (t === 1) piecePropsOut.shakeX = 1;
  }

  // Living Accent Gem Glint Sweep (deterministic wave across the board every ~3.4s)
  if (!piecePropsOut.glintColor) {
    const cycle = (elapsed * 1.15 + (sq % 8) * 0.18 + ((sq / 8) | 0) * 0.12) % 3.8;
    if (cycle < 0.24) {
      piecePropsOut.glintColor = '#ffffff';
      piecePropsOut.glintBandY = Math.round((cycle / 0.24) * 16);
    }
  }

  // Pawn 1-step from promotion foreshadowing
  if (piece.type === 'p') {
    const row = (sq / 8) | 0;
    if ((piece.color === 'w' && row === 1) || (piece.color === 'b' && row === 6)) {
      piecePropsOut.isPromoReady = true;
    }
  }

  return piecePropsOut;
}

export function updateBoardJuice(dt, state) {
  ensurePools();

  if (summonState.active) {
    summonState.elapsed += dt;
    if (summonState.elapsed >= summonState.duration) {
      summonState.active = false;
    }
  }

  if (promoPillar.active) {
    promoPillar.elapsed += dt;
    if (promoPillar.elapsed >= promoPillar.duration) {
      promoPillar.active = false;
    }
  }

  if (turnSweep.active) {
    turnSweep.elapsed += dt;
    if (turnSweep.elapsed >= turnSweep.duration) {
      turnSweep.active = false;
    }
  }

  if (killCam.active) {
    killCam.elapsed += dt;
    if (killCam.elapsed >= killCam.duration) {
      killCam.active = false;
    }
  }

  for (let i = 0; i < AFTERIMAGE_POOL_SIZE; i++) {
    const a = afterimages[i];
    if (!a.active) continue;
    a.life += dt;
    if (a.life >= a.maxLife) a.active = 0;
  }

  for (let i = 0; i < RIPPLE_POOL_SIZE; i++) {
    const r = ripples[i];
    if (!r.active) continue;
    r.life += dt;
    if (r.life >= r.maxLife) r.active = 0;
  }

  for (let i = 0; i < SCORCH_POOL_SIZE; i++) {
    const s = scorches[i];
    if (!s.active) continue;
    s.life += dt;
    if (s.life >= s.maxLife) s.active = 0;
  }

  // Ambient rising embers from active player's 2 corner braziers
  if (state && (state.status === 'PLAYING' || state.status === 'CHECK')) {
    emberTimer += dt;
    if (emberTimer >= 0.42) {
      emberTimer = 0;
      emberFlip ^= 1;
      const flipped = isVfxFlipped();
      const activeIsBottom = (state.turn === 'w') !== flipped;
      const ex = emberFlip ? 8 : 231;
      const ey = activeIsBottom ? 238 : 43;
      const col = state.turn === 'w' ? '#5eead4' : '#ff4d79';
      spawnBurst(ex, ey, 1, col, 14, 0.55, 1, -28);
    }
  }
}

function drawDiamondRipple(ctx, cx, cy, r, color) {
  if (r <= 1) return;
  drawPixelLine(ctx, cx, cy - r, cx + r, cy, color, 1);
  drawPixelLine(ctx, cx + r, cy, cx, cy + r, color, 1);
  drawPixelLine(ctx, cx, cy + r, cx - r, cy, color, 1);
  drawPixelLine(ctx, cx - r, cy, cx, cy - r, color, 1);
}

/**
 * Under-piece layer: ground capture scorches, expanding diamond ripples, summon beams.
 */
export function renderBoardJuiceUnder(ctx, state, elapsed = 0) {
  ensurePools();
  const ts = GRID.TILE_SIZE;

  // 1. Fading capture scorch marks on stone floor
  for (let i = 0; i < SCORCH_POOL_SIZE; i++) {
    const s = scorches[i];
    if (!s.active) continue;
    const p = s.life / s.maxLife;
    const tx = sqOriginX(s.sq);
    const ty = sqOriginY(s.sq);
    const density = (1 - p) * 0.28;
    if (density > 0.05) {
      drawDitherRect(ctx, tx + 4, ty + 4, ts - 8, ts - 8, '#0b0812', density, 0, 0);
      if (p < 0.45) {
        drawDitherRect(ctx, tx + 7, ty + 7, ts - 14, ts - 14, s.color, (0.45 - p) * 0.5, 0, 0);
      }
    }
  }

  // 2. Expanding 1px diamond ground shockwave ripples
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < RIPPLE_POOL_SIZE; i++) {
    const r = ripples[i];
    if (!r.active) continue;
    const p = Math.min(1, r.life / r.maxLife);
    const ease = 1 - (1 - p) * (1 - p);
    const rad = Math.round(4 + ease * r.maxRadius);
    ctx.globalAlpha = Math.max(0.15, 1 - p);
    drawDiamondRipple(ctx, r.cx, r.cy, rad, r.color);
    if (p < 0.5) {
      drawDiamondRipple(ctx, r.cx, r.cy, Math.max(2, rad - 4), '#ffffff');
    }
  }
  ctx.restore();

  // 3. Match-Start Summon Cascade vertical 1px teleport beams
  if (summonState.active && state?.board) {
    const board = state.board;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let sq = 0; sq < 64; sq++) {
      const p = board[sq];
      if (!p) continue;
      const delay = getSummonDelayForSq(sq);
      const localT = summonState.elapsed - delay;
      if (localT >= -0.08 && localT <= 0.14) {
        const cx = sqCenterX(sq);
        const cy = sqOriginY(sq) + 18;
        const beamH = Math.round(18 + (1 - Math.abs(localT) * 6) * 26);
        ctx.fillStyle = p.color === 'w' ? '#5eead4' : '#ff4d79';
        ctx.fillRect(cx, Math.max(GRID.OFFSET_Y, cy - beamH), 1, Math.min(beamH, cy - GRID.OFFSET_Y));
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx - 2, cy, 5, 1);
      }
    }
    ctx.restore();
  }

  // 4. Afterimages (Bishop dash & Queen shimmer) drawn behind moving pieces
  for (let i = 0; i < AFTERIMAGE_POOL_SIZE; i++) {
    const a = afterimages[i];
    if (!a.active || !a.piece) continue;
    const alpha = Math.max(0.08, (1 - a.life / a.maxLife) * 0.42);
    drawPiece(ctx, a.piece, a.x, a.y, 0, 1, alpha, { noShadow: true });
  }
}

/**
 * Over-piece layer: Danger (!) badges, 7th-rank promotion mini-crowns,
 * Promotion Light Pillar, and Checkmate 2-Bit Noir Kill-Cam!
 */
export function renderBoardJuiceOver(ctx, state, elapsed = 0) {
  ensurePools();
  const blink = ((elapsed * 7) | 0) & 1;

  // 1. Danger (!) icons & 7th-rank Promotion mini-crowns
  if (state?.board && !killCam.active) {
    const board = state.board;
    for (let sq = 0; sq < 64; sq++) {
      const p = board[sq];
      if (!p) continue;
      const tx = sqOriginX(sq);
      const ty = sqOriginY(sq);

      if (dangerMask[sq] === 1 && p.type !== 'k') {
        const ix = tx + 19;
        const iy = ty + 2;
        ctx.fillStyle = PALETTE.outline;
        ctx.fillRect(ix - 1, iy - 1, 3, 7);
        ctx.fillStyle = blink ? '#ffffff' : '#ff2e55';
        ctx.fillRect(ix, iy, 1, 3);
        ctx.fillRect(ix, iy + 4, 1, 1);
      }

      if (p.type === 'p') {
        const row = (sq / 8) | 0;
        if ((p.color === 'w' && row === 1) || (p.color === 'b' && row === 6)) {
          const cx = tx + 10;
          const cy = ty + 1 + (blink ? 0 : 1);
          ctx.fillStyle = blink ? '#fde047' : '#d4a64a';
          ctx.fillRect(cx, cy, 1, 2);
          ctx.fillRect(cx + 2, cy - 1, 1, 3);
          ctx.fillRect(cx + 4, cy, 1, 2);
          ctx.fillRect(cx, cy + 1, 5, 1);
        }
      }
    }
  }

  // 2. Promotion Light Pillar (vertical golden dithered beam)
  if (promoPillar.active && promoPillar.sq >= 0) {
    const p = Math.min(1, promoPillar.elapsed / promoPillar.duration);
    const inv = 1 - p;
    const tx = sqOriginX(promoPillar.sq);
    const ty = sqOriginY(promoPillar.sq);
    const halfW = Math.max(1, Math.round(9 * inv));
    const cx = tx + 12;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawDitherRect(ctx, cx - halfW, GRID.OFFSET_Y, halfW * 2, (ty + 20) - GRID.OFFSET_Y, '#fde047', 0.45 * inv, 0, (elapsed * 24) | 0);
    if (p < 0.65) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - 1, GRID.OFFSET_Y, 2, (ty + 18) - GRID.OFFSET_Y);
    }
    ctx.restore();
  }

  // 3. Checkmate 2-Bit Noir Kill-Cam!
  if (killCam.active && killCam.kingSq >= 0 && state?.board) {
    const p = Math.min(1, killCam.elapsed / killCam.duration);
    // Fade Noir veil out smoothly near the end
    const veilAlpha = p < 0.72 ? 0.72 : Math.max(0, 0.72 * (1 - (p - 0.72) / 0.28));

    // Dim the entire board into high-contrast Noir
    ctx.save();
    ctx.fillStyle = `rgba(8, 5, 16, ${veilAlpha.toFixed(2)})`;
    ctx.fillRect(GRID.OFFSET_X, GRID.OFFSET_Y, GRID.BOARD_SIZE * GRID.TILE_SIZE, GRID.BOARD_SIZE * GRID.TILE_SIZE);
    ctx.restore();

    const kx = sqCenterX(killCam.kingSq);
    const ky = sqCenterY(killCam.kingSq);

    // Draw blazing crimson/gold attack lines from checking pieces to defeated King
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < killCam.attackerCount; i++) {
      const asq = killCam.attackerSqs[i];
      if (asq < 0) continue;
      const ax = sqCenterX(asq);
      const ay = sqCenterY(asq);
      drawPixelLine(ctx, ax, ay, kx, ky, '#ff2e55', 3);
      drawPixelLine(ctx, ax, ay, kx, ky, blink ? '#ffffff' : '#fde047', 1);
    }
    ctx.restore();

    // Draw crisp X-locks on blocked escape squares around the defeated King
    if (p >= 0.08 && p <= 0.85) {
      for (let i = 0; i < killCam.escapeCount; i++) {
        const esq = killCam.escapeSqs[i];
        if (esq < 0) continue;
        const ex = sqCenterX(esq);
        const ey = sqCenterY(esq);
        ctx.fillStyle = blink ? '#ff4d79' : '#be123c';
        for (let k = -3; k <= 3; k++) {
          ctx.fillRect(ex + k, ey + k, 1, 1);
          ctx.fillRect(ex + k, ey - k, 1, 1);
        }
      }
    }

    // Re-draw checking attacker piece(s) brightly ON TOP of the Noir veil!
    for (let i = 0; i < killCam.attackerCount; i++) {
      const asq = killCam.attackerSqs[i];
      const ap = asq >= 0 ? state.board[asq] : null;
      if (ap) {
        drawPiece(ctx, ap, sqOriginX(asq), sqOriginY(asq), 0, 2, 1, { glintColor: '#ffffff' });
      }
    }

    // Re-draw defeated King brightly ON TOP until crown shatter kicks in at 0.48s
    if (killCam.elapsed < 0.50) {
      const kp = state.board[killCam.kingSq];
      if (kp) {
        const jitter = (((elapsed * 26) | 0) & 1) ? -1 : 1;
        drawPiece(ctx, kp, sqOriginX(killCam.kingSq), sqOriginY(killCam.kingSq), 0, 0, 1, {
          shakeX: jitter,
          glintColor: '#ff2e55'
        });
      }
    }
  }
}
