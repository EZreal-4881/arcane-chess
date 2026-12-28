import { GRID, PALETTE } from '../../core/01-config.js';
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
  getAltarTargetX,
  getAltarTargetY,
  spawnBurst,
  spawnFloatingText,
  spawnHomingStream,
  spawnPixelDissolve,
  spawnRingBurst,
  spawnVortex
} from '../21-particle-pool.js';

export const BASTION_TRIGGER_DURATION = 0.72;
export const ECLIPSE_DRAIN_DURATION = 0.78;
export const SIPHON_LANCE_DURATION = 1.04;
export const SHADOW_STEP_DURATION = 0.90;
export const QUANTUM_SWAP_DURATION = 0.98;
export const PRISM_PARRY_DURATION = 1.04;
export const OBELISK_SEAL_DURATION = 1.24;
export const GRAVITY_WELL_DURATION = 1.38;
export const BLOOD_CORONATION_DURATION = 1.42;
export const SOLAR_FLARE_DURATION = 1.48;

// ============================================================================
// 1. PASSIVE TRIGGERS: BASTION_LINK & ECLIPSE_CROSS
// ============================================================================

export function updateBastionTriggerFx(slot) {
  if (!slot.impactFired && slot.elapsed >= 0.03) {
    slot.impactFired = 1;
    triggerHitstop(2);
    triggerShake(2.8, 0.20);
    triggerFlash('#38bdf8', 2, 0.34);
    if (slot.targetSq >= 0) {
      const tx = sqCenterX(slot.targetSq);
      const ty = sqCenterY(slot.targetSq);
      spawnRingBurst(tx, ty, 24, '#67e8f9', 76, 0.44);
      spawnBurst(tx, ty, 20, '#fde047', 64, 0.38, 1, 0);
      spawnFloatingText(tx, ty - 12, 'BENTENG BEKU!', '#7dd3fc', 1.1);
    }
  }
}

export function renderBastionTriggerFx(ctx, slot) {
  if (slot.targetSq < 0) return;
  const tx = sqCenterX(slot.targetSq);
  const ty = sqCenterY(slot.targetSq);
  const p = Math.min(1, slot.elapsed / BASTION_TRIGGER_DURATION);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  drawPixelCircle(ctx, tx, ty, Math.round(5 + p * 26), '#38bdf8', false);
  drawOrbitGlyphs(ctx, tx, ty, Math.round(8 + p * 12), 4, slot.elapsed * 10, '#fde047');
  ctx.restore();
}

export function updateEclipseDrainFx(slot) {
  if (!slot.impactFired && slot.elapsed >= 0.03) {
    slot.impactFired = 1;
    triggerShake(1.6, 0.12);
    if (slot.sourceSq >= 0) {
      const sx = sqCenterX(slot.sourceSq);
      const sy = sqCenterY(slot.sourceSq);
      const ax = getAltarTargetX(6);
      const ay = getAltarTargetY(slot.color);
      spawnBurst(sx, sy, 16, '#c084fc', 54, 0.36, 1, 0);
      spawnHomingStream(sx, sy, ax, ay, 14, '#e879f9');
      spawnFloatingText(sx, sy - 11, 'GERHANA -1M', '#e879f9', 1.0);
    }
  }
}

export function renderEclipseDrainFx(ctx, slot) {
  if (slot.sourceSq < 0) return;
  const sx = sqCenterX(slot.sourceSq);
  const sy = sqCenterY(slot.sourceSq);
  const p = Math.min(1, slot.elapsed / ECLIPSE_DRAIN_DURATION);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  drawPixelCircle(ctx, sx, sy, Math.round(4 + p * 20), '#c084fc', false);
  drawStarFlare(ctx, sx, sy, Math.round(10 * (1 - p)), '#ffffff', '#e879f9');
  ctx.restore();
}

// ============================================================================
// 2. SURGES V2: SIPHON_LANCE, SHADOW_STEP, QUANTUM_SWAP
// ============================================================================

