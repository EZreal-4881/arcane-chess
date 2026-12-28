import { on } from '../core/06-event-bus.js';

const BG_W = 160;
const BG_H = 288;
const MOTE_COUNT = 28;

let bgCanvas = null;
let bgCtx = null;
let stoneCache = null;
let boundToBus = false;

let spinAngle = 0;
let spinBoost = 0;
let surgeWave = 0; // 0 = inactive, >0..1 expanding
let surgeColor = '#38bdf8';

// Pre-allocated floating aether motes (deterministic seeded, zero GC)
const motes = new Array(MOTE_COUNT);

function initMotes() {
  for (let i = 0; i < MOTE_COUNT; i++) {
    // Spread motes primarily toward outer edges so they shine outside the center board
    const edgeSide = (i & 1) ? 1 : -1;
    const xBase = (i % 5 === 0)
      ? ((i * 37) % BG_W)
      : (80 + edgeSide * (46 + ((i * 19) % 32)));
    motes[i] = {
      x: Math.max(2, Math.min(BG_W - 3, xBase)),
      y: (i * 43) % BG_H,
      speed: 4.5 + (i % 5) * 2.4,
      phase: i * 0.7,
      size: (i % 7 === 0) ? 2 : 1
    };
  }
}

function buildStoneBackdropCache() {
  const c = document.createElement('canvas');
  c.width = BG_W;
  c.height = BG_H;
  const ctx = c.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = false;

  // Deep obsidian dungeon gradient bands (crisp 16-bit stepped bands, zero blur)
  ctx.fillStyle = '#080610';
  ctx.fillRect(0, 0, BG_W, BG_H);
  ctx.fillStyle = '#0c0917';
  ctx.fillRect(8, 12, BG_W - 16, BG_H - 24);
  ctx.fillStyle = '#100c1f';
  ctx.fillRect(20, 32, BG_W - 40, BG_H - 64);

  // Cathedral stone brick grid lines (subtle carved masonry)
  ctx.fillStyle = '#151029';
  for (let y = 0; y < BG_H; y += 16) {
    ctx.fillRect(0, y, BG_W, 1);
    const offset = ((y >> 4) & 1) ? 12 : 0;
    for (let x = offset; x < BG_W; x += 24) {
      ctx.fillRect(x, y, 1, 16);
    }
  }

  // Subtle corner cathedral archway pillars along outer viewport walls
  ctx.fillStyle = '#181230';
  ctx.fillRect(0, 0, 5, BG_H);
  ctx.fillRect(BG_W - 5, 0, 5, BG_H);
  ctx.fillStyle = '#241c44';
  ctx.fillRect(5, 0, 1, BG_H);
  ctx.fillRect(BG_W - 6, 0, 1, BG_H);

  // Carved stone notches along outer pillars
  ctx.fillStyle = '#0b0816';
  for (let y = 12; y < BG_H; y += 24) {
    ctx.fillRect(1, y, 3, 2);
    ctx.fillRect(BG_W - 4, y, 3, 2);
  }

  return c;
}

