import { GRID, PALETTE } from '../core/01-config.js';
import { createInitialState, sqToIdx } from '../core/02-state.js';
import { syncRitualsForTurn } from '../core/05-ritual-exec.js';
import { getSpriteCanvas } from '../render/12-pixel-sprites.js';

function alg(str) {
  const col = str.charCodeAt(0) - 97;
  const row = 8 - parseInt(str[1], 10);
  return sqToIdx(row, col);
}

function makePuzzleBoard(placements, mana, turn = 'w') {
  const s = createInitialState();
  s.board.fill(null);
  s.turn = turn;
  s.turnNumber = 1;
  s.enPassantSq = null;
  s.status = 'PLAYING';
  s.winner = null;
  s.history = [];
  s.mana = { w: mana.w || 0, b: mana.b || 0 };
  s.statuses = { frozen: {}, phased: {}, blockedTiles: {} };
  s.rituals = { auras: [], armed: [], pendingSurges: [] };

  let uid = 200;
  for (let i = 0; i < placements.length; i++) {
    const [sqName, type, color] = placements[i];
    s.board[alg(sqName)] = {
      id: `${color}_${type}_${uid++}`,
      type,
      color,
      hasMoved: true
    };
  }
  syncRitualsForTurn(null, s);
  return s;
}

export const QUICK_PUZZLES = [
  {
    id: 'railgun_pierce',
    title: '1. TEMBAKAN MERIAM LASER',
    goal: 'TEMBAK MERIAM LASER (4M) HANCURKAN e5 + e7!',
    checkSolved(evName, ev) {
      return evName === 'SPELL_CAST' && ev?.spellType === 'RAILGUN' && ev?.color === 'w';
    },
    build() {
      const s = makePuzzleBoard(
        [
          ['a1', 'k', 'w'], ['h8', 'k', 'b'],
          ['e1', 'r', 'w'], ['e2', 'q', 'w'],
          ['e5', 'p', 'b'], ['e7', 'q', 'b']
        ],
        { w: 5, b: 0 }
      );
      for (const r of s.rituals.armed) {
        if (r.type === 'RAILGUN' && r.color === 'w') r.ready = true;
      }
      return s;
    }
  },
  {
    id: 'soul_tether',
    title: '2. RANTAI JIWA (0 MANA)',
    goal: 'MAKAN MENTERI TERKUNCI DI e5 AGAR LAWAN DAPAT 0 MANA!',
    checkSolved(evName, ev) {
      return evName === 'PIECE_CAPTURED' && ev?.piece?.type === 'q' && Boolean(ev?.tetherBlockedMana);
    },
    build() {
      return makePuzzleBoard(
        [
          ['a1', 'k', 'w'], ['e8', 'k', 'b'],
          ['e2', 'r', 'w'], ['e5', 'q', 'b'],
          ['d7', 'p', 'b'], ['f7', 'p', 'b']
        ],
        { w: 0, b: 0 }
      );
    }
  },
  {
    id: 'fork_surge',
    title: '3. GARPU PETIR BERANTAI',
    goal: 'LOMPAT KUDA b5→c7, LALU PAKAI PETIR BERANTAI (3M)!',
    checkSolved(evName, ev) {
      return evName === 'SPELL_CAST' && ev?.spellType === 'CHAIN_LIGHT' && ev?.color === 'w';
    },
    build() {
      return makePuzzleBoard(
        [
          ['h3', 'k', 'w'], ['f3', 'p', 'w'], ['h8', 'k', 'b'],
          ['b5', 'n', 'w'], ['b6', 'p', 'w'],
          ['a8', 'r', 'b'], ['e8', 'q', 'b']
        ],
        { w: 4, b: 0 }
      );
    }
  }
];

export function buildPuzzleState(puzzleId) {
  const found = QUICK_PUZZLES.find((p) => p.id === puzzleId);
  return found ? { puzzle: found, state: found.build() } : null;
}

