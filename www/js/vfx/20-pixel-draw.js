import { GRID } from '../core/01-config.js';

// 4x4 Ordered Bayer Dithering Matrix (values 0..15)
const BAYER_4X4 = [
   0,  8,  2, 10,
  12,  4, 14,  6,
   3, 11,  1,  9,
  15,  7, 13,  5
];

// Pre-allocated waypoint buffers for jagged lightning (zero per-frame allocation)
const MAX_BOLT_PTS = 24;
const boltX = new Int16Array(MAX_BOLT_PTS);
const boltY = new Int16Array(MAX_BOLT_PTS);

// Compact 3x5 procedural pixel font for crisp indie floating texts
const PIXEL_FONT = {
  A: ['010', '101', '111', '101', '101'],
  B: ['110', '101', '110', '101', '110'],
  C: ['011', '100', '100', '100', '011'],
  D: ['110', '101', '101', '101', '110'],
  E: ['111', '100', '110', '100', '111'],
  F: ['111', '100', '110', '100', '100'],
  G: ['011', '100', '101', '101', '011'],
  H: ['101', '101', '111', '101', '101'],
  I: ['111', '010', '010', '010', '111'],
  J: ['001', '001', '001', '101', '010'],
  K: ['101', '101', '110', '101', '101'],
  L: ['100', '100', '100', '100', '111'],
  M: ['101', '111', '111', '101', '101'],
  N: ['110', '101', '101', '101', '101'],
  O: ['010', '101', '101', '101', '010'],
  P: ['110', '101', '110', '100', '100'],
  Q: ['010', '101', '101', '111', '011'],
  R: ['110', '101', '110', '101', '101'],
  S: ['011', '100', '010', '001', '110'],
  T: ['111', '010', '010', '010', '010'],
  U: ['101', '101', '101', '101', '111'],
  V: ['101', '101', '101', '101', '010'],
  W: ['101', '101', '111', '111', '101'],
  X: ['101', '101', '010', '101', '101'],
  Y: ['101', '101', '010', '010', '010'],
  Z: ['111', '001', '010', '100', '111'],
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['110', '001', '010', '100', '111'],
  '3': ['110', '001', '010', '001', '110'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '110', '001', '110'],
  '6': ['011', '100', '111', '101', '111'],
  '7': ['111', '001', '010', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '110'],
  '+': ['000', '010', '111', '010', '000'],
  '-': ['000', '000', '111', '000', '000'],
  '!': ['010', '010', '010', '000', '010'],
  ':': ['000', '010', '000', '010', '000'],
  '/': ['001', '001', '010', '100', '100'],
  ' ': ['000', '000', '000', '000', '000']
};

let vfxFlipped = false;

export function setVfxFlipped(flag) {
  vfxFlipped = Boolean(flag);
}

export function isVfxFlipped() {
  return vfxFlipped;
}

export function sqCenterX(sq) {
  const vsq = vfxFlipped ? (63 - sq) : sq;
  return (GRID.OFFSET_X + (vsq % 8) * GRID.TILE_SIZE + (GRID.TILE_SIZE >> 1)) | 0;
}

export function sqCenterY(sq) {
  const vsq = vfxFlipped ? (63 - sq) : sq;
  return (GRID.OFFSET_Y + ((vsq / 8) | 0) * GRID.TILE_SIZE + (GRID.TILE_SIZE >> 1)) | 0;
}

export function sqOriginX(sq) {
  const vsq = vfxFlipped ? (63 - sq) : sq;
  return (GRID.OFFSET_X + (vsq % 8) * GRID.TILE_SIZE) | 0;
}

export function sqOriginY(sq) {
  const vsq = vfxFlipped ? (63 - sq) : sq;
  return (GRID.OFFSET_Y + ((vsq / 8) | 0) * GRID.TILE_SIZE) | 0;
}

// Fast deterministic hash for seeded jagged lightning (returns -1..1)
function hashSigned(seed) {
  let h = (seed * 374761393) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  h = (h ^ (h >> 16)) & 255;
  return (h / 127.5) - 1;
}

/**
 * Pure integer Bresenham line rasterizer.
 * Optional 16-bit `dashMask` enables animated marching pixel beams/chains.
 */
export function drawPixelLine(ctx, x0, y0, x1, y1, color, thickness = 1, dashMask = 0xFFFF) {
  let ix0 = Math.round(x0) | 0;
  let iy0 = Math.round(y0) | 0;
  const ix1 = Math.round(x1) | 0;
  const iy1 = Math.round(y1) | 0;

  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;

  const size = thickness > 1 ? (thickness | 0) : 1;
  const half = size >> 1;
  let step = 0;

  ctx.fillStyle = color;
  while (true) {
    if (dashMask === 0xFFFF || ((dashMask >> (step & 15)) & 1)) {
      ctx.fillRect(ix0 - half, iy0 - half, size, size);
    }
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = err << 1;
    if (e2 > -dy) {
      err -= dy;
      ix0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      iy0 += sy;
    }
    step++;
  }
}

