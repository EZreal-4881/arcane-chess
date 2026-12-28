import { GRID, MAX_MANA, PALETTE } from '../core/01-config.js';
import { getPiecePixels } from '../render/12-pixel-sprites.js';
import { drawPixelText, isVfxFlipped, sqOriginX, sqOriginY } from './20-pixel-draw.js';

// High-throughput Structure-of-Arrays (SoA) TypedArray Particle Engine (ZERO GC!)
export const PARTICLE_POOL_SIZE = 1280;
export const TEXT_POOL_SIZE = 32;

const KIND_BURST = 0;
const KIND_HARVEST = 1;
const KIND_GRAVITY = 2;
const KIND_VORTEX = 3; // Inward spiraling charge sparks!

// Flat TypedArrays (CPU cache-friendly, zero heap allocations per frame)
const pActive = new Uint8Array(PARTICLE_POOL_SIZE);
const pKind = new Uint8Array(PARTICLE_POOL_SIZE);
const pSize = new Uint8Array(PARTICLE_POOL_SIZE);
const pAdditive = new Uint8Array(PARTICLE_POOL_SIZE);
const pColorIdx = new Uint8Array(PARTICLE_POOL_SIZE);
const pManaColorIdx = new Uint8Array(PARTICLE_POOL_SIZE);
const pCurveSign = new Int8Array(PARTICLE_POOL_SIZE);

const pX = new Float32Array(PARTICLE_POOL_SIZE);
const pY = new Float32Array(PARTICLE_POOL_SIZE);
const pVx = new Float32Array(PARTICLE_POOL_SIZE);
const pVy = new Float32Array(PARTICLE_POOL_SIZE);
const pTx = new Float32Array(PARTICLE_POOL_SIZE);
const pTy = new Float32Array(PARTICLE_POOL_SIZE);
const pDelay = new Float32Array(PARTICLE_POOL_SIZE);
const pLife = new Float32Array(PARTICLE_POOL_SIZE);
const pMaxLife = new Float32Array(PARTICLE_POOL_SIZE);
const pGravity = new Float32Array(PARTICLE_POOL_SIZE);

// Fast indexed color table so render loop avoids string allocations & batches fillStyle changes
const paletteList = [];
const paletteMap = new Map();
function internColor(hex) {
  const key = hex || '#ffffff';
  let idx = paletteMap.get(key);
  if (idx !== undefined) return idx;
  if (paletteList.length >= 254) return 0;
  idx = paletteList.length;
  paletteList.push(key);
  paletteMap.set(key, idx);
  return idx;
}

const floatingTexts = new Array(TEXT_POOL_SIZE);

let initialized = false;
let particleCursor = 0;
let textCursor = 0;
let rngState = 0x5f3759df;

// Deterministic fast xorshift32 strictly for cosmetic VFX scatter
function nextRand() {
  let x = rngState | 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  rngState = x;
  return (x >>> 0) / 4294967296;
}

export function initParticlePool() {
  if (initialized) {
    clearParticles();
    return;
  }
  internColor('#ffffff');
  internColor(PALETTE.manaWhite);
  internColor(PALETTE.manaBlack);

  for (let i = 0; i < TEXT_POOL_SIZE; i++) {
    floatingTexts[i] = {
      active: 0,
      x: 0,
      y: 0,
      vy: -18,
      life: 0,
      maxLife: 0.9,
      text: '',
      color: '#ffffff'
    };
  }
  initialized = true;
}

export function clearParticles() {
  pActive.fill(0);
  if (!initialized) return;
  for (let i = 0; i < TEXT_POOL_SIZE; i++) floatingTexts[i].active = 0;
}