// --- Procedural Pixel Mini-Diagrams for Arcane Codex (48x48 integer canvas, 0 external assets) ---
function drawCodexDiagram(canvas, kind) {
  canvas.width = 48;
  canvas.height = 48;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  // Mini 4x4 dungeon grid (12x12 per cell)
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? PALETTE.tileLight : PALETTE.tileDark;
      ctx.fillRect(c * 12, r * 12, 12, 12);
    }
  }

  const dot = (c, r, col, sz = 6) => {
    const ox = c * 12 + ((12 - sz) >> 1);
    const oy = r * 12 + ((12 - sz) >> 1);
    ctx.fillStyle = PALETTE.outline;
    ctx.fillRect(ox - 1, oy - 1, sz + 2, sz + 2);
    ctx.fillStyle = col;
    ctx.fillRect(ox, oy, sz, sz);
  };

  if (kind === 'RAILGUN') {
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(17, 4, 2, 40);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(18, 4, 1, 40);
    dot(1, 3, '#5eead4');
    dot(1, 2, '#5eead4');
    dot(1, 1, '#ff4d79');
    dot(1, 0, '#ff4d79');
  } else if (kind === 'VOID_COLLAPSE') {
    ctx.fillStyle = '#c084fc';
    for (let i = 0; i <= 24; i += 2) {
      ctx.fillRect(6 + i, 42 - i, 2, 2);
      ctx.fillRect(42 - i, 42 - i, 2, 2);
      ctx.fillRect(6 + i, 41, 2, 2);
    }
    dot(0, 3, '#5eead4', 5);
    dot(3, 3, '#5eead4', 5);
    dot(1, 0, '#5eead4', 5);
    dot(1, 2, '#ff4d79', 6);
    ctx.fillStyle = '#a855f7';
    ctx.fillRect(13, 25, 10, 1);
    ctx.fillRect(13, 34, 10, 1);
  } else if (kind === 'AEGIS_WALL') {
    ctx.fillStyle = '#fde047';
    for (let i = 0; i < 3; i++) {
      ctx.fillRect(i * 12 + 1, (3 - i) * 12 + 1, 10, 10);
      dot(i, 3 - i, '#5eead4', 6);
    }
  } else if (kind === 'SOUL_TETHER') {
    ctx.fillStyle = '#e11d48';
    for (let y = 8; y < 40; y += 4) ctx.fillRect(17, y, 2, 2);
    dot(1, 0, '#fde047', 6); // King
    dot(1, 1, '#c026d3', 6); // Pinned
    dot(1, 3, '#5eead4', 6); // Pinner
  } else if (kind === 'CHAIN_LIGHT') {
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(18, 22, 12, 2);
    ctx.fillRect(18, 10, 2, 14);
    ctx.fillRect(28, 10, 2, 14);
    dot(2, 2, '#5eead4', 6);
    dot(1, 0, '#7dd3fc', 6);
    dot(3, 0, '#ff4d79', 6);
  } else if (kind === 'PHASE_SHIFT') {
    ctx.fillStyle = '#fde047';
    ctx.fillRect(17, 6, 2, 36);
    dot(1, 3, '#5eead4', 6);
    dot(2, 2, '#e879f9', 6);
    dot(1, 0, '#ff4d79', 6);
  } else if (kind === 'BASTION_LINK') {
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(8, 29, 32, 3);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(8, 30, 32, 1);
    dot(0, 2, '#5eead4', 6);
    dot(3, 2, '#5eead4', 6);
  } else if (kind === 'ECLIPSE_CROSS') {
    ctx.fillStyle = '#c084fc';
    for (let i = 0; i < 36; i += 2) {
      ctx.fillRect(6 + i, 42 - i, 2, 2);
      ctx.fillRect(42 - i, 42 - i, 2, 2);
    }
    dot(0, 3, '#5eead4', 5);
    dot(3, 3, '#5eead4', 5);
    dot(1, 1, '#e879f9', 6);
  } else if (kind === 'SIPHON_LANCE') {
    ctx.fillStyle = '#ff4d79';
    ctx.fillRect(17, 4, 2, 40);
    dot(1, 3, '#5eead4', 6);
    dot(1, 1, '#fde047', 6);
    dot(1, 0, '#ff4d79', 6);
  } else if (kind === 'SHADOW_STEP') {
    ctx.fillStyle = '#a855f7';
    ctx.fillRect(18, 17, 14, 2);
    dot(1, 1, '#c084fc', 5);
    dot(2, 1, '#5eead4', 6);
  } else if (kind === 'QUANTUM_SWAP') {
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(23, 2, 2, 44);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(8, 17, 32, 2);
    dot(0, 1, '#5eead4', 6);
    dot(3, 1, '#fde047', 6);
  } else if (kind === 'PRISM_PARRY') {
    ctx.fillStyle = '#67e8f9';
    for (let i = 0; i < 10; i++) ctx.fillRect(19 + i, 22 - i, 2, 2);
    dot(0, 2, '#5eead4', 5);
    dot(2, 2, '#5eead4', 5);
    dot(1, 1, '#ffffff', 6);
  } else if (kind === 'OBELISK_SEAL') {
    ctx.fillStyle = '#fde047';
    ctx.fillRect(14, 14, 8, 8);
    ctx.fillRect(26, 14, 8, 8);
    dot(0, 1, '#5eead4', 5);
    dot(3, 1, '#5eead4', 5);
  } else if (kind === 'GRAVITY_WELL') {
    ctx.fillStyle = '#818cf8';
    ctx.fillRect(18, 6, 12, 36);
    ctx.fillRect(6, 18, 36, 12);
    dot(1, 0, '#5eead4', 5);
    dot(0, 1, '#5eead4', 5);
    dot(3, 1, '#5eead4', 5);
    dot(1, 1, '#e879f9', 6);
  } else if (kind === 'BLOOD_CORONATION') {
    ctx.fillStyle = '#ff4d79';
    ctx.fillRect(10, 28, 10, 2);
    ctx.fillRect(28, 28, 10, 2);
    dot(0, 2, '#ff4d79', 5);
    dot(2, 2, '#ff4d79', 5);
    dot(1, 1, '#fde047', 7);
  } else if (kind === 'SOLAR_FLARE') {
    ctx.fillStyle = '#fde047';
    ctx.fillRect(6, 6, 36, 2);
    ctx.fillRect(6, 40, 36, 2);
    ctx.fillRect(6, 6, 2, 36);
    ctx.fillRect(40, 6, 2, 36);
    dot(1, 1, '#fde047', 7);
    dot(0, 1, '#5eead4', 5);
    dot(2, 1, '#5eead4', 5);
  }
}