export function updateSiphonLanceFx(slot) {
  if (!slot.chargePulseFired && slot.elapsed >= 0.02 && slot.sourceSq >= 0) {
    slot.chargePulseFired = 1;
    spawnVortex(sqCenterX(slot.sourceSq), sqCenterY(slot.sourceSq), 18, '#fb7185', 22, 0.28);
  }
  if (!slot.impactFired && slot.elapsed >= 0.30) {
    slot.impactFired = 1;
    triggerHitstop(4);
    triggerShake(3.6, 0.24);
    triggerFlash('#ff4d79', 2, 0.40);

    const bsq = slot.backSq >= 0 ? slot.backSq : slot.targetSq;
    if (bsq >= 0) {
      const bx = sqCenterX(bsq);
      const by = sqCenterY(bsq);
      const enemyColor = slot.color === 'w' ? 'b' : 'w';
      const ex = getAltarTargetX(6);
      const ey = getAltarTargetY(enemyColor);
      const myX = getAltarTargetX(6);
      const myY = getAltarTargetY(slot.color);
      spawnRingBurst(bx, by, 24, '#fde047', 80, 0.44);
      spawnBurst(bx, by, 22, '#ff4d79', 72, 0.42, 1, 0);
      spawnHomingStream(ex, ey, myX, myY, 22, '#fde047');
      spawnFloatingText(bx, by - 12, `SEDOT +${slot.manaStolen || 0}M!`, '#fde047', 1.15);
    }
  }
}

export function renderSiphonLanceFx(ctx, slot) {
  const t = slot.elapsed;
  const bsq = slot.backSq >= 0 ? slot.backSq : slot.targetSq;
  if (slot.sourceSq < 0 || bsq < 0) return;

  const sx = sqCenterX(slot.sourceSq);
  const sy = sqCenterY(slot.sourceSq);
  const bx = sqCenterX(bsq);
  const by = sqCenterY(bsq);

  drawSuperVeil(ctx, t < 0.72 ? 0.38 : 0.12);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  if (t < 0.30) {
    const p = t / 0.30;
    drawChargeRays(ctx, sx, sy, 8, 3, Math.round(22 * (1 - p * 0.4)), t * 8, '#ff4d79');
    drawPixelLine(ctx, sx, sy, bx, by, '#fb7185', 1, 0b1100110011001100);
    drawStarFlare(ctx, sx, sy, Math.round(4 + p * 10), '#ffffff', '#fde047');
  } else {
    const p = Math.min(1, (t - 0.30) / (SIPHON_LANCE_DURATION - 0.30));
    if (p < 0.65) {
      drawPixelLine(ctx, sx, sy, bx, by, '#e11d48', 7);
      drawPixelLine(ctx, sx, sy, bx, by, '#fde047', 3);
      drawPixelLine(ctx, sx, sy, bx, by, '#ffffff', 1);
      drawStarFlare(ctx, bx, by, 13, '#ffffff', '#fde047');
    }
    drawPixelCircle(ctx, bx, by, Math.round(5 + p * 26), '#ff4d79', false);
  }
  ctx.restore();
}

export function updateShadowStepFx(slot) {
  if (!slot.chargePulseFired && slot.elapsed >= 0.02 && slot.sourceSq >= 0) {
    slot.chargePulseFired = 1;
    spawnVortex(sqCenterX(slot.sourceSq), sqCenterY(slot.sourceSq), 18, '#a855f7', 20, 0.22);
  }
  if (!slot.impactFired && slot.elapsed >= 0.24) {
    slot.impactFired = 1;
    triggerHitstop(2);
    triggerShake(2.4, 0.16);
    triggerFlash('#a855f7', 2, 0.34);

    if (slot.sourceSq >= 0 && slot.targetSq >= 0) {
      spawnBurst(sqCenterX(slot.sourceSq), sqCenterY(slot.sourceSq), 18, '#7e22ce', 60, 0.38, 1, 0);
      spawnRingBurst(sqCenterX(slot.targetSq), sqCenterY(slot.targetSq), 22, '#e879f9', 74, 0.42);
      spawnFloatingText(sqCenterX(slot.targetSq), sqCenterY(slot.targetSq) - 12, 'BAYANGAN!', '#e879f9', 1.05);
    }
  }
}