function acquireIdx() {
  if (!initialized) initParticlePool();
  for (let n = 0; n < PARTICLE_POOL_SIZE; n++) {
    const idx = (particleCursor + n) % PARTICLE_POOL_SIZE;
    if (pActive[idx] === 0) {
      particleCursor = (idx + 1) % PARTICLE_POOL_SIZE;
      return idx;
    }
  }
  const idx = particleCursor;
  particleCursor = (idx + 1) % PARTICLE_POOL_SIZE;
  return idx;
}

export function getAltarTargetX(manaAmount) {
  const seg = Math.max(0, Math.min(MAX_MANA - 1, (manaAmount | 0) - 1));
  return (28 + seg * 15 + 6) | 0;
}

export function getAltarTargetY(color) {
  const isBottom = (color === 'w') !== isVfxFlipped();
  return isBottom ? 264 : 24;
}

/**
 * Spawns a crisp radial pixel burst at (x, y). Zero heap allocation!
 */
export function spawnBurst(x, y, count = 16, color = '#ffe066', speed = 64, life = 0.35, additive = 1, gravity = 0) {
  const n = Math.min(count | 0, 140);
  const cIdx = internColor(color);
  for (let i = 0; i < n; i++) {
    const idx = acquireIdx();
    const angle = (i / Math.max(1, n)) * Math.PI * 2 + (nextRand() - 0.5) * 0.45;
    const spd = speed * (0.45 + nextRand() * 0.75);
    pActive[idx] = 1;
    pKind[idx] = gravity !== 0 ? KIND_GRAVITY : KIND_BURST;
    pX[idx] = x;
    pY[idx] = y;
    pVx[idx] = Math.cos(angle) * spd;
    pVy[idx] = Math.sin(angle) * spd - (gravity > 0 ? 18 : 0);
    pTx[idx] = x;
    pTy[idx] = y;
    pDelay[idx] = 0;
    pLife[idx] = 0;
    pMaxLife[idx] = life * (0.7 + nextRand() * 0.5);
    pSize[idx] = nextRand() > 0.62 ? 2 : 1;
    pColorIdx[idx] = cIdx;
    pManaColorIdx[idx] = cIdx;
    pAdditive[idx] = additive ? 1 : 0;
    pCurveSign[idx] = 1;
    pGravity[idx] = gravity;
  }
}

/**
 * Spawns a perfect geometric expanding ring of glowing pixels (shockwave sparkle!).
 */
export function spawnRingBurst(cx, cy, count = 24, color = '#fde047', speed = 82, life = 0.42) {
  const n = Math.min(count | 0, 96);
  const cIdx = internColor(color);
  for (let i = 0; i < n; i++) {
    const idx = acquireIdx();
    const angle = (i / Math.max(1, n)) * Math.PI * 2;
    pActive[idx] = 1;
    pKind[idx] = KIND_BURST;
    pX[idx] = cx;
    pY[idx] = cy;
    pVx[idx] = Math.cos(angle) * speed;
    pVy[idx] = Math.sin(angle) * speed;
    pTx[idx] = cx;
    pTy[idx] = cy;
    pDelay[idx] = 0;
    pLife[idx] = 0;
    pMaxLife[idx] = life;
    pSize[idx] = (i & 1) ? 2 : 1;
    pColorIdx[idx] = cIdx;
    pManaColorIdx[idx] = cIdx;
    pAdditive[idx] = 1;
    pCurveSign[idx] = 1;
    pGravity[idx] = 0;
  }
}

/**
 * Spawns inward-spiraling charge sparks converging onto (cx, cy)!
 */
