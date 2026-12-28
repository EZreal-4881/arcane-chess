import { GRID, MAX_MANA, PALETTE, PIECE_MANA_VALUE } from '../core/01-config.js';
import { drawMiniTrophy, drawRitualTotem, initPixelAssets } from './14-pixel-assets.js';

let boardCache = null;
let boardCacheFlipped = null;
let boardFlipped = false;

// Pre-allocated static buffers for 1px Dynamic Tile Rim-Lighting & Living Mana Altars
const tileLightKind = new Uint8Array(64);
const manaTrack = {
  init: false,
  lastElapsed: 0,
  prevW: 0,
  prevB: 0,
  ghostW: 0,
  ghostB: 0,
  gainTimerW: 0,
  gainTimerB: 0,
  gainStartW: 0,
  gainStartB: 0,
  balanceRatio: 0.5
};

const START_PIECE_COUNTS = { q: 1, r: 2, b: 2, n: 2, p: 8 };
const TROPHY_ORDER = ['q', 'r', 'b', 'n', 'p'];

// Tiny 3x5 procedural pixel font for board coordinates & altar mana readout
const MINI_GLYPHS = {
  a: ['010', '101', '111', '101', '101'],
  b: ['110', '101', '110', '101', '110'],
  c: ['011', '100', '100', '100', '011'],
  d: ['110', '101', '101', '101', '110'],
  e: ['111', '100', '110', '100', '111'],
  f: ['111', '100', '110', '100', '100'],
  g: ['011', '100', '101', '101', '011'],
  h: ['101', '101', '111', '101', '101'],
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
  '/': ['001', '001', '010', '100', '100'],
  '+': ['000', '010', '111', '010', '000'],
  m: ['101', '111', '101', '101', '101'],
  ':': ['000', '010', '000', '010', '000']
};

const FILE_CHARS = 'abcdefgh';

export function setBoardFlipped(flag) {
  boardFlipped = Boolean(flag);
  return boardFlipped;
}

export function isBoardFlipped() {
  return boardFlipped;
}

export function sqToPixel(sq) {
  const vsq = boardFlipped ? (63 - sq) : sq;
  const row = (vsq / 8) | 0;
  const col = vsq % 8;
  return {
    x: GRID.OFFSET_X + col * GRID.TILE_SIZE,
    y: GRID.OFFSET_Y + row * GRID.TILE_SIZE
  };
}

export function pixelToSq(vx, vy) {
  const col = Math.floor((vx - GRID.OFFSET_X) / GRID.TILE_SIZE);
  const row = Math.floor((vy - GRID.OFFSET_Y) / GRID.TILE_SIZE);
  if (row < 0 || row > 7 || col < 0 || col > 7) return -1;
  const vsq = row * 8 + col;
  return boardFlipped ? (63 - vsq) : vsq;
}

// Hash deterministik untuk tekstur batu piksel (0% RNG)
function stoneHash(x, y) {
  return ((x * 73856093) ^ (y * 19349663)) & 15;
}

function drawMiniGlyph(ctx, ch, x, y, color) {
  const rows = MINI_GLYPHS[ch];
  if (!rows) return;
  ctx.fillStyle = color;
  for (let r = 0; r < 5; r++) {
    const line = rows[r];
    for (let c = 0; c < 3; c++) {
      if (line[c] === '1') {
        ctx.fillRect((x + c) | 0, (y + r) | 0, 1, 1);
      }
    }
  }
}

function drawMiniText(ctx, text, x, y, color) {
  let cursor = x | 0;
  for (let i = 0; i < text.length; i++) {
    drawMiniGlyph(ctx, text[i], cursor, y | 0, color);
    cursor += 4;
  }
}