export function renderShadowStepFx(ctx, slot) {
  const t = slot.elapsed;
  if (slot.sourceSq < 0 || slot.targetSq < 0) return;

  const sx = sqCenterX(slot.sourceSq);
  const sy = sqCenterY(slot.sourceSq);
  const tx = sqCenterX(slot.targetSq);
  const ty = sqCenterY(slot.targetSq);

  drawSuperVeil(ctx, t < 0.60 ? 0.32 : 0.10);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  if (t < 0.24) {
    const p = t / 0.24;
    drawPixelCircle(ctx, sx, sy, Math.max(2, Math.round(16 * (1 - p))), '#a855f7', false);
    drawDitherRect(ctx, sqOriginX(slot.sourceSq) + 2, sqOriginY(slot.sourceSq) + 2, 20, 20, '#9333ea', p * 0.6, 0, (t * 24) | 0);
  } else {
    const p = Math.min(1, (t - 0.24) / (SHADOW_STEP_DURATION - 0.24));
    if (p < 0.55) {
      drawPixelLine(ctx, sx, sy, tx, ty, '#9333ea', 5);
      drawPixelLine(ctx, sx, sy, tx, ty, '#ffffff', 1);
    }
    drawPixelCircle(ctx, tx, ty, Math.round(4 + p * 24), '#e879f9', false);
    if (p < 0.4) drawStarFlare(ctx, tx, ty, 12, '#ffffff', '#c084fc');
  }
  ctx.restore();
}

export function updateQuantumSwapFx(slot) {
  if (!slot.chargePulseFired && slot.elapsed >= 0.02 && slot.sourceSq >= 0 && slot.targetSq >= 0) {
    slot.chargePulseFired = 1;
    spawnVortex(sqCenterX(slot.sourceSq), sqCenterY(slot.sourceSq), 16, '#5eead4', 20, 0.28);
    spawnVortex(sqCenterX(slot.targetSq), sqCenterY(slot.targetSq), 16, '#fde047', 20, 0.28);
  }
  if (!slot.impactFired && slot.elapsed >= 0.30) {
    slot.impactFired = 1;
    triggerHitstop(4);
    triggerShake(3.2, 0.22);
    triggerFlash('#5eead4', 2, 0.42);
    if (slot.sourceSq >= 0 && slot.targetSq >= 0) {
      spawnRingBurst(sqCenterX(slot.sourceSq), sqCenterY(slot.sourceSq), 22, '#5eead4', 76, 0.44);
      spawnRingBurst(sqCenterX(slot.targetSq), sqCenterY(slot.targetSq), 22, '#fde047', 76, 0.44);
      spawnFloatingText(120, sqCenterY(slot.sourceSq) - 12, 'TUKAR CERMIN!', '#5eead4', 1.1);
    }
  }
}

