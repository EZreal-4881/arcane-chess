import { PALETTE } from '../../core/01-config.js';
import { triggerFlash, triggerHitstop, triggerShake } from '../../render/10-pixel-canvas.js';
import { drawPiece } from '../../render/12-pixel-sprites.js';
import {
  drawChargeRays,
  drawDitherRect,
  drawOrbitGlyphs,
  drawPixelCircle,
  drawPixelLightning,
  drawPixelLine,
  drawStarFlare,
  drawSuperVeil,
  sqCenterX,
  sqCenterY,
  sqOriginX,
  sqOriginY
} from '../20-pixel-draw.js';
import {
  getAltarTargetX,
  getAltarTargetY,
  spawnBurst,
  spawnFloatingText,
  spawnPixelDissolve,
  spawnRingBurst,
  spawnVortex
} from '../21-particle-pool.js';

export const CHAIN_LIGHT_CHARGE = 0.28;
export const CHAIN_LIGHT_DURATION = 1.04;

export const PHASE_SHIFT_CHARGE = 0.24;
export const PHASE_SHIFT_DURATION = 0.94;

export const SANCTUARY_PULSE_CHARGE = 0.26;
export const SANCTUARY_PULSE_DURATION = 1.04;

export const SOUL_BURN_CHARGE = 0.36;
export const SOUL_BURN_DURATION = 1.12;

