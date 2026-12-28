import { GRID, PALETTE } from '../core/01-config.js';

// Matriks 16x18 piksel tiap bidak:
// '.' = transparan, '1' = shadow, '2' = mid, '3' = highlight, '4' = accent
const PIECE_PATTERNS = {
  "p": [
    "................",
    "................",
    "................",
    "......332.......",
    ".....33221......",
    ".....32221......",
    "......221.......",
    ".....32221......",
    "......221.......",
    ".....32221......",
    ".....32221......",
    "....3322211.....",
    "....3222211.....",
    "...332222211....",
    "...322222211....",
    "..33222222211...",
    "..11111111111...",
    "................"
  ],
  "r": [
    "................",
    "................",
    "...32.322.21....",
    "...32.322.21....",
    "...332222211....",
    "....3222221.....",
    "....3244221.....",
    "....3222221.....",
    "....3222221.....",
    "....3222221.....",
    "....3222221.....",
    "....3222221.....",
    "...332222211....",
    "...322222211....",
    "..33222222211...",
    "..32222222211...",
    "..11111111111...",
    "................"
  ],
  "n": [
    "................",
    "......32........",
    ".....3321.......",
    "....332421......",
    "...33222221.....",
    "..332222221.....",
    "..3221.3221.....",
    ".......3221.....",
    "......33221.....",
    ".....332221.....",
    ".....322221.....",
    "....33222211....",
    "....32222211....",
    "...3322222211...",
    "...3222222211...",
    "..332222222211..",
    "..111111111111..",
    "................"
  ],
  "b": [
    "................",
    ".......4........",
    "......342.......",
    ".....33221......",
    "....3324221.....",
    "....3224221.....",
    "....3222221.....",
    ".....32221......",
    "....3344411.....",
    ".....32221......",
    ".....32221......",
    "....3322211.....",
    "....3222211.....",
    "...332222211....",
    "...322222211....",
    "..33222222211...",
    "..11111111111...",
    "................"
  ],
  "q": [
    "................",
    "..4....44....4..",
    "..32..3221..21..",
    "...32.3221.21...",
    "...3223222211...",
    "....32422421....",
    "....33222211....",
    ".....322221.....",
    ".....324421.....",
    ".....322221.....",
    "....33222211....",
    "....32222211....",
    "...3322222211...",
    "...3222222211...",
    "..332222222211..",
    "..322222222211..",
    "..111111111111..",
    "................"
  ],
  "k": [
    "................",
    ".......44.......",
    ".....444444.....",
    ".......44.......",
    "....33244211....",
    "...3322222211...",
    "...3224444211...",
    "....32222221....",
    ".....322221.....",
    "....33244211....",
    "....32222211....",
    "....32222211....",
    "...3322222211...",
    "...3222222211...",
    "..332222222211..",
    "..322222222211..",
    "..111111111111..",
    "................"
  ]
};

const spriteCache = {};
const pixelDataCache = {};
const accentPixelCache = {};

function buildPieceCanvas(type, color) {
  const pattern = PIECE_PATTERNS[type];
  const pal = color === 'w' ? PALETTE.whitePiece : PALETTE.blackPiece;
  const colorMap = { '1': pal.dark, '2': pal.mid, '3': pal.light, '4': pal.accent };

  const c = document.createElement('canvas');
  c.width = GRID.SPRITE_W;
  c.height = GRID.SPRITE_H;
  const sctx = c.getContext('2d');
  sctx.imageSmoothingEnabled = false;

  const pixels = [];
  const accents = [];

  // Pass 1: Auto-outline gelap (4 arah)
  sctx.fillStyle = PALETTE.outline;
  for (let y = 0; y < GRID.SPRITE_H; y++) {
    for (let x = 0; x < GRID.SPRITE_W; x++) {
      if (pattern[y][x] !== '.') continue;
      const hasNeighbor =
        (y > 0 && pattern[y - 1][x] !== '.') ||
        (y < GRID.SPRITE_H - 1 && pattern[y + 1][x] !== '.') ||
        (x > 0 && pattern[y][x - 1] !== '.') ||
        (x < GRID.SPRITE_W - 1 && pattern[y][x + 1] !== '.');
      if (hasNeighbor) sctx.fillRect(x, y, 1, 1);
    }
  }

  // Pass 2: Isi warna sprite + simpan daftar piksel untuk efek pecah Blood Harvest & Living Accent Gems
  for (let y = 0; y < GRID.SPRITE_H; y++) {
    for (let x = 0; x < GRID.SPRITE_W; x++) {
      const ch = pattern[y][x];
      if (ch === '.') continue;
      const hex = colorMap[ch];
      sctx.fillStyle = hex;
      sctx.fillRect(x, y, 1, 1);
      pixels.push({ x, y, color: hex });
      if (ch === '4') {
        accents.push({ x, y });
      }
    }
  }

  pixelDataCache[`${color}_${type}`] = pixels;
  if (!accentPixelCache[type]) {
    accentPixelCache[type] = accents;
  }
  return c;
}