export function spawnVortex(cx, cy, count = 20, color = '#38bdf8', radius = 26, life = 0.36) {
  const n = Math.min(count | 0, 96);
  const cIdx = internColor(color);
  for (let i = 0; i < n; i++) {
    const idx = acquireIdx();
    const angle = (i / Math.max(1, n)) * Math.PI * 2 + nextRand() * 0.5;
    const r = radius * (0.65 + nextRand() * 0.55);
    pActive[idx] = 1;
    pKind[idx] = KIND_VORTEX;
    pX[idx] = cx + Math.cos(angle) * r;
    pY[idx] = cy + Math.sin(angle) * r;
    pVx[idx] = 0;
    pVy[idx] = 0;
    pTx[idx] = cx;
    pTy[idx] = cy;
    pDelay[idx] = 0;
    pLife[idx] = 0;
    pMaxLife[idx] = life * (0.75 + nextRand() * 0.35);
    pSize[idx] = nextRand() > 0.65 ? 2 : 1;
    pColorIdx[idx] = cIdx;
    pManaColorIdx[idx] = cIdx;
    pAdditive[idx] = 1;
    pCurveSign[idx] = (i & 1) ? 1 : -1;
    pGravity[idx] = 0;
  }
}

/**
 * Spawns a comet stream of glowing orbs curving from (x0, y0) into (tx, ty) (e.g. Mana Siphon!).
 */
export function spawnHomingStream(x0, y0, tx, ty, count = 18, color = '#fde047') {
  const n = Math.min(count | 0, 64);
  const cIdx = internColor(color);
  for (let i = 0; i < n; i++) {
    const idx = acquireIdx();
    const ang = nextRand() * Math.PI * 2;
    pActive[idx] = 1;
    pKind[idx] = KIND_HARVEST;
    pX[idx] = x0 + (nextRand() - 0.5) * 6;
    pY[idx] = y0 + (nextRand() - 0.5) * 6;
    pVx[idx] = Math.cos(ang) * 32;
    pVy[idx] = Math.sin(ang) * 32;
    pTx[idx] = tx + (nextRand() - 0.5) * 8;
    pTy[idx] = ty + (nextRand() - 0.5) * 4;
    pDelay[idx] = 0.04 + i * 0.014;
    pLife[idx] = 0;
    pMaxLife[idx] = 0.85 + nextRand() * 0.25;
    pSize[idx] = 2;
    pColorIdx[idx] = cIdx;
    pManaColorIdx[idx] = cIdx;
    pAdditive[idx] = 1;
    pCurveSign[idx] = (i & 1) ? 1 : -1;
    pGravity[idx] = 0;
  }
}

/**
 * Spawns a short floating pixel text popup (e.g. "+5 MANA", "SEALED!", "BLOCKED!").
 */
export function spawnFloatingText(x, y, text, color = '#ffe066', duration = 1.0) {
  if (!initialized) initParticlePool();
  const slot = floatingTexts[textCursor];
  textCursor = (textCursor + 1) % TEXT_POOL_SIZE;
  slot.active = 1;
  slot.x = Math.max(26, Math.min(GRID.VIRTUAL_W - 26, Math.round(x)));
  slot.y = Math.max(14, Math.min(GRID.VIRTUAL_H - 14, Math.round(y)));
  slot.vy = -18;
  slot.life = 0;
  slot.maxLife = duration;
  slot.text = text;
  slot.color = color;
}

/**
 * Pixel-Dissolve Blood Harvest:
 * Reads real sprite pixels via `getPiecePixels(type, color)`, shatters the piece
 * into individual colored pixels, then curves them into the victim owner's Mana Altar!
 */
