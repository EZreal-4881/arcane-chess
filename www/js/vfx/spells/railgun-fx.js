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

export const RAILGUN_DURATION = 0.64;

/**
 * Piercing Railgun choreography (anticipation -> hitstop -> impact -> aftermath):
 * 0.00 - 0.16s: Battery charge convergence rings & rising core hum
 * 0.16 - 0.38s: Hitstop + screen flash + 3-layer additive plasma beam + impact bursts
 * 0.38 - 0.64s: Thinning hot core & Bayer-dithered plasma smoke residue
 */
export function updateRailgunFx(slot) {
  if (!slot.impactFired && slot.elapsed >= 0.16) {
    slot.impactFired = 1;
    triggerHitstop(4);
    triggerShake(4, 0.26);
    triggerFlash('#38bdf8', 2);

    const victims = slot.destroyed || [];
    for (let i = 0; i < victims.length; i++) {
      const vx = sqCenterX(victims[i].sq);
      const vy = sqCenterY(victims[i].sq);
      spawnBurst(vx, vy, 22, '#67e8f9', 82, 0.42, 1, 0);
      spawnBurst(vx, vy, 12, '#ffe066', 54, 0.30, 1, 0);
    }

    if (slot.blockedBy === 'AEGIS_WALL' && slot.blockedSq >= 0) {
      const bx = sqCenterX(slot.blockedSq);
      const by = sqCenterY(slot.blockedSq);
      spawnBurst(bx, by, 20, '#fde047', 68, 0.38, 1, 0);
      spawnFloatingText(bx, by - 10, 'BLOCKED!', '#fde047', 1.0);
    } else if (slot.blockedBy === 'KING' && slot.blockedSq >= 0) {
      const kx = sqCenterX(slot.blockedSq);
      const ky = sqCenterY(slot.blockedSq);
      spawnBurst(kx, ky, 18, '#ffe066', 60, 0.35, 1, 0);
      spawnFloatingText(kx, ky - 10, 'WARD!', '#ffe066', 1.0);
    }
  }
}

export function renderRailgunFx(ctx, slot) {
  const t = slot.elapsed;
  const casters = slot.casterSquares;
  const beam = slot.beamSquares;
  if (!casters || casters.length < 2) return;

  const c0x = sqCenterX(casters[0]);
  const c0y = sqCenterY(casters[0]);
  const c1x = sqCenterX(casters[1]);
  const c1y = sqCenterY(casters[1]);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Phase 1: Anticipation (charge converging onto casters)
  if (t < 0.16) {
    const p = t / 0.16;
    const r = Math.max(2, Math.round(16 * (1 - p)));
    drawPixelCircle(ctx, c0x, c0y, r, '#38bdf8', false);
    drawPixelCircle(ctx, c1x, c1y, r, '#38bdf8', false);
    drawPixelLine(ctx, c0x, c0y, c1x, c1y, '#7dd3fc', p > 0.5 ? 2 : 1);
    if (p > 0.6) {
      drawPixelCircle(ctx, c0x, c0y, 4, '#ffffff', true);
      drawPixelCircle(ctx, c1x, c1y, 4, '#ffffff', true);
    }
    ctx.restore();
    return;
  }

  // Determine exact start & end pixel points of the Railgun line
  const endSq = beam && beam.length > 0 ? beam[beam.length - 1] : casters[1];
  const ex = sqCenterX(endSq);
  const ey = sqCenterY(endSq);

  // Pick farthest caster from endSq as visual origin so beam passes cleanly through both
  const d0 = Math.abs(c0x - ex) + Math.abs(c0y - ey);
  const d1 = Math.abs(c1x - ex) + Math.abs(c1y - ey);
  const sx = d0 >= d1 ? c0x : c1x;
  const sy = d0 >= d1 ? c0y : c1y;

  // Phase 2: Full-power plasma beam impact
  if (t < 0.38) {
    const flicker = ((t * 45) | 0) & 1;
    drawPixelLine(ctx, sx, sy, ex, ey, '#0284c7', flicker ? 9 : 7);
    drawPixelLine(ctx, sx, sy, ex, ey, '#38bdf8', flicker ? 5 : 4);
    drawPixelLine(ctx, sx, sy, ex, ey, '#ffffff', 2);

    // Muzzle flash on both casters + endpoint shock ring
    drawPixelCircle(ctx, c0x, c0y, 6, '#e0f2fe', true);
    drawPixelCircle(ctx, c1x, c1y, 6, '#e0f2fe', true);
    drawPixelCircle(ctx, ex, ey, Math.round(5 + ((t - 0.16) / 0.22) * 10), '#7dd3fc', false);

    // Shield deflection dome if stopped by Aegis Wall or King Sovereign Ward
    if ((slot.blockedBy === 'AEGIS_WALL' || slot.blockedBy === 'KING') && slot.blockedSq >= 0) {
      drawPixelCircle(ctx, sqCenterX(slot.blockedSq), sqCenterY(slot.blockedSq), 12, '#fde047', false);
      drawPixelCircle(ctx, sqCenterX(slot.blockedSq), sqCenterY(slot.blockedSq), 10, '#ffffff', false);
    }
  } else {
    // Phase 3: Aftermath thinning beam + Bayer dither plasma smoke along beam squares
    const fade = 1 - (t - 0.38) / (RAILGUN_DURATION - 0.38);
    if (fade > 0.35) {
      drawPixelLine(ctx, sx, sy, ex, ey, '#38bdf8', 2);
      drawPixelLine(ctx, sx, sy, ex, ey, '#e0f2fe', 1);
    } else if (((t * 30) | 0) & 1) {
      drawPixelLine(ctx, sx, sy, ex, ey, '#0ea5e9', 1);
    }

    if (beam) {
      const dens = fade * 0.42;
      const phase = (t * 14) | 0;
      for (let i = 0; i < beam.length; i++) {
        const bsq = beam[i];
        drawDitherRect(ctx, sqOriginX(bsq) + 4, sqOriginY(bsq) + 4, 16, 16, '#38bdf8', dens, phase, -phase);
      }
    }
  }

  ctx.restore();
}