/**
 * Pure integer Midpoint Circle algorithm (8-way symmetry).
 * Supports crisp 1px hollow rings or filled pixel disks.
 */
export function drawPixelCircle(ctx, cx, cy, radius, color, filled = false) {
  const icx = Math.round(cx) | 0;
  const icy = Math.round(cy) | 0;
  const r = Math.round(radius) | 0;
  if (r <= 0) {
    ctx.fillStyle = color;
    ctx.fillRect(icx, icy, 1, 1);
    return;
  }

  let x = r;
  let y = 0;
  let err = 1 - r;

  ctx.fillStyle = color;

  while (x >= y) {
    if (filled) {
      ctx.fillRect(icx - x, icy + y, (x << 1) + 1, 1);
      ctx.fillRect(icx - x, icy - y, (x << 1) + 1, 1);
      ctx.fillRect(icx - y, icy + x, (y << 1) + 1, 1);
      ctx.fillRect(icx - y, icy - x, (y << 1) + 1, 1);
    } else {
      ctx.fillRect(icx + x, icy + y, 1, 1);
      ctx.fillRect(icx + y, icy + x, 1, 1);
      ctx.fillRect(icx - y, icy + x, 1, 1);
      ctx.fillRect(icx - x, icy + y, 1, 1);
      ctx.fillRect(icx - x, icy - y, 1, 1);
      ctx.fillRect(icx - y, icy - x, 1, 1);
      ctx.fillRect(icx + y, icy - x, 1, 1);
      ctx.fillRect(icx + x, icy - y, 1, 1);
    }

    y++;
    if (err < 0) {
      err += (y << 1) + 1;
    } else {
      x--;
      err += ((y - x) << 1) + 1;
    }
  }
}

/**
 * Ordered 4x4 Bayer Dithering rectangle fill (pure integer pixel art).
 * `density`: 0..1 coverage; `phaseX`/`phaseY` shift pattern for subtle shimmer.
 */
export function drawDitherRect(ctx, x, y, w, h, color, density = 0.5, phaseX = 0, phaseY = 0) {
  const ix = Math.round(x) | 0;
  const iy = Math.round(y) | 0;
  const iw = Math.round(w) | 0;
  const ih = Math.round(h) | 0;
  if (iw <= 0 || ih <= 0 || density <= 0) return;

  const threshold = Math.round(Math.max(0, Math.min(1, density)) * 16);
  if (threshold <= 0) return;

  ctx.fillStyle = color;
  if (threshold >= 16) {
    ctx.fillRect(ix, iy, iw, ih);
    return;
  }

  const pxOff = phaseX | 0;
  const pyOff = phaseY | 0;

  for (let row = 0; row < ih; row++) {
    const by = ((iy + row + pyOff) & 3) << 2;
    const py = iy + row;
    for (let col = 0; col < iw; col++) {
      const bx = (ix + col + pxOff) & 3;
      if (BAYER_4X4[by | bx] < threshold) {
        ctx.fillRect(ix + col, py, 1, 1);
      }
    }
  }
}

/**
 * Procedural jagged pixel lightning bolt between (x0,y0) and (x1,y1).
 * Uses pre-allocated Int16Array buffers (zero allocation per frame).
 */
export function drawPixelLightning(
  ctx,
  x0,
  y0,
  x1,
  y1,
  color = '#38bdf8',
  coreColor = '#ffffff',
  seed = 1,
  jaggedness = 6,
  segments = 6
) {
  const segs = Math.max(2, Math.min(MAX_BOLT_PTS - 1, segments | 0));
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    let px = x0 + dx * t;
    let py = y0 + dy * t;
    if (i > 0 && i < segs) {
      const env = Math.sin(t * Math.PI);
      const jitter = hashSigned(seed * 31 + i * 17) * jaggedness * env;
      px += nx * jitter;
      py += ny * jitter;
    }
    boltX[i] = Math.round(px);
    boltY[i] = Math.round(py);
  }

  // Outer additive glow pass (2px)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < segs; i++) {
    drawPixelLine(ctx, boltX[i], boltY[i], boltX[i + 1], boltY[i + 1], color, 2);
  }
  ctx.restore();

  // Sharp 1px hot core pass
  for (let i = 0; i < segs; i++) {
    drawPixelLine(ctx, boltX[i], boltY[i], boltX[i + 1], boltY[i + 1], coreColor, 1);
  }
}