const CODEX_TABS = [
  {
    id: 'rules',
    label: 'ATURAN & MANA',
    items: [
      {
        title: '3 ATURAN UTAMA',
        badge: 'INTI',
        text: '100% PASTI (tanpa hoki/acak). RAJA KEBAL SIHIR: Raja tidak bisa mati kena sihir, menang tetap harus Skakmat! JEDA 1 GILIRAN: Ritual Besar harus bertahan 1 giliran lawan sebelum bisa ditembakkan.'
      },
      {
        title: 'PANEN MANA (GAMBIT MANA)',
        badge: 'MAKS 12',
        text: 'Saat bidakmu dimakan lawan, KAMU justru dapat Mana: Pion=1, Kuda/Gajah=3, Benteng=5, Menteri=9. Semakin terdesak, semakin kuat sihirmu untuk membalikkan keadaan!'
      },
      {
        title: 'BAKAR JIWA & PUTUS RITUAL',
        badge: 'TAKTIK',
        text: 'BAKAR JIWA: Korbankan 1 bidak sendiri (bukan Raja) untuk langsung dapat Mana. PUTUS RITUAL (+1M): Kalau langkahmu merusak formasi ritual lawan, kamu dapat bonus +1 Mana!'
      },
      {
        title: 'GELOMBANG ROKADE',
        badge: '0 MANA',
        text: 'Saat melakukan Rokade, otomatis muncul gelombang emas yang mendorong mundur semua bidak musuh di jarak 2 petak dari Raja sebanyak 1 petak.'
      }
    ]
  },
  {
    id: 'major',
    label: 'RITUAL BESAR',
    items: [
      {
        title: 'MERIAM LASER (RAILGUN)',
        badge: '4M • 1 GILIRAN',
        diagram: 'RAILGUN',
        text: 'Sejajarkan 2 bidak geser (Benteng+Benteng, Benteng+Menteri, atau Gajah+Menteri) tanpa halangan. Menembak lurus menghancurkan penghalang pertama + 1 musuh di belakangnya. Berhenti jika kena Perisai Aegis atau Raja.'
      },
      {
        title: 'LUBANG HITAM (VOID)',
        badge: '6M • 1 GILIRAN',
        diagram: 'VOID_COLLAPSE',
        text: 'Bentuk segitiga terbuka dari 3 bidak (bukan pion) yang mengurung musuh di dalamnya. Menghancurkan 1 musuh lalu menyegel petak itu selama 2 giliran.'
      },
      {
        title: 'CERMIN PANTUL',
        badge: '3M • 1 GILIRAN',
        diagram: 'PRISM_PARRY',
        text: 'Bentuk huruf V diagonal (minimal 1 Gajah) mengapit 1 petak kosong. Memasang cermin 1 giliran yang memantulkan Meriam Laser lawan 180° balik ke penembaknya atau menggagalkan Lubang Hitam!'
      },
      {
        title: 'TEMBOK OBELISK',
        badge: '4M • 1 GILIRAN',
        diagram: 'OBELISK_SEAL',
        text: '2 bidak sejajar lurus (bukan 2 Benteng) mengapit tepat 2 petak kosong. Membangkitkan 2 pilar batu selama 3 giliran yang menghalangi bidak geser & Laser (Kuda tetap bisa melompat!).'
      },
      {
        title: 'PUSARAN GRAVITASI',
        badge: '5M • 1 GILIRAN',
        diagram: 'GRAVITY_WELL',
        text: '3 bidak berjarak 2 petak (atas/bawah/kiri/kanan) mengelilingi 1 petak pusat kosong. Menarik semua bidak dalam kotak 5×5 mendekat 1 petak—yang bertabrakan langsung hancur! Raja tetap aman.'
      },
      {
        title: 'PENOBATAN DARAH',
        badge: '5M • 1 GILIRAN',
        diagram: 'BLOOD_CORONATION',
        text: '3 Pion membentuk tombak segitiga rapat (▲). Mengorbankan 2 pion sayap agar pion ujung berubah jadi Gajah (petak terang) atau Kuda (petak gelap) + membekukan musuh di 3×3!'
      },
      {
        title: 'SUAR SURYA',
        badge: '6M • 1 GILIRAN',
        diagram: 'SOLAR_FLARE',
        text: 'Raja didampingi minimal 2 bidak bukan pion yang menempel di sebelahnya. Memancarkan gelombang 7×7 yang menghapus segel/cermin/hantu lawan, menyembuhkan beku kawan & mendorong musuh!'
      }
    ]
  },
  {
    id: 'auras',
    label: 'AURA & KOMBO',
    items: [
      {
        title: 'PERISAI AEGIS (PASIF)',
        badge: '0 MANA',
        diagram: 'AEGIS_WALL',
        text: 'Sambungkan minimal 3 Pion secara diagonal. Mereka kebal hancur oleh sihir dan memblokir tembusan Meriam Laser.'
      },
      {
        title: 'RANTAI JIWA (PASIF)',
        badge: '0 MANA',
        diagram: 'SOUL_TETHER',
        text: 'Bidak yang terkena Pin Mutlak ke Rajanya tidak bisa ikut ritual dan menghasilkan 0 Mana saat dimakan!'
      },
      {
        title: 'RANTAI BENTENG (PASIF)',
        badge: '0 MANA',
        diagram: 'BASTION_LINK',
        text: 'Hubungkan 2 Benteng sekutu secara lurus tanpa halangan. Jika salah satunya dimakan, kamu dapat bonus +2 Mana dan pemakannya langsung Beku 1 giliran!'
      },
      {
        title: 'SALIB GERHANA (PASIF)',
        badge: '0 MANA',
        diagram: 'ECLIPSE_CROSS',
        text: '2 Gajah yang jalur diagonal kosongnya berpotongan di 1 petak X. Musuh (bukan Raja) yang mendarat di petak X itu kehilangan 1 Mana untukmu!'
      },
      {
        title: 'PETIR BERANTAI (KOMBO)',
        badge: '3M • INSTAN',
        diagram: 'CHAIN_LIGHT',
        text: 'Aktif setelah langkah Garpu (mengancam ≥2 bidak mahal lawan). Langsung membekukan 1 target (bukan Raja) selama 1 giliran.'
      },
      {
        title: 'WUJUD HANTU (KOMBO)',
        badge: '2M • INSTAN',
        diagram: 'PHASE_SHIFT',
        text: 'Aktif setelah Serangan Terbuka (Discovered Attack). Membuat bidak yang baru bergerak kebal dimakan selama 1 giliran lawan.'
      },
      {
        title: 'TOMBAK SEDOT (KOMBO)',
        badge: '2M • INSTAN',
        diagram: 'SIPHON_LANCE',
        text: 'Aktif saat menusuk lurus 2 musuh sekaligus (Skewer). Mencuri 2 Mana langsung dari altar lawan + membekukan bidak di belakangnya!'
      },
      {
        title: 'LANGKAH BAYANGAN (KOMBO)',
        badge: '3M • INSTAN',
        diagram: 'SHADOW_STEP',
        text: 'Aktif setelah Kuda memakan bidak lawan. Kuda bisa langsung bergeser 1 petak kosong (atas/bawah/kiri/kanan) untuk kabur atau menyergap!'
      },
      {
        title: 'TUKAR CERMIN (KOMBO)',
        badge: '4M • INSTAN',
        diagram: 'QUANTUM_SWAP',
        text: 'Aktif saat bidak (bukan Raja) mendarat di posisi cermin kiri-kanan (a↔h..d↔e) dari bidak kawan. Langsung menukar posisi keduanya!'
      }
    ]
  }
];