function buildBoardCacheCanvas(flipped) {
  const cache = document.createElement('canvas');
  cache.width = GRID.VIRTUAL_W;
  cache.height = GRID.VIRTUAL_H;
  const bctx = cache.getContext('2d');
  bctx.imageSmoothingEnabled = false;

  // Latar belakang dungeon
  bctx.fillStyle = PALETTE.voidBg;
  bctx.fillRect(0, 0, GRID.VIRTUAL_W, GRID.VIRTUAL_H);

  // Tekstur batu latar belakang halus (deterministik)
  bctx.fillStyle = '#120e1f';
  for (let y = 2; y < GRID.VIRTUAL_H; y += 8) {
    for (let x = 2; x < GRID.VIRTUAL_W; x += 12) {
      if (stoneHash(x, y) < 3) {
        bctx.fillRect(x, y, 4, 1);
      }
    }
  }

  // Panel Altar Atas (Hitam) & Altar Bawah (Putih)
  bctx.fillStyle = PALETTE.altarBg;
  bctx.fillRect(16, 10, 208, 28);
  bctx.fillRect(16, 250, 208, 28);

  // Bingkai altar piksel (koordinat integer)
  bctx.fillStyle = PALETTE.frameMid;
  bctx.fillRect(16, 10, 208, 1);
  bctx.fillRect(16, 37, 208, 1);
  bctx.fillRect(16, 10, 1, 28);
  bctx.fillRect(223, 10, 1, 28);

  bctx.fillRect(16, 250, 208, 1);
  bctx.fillRect(16, 277, 208, 1);
  bctx.fillRect(16, 250, 1, 28);
  bctx.fillRect(223, 250, 1, 28);

  // Paku sudut emas altar
  bctx.fillStyle = PALETTE.frameGold;
  bctx.fillRect(17, 11, 2, 2);
  bctx.fillRect(221, 11, 2, 2);
  bctx.fillRect(17, 35, 2, 2);
  bctx.fillRect(221, 35, 2, 2);

  bctx.fillRect(17, 251, 2, 2);
  bctx.fillRect(221, 251, 2, 2);
  bctx.fillRect(17, 275, 2, 2);
  bctx.fillRect(221, 275, 2, 2);

  // Bingkai Papan 3 Lapis
  const bx = GRID.OFFSET_X;
  const by = GRID.OFFSET_Y;
  const bw = GRID.BOARD_SIZE * GRID.TILE_SIZE;

  bctx.fillStyle = PALETTE.frameDark;
  bctx.fillRect(bx - 6, by - 6, bw + 12, bw + 12);
  bctx.fillStyle = PALETTE.frameMid;
  bctx.fillRect(bx - 4, by - 4, bw + 8, bw + 8);
  bctx.fillStyle = PALETTE.outline;
  bctx.fillRect(bx - 2, by - 2, bw + 4, bw + 4);

  // Sudut emas dekoratif papan
  const corners = [
    [bx - 6, by - 6],
    [bx + bw + 2, by - 6],
    [bx - 6, by + bw + 2],
    [bx + bw + 2, by + bw + 2]
  ];
  bctx.fillStyle = PALETTE.frameGold;
  for (let i = 0; i < corners.length; i++) {
    bctx.fillRect(corners[i][0], corners[i][1], 4, 4);
  }

  // Twin Carved Stone Side Pillars (kiri x=1..8 & kanan x=226..238)
  // Left Rune Pillar (menemani angka rank 8..1)
  bctx.fillStyle = PALETTE.frameDark;
  bctx.fillRect(1, 56, 7, 176);
  bctx.fillStyle = PALETTE.frameMid;
  bctx.fillRect(2, 57, 5, 174);
  bctx.fillStyle = '#151126';
  bctx.fillRect(3, 60, 3, 168);
  bctx.fillStyle = PALETTE.frameGold;
  bctx.fillRect(2, 56, 5, 2);
  bctx.fillRect(2, 230, 5, 2);

  // Right Soul-Balance Pillar (mengisi ruang kosong kanan x=226..238)
  bctx.fillStyle = PALETTE.frameDark;
  bctx.fillRect(227, 56, 11, 176);
  bctx.fillStyle = PALETTE.frameMid;
  bctx.fillRect(228, 57, 9, 174);
  bctx.fillStyle = PALETTE.outline;
  bctx.fillRect(230, 60, 5, 168);
  bctx.fillStyle = PALETTE.frameGold;
  bctx.fillRect(228, 56, 9, 2);
  bctx.fillRect(228, 230, 9, 2);
  // Tanda tengah keseimbangan (50/50 notch)
  bctx.fillRect(227, 143, 2, 2);
  bctx.fillRect(236, 143, 2, 2);

  // Gambar 64 ubin papan batu piksel
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const isLight = (row + col) % 2 === 0;
      const tx = bx + col * GRID.TILE_SIZE;
      const ty = by + row * GRID.TILE_SIZE;

      bctx.fillStyle = isLight ? PALETTE.tileLight : PALETTE.tileDark;
      bctx.fillRect(tx, ty, GRID.TILE_SIZE, GRID.TILE_SIZE);

      // Bevel atas & kiri (cahaya)
      bctx.fillStyle = isLight ? PALETTE.tileLightAlt : PALETTE.tileDarkAlt;
      bctx.fillRect(tx, ty, GRID.TILE_SIZE, 1);
      bctx.fillRect(tx, ty, 1, GRID.TILE_SIZE);

      // Bevel bawah & kanan (bayangan ukiran batu)
      bctx.fillStyle = isLight ? '#312b4a' : '#191529';
      bctx.fillRect(tx, ty + GRID.TILE_SIZE - 1, GRID.TILE_SIZE, 1);
      bctx.fillRect(tx + GRID.TILE_SIZE - 1, ty, 1, GRID.TILE_SIZE);

      // Bintik tekstur batu prosedural
      for (let py = 3; py < GRID.TILE_SIZE - 3; py += 4) {
        for (let px = 3; px < GRID.TILE_SIZE - 3; px += 4) {
          const h = stoneHash(tx + px, ty + py);
          if (h === 0) {
            bctx.fillStyle = isLight ? PALETTE.tileDark : PALETTE.tileLight;
            bctx.fillRect(tx + px, ty + py, 2, 1);
          } else if (h === 7) {
            bctx.fillStyle = isLight ? PALETTE.tileLightAlt : PALETTE.tileDarkAlt;
            bctx.fillRect(tx + px, ty + py, 1, 1);
          }
        }
      }
    }
  }

  // Center Sanctum Engraving: ukiran kompas sihir 1px super halus di pusat 4 petak (d4,e4,d5,e5)
  const midX = bx + 96;
  const midY = by + 96;
  bctx.fillStyle = 'rgba(13, 9, 26, 0.34)';
  for (let deg = 0; deg < 36; deg++) {
    const a = (deg / 36) * Math.PI * 2;
    const rx = Math.round(midX + Math.cos(a) * 18);
    const ry = Math.round(midY + Math.sin(a) * 18);
    bctx.fillRect(rx, ry, 1, 1);
  }
  bctx.fillStyle = 'rgba(167, 139, 250, 0.14)';
  for (let deg = 0; deg < 24; deg++) {
    const a = (deg / 24) * Math.PI * 2;
    const rx = Math.round(midX + Math.cos(a) * 11);
    const ry = Math.round(midY + Math.sin(a) * 11);
    bctx.fillRect(rx, ry, 1, 1);
  }
  bctx.fillRect(midX - 1, midY - 21, 2, 4);
  bctx.fillRect(midX - 1, midY + 17, 2, 4);
  bctx.fillRect(midX - 21, midY - 1, 4, 2);
  bctx.fillRect(midX + 17, midY - 1, 4, 2);

  // Koordinat papan ukiran piksel (8..1 normal atau 1..8 saat flipped)
  for (let row = 0; row < 8; row++) {
    const ty = by + row * GRID.TILE_SIZE + 9;
    const rankChar = String(flipped ? (row + 1) : (8 - row));
    drawMiniGlyph(bctx, rankChar, 11, ty, '#6a5f94');
  }
  for (let col = 0; col < 8; col++) {
    const tx = bx + col * GRID.TILE_SIZE + 10;
    const fileChar = FILE_CHARS[flipped ? (7 - col) : col];
    bctx.fillStyle = PALETTE.outline;
    bctx.fillRect(tx - 1, by + bw + 1, 5, 5);
    drawMiniGlyph(bctx, fileChar, tx, by + bw + 1, '#9d8ec4');
  }

  return cache;
}

export function initBoardCache() {
  initPixelAssets();
  boardCache = buildBoardCacheCanvas(false);
  boardCacheFlipped = buildBoardCacheCanvas(true);
}

function drawBrazier(ctx, x, y, color, isActive, elapsed, seed) {
  const frame = ((elapsed * (isActive ? 10 : 6) + seed) | 0) & 3;
  const isWhite = color === 'w';
  const outerCol = isWhite ? '#0d9488' : '#be123c';
  const midCol = isWhite ? '#5eead4' : '#ff4d79';
  const coreCol = isWhite ? '#fef08a' : '#fda4af';

  // Mangkuk besi anglo (7x4 piksel)
  ctx.fillStyle = PALETTE.outline;
  ctx.fillRect(x, y + 5, 7, 4);
  ctx.fillStyle = '#3d3363';
  ctx.fillRect(x + 1, y + 5, 5, 2);
  ctx.fillStyle = PALETTE.frameGold;
  ctx.fillRect(x + 1, y + 5, 5, 1);
  ctx.fillStyle = '#231d3a';
  ctx.fillRect(x + 2, y + 7, 3, 2);

  // Api sihir prosedural (lebih tinggi & terang saat giliran pemiliknya)
  const h = isActive ? (frame === 1 || frame === 3 ? 6 : 5) : (frame & 1 ? 4 : 3);
  const sway = frame === 1 ? -1 : (frame === 3 ? 1 : 0);

  ctx.fillStyle = outerCol;
  ctx.fillRect(x + 1, y + 5 - Math.min(3, h), 5, Math.min(3, h));
  ctx.fillRect(x + 2 + sway, y + 5 - h, 3, h);

  ctx.fillStyle = midCol;
  ctx.fillRect(x + 2, y + 5 - Math.max(2, h - 1), 3, Math.max(2, h - 1));
  ctx.fillRect(x + 3 + sway, y + 5 - h, 1, 2);

  if (isActive) {
    ctx.fillStyle = coreCol;
    ctx.fillRect(x + 3, y + 3, 1, 2);
    if ((frame & 1) === 0) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + 3 + sway, y + 2, 1, 1);
    }
  }
}