// --- 1. CHAIN LIGHTNING (Fork Surge — MAX SPECTACLE) ---
export function updateChainLightFx(slot) {
  if (!slot.chargePulseFired && slot.elapsed >= 0.02 && slot.sourceSq >= 0) {
    slot.chargePulseFired = 1;
    spawnVortex(sqCenterX(slot.sourceSq), sqCenterY(slot.sourceSq), 18, '#38bdf8', 22, 0.26);
  }

  if (!slot.impactFired && slot.elapsed >= CHAIN_LIGHT_CHARGE) {
    slot.impactFired = 1;
    triggerHitstop(4);
    triggerShake(3.8, 0.26);
    triggerFlash('#38bdf8', 3, 0.42);

    if (slot.targetSq >= 0) {
      const tx = sqCenterX(slot.targetSq);
      const ty = sqCenterY(slot.targetSq);
      spawnRingBurst(tx, ty, 24, '#7dd3fc', 82, 0.42);
      spawnBurst(tx, ty, 28, '#e0f2fe', 78, 0.44, 1, 40);
      spawnFloatingText(tx, ty - 12, 'BEKU!', '#7dd3fc', 1.05);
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
  const seed = ((t * 32) | 0) + 7;

  const veil = t < CHAIN_LIGHT_CHARGE ? 0.30 : (t < 0.72 ? 0.36 : 0.12);
  drawSuperVeil(ctx, veil);

  if (t < CHAIN_LIGHT_CHARGE) {
    const p = t / CHAIN_LIGHT_CHARGE;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawChargeRays(ctx, sx, sy, 8, 3, Math.round(20 * (1 - p * 0.4)), t * 8, '#38bdf8');
    drawPixelCircle(ctx, sx, sy, Math.max(3, Math.round(18 * (1 - p))), '#7dd3fc', false);
    drawStarFlare(ctx, sx, sy, Math.round(4 + p * 8), '#ffffff', '#38bdf8');
    if (p > 0.4) {
      const mx = Math.round(sx + (tx - sx) * (p - 0.35));
      const my = Math.round(sy + (ty - sy) * (p - 0.35));
      drawPixelLightning(ctx, sx, sy, mx, my, '#0284c7', '#ffffff', seed, 5, 5);
    }
    ctx.restore();
    return;
  }

  const bt = t - CHAIN_LIGHT_CHARGE;
  const postDur = CHAIN_LIGHT_DURATION - CHAIN_LIGHT_CHARGE;

  if (bt < 0.46) {
    // Triple high-voltage layered lightning strike!
    drawPixelLightning(ctx, sx, sy, tx, ty, '#0284c7', '#7dd3fc', seed + 1, 9, 9);
    drawPixelLightning(ctx, sx, sy, tx, ty, '#38bdf8', '#ffffff', seed, 8, 6);
    const forks = slot.forkedSquares;
    if (forks) {
      for (let i = 0; i < forks.length; i++) {
        if (forks[i] === slot.targetSq) continue;
        drawPixelLightning(ctx, sx, sy, sqCenterX(forks[i]), sqCenterY(forks[i]), '#0284c7', '#bae6fd', seed + 13 + i, 5, 5);
      }
    }
  }

  const p = Math.min(1, bt / postDur);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const r = Math.max(4, Math.round(18 * (1 - p * 0.55)));
  drawPixelCircle(ctx, tx, ty, r, '#7dd3fc', false);
  drawOrbitGlyphs(ctx, tx, ty, r + 2, 4, t * 10, '#ffffff');
  if (bt < 0.32) drawStarFlare(ctx, tx, ty, 12, '#ffffff', '#38bdf8');
  drawDitherRect(ctx, sqOriginX(slot.targetSq) + 2, sqOriginY(slot.targetSq) + 2, 20, 20, '#38bdf8', (1 - p) * 0.62, 0, 0);
  ctx.restore();
}

// --- 2. PHASE SHIFT (Discovered Attack Surge — MAX SPECTACLE) ---
export function updatePhaseShiftFx(slot) {
  if (!slot.chargePulseFired && slot.elapsed >= 0.02 && slot.sourceSq >= 0) {
    slot.chargePulseFired = 1;
    spawnVortex(sqCenterX(slot.sourceSq), sqCenterY(slot.sourceSq), 16, '#e879f9', 20, 0.22);
  }
  if (!slot.impactFired && slot.elapsed >= PHASE_SHIFT_CHARGE) {
    slot.impactFired = 1;
    triggerHitstop(2);
    triggerShake(2.2, 0.16);
    triggerFlash('#c084fc', 2, 0.36);

    if (slot.sourceSq >= 0) {
      const sx = sqCenterX(slot.sourceSq);
      const sy = sqCenterY(slot.sourceSq);
      spawnRingBurst(sx, sy, 22, '#e879f9', 68, 0.42);
      spawnBurst(sx, sy, 20, '#ffffff', 54, 0.36, 1, 0);
      spawnFloatingText(sx, sy - 12, 'HANTU!', '#e879f9', 1.05);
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

  drawSuperVeil(ctx, t < 0.65 ? 0.28 : 0.1);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  if (t < PHASE_SHIFT_CHARGE) {
    const p = t / PHASE_SHIFT_CHARGE;
    drawPixelCircle(ctx, sx, sy, Math.max(2, Math.round(18 * (1 - p))), '#c084fc', false);
    drawOrbitGlyphs(ctx, sx, sy, Math.round(14 * (1 - p * 0.4)), 4, t * 10, '#f0abfc');
    const barY = oy + 3 + (((t * 52) | 0) % 16);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ox + 2, barY, 20, 1);
    ctx.restore();
    return;
  }

  const p = Math.min(1, (t - PHASE_SHIFT_CHARGE) / (PHASE_SHIFT_DURATION - PHASE_SHIFT_CHARGE));
  drawPixelCircle(ctx, sx, sy, Math.round(4 + p * 26), '#c084fc', false);
  drawPixelCircle(ctx, sx, sy, Math.round(2 + p * 16), '#ffffff', false);
  drawOrbitGlyphs(ctx, sx, sy, Math.round(8 + p * 12), 6, -t * 12, '#e879f9');

  const bandY = oy + Math.round((1 - p) * 22);
  ctx.fillStyle = '#f0abfc';
  ctx.fillRect(ox + 1, bandY, 22, 2);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(ox + 4, bandY + 3, 16, 1);
  ctx.restore();
}

// --- 3. SANCTUARY PULSE (Castling Bonus — MAX SPECTACLE) ---
export function updateSanctuaryPulseFx(slot) {
  if (!slot.chargePulseFired && slot.elapsed >= 0.02 && slot.sourceSq >= 0) {
    slot.chargePulseFired = 1;
    spawnVortex(sqCenterX(slot.sourceSq), sqCenterY(slot.sourceSq), 22, '#fde047', 26, 0.24);
  }
  if (!slot.impactFired && slot.elapsed >= SANCTUARY_PULSE_CHARGE) {
    slot.impactFired = 1;
    triggerHitstop(3);
    triggerShake(3.5, 0.24);
    triggerFlash('#fde047', 2, 0.40);

    if (slot.sourceSq >= 0) {
      const kx = sqCenterX(slot.sourceSq);
      const ky = sqCenterY(slot.sourceSq);
      spawnRingBurst(kx, ky, 30, '#fde047', 96, 0.48);
      spawnBurst(kx, ky, 24, '#5eead4', 76, 0.44, 1, 0);
      spawnFloatingText(kx, ky - 12, 'DORONG!', '#fde047', 1.05);
    }

    const pushed = slot.pushed || [];
    for (let i = 0; i < pushed.length; i++) {
      spawnBurst(sqCenterX(pushed[i].to), sqCenterY(pushed[i].to), 16, '#5eead4', 56, 0.36, 1, 0);
    }
  }
}

export function renderSanctuaryPulseFx(ctx, slot) {
  const t = slot.elapsed;
  if (slot.sourceSq < 0) return;

  const kx = sqCenterX(slot.sourceSq);
  const ky = sqCenterY(slot.sourceSq);

  drawSuperVeil(ctx, t < 0.72 ? 0.32 : 0.1);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  if (t < SANCTUARY_PULSE_CHARGE) {
    const p = t / SANCTUARY_PULSE_CHARGE;
    drawChargeRays(ctx, kx, ky, 8, 4, Math.round(24 * (1 - p * 0.4)), t * 6, '#fde047');
    drawPixelCircle(ctx, kx, ky, Math.max(3, Math.round(22 * (1 - p))), '#fde047', false);
    drawStarFlare(ctx, kx, ky, Math.round(4 + p * 10), '#ffffff', '#fde047');
    ctx.restore();
    return;
  }

  const p = Math.min(1, (t - SANCTUARY_PULSE_CHARGE) / (SANCTUARY_PULSE_DURATION - SANCTUARY_PULSE_CHARGE));
  const ease = 1 - (1 - p) * (1 - p);

  drawPixelCircle(ctx, kx, ky, Math.round(6 + ease * 58), '#fde047', false);
  drawPixelCircle(ctx, kx, ky, Math.round(4 + ease * 42), '#5eead4', false);
  if (p < 0.55) drawPixelCircle(ctx, kx, ky, Math.round(2 + ease * 28), '#ffffff', false);

  const pushed = slot.pushed || [];
  if (p < 0.68) {
    for (let i = 0; i < pushed.length; i++) {
      drawPixelLine(ctx, sqCenterX(pushed[i].from), sqCenterY(pushed[i].from), sqCenterX(pushed[i].to), sqCenterY(pushed[i].to), '#fde047', 3);
      drawPixelLine(ctx, sqCenterX(pushed[i].from), sqCenterY(pushed[i].from), sqCenterX(pushed[i].to), sqCenterY(pushed[i].to), '#ffffff', 1);
    }
  }
  ctx.restore();
}

// --- 4. SOUL BURN (Voluntary Sacrifice — MAX SPECTACLE) ---
export function updateSoulBurnFx(slot) {
  if (!slot.chargePulseFired && slot.elapsed >= 0.02 && slot.sourceSq >= 0) {
    slot.chargePulseFired = 1;
    spawnVortex(sqCenterX(slot.sourceSq), sqCenterY(slot.sourceSq), 24, '#c084fc', 24, 0.34);
  }

  if (!slot.impactFired && slot.elapsed >= SOUL_BURN_CHARGE) {
    slot.impactFired = 1;
    triggerHitstop(4);
    triggerShake(3.5, 0.24);
    triggerFlash('#c084fc', 2, 0.42);

    if (slot.sourceSq >= 0) {
      const sx = sqCenterX(slot.sourceSq);
      const sy = sqCenterY(slot.sourceSq);
      const manaCol = slot.color === 'w' ? PALETTE.manaWhite : PALETTE.manaBlack;
      spawnRingBurst(sx, sy, 26, '#e879f9', 80, 0.46);
      spawnBurst(sx, sy, 24, manaCol, 66, 0.42, 1, 0);
      if (slot.burnedPiece) {
        spawnPixelDissolve(
          slot.sourceSq,
          slot.burnedPiece.type,
          slot.burnedPiece.color,
          slot.manaGained || 0,
          slot.newMana || 0,
          false
        );
      }
      spawnFloatingText(sx, sy - 12, `BAKAR +${slot.manaGained}M`, '#fde047', 1.1);
    }
  }
}

export function renderSoulBurnFx(ctx, slot) {
  const t = slot.elapsed;
  if (slot.sourceSq < 0) return;

  const sx = sqCenterX(slot.sourceSq);
  const sy = sqCenterY(slot.sourceSq);
  const manaCol = slot.color === 'w' ? PALETTE.manaWhite : PALETTE.manaBlack;

  drawSuperVeil(ctx, t < 0.78 ? 0.36 : 0.12);

  if (t < SOUL_BURN_CHARGE) {
    const p = t / SOUL_BURN_CHARGE;
    const flicker = ((t * 30) | 0) & 1;

    if (slot.burnedPiece) {
      drawPiece(ctx, slot.burnedPiece, sqOriginX(slot.sourceSq), sqOriginY(slot.sourceSq), 0, Math.round(p * 6), 1, {
        shakeX: flicker ? -1 : 1,
        glintColor: p > 0.6 ? '#ffffff' : '#e879f9'
      });
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawChargeRays(ctx, sx, sy, 8, 3, Math.round(22 * (1 - p * 0.4)), -t * 7, '#c084fc');
    drawOrbitGlyphs(ctx, sx, sy, Math.max(5, Math.round(16 * (1 - p * 0.5))), 5, t * 9, '#fde047');
    drawPixelCircle(ctx, sx, sy, Math.max(3, Math.round(18 * (1 - p))), '#c084fc', false);
    drawDitherRect(ctx, sx - 6, sy - 9, 12, 18, '#c084fc', p * 0.5, 0, (t * 24) | 0);
    ctx.restore();
    return;
  }

  const p = Math.min(1, (t - SOUL_BURN_CHARGE) / (SOUL_BURN_DURATION - SOUL_BURN_CHARGE));

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  if (p < 0.72) {
    const flameH = Math.round(34 * (1 - p * 0.8));
    drawDitherRect(ctx, sx - 8, sy - flameH + 4, 16, flameH, '#c084fc', 0.72, 0, (t * 26) | 0);
    drawPixelCircle(ctx, sx, sy, Math.round(5 + p * 22), '#fde047', false);
    if (p < 0.35) drawStarFlare(ctx, sx, sy, 14, '#ffffff', '#e879f9');
  }

  const tx = getAltarTargetX(slot.newMana || 1);
  const ty = getAltarTargetY(slot.color);
  const orbT = Math.min(1, p * 1.25);
  const ox = Math.round(sx + (tx - sx) * orbT);
  const oy = Math.round(sy + (ty - sy) * orbT);
  drawPixelLine(ctx, sx, sy, ox, oy, manaCol, 2);
  drawPixelLine(ctx, sx, sy, ox, oy, '#ffffff', 1);
  drawStarFlare(ctx, ox, oy, 7, '#ffffff', manaCol);

  ctx.restore();
}
