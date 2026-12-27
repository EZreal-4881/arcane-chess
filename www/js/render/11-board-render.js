import { GRID, MAX_MANA, PALETTE } from '../core/01-config.js';

let boardCache = null;
let boardCacheFlipped = null;
let boardFlipped = false;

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
  boardCache = buildBoardCacheCanvas(false);
  boardCacheFlipped = buildBoardCacheCanvas(true);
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

  drawAltars(ctx, state, elapsed);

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

  // 6. Sorotan semua petak langkah legal & target makan
  const count = overlay.legalCount | 0;
  const targets = overlay.legalTargets;
  const kinds = overlay.legalKinds;
  for (let i = 0; i < count; i++) {
    const tsq = mapSq(targets[i]);
    const kind = kinds[i];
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

  // 8. Reticle sentuh/seret saat jari berada di atas petak legal
  if (overlay.hoverSq >= 0) {
    const m = mapSq(overlay.hoverSq);
    const hx = bx + (m % 8) * ts;
    const hy = by + ((m / 8) | 0) * ts;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(hx + 1, hy + 1, ts - 2, 1);
    ctx.fillRect(hx + 1, hy + ts - 2, ts - 2, 1);
    ctx.fillRect(hx + 1, hy + 1, 1, ts - 2);
    ctx.fillRect(hx + ts - 2, hy + 1, 1, ts - 2);
  }
}

export function drawAltars(ctx, state, elapsed = 0) {
  const topColor = boardFlipped ? 'w' : 'b';
  const bottomColor = boardFlipped ? 'b' : 'w';
  const topIsActive = state.turn === topColor;
  const isActiveGame = state.status === 'PLAYING' || state.status === 'CHECK';
  const blink = ((elapsed * 4) | 0) & 1;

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
  const topMana = state.mana[topColor] | 0;
  const botMana = state.mana[bottomColor] | 0;
  const topLabelCol = topColor === 'w' ? '#7ef3e1' : '#ff8aa8';
  const botLabelCol = bottomColor === 'w' ? '#7ef3e1' : '#ff8aa8';
  const topBarCol = topColor === 'w' ? PALETTE.manaWhite : PALETTE.manaBlack;
  const botBarCol = bottomColor === 'w' ? PALETTE.manaWhite : PALETTE.manaBlack;

  drawMiniText(ctx, `m:${String(topMana).padStart(2, '0')}/12`, 28, 13, topLabelCol);
  drawMiniText(ctx, `m:${String(botMana).padStart(2, '0')}/12`, 28, 253, botLabelCol);

  drawManaBar(ctx, 28, 20, topMana, topBarCol);
  drawManaBar(ctx, 28, 260, botMana, botBarCol);
}

function drawManaBar(ctx, startX, y, amount, fillColor) {
  const segW = 12;
  const segH = 8;
  const gap = 3;

  for (let i = 0; i < MAX_MANA; i++) {
    const x = startX + i * (segW + gap);
    ctx.fillStyle = PALETTE.outline;
    ctx.fillRect(x - 1, y - 1, segW + 2, segH + 2);

    if (i < amount) {
      ctx.fillStyle = fillColor;
      ctx.fillRect(x, y, segW, segH);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + 1, y + 1, segW - 2, 2);
    } else {
      ctx.fillStyle = PALETTE.manaEmpty;
      ctx.fillRect(x, y, segW, segH);
    }
  }
}