function drawLivingStoneFrame(ctx, state, elapsed, overlay) {
  const bx = GRID.OFFSET_X;
  const by = GRID.OFFSET_Y;
  const bw = GRID.BOARD_SIZE * GRID.TILE_SIZE;
  const topColor = boardFlipped ? 'w' : 'b';
  const bottomColor = boardFlipped ? 'b' : 'w';
  const isActiveGame = state.status === 'PLAYING' || state.status === 'CHECK';
  const topActive = isActiveGame && state.turn === topColor;
  const botActive = isActiveGame && state.turn === bottomColor;

  // 1. 4 Anglo Api Sihir di 4 sudut luar bingkai papan
  drawBrazier(ctx, 5, 42, topColor, topActive, elapsed, 0);
  drawBrazier(ctx, 228, 42, topColor, topActive, elapsed, 2);
  drawBrazier(ctx, 5, 237, bottomColor, botActive, elapsed, 1);
  drawBrazier(ctx, 228, 237, bottomColor, botActive, elapsed, 3);

  // Pantulan cahaya 1px hangat dari anglo aktif ke sudut bingkai batu terdekat
  const flicker = ((elapsed * 8) | 0) & 1;
  if (topActive) {
    const rim = topColor === 'w' ? (flicker ? '#5eead4' : '#14b8a6') : (flicker ? '#fb7185' : '#e11d48');
    ctx.fillStyle = rim;
    ctx.fillRect(bx - 6, by - 2, 1, 10);
    ctx.fillRect(bx + bw + 5, by - 2, 1, 10);
    ctx.fillRect(bx - 2, by - 6, 12, 1);
    ctx.fillRect(bx + bw - 10, by - 6, 12, 1);
  }
  if (botActive) {
    const rim = bottomColor === 'w' ? (flicker ? '#5eead4' : '#14b8a6') : (flicker ? '#fb7185' : '#e11d48');
    ctx.fillStyle = rim;
    ctx.fillRect(bx - 6, by + bw - 8, 1, 10);
    ctx.fillRect(bx + bw + 5, by + bw - 8, 1, 10);
    ctx.fillRect(bx - 2, by + bw + 5, 12, 1);
    ctx.fillRect(bx + bw - 10, by + bw + 5, 12, 1);
  }

  // 2. Denyut bingkai merah detak jantung saat SKAK / SKAKMAT
  if (state.status === 'CHECK' || state.status === 'CHECKMATE') {
    const beat = (Math.sin(elapsed * 6.3) + 1) * 0.5;
    if (beat > 0.32) {
      ctx.fillStyle = beat > 0.72 ? '#ff2e55' : '#9f1239';
      ctx.fillRect(bx - 6, by - 6, bw + 12, 1);
      ctx.fillRect(bx - 6, by + bw + 5, bw + 12, 1);
      ctx.fillRect(bx - 6, by - 6, 1, bw + 12);
      ctx.fillRect(bx + bw + 5, by - 6, 1, bw + 12);
    }
  } else {
    // 3. Retakan Mana menyala di bingkai saat tensi tinggi (total Mana >= 14 atau ada Major Ritual ARMED)
    const armed = state.rituals?.armed;
    let hasArmed = false;
    if (armed) {
      for (let i = 0; i < armed.length; i++) {
        if (armed[i].ready && armed[i].hasValidTarget) {
          hasArmed = true;
          break;
        }
      }
    }
    const totalMana = (state.mana.w | 0) + (state.mana.b | 0);
    if (hasArmed || totalMana >= 14) {
      const veinCol = hasArmed
        ? (flicker ? '#fde047' : '#38bdf8')
        : (flicker ? '#a855f7' : '#581c87');
      ctx.fillStyle = veinCol;
      // Urat rune 1px simetris di sisi atas & bawah bingkai batu
      ctx.fillRect(bx + 26, by - 5, 14, 1);
      ctx.fillRect(bx + bw - 40, by - 5, 14, 1);
      ctx.fillRect(bx + 26, by + bw + 4, 14, 1);
      ctx.fillRect(bx + bw - 40, by + bw + 4, 14, 1);
      // Konektor kecil menuju altar
      ctx.fillRect(bx + 94, by - 8, 4, 2);
      ctx.fillRect(bx + 94, by + bw + 6, 4, 2);
    }
  }

  // 4. Turn-Shift Energy Sweep di bingkai kiri & kanan
  if (overlay && overlay.turnSweepProgress >= 0 && overlay.turnSweepProgress < 1) {
    const p = overlay.turnSweepProgress;
    const yStart = overlay.turnSweepDir > 0 ? (by - 4) : (by + bw - 10);
    const yEnd = overlay.turnSweepDir > 0 ? (by + bw - 10) : (by - 4);
    const sy = Math.round(yStart + (yEnd - yStart) * p);
    const sweepCol = state.turn === 'w' ? '#5eead4' : '#ff4d79';
    ctx.fillStyle = sweepCol;
    ctx.fillRect(bx - 5, sy, 2, 12);
    ctx.fillRect(bx + bw + 3, sy, 2, 12);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(bx - 5, sy + 4, 2, 4);
    ctx.fillRect(bx + bw + 3, sy + 4, 2, 4);
  }

  // 5. Center Sanctum Resonance: tepi pusat d4/e4/d5/e5 menyala halus jika diduduki bidak
  const board = state.board;
  if (board && (board[27] || board[28] || board[35] || board[36])) {
    const midX = bx + 96;
    const midY = by + 96;
    ctx.fillStyle = flicker ? 'rgba(94, 234, 212, 0.24)' : 'rgba(247, 201, 72, 0.16)';
    ctx.fillRect(midX - 1, midY - 1, 2, 2);
    ctx.fillRect(midX - 2, midY - 20, 4, 1);
    ctx.fillRect(midX - 2, midY + 19, 4, 1);
    ctx.fillRect(midX - 20, midY - 2, 1, 4);
    ctx.fillRect(midX + 19, midY - 2, 1, 4);
  }

  // 6. Left Pillar: 8 Turn-Phase Rune Pips (menyala progresif sesuai fase permainan)
  const litPips = Math.min(8, Math.max(1, ((state.turnNumber + 2) / 4) | 0));
  for (let i = 0; i < 8; i++) {
    const py = 216 - i * 21;
    const isLit = i < litPips;
    ctx.fillStyle = isLit
      ? (i >= 6 ? '#f2c94c' : (state.turn === 'w' ? '#5eead4' : '#ff4d79'))
      : '#26203d';
    ctx.fillRect(4, py, 1, 5);
    if (isLit && i === litPips - 1 && flicker) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(4, py + 2, 1, 1);
    }
  }

  // 7. Right Pillar: Live Soul Balance Tug-of-War Crystal Bar (Materi + Mana)
  let wScore = (state.mana.w | 0) * 0.45;
  let bScore = (state.mana.b | 0) * 0.45;
  if (board) {
    for (let sq = 0; sq < 64; sq++) {
      const p = board[sq];
      if (!p) continue;
      const v = PIECE_MANA_VALUE[p.type] || 0;
      if (p.color === 'w') wScore += v;
      else bScore += v;
    }
  }
  const diff = Math.max(-18, Math.min(18, wScore - bScore));
  const rawBottomShare = boardFlipped ? (0.5 - diff / 36) : (0.5 + diff / 36);
  const targetRatio = Math.max(0.08, Math.min(0.92, rawBottomShare));
  manaTrack.balanceRatio += (targetRatio - manaTrack.balanceRatio) * 0.12;

  const barX = 231;
  const barTop = 62;
  const barH = 164;
  const botH = Math.round(barH * manaTrack.balanceRatio);
  const topH = barH - botH;
  const topBarCol = topColor === 'w' ? '#14b8a6' : '#e11d48';
  const botBarCol = bottomColor === 'w' ? '#14b8a6' : '#e11d48';
  const topShine = topColor === 'w' ? '#5eead4' : '#ff4d79';
  const botShine = bottomColor === 'w' ? '#5eead4' : '#ff4d79';

  if (topH > 0) {
    ctx.fillStyle = topBarCol;
    ctx.fillRect(barX, barTop, 3, topH);
    ctx.fillStyle = topShine;
    ctx.fillRect(barX, barTop, 1, topH);
  }
  if (botH > 0) {
    ctx.fillStyle = botBarCol;
    ctx.fillRect(barX, barTop + topH, 3, botH);
    ctx.fillStyle = botShine;
    ctx.fillRect(barX, barTop + topH, 1, botH);
  }

  // Permata Keseimbangan di titik pertemuan (tug-of-war gem)
  const splitY = Math.max(barTop + 2, Math.min(barTop + barH - 3, barTop + topH));
  ctx.fillStyle = PALETTE.outline;
  ctx.fillRect(barX - 2, splitY - 2, 7, 5);
  ctx.fillStyle = Math.abs(diff) <= 1.5 ? '#fde047' : '#ffffff';
  ctx.fillRect(barX - 1, splitY - 1, 5, 3);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(barX + 1, splitY, 1, 1);

  // 8. Mini Ritual Status Totems (7x7px) di strip atas (y=1) & bawah (y=280)
  drawSideRitualTotems(ctx, state, topColor, 1, flicker);
  drawSideRitualTotems(ctx, state, bottomColor, 280, flicker);
}

