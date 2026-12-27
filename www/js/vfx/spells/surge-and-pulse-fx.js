import { PALETTE } from '../../core/01-config.js';
import { triggerFlash, triggerHitstop, triggerShake } from '../../render/10-pixel-canvas.js';
import {
  drawDitherRect,
  drawPixelCircle,
  drawPixelLightning,
  drawPixelLine,
  sqCenterX,
  sqCenterY,
  sqOriginX,
  sqOriginY
} from '../20-pixel-draw.js';
import {
  getAltarTargetX,
  getAltarTargetY,
  spawnBurst,
  spawnFloatingText
} from '../21-particle-pool.js';

export const CHAIN_LIGHT_DURATION = 0.50;
export const PHASE_SHIFT_DURATION = 0.44;
export const SANCTUARY_PULSE_DURATION = 0.50;
export const SOUL_BURN_DURATION = 0.54;

// --- 1. CHAIN LIGHTNING (Fork Surge) ---
export function updateChainLightFx(slot) {
  if (!slot.impactFired && slot.elapsed >= 0.04) {
    slot.impactFired = 1;
    triggerHitstop(2);
    triggerShake(2.5, 0.16);
    triggerFlash('#38bdf8', 2);

    if (slot.targetSq >= 0) {
      const tx = sqCenterX(slot.targetSq);
      const ty = sqCenterY(slot.targetSq);
      spawnBurst(tx, ty, 20, '#7dd3fc', 70, 0.36, 1, 0);
      spawnFloatingText(tx, ty - 11, 'FROZEN!', '#7dd3fc', 0.95);
    }
  }
}

export function renderChainLightFx(ctx, slot) {
  const t = slot.elapsed;
  if (slot.sourceSq < 0 || slot.targetSq < 0) return;

  const sx = sqCenterX(slot.sourceSq);
  const sy = sqCenterY(slot.sourceSq);
  const tx = sqCenterX(slot.targetSq);
  const ty = sqCenterY(slot.targetSq);
  const seed = ((t * 28) | 0) + 7;

  // Main jagged bolt from forker to frozen target
  if (t < 0.34) {
    drawPixelLightning(ctx, sx, sy, tx, ty, '#38bdf8', '#ffffff', seed, 8, 7);
    // Faint secondary crackle toward other forked square(s)
    const forks = slot.forkedSquares;
    if (forks) {
      for (let i = 0; i < forks.length; i++) {
        if (forks[i] === slot.targetSq) continue;
        drawPixelLightning(ctx, sx, sy, sqCenterX(forks[i]), sqCenterY(forks[i]), '#0284c7', '#bae6fd', seed + 13 + i, 5, 5);
      }
    }
  }

  // Snapping ice-crystal freeze cage over target square
  const p = Math.min(1, t / CHAIN_LIGHT_DURATION);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const r = Math.max(4, Math.round(15 * (1 - p * 0.55)));
  drawPixelCircle(ctx, tx, ty, r, '#7dd3fc', false);
  drawDitherRect(ctx, sqOriginX(slot.targetSq) + 2, sqOriginY(slot.targetSq) + 2, 20, 20, '#38bdf8', (1 - p) * 0.55, 0, 0);
  ctx.restore();
}

// --- 2. PHASE SHIFT (Discovered Attack Surge) ---
export function updatePhaseShiftFx(slot) {
  if (!slot.impactFired && slot.elapsed >= 0.03) {
    slot.impactFired = 1;
    triggerShake(1.5, 0.10);
    triggerFlash('#c084fc', 1);

    if (slot.sourceSq >= 0) {
      const sx = sqCenterX(slot.sourceSq);
      const sy = sqCenterY(slot.sourceSq);
      spawnBurst(sx, sy, 16, '#e879f9', 52, 0.35, 1, 0);
      spawnFloatingText(sx, sy - 11, 'PHASED!', '#e879f9', 0.95);
    }
  }
}

export function renderPhaseShiftFx(ctx, slot) {
  const t = slot.elapsed;
  if (slot.sourceSq < 0) return;

  const sx = sqCenterX(slot.sourceSq);
  const sy = sqCenterY(slot.sourceSq);
  const ox = sqOriginX(slot.sourceSq);
  const oy = sqOriginY(slot.sourceSq);
  const p = Math.min(1, t / PHASE_SHIFT_DURATION);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  drawPixelCircle(ctx, sx, sy, Math.round(3 + p * 18), '#c084fc', false);
  drawPixelCircle(ctx, sx, sy, Math.round(1 + p * 12), '#ffffff', false);

  // Horizontal glitch scanlines sweeping up the piece
  const bandY = oy + Math.round((1 - p) * 20);
  ctx.fillStyle = '#f0abfc';
  ctx.fillRect(ox + 2, bandY, 20, 2);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(ox + 5, bandY + 3, 14, 1);
  ctx.restore();
}