let titleEl = null;
let codexEl = null;
let bgCanvas = null;
let bgRaf = null;
let titleVisible = false;
let titleDraft = { difficulty: 'arcanist', humanColor: 'w' };
let uiCallbacks = {};

function startTitleBackdropLoop() {
  if (bgRaf || !bgCanvas) return;
  const ctx = bgCanvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const W = 120;
  const H = 160;
  bgCanvas.width = W;
  bgCanvas.height = H;

  // 28 deterministic floating pixel rune motes
  const motes = [];
  for (let i = 0; i < 28; i++) {
    motes.push({
      x: ((i * 37 + 13) % W),
      y: ((i * 53 + 7) % H),
      speed: 6 + (i % 5) * 3,
      col: i % 3 === 0 ? '#5eead4' : (i % 3 === 1 ? '#f7c948' : '#a855f7'),
      size: i % 4 === 0 ? 2 : 1
    });
  }

  let last = performance.now();
  function frame(now) {
    if (!titleVisible) {
      bgRaf = null;
      return;
    }
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;

    ctx.fillStyle = PALETTE.voidBg;
    ctx.fillRect(0, 0, W, H);

    // Subtle faint arcane grid lines
    ctx.fillStyle = '#141026';
    for (let x = 0; x < W; x += 12) ctx.fillRect(x, 0, 1, H);
    for (let y = 0; y < H; y += 12) ctx.fillRect(0, y, W, 1);

    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      m.y -= m.speed * dt;
      if (m.y < -2) m.y = H + 2;
      ctx.fillStyle = m.col;
      ctx.fillRect(m.x | 0, m.y | 0, m.size, m.size);
    }

    bgRaf = requestAnimationFrame(frame);
  }
  bgRaf = requestAnimationFrame(frame);
}