function drawSideRitualTotems(ctx, state, color, y, flicker) {
  const auras = state.rituals?.auras || [];
  const armed = state.rituals?.armed || [];

  let aegisMode = 'off';
  let tetherMode = 'off';
  let railMode = 'off';
  let voidMode = 'off';

  for (let i = 0; i < auras.length; i++) {
    const a = auras[i];
    if (a.type === 'AEGIS_WALL' && a.color === color) aegisMode = 'armed';
    if (a.type === 'SOUL_TETHER' && a.color !== color) tetherMode = 'armed';
  }
  for (let i = 0; i < armed.length; i++) {
    const r = armed[i];
    if (r.color !== color || !r.hasValidTarget) continue;
    if (r.type === 'RAILGUN') {
      railMode = r.ready ? 'armed' : (railMode === 'armed' ? 'armed' : 'charge');
    } else if (r.type === 'VOID_COLLAPSE') {
      voidMode = r.ready ? 'armed' : (voidMode === 'armed' ? 'armed' : 'charge');
    }
  }

  const items = [
    ['AEGIS', aegisMode],
    ['TETHER', tetherMode],
    ['RAILGUN', railMode],
    ['VOID', voidMode]
  ];

  // Center 4 crisp 7x7 totems with tiny stone housing
  const startX = 88;
  for (let i = 0; i < 4; i++) {
    const tx = startX + i * 18;
    const mode = items[i][1];
    ctx.fillStyle = mode === 'armed'
      ? (color === 'w' ? '#134e4a' : '#4c0519')
      : (mode === 'charge' && flicker ? '#451a03' : '#141024');
    ctx.fillRect(tx - 1, y, 9, 7);
    drawRitualTotem(ctx, items[i][0], mode, color, tx, y);
  }
}

function drawTileRimLights(ctx, state, overlay, elapsed) {
  const bx = GRID.OFFSET_X;
  const by = GRID.OFFSET_Y;
  const ts = GRID.TILE_SIZE;
  const mapSq = (sq) => (boardFlipped ? (63 - sq) : sq);

  tileLightKind.fill(0);

  if (overlay && overlay.selectedSq >= 0) {
    tileLightKind[mapSq(overlay.selectedSq)] = state.turn === 'w' ? 1 : 2;
  }
  if (overlay && overlay.checkKingSq >= 0) {
    tileLightKind[mapSq(overlay.checkKingSq)] = 2;
  }

  const blocked = state.statuses?.blockedTiles;
  if (blocked) {
    for (let sq = 0; sq < 64; sq++) {
      const b = blocked[sq];
      if (!b) continue;
      const turns = typeof b === 'number' ? b : (b.turns || 0);
      if (turns > 0) tileLightKind[mapSq(sq)] = 3;
    }
  }

  const armed = state.rituals?.armed;
  if (armed) {
    for (let i = 0; i < armed.length; i++) {
      const r = armed[i];
      if (!r.ready || !r.hasValidTarget || !r.casterSquares) continue;
      for (let j = 0; j < r.casterSquares.length; j++) {
        const vsq = mapSq(r.casterSquares[j]);
        if (tileLightKind[vsq] === 0) tileLightKind[vsq] = 4;
      }
    }
  }

  const pulse = ((elapsed * 5) | 0) & 1;

  for (let vsq = 0; vsq < 64; vsq++) {
    const kind = tileLightKind[vsq];
    if (kind === 0) continue;

    const row = (vsq / 8) | 0;
    const col = vsq % 8;
    let colHex = '#5eead4';
    if (kind === 2) colHex = pulse ? '#ff4d79' : '#e11d48';
    else if (kind === 3) colHex = '#a855f7';
    else if (kind === 4) colHex = pulse ? '#fde047' : '#38bdf8';

    // Pantulan cahaya 1px pada bevel tepi 4 ubin tetangga (HD-2D bounce light!)
    ctx.fillStyle = colHex;
    if (row > 0) {
      const nx = bx + col * ts;
      const ny = by + (row - 1) * ts;
      ctx.fillRect(nx + 4, ny + ts - 1, ts - 8, 1);
      if (kind === 3) {
        // Retakan batu kawah Void di pinggir petak tetangga
        ctx.fillStyle = '#090514';
        ctx.fillRect(nx + 10, ny + ts - 3, 1, 3);
        ctx.fillRect(nx + 15, ny + ts - 2, 1, 2);
        ctx.fillStyle = colHex;
      }
    }
    if (row < 7) {
      const nx = bx + col * ts;
      const ny = by + (row + 1) * ts;
      ctx.fillRect(nx + 4, ny, ts - 8, 1);
      if (kind === 3) {
        ctx.fillStyle = '#090514';
        ctx.fillRect(nx + 8, ny, 1, 3);
        ctx.fillRect(nx + 16, ny, 1, 2);
        ctx.fillStyle = colHex;
      }
    }
    if (col > 0) {
      const nx = bx + (col - 1) * ts;
      const ny = by + row * ts;
      ctx.fillRect(nx + ts - 1, ny + 4, 1, ts - 8);
      if (kind === 3) {
        ctx.fillStyle = '#090514';
        ctx.fillRect(nx + ts - 3, ny + 11, 3, 1);
        ctx.fillStyle = colHex;
      }
    }
    if (col < 7) {
      const nx = bx + (col + 1) * ts;
      const ny = by + row * ts;
      ctx.fillRect(nx, ny + 4, 1, ts - 8);
      if (kind === 3) {
        ctx.fillStyle = '#090514';
        ctx.fillRect(nx, ny + 9, 3, 1);
        ctx.fillStyle = colHex;
      }
    }
  }
}

