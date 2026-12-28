import { GRID } from '../core/01-config.js';
import {
  drawDitherRect,
  drawPixelCircle,
  drawPixelLine,
  drawPixelText,
  sqCenterX,
  sqCenterY,
  sqOriginX,
  sqOriginY
} from './20-pixel-draw.js';

function getTurnsValue(val) {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof val === 'boolean') return val ? 1 : 0;
  if (typeof val === 'object') return val.turns ?? val.remaining ?? 1;
  return 0;
}

function drawCorners(ctx, x, y, size, len, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, len, 1);
  ctx.fillRect(x, y, 1, len);
  ctx.fillRect(x + size - len, y, len, 1);
  ctx.fillRect(x + size - 1, y, 1, len);
  ctx.fillRect(x, y + size - 1, len, 1);
  ctx.fillRect(x, y + size - len, 1, len);
  ctx.fillRect(x + size - len, y + size - 1, len, 1);
  ctx.fillRect(x + size - 1, y + size - len, 1, len);
}

/**
 * Renders persistent board-layer geometric auras & tile/piece statuses:
 * - AEGIS_WALL: Bayer-dithered cyan/gold shield barrier + diagonal energy links
 * - SOUL_TETHER: Animated marching plasma chains (pinner -> pinned -> king)
 * - Major Ritual leylines: pulsing amber telegraph (CHARGING) / electric cyan-gold (ARMED)
 * - Blocked Tiles: swirling Bayer-dithered void fissure + remaining turn badge
 * - Frozen & Phased under-tile glow
 */
