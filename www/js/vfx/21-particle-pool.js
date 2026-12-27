import { GRID, MAX_MANA, PALETTE } from '../core/01-config.js';
import { getPiecePixels } from '../render/12-pixel-sprites.js';
import { drawPixelText, isVfxFlipped, sqOriginX, sqOriginY } from './20-pixel-draw.js';

export const PARTICLE_POOL_SIZE = 640;
export const TEXT_POOL_SIZE = 24;

// Particle kinds
const KIND_BURST = 0;
const KIND_HARVEST = 1;
const KIND_GRAVITY = 2;

const particles = new Array(PARTICLE_POOL_SIZE);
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
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
    particles[i] = {
      active: 0,
      kind: KIND_BURST,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      tx: 0,
      ty: 0,
      delay: 0,
      life: 0,
      maxLife: 1,
      size: 1,
      color: '#ffffff',
      manaColor: '#5eead4',
      additive: 0,
      curveSign: 1,
      gravity: 0
    };
  }

  for (let i = 0; i < TEXT_POOL_SIZE; i++) {
    floatingTexts[i] = {
      active: 0,
      x: 0,
      y: 0,
      vy: -16,
      life: 0,
      maxLife: 0.9,
      text: '',
      color: '#ffffff'
    };
  }

  initialized = true;
}

export function clearParticles() {
  if (!initialized) return;
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) particles[i].active = 0;
  for (let i = 0; i < TEXT_POOL_SIZE; i++) floatingTexts[i].active = 0;
}