export function drawBoard(ctx, state, elapsed = 0, overlay = null) {
  if (!boardCache) initBoardCache();
  ctx.drawImage(boardFlipped ? boardCacheFlipped : boardCache, 0, 0);

  // Denyut rune sudut papan mengikuti warna pemain yang sedang giliran
  const pulse = (Math.sin(elapsed * 3.5) + 1) * 0.5;
  const activeRune = state.turn === 'w'
    ? (pulse > 0.5 ? '#5eead4' : '#2d7a73')
    : (pulse > 0.5 ? '#f43f5e' : '#7d2038');

  ctx.fillStyle = activeRune;
  ctx.fillRect(GRID.OFFSET_X - 5, GRID.OFFSET_Y - 5, 2, 2);
  ctx.fillRect(GRID.OFFSET_X + 195, GRID.OFFSET_Y - 5, 2, 2);
  ctx.fillRect(GRID.OFFSET_X - 5, GRID.OFFSET_Y + 195, 2, 2);
  ctx.fillRect(GRID.OFFSET_X + 195, GRID.OFFSET_Y + 195, 2, 2);

  drawLivingStoneFrame(ctx, state, elapsed, overlay);
  drawTileRimLights(ctx, state, overlay, elapsed);
  drawAltars(ctx, state, elapsed, overlay);

  if (overlay) {
    drawBoardOverlays(ctx, state, overlay, elapsed);
  }
}