export function renderQuantumSwapFx(ctx, slot) {
  const t = slot.elapsed;
  if (slot.sourceSq < 0 || slot.targetSq < 0) return;

  const ax = sqCenterX(slot.sourceSq);
  const ay = sqCenterY(slot.sourceSq);
  const bx = sqCenterX(slot.targetSq);
  const by = sqCenterY(slot.targetSq);
  const axisX = GRID.OFFSET_X + 96; // Exact vertical mirror axis d|e!

  drawSuperVeil(ctx, t < 0.72 ? 0.38 : 0.12);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Vertical glowing mirror axis d|e
  const axisAlpha = t < 0.30 ? (t / 0.30) : (1 - (t - 0.30) / (QUANTUM_SWAP_DURATION - 0.30));
  if (axisAlpha > 0.1) {
    drawPixelLine(ctx, axisX, GRID.OFFSET_Y, axisX, GRID.OFFSET_Y + 192, '#38bdf8', t >= 0.30 && t < 0.56 ? 3 : 1);
    drawPixelLine(ctx, axisX, GRID.OFFSET_Y, axisX, GRID.OFFSET_Y + 192, '#ffffff', 1);
  }

  if (t < 0.30) {
    const p = t / 0.30;
    drawPixelLine(ctx, ax, ay, bx, by, '#5eead4', 1, 0b1100110011001100);
    drawOrbitGlyphs(ctx, ax, ay, Math.round(14 * (1 - p * 0.4)), 4, t * 10, '#5eead4');
    drawOrbitGlyphs(ctx, bx, by, Math.round(14 * (1 - p * 0.4)), 4, -t * 10, '#fde047');
  } else {
    const p = Math.min(1, (t - 0.30) / (QUANTUM_SWAP_DURATION - 0.30));
    if (p < 0.5) {
      drawPixelLine(ctx, ax, ay, bx, by, '#5eead4', 5);
      drawPixelLine(ctx, ax, ay, bx, by, '#ffffff', 2);
      drawStarFlare(ctx, ax, ay, 13, '#ffffff', '#5eead4');
      drawStarFlare(ctx, bx, by, 13, '#ffffff', '#fde047');
    }
    drawPixelCircle(ctx, ax, ay, Math.round(4 + p * 26), '#5eead4', false);
    drawPixelCircle(ctx, bx, by, Math.round(4 + p * 26), '#fde047', false);
  }
  ctx.restore();
}

// ============================================================================
// 3. MAJOR RITUALS V2:
//    PRISM_PARRY, OBELISK_SEAL, GRAVITY_WELL, BLOOD_CORONATION, SOLAR_FLARE
// ============================================================================

export function updatePrismParryFx(slot) {
  const fsq = slot.focusSq >= 0 ? slot.focusSq : slot.targetSq;
  if (!slot.chargePulseFired && slot.elapsed >= 0.02 && fsq >= 0) {
    slot.chargePulseFired = 1;
    spawnVortex(sqCenterX(fsq), sqCenterY(fsq), 22, '#67e8f9', 26, 0.34);
  }
  if (!slot.impactFired && slot.elapsed >= 0.36) {
    slot.impactFired = 1;
    triggerHitstop(3);
    triggerShake(2.6, 0.20);
    triggerFlash('#67e8f9', 2, 0.40);
    if (fsq >= 0) {
      const fx = sqCenterX(fsq);
      const fy = sqCenterY(fsq);
      spawnRingBurst(fx, fy, 26, '#ffffff', 84, 0.46);
      spawnBurst(fx, fy, 20, '#fde047', 66, 0.42, 1, 0);
      spawnFloatingText(fx, fy - 12, 'CERMIN AKTIF!', '#67e8f9', 1.15);
    }
  }
}

export function renderPrismParryFx(ctx, slot) {
  const t = slot.elapsed;
  const fsq = slot.focusSq >= 0 ? slot.focusSq : slot.targetSq;
  const casters = slot.casterSquares;
  if (fsq < 0) return;

  const fx = sqCenterX(fsq);
  const fy = sqCenterY(fsq);
  drawSuperVeil(ctx, t < 0.72 ? 0.38 : 0.12);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (casters && casters.length >= 2 && t < 0.76) {
    const thick = t < 0.36 ? 2 : 4;
    drawPixelLine(ctx, sqCenterX(casters[0]), sqCenterY(casters[0]), fx, fy, '#38bdf8', thick);
    drawPixelLine(ctx, sqCenterX(casters[1]), sqCenterY(casters[1]), fx, fy, '#fde047', thick);
  }
  if (t < 0.36) {
    const p = t / 0.36;
    drawChargeRays(ctx, fx, fy, 8, 3, Math.round(22 * (1 - p * 0.4)), t * 8, '#67e8f9');
    drawOrbitGlyphs(ctx, fx, fy, Math.round(16 * (1 - p * 0.5)), 4, t * 10, '#ffffff');
  } else {
    const p = Math.min(1, (t - 0.36) / (PRISM_PARRY_DURATION - 0.36));
    drawStarFlare(ctx, fx, fy, Math.round(16 * (1 - p * 0.5)), '#ffffff', '#67e8f9');
    drawPixelCircle(ctx, fx, fy, Math.round(6 + p * 32), '#38bdf8', false);
    drawPixelCircle(ctx, fx, fy, Math.round(4 + p * 20), '#fde047', false);
  }
  ctx.restore();
}