function acquireParticle() {
  if (!initialized) initParticlePool();
  for (let n = 0; n < PARTICLE_POOL_SIZE; n++) {
    const idx = (particleCursor + n) % PARTICLE_POOL_SIZE;
    if (particles[idx].active === 0) {
      particleCursor = (idx + 1) % PARTICLE_POOL_SIZE;
      return particles[idx];
    }
  }
  // Pool saturated: recycle oldest cursor slot cleanly (zero allocation!)
  const slot = particles[particleCursor];
  particleCursor = (particleCursor + 1) % PARTICLE_POOL_SIZE;
  return slot;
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
 * Spawns a crisp radial pixel burst at (x, y). Zero allocation!
 */
export function spawnBurst(x, y, count = 16, color = '#ffe066', speed = 64, life = 0.35, additive = 1, gravity = 0) {
  const n = Math.min(count | 0, 96);
  for (let i = 0; i < n; i++) {
    const p = acquireParticle();
    const angle = (i / Math.max(1, n)) * Math.PI * 2 + (nextRand() - 0.5) * 0.45;
    const spd = speed * (0.45 + nextRand() * 0.75);
    p.active = 1;
    p.kind = gravity > 0 ? KIND_GRAVITY : KIND_BURST;
    p.x = x;
    p.y = y;
    p.vx = Math.cos(angle) * spd;
    p.vy = Math.sin(angle) * spd - (gravity > 0 ? 18 : 0);
    p.tx = x;
    p.ty = y;
    p.delay = 0;
    p.life = 0;
    p.maxLife = life * (0.7 + nextRand() * 0.5);
    p.size = nextRand() > 0.65 ? 2 : 1;
    p.color = color;
    p.manaColor = color;
    p.additive = additive ? 1 : 0;
    p.curveSign = 1;
    p.gravity = gravity;
  }
}

/**
 * Spawns a short floating pixel text popup (e.g. "+5 MANA", "SEALED!", "BLOCKED!").
 */
export function spawnFloatingText(x, y, text, color = '#ffe066', duration = 0.9) {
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
 * If `harvestedMana <= 0` (e.g. Soul Tethered), pixels crumble into ash instead.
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

  // Stride cleanly so large pieces (Queen/King ~110px) stay around ~55-75 crisp particles
  const stride = spritePixels.length > 85 ? 2 : 1;

  for (let i = 0; i < spritePixels.length; i += stride) {
    const sp = spritePixels[i];
    const p = acquireParticle();
    const px = baseX + sp.x;
    const py = baseY + sp.y;

    const dx = px - cx;
    const dy = py - cy;
    const dist = Math.hypot(dx, dy) || 1;
    const burstSpd = 26 + nextRand() * 44;

    p.active = 1;
    p.x = px;
    p.y = py;
    p.vx = (dx / dist) * burstSpd + (nextRand() - 0.5) * 18;
    p.vy = (dy / dist) * burstSpd - 14 + (nextRand() - 0.5) * 16;
    p.size = 1;
    p.color = sp.color;
    p.manaColor = manaHex;
    p.life = 0;

    if (harvestedMana > 0) {
      p.kind = KIND_HARVEST;
      p.tx = altarX + Math.round((nextRand() - 0.5) * 10);
      p.ty = altarY + Math.round((nextRand() - 0.5) * 4);
      p.delay = 0.08 + nextRand() * 0.14;
      p.maxLife = 0.72 + nextRand() * 0.28;
      p.additive = 0;
      p.curveSign = (i & 1) ? 1 : -1;
      p.gravity = 0;
    } else {
      // Soul Tethered or cap reached: crumble down as dark embers
      p.kind = KIND_GRAVITY;
      p.tx = px;
      p.ty = py;
      p.delay = 0;
      p.maxLife = 0.42 + nextRand() * 0.24;
      p.additive = 0;
      p.curveSign = 1;
      p.gravity = 130;
      if (tetherBlocked && (i & 1)) p.color = '#c026d3';
    }
  }

  // Crisp floating popup over the dissolved piece
  if (harvestedMana > 0) {
    spawnFloatingText(cx, tileY + 2, `+${harvestedMana} MANA`, manaHex, 0.95);
  } else if (tetherBlocked) {
    spawnFloatingText(cx, tileY + 2, '0 MANA', '#e879f9', 0.95);
  }
}

export function updateParticles(dt) {
  if (!initialized) return;

  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
    const p = particles[i];
    if (p.active === 0) continue;

    p.life += dt;
    if (p.life >= p.maxLife) {
      p.active = 0;
      continue;
    }

    if (p.kind === KIND_HARVEST) {
      if (p.life < p.delay) {
        // Phase 1: Shatter outward with quick drag
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.92;
        p.vy *= 0.92;
      } else {
        // Phase 2: Curved homing pull into Mana Altar
        p.additive = 1;
        const dx = p.tx - p.x;
        const dy = p.ty - p.y;
        const dist = Math.hypot(dx, dy);

        if (dist < 4.5) {
          // Arrived at Altar! Turn into tiny altar impact glint
          p.active = 0;
          continue;
        }

        const nx = dx / dist;
        const ny = dy / dist;
        // Swirl perpendicular component fades as particle nears altar
        const swirl = Math.min(1, dist / 90) * 65 * p.curveSign;
        const accel = 520 + (p.life - p.delay) * 420;

        p.vx += (nx * accel - ny * swirl) * dt;
        p.vy += (ny * accel + nx * swirl) * dt;

        // Dampen perpendicular overshoot so homing locks onto altar smoothly
        const speed = Math.hypot(p.vx, p.vy);
        const maxSpd = 270;
        if (speed > maxSpd) {
          const s = maxSpd / speed;
          p.vx *= s;
          p.vy *= s;
        }
        p.vx = p.vx * 0.9 + nx * speed * 0.1;
        p.vy = p.vy * 0.9 + ny * speed * 0.1;

        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
    } else if (p.kind === KIND_GRAVITY) {
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
    } else {
      // KIND_BURST
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.91;
      p.vy *= 0.91;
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

  // Pass 1: Standard opaque sprite pixels & gravity embers
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
    const p = particles[i];
    if (p.active === 0 || p.additive === 1) continue;
    // Blink out on final 20% of life for authentic retro fade (no alpha spam)
    const remain = 1 - p.life / p.maxLife;
    if (remain < 0.22 && (((p.life * 30) | 0) & 1)) continue;

    ctx.fillStyle = p.color;
    ctx.fillRect(Math.round(p.x) | 0, Math.round(p.y) | 0, p.size, p.size);
  }

  // Pass 2: Additive glowing sparks & homing Mana orbs (single composite switch!)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
    const p = particles[i];
    if (p.active === 0 || p.additive === 0) continue;

    const ix = Math.round(p.x) | 0;
    const iy = Math.round(p.y) | 0;
    if (p.kind === KIND_HARVEST) {
      ctx.fillStyle = p.manaColor;
      ctx.fillRect(ix, iy, 2, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ix, iy, 1, 1);
    } else {
      const remain = 1 - p.life / p.maxLife;
      if (remain < 0.2 && (((p.life * 30) | 0) & 1)) continue;
      ctx.fillStyle = p.color;
      ctx.fillRect(ix, iy, p.size, p.size);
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
