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
    title: '1. PIERCING RAILGUN',
    goal: 'FIRE ARMED RAILGUN (4M) TO SHATTER e5 + e7!',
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
    title: '2. SOUL TETHER DENIAL',
    goal: 'CAPTURE PINNED QUEEN ON e5 FOR 0 MANA DENIAL!',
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
    title: '3. ROYAL FORK SURGE',
    goal: 'FORK WITH Nb5→c7, THEN CAST CHAIN LIGHTNING (3M)!',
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
    dot(1, 3, '#5eead4', 6); // Slider
    dot(2, 2, '#e879f9', 6); // Phased mover
    dot(1, 0, '#ff4d79', 6); // Discovered target
  }
}

const CODEX_TABS = [
  {
    id: 'rules',
    label: 'LAWS & MANA',
    items: [
      {
        title: '3 GOLDEN LAWS',
        badge: 'CORE',
        text: 'ZERO RNG (100% deterministic). SOVEREIGN WARD: Kings can never be killed by spells—win by Checkmate! 1-TURN TELEGRAPH: Major Rituals must survive 1 enemy turn armed before casting.'
      },
      {
        title: 'BLOOD HARVEST (GAMBIT MANA)',
        badge: 'CAP 12',
        text: 'When your piece is captured, YOU gain Mana: Pawn=1, Knight/Bishop=3, Rook=5, Queen=9. Losing material fuels devastating ritual comebacks!'
      },
      {
        title: 'SOUL BURN & RITUAL BREAK',
        badge: 'TACTIC',
        text: 'SOUL BURN: Sacrifice an own non-King piece (replaces move) for instant Mana. RITUAL BREAK (+1M): Disrupting an enemy charging/armed Major Ritual grants +1 Mana!'
      },
      {
        title: 'SANCTUARY PULSE',
        badge: '0 MANA',
        text: 'Castling automatically emits a shockwave pushing all enemies within 2 squares of the King back by 1 empty square.'
      }
    ]
  },
  {
    id: 'major',
    label: 'MAJOR RITUALS',
    items: [
      {
        title: 'PIERCING RAILGUN',
        badge: '4M • 1T',
        diagram: 'RAILGUN',
        text: 'Align 2 friendly sliders (R+R, R+Q, B+Q) with a clear path between them. After 1 turn armed, fires a beam destroying the 1st blocker AND 1 non-King enemy behind it. Stops at Aegis Wall or King.'
      },
      {
        title: 'VOID COLLAPSE',
        badge: '6M • 1T',
        diagram: 'VOID_COLLAPSE',
        text: 'Form an unobstructed triangle with 3 non-pawn pieces trapping ≥1 non-King enemy inside. After 1 turn armed, destroys 1 target and seals that tile (blockedTiles) for 2 turns.'
      }
    ]
  },
  {
    id: 'auras',
    label: 'AURAS & SURGES',
    items: [
      {
        title: 'AEGIS WALL (PASSIVE)',
        badge: '0 MANA',
        diagram: 'AEGIS_WALL',
        text: 'Connect ≥3 friendly pawns diagonally. They become immune to spell destruction AND completely block Railgun penetration.'
      },
      {
        title: 'SOUL TETHER (PASSIVE)',
        badge: '0 MANA',
        diagram: 'SOUL_TETHER',
        text: 'Any piece under an Absolute Pin to its King is Soul Tethered: banned from joining rituals and yields 0 Mana when captured!'
      },
      {
        title: 'CHAIN LIGHTNING (SURGE)',
        badge: '3M • INSTANT',
        diagram: 'CHAIN_LIGHT',
        text: 'Triggered right after a move that Forks ≥2 enemies worth ≥3 (incl. Royal Fork). Cast immediately to Freeze 1 non-King target for 1 turn.'
      },
      {
        title: 'PHASE SHIFT (SURGE)',
        badge: '2M • INSTANT',
        diagram: 'PHASE_SHIFT',
        text: 'Triggered right after a Discovered Attack. Cast immediately to make the moving piece Phased (immune to capture, still blocks) for 1 enemy turn.'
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
  sub.textContent = 'GEOMETRIC RITUAL • GAMBIT MANA';

  const statsBar = document.createElement('div');
  statsBar.className = 'title-stats';

  // Bot Quick Config Row (Level + Color)
  const botConfig = document.createElement('div');
  botConfig.className = 'title-bot-config';

  const diffRow = document.createElement('div');
  diffRow.className = 'mode-seg-row';
  const diffBtns = {};
  for (const [id, label] of [['novice', 'NOVICE'], ['arcanist', 'ARCANIST'], ['archmage', 'ARCHMAGE']]) {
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
  btnW.textContent = 'PLAY WHITE';
  const btnB = document.createElement('button');
  btnB.type = 'button';
  btnB.className = 'pixel-btn secondary';
  btnB.textContent = 'PLAY BLACK';
  btnW.addEventListener('click', () => { titleDraft.humanColor = 'w'; syncTitleControls(); });
  btnB.addEventListener('click', () => { titleDraft.humanColor = 'b'; syncTitleControls(); });
  colorRow.appendChild(btnW);
  colorRow.appendChild(btnB);

  const btnPlayBot = document.createElement('button');
  btnPlayBot.type = 'button';
  btnPlayBot.className = 'pixel-btn ready-glow title-main-btn';
  btnPlayBot.textContent = 'PLAY VS BOT';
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
  btnPassPlay.textContent = 'PASS & PLAY (2P)';
  btnPassPlay.addEventListener('click', () => {
    hideTitleScreen();
    if (uiCallbacks.onStartPassPlay) uiCallbacks.onStartPassPlay();
  });

  // Quick Puzzles drawer
  const puzzleWrap = document.createElement('div');
  puzzleWrap.className = 'title-puzzles';
  const puzzleTitle = document.createElement('div');
  puzzleTitle.className = 'mode-section-label';
  puzzleTitle.textContent = 'QUICK ARCANE PUZZLES';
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
  btnCodex.textContent = 'ARCANE CODEX (GUIDE)';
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
      `MATCHES ${stats.matches || 0} • WINS ${stats.humanWins || 0} • SPELLS ${stats.spellsCast || 0} • PUZZLES ${solved.length}/${QUICK_PUZZLES.length}`;

    for (const p of QUICK_PUZZLES) {
      const done = solved.includes(p.id);
      puzzleBtns[p.id].textContent = done ? `★ ${p.title} [SOLVED]` : p.title;
      puzzleBtns[p.id].classList.toggle('is-selected', done);
    }
  };

  // --- 2. ARCANE CODEX MODAL ---
  codexEl = document.createElement('div');
  codexEl.id = 'codex-modal';
  codexEl.className = 'hud-modal-backdrop codex-backdrop';

  const codexBox = document.createElement('div');
  codexBox.className = 'hud-modal-box codex-box';

  const codexHeader = document.createElement('div');
  codexHeader.className = 'codex-header';
  const codexTitle = document.createElement('span');
  codexTitle.className = 'hud-modal-title';
  codexTitle.textContent = 'ARCANE CODEX';
  const codexClose = document.createElement('button');
  codexClose.type = 'button';
  codexClose.className = 'pixel-btn secondary';
  codexClose.textContent = 'CLOSE';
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
