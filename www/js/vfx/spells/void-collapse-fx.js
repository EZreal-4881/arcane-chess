import { triggerFlash, triggerHitstop, triggerShake } from '../../render/10-pixel-canvas.js';
import { drawPiece } from '../../render/12-pixel-sprites.js';
import {
  drawChargeRays,
  drawDitherRect,
  drawOrbitGlyphs,
  drawPixelCircle,
  drawPixelLine,
  drawStarFlare,
  drawSuperVeil,
  sqCenterX,
  sqCenterY,
  sqOriginX,
  sqOriginY
} from '../20-pixel-draw.js';
import {
  spawnBurst,
  spawnFloatingText,
  spawnPixelDissolve,
  spawnRingBurst,
  spawnVortex
} from '../21-particle-pool.js';

export const VOID_CHARGE_TIME = 0.52;
export const VOID_DURATION = 1.48;

/**
 * Void Collapse MAX-SPECTACLE 3-act choreography:
 * 0.00 - 0.52s: Super-Veil + sequential triangle flare + 36 inward spiral vortex particles + orbiting runes + levitating victim
 * 0.52 - 0.98s: Hitstop + obsidian singularity black hole + blazing white/magenta accretion ring + double shockwave + Dissolve!
 * 0.98 - 1.48s: Expanding violet rift wave + swirling Bayer abyss sealing into crater
 */
export function updateVoidCollapseFx(slot) {
  const tsq = slot.targetSq;
  if (!slot.chargeStartFired && slot.elapsed >= 0.02 && tsq >= 0) {
    slot.chargeStartFired = 1;
    spawnVortex(sqCenterX(tsq), sqCenterY(tsq), 34, '#c084fc', 34, 0.48);
  }

  if (!slot.chargePulseFired && slot.elapsed >= 0.28 && tsq >= 0) {
    slot.chargePulseFired = 1;
    spawnVortex(sqCenterX(tsq), sqCenterY(tsq), 22, '#f0abfc', 24, 0.24);
  }

  if (!slot.impactFired && slot.elapsed >= VOID_CHARGE_TIME) {
    slot.impactFired = 1;
    triggerHitstop(6);
    triggerShake(5.2, 0.36);
    triggerFlash(slot.reflected ? '#fde047' : '#a855f7', 3, 0.46);

    if (slot.reflected && tsq >= 0) {
      const cx = sqCenterX(tsq);
      const cy = sqCenterY(tsq);
      spawnRingBurst(cx, cy, 28, '#fde047', 90, 0.48);
      spawnBurst(cx, cy, 24, '#67e8f9', 74, 0.44, 1, 0);
      spawnFloatingText(cx, cy - 11, 'TERTANGKAL!', '#fde047', 1.15);
      return;
    }

    const victims = slot.destroyed || [];
    for (let i = 0; i < victims.length; i++) {
      const v = victims[i];
      if (v.piece) {
        const victimMana = slot.victimManaAfter?.[v.piece.color] ?? 0;
        spawnPixelDissolve(v.sq, v.piece.type, v.piece.color, v.manaHarvested || 0, victimMana, false);
      }
    }

    if (tsq >= 0) {
      const cx = sqCenterX(tsq);
      const cy = sqCenterY(tsq);
      spawnRingBurst(cx, cy, 32, '#e879f9', 96, 0.52);
      spawnBurst(cx, cy, 34, '#c084fc', 86, 0.54, 1, 0);
      spawnBurst(cx, cy, 18, '#ffffff', 52, 0.36, 1, 0);
      spawnFloatingText(cx, cy - 12, 'TERSEGEL!', '#e879f9', 1.15);
    }
  }
}