export function renderAuras(ctx, state, elapsed = 0) {
  if (!state) return;

  const ts = GRID.TILE_SIZE;
  const phase = (elapsed * 6) | 0;
  const pulse = ((elapsed * 4) | 0) & 1;
  const rituals = state.rituals;
  const statuses = state.statuses;

  // 1. Blocked Tiles (Void Collapse sealed abyss)
  const blocked = statuses?.blockedTiles;
  if (blocked) {
    for (let sq = 0; sq < 64; sq++) {
      const turns = getTurnsValue(blocked[sq]);
      if (turns <= 0) continue;
      const tx = sqOriginX(sq);
      const ty = sqOriginY(sq);

      // Deep dark abyss base + scrolling purple Bayer dither mist
      ctx.fillStyle = '#090514';
      ctx.fillRect(tx + 1, ty + 1, ts - 2, ts - 2);
      drawDitherRect(ctx, tx + 2, ty + 2, ts - 4, ts - 4, '#581c87', 0.44, phase, phase >> 1);
      drawDitherRect(ctx, tx + 5, ty + 5, ts - 10, ts - 10, '#a855f7', 0.25, -phase, phase);

      // Cracked void X-fissures
      drawPixelLine(ctx, tx + 4, ty + 4, tx + ts - 5, ty + ts - 5, '#c084fc', 1);
      drawPixelLine(ctx, tx + ts - 5, ty + 4, tx + 4, ty + ts - 5, '#9333ea', 1);
      drawCorners(ctx, tx + 1, ty + 1, ts - 2, 5, pulse ? '#e879f9' : '#7e22ce');
      drawPixelText(ctx, String(Math.min(9, turns)), tx + ts - 4, ty + 3, '#f3e8ff', '#090514', 'center');
    }
  }

  // 2. Passive Auras: AEGIS_WALL & SOUL_TETHER
  const auras = rituals?.auras;
  if (auras && auras.length > 0) {
    for (let i = 0; i < auras.length; i++) {
      const aura = auras[i];

      if (aura.type === 'AEGIS_WALL') {
        const sqs = aura.squares;
        // Dithered energy shield field on each Aegis pawn tile
        for (let j = 0; j < sqs.length; j++) {
          const sq = sqs[j];
          const tx = sqOriginX(sq);
          const ty = sqOriginY(sq);
          drawDitherRect(ctx, tx + 2, ty + 2, ts - 4, ts - 4, '#2dd4bf', 0.24, 0, -phase);
          drawCorners(ctx, tx + 1, ty + 1, ts - 2, 5, pulse ? '#fde047' : '#5eead4');
          // Top shield crest bar
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(tx + 8, ty + 1, 8, 1);
        }

        // Diagonal shield energy links between connected Aegis pawns
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const mask = (0b1100110011001100 >>> (phase & 3)) | (0b1100110011001100 << (16 - (phase & 3)));
        for (let a = 0; a < sqs.length; a++) {
          const ra = (sqs[a] / 8) | 0;
          const ca = sqs[a] % 8;
          for (let b = a + 1; b < sqs.length; b++) {
            const rb = (sqs[b] / 8) | 0;
            const cb = sqs[b] % 8;
            if (Math.abs(ra - rb) === 1 && Math.abs(ca - cb) === 1) {
              drawPixelLine(
                ctx,
                sqCenterX(sqs[a]),
                sqCenterY(sqs[a]),
                sqCenterX(sqs[b]),
                sqCenterY(sqs[b]),
                '#5eead4',
                1,
                mask & 0xFFFF
              );
            }
          }
        }
        ctx.restore();
      } else if (aura.type === 'SOUL_TETHER') {
        const victimSq = aura.squares[0];
        const vx = sqCenterX(victimSq);
        const vy = sqCenterY(victimSq);
        const shift = (elapsed * 10) | 0;
        // Animated plasma chain dash bitmask
        const chainMask = ((0b1110011100111000 >>> (shift & 7)) | (0b1110011100111000 << (16 - (shift & 7)))) & 0xFFFF;

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        if (typeof aura.pinnerSq === 'number' && aura.pinnerSq >= 0) {
          drawPixelLine(ctx, sqCenterX(aura.pinnerSq), sqCenterY(aura.pinnerSq), vx, vy, '#e11d48', 1, chainMask);
        }
        if (typeof aura.kingSq === 'number' && aura.kingSq >= 0) {
          drawPixelLine(ctx, vx, vy, sqCenterX(aura.kingSq), sqCenterY(aura.kingSq), '#a21caf', 1, chainMask);
        }
        ctx.restore();

        // Dark crimson shackle ring around pinned tile
        drawPixelCircle(ctx, vx, vy, 9, pulse ? '#fb7185' : '#c026d3', false);
      } else if (aura.type === 'BASTION_LINK') {
        const [sqA, sqB] = aura.squares;
        const ax = sqCenterX(sqA);
        const ay = sqCenterY(sqA);
        const bx = sqCenterX(sqB);
        const by = sqCenterY(sqB);
        const shift = (elapsed * 8) | 0;
        const linkMask = ((0b1111001111001100 >>> (shift & 3)) | (0b1111001111001100 << (16 - (shift & 3)))) & 0xFFFF;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        drawPixelLine(ctx, ax, ay, bx, by, '#38bdf8', 3, linkMask);
        drawPixelLine(ctx, ax, ay, bx, by, pulse ? '#fde047' : '#e0f2fe', 1);
        ctx.restore();
        drawCorners(ctx, sqOriginX(sqA) + 1, sqOriginY(sqA) + 1, ts - 2, 5, '#38bdf8');
        drawCorners(ctx, sqOriginX(sqB) + 1, sqOriginY(sqB) + 1, ts - 2, 5, '#38bdf8');
      } else if (aura.type === 'ECLIPSE_CROSS') {
        const [b1, b2] = aura.squares;
        const fsq = aura.focusSq;
        const fx = sqCenterX(fsq);
        const fy = sqCenterY(fsq);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        drawPixelLine(ctx, sqCenterX(b1), sqCenterY(b1), fx, fy, '#7e22ce', 1, 0b1010101010101010);
        drawPixelLine(ctx, sqCenterX(b2), sqCenterY(b2), fx, fy, '#7e22ce', 1, 0b1010101010101010);
        drawPixelCircle(ctx, fx, fy, 7 + pulse, pulse ? '#e879f9' : '#9333ea', false);
        ctx.restore();
        drawDitherRect(ctx, sqOriginX(fsq) + 5, sqOriginY(fsq) + 5, ts - 10, ts - 10, '#c084fc', 0.25, phase, phase);
      }
    }
  }

  // 2b. Active PRISM_PARRY Crystal Mirrors on board!
  const mirrors = statuses?.prismMirrors;
  if (mirrors) {
    for (const key of Object.keys(mirrors)) {
      const m = mirrors[key];
      if (!m || m.turns <= 0) continue;
      const msq = parseInt(key, 10);
      const tx = sqOriginX(msq);
      const ty = sqOriginY(msq);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      drawDitherRect(ctx, tx + 3, ty + 3, ts - 6, ts - 6, '#38bdf8', 0.30, phase, -phase);
      drawPixelLine(ctx, tx + 4, ty + ts - 5, tx + ts - 5, ty + 4, pulse ? '#ffffff' : '#67e8f9', 2);
      drawPixelLine(ctx, tx + 6, ty + ts - 4, tx + ts - 4, ty + 6, '#fde047', 1);
      ctx.restore();
      drawCorners(ctx, tx + 1, ty + 1, ts - 2, 5, pulse ? '#ffffff' : '#38bdf8');
    }
  }

  // 3. Major Ritual Leylines (CHARGING telegraph vs ARMED ready glow)
  const armed = rituals?.armed;
  if (armed && armed.length > 0) {
    const leyShift = (elapsed * 12) | 0;
    const chargeMask = ((0b1100001100001100 >>> (leyShift & 7)) | (0b1100001100001100 << (16 - (leyShift & 7)))) & 0xFFFF;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (let i = 0; i < armed.length; i++) {
      const r = armed[i];
      if (!r.hasValidTarget) continue;
      const casters = r.casterSquares;
      if (!casters || casters.length < 2) continue;

      const isReady = Boolean(r.ready);

      if (r.type === 'RAILGUN') {
        const ax = sqCenterX(casters[0]);
        const ay = sqCenterY(casters[0]);
        const bx = sqCenterX(casters[1]);
        const by = sqCenterY(casters[1]);

        if (isReady) {
          drawPixelLine(ctx, ax, ay, bx, by, '#0284c7', 3);
          drawPixelLine(ctx, ax, ay, bx, by, pulse ? '#ffffff' : '#67e8f9', 1);
          drawPixelCircle(ctx, ax, ay, 8 + pulse, '#38bdf8', false);
          drawPixelCircle(ctx, bx, by, 8 + pulse, '#38bdf8', false);
        } else {
          drawPixelLine(ctx, ax, ay, bx, by, '#f59e0b', 1, chargeMask);
          drawPixelCircle(ctx, ax, ay, 7, pulse ? '#fbbf24' : '#92400e', false);
          drawPixelCircle(ctx, bx, by, 7, pulse ? '#fbbf24' : '#92400e', false);
        }
      } else if (r.type === 'VOID_COLLAPSE' && casters.length === 3) {
        const x0 = sqCenterX(casters[0]);
        const y0 = sqCenterY(casters[0]);
        const x1 = sqCenterX(casters[1]);
        const y1 = sqCenterY(casters[1]);
        const x2 = sqCenterX(casters[2]);
        const y2 = sqCenterY(casters[2]);
        const lineCol = isReady ? (pulse ? '#e879f9' : '#a855f7') : '#d97706';
        const mask = isReady ? 0xFFFF : chargeMask;

        drawPixelLine(ctx, x0, y0, x1, y1, lineCol, 1, mask);
        drawPixelLine(ctx, x1, y1, x2, y2, lineCol, 1, mask);
        drawPixelLine(ctx, x2, y2, x0, y0, lineCol, 1, mask);

        // Subtle void target pulse inside the Arcane Triangle
        if (isReady && r.targetSquares) {
          for (let t = 0; t < r.targetSquares.length; t++) {
            const tsq = r.targetSquares[t];
            drawDitherRect(ctx, sqOriginX(tsq) + 3, sqOriginY(tsq) + 3, ts - 6, ts - 6, '#a855f7', 0.25, phase, -phase);
          }
        }
      } else if (r.type === 'PRISM_PARRY' && typeof r.focusSq === 'number') {
        const fx = sqCenterX(r.focusSq);
        const fy = sqCenterY(r.focusSq);
        const col = isReady ? (pulse ? '#ffffff' : '#67e8f9') : '#d97706';
        drawPixelLine(ctx, sqCenterX(casters[0]), sqCenterY(casters[0]), fx, fy, col, 1, isReady ? 0xFFFF : chargeMask);
        drawPixelLine(ctx, sqCenterX(casters[1]), sqCenterY(casters[1]), fx, fy, col, 1, isReady ? 0xFFFF : chargeMask);
        drawPixelCircle(ctx, fx, fy, 6 + (isReady ? pulse : 0), col, false);
      } else if (r.type === 'OBELISK_SEAL' && r.sealSquares) {
        const col = isReady ? (pulse ? '#fde047' : '#fb923c') : '#b45309';
        drawPixelLine(ctx, sqCenterX(casters[0]), sqCenterY(casters[0]), sqCenterX(casters[1]), sqCenterY(casters[1]), col, 1, isReady ? 0xFFFF : chargeMask);
        for (let s = 0; s < r.sealSquares.length; s++) {
          const ssq = r.sealSquares[s];
          drawDitherRect(ctx, sqOriginX(ssq) + 4, sqOriginY(ssq) + 4, ts - 8, ts - 8, col, isReady ? 0.30 : 0.16, 0, -phase);
        }
      } else if (r.type === 'GRAVITY_WELL' && typeof r.centerSq === 'number') {
        const cx = sqCenterX(r.centerSq);
        const cy = sqCenterY(r.centerSq);
        const col = isReady ? (pulse ? '#e879f9' : '#818cf8') : '#d97706';
        for (let c = 0; c < casters.length; c++) {
          drawPixelLine(ctx, sqCenterX(casters[c]), sqCenterY(casters[c]), cx, cy, col, 1, isReady ? 0xFFFF : chargeMask);
        }
        drawPixelCircle(ctx, cx, cy, isReady ? (8 - pulse * 2) : 6, col, false);
      } else if (r.type === 'BLOOD_CORONATION' && casters.length === 3) {
        const ax = sqCenterX(casters[0]);
        const ay = sqCenterY(casters[0]);
        const col = isReady ? (pulse ? '#fde047' : '#ff4d79') : '#b45309';
        drawPixelLine(ctx, sqCenterX(casters[1]), sqCenterY(casters[1]), ax, ay, col, isReady ? 2 : 1, isReady ? 0xFFFF : chargeMask);
        drawPixelLine(ctx, sqCenterX(casters[2]), sqCenterY(casters[2]), ax, ay, col, isReady ? 2 : 1, isReady ? 0xFFFF : chargeMask);
        drawPixelCircle(ctx, ax, ay, 8 + (isReady ? pulse : 0), col, false);
      } else if (r.type === 'SOLAR_FLARE' && typeof r.kingSq === 'number') {
        const kx = sqCenterX(r.kingSq);
        const ky = sqCenterY(r.kingSq);
        const col = isReady ? (pulse ? '#ffffff' : '#fde047') : '#d97706';
        for (let c = 1; c < casters.length; c++) {
          drawPixelLine(ctx, sqCenterX(casters[c]), sqCenterY(casters[c]), kx, ky, col, 1, isReady ? 0xFFFF : chargeMask);
        }
        drawPixelCircle(ctx, kx, ky, 10 + (isReady ? pulse * 2 : 0), col, false);
      }
    }

    ctx.restore();
  }

  // 4. Frozen & Phased base tile aura
  const frozen = statuses?.frozen;
  const phased = statuses?.phased;
  if (frozen || phased) {
    const board = state.board;
    for (let sq = 0; sq < 64; sq++) {
      const p = board[sq];
      if (!p) continue;
      const tx = sqOriginX(sq);
      const ty = sqOriginY(sq);

      if (frozen && (getTurnsValue(frozen[p.id]) > 0 || getTurnsValue(frozen[sq]) > 0)) {
        drawDitherRect(ctx, tx + 2, ty + 2, ts - 4, ts - 4, '#38bdf8', 0.36, 0, 0);
        drawCorners(ctx, tx + 1, ty + 1, ts - 2, 5, '#bae6fd');
      }

      if (phased && (getTurnsValue(phased[p.id]) > 0 || getTurnsValue(phased[sq]) > 0)) {
        drawDitherRect(ctx, tx + 3, ty + 3, ts - 6, ts - 6, '#c084fc', 0.22, phase, 0);
        drawCorners(ctx, tx + 2, ty + 2, ts - 4, 4, '#e9d5ff');
      }
    }
  }
}

