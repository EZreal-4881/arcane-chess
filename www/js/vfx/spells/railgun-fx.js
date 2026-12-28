import {
  triggerDirectionalPunch,
  triggerFlash,
  triggerHitstop,
  triggerShake
} from '../../render/10-pixel-canvas.js';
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

export const RAILGUN_CHARGE_TIME = 0.46;
export const RAILGUN_DURATION = 1.38;

/**
 * Piercing Railgun MAX-SPECTACLE 3-act choreography:
 * 0.00 - 0.46s: Super-Veil + inward spiral vortex + converging anime charge rays + orbiting sigils + victim tremor
 * 0.46 - 0.94s: Hitstop + directional recoil + 4-layer blazing cannon + ring shockwaves + delayed Pixel-Dissolve (or 180° Prism Parry!)
 * 0.94 - 1.38s: Cooling plasma core + rising embers + Bayer-dither ionized smoke
 */
export function updateRailgunFx(slot) {
  const casters = slot.casterSquares;
  if (!slot.chargeStartFired && slot.elapsed >= 0.02 && casters && casters.length >= 2) {
    slot.chargeStartFired = 1;
    spawnVortex(sqCenterX(casters[0]), sqCenterY(casters[0]), 18, '#38bdf8', 24, 0.42);
    spawnVortex(sqCenterX(casters[1]), sqCenterY(casters[1]), 18, '#67e8f9', 24, 0.42);
  }

  if (!slot.chargePulseFired && slot.elapsed >= 0.24 && casters && casters.length >= 2) {
    slot.chargePulseFired = 1;
    spawnBurst(sqCenterX(casters[0]), sqCenterY(casters[0]), 12, '#e0f2fe', 48, 0.24, 1, 0);
    spawnBurst(sqCenterX(casters[1]), sqCenterY(casters[1]), 12, '#e0f2fe', 48, 0.24, 1, 0);
  }

  if (!slot.impactFired && slot.elapsed >= RAILGUN_CHARGE_TIME) {
    slot.impactFired = 1;
    triggerHitstop(6);
    triggerShake(5, 0.36);
    triggerFlash(slot.reflected ? '#fde047' : '#38bdf8', 3, 0.45);

    const beam = slot.beamSquares;
    if (casters && casters.length >= 2 && beam && beam.length > 0) {
      const dx = Math.sign(sqCenterX(beam[beam.length - 1]) - sqCenterX(casters[0]));
      const dy = Math.sign(sqCenterY(beam[beam.length - 1]) - sqCenterY(casters[0]));
      triggerDirectionalPunch(-dx * 4, -dy * 4);
    }

    if (slot.reflected && slot.mirrorSq >= 0) {
      const mx = sqCenterX(slot.mirrorSq);
      const my = sqCenterY(slot.mirrorSq);
      spawnRingBurst(mx, my, 28, '#fde047', 96, 0.48);
      spawnBurst(mx, my, 26, '#e879f9', 82, 0.45, 1, 0);
      spawnBurst(mx, my, 22, '#67e8f9', 76, 0.42, 1, 0);
      spawnFloatingText(mx, my - 12, 'PANTUL 180!', '#fde047', 1.15);
    }

    const victims = slot.destroyed || [];
    for (let i = 0; i < victims.length; i++) {
      const v = victims[i];
      const vx = sqCenterX(v.sq);
      const vy = sqCenterY(v.sq);
      spawnRingBurst(vx, vy, 24, slot.reflected ? '#fde047' : '#67e8f9', 90, 0.46);
      spawnBurst(vx, vy, 28, '#38bdf8', 94, 0.52, 1, 0);
      spawnBurst(vx, vy, 16, '#ffe066', 64, 0.38, 1, 45);
      if (v.piece) {
        const victimMana = slot.victimManaAfter?.[v.piece.color] ?? 0;
        spawnPixelDissolve(v.sq, v.piece.type, v.piece.color, v.manaHarvested || 0, victimMana, false);
      }
    }

    if (slot.blockedBy === 'AEGIS_WALL' && slot.blockedSq >= 0) {
      const bx = sqCenterX(slot.blockedSq);
      const by = sqCenterY(slot.blockedSq);
      spawnRingBurst(bx, by, 24, '#fde047', 78, 0.44);
      spawnFloatingText(bx, by - 10, 'TERBLOKIR!', '#fde047', 1.1);
    } else if (slot.blockedBy === 'KING' && slot.blockedSq >= 0) {
      const kx = sqCenterX(slot.blockedSq);
      const ky = sqCenterY(slot.blockedSq);
      spawnRingBurst(kx, ky, 24, '#ffe066', 74, 0.42);
      spawnFloatingText(kx, ky - 10, 'KEBAL!', '#ffe066', 1.1);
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

  const endSq = beam && beam.length > 0 ? beam[beam.length - 1] : casters[1];
  const ex = sqCenterX(endSq);
  const ey = sqCenterY(endSq);
  const d0 = Math.abs(c0x - ex) + Math.abs(c0y - ey);
  const d1 = Math.abs(c1x - ex) + Math.abs(c1y - ey);
  const sx = d0 >= d1 ? c0x : c1x;
  const sy = d0 >= d1 ? c0y : c1y;

  // Dramatic Super-Move Darkening Veil during charge & beam hold!
  const veil = t < RAILGUN_CHARGE_TIME
    ? (t / RAILGUN_CHARGE_TIME) * 0.48
    : (t < 0.94 ? 0.50 : Math.max(0, 0.50 * (1 - (t - 0.94) / (RAILGUN_DURATION - 0.94))));
  drawSuperVeil(ctx, veil);

  // Phase 1: Extended Super Charge-Up (0.00 - 0.46s)
  if (t < RAILGUN_CHARGE_TIME) {
    const p = t / RAILGUN_CHARGE_TIME;
    const pulseP = (p * 2) % 1;
    const flicker = ((t * 30) | 0) & 1;

    const victims = slot.destroyed || [];
    for (let i = 0; i < victims.length; i++) {
      const v = victims[i];
      if (!v.piece) continue;
      drawPiece(ctx, v.piece, sqOriginX(v.sq), sqOriginY(v.sq), 0, 0, 1, {
        shakeX: flicker ? -1 : 1,
        glintColor: p > 0.65 ? '#ffffff' : '#67e8f9'
      });
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const shift = (t * 28) | 0;
    const sightMask = ((0b1100110011001100 >>> (shift & 3)) | (0b1100110011001100 << (16 - (shift & 3)))) & 0xFFFF;
    drawPixelLine(ctx, sx, sy, ex, ey, p > 0.6 ? '#ffffff' : '#38bdf8', p > 0.75 ? 2 : 1, sightMask);

    // Converging anime charge rays + orbiting sigil glyphs on both battery casters!
    const rayOuter = Math.round(24 * (1 - pulseP * 0.6));
    drawChargeRays(ctx, c0x, c0y, 8, 4, rayOuter, t * 5, '#38bdf8');
    drawChargeRays(ctx, c1x, c1y, 8, 4, rayOuter, -t * 5, '#67e8f9');
    drawOrbitGlyphs(ctx, c0x, c0y, Math.max(5, Math.round(16 * (1 - p * 0.55))), 4, t * 7, '#fde047');
    drawOrbitGlyphs(ctx, c1x, c1y, Math.max(5, Math.round(16 * (1 - p * 0.55))), 4, -t * 7, '#fde047');

    const r = Math.max(2, Math.round(20 * (1 - pulseP)));
    drawPixelCircle(ctx, c0x, c0y, r, '#38bdf8', false);
    drawPixelCircle(ctx, c1x, c1y, r, '#38bdf8', false);

    drawPixelLine(ctx, c0x, c0y, c1x, c1y, '#0284c7', p > 0.5 ? 6 : 3);
    drawPixelLine(ctx, c0x, c0y, c1x, c1y, p > 0.7 ? '#ffffff' : '#7dd3fc', p > 0.5 ? 2 : 1);

    if (p > 0.55) {
      const starLen = Math.round(5 + (p - 0.55) * 26);
      drawStarFlare(ctx, c0x, c0y, starLen, '#ffffff', '#38bdf8');
      drawStarFlare(ctx, c1x, c1y, starLen, '#ffffff', '#38bdf8');
    }

    ctx.restore();
    return;
  }

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Phase 2: Full-power 4-layer blazing plasma cannon (0.46 - 0.94s)
  if (t < 0.94) {
    const bt = (t - RAILGUN_CHARGE_TIME) / (0.94 - RAILGUN_CHARGE_TIME);
    const flicker = ((t * 48) | 0) & 1;

    if (slot.reflected && slot.mirrorSq >= 0) {
      // Rainbow Prism Parry Reflection Beam!
      const mx = sqCenterX(slot.mirrorSq);
      const my = sqCenterY(slot.mirrorSq);
      drawPixelLine(ctx, sx, sy, mx, my, '#0284c7', flicker ? 9 : 7);
      drawPixelLine(ctx, sx, sy, mx, my, '#38bdf8', 4);
      // Reflected golden-magenta beam blasting back at battery!
      const rx = slot.reflectTargetSq >= 0 ? sqCenterX(slot.reflectTargetSq) : sx;
      const ry = slot.reflectTargetSq >= 0 ? sqCenterY(slot.reflectTargetSq) : sy;
      drawPixelLine(ctx, mx, my, rx, ry, '#e879f9', flicker ? 11 : 9);
      drawPixelLine(ctx, mx, my, rx, ry, '#fde047', 5);
      drawPixelLine(ctx, mx, my, rx, ry, '#ffffff', 2);
      drawStarFlare(ctx, mx, my, Math.round(14 + Math.sin(bt * Math.PI) * 10), '#ffffff', '#fde047');
      drawPixelCircle(ctx, mx, my, Math.round(8 + bt * 26), '#67e8f9', false);
    } else {
      // 4-Layer Chromatic Plasma Beam
      drawPixelLine(ctx, sx, sy, ex, ey, '#1d4ed8', flicker ? 13 : 11);
      drawPixelLine(ctx, sx, sy, ex, ey, '#0284c7', flicker ? 9 : 7);
      drawPixelLine(ctx, sx, sy, ex, ey, '#67e8f9', flicker ? 5 : 4);
      drawPixelLine(ctx, sx, sy, ex, ey, '#ffffff', 2);

      // Blazing star flares on casters + multi-ring endpoint shockwave
      drawStarFlare(ctx, c0x, c0y, flicker ? 13 : 10, '#ffffff', '#67e8f9');
      drawStarFlare(ctx, c1x, c1y, flicker ? 13 : 10, '#ffffff', '#67e8f9');
      drawPixelCircle(ctx, ex, ey, Math.round(6 + bt * 24), '#7dd3fc', false);
      drawPixelCircle(ctx, ex, ey, Math.round(3 + bt * 15), '#ffffff', false);
    }

    if ((slot.blockedBy === 'AEGIS_WALL' || slot.blockedBy === 'KING') && slot.blockedSq >= 0) {
      const bx = sqCenterX(slot.blockedSq);
      const by = sqCenterY(slot.blockedSq);
      drawPixelCircle(ctx, bx, by, 14, '#fde047', false);
      drawPixelCircle(ctx, bx, by, 11, '#ffffff', false);
      drawOrbitGlyphs(ctx, bx, by, 15, 6, t * 9, '#fde047');
    }
  } else {
    // Phase 3: Aftermath cooling core + ionized plasma smoke (0.94 - 1.38s)
    const fade = 1 - (t - 0.94) / (RAILGUN_DURATION - 0.94);
    if (fade > 0.35) {
      drawPixelLine(ctx, sx, sy, ex, ey, '#38bdf8', 3);
      drawPixelLine(ctx, sx, sy, ex, ey, '#ffffff', 1);
    } else if (((t * 32) | 0) & 1) {
      drawPixelLine(ctx, sx, sy, ex, ey, '#0ea5e9', 1);
    }

    if (beam) {
      const dens = fade * 0.48;
      const phase = (t * 16) | 0;
      for (let i = 0; i < beam.length; i++) {
        const bsq = beam[i];
        drawDitherRect(ctx, sqOriginX(bsq) + 3, sqOriginY(bsq) + 3, 18, 18, '#38bdf8', dens, phase, -phase);
      }
    }
  }

  ctx.restore();
}
