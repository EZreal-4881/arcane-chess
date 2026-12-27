import { triggerFlash, triggerHitstop, triggerShake } from '../../render/10-pixel-canvas.js';
import {
  drawDitherRect,
  drawPixelCircle,
  drawPixelLine,
  sqCenterX,
  sqCenterY,
  sqOriginX,
  sqOriginY
} from '../20-pixel-draw.js';
import { spawnBurst, spawnFloatingText } from '../21-particle-pool.js';

export const VOID_DURATION = 0.70;

/**
 * Void Collapse choreography:
 * 0.00 - 0.24s: Arcane Triangle perimeter flares + 3 inward tether beams pulling into targetSq
 * 0.24 - 0.44s: Singularity implosion (dark black hole + bright magenta rim) + hitstop + shake
 * 0.44 - 0.70s: Expanding violet shockwave + Bayer void mist + floating "SEALED!" text
 */
export function updateVoidCollapseFx(slot) {
  if (!slot.impactFired && slot.elapsed >= 0.24) {
    slot.impactFired = 1;
    triggerHitstop(4);
    triggerShake(4, 0.26);
    triggerFlash('#a855f7', 2);

    const tsq = slot.targetSq;
    if (tsq >= 0) {
      const cx = sqCenterX(tsq);
      const cy = sqCenterY(tsq);
      spawnBurst(cx, cy, 26, '#c084fc', 76, 0.45, 1, 0);
      spawnBurst(cx, cy, 14, '#f0abfc', 44, 0.34, 1, 0);
      spawnFloatingText(cx, cy - 11, 'SEALED!', '#e879f9', 1.0);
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

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  if (t < 0.24) {
    // Phase 1: Triangle flares and channels inward into target
    const p = t / 0.24;
    const thick = p > 0.6 ? 2 : 1;
    drawPixelLine(ctx, x0, y0, x1, y1, '#c084fc', thick);
    drawPixelLine(ctx, x1, y1, x2, y2, '#c084fc', thick);
    drawPixelLine(ctx, x2, y2, x0, y0, '#c084fc', thick);

    // Channel beams from vertices to targetSq
    drawPixelLine(ctx, x0, y0, cx, cy, '#f0abfc', 1);
    drawPixelLine(ctx, x1, y1, cx, cy, '#f0abfc', 1);
    drawPixelLine(ctx, x2, y2, cx, cy, '#f0abfc', 1);

    // Contracting gravity ring around target
    const r = Math.max(3, Math.round(18 * (1 - p)));
    drawPixelCircle(ctx, cx, cy, r, '#e879f9', false);
    drawPixelCircle(ctx, cx, cy, Math.max(1, r - 2), '#ffffff', false);
  } else if (t < 0.44) {
    // Phase 2: Singularity black hole core + blazing rim
    const p = (t - 0.24) / 0.20;
    const coreR = Math.max(2, Math.round(10 * (1 - p * 0.65)));

    // Draw solid dark singularity without additive blend
    ctx.restore();
    drawPixelCircle(ctx, cx, cy, coreR, '#090514', true);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    drawPixelCircle(ctx, cx, cy, coreR + 1, '#ffffff', false);
    drawPixelCircle(ctx, cx, cy, coreR + 3, '#c084fc', false);
    drawPixelCircle(ctx, cx, cy, Math.round(4 + p * 22), '#9333ea', false);
  } else {
    // Phase 3: Expanding purple shockwave & settling Bayer void seal
    const p = (t - 0.44) / (VOID_DURATION - 0.44);
    const fade = 1 - p;
    drawPixelCircle(ctx, cx, cy, Math.round(14 + p * 24), '#a855f7', false);
    drawDitherRect(
      ctx,
      sqOriginX(tsq) + 1,
      sqOriginY(tsq) + 1,
      22,
      22,
      '#c084fc',
      fade * 0.65,
      (t * 16) | 0,
      -(t * 16) | 0
    );
  }

  ctx.restore();
}