function drawCornerBrackets(ctx, x, y, size, len, color) {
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

export function drawBoardOverlays(ctx, state, overlay, elapsed = 0) {
  const bx = GRID.OFFSET_X;
  const by = GRID.OFFSET_Y;
  const ts = GRID.TILE_SIZE;
  const fastPulse = ((elapsed * 6) | 0) & 1;
  const slowPulse = ((elapsed * 3) | 0) & 1;
  const mapSq = (sq) => (boardFlipped ? (63 - sq) : sq);

  // 1. Indikator Last Move bergaya rune retro
  if (overlay.lastFrom >= 0) {
    const m = mapSq(overlay.lastFrom);
    const fx = bx + (m % 8) * ts;
    const fy = by + ((m / 8) | 0) * ts;
    ctx.fillStyle = 'rgba(212, 166, 74, 0.16)';
    ctx.fillRect(fx + 1, fy + 1, ts - 2, ts - 2);
    drawCornerBrackets(ctx, fx + 2, fy + 2, ts - 4, 4, '#9a7732');
  }
  if (overlay.lastTo >= 0) {
    const m = mapSq(overlay.lastTo);
    const tx = bx + (m % 8) * ts;
    const ty = by + ((m / 8) | 0) * ts;
    ctx.fillStyle = 'rgba(247, 201, 72, 0.24)';
    ctx.fillRect(tx + 1, ty + 1, ts - 2, ts - 2);
    drawCornerBrackets(ctx, tx + 1, ty + 1, ts - 2, 5, '#e8be5a');
    ctx.fillStyle = '#ffe599';
    ctx.fillRect(tx + 11, ty + 1, 2, 1);
    ctx.fillRect(tx + 11, ty + ts - 2, 2, 1);
  }

  // 2. Aura geometris & status tile/bidak kini dirender terpusat oleh vfx/22-aura-layer.js

  // 3. Sorotan petak bahaya merah saat Raja kena Skak / Skakmat
  if (overlay.checkKingSq >= 0) {
    const m = mapSq(overlay.checkKingSq);
    const kx = bx + (m % 8) * ts;
    const ky = by + ((m / 8) | 0) * ts;
    const isMate = state.status === 'CHECKMATE';
    const dangerBright = isMate ? (fastPulse ? '#ff2e55' : '#ff8fa3') : (slowPulse ? '#ff2e55' : '#cc1b42');
    ctx.fillStyle = isMate ? 'rgba(255, 32, 78, 0.42)' : 'rgba(255, 32, 78, 0.28)';
    ctx.fillRect(kx + 1, ky + 1, ts - 2, ts - 2);
    ctx.fillStyle = dangerBright;
    ctx.fillRect(kx, ky, ts, 2);
    ctx.fillRect(kx, ky + ts - 2, ts, 2);
    ctx.fillRect(kx, ky, 2, ts);
    ctx.fillRect(kx + ts - 2, ky, 2, ts);
    ctx.fillStyle = '#ffd6de';
    ctx.fillRect(kx + 2, ky + 2, 2, 2);
    ctx.fillRect(kx + ts - 4, ky + 2, 2, 2);
    ctx.fillRect(kx + 2, ky + ts - 4, 2, 2);
    ctx.fillRect(kx + ts - 4, ky + ts - 4, 2, 2);
  }

  // 5. Sorotan petak bidak yang sedang dipilih (Mode Catur normal)
  if (overlay.selectedSq >= 0) {
    const m = mapSq(overlay.selectedSq);
    const sx = bx + (m % 8) * ts;
    const sy = by + ((m / 8) | 0) * ts;
    const selCol = state.turn === 'w' ? '#5eead4' : '#ff6b93';
    ctx.fillStyle = state.turn === 'w' ? 'rgba(94, 234, 212, 0.20)' : 'rgba(244, 63, 94, 0.22)';
    ctx.fillRect(sx + 1, sy + 1, ts - 2, ts - 2);
    drawCornerBrackets(ctx, sx + 1, sy + 1, ts - 2, 6, selCol);
    if (slowPulse) {
      drawCornerBrackets(ctx, sx + 2, sy + 2, ts - 4, 3, '#ffffff');
    }
  }

  // 6. Sorotan semua petak langkah legal & target makan (+ badge Tactical Hologram!)
  const count = overlay.legalCount | 0;
  const targets = overlay.legalTargets;
  const kinds = overlay.legalKinds;
  const flags = overlay.legalFlags;
  for (let i = 0; i < count; i++) {
    const tsq = mapSq(targets[i]);
    const kind = kinds[i];
    const flag = flags ? flags[i] : 0;
    const tx = bx + (tsq % 8) * ts;
    const ty = by + ((tsq / 8) | 0) * ts;

    if (kind === 1) {
      ctx.fillStyle = 'rgba(255, 64, 96, 0.22)';
      ctx.fillRect(tx + 1, ty + 1, ts - 2, ts - 2);
      drawCornerBrackets(ctx, tx + 1, ty + 1, ts - 2, 6, '#ff4d79');
      drawCornerBrackets(ctx, tx + 2, ty + 2, ts - 4, 4, '#ff9f43');
      ctx.fillStyle = '#ffe599';
      ctx.fillRect(tx + 2, ty + 2, 2, 2);
      ctx.fillRect(tx + ts - 4, ty + 2, 2, 2);
      ctx.fillRect(tx + 2, ty + ts - 4, 2, 2);
      ctx.fillRect(tx + ts - 4, ty + ts - 4, 2, 2);
    } else if (kind === 2) {
      ctx.fillStyle = 'rgba(247, 201, 72, 0.20)';
      ctx.fillRect(tx + 1, ty + 1, ts - 2, ts - 2);
      drawCornerBrackets(ctx, tx + 2, ty + 2, ts - 4, 5, '#f7c948');
      ctx.fillStyle = PALETTE.outline;
      ctx.fillRect(tx + 8, ty + 8, 8, 8);
      ctx.fillStyle = '#f7c948';
      ctx.fillRect(tx + 9, ty + 9, 6, 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(tx + 11, ty + 11, 2, 2);
    } else if (kind === 3) {
      ctx.fillStyle = 'rgba(255, 224, 102, 0.24)';
      ctx.fillRect(tx + 1, ty + 1, ts - 2, ts - 2);
      drawCornerBrackets(ctx, tx + 1, ty + 1, ts - 2, 5, '#ffe066');
      const py = ty + (slowPulse ? 7 : 8);
      ctx.fillStyle = PALETTE.outline;
      ctx.fillRect(tx + 8, py, 8, 8);
      ctx.fillStyle = '#ffe066';
      ctx.fillRect(tx + 11, py + 1, 2, 2);
      ctx.fillRect(tx + 9, py + 3, 6, 2);
      ctx.fillRect(tx + 10, py + 5, 4, 2);
    } else {
      const cx = tx + 12;
      const cy = ty + 12;
      ctx.fillStyle = PALETTE.outline;
      ctx.fillRect(cx - 3, cy - 2, 6, 4);
      ctx.fillRect(cx - 2, cy - 3, 4, 6);
      ctx.fillStyle = state.turn === 'w' ? '#5eead4' : '#ff7aa2';
      ctx.fillRect(cx - 2, cy - 1, 4, 2);
      ctx.fillRect(cx - 1, cy - 2, 2, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - 1, cy - 1, 2, 2);
    }

    // Tactical Hologram mini-badges on legal squares:
    // bit 1 = forms/arms a ritual (golden rune diamond top-right)
    // bit 2 = disrupts enemy ritual +1M (cyan shatter X top-left)
    if (flag & 1) {
      const rx = tx + ts - 6;
      const ry = ty + 3;
      ctx.fillStyle = PALETTE.outline;
      ctx.fillRect(rx - 1, ry, 5, 3);
      ctx.fillRect(rx, ry - 1, 3, 5);
      ctx.fillStyle = fastPulse ? '#ffffff' : '#fde047';
      ctx.fillRect(rx + 1, ry, 1, 3);
      ctx.fillRect(rx, ry + 1, 3, 1);
    }
    if (flag & 2) {
      const rx = tx + 2;
      const ry = ty + 2;
      ctx.fillStyle = fastPulse ? '#ffffff' : '#38bdf8';
      ctx.fillRect(rx, ry, 1, 1);
      ctx.fillRect(rx + 4, ry, 1, 1);
      ctx.fillRect(rx + 1, ry + 1, 3, 1);
      ctx.fillRect(rx + 2, ry + 2, 1, 1);
      ctx.fillRect(rx + 1, ry + 3, 3, 1);
      ctx.fillRect(rx, ry + 4, 1, 1);
      ctx.fillRect(rx + 4, ry + 4, 1, 1);
    }
  }

  // 7. Preview Target Sihir / Ritual / Surge / Soul Burn (anti salah pencet!)
  // previewKinds: 1=beam/path, 2=victim(destroy), 3=blocked(Aegis/King), 4=selectable, 5=selected-confirm
  const pCount = overlay.previewCount | 0;
  if (pCount > 0 && overlay.previewSquares && overlay.previewKinds) {
    const pSqs = overlay.previewSquares;
    const pKinds = overlay.previewKinds;
    for (let i = 0; i < pCount; i++) {
      const psq = mapSq(pSqs[i]);
      const pkind = pKinds[i];
      const tx = bx + (psq % 8) * ts;
      const ty = by + ((psq / 8) | 0) * ts;

      if (pkind === 1) {
        // Jalur tembakan Railgun / vertex caster
        ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
        ctx.fillRect(tx + 2, ty + 2, ts - 4, ts - 4);
        ctx.fillStyle = fastPulse ? '#e0f2fe' : '#38bdf8';
        ctx.fillRect(tx + 10, ty + 10, 4, 4);
      } else if (pkind === 2) {
        // Target yang akan hancur
        ctx.fillStyle = 'rgba(255, 32, 78, 0.36)';
        ctx.fillRect(tx + 1, ty + 1, ts - 2, ts - 2);
        drawCornerBrackets(ctx, tx + 1, ty + 1, ts - 2, 7, fastPulse ? '#ffffff' : '#ff2e55');
        ctx.fillStyle = '#ffe066';
        ctx.fillRect(tx + 2, ty + 2, 3, 3);
        ctx.fillRect(tx + ts - 5, ty + 2, 3, 3);
        ctx.fillRect(tx + 2, ty + ts - 5, 3, 3);
        ctx.fillRect(tx + ts - 5, ty + ts - 5, 3, 3);
      } else if (pkind === 3) {
        // Terblokir oleh Aegis Wall / Sovereign Ward
        ctx.fillStyle = 'rgba(247, 201, 72, 0.30)';
        ctx.fillRect(tx + 1, ty + 1, ts - 2, ts - 2);
        drawCornerBrackets(ctx, tx + 1, ty + 1, ts - 2, 6, '#f7c948');
      } else if (pkind === 4) {
        // Petak kandidat yang bisa dipilih (Void / Chain / Soul Burn)
        ctx.fillStyle = 'rgba(168, 85, 247, 0.24)';
        ctx.fillRect(tx + 1, ty + 1, ts - 2, ts - 2);
        drawCornerBrackets(ctx, tx + 2, ty + 2, ts - 4, 5, slowPulse ? '#e9d5ff' : '#c084fc');
      } else if (pkind === 5) {
        // Target terpilih siap konfirmasi
        ctx.fillStyle = 'rgba(247, 201, 72, 0.34)';
        ctx.fillRect(tx + 1, ty + 1, ts - 2, ts - 2);
        ctx.fillStyle = fastPulse ? '#ffffff' : '#f7c948';
        ctx.fillRect(tx, ty, ts, 2);
        ctx.fillRect(tx, ty + ts - 2, ts, 2);
        ctx.fillRect(tx, ty, 2, ts);
        ctx.fillRect(tx + ts - 2, ty, 2, ts);
      }
    }
  }

  // 8. Reticle sentuh/seret + Tactical Hologram Sebab-Akibat (Into the Breach style)
  if (overlay.hoverSq >= 0) {
    const m = mapSq(overlay.hoverSq);
    const hx = bx + (m % 8) * ts;
    const hy = by + ((m / 8) | 0) * ts;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(hx + 1, hy + 1, ts - 2, 1);
    ctx.fillRect(hx + 1, hy + ts - 2, ts - 2, 1);
    ctx.fillRect(hx + 1, hy + 1, 1, ts - 2);
    ctx.fillRect(hx + ts - 2, hy + 1, 1, ts - 2);

    // Garis putus-putus emas untuk ritual yang AKAN TERBENTUK
    const fCount = overlay.holoFormCount | 0;
    if (fCount > 0 && overlay.holoFormPairs) {
      ctx.fillStyle = fastPulse ? '#fde047' : '#fbbf24';
      for (let i = 0; i < fCount; i++) {
        const a = mapSq(overlay.holoFormPairs[i * 2]);
        const b = mapSq(overlay.holoFormPairs[i * 2 + 1]);
        const x0 = bx + (a % 8) * ts + 12;
        const y0 = by + ((a / 8) | 0) * ts + 12;
        const x1 = bx + (b % 8) * ts + 12;
        const y1 = by + ((b / 8) | 0) * ts + 12;
        const steps = Math.max(1, Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)));
        const shift = (elapsed * 14) | 0;
        for (let s = 0; s <= steps; s++) {
          if (((s + shift) & 3) < 2) {
            const px = Math.round(x0 + ((x1 - x0) * s) / steps);
            const py = Math.round(y0 + ((y1 - y0) * s) / steps);
            ctx.fillRect(px, py, 1, 1);
          }
        }
      }
    }

    // Tanda silang X retak berkedip di atas ritual musuh yang AKAN TERPUTUS (+1M)
    const bCount = overlay.holoBreakCount | 0;
    if (bCount > 0 && overlay.holoBreakSquares) {
      for (let i = 0; i < bCount; i++) {
        const bsq = mapSq(overlay.holoBreakSquares[i]);
        const cx = bx + (bsq % 8) * ts + 12;
        const cy = by + ((bsq / 8) | 0) * ts + 12;
        ctx.fillStyle = fastPulse ? '#ffffff' : '#38bdf8';
        for (let k = -4; k <= 4; k++) {
          ctx.fillRect(cx + k, cy + k, 1, 1);
          ctx.fillRect(cx + k, cy - k, 1, 1);
        }
      }
    }
  }
}

