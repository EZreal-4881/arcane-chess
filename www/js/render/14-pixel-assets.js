import { PALETTE } from '../core/01-config.js';

// 1. Mini 5x6 Trophy Sprites for Captured Pieces inside Altars
const MINI_PIECE_PATTERNS = {
  p: [
    '..1..',
    '.111.',
    '..1..',
    '.111.',
    '11111',
    '11111'
  ],
  n: [
    '..11.',
    '.1121',
    '1111.',
    '..11.',
    '.111.',
    '11111'
  ],
  b: [
    '..2..',
    '.121.',
    '.111.',
    '..1..',
    '.111.',
    '11111'
  ],
  r: [
    '1.1.1',
    '11111',
    '.121.',
    '.111.',
    '.111.',
    '11111'
  ],
  q: [
    '2.2.2',
    '11111',
    '.121.',
    '.111.',
    '11111',
    '11111'
  ]
};

// 2. Mini 7x7 Procedural Ritual Status Totem Icons
const TOTEM_PATTERNS = {
  AEGIS: [
    '.11111.',
    '1122211',
    '1212121',
    '1222221',
    '.12221.',
    '..121..',
    '...1...'
  ],
  TETHER: [
    '.11....',
    '1221...',
    '12121..',
    '.12221.',
    '..12121',
    '...1221',
    '....11.'
  ],
  RAILGUN: [
    '...2...',
    '..121..',
    '..121..',
    '.11211.',
    '.12221.',
    '11.2.11',
    '...2...'
  ],
  VOID: [
    '...2...',
    '..121..',
    '..1.1..',
    '.1.2.1.',
    '.1...1.',
    '1111111',
    '2..1..2'
  ]
};

// 3. 20x24 Animated Arcanist Guardian Portraits
// '.' = transparent, '1' = dark, '2' = mid, '3' = light, '4' = gold/trim, '5' = eyes/magic core
const PORTRAIT_PATTERNS = {
  white: [
    '........4444........',
    '......33344333......',
    '.....3322222233.....',
    '....322333333223....',
    '...32231111113223...',
    '...32111111111123...',
    '...22111111111122...',
    '...21115511551112...',
    '...21115511551112...',
    '...22111111111122...',
    '....221114411122....',
    '....322111111223....',
    '.....3222442223.....',
    '....443222222344....',
    '...43332244223334...',
    '..3322224444222233..',
    '..3222222442222223..',
    '.322212224422212223.',
    '.322112222222211223.',
    '.221112224422211122.',
    '.221112224422211122.',
    '.111111111111111111.',
    '....................',
    '....................'
  ],
  black_novice: [
    '........1111........',
    '......22211222......',
    '.....2211111122.....',
    '....211222222112....',
    '...21111111111112...',
    '...21111111111112...',
    '...11111111111111...',
    '...11115511551111...',
    '...11111511511111...',
    '...11111111111111...',
    '....211111111112....',
    '....221111111122....',
    '.....2211441122.....',
    '....322114411223....',
    '...32211122111223...',
    '..3221112442111223..',
    '..2211112222111122..',
    '.221111124421111122.',
    '.211111122221111112.',
    '.211111124421111112.',
    '.111111122221111111.',
    '.111111111111111111.',
    '....................',
    '....................'
  ],
  black_arcanist: [
    '......4......4......',
    '.....4322222234.....',
    '....422333333224....',
    '....223224422322....',
    '...22322455422322...',
    '...22211144111222...',
    '...21133111133112...',
    '...21355311355312...',
    '...21133111133112...',
    '...22111144111122...',
    '....221143341122....',
    '....322114411223....',
    '...43222111122234...',
    '..4322224444222234..',
    '..3221224554221223..',
    '.322112224422211223.',
    '.221112222222211122.',
    '.221112224422211122.',
    '.211111224422111112.',
    '.211111222222111112.',
    '.111111124421111111.',
    '.111111111111111111.',
    '....................',
    '....................'
  ],
  black_archmage: [
    '...4.....44.....4...',
    '..44....4554....44..',
    '..434..434434..434..',
    '...43443222234434...',
    '....332211112233....',
    '...22111111111122...',
    '...21111111111112...',
    '...21155511555112...',
    '...21115511551112...',
    '...22111111111122...',
    '....221131131122....',
    '....322133331223....',
    '...43221111112234...',
    '..4432224554222344..',
    '.432222445544222234.',
    '.322122244442221223.',
    '.221122224422221122.',
    '.221122225522221122.',
    '.211112224422211112.',
    '.211112222222211112.',
    '.111111224422111111.',
    '.111111111111111111.',
    '....................',
    '....................'
  ]
};

const miniPieceCache = {};
const totemCache = {};
let assetsReady = false;