// --- 3. SANCTUARY PULSE (Castling Bonus, 0 Mana) ---
export function updateSanctuaryPulseFx(slot) {
  if (!slot.impactFired && slot.elapsed >= 0.04) {
    slot.impactFired = 1;
    triggerShake(2.5, 0.16);
    triggerFlash('#f7c948', 1);

    if (slot.sourceSq >= 0) {
      const kx = sqCenterX(slot.sourceSq);
      const ky = sqCenterY(slot.sourceSq);
      spawnBurst(kx, ky, 18, '#fde047', 68, 0.38, 1, 0);
      spawnFloatingText(kx, ky - 11, 'PULSE!', '#fde047', 0.95);
    }

    const pushed = slot.pushed || [];
    for (let i = 0; i < pushed.length; i++) {
      spawnBurst(sqCenterX(pushed[i].to), sqCenterY(pushed[i].to), 10, '#5eead4', 44, 0.28, 1, 0);
    }
  }
}

export function renderSanctuaryPulseFx(ctx, slot) {
  const t = slot.elapsed;
  if (slot.sourceSq < 0) return;

  const kx = sqCenterX(slot.sourceSq);
  const ky = sqCenterY(slot.sourceSq);
  const p = Math.min(1, t / SANCTUARY_PULSE_DURATION);
  const inv = 1 - p;
  const ease = 1 - inv * inv;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  drawPixelCircle(ctx, kx, ky, Math.round(6 + ease * 48), '#fde047', false);
  if (p < 0.7) {
    drawPixelCircle(ctx, kx, ky, Math.round(4 + ease * 34), '#5eead4', false);
  }

  // Directional knockback streaks for every pushed enemy piece
  const pushed = slot.pushed || [];
  if (p < 0.65) {
    for (let i = 0; i < pushed.length; i++) {
      drawPixelLine(
        ctx,
        sqCenterX(pushed[i].from),
        sqCenterY(pushed[i].from),
        sqCenterX(pushed[i].to),
        sqCenterY(pushed[i].to),
        '#ffffff',
        2
      );
    }
  }
  ctx.restore();
}

// --- 4. SOUL BURN (Voluntary Sacrifice for Mana) ---
export function updateSoulBurnFx(slot) {
  if (!slot.impactFired && slot.elapsed >= 0.05) {
    slot.impactFired = 1;
    triggerHitstop(2);
    triggerShake(2.5, 0.18);
    triggerFlash('#c084fc', 2);

    if (slot.sourceSq >= 0) {
      const sx = sqCenterX(slot.sourceSq);
      const sy = sqCenterY(slot.sourceSq);
      const manaCol = slot.color === 'w' ? PALETTE.manaWhite : PALETTE.manaBlack;
      spawnBurst(sx, sy, 22, '#c084fc', 64, 0.40, 1, 0);
      spawnBurst(sx, sy, 14, manaCol, 50, 0.34, 1, 0);
      spawnFloatingText(sx, sy - 11, `BURN +${slot.manaGained}M`, '#fde047', 1.0);
    }
  }
}

export function renderSoulBurnFx(ctx, slot) {
  const t = slot.elapsed;
  if (slot.sourceSq < 0) return;

  const sx = sqCenterX(slot.sourceSq);
  const sy = sqCenterY(slot.sourceSq);
  const p = Math.min(1, t / SOUL_BURN_DURATION);
  const manaCol = slot.color === 'w' ? PALETTE.manaWhite : PALETTE.manaBlack;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Rising sacrificial flame column on source square
  if (p < 0.65) {
    const flameH = Math.round(22 * (1 - p));
    drawDitherRect(ctx, sx - 7, sy - flameH + 4, 14, flameH, '#c084fc', 0.65, 0, (t * 24) | 0);
    drawPixelCircle(ctx, sx, sy, Math.round(4 + p * 14), '#fde047', false);
  }

  // Energy orb streaking directly into caster's Mana Altar
  const tx = getAltarTargetX(slot.newMana || 1);
  const ty = getAltarTargetY(slot.color);
  const orbT = Math.min(1, p * 1.35);
  const ox = Math.round(sx + (tx - sx) * orbT);
  const oy = Math.round(sy + (ty - sy) * orbT);
  drawPixelLine(ctx, sx, sy, ox, oy, manaCol, 1);
  drawPixelCircle(ctx, ox, oy, 3, '#ffffff', true);
  drawPixelCircle(ctx, ox, oy, 5, manaCol, false);

  ctx.restore();
}