export function spawnPixelDissolve(sq, type, color, harvestedMana = 0, currentOwnerMana = 0, tetherBlocked = false) {
  const spritePixels = getPiecePixels(type, color);
  if (!spritePixels || spritePixels.length === 0) return;

  const tileX = sqOriginX(sq);
  const tileY = sqOriginY(sq);
  const baseX = (tileX + ((GRID.TILE_SIZE - GRID.SPRITE_W) >> 1)) | 0;
  const baseY = (tileY + 3) | 0;
  const cx = baseX + (GRID.SPRITE_W >> 1);
  const cy = baseY + (GRID.SPRITE_H >> 1);

  const altarX = getAltarTargetX(currentOwnerMana);
  const altarY = getAltarTargetY(color);
  const manaHex = color === 'w' ? PALETTE.manaWhite : PALETTE.manaBlack;
  const manaCIdx = internColor(manaHex);
  const tetherCIdx = internColor('#c026d3');

  const stride = spritePixels.length > 100 ? 2 : 1;

  for (let i = 0; i < spritePixels.length; i += stride) {
    const sp = spritePixels[i];
    const idx = acquireIdx();
    const px = baseX + sp.x;
    const py = baseY + sp.y;

    const dx = px - cx;
    const dy = py - cy;
    const dist = Math.hypot(dx, dy) || 1;
    const burstSpd = 28 + nextRand() * 48;

    pActive[idx] = 1;
    pX[idx] = px;
    pY[idx] = py;
    pVx[idx] = (dx / dist) * burstSpd + (nextRand() - 0.5) * 18;
    pVy[idx] = (dy / dist) * burstSpd - 14 + (nextRand() - 0.5) * 16;
    pSize[idx] = 1;
    pColorIdx[idx] = internColor(sp.color);
    pManaColorIdx[idx] = manaCIdx;
    pLife[idx] = 0;

    if (harvestedMana > 0) {
      pKind[idx] = KIND_HARVEST;
      pTx[idx] = altarX + Math.round((nextRand() - 0.5) * 10);
      pTy[idx] = altarY + Math.round((nextRand() - 0.5) * 4);
      pDelay[idx] = 0.08 + nextRand() * 0.14;
      pMaxLife[idx] = 0.74 + nextRand() * 0.28;
      pAdditive[idx] = 0;
      pCurveSign[idx] = (i & 1) ? 1 : -1;
      pGravity[idx] = 0;
    } else {
      pKind[idx] = KIND_GRAVITY;
      pTx[idx] = px;
      pTy[idx] = py;
      pDelay[idx] = 0;
      pMaxLife[idx] = 0.44 + nextRand() * 0.24;
      pAdditive[idx] = 0;
      pCurveSign[idx] = 1;
      pGravity[idx] = 135;
      if (tetherBlocked && (i & 1)) pColorIdx[idx] = tetherCIdx;
    }
  }

  if (harvestedMana > 0) {
    spawnFloatingText(cx, tileY + 2, `+${harvestedMana} MANA`, manaHex, 0.98);
  } else if (tetherBlocked) {
    spawnFloatingText(cx, tileY + 2, '0 MANA', '#e879f9', 0.98);
  }
}