export function updateObeliskSealFx(slot) {
  const seals = slot.sealSquares || slot.blockedTilesAdded || [];
  if (!slot.chargePulseFired && slot.elapsed >= 0.02) {
    slot.chargePulseFired = 1;
    for (let i = 0; i < seals.length; i++) {
      spawnVortex(sqCenterX(seals[i]), sqCenterY(seals[i]), 18, '#fb923c', 22, 0.40);
    }
  }
  if (!slot.impactFired && slot.elapsed >= 0.42) {
    slot.impactFired = 1;
    triggerHitstop(5);
    triggerShake(4.2, 0.30);
    triggerFlash('#fde047', 2, 0.40);
    for (let i = 0; i < seals.length; i++) {
      const sx = sqCenterX(seals[i]);
      const sy = sqCenterY(seals[i]);
      spawnRingBurst(sx, sy, 22, '#fde047', 78, 0.44);
      spawnBurst(sx, sy, 22, '#fb923c', 68, 0.48, 1, 75);
    }
    if (seals.length > 0) {
      spawnFloatingText(sqCenterX(seals[0]), sqCenterY(seals[0]) - 12, 'OBELISK 3G!', '#fde047', 1.15);
    }
  }
}

export function renderObeliskSealFx(ctx, slot) {
  const t = slot.elapsed;
  const seals = slot.sealSquares || slot.blockedTilesAdded || [];
  const casters = slot.casterSquares;
  if (seals.length === 0) return;

  drawSuperVeil(ctx, t < 0.84 ? 0.42 : 0.14);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  if (casters && casters.length >= 2 && t < 0.85) {
    drawPixelLine(ctx, sqCenterX(casters[0]), sqCenterY(casters[0]), sqCenterX(casters[1]), sqCenterY(casters[1]), '#f59e0b', t < 0.42 ? 2 : 5);
    drawPixelLine(ctx, sqCenterX(casters[0]), sqCenterY(casters[0]), sqCenterX(casters[1]), sqCenterY(casters[1]), '#ffffff', 1);
  }

  for (let i = 0; i < seals.length; i++) {
    const sx = sqCenterX(seals[i]);
    const sy = sqCenterY(seals[i]);
    if (t < 0.42) {
      const p = t / 0.42;
      drawChargeRays(ctx, sx, sy, 6, 3, Math.round(20 * (1 - p * 0.4)), t * 6, '#fb923c');
      drawPixelCircle(ctx, sx, sy, Math.max(3, Math.round(16 * (1 - p))), '#fde047', false);
    } else {
      const p = Math.min(1, (t - 0.42) / (OBELISK_SEAL_DURATION - 0.42));
      const colH = Math.round(30 * (1 - p * 0.7));
      drawDitherRect(ctx, sx - 8, sy - colH + 8, 16, colH, '#fde047', 0.65 * (1 - p * 0.5), 0, -(t * 24) | 0);
      drawPixelCircle(ctx, sx, sy, Math.round(6 + p * 28), '#fb923c', false);
      if (p < 0.4) drawStarFlare(ctx, sx, sy, 13, '#ffffff', '#fde047');
    }
  }
  ctx.restore();
}