export function initSpriteAtlas() {
  for (const color of ['w', 'b']) {
    for (const type of Object.keys(PIECE_PATTERNS)) {
      spriteCache[`${color}_${type}`] = buildPieceCanvas(type, color);
    }
  }
}

export function getPiecePixels(type, color) {
  return pixelDataCache[`${color}_${type}`] || [];
}

export function getPieceAccentPixels(type) {
  return accentPixelCache[type] || [];
}

export function getSpriteCanvas(type, color) {
  return spriteCache[`${color}_${type}`] || null;
}

export function drawPiece(ctx, piece, tileX, tileY, offsetY = 0, liftPx = 0, alpha = 1, opts = null) {
  const key = `${piece.color}_${piece.type}`;
  const sprite = spriteCache[key];
  if (!sprite) return;

  const lift = Math.max(0, Math.round(liftPx));
  const shakeX = opts && opts.shakeX ? Math.round(opts.shakeX) : 0;
  const squash = opts && opts.squash ? 1 : 0;
  const drawX = Math.round(tileX + (GRID.TILE_SIZE - GRID.SPRITE_W) / 2) + shakeX;
  const drawY = Math.round(tileY + 3 + offsetY - lift + squash);

  // Bayangan bawah bidak mengecil saat bidak terangkat, melebar saat micro-squash mendarat
  const shrink = lift > 0 ? Math.min(4, Math.ceil(lift * 0.65)) : 0;
  const shadowW = Math.max(6, 12 - shrink + squash * 2);
  const shadowX = Math.round(drawX - shakeX + 2 + shrink * 0.5 - squash);
  const shadowH = lift >= 3 ? 2 : 3;

  if (!opts || !opts.noShadow) {
    ctx.fillStyle = lift > 0 ? 'rgba(6, 4, 14, 0.36)' : PALETTE.shadow;
    ctx.fillRect(shadowX, Math.round(tileY + 19), shadowW, shadowH);
  }

  if (alpha < 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(sprite, drawX, drawY);
    ctx.restore();
  } else {
    ctx.drawImage(sprite, drawX, drawY);
  }

  // Living Accent Gem Glint / Ritual Resonance channel '4' overlay
  if (opts && opts.glintColor) {
    const accents = accentPixelCache[piece.type];
    if (accents && accents.length > 0) {
      const prevAlpha = ctx.globalAlpha;
      if (opts.glintAlpha != null && opts.glintAlpha < 1) {
        ctx.globalAlpha = opts.glintAlpha;
      }
      ctx.fillStyle = opts.glintColor;
      const sweepY = typeof opts.glintBandY === 'number' ? opts.glintBandY : -1;
      for (let i = 0; i < accents.length; i++) {
        const ax = accents[i].x;
        const ay = accents[i].y;
        if (sweepY >= 0 && Math.abs(ay - sweepY) > 2) continue;
        ctx.fillRect(drawX + ax, drawY + ay, 1, 1);
      }
      ctx.globalAlpha = prevAlpha;
    }
  }
}