export function drawAltars(ctx, state, elapsed = 0, overlay = null) {
  const topColor = boardFlipped ? 'w' : 'b';
  const bottomColor = boardFlipped ? 'b' : 'w';
  const topIsActive = state.turn === topColor;
  const isActiveGame = state.status === 'PLAYING' || state.status === 'CHECK';
  const blink = ((elapsed * 4) | 0) & 1;

  // Update Ghost Drain & Gain Flash timers (zero allocation!)
  const wMana = state.mana.w | 0;
  const bMana = state.mana.b | 0;
  if (!manaTrack.init) {
    manaTrack.init = true;
    manaTrack.lastElapsed = elapsed;
    manaTrack.prevW = wMana;
    manaTrack.prevB = bMana;
    manaTrack.ghostW = wMana;
    manaTrack.ghostB = bMana;
  } else {
    const dt = Math.max(0, Math.min(0.1, elapsed - manaTrack.lastElapsed));
    manaTrack.lastElapsed = elapsed;

    if (wMana > manaTrack.prevW) {
      manaTrack.gainStartW = manaTrack.prevW;
      manaTrack.gainTimerW = 0.28;
      manaTrack.ghostW = wMana;
    } else if (wMana < manaTrack.prevW) {
      manaTrack.ghostW = Math.max(manaTrack.ghostW, manaTrack.prevW);
    }
    if (bMana > manaTrack.prevB) {
      manaTrack.gainStartB = manaTrack.prevB;
      manaTrack.gainTimerB = 0.28;
      manaTrack.ghostB = bMana;
    } else if (bMana < manaTrack.prevB) {
      manaTrack.ghostB = Math.max(manaTrack.ghostB, manaTrack.prevB);
    }
    manaTrack.prevW = wMana;
    manaTrack.prevB = bMana;

    if (manaTrack.ghostW > wMana) {
      manaTrack.ghostW = Math.max(wMana, manaTrack.ghostW - dt * 14);
    } else {
      manaTrack.ghostW = wMana;
    }
    if (manaTrack.ghostB > bMana) {
      manaTrack.ghostB = Math.max(bMana, manaTrack.ghostB - dt * 14);
    } else {
      manaTrack.ghostB = bMana;
    }
    if (manaTrack.gainTimerW > 0) manaTrack.gainTimerW = Math.max(0, manaTrack.gainTimerW - dt);
    if (manaTrack.gainTimerB > 0) manaTrack.gainTimerB = Math.max(0, manaTrack.gainTimerB - dt);
  }

  // Sorotan tepi altar untuk pemain yang sedang giliran
  if (isActiveGame) {
    const activeCol = state.turn === 'w'
      ? (blink ? '#5eead4' : '#2c8a7e')
      : (blink ? '#ff4d79' : '#b8254a');
    ctx.fillStyle = activeCol;
    if (topIsActive) {
      ctx.fillRect(17, 36, 206, 1);
      ctx.fillRect(20, 22, 4, 4);
      ctx.fillRect(216, 22, 4, 4);
    } else {
      ctx.fillRect(17, 251, 206, 1);
      ctx.fillRect(20, 262, 4, 4);
      ctx.fillRect(216, 262, 4, 4);
    }
  }

  // Label angka Mana piksel (m:00/12) & bar mana mengikuti orientasi Flip Board
  const topMana = topColor === 'w' ? wMana : bMana;
  const botMana = bottomColor === 'w' ? wMana : bMana;
  const topGhost = topColor === 'w' ? manaTrack.ghostW : manaTrack.ghostB;
  const botGhost = bottomColor === 'w' ? manaTrack.ghostW : manaTrack.ghostB;
  const topGainT = topColor === 'w' ? manaTrack.gainTimerW : manaTrack.gainTimerB;
  const botGainT = bottomColor === 'w' ? manaTrack.gainTimerW : manaTrack.gainTimerB;
  const topGainStart = topColor === 'w' ? manaTrack.gainStartW : manaTrack.gainStartB;
  const botGainStart = bottomColor === 'w' ? manaTrack.gainStartW : manaTrack.gainStartB;

  const previewCost = overlay?.previewManaCost | 0;
  const previewCol = overlay?.previewManaColor || '';

  const topLabelCol = topColor === 'w' ? '#7ef3e1' : '#ff8aa8';
  const botLabelCol = bottomColor === 'w' ? '#7ef3e1' : '#ff8aa8';
  const topBarCol = topColor === 'w' ? PALETTE.manaWhite : PALETTE.manaBlack;
  const botBarCol = bottomColor === 'w' ? PALETTE.manaWhite : PALETTE.manaBlack;

  drawMiniText(ctx, `m:${String(topMana).padStart(2, '0')}/12`, 28, 13, topLabelCol);
  drawMiniText(ctx, `m:${String(botMana).padStart(2, '0')}/12`, 28, 253, botLabelCol);

  // Soul Trophy Tray (Captured enemy mini-sprites + Material Lead +N) di ruang kosong x=68..218
  drawAltarTrophies(ctx, state, topColor, 12);
  drawAltarTrophies(ctx, state, bottomColor, 252);

  drawManaBar(ctx, 28, 20, topMana, topBarCol, elapsed, topGhost, topGainT, topGainStart, previewCol === topColor ? previewCost : 0);
  drawManaBar(ctx, 28, 260, botMana, botBarCol, elapsed + 0.7, botGhost, botGainT, botGainStart, previewCol === bottomColor ? previewCost : 0);

  // Overcharge electric sparks saat Mana penuh (12/12)
  const sparkPos = ((elapsed * 28) | 0) % 180;
  if (topMana >= MAX_MANA) {
    ctx.fillStyle = topColor === 'w' ? '#a7f3d0' : '#fda4af';
    ctx.fillRect(26 + sparkPos, 10, 4, 1);
    ctx.fillRect(206 - sparkPos, 37, 4, 1);
  }
  if (botMana >= MAX_MANA) {
    ctx.fillStyle = bottomColor === 'w' ? '#a7f3d0' : '#fda4af';
    ctx.fillRect(26 + sparkPos, 250, 4, 1);
    ctx.fillRect(206 - sparkPos, 277, 4, 1);
  }
}