export function updateGravityWellFx(slot) {
  const csq = slot.centerSq >= 0 ? slot.centerSq : slot.targetSq;
  if (!slot.chargePulseFired && slot.elapsed >= 0.02 && csq >= 0) {
    slot.chargePulseFired = 1;
    spawnVortex(sqCenterX(csq), sqCenterY(csq), 44, '#818cf8', 48, 0.48);
  }
  if (!slot.impactFired && slot.elapsed >= 0.48) {
    slot.impactFired = 1;
    triggerHitstop(6);
    triggerShake(5.5, 0.38);
    triggerFlash('#818cf8', 3, 0.46);
    if (csq >= 0) {
      const cx = sqCenterX(csq);
      const cy = sqCenterY(csq);
      spawnRingBurst(cx, cy, 36, '#e879f9', 104, 0.52);
      spawnBurst(cx, cy, 34, '#818cf8', 90, 0.50, 1, 0);
      spawnFloatingText(cx, cy - 13, 'GRAVITASI!', '#e879f9', 1.2);
    }
    const victims = slot.destroyed || [];
    for (let i = 0; i < victims.length; i++) {
      const v = victims[i];
      if (v.piece) {
        const vm = slot.victimManaAfter?.[v.piece.color] ?? 0;
        spawnPixelDissolve(v.sq, v.piece.type, v.piece.color, v.manaHarvested || 0, vm, false);
      }
    }
  }
}

export function renderGravityWellFx(ctx, slot) {
  const t = slot.elapsed;
  const csq = slot.centerSq >= 0 ? slot.centerSq : slot.targetSq;
  const casters = slot.casterSquares;
  if (csq < 0) return;

  const cx = sqCenterX(csq);
  const cy = sqCenterY(csq);
  drawSuperVeil(ctx, t < 0.96 ? 0.54 : 0.16);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  if (t < 0.48) {
    const p = t / 0.48;
    const pulseP = (p * 2) % 1;
    if (casters) {
      for (let i = 0; i < casters.length; i++) {
        drawPixelLine(ctx, sqCenterX(casters[i]), sqCenterY(casters[i]), cx, cy, '#818cf8', p > 0.6 ? 2 : 1);
      }
    }
    drawChargeRays(ctx, cx, cy, 12, 6, Math.round(52 * (1 - pulseP * 0.5)), t * 5, '#c084fc');
    drawOrbitGlyphs(ctx, cx, cy, Math.max(6, Math.round(38 * (1 - p * 0.6))), 6, -t * 9, '#e879f9');
    drawPixelCircle(ctx, cx, cy, Math.max(4, Math.round(48 * (1 - p))), '#818cf8', false);
    drawPixelCircle(ctx, cx, cy, Math.max(2, Math.round(28 * (1 - pulseP))), '#ffffff', false);
  } else {
    const p = Math.min(1, (t - 0.48) / (GRAVITY_WELL_DURATION - 0.48));
    // Central implosion dark core + expanding chromatic shockwaves
    if (p < 0.55) {
      ctx.restore();
      drawPixelCircle(ctx, cx, cy, Math.round(12 * (1 - p)), '#06030e', true);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
    }
    drawPixelCircle(ctx, cx, cy, Math.round(8 + p * 58), '#818cf8', false);
    drawPixelCircle(ctx, cx, cy, Math.round(4 + p * 42), '#e879f9', false);
    const pushed = slot.pushed || [];
    if (p < 0.6) {
      for (let i = 0; i < pushed.length; i++) {
        drawPixelLine(ctx, sqCenterX(pushed[i].from), sqCenterY(pushed[i].from), sqCenterX(pushed[i].to), sqCenterY(pushed[i].to), '#ffffff', 2);
      }
    }
  }
  ctx.restore();
}