function buildMiniCanvas(pattern, c1, c2) {
  const c = document.createElement('canvas');
  c.width = 5;
  c.height = 6;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < 6; y++) {
    const row = pattern[y];
    for (let x = 0; x < 5; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      ctx.fillStyle = ch === '2' ? c2 : c1;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return c;
}

function buildTotemCanvas(pattern, c1, c2) {
  const c = document.createElement('canvas');
  c.width = 7;
  c.height = 7;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < 7; y++) {
    const row = pattern[y];
    for (let x = 0; x < 7; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      ctx.fillStyle = ch === '2' ? c2 : c1;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return c;
}

export function initPixelAssets() {
  if (assetsReady) return;
  assetsReady = true;

  for (const type of Object.keys(MINI_PIECE_PATTERNS)) {
    const pat = MINI_PIECE_PATTERNS[type];
    miniPieceCache[`w_${type}`] = buildMiniCanvas(pat, '#dfd8f0', '#f7c948');
    miniPieceCache[`b_${type}`] = buildMiniCanvas(pat, '#9c89d4', '#ff4d79');
    miniPieceCache[`dim_${type}`] = buildMiniCanvas(pat, '#524970', '#7e739e');
  }

  for (const key of Object.keys(TOTEM_PATTERNS)) {
    const pat = TOTEM_PATTERNS[key];
    totemCache[`${key}_off`] = buildTotemCanvas(pat, '#2a2342', '#3d3363');
    totemCache[`${key}_charge`] = buildTotemCanvas(pat, '#b45309', '#fde047');
    totemCache[`${key}_armed_w`] = buildTotemCanvas(pat, '#14b8a6', '#ffffff');
    totemCache[`${key}_armed_b`] = buildTotemCanvas(pat, '#e11d48', '#fde047');
    totemCache[`${key}_aura_aegis`] = buildTotemCanvas(pat, '#2dd4bf', '#fde047');
    totemCache[`${key}_aura_tether`] = buildTotemCanvas(pat, '#e11d48', '#f0abfc');
  }
}

export function drawMiniTrophy(ctx, type, color, x, y, dimmed = false) {
  if (!assetsReady) initPixelAssets();
  const key = dimmed ? `dim_${type}` : `${color}_${type}`;
  const img = miniPieceCache[key];
  if (!img) return;
  ctx.fillStyle = PALETTE.outline;
  ctx.fillRect((x | 0) - 1, (y | 0) + 1, 7, 5);
  ctx.drawImage(img, x | 0, y | 0);
}

export function drawRitualTotem(ctx, totemType, mode, color, x, y) {
  if (!assetsReady) initPixelAssets();
  let key = `${totemType}_off`;
  if (mode === 'charge') {
    key = `${totemType}_charge`;
  } else if (mode === 'armed') {
    if (totemType === 'AEGIS') key = 'AEGIS_aura_aegis';
    else if (totemType === 'TETHER') key = 'TETHER_aura_tether';
    else key = `${totemType}_armed_${color === 'w' ? 'w' : 'b'}`;
  }
  const img = totemCache[key];
  if (!img) return;
  ctx.drawImage(img, x | 0, y | 0);
}

/**
 * Renders an animated 20x24 Arcanist Guardian Portrait onto a target canvas.
 * variant: 'white' | 'black_novice' | 'black_arcanist' | 'black_archmage'
 * mood: 'idle' | 'active' | 'armed' | 'check' | 'victory'
 */
export function renderGuardianPortrait(canvasEl, variant = 'white', mood = 'idle', tick = 0) {
  if (!canvasEl) return;
  const ctx = canvasEl.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;

  const pat = PORTRAIT_PATTERNS[variant] || PORTRAIT_PATTERNS.white;
  const isWhite = variant === 'white';

  // Background frame tint reactive to mood
  let bg = isWhite ? '#0f1c29' : '#1b0d24';
  if (mood === 'check') bg = (tick & 1) ? '#450a1b' : '#240813';
  else if (mood === 'armed') bg = isWhite ? '#0d2e38' : '#330e3b';
  else if (mood === 'victory') bg = '#2b200c';

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 20, 24);

  // Subtle background aura rays when armed / victory
  if (mood === 'armed' || mood === 'victory') {
    ctx.fillStyle = mood === 'victory' ? '#fde047' : (isWhite ? '#38bdf8' : '#e879f9');
    const ry = (tick * 3) % 24;
    ctx.fillRect(1, ry, 1, 3);
    ctx.fillRect(18, (23 - ry) % 24, 1, 3);
    if (tick & 1) {
      ctx.fillRect(2, 2, 2, 1);
      ctx.fillRect(16, 2, 2, 1);
    }
  }

  const pal = isWhite
    ? { '1': '#2d2647', '2': '#9e95b8', '3': '#ece8f7', '4': '#f2c94c', '5': '#5eead4' }
    : variant === 'black_archmage'
      ? { '1': '#150d24', '2': '#4a356e', '3': '#9575cd', '4': '#f2c94c', '5': '#ff2e55' }
      : variant === 'black_arcanist'
        ? { '1': '#171029', '2': '#523b82', '3': '#a78bfa', '4': '#e8be5a', '5': '#e879f9' }
        : { '1': '#1a122e', '2': '#4a3d73', '3': '#8574bd', '4': '#d4a64a', '5': '#ff4d79' };

  // Blink eyes occasionally in idle/active, blaze white/gold when armed/victory
  const isBlinking = (mood === 'idle' || mood === 'active') && (tick % 19 === 0);
  if (mood === 'armed') pal['5'] = (tick & 1) ? '#ffffff' : (isWhite ? '#38bdf8' : '#f0abfc');
  else if (mood === 'victory') pal['5'] = '#fde047';
  else if (mood === 'check') pal['5'] = (tick & 1) ? '#ffffff' : '#ff2e55';

  // Micro breathing bob + Check tremor
  const bobY = (mood === 'active' || mood === 'armed') && ((tick >> 2) & 1) ? 0 : 1;
  const shakeX = mood === 'check' ? ((tick & 1) ? -1 : 1) : 0;

  for (let y = 0; y < 24; y++) {
    const row = pat[y];
    const dy = y + bobY;
    if (dy < 0 || dy >= 24) continue;
    for (let x = 0; x < 20; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      if (ch === '5' && isBlinking) {
        ctx.fillStyle = pal['1'];
      } else {
        ctx.fillStyle = pal[ch];
      }
      const dx = x + shakeX;
      if (dx >= 0 && dx < 20) {
        ctx.fillRect(dx, dy, 1, 1);
      }
    }
  }
}