function drawAltarTrophies(ctx, state, ownerColor, y) {
  const board = state.board;
  if (!board) return;

  // Hitung sisa bidak kedua pihak di papan untuk mendeteksi bidak yang tertawan + keunggulan materi
  const aliveW = { q: 0, r: 0, b: 0, n: 0, p: 0 };
  const aliveB = { q: 0, r: 0, b: 0, n: 0, p: 0 };
  let matW = 0;
  let matB = 0;
  let totalNonKing = 0;

  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (!p || p.type === 'k') continue;
    totalNonKing++;
    const v = PIECE_MANA_VALUE[p.type] || 0;
    if (p.color === 'w') {
      aliveW[p.type] = (aliveW[p.type] || 0) + 1;
      matW += v;
    } else {
      aliveB[p.type] = (aliveB[p.type] || 0) + 1;
      matB += v;
    }
  }

  // Hindari "ghost trophies" di mode Quick Puzzle custom (papan mulai < 20 bidak)
  const isSparseCustomBoard = totalNonKing + (state.history?.length || 0) * 2 < 20;
  const enemyColor = ownerColor === 'w' ? 'b' : 'w';
  const enemyAlive = enemyColor === 'w' ? aliveW : aliveB;

  let cursorX = 68;
  const maxX = 198;
  if (!isSparseCustomBoard) {
    for (let i = 0; i < TROPHY_ORDER.length; i++) {
      const type = TROPHY_ORDER[i];
      const missing = Math.max(0, (START_PIECE_COUNTS[type] || 0) - (enemyAlive[type] || 0));
      for (let k = 0; k < missing; k++) {
        if (cursorX + 6 > maxX) break;
        drawMiniTrophy(ctx, type, enemyColor, cursorX, y, false);
        cursorX += 7;
      }
    }
  }

  // Indikator Material Lead (+N) di ujung kanan altar
  const lead = ownerColor === 'w' ? (matW - matB) : (matB - matW);
  if (lead > 0) {
    const leadStr = `+${lead}`;
    const lx = 219 - leadStr.length * 4;
    drawMiniText(ctx, leadStr, lx, y + 1, '#fde047');
  }
}

function drawManaBar(ctx, startX, y, amount, fillColor, elapsed, ghostAmount, gainTimer, gainStart, previewCost) {
  const segW = 12;
  const segH = 8;
  const gap = 3;
  const shimmerSeg = ((elapsed * 6.5) | 0) % 18;
  const costBlink = ((elapsed * 9) | 0) & 1;

  for (let i = 0; i < MAX_MANA; i++) {
    const x = startX + i * (segW + gap);
    ctx.fillStyle = PALETTE.outline;
    ctx.fillRect(x - 1, y - 1, segW + 2, segH + 2);

    if (i < amount) {
      const isCostPreview = previewCost > 0 && i >= amount - previewCost;
      const isGainFlash = gainTimer > 0 && i >= gainStart;

      if (isGainFlash) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x, y, segW, segH);
      } else if (isCostPreview && costBlink) {
        ctx.fillStyle = '#fde047';
        ctx.fillRect(x, y, segW, segH);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x + 1, y + 1, segW - 2, 2);
      } else {
        ctx.fillStyle = fillColor;
        ctx.fillRect(x, y, segW, segH);
        // Bottom bevel shade
        ctx.fillStyle = 'rgba(10, 6, 20, 0.28)';
        ctx.fillRect(x, y + segH - 2, segW, 2);
        // Top highlight
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x + 1, y + 1, segW - 2, 2);
        // Liquid shimmer diagonal wave
        if (i === shimmerSeg) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x + 3, y + 3, 6, 3);
        }
      }
    } else if (i < Math.ceil(ghostAmount)) {
      // Fighting-game ghost drain bar!
      const frac = Math.max(0, Math.min(1, ghostAmount - i));
      const gh = Math.max(1, Math.round(segH * frac));
      ctx.fillStyle = PALETTE.manaEmpty;
      ctx.fillRect(x, y, segW, segH);
      ctx.fillStyle = frac > 0.5 ? '#ffffff' : '#ff4d79';
      ctx.fillRect(x, y + segH - gh, segW, gh);
    } else {
      ctx.fillStyle = PALETTE.manaEmpty;
      ctx.fillRect(x, y, segW, segH);
    }
  }
}