export function updateParticles(dt) {
  if (!initialized) return;

  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
    if (pActive[i] === 0) continue;

    const nextLife = pLife[i] + dt;
    if (nextLife >= pMaxLife[i]) {
      pActive[i] = 0;
      continue;
    }
    pLife[i] = nextLife;
    const kind = pKind[i];

    if (kind === KIND_HARVEST) {
      if (nextLife < pDelay[i]) {
        pX[i] += pVx[i] * dt;
        pY[i] += pVy[i] * dt;
        pVx[i] *= 0.92;
        pVy[i] *= 0.92;
      } else {
        pAdditive[i] = 1;
        const dx = pTx[i] - pX[i];
        const dy = pTy[i] - pY[i];
        const dist = Math.hypot(dx, dy);
        if (dist < 4.5) {
          pActive[i] = 0;
          continue;
        }
        const nx = dx / dist;
        const ny = dy / dist;
        const swirl = Math.min(1, dist / 90) * 65 * pCurveSign[i];
        const accel = 540 + (nextLife - pDelay[i]) * 420;

        let vx = pVx[i] + (nx * accel - ny * swirl) * dt;
        let vy = pVy[i] + (ny * accel + nx * swirl) * dt;
        const speed = Math.hypot(vx, vy);
        if (speed > 280) {
          const s = 280 / speed;
          vx *= s;
          vy *= s;
        }
        pVx[i] = vx * 0.9 + nx * speed * 0.1;
        pVy[i] = vy * 0.9 + ny * speed * 0.1;
        pX[i] += pVx[i] * dt;
        pY[i] += pVy[i] * dt;
      }
    } else if (kind === KIND_VORTEX) {
      const dx = pTx[i] - pX[i];
      const dy = pTy[i] - pY[i];
      const dist = Math.hypot(dx, dy);
      if (dist < 2.2) {
        pActive[i] = 0;
        continue;
      }
      const nx = dx / dist;
      const ny = dy / dist;
      const pull = 125 + (nextLife / pMaxLife[i]) * 140;
      const tangent = 85 * pCurveSign[i];
      pX[i] += (nx * pull - ny * tangent) * dt;
      pY[i] += (ny * pull + nx * tangent) * dt;
    } else if (kind === KIND_GRAVITY) {
      pVy[i] += pGravity[i] * dt;
      pX[i] += pVx[i] * dt;
      pY[i] += pVy[i] * dt;
      pVx[i] *= 0.96;
    } else {
      pX[i] += pVx[i] * dt;
      pY[i] += pVy[i] * dt;
      pVx[i] *= 0.91;
      pVy[i] *= 0.91;
    }
  }

  for (let i = 0; i < TEXT_POOL_SIZE; i++) {
    const ft = floatingTexts[i];
    if (ft.active === 0) continue;
    ft.life += dt;
    if (ft.life >= ft.maxLife) {
      ft.active = 0;
      continue;
    }
    ft.y += ft.vy * dt;
    ft.vy *= 0.92;
  }
}

export function renderParticles(ctx) {
  if (!initialized) return;

  // Pass 1: Standard opaque sprite pixels & gravity embers (skip redundant fillStyle calls)
  let lastCol = -1;
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
    if (pActive[i] === 0 || pAdditive[i] === 1) continue;
    const remain = 1 - pLife[i] / pMaxLife[i];
    if (remain < 0.22 && (((pLife[i] * 30) | 0) & 1)) continue;

    const cIdx = pColorIdx[i];
    if (cIdx !== lastCol) {
      ctx.fillStyle = paletteList[cIdx];
      lastCol = cIdx;
    }
    const sz = pSize[i];
    ctx.fillRect((pX[i] + 0.5) | 0, (pY[i] + 0.5) | 0, sz, sz);
  }

  // Pass 2: Additive glowing sparks, vortex charge rays & homing Mana orbs
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  lastCol = -1;
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
    if (pActive[i] === 0 || pAdditive[i] === 0) continue;
    const ix = (pX[i] + 0.5) | 0;
    const iy = (pY[i] + 0.5) | 0;

    if (pKind[i] === KIND_HARVEST) {
      const mIdx = pManaColorIdx[i];
      if (mIdx !== lastCol) {
        ctx.fillStyle = paletteList[mIdx];
        lastCol = mIdx;
      }
      ctx.fillRect(ix, iy, 2, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ix, iy, 1, 1);
      lastCol = 0;
    } else {
      const remain = 1 - pLife[i] / pMaxLife[i];
      if (remain < 0.18 && (((pLife[i] * 30) | 0) & 1)) continue;
      const cIdx = pColorIdx[i];
      if (cIdx !== lastCol) {
        ctx.fillStyle = paletteList[cIdx];
        lastCol = cIdx;
      }
      const sz = pSize[i];
      ctx.fillRect(ix, iy, sz, sz);
    }
  }
  ctx.restore();

  // Pass 3: Crisp floating pixel texts on top
  for (let i = 0; i < TEXT_POOL_SIZE; i++) {
    const ft = floatingTexts[i];
    if (ft.active === 0) continue;
    const remain = 1 - ft.life / ft.maxLife;
    if (remain < 0.18 && (((ft.life * 26) | 0) & 1)) continue;
    drawPixelText(ctx, ft.text, ft.x, ft.y, ft.color, '#0b0812', 'center');
  }
}