export function updateBloodCoronationFx(slot) {
  const apexSq = slot.apexSq >= 0 ? slot.apexSq : slot.targetSq;
  if (!slot.chargePulseFired && slot.elapsed >= 0.02 && apexSq >= 0) {
    slot.chargePulseFired = 1;
    spawnVortex(sqCenterX(apexSq), sqCenterY(apexSq), 30, '#fde047', 30, 0.48);
  }
  if (!slot.impactFired && slot.elapsed >= 0.50) {
    slot.impactFired = 1;
    triggerHitstop(6);
    triggerShake(4.8, 0.34);
    triggerFlash('#fde047', 3, 0.48);
    if (apexSq >= 0) {
      const ax = sqCenterX(apexSq);
      const ay = sqCenterY(apexSq);
      spawnRingBurst(ax, ay, 32, '#fde047', 96, 0.50);
      spawnRingBurst(ax, ay, 24, '#7dd3fc', 72, 0.46);
      spawnBurst(ax, ay, 26, '#ff4d79', 76, 0.48, 1, 0);
      const label = slot.evolveType === 'b' ? 'JADI GAJAH!' : 'JADI KUDA!';
      spawnFloatingText(ax, ay - 13, label, '#fde047', 1.2);
    }
    const wings = slot.destroyed || [];
    for (let i = 0; i < wings.length; i++) {
      if (wings[i].piece) {
        spawnBurst(sqCenterX(wings[i].sq), sqCenterY(wings[i].sq), 16, '#ff4d79', 58, 0.38, 1, 0);
      }
    }
  }
}

export function renderBloodCoronationFx(ctx, slot) {
  const t = slot.elapsed;
  const apexSq = slot.apexSq >= 0 ? slot.apexSq : slot.targetSq;
  const wings = slot.wingSquares || [];
  if (apexSq < 0) return;

  const ax = sqCenterX(apexSq);
  const ay = sqCenterY(apexSq);
  drawSuperVeil(ctx, t < 0.96 ? 0.52 : 0.16);

  if (t < 0.50) {
    const p = t / 0.50;
    const flicker = ((t * 30) | 0) & 1;

    // Show wing pawns vibrating & burning as energy flows into apex!
    const sac = slot.destroyed || [];
    for (let i = 0; i < sac.length; i++) {
      if (!sac[i].piece) continue;
      drawPiece(ctx, sac[i].piece, sqOriginX(sac[i].sq), sqOriginY(sac[i].sq), 0, Math.round(p * 4), 1 - p * 0.4, {
        shakeX: flicker ? -1 : 1,
        glintColor: '#ff4d79'
      });
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < wings.length; i++) {
      const wx = sqCenterX(wings[i]);
      const wy = sqCenterY(wings[i]);
      drawPixelLine(ctx, wx, wy, ax, ay, '#ff4d79', p > 0.5 ? 4 : 2);
      drawPixelLine(ctx, wx, wy, ax, ay, '#fde047', 1);
    }
    drawChargeRays(ctx, ax, ay, 10, 4, Math.round(28 * (1 - p * 0.4)), t * 7, '#fde047');
    drawOrbitGlyphs(ctx, ax, ay, Math.max(5, Math.round(18 * (1 - p * 0.5))), 5, -t * 10, '#ff4d79');
    drawStarFlare(ctx, ax, ay, Math.round(5 + p * 14), '#ffffff', '#fde047');
    ctx.restore();
    return;
  }

  const p = Math.min(1, (t - 0.50) / (BLOOD_CORONATION_DURATION - 0.50));
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // Vertical Ascension Golden Pillar + 3x3 Frost Shockwave!
  const halfW = Math.max(1, Math.round(12 * (1 - p)));
  drawDitherRect(ctx, ax - halfW, GRID.OFFSET_Y, halfW * 2, (ay + 12) - GRID.OFFSET_Y, '#fde047', 0.55 * (1 - p), 0, (t * 28) | 0);
  drawPixelCircle(ctx, ax, ay, Math.round(6 + p * 44), '#7dd3fc', false);
  drawPixelCircle(ctx, ax, ay, Math.round(4 + p * 32), '#fde047', false);
  if (p < 0.45) drawStarFlare(ctx, ax, ay, 16, '#ffffff', '#fde047');
  ctx.restore();
}