function paintTitleEmblem(canvas) {
  canvas.width = 64;
  canvas.height = 24;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, 64, 24);

  const r = getSpriteCanvas('r', 'w');
  const k = getSpriteCanvas('k', 'w');
  const q = getSpriteCanvas('q', 'b');
  if (r) ctx.drawImage(r, 4, 4);
  if (k) ctx.drawImage(k, 24, 2);
  if (q) ctx.drawImage(q, 44, 4);
}

export function initTitleAndCodex(callbacks = {}) {
  uiCallbacks = callbacks;
  const app = document.getElementById('app');

  // --- 1. TITLE SCREEN OVERLAY ---
  titleEl = document.createElement('section');
  titleEl.id = 'title-screen';
  titleEl.className = 'title-screen';

  bgCanvas = document.createElement('canvas');
  bgCanvas.className = 'title-bg-canvas';

  const card = document.createElement('div');
  card.className = 'title-card';

  const emblemCanvas = document.createElement('canvas');
  emblemCanvas.className = 'title-emblem';

  const h1 = document.createElement('h1');
  h1.className = 'title-logo';
  h1.textContent = 'ARCANE CHESS';

  const sub = document.createElement('div');
  sub.className = 'title-sub';
  sub.textContent = 'CATUR RITUAL SIHIR • 100% OFFLINE';

  const statsBar = document.createElement('div');
  statsBar.className = 'title-stats';

  // Bot Quick Config Row (Level + Color)
  const botConfig = document.createElement('div');
  botConfig.className = 'title-bot-config';

  const diffRow = document.createElement('div');
  diffRow.className = 'mode-seg-row';
  const diffBtns = {};
  for (const [id, label] of [['novice', 'PEMULA'], ['arcanist', 'PENYIHIR'], ['archmage', 'MAHASIHIR']]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pixel-btn secondary';
    b.textContent = label;
    b.addEventListener('click', () => {
      titleDraft.difficulty = id;
      syncTitleControls();
    });
    diffRow.appendChild(b);
    diffBtns[id] = b;
  }

  const colorRow = document.createElement('div');
  colorRow.className = 'mode-seg-row';
  const btnW = document.createElement('button');
  btnW.type = 'button';
  btnW.className = 'pixel-btn secondary';
  btnW.textContent = 'MAIN PUTIH';
  const btnB = document.createElement('button');
  btnB.type = 'button';
  btnB.className = 'pixel-btn secondary';
  btnB.textContent = 'MAIN HITAM';
  btnW.addEventListener('click', () => { titleDraft.humanColor = 'w'; syncTitleControls(); });
  btnB.addEventListener('click', () => { titleDraft.humanColor = 'b'; syncTitleControls(); });
  colorRow.appendChild(btnW);
  colorRow.appendChild(btnB);

  const btnPlayBot = document.createElement('button');
  btnPlayBot.type = 'button';
  btnPlayBot.className = 'pixel-btn ready-glow title-main-btn';
  btnPlayBot.textContent = 'MAIN LAWAN BOT';
  btnPlayBot.addEventListener('click', () => {
    hideTitleScreen();
    if (uiCallbacks.onStartVsBot) {
      uiCallbacks.onStartVsBot({ ...titleDraft });
    }
  });

  botConfig.appendChild(btnPlayBot);
  botConfig.appendChild(diffRow);
  botConfig.appendChild(colorRow);

  const btnPassPlay = document.createElement('button');
  btnPassPlay.type = 'button';
  btnPassPlay.className = 'pixel-btn arcane title-main-btn';
  btnPassPlay.textContent = 'MAIN BERDUA (1 LAYAR)';
  btnPassPlay.addEventListener('click', () => {
    hideTitleScreen();
    if (uiCallbacks.onStartPassPlay) uiCallbacks.onStartPassPlay();
  });

  // Quick Puzzles drawer
  const puzzleWrap = document.createElement('div');
  puzzleWrap.className = 'title-puzzles';
  const puzzleTitle = document.createElement('div');
  puzzleTitle.className = 'mode-section-label';
  puzzleTitle.textContent = 'LATIHAN TEKA-TEKI SIHIR';
  const puzzleGrid = document.createElement('div');
  puzzleGrid.className = 'puzzle-btn-col';
  const puzzleBtns = {};
  for (const p of QUICK_PUZZLES) {
    const pb = document.createElement('button');
    pb.type = 'button';
    pb.className = 'pixel-btn secondary puzzle-btn';
    pb.textContent = p.title;
    pb.addEventListener('click', () => {
      hideTitleScreen();
      if (uiCallbacks.onStartPuzzle) uiCallbacks.onStartPuzzle(p.id);
    });
    puzzleGrid.appendChild(pb);
    puzzleBtns[p.id] = pb;
  }
  puzzleWrap.appendChild(puzzleTitle);
  puzzleWrap.appendChild(puzzleGrid);

  const btnCodex = document.createElement('button');
  btnCodex.type = 'button';
  btnCodex.className = 'pixel-btn burn title-main-btn';
  btnCodex.textContent = 'BUKU PANDUAN SIHIR';
  btnCodex.addEventListener('click', () => openCodex());

  card.appendChild(emblemCanvas);
  card.appendChild(h1);
  card.appendChild(sub);
  card.appendChild(statsBar);
  card.appendChild(botConfig);
  card.appendChild(btnPassPlay);
  card.appendChild(puzzleWrap);
  card.appendChild(btnCodex);

  titleEl.appendChild(bgCanvas);
  titleEl.appendChild(card);
  app.appendChild(titleEl);

  function syncTitleControls() {
    for (const id of Object.keys(diffBtns)) {
      diffBtns[id].classList.toggle('is-selected', titleDraft.difficulty === id);
    }
    btnW.classList.toggle('is-selected', titleDraft.humanColor === 'w');
    btnB.classList.toggle('is-selected', titleDraft.humanColor === 'b');
  }

  titleEl._updateView = (stats = {}, prefs = {}) => {
    paintTitleEmblem(emblemCanvas);
    if (prefs.difficulty) titleDraft.difficulty = prefs.difficulty;
    if (prefs.humanColor) titleDraft.humanColor = prefs.humanColor;
    syncTitleControls();

    const solved = Array.isArray(stats.puzzlesSolved) ? stats.puzzlesSolved : [];
    statsBar.textContent =
      `MAIN ${stats.matches || 0} • MENANG ${stats.humanWins || 0} • SIHIR ${stats.spellsCast || 0} • TEKA-TEKI ${solved.length}/${QUICK_PUZZLES.length}`;

    for (const p of QUICK_PUZZLES) {
      const done = solved.includes(p.id);
      puzzleBtns[p.id].textContent = done ? `★ ${p.title} [SELESAI]` : p.title;
      puzzleBtns[p.id].classList.toggle('is-selected', done);
    }
  };

  // --- 2. BUKU PANDUAN SIHIR MODAL ---
  codexEl = document.createElement('div');
  codexEl.id = 'codex-modal';
  codexEl.className = 'hud-modal-backdrop codex-backdrop';

  const codexBox = document.createElement('div');
  codexBox.className = 'hud-modal-box codex-box';

  const codexHeader = document.createElement('div');
  codexHeader.className = 'codex-header';
  const codexTitle = document.createElement('span');
  codexTitle.className = 'hud-modal-title';
  codexTitle.textContent = 'BUKU PANDUAN SIHIR';
  const codexClose = document.createElement('button');
  codexClose.type = 'button';
  codexClose.className = 'pixel-btn secondary';
  codexClose.textContent = 'TUTUP';
  codexClose.addEventListener('click', () => closeCodex());
  codexHeader.appendChild(codexTitle);
  codexHeader.appendChild(codexClose);

  const tabRow = document.createElement('div');
  tabRow.className = 'mode-seg-row';
  const codexBody = document.createElement('div');
  codexBody.className = 'codex-body';

  const tabBtns = {};
  let activeTab = 'rules';

  function renderCodexTab(tabId) {
    activeTab = tabId;
    for (const t of CODEX_TABS) {
      tabBtns[t.id].classList.toggle('is-selected', t.id === activeTab);
    }
    codexBody.innerHTML = '';
    const tab = CODEX_TABS.find((t) => t.id === activeTab) || CODEX_TABS[0];

    for (const item of tab.items) {
      const entry = document.createElement('div');
      entry.className = 'codex-entry';

      if (item.diagram) {
        const diagCanvas = document.createElement('canvas');
        diagCanvas.className = 'codex-diagram';
        drawCodexDiagram(diagCanvas, item.diagram);
        entry.appendChild(diagCanvas);
      }

      const content = document.createElement('div');
      content.className = 'codex-entry-text';

      const top = document.createElement('div');
      top.className = 'codex-entry-head';
      top.innerHTML = `<strong>${item.title}</strong><span class="codex-badge">${item.badge}</span>`;

      const p = document.createElement('p');
      p.textContent = item.text;

      content.appendChild(top);
      content.appendChild(p);
      entry.appendChild(content);
      codexBody.appendChild(entry);
    }
  }

  for (const t of CODEX_TABS) {
    const tb = document.createElement('button');
    tb.type = 'button';
    tb.className = 'pixel-btn secondary';
    tb.textContent = t.label;
    tb.addEventListener('click', () => renderCodexTab(t.id));
    tabRow.appendChild(tb);
    tabBtns[t.id] = tb;
  }

  codexBox.appendChild(codexHeader);
  codexBox.appendChild(tabRow);
  codexBox.appendChild(codexBody);
  codexEl.appendChild(codexBox);

  codexEl.addEventListener('click', (e) => {
    if (e.target === codexEl) closeCodex();
  });

  app.appendChild(codexEl);
  renderCodexTab('rules');
}

export function showTitleScreen(stats, prefs) {
  if (!titleEl) return;
  titleVisible = true;
  if (titleEl._updateView) titleEl._updateView(stats, prefs);
  titleEl.classList.add('open');
  startTitleBackdropLoop();
}

export function hideTitleScreen() {
  if (!titleEl) return;
  titleVisible = false;
  titleEl.classList.remove('open');
}

export function openCodex() {
  if (codexEl) codexEl.classList.add('open');
}

export function closeCodex() {
  if (codexEl) codexEl.classList.remove('open');
}