/**
 * Crisp 3x5 procedural pixel text with 1px dark outline (zero blur).
 */
export function drawPixelText(ctx, text, x, y, color = '#ffffff', outlineColor = '#0b0812', align = 'center') {
  if (!text) return;
  const str = text.toUpperCase();
  const totalW = str.length * 4 - 1;
  let startX = Math.round(x) | 0;
  if (align === 'center') startX = (startX - (totalW >> 1)) | 0;
  else if (align === 'right') startX = (startX - totalW) | 0;
  const startY = Math.round(y) | 0;

  // Outline pass (4 cardinal directions)
  if (outlineColor) {
    ctx.fillStyle = outlineColor;
    let cx = startX;
    for (let i = 0; i < str.length; i++) {
      const glyph = PIXEL_FONT[str[i]];
      if (glyph) {
        for (let r = 0; r < 5; r++) {
          const line = glyph[r];
          for (let c = 0; c < 3; c++) {
            if (line[c] === '1') {
              const px = cx + c;
              const py = startY + r;
              ctx.fillRect(px - 1, py, 1, 1);
              ctx.fillRect(px + 1, py, 1, 1);
              ctx.fillRect(px, py - 1, 1, 1);
              ctx.fillRect(px, py + 1, 1, 1);
            }
          }
        }
      }
      cx += 4;
    }
  }

  // Foreground pixel glyph pass
  ctx.fillStyle = color;
  let cx = startX;
  for (let i = 0; i < str.length; i++) {
    const glyph = PIXEL_FONT[str[i]];
    if (glyph) {
      for (let r = 0; r < 5; r++) {
        const line = glyph[r];
        for (let c = 0; c < 3; c++) {
          if (line[c] === '1') {
            ctx.fillRect(cx + c, startY + r, 1, 1);
          }
        }
      }
    }
    cx += 4;
  }
}

/**
 * Super-Move Dramatic Dimming Veil: darkens the board during Major Ritual / Surge
 * climax so additive spells pop like a 16-bit JRPG super attack (1 fillRect!).
 */
export function drawSuperVeil(ctx, alpha = 0.45) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.fillStyle = `rgba(6, 4, 14, ${Math.min(0.75, alpha).toFixed(2)})`;
  ctx.fillRect(GRID.OFFSET_X, GRID.OFFSET_Y, GRID.BOARD_SIZE * GRID.TILE_SIZE, GRID.BOARD_SIZE * GRID.TILE_SIZE);
  ctx.restore();
}

/**
 * Anime-style converging energy charge rays around (cx, cy).
 */
export function drawChargeRays(ctx, cx, cy, count = 8, innerR = 4, outerR = 24, rot = 0, color = '#7dd3fc') {
  for (let i = 0; i < count; i++) {
    const a = rot + (i / count) * Math.PI * 2;
    const x0 = Math.round(cx + Math.cos(a) * innerR);
    const y0 = Math.round(cy + Math.sin(a) * innerR);
    const x1 = Math.round(cx + Math.cos(a) * outerR);
    const y1 = Math.round(cy + Math.sin(a) * outerR);
    drawPixelLine(ctx, x0, y0, x1, y1, color, 1);
  }
}

/**
 * Orbiting 3x3 pixel diamond sigil glyphs circling a caster or target!
 */
export function drawOrbitGlyphs(ctx, cx, cy, r, count = 4, angle = 0, color = '#fde047') {
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const a = angle + (i / count) * Math.PI * 2;
    const gx = Math.round(cx + Math.cos(a) * r);
    const gy = Math.round(cy + Math.sin(a) * r);
    ctx.fillRect(gx, gy - 1, 1, 3);
    ctx.fillRect(gx - 1, gy, 3, 1);
  }
}

/**
 * Crisp 4-point star flare (classic 16-bit anime glint!).
 */
export function drawStarFlare(ctx, cx, cy, armLen = 9, color = '#ffffff', coreColor = '#fde047') {
  const x = Math.round(cx) | 0;
  const y = Math.round(cy) | 0;
  const len = Math.max(2, Math.round(armLen));
  ctx.fillStyle = coreColor;
  ctx.fillRect(x - len, y, len * 2 + 1, 1);
  ctx.fillRect(x, y - len, 1, len * 2 + 1);
  ctx.fillStyle = color;
  const half = Math.max(1, len >> 1);
  ctx.fillRect(x - half, y, half * 2 + 1, 1);
  ctx.fillRect(x, y - half, 1, half * 2 + 1);
  ctx.fillRect(x - 1, y - 1, 3, 3);
}