export function renderVoidCollapseFx(ctx, slot) {
  const t = slot.elapsed;
  const verts = slot.triangleSquares;
  const tsq = slot.targetSq;
  if (!verts || verts.length < 3 || tsq < 0) return;

  const x0 = sqCenterX(verts[0]);
  const y0 = sqCenterY(verts[0]);
  const x1 = sqCenterX(verts[1]);
  const y1 = sqCenterY(verts[1]);
  const x2 = sqCenterX(verts[2]);
  const y2 = sqCenterY(verts[2]);
  const cx = sqCenterX(tsq);
  const cy = sqCenterY(tsq);

  const veil = t < VOID_CHARGE_TIME
    ? (t / VOID_CHARGE_TIME) * 0.54
    : (t < 0.98 ? 0.58 : Math.max(0, 0.58 * (1 - (t - 0.98) / (VOID_DURATION - 0.98))));
  drawSuperVeil(ctx, veil);

  // Phase 1: Extended Ritual Triangle Charge-Up (0.00 - 0.52s)
  if (t < VOID_CHARGE_TIME) {
    const p = t / VOID_CHARGE_TIME;
    const pulseP = (p * 2) % 1;
    const flicker = ((t * 30) | 0) & 1;

    const victims = slot.destroyed || [];
    for (let i = 0; i < victims.length; i++) {
      const v = victims[i];
      if (!v.piece) continue;
      drawPiece(ctx, v.piece, sqOriginX(v.sq), sqOriginY(v.sq), 0, Math.round(p * 6), 1, {
        shakeX: flicker ? -1 : 1,
        glintColor: p > 0.6 ? '#ffffff' : '#e879f9'
      });
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const thick = p > 0.55 ? 3 : 2;
    drawPixelLine(ctx, x0, y0, x1, y1, '#9333ea', thick);
    if (p > 0.14) drawPixelLine(ctx, x1, y1, x2, y2, '#9333ea', thick);
    if (p > 0.28) drawPixelLine(ctx, x2, y2, x0, y0, '#9333ea', thick);

    drawStarFlare(ctx, x0, y0, 7, '#ffffff', '#e879f9');
    if (p > 0.14) drawStarFlare(ctx, x1, y1, 7, '#ffffff', '#e879f9');
    if (p > 0.28) drawStarFlare(ctx, x2, y2, 7, '#ffffff', '#e879f9');

    if (p > 0.20) {
      const cThick = p > 0.70 ? 2 : 1;
      drawPixelLine(ctx, x0, y0, cx, cy, '#f0abfc', cThick);
      drawPixelLine(ctx, x1, y1, cx, cy, '#f0abfc', cThick);
      drawPixelLine(ctx, x2, y2, cx, cy, '#f0abfc', cThick);
    }

    drawChargeRays(ctx, cx, cy, 10, 4, Math.round(28 * (1 - pulseP * 0.5)), t * 6, '#c084fc');
    drawOrbitGlyphs(ctx, cx, cy, Math.max(5, Math.round(20 * (1 - p * 0.6))), 6, -t * 8, '#f0abfc');

    const rOuter = Math.max(3, Math.round(24 * (1 - pulseP)));
    const rInner = Math.max(2, Math.round(16 * (1 - p)));
    drawPixelCircle(ctx, cx, cy, rOuter, '#e879f9', false);
    drawPixelCircle(ctx, cx, cy, rInner, '#ffffff', false);

    ctx.restore();
    return;
  }

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  if (slot.reflected) {
    const p = (t - VOID_CHARGE_TIME) / (VOID_DURATION - VOID_CHARGE_TIME);
    drawStarFlare(ctx, cx, cy, Math.round(18 * (1 - p)), '#ffffff', '#fde047');
    drawPixelCircle(ctx, cx, cy, Math.round(8 + p * 34), '#67e8f9', false);
    ctx.restore();
    return;
  }

  if (t < 0.98) {
    // Phase 2: Singularity Black Hole + Blazing Event Horizon + Orbiting Accretion (0.52 - 0.98s)
    const p = (t - VOID_CHARGE_TIME) / (0.98 - VOID_CHARGE_TIME);
    const coreR = Math.max(3, Math.round(13 * (1 - p * 0.45)));

    ctx.restore();
    drawPixelCircle(ctx, cx, cy, coreR, '#06030e', true);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    drawPixelCircle(ctx, cx, cy, coreR + 1, '#ffffff', false);
    drawPixelCircle(ctx, cx, cy, coreR + 3, '#e879f9', false);
    drawPixelCircle(ctx, cx, cy, coreR + 5, '#7e22ce', false);
    drawOrbitGlyphs(ctx, cx, cy, coreR + 6, 6, t * 14, '#ffffff');
    drawPixelCircle(ctx, cx, cy, Math.round(6 + p * 40), '#a855f7', false);
    drawPixelCircle(ctx, cx, cy, Math.round(4 + p * 26), '#f0abfc', false);
  } else {
    // Phase 3: Expanding violet rift wave + settling abyss mist (0.98 - 1.48s)
    const p = (t - 0.98) / (VOID_DURATION - 0.98);
    const fade = 1 - p;
    drawPixelCircle(ctx, cx, cy, Math.round(20 + p * 34), '#a855f7', false);
    drawDitherRect(
      ctx,
      sqOriginX(tsq) + 1,
      sqOriginY(tsq) + 1,
      22,
      22,
      '#c084fc',
      fade * 0.72,
      (t * 18) | 0,
      -(t * 18) | 0
    );
  }

  ctx.restore();
}