/**
 * Lightweight over-piece shimmer pass for Frozen ice crystal bars & Phased glitch slices.
 */
export function renderForegroundAuras(ctx, state, elapsed = 0) {
  const statuses = state?.statuses;
  if (!statuses) return;
  const frozen = statuses.frozen;
  const phased = statuses.phased;
  if (!frozen && !phased) return;

  const board = state.board;
  const tick = (elapsed * 9) | 0;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (!p) continue;
    const tx = sqOriginX(sq);
    const ty = sqOriginY(sq);

    if (frozen && (getTurnsValue(frozen[p.id]) > 0 || getTurnsValue(frozen[sq]) > 0)) {
      // Ice crystal prism glints over frozen piece
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(tx + 5, ty + 6, 2, 5);
      ctx.fillRect(tx + 17, ty + 11, 2, 6);
      if (tick & 1) {
        ctx.fillStyle = '#7dd3fc';
        ctx.fillRect(tx + 11, ty + 4, 2, 2);
      }
    }

    if (phased && (getTurnsValue(phased[p.id]) > 0 || getTurnsValue(phased[sq]) > 0)) {
      // Hyper Light Drifter style horizontal phase scanline flickers
      const scanY = ty + 5 + ((tick * 3 + sq) % 13);
      ctx.fillStyle = '#e879f9';
      ctx.fillRect(tx + 4, scanY, 16, 1);
      ctx.fillStyle = '#f5d0fe';
      ctx.fillRect(tx + 6 + ((tick + sq) & 3), scanY - 2, 8, 1);
    }
  }

  ctx.restore();
}