function drawPixelRing(ctx, cx, cy, r, dots, angleOffset, color) {
  ctx.fillStyle = color;
  for (let i = 0; i < dots; i++) {
    const a = angleOffset + (i / dots) * Math.PI * 2;
    const x = Math.round(cx + Math.cos(a) * r);
    const y = Math.round(cy + Math.sin(a) * r);
    if (x >= 0 && x < BG_W && y >= 0 && y < BG_H) {
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

function drawSpokeLine(ctx, x0, y0, x1, y1, color) {
  ctx.fillStyle = color;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(Math.abs(dx), Math.abs(dy)) | 0;
  for (let i = 0; i <= steps; i += 2) {
    const x = Math.round(x0 + (dx * i) / steps);
    const y = Math.round(y0 + (dy * i) / steps);
    if (x >= 0 && x < BG_W && y >= 0 && y < BG_H) {
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

export function triggerSanctuarySurge(color = '#38bdf8') {
  spinBoost = 3.2;
  surgeWave = 0.001;
  surgeColor = color;
}

export function initAmbientSanctuary(canvasEl) {
  bgCanvas = canvasEl;
  if (!bgCanvas) return;
  bgCanvas.width = BG_W;
  bgCanvas.height = BG_H;
  bgCtx = bgCanvas.getContext('2d', { alpha: false });
  bgCtx.imageSmoothingEnabled = false;

  if (!stoneCache) stoneCache = buildStoneBackdropCache();
  initMotes();

  if (!boundToBus) {
    boundToBus = true;
    on('SPELL_CAST', (ev) => {
      const t = ev?.spellType;
      const col = (t === 'VOID_COLLAPSE' || t === 'SHADOW_STEP' || t === 'ECLIPSE_DRAIN')
        ? '#c084fc'
        : (t === 'SOLAR_FLARE' || t === 'SANCTUARY_PULSE' || t === 'BLOOD_CORONATION' || t === 'OBELISK_SEAL')
          ? '#fde047'
          : (t === 'GRAVITY_WELL' ? '#818cf8' : (t === 'SIPHON_LANCE' ? '#ff4d79' : '#38bdf8'));
      triggerSanctuarySurge(col);
    });
    on('SOUL_BURN', () => {
      triggerSanctuarySurge('#e879f9');
    });
  }
}

export function updateAndRenderAmbientSanctuary(dt, elapsed, state) {
  if (!bgCtx || !stoneCache) return;

  // Update Astrolabe rotation & spell surge wave
  if (spinBoost > 0) {
    spinBoost = Math.max(0, spinBoost - dt * 2.8);
  }
  spinAngle += dt * (0.14 + spinBoost);

  if (surgeWave > 0) {
    surgeWave += dt * 1.45;
    if (surgeWave >= 1) surgeWave = 0;
  }

  // 1. Paint cached stone cathedral backdrop
  bgCtx.drawImage(stoneCache, 0, 0);

  const isWhite = !state || state.turn === 'w';
  const isCheck = state && (state.status === 'CHECK' || state.status === 'CHECKMATE');

  const ringOuterCol = isCheck ? '#7f1d1d' : (isWhite ? '#1b4754' : '#4a1732');
  const ringInnerCol = isCheck ? '#be123c' : (isWhite ? '#256170' : '#6b1d45');
  const spokeCol = isCheck ? '#4c0519' : (isWhite ? '#142f3d' : '#2e1026');
  const moteMain = isCheck ? '#ff4d79' : (isWhite ? '#5eead4' : '#f43f5e');
  const moteDim = isCheck ? '#9f1239' : (isWhite ? '#1f5763' : '#661a39');

  const cx = BG_W >> 1;
  const cy = BG_H >> 1;

  // 2. Grand Rotating Arcane Astrolabe behind the board
  for (let i = 0; i < 8; i++) {
    const a = spinAngle * 0.5 + (i * Math.PI) / 4;
    const x0 = Math.round(cx + Math.cos(a) * 42);
    const y0 = Math.round(cy + Math.sin(a) * 42);
    const x1 = Math.round(cx + Math.cos(a) * 76);
    const y1 = Math.round(cy + Math.sin(a) * 76);
    drawSpokeLine(bgCtx, x0, y0, x1, y1, spokeCol);
  }

  drawPixelRing(bgCtx, cx, cy, 74, 48, spinAngle, ringOuterCol);
  drawPixelRing(bgCtx, cx, cy, 62, 32, -spinAngle * 1.35, ringInnerCol);
  drawPixelRing(bgCtx, cx, cy, 46, 24, spinAngle * 0.85, spokeCol);

  // Orbiting cardinal astrolabe nodes (3x3 glowing diamonds)
  for (let i = 0; i < 4; i++) {
    const a = spinAngle + (i * Math.PI) / 2;
    const nx = Math.round(cx + Math.cos(a) * 74);
    const ny = Math.round(cy + Math.sin(a) * 74);
    if (nx >= 2 && nx < BG_W - 2 && ny >= 2 && ny < BG_H - 2) {
      bgCtx.fillStyle = moteMain;
      bgCtx.fillRect(nx, ny - 1, 1, 3);
      bgCtx.fillRect(nx - 1, ny, 3, 1);
    }
  }

  // 3. Expanding Full-Screen Spell Shockwave Ring
  if (surgeWave > 0) {
    const ease = 1 - (1 - surgeWave) * (1 - surgeWave);
    const rad = Math.round(24 + ease * 115);
    drawPixelRing(bgCtx, cx, cy, rad, 64, spinAngle * 2, surgeColor);
    if (surgeWave < 0.65) {
      drawPixelRing(bgCtx, cx, cy, Math.max(10, rad - 8), 44, -spinAngle * 2, '#ffffff');
    }
  }

  // 4. Floating Ambient Aether Dust Motes
  const twinkle = (elapsed * 4) | 0;
  for (let i = 0; i < MOTE_COUNT; i++) {
    const m = motes[i];
    m.y -= m.speed * dt;
    if (m.y < -2) m.y = BG_H + 2;
    const mx = Math.round(m.x + Math.sin(elapsed * 0.9 + m.phase) * 3);
    const my = Math.round(m.y);
    if (mx < 0 || mx >= BG_W || my < 0 || my >= BG_H) continue;
    bgCtx.fillStyle = ((twinkle + i) & 3) === 0 ? moteMain : moteDim;
    bgCtx.fillRect(mx, my, m.size, m.size);
  }

  // 5. Dithered Crimson Edge Vignette Pulse during CHECK / CHECKMATE
  if (isCheck) {
    const beat = (Math.sin(elapsed * 6.3) + 1) * 0.5;
    if (beat > 0.35) {
      bgCtx.fillStyle = beat > 0.72 ? '#be123c' : '#581024';
      for (let y = 0; y < BG_H; y += 2) {
        const xOff = (y & 2) ? 1 : 0;
        bgCtx.fillRect(6 + xOff, y, 1, 1);
        bgCtx.fillRect(8 + xOff, y, 1, 1);
        bgCtx.fillRect(BG_W - 7 - xOff, y, 1, 1);
        bgCtx.fillRect(BG_W - 9 - xOff, y, 1, 1);
      }
    }
  }
}