export function updateSolarFlareFx(slot) {
  const ksq = slot.kingSq >= 0 ? slot.kingSq : slot.sourceSq;
  if (!slot.chargePulseFired && slot.elapsed >= 0.02 && ksq >= 0) {
    slot.chargePulseFired = 1;
    spawnVortex(sqCenterX(ksq), sqCenterY(ksq), 42, '#fde047', 42, 0.50);
  }
  if (!slot.impactFired && slot.elapsed >= 0.52) {
    slot.impactFired = 1;
    triggerHitstop(7);
    triggerShake(6, 0.42);
    triggerFlash('#ffffff', 4, 0.56);
    if (ksq >= 0) {
      const kx = sqCenterX(ksq);
      const ky = sqCenterY(ksq);
      spawnRingBurst(kx, ky, 44, '#fde047', 120, 0.58);
      spawnRingBurst(kx, ky, 32, '#ffffff', 96, 0.48);
      spawnBurst(kx, ky, 38, '#fb923c', 102, 0.54, 1, 0);
      spawnFloatingText(kx, ky - 14, 'SUAR SURYA!', '#fde047', 1.25);
    }
  }
}

export function renderSolarFlareFx(ctx, slot) {
  const t = slot.elapsed;
  const ksq = slot.kingSq >= 0 ? slot.kingSq : slot.sourceSq;
  const casters = slot.casterSquares;
  if (ksq < 0) return;

  const kx = sqCenterX(ksq);
  const ky = sqCenterY(ksq);
  drawSuperVeil(ctx, t < 0.98 ? 0.56 : 0.16);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  if (t < 0.52) {
    const p = t / 0.52;
    const pulseP = (p * 2) % 1;
    if (casters) {
      for (let i = 1; i < casters.length; i++) {
        drawPixelLine(ctx, sqCenterX(casters[i]), sqCenterY(casters[i]), kx, ky, '#fde047', p > 0.5 ? 4 : 2);
        drawPixelLine(ctx, sqCenterX(casters[i]), sqCenterY(casters[i]), kx, ky, '#ffffff', 1);
      }
    }
    drawChargeRays(ctx, kx, ky, 12, 5, Math.round(46 * (1 - pulseP * 0.4)), t * 6, '#fde047');
    drawOrbitGlyphs(ctx, kx, ky, Math.max(6, Math.round(28 * (1 - p * 0.5))), 8, -t * 9, '#ffffff');
    drawPixelCircle(ctx, kx, ky, Math.max(4, Math.round(32 * (1 - p))), '#fb923c', false);
    drawStarFlare(ctx, kx, ky, Math.round(6 + p * 18), '#ffffff', '#fde047');
  } else {
    const p = Math.min(1, (t - 0.52) / (SOLAR_FLARE_DURATION - 0.52));
    const ease = 1 - (1 - p) * (1 - p);
    drawPixelCircle(ctx, kx, ky, Math.round(10 + ease * 84), '#fde047', false);
    drawPixelCircle(ctx, kx, ky, Math.round(6 + ease * 68), '#fb923c', false);
    drawPixelCircle(ctx, kx, ky, Math.round(4 + ease * 52), '#ffffff', false);
    if (p < 0.55) {
      drawChargeRays(ctx, kx, ky, 16, Math.round(6 + ease * 20), Math.round(24 + ease * 78), t * 2, '#fde047');
      drawStarFlare(ctx, kx, ky, Math.round(24 * (1 - p)), '#ffffff', '#fde047');
    }
    const pushed = slot.pushed || [];
    if (p < 0.6) {
      for (let i = 0; i < pushed.length; i++) {
        drawPixelLine(ctx, sqCenterX(pushed[i].from), sqCenterY(pushed[i].from), sqCenterX(pushed[i].to), sqCenterY(pushed[i].to), '#ffffff', 2);
      }
    }
  }
  ctx.restore();
}
