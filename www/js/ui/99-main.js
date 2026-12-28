import { GRID } from '../core/01-config.js';
import { cloneState, createInitialState, getState, setState } from '../core/02-state.js';
import {
  applyMove,
  findKingSq,
  getLegalMoves,
  isPieceFrozen,
  isPiecePhased,
  oppositeColor,
  sqToAlgebraic
} from '../core/03-chess-rules.js';
import { scanBoardRituals } from '../core/04-ritual-detect.js';
import {
  executeMajorRitual,
  executeSoulBurn,
  executeTacticalSurge,
  getLegalSoulBurnSquares,
  processChessMoveTurn,
  syncRitualsForTurn
} from '../core/05-ritual-exec.js';
import { emit, on } from '../core/06-event-bus.js';
import {
  initPixelCanvas,
  startLoop,
  triggerFlash,
  triggerHitstop,
  triggerShake
} from '../render/10-pixel-canvas.js';
import {
  drawBoard,
  initBoardCache,
  isBoardFlipped,
  setBoardFlipped
} from '../render/11-board-render.js';
import { drawPiece, initSpriteAtlas } from '../render/12-pixel-sprites.js';
import { initTouchInput } from '../render/13-input-touch.js';
import { AI_PROFILES, chooseBestAction } from '../ai/41-bot-worker.js';
import { initAudio, isMuted, toggleMute } from '../audio/30-chiptune-sfx.js';
import { setVfxFlipped } from '../vfx/20-pixel-draw.js';
import {
  clearParticles,
  initParticlePool,
  renderParticles,
  spawnBurst,
  updateParticles
} from '../vfx/21-particle-pool.js';
import { renderAuras, renderForegroundAuras } from '../vfx/22-aura-layer.js';
import {
  clearSpellFx,
  initSpellFx,
  renderSpellFx,
  updateSpellFx
} from '../vfx/23-spell-fx.js';
import {
  clearBoardJuice,
  getPieceJuiceProps,
  getTurnSweepState,
  initBoardJuice,
  renderBoardJuiceOver,
  renderBoardJuiceUnder,
  spawnAfterimage,
  syncBoardJuiceState,
  triggerSummonCascade,
  updateBoardJuice
} from '../vfx/24-board-juice.js';
import {
  initAmbientSanctuary,
  updateAndRenderAmbientSanctuary
} from '../vfx/25-ambient-sanctuary.js';
import { initHud, renderHud, showBanner, tickHudPortraits } from './50-hud.js';
import {
  buildPuzzleState,
  initTitleAndCodex,
  openCodex,
  showTitleScreen
} from './51-title-codex.js';

// Pre-allocated UI & animation buffers (zero per-frame object allocations)
const overlay = {
  selectedSq: -1,
  hoverSq: -1,
  lastFrom: -1,
  lastTo: -1,
  checkKingSq: -1,
  legalCount: 0,
  legalTargets: new Int8Array(64),
  legalKinds: new Uint8Array(64),
  legalFlags: new Uint8Array(64),
  previewCount: 0,
  previewSquares: new Int8Array(64),
  previewKinds: new Uint8Array(64),
  previewManaCost: 0,
  previewManaColor: '',
  holoFormCount: 0,
  holoFormPairs: new Int8Array(16),
  holoBreakCount: 0,
  holoBreakSquares: new Int8Array(8),
  turnSweepProgress: -1,
  turnSweepDir: 1
};

const moveAnim = {
  active: false,
  elapsed: 0,
  duration: 0.14,
  piece: null,
  fromX: 0,
  fromY: 0,
  toX: 0,
  toY: 0,
  toSq: -1,
  hopHeight: 3,
  trailStep: 0,
  rookActive: false,
  rookPiece: null,
  rookFromX: 0,
  rookFromY: 0,
  rookToX: 0,
  rookToY: 0,
  rookToSq: -1
};

const landingFx = {
  active: false,
  elapsed: 0,
  duration: 0.18,
  cx: 0,
  cy: 0,
  color: '#f7c948',
  sq: -1,
  pieceType: 'p'
};

// Cached Tactical Hologram details per target square (computed once on piece tap!)
const tacticalHintCache = new Map();
let deferGameOverModal = false;
let gameOverModalTimer = null;

let selectedLegalMoves = [];
let pendingPromotion = null;
let dragOriginSq = -1;
let pendingDeselectSq = -1;

// Fase 2 Interactive Spell / Surge / Soul Burn UI State
let uiMode = 'NORMAL'; // 'NORMAL' | 'SURGE' | 'RITUAL_TARGET' | 'SOUL_BURN'
let activeSurge = null;
let selectedSurgeTargetSq = -1;
let selectedRitualId = null;
let selectedRayIndex = 0;
let selectedVoidTargetSq = -1;
let selectedBurnSq = -1;
let legalBurnSquares = [];
let inspectorText = '';

// Fase 4 & 5: Match Mode, Undo Stack, Puzzles & Safe localStorage Persistence
const PREFS_STORAGE_KEY = 'arcane_chess_prefs_v1';
const STATS_STORAGE_KEY = 'arcane_chess_stats_v1';
const MAX_UNDO_HISTORY = 120;

const matchConfig = {
  gameMode: '2p',         // '2p' | 'ai' | 'puzzle'
  difficulty: 'arcanist', // 'novice' | 'arcanist' | 'archmage'
  humanColor: 'w',        // 'w' | 'b'
  flipped: false,
  tabletop2p: true        // 180° face-to-face Player 2 dock rotation in 2P mode
};

const statsStore = {
  matches: 0,
  humanWins: 0,
  botWins: 0,
  draws: 0,
  spellsCast: 0,
  puzzlesSolved: []
};

const undoStack = [];
let activePuzzle = null;
let puzzleSolvedInSession = false;

let botWorker = null;
let workerUnavailable = false;
let botThinking = false;
let activeBotRequestId = 0;
let botWatchdogTimer = null;
let botFollowUpTimer = null;

function loadStorageJson(key) {
  try {
    const raw = window.localStorage?.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

function saveStorageJson(key, obj) {
  try {
    window.localStorage?.setItem(key, JSON.stringify(obj));
  } catch (_) {
    // Ignore storage quota/privacy restrictions on Android WebView
  }
}

function loadPrefsAndStats() {
  const savedPrefs = loadStorageJson(PREFS_STORAGE_KEY);
  if (savedPrefs && typeof savedPrefs === 'object') {
    if (savedPrefs.gameMode === 'ai' || savedPrefs.gameMode === '2p') {
      matchConfig.gameMode = savedPrefs.gameMode;
    }
    if (AI_PROFILES[savedPrefs.difficulty]) {
      matchConfig.difficulty = savedPrefs.difficulty;
    }
    if (savedPrefs.humanColor === 'w' || savedPrefs.humanColor === 'b') {
      matchConfig.humanColor = savedPrefs.humanColor;
    }
    if (typeof savedPrefs.flipped === 'boolean') {
      matchConfig.flipped = savedPrefs.flipped;
    }
    if (typeof savedPrefs.tabletop2p === 'boolean') {
      matchConfig.tabletop2p = savedPrefs.tabletop2p;
    }
  }

  const savedStats = loadStorageJson(STATS_STORAGE_KEY);
  if (savedStats && typeof savedStats === 'object') {
    statsStore.matches = savedStats.matches | 0;
    statsStore.humanWins = savedStats.humanWins | 0;
    statsStore.botWins = savedStats.botWins | 0;
    statsStore.draws = savedStats.draws | 0;
    statsStore.spellsCast = savedStats.spellsCast | 0;
    if (Array.isArray(savedStats.puzzlesSolved)) {
      statsStore.puzzlesSolved = savedStats.puzzlesSolved.filter((x) => typeof x === 'string');
    }
  }
}

function savePrefs() {
  saveStorageJson(PREFS_STORAGE_KEY, {
    gameMode: matchConfig.gameMode === 'puzzle' ? '2p' : matchConfig.gameMode,
    difficulty: matchConfig.difficulty,
    humanColor: matchConfig.humanColor,
    flipped: matchConfig.flipped,
    tabletop2p: matchConfig.tabletop2p
  });
}

function saveStats() {
  saveStorageJson(STATS_STORAGE_KEY, statsStore);
}

function applyBoardFlip(flag, persist = true) {
  const next = Boolean(flag);
  matchConfig.flipped = next;
  setBoardFlipped(next);
  setVfxFlipped(next);
  if (persist) savePrefs();
}

function pushUndoSnapshot(prevState) {
  undoStack.push(cloneState(prevState));
  if (undoStack.length > MAX_UNDO_HISTORY) {
    undoStack.shift();
  }
}

function canPerformUndo(state) {
  if (undoStack.length === 0 || botThinking) return false;
  if (matchConfig.gameMode === 'ai') {
    // Only allow undo if there is at least one human-turn snapshot in the stack
    return undoStack.some((snap) => snap.turn === matchConfig.humanColor);
  }
  return state.history.length > 0;
}

function performUndo() {
  const cur = getState();
  if (!canPerformUndo(cur)) return;

  cancelBotSearch();
  let restored = undoStack.pop();
  if (matchConfig.gameMode === 'ai') {
    while (undoStack.length > 0 && restored.turn !== matchConfig.humanColor) {
      restored = undoStack.pop();
    }
  }

  setState(restored);
  pendingPromotion = null;
  uiMode = 'NORMAL';
  activeSurge = null;
  selectedSurgeTargetSq = -1;
  selectedRitualId = null;
  selectedRayIndex = 0;
  selectedVoidTargetSq = -1;
  selectedBurnSq = -1;
  inspectorText = activePuzzle ? `TEKA-TEKI: ${activePuzzle.goal}` : '';

  clearSelection();
  clearPreview();
  clearGameOverDelay();
  moveAnim.active = false;
  moveAnim.rookActive = false;
  landingFx.active = false;
  clearParticles();
  clearSpellFx();
  clearBoardJuice();

  const lastHist = restored.history.length > 0 ? restored.history[restored.history.length - 1] : null;
  overlay.lastFrom = lastHist ? lastHist.from : -1;
  overlay.lastTo = lastHist ? lastHist.to : -1;
  syncCheckKingSq(restored);

  emitRitualsUpdated(restored);
  emit('STATE_CHANGED', { reason: 'UNDO', state: restored });
  showBanner('LANGKAH DIBATALKAN', 'gold', 700);
}

function clearGameOverDelay() {
  if (gameOverModalTimer) {
    clearTimeout(gameOverModalTimer);
    gameOverModalTimer = null;
  }
  deferGameOverModal = false;
}

function findCheckingAttackers(state, kingSq, attackerColor) {
  const attackers = [];
  if (kingSq < 0) return attackers;
  const kr = (kingSq / 8) | 0;
  const kc = kingSq % 8;
  const board = state.board;
  const blocked = state.statuses?.blockedTiles;
  const isBlocked = (sq) => {
    const b = blocked?.[sq];
    if (!b) return false;
    return typeof b === 'number' ? b > 0 : (b.turns || 0) > 0;
  };

  // Pawns
  const pawnRow = attackerColor === 'w' ? kr + 1 : kr - 1;
  if (pawnRow >= 0 && pawnRow < 8) {
    for (const dc of [-1, 1]) {
      const pc = kc + dc;
      if (pc >= 0 && pc < 8) {
        const sq = pawnRow * 8 + pc;
        const p = board[sq];
        if (p && p.color === attackerColor && p.type === 'p') attackers.push(sq);
      }
    }
  }

  // Knights
  const kDeltas = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
  for (let i = 0; i < kDeltas.length; i++) {
    const r = kr + kDeltas[i][0];
    const c = kc + kDeltas[i][1];
    if (r >= 0 && r < 8 && c >= 0 && c < 8) {
      const sq = r * 8 + c;
      const p = board[sq];
      if (p && p.color === attackerColor && p.type === 'n') attackers.push(sq);
    }
  }

  // Sliding pieces (Rook/Bishop/Queen)
  const dirs = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]];
  for (let d = 0; d < dirs.length; d++) {
    const dr = dirs[d][0];
    const dc = dirs[d][1];
    const isDiag = d >= 4;
    let r = kr + dr;
    let c = kc + dc;
    while (r >= 0 && r < 8 && c >= 0 && c < 8) {
      const sq = r * 8 + c;
      if (isBlocked(sq)) break;
      const p = board[sq];
      if (p) {
        if (p.color === attackerColor && (p.type === 'q' || (isDiag ? p.type === 'b' : p.type === 'r'))) {
          attackers.push(sq);
        }
        break;
      }
      r += dr;
      c += dc;
    }
  }
  return attackers;
}

function findBlockedEscapeSquares(state, kingSq) {
  const escapes = [];
  if (kingSq < 0) return escapes;
  const kr = (kingSq / 8) | 0;
  const kc = kingSq % 8;
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const r = kr + dr;
      const c = kc + dc;
      if (r < 0 || r >= 8 || c < 0 || c >= 8) continue;
      const sq = r * 8 + c;
      if (!state.board[sq]) escapes.push(sq);
    }
  }
  return escapes;
}

function emitGameOver(nextState) {
  clearGameOverDelay();
  const isMate = nextState.status === 'CHECKMATE';
  const defeatedKingSq = isMate
    ? findKingSq(nextState, nextState.winner === 'w' ? 'b' : 'w')
    : -1;
  const attackerSquares = isMate
    ? findCheckingAttackers(nextState, defeatedKingSq, nextState.winner)
    : [];
  const escapeSquares = isMate
    ? findBlockedEscapeSquares(nextState, defeatedKingSq)
    : [];

  if (isMate) {
    deferGameOverModal = true;
    gameOverModalTimer = setTimeout(() => {
      gameOverModalTimer = null;
      deferGameOverModal = false;
      rebuildPreviewAndHud();
    }, 980);
  }

  emit('GAME_OVER', {
    status: nextState.status,
    winner: nextState.winner,
    defeatedKingSq,
    attackerSquares,
    escapeSquares,
    state: nextState
  });
}

function sqX(sq) {
  const vsq = isBoardFlipped() ? (63 - sq) : sq;
  return GRID.OFFSET_X + (vsq % 8) * GRID.TILE_SIZE;
}

function sqY(sq) {
  const vsq = isBoardFlipped() ? (63 - sq) : sq;
  return GRID.OFFSET_Y + ((vsq / 8) | 0) * GRID.TILE_SIZE;
}

function isGameOver(state) {
  return (
    state.status === 'CHECKMATE' ||
    state.status === 'STALEMATE' ||
    state.status === 'DRAW'
  );
}

function isBotTurn(state) {
  return (
    matchConfig.gameMode === 'ai' &&
    !isGameOver(state) &&
    state.turn !== matchConfig.humanColor
  );
}

function clearBotTimers() {
  if (botWatchdogTimer) {
    clearTimeout(botWatchdogTimer);
    botWatchdogTimer = null;
  }
  if (botFollowUpTimer) {
    clearTimeout(botFollowUpTimer);
    botFollowUpTimer = null;
  }
}

function terminateBotWorker() {
  if (botWorker) {
    try {
      botWorker.terminate();
    } catch (_) {
      // Ignore termination errors
    }
    botWorker = null;
  }
}

function cancelBotSearch() {
  activeBotRequestId++;
  clearBotTimers();
  if (botThinking) {
    botThinking = false;
    // GUARD: Terminate in-flight worker search immediately on reset/mode switch
    terminateBotWorker();
  }
}

function ensureBotWorker() {
  if (botWorker) return botWorker;
  if (workerUnavailable || typeof Worker === 'undefined') return null;
  try {
    // GUARD: Relative ES module Worker URL works cleanly on localhost & Android Capacitor WebView
    const workerUrl = new URL('../ai/41-bot-worker.js', import.meta.url);
    botWorker = new Worker(workerUrl, { type: 'module' });
    botWorker.onmessage = (event) => {
      const msg = event?.data;
      if (!msg || msg.requestId !== activeBotRequestId) return;
      clearBotTimers();
      botThinking = false;
      if (msg.type === 'BEST_ACTION') {
        executeBotDecision(msg.action, msg.followUpSurge, msg.quip, msg.requestId);
      } else {
        executeBotFallbackMove();
      }
    };
    botWorker.onerror = () => {
      const reqId = activeBotRequestId;
      clearBotTimers();
      terminateBotWorker();
      workerUnavailable = true;
      if (botThinking) {
        runFallbackBotThink(reqId);
      }
    };
    return botWorker;
  } catch (_) {
    workerUnavailable = true;
    return null;
  }
}

function executeBotFallbackMove() {
  const state = getState();
  if (!isBotTurn(state)) {
    rebuildPreviewAndHud();
    return;
  }
  const legal = getLegalMoves(state);
  if (legal.length > 0) {
    commitMove(legal[0], { fromBot: true });
  } else {
    rebuildPreviewAndHud();
  }
}

function runFallbackBotThink(requestId) {
  setTimeout(() => {
    if (requestId !== activeBotRequestId) return;
    const state = getState();
    botThinking = false;
    if (!isBotTurn(state)) {
      rebuildPreviewAndHud();
      return;
    }
    const profile = AI_PROFILES[matchConfig.difficulty] || AI_PROFILES.arcanist;
    const result = chooseBestAction(state, {
      difficulty: matchConfig.difficulty,
      timeBudgetMs: Math.min(450, profile.timeBudgetMs)
    });
    executeBotDecision(result.action, result.followUpSurge, result.quip, requestId);
  }, 60);
}

function executeBotDecision(action, followUpSurge, quip, requestId) {
  const state = getState();
  if (!isBotTurn(state)) {
    rebuildPreviewAndHud();
    return;
  }

  if (!action) {
    executeBotFallbackMove();
    return;
  }

  if (action.kind === 'MAJOR_RITUAL') {
    const applied = commitMajorRitualDirect(action.ritualId, {
      rayIndex: action.rayIndex,
      targetSq: action.targetSq,
      quip
    });
    if (!applied) executeBotFallbackMove();
    return;
  }

  if (action.kind === 'SOUL_BURN') {
    const applied = commitSoulBurnDirect(action.sq, quip);
    if (!applied) executeBotFallbackMove();
    return;
  }

  if (action.kind === 'MOVE') {
    const candidates = getLegalMoves(state, action.from).filter((m) => m.to === action.to);
    const chosen = action.promotion
      ? candidates.find((m) => m.promotion === action.promotion) || candidates[0]
      : candidates[0];

    if (!chosen) {
      executeBotFallbackMove();
      return;
    }

    commitMove(chosen, { fromBot: true });

    // If bot decided to chain a Tactical Surge (CHAIN_LIGHT / PHASE_SHIFT), cast smoothly after move lands
    if (followUpSurge && !isGameOver(getState())) {
      botFollowUpTimer = setTimeout(() => {
        if (requestId !== activeBotRequestId) return;
        commitBotSurge(followUpSurge, quip);
      }, 280);
    }
    return;
  }

  executeBotFallbackMove();
}

function scheduleBotTurn(beatDelayMs = 180) {
  const state = getState();
  if (!isBotTurn(state) || uiMode === 'SURGE' || pendingPromotion || botThinking) {
    return;
  }

  const reqId = ++activeBotRequestId;
  botThinking = true;
  clearSelection();
  rebuildPreviewAndHud();

  const profile = AI_PROFILES[matchConfig.difficulty] || AI_PROFILES.arcanist;
  const worker = ensureBotWorker();

  // GUARD: Hard UI-side watchdog guarantees bot can NEVER hang indefinitely
  botWatchdogTimer = setTimeout(() => {
    if (reqId !== activeBotRequestId || !botThinking) return;
    terminateBotWorker();
    botThinking = false;
    executeBotFallbackMove();
  }, profile.timeBudgetMs + beatDelayMs + 2200);

  if (worker) {
    // Allow move or extended spell charge-up animation to breathe before bot responds
    setTimeout(() => {
      if (reqId !== activeBotRequestId || !botThinking) return;
      worker.postMessage({
        type: 'THINK',
        requestId: reqId,
        state: getState(),
        difficulty: matchConfig.difficulty,
        aiColor: state.turn,
        timeBudgetMs: profile.timeBudgetMs
      });
    }, beatDelayMs);
  } else {
    setTimeout(() => runFallbackBotThink(reqId), Math.max(0, beatDelayMs - 60));
  }
}

function syncCheckKingSq(state) {
  if (state.status === 'CHECK' || state.status === 'CHECKMATE') {
    overlay.checkKingSq = findKingSq(state, state.turn);
  } else {
    overlay.checkKingSq = -1;
  }
}

function clearSelection() {
  overlay.selectedSq = -1;
  overlay.hoverSq = -1;
  overlay.legalCount = 0;
  overlay.holoFormCount = 0;
  overlay.holoBreakCount = 0;
  selectedLegalMoves = [];
  tacticalHintCache.clear();
}

function clearPreview() {
  overlay.previewCount = 0;
  overlay.previewManaCost = 0;
  overlay.previewManaColor = '';
}

function addPreview(sq, kind) {
  if (sq < 0 || sq > 63 || overlay.previewCount >= 64) return;
  // Overwrite if higher priority on same square
  for (let i = 0; i < overlay.previewCount; i++) {
    if (overlay.previewSquares[i] === sq) {
      if (kind > overlay.previewKinds[i]) overlay.previewKinds[i] = kind;
      return;
    }
  }
  const idx = overlay.previewCount++;
  overlay.previewSquares[idx] = sq;
  overlay.previewKinds[idx] = kind;
}

function getCastableRituals(state) {
  const armed = state.rituals?.armed || [];
  const mana = state.mana[state.turn] || 0;
  return armed.filter(
    (r) => r.color === state.turn && r.ready && r.hasValidTarget && mana >= r.cost
  );
}

function getChargingCount(state) {
  const armed = state.rituals?.armed || [];
  return armed.filter(
    (r) => r.color === state.turn && !r.ready && r.hasValidTarget
  ).length;
}

function getAffordableSurges(state) {
  const surges = state.rituals?.pendingSurges || [];
  return surges.filter((s) => (state.mana[s.color] || 0) >= s.cost);
}

function inspectSquare(state, sq) {
  if (sq < 0) return '';
  const p = state.board[sq];
  const blocked = state.statuses?.blockedTiles?.[sq];
  if (blocked) {
    const t = typeof blocked === 'number' ? blocked : (blocked.turns || 1);
    return `PETAK TERSEGEL (${sqToAlgebraic(sq)}) • TERKUNCI ${t} GILIRAN`;
  }
  const mirror = state.statuses?.prismMirrors?.[sq];
  if (mirror && mirror.turns > 0) {
    return `CERMIN PANTUL (${sqToAlgebraic(sq)}) • PANTUL LASER/VOID ${mirror.turns}G`;
  }
  if (!p) {
    const ecl = (state.rituals?.auras || []).find((a) => a.type === 'ECLIPSE_CROSS' && a.focusSq === sq);
    if (ecl) return `TITIK GERHANA (${sqToAlgebraic(sq)}) • SEDOT 1 MANA SAAT DIINJAK`;
    return '';
  }

  const tags = [];
  if (isPieceFrozen(state, p, sq)) tags.push('BEKU (TAK BISA GERAK)');
  if (isPiecePhased(state, p, sq)) tags.push('HANTU (KEBAL DIMAKAN)');

  const auras = state.rituals?.auras || [];
  for (let i = 0; i < auras.length; i++) {
    const a = auras[i];
    if (a.type === 'SOUL_TETHER' && a.squares[0] === sq) {
      tags.push('RANTAI JIWA (TERPIN • 0 MANA)');
    } else if (a.type === 'AEGIS_WALL' && a.squares.includes(sq)) {
      tags.push('PERISAI AEGIS (KEBAL SIHIR)');
    } else if (a.type === 'BASTION_LINK' && a.squares.includes(sq)) {
      tags.push('RANTAI BENTENG (+2M & BEKUKAN PEMAKAN)');
    } else if (a.type === 'ECLIPSE_CROSS' && a.squares.includes(sq)) {
      tags.push(`GAJAH GERHANA (FOKUS ${sqToAlgebraic(a.focusSq)})`);
    }
  }

  const armed = state.rituals?.armed || [];
  for (let i = 0; i < armed.length; i++) {
    const r = armed[i];
    if (r.hasValidTarget && r.casterSquares.includes(sq)) {
      const name = r.label ? r.label.toUpperCase() : r.type;
      tags.push(r.ready ? `${name} SIAP (${r.cost}M)` : `${name} ISI DAYA (1G)`);
    }
  }

  return tags.length > 0 ? `${sqToAlgebraic(sq).toUpperCase()}: ${tags.join(' • ')}` : '';
}

function rebuildPreviewAndHud() {
  const state = getState();
  clearPreview();

  const castable = getCastableRituals(state);
  const chargingCount = getChargingCount(state);
  legalBurnSquares = getLegalSoulBurnSquares(state);

  let selectedRitual = null;
  let ritualPreviewText = '';
  let canConfirmRitual = false;

  if (uiMode === 'SURGE' && activeSurge) {
    overlay.previewManaCost = activeSurge.cost || 0;
    overlay.previewManaColor = activeSurge.color || '';
    if (activeSurge.type === 'CHAIN_LIGHT' || activeSurge.type === 'SHADOW_STEP') {
      const tList = activeSurge.targetSquares || [];
      if (!tList.includes(selectedSurgeTargetSq)) {
        selectedSurgeTargetSq = tList.length > 0 ? tList[0] : -1;
      }
      addPreview(activeSurge.sourceSq, 1);
      for (let i = 0; i < tList.length; i++) {
        addPreview(tList[i], tList[i] === selectedSurgeTargetSq ? 5 : 4);
      }
    } else if (activeSurge.type === 'PHASE_SHIFT') {
      addPreview(activeSurge.sourceSq, 5);
    } else if (activeSurge.type === 'SIPHON_LANCE') {
      addPreview(activeSurge.sourceSq, 1);
      if (typeof activeSurge.frontSq === 'number') addPreview(activeSurge.frontSq, 4);
      if (typeof activeSurge.backSq === 'number') addPreview(activeSurge.backSq, 2);
    } else if (activeSurge.type === 'QUANTUM_SWAP') {
      addPreview(activeSurge.sourceSq, 5);
      if (typeof activeSurge.partnerSq === 'number') addPreview(activeSurge.partnerSq, 5);
    }
  } else if (uiMode === 'RITUAL_TARGET') {
    selectedRitual =
      castable.find((r) => r.id === selectedRitualId) || castable[0] || null;

    if (!selectedRitual) {
      uiMode = 'NORMAL';
    } else {
      selectedRitualId = selectedRitual.id;
      overlay.previewManaCost = selectedRitual.cost || 0;
      overlay.previewManaColor = selectedRitual.color || state.turn;
      for (let i = 0; i < selectedRitual.casterSquares.length; i++) {
        addPreview(selectedRitual.casterSquares[i], 1);
      }

      if (selectedRitual.type === 'RAILGUN') {
        const validRays = (selectedRitual.rays || []).filter((r) => r.hasEnemyTarget);
        if (validRays.length > 0) {
          selectedRayIndex = selectedRayIndex % validRays.length;
          const ray = validRays[selectedRayIndex];
          for (let i = 0; i < ray.beamSquares.length; i++) {
            addPreview(ray.beamSquares[i], 1);
          }
          for (let i = 0; i < ray.victims.length; i++) {
            addPreview(ray.victims[i].sq, 2);
          }
          if (ray.blockedBy === 'AEGIS_WALL' || ray.blockedBy === 'KING') {
            addPreview(ray.blockedSq, 3);
          }
          const hitNames = ray.victims.map((v) => sqToAlgebraic(v.sq)).join(', ');
          const stopNote =
            ray.blockedBy === 'AEGIS_WALL'
              ? ' (TERTAHAN: AEGIS)'
              : ray.blockedBy === 'KING'
                ? ' (KEBAL: RAJA)'
                : '';
          ritualPreviewText = `<strong>MERIAM LASER:</strong> HANCURKAN ${hitNames}${stopNote}`;
          canConfirmRitual = true;
        }
      } else if (selectedRitual.type === 'VOID_COLLAPSE') {
        const targets = selectedRitual.targetSquares || [];
        if (!targets.includes(selectedVoidTargetSq)) {
          selectedVoidTargetSq = targets.length > 0 ? targets[0] : -1;
        }
        for (let i = 0; i < targets.length; i++) {
          addPreview(targets[i], targets[i] === selectedVoidTargetSq ? 2 : 4);
        }
        if (selectedVoidTargetSq >= 0) {
          ritualPreviewText = `<strong>LUBANG HITAM:</strong> HANCURKAN ${sqToAlgebraic(selectedVoidTargetSq)} + SEGEL 2G`;
          canConfirmRitual = true;
        }
      } else if (selectedRitual.type === 'PRISM_PARRY') {
        addPreview(selectedRitual.focusSq, 5);
        ritualPreviewText = `<strong>CERMIN PANTUL:</strong> PASANG DI ${sqToAlgebraic(selectedRitual.focusSq)} (1 GILIRAN)`;
        canConfirmRitual = true;
      } else if (selectedRitual.type === 'OBELISK_SEAL') {
        const seals = selectedRitual.sealSquares || [];
        for (let i = 0; i < seals.length; i++) addPreview(seals[i], 5);
        ritualPreviewText = `<strong>TEMBOK OBELISK:</strong> TUTUP ${seals.map(sqToAlgebraic).join(',')} (3 GILIRAN)`;
        canConfirmRitual = seals.length === 2;
      } else if (selectedRitual.type === 'GRAVITY_WELL') {
        const csq = selectedRitual.centerSq;
        const cr = (csq / 8) | 0;
        const cc = csq % 8;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const nr = cr + dr;
            const nc = cc + dc;
            if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
              const sq = nr * 8 + nc;
              addPreview(sq, sq === csq ? 5 : (state.board[sq] ? 2 : 4));
            }
          }
        }
        ritualPreviewText = `<strong>PUSARAN GRAVITASI:</strong> TARIK SEMUA 5×5 KE ${sqToAlgebraic(csq)}`;
        canConfirmRitual = true;
      } else if (selectedRitual.type === 'BLOOD_CORONATION') {
        addPreview(selectedRitual.apexSq, 5);
        for (const wsq of (selectedRitual.wingSquares || [])) addPreview(wsq, 2);
        const evName = selectedRitual.evolveType === 'b' ? 'GAJAH' : 'KUDA';
        ritualPreviewText = `<strong>PENOBATAN DARAH:</strong> ${sqToAlgebraic(selectedRitual.apexSq)} → ${evName} + BEKU 3×3`;
        canConfirmRitual = true;
      } else if (selectedRitual.type === 'SOLAR_FLARE') {
        const ksq = selectedRitual.kingSq;
        const kr = (ksq / 8) | 0;
        const kc = ksq % 8;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const nr = kr + dr;
            const nc = kc + dc;
            if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
              addPreview(nr * 8 + nc, nr === kr && nc === kc ? 5 : 4);
            }
          }
        }
        ritualPreviewText = `<strong>SUAR SURYA:</strong> BERSIHKAN 7×7 & DORONG MUSUH DARI ${sqToAlgebraic(ksq)}`;
        canConfirmRitual = true;
      }
    }
  } else if (uiMode === 'SOUL_BURN') {
    for (let i = 0; i < legalBurnSquares.length; i++) {
      const bsq = legalBurnSquares[i];
      addPreview(bsq, bsq === selectedBurnSq ? 5 : 4);
    }
  }

  renderHud(state, {
    mode: uiMode,
    muted: isMuted(),
    flipped: isBoardFlipped(),
    tabletop2p: matchConfig.tabletop2p,
    deferGameOverModal,
    canUndo: canPerformUndo(state),
    matchConfig,
    botThinking,
    pendingPromotion,
    castableRituals: castable,
    chargingCount,
    legalBurnCount: legalBurnSquares.length,
    activeSurge,
    selectedTargetSq: selectedSurgeTargetSq,
    selectedRitual,
    ritualPreviewText,
    canConfirmRitual,
    selectedBurnSq,
    inspectorText
  });
}

function exitSpecialMode() {
  uiMode = 'NORMAL';
  activeSurge = null;
  selectedSurgeTargetSq = -1;
  selectedRitualId = null;
  selectedRayIndex = 0;
  selectedVoidTargetSq = -1;
  selectedBurnSq = -1;
  clearPreview();
  rebuildPreviewAndHud();
}

function syncHoverHologram(sq) {
  overlay.holoFormCount = 0;
  overlay.holoBreakCount = 0;
  if (sq < 0) return;
  const hint = tacticalHintCache.get(sq);
  if (!hint) return;

  const pairs = hint.formPairs;
  overlay.holoFormCount = Math.min(8, (pairs.length / 2) | 0);
  for (let i = 0; i < overlay.holoFormCount * 2; i++) {
    overlay.holoFormPairs[i] = pairs[i];
  }

  const breaks = hint.breakSquares;
  overlay.holoBreakCount = Math.min(8, breaks.length);
  for (let i = 0; i < overlay.holoBreakCount; i++) {
    overlay.holoBreakSquares[i] = breaks[i];
  }
}

function selectSquare(state, sq) {
  const moves = getLegalMoves(state, sq);
  overlay.selectedSq = sq;
  overlay.hoverSq = -1;
  overlay.holoFormCount = 0;
  overlay.holoBreakCount = 0;
  selectedLegalMoves = moves;
  tacticalHintCache.clear();
  inspectorText = inspectSquare(state, sq);

  const curArmed = state.rituals?.armed || [];
  const mover = state.turn;
  const enemy = oppositeColor(mover);
  const existingOwnIds = new Set();
  const existingEnemyRituals = [];
  for (let i = 0; i < curArmed.length; i++) {
    const r = curArmed[i];
    if (!r.hasValidTarget) continue;
    if (r.color === mover) existingOwnIds.add(r.id);
    else if (r.color === enemy) existingEnemyRituals.push(r);
  }

  let count = 0;
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    let seen = false;
    for (let j = 0; j < count; j++) {
      if (overlay.legalTargets[j] === m.to) {
        seen = true;
        break;
      }
    }
    if (seen) continue;
    overlay.legalTargets[count] = m.to;
    if (m.promotion) overlay.legalKinds[count] = 3;
    else if (m.castle) overlay.legalKinds[count] = 2;
    else if (m.capture) overlay.legalKinds[count] = 1;
    else overlay.legalKinds[count] = 0;

    // Event-driven Tactical Hologram 1-step preview (runs once on piece tap, never in rAF!)
    let flag = 0;
    const simState = applyMove(state, m);
    if (simState !== state) {
      const simScan = scanBoardRituals(simState);
      const simArmed = simScan?.armed || [];
      const formPairs = [];
      const breakSquares = [];
      const nextEnemyIds = new Set();

      for (let k = 0; k < simArmed.length; k++) {
        const r = simArmed[k];
        if (!r.hasValidTarget) continue;
        if (r.color === mover && !existingOwnIds.has(r.id)) {
          flag |= 1;
          const cs = r.casterSquares || [];
          if (cs.length === 2) {
            formPairs.push(cs[0], cs[1]);
          } else if (cs.length === 3) {
            formPairs.push(cs[0], cs[1], cs[1], cs[2], cs[2], cs[0]);
          }
        } else if (r.color === enemy) {
          nextEnemyIds.add(r.id);
        }
      }

      for (let k = 0; k < existingEnemyRituals.length; k++) {
        const er = existingEnemyRituals[k];
        if (!nextEnemyIds.has(er.id)) {
          flag |= 2;
          if (er.casterSquares && er.casterSquares.length > 0) {
            breakSquares.push(er.casterSquares[0]);
          }
        }
      }

      if (flag !== 0) {
        tacticalHintCache.set(m.to, { formPairs, breakSquares });
      }
    }

    overlay.legalFlags[count] = flag;
    count++;
  }
  overlay.legalCount = count;
  rebuildPreviewAndHud();
}

function getMovesToTarget(targetSq) {
  const matches = [];
  for (let i = 0; i < selectedLegalMoves.length; i++) {
    if (selectedLegalMoves[i].to === targetSq) matches.push(selectedLegalMoves[i]);
  }
  return matches;
}

function isLegalTargetSq(sq) {
  for (let i = 0; i < overlay.legalCount; i++) {
    if (overlay.legalTargets[i] === sq) return true;
  }
  return false;
}

function startMoveAnimation(move, nextState) {
  const movedPiece = nextState.board[move.to];
  if (!movedPiece) return;

  const pt = move.piece.type;
  moveAnim.active = true;
  moveAnim.elapsed = 0;
  // Signature Movement Choreography timing & arc per piece role!
  moveAnim.duration = pt === 'n' ? 0.18 : (pt === 'r' || pt === 'q' ? 0.15 : (pt === 'b' ? 0.14 : 0.12));
  moveAnim.piece = movedPiece;
  moveAnim.fromX = sqX(move.from);
  moveAnim.fromY = sqY(move.from);
  moveAnim.toX = sqX(move.to);
  moveAnim.toY = sqY(move.to);
  moveAnim.toSq = move.to;
  moveAnim.hopHeight = pt === 'n' ? 10 : (pt === 'r' ? 0 : (pt === 'q' ? 3 : (pt === 'b' ? 1 : 3)));
  moveAnim.trailStep = 0;

  if (move.castle && move.rookFrom >= 0 && move.rookTo >= 0) {
    moveAnim.rookActive = true;
    moveAnim.rookPiece = nextState.board[move.rookTo];
    moveAnim.rookFromX = sqX(move.rookFrom);
    moveAnim.rookFromY = sqY(move.rookFrom);
    moveAnim.rookToX = sqX(move.rookTo);
    moveAnim.rookToY = sqY(move.rookTo);
    moveAnim.rookToSq = move.rookTo;
  } else {
    moveAnim.rookActive = false;
    moveAnim.rookPiece = null;
    moveAnim.rookToSq = -1;
  }

  landingFx.active = false;
  landingFx.cx = moveAnim.toX + 12;
  landingFx.cy = moveAnim.toY + 18;
  landingFx.sq = move.to;
  landingFx.pieceType = pt;
  landingFx.color = move.capture ? '#ff4d79' : (move.castle ? '#f7c948' : '#5eead4');
}

function emitRitualsUpdated(state, disruptedRituals = []) {
  emit('RITUALS_UPDATED', {
    auras: state.rituals.auras,
    armed: state.rituals.armed,
    pendingSurges: state.rituals.pendingSurges,
    disruptedRituals,
    state
  });
}

function commitMove(move, opts = {}) {
  const prevState = getState();
  const nextState = processChessMoveTurn(prevState, move);
  if (nextState === prevState) return;

  pushUndoSnapshot(prevState);
  setState(nextState);
  pendingPromotion = null;
  inspectorText = '';
  clearSelection();

  overlay.lastFrom = move.from;
  overlay.lastTo = move.to;
  syncCheckKingSq(nextState);
  startMoveAnimation(move, nextState);

  const fx = nextState.lastEffect || {};

  // Only show interactive Surge popup when a HUMAN mover triggered it
  const affordableSurges = !opts.fromBot && !isGameOver(nextState)
    ? getAffordableSurges(nextState)
    : [];
  if (affordableSurges.length > 0) {
    uiMode = 'SURGE';
    activeSurge = affordableSurges[0];
    selectedSurgeTargetSq =
      (activeSurge.type === 'CHAIN_LIGHT' || activeSurge.type === 'SHADOW_STEP') &&
      activeSurge.targetSquares.length > 0
        ? activeSurge.targetSquares[0]
        : -1;
  } else {
    uiMode = 'NORMAL';
    activeSurge = null;
    selectedSurgeTargetSq = -1;
  }

  // Tactile feedback & banners
  if (nextState.status === 'CHECKMATE') {
    triggerHitstop(3);
    triggerShake(4, 0.28);
    triggerFlash('#f7c948', 3);
  } else if (nextState.status === 'CHECK') {
    triggerShake(2.5, 0.16);
    triggerFlash('#ff2e55', 2);
    showBanner('SKAK!', 'danger', 1300);
  } else if (fx.disruptedRituals && fx.disruptedRituals.length > 0) {
    triggerShake(2, 0.14);
    triggerFlash('#38bdf8', 2);
    showBanner('RITUAL PUTUS +1 MANA!', 'cyan', 1250);
  } else if (fx.sanctuaryPushed && fx.sanctuaryPushed.length > 0) {
    triggerShake(2, 0.14);
    showBanner(`GELOMBANG ROKADE (${fx.sanctuaryPushed.length})`, 'gold', 1200);
  } else if (move.castle) {
    showBanner(move.castle === 'K' ? 'ROKADE PENDEK' : 'ROKADE PANJANG', 'gold', 950);
  } else if (fx.tetherBlockedMana) {
    triggerShake(1.5, 0.09);
    showBanner('RANTAI JIWA • 0 MANA!', 'danger', 1150);
  } else if (move.capture) {
    triggerShake(1.5, 0.09);
  }

  // Emit event bus contracts with full coordinates for Fase 3 VFX
  if (move.capture) {
    emit('PIECE_CAPTURED', {
      piece: move.capture,
      sq: move.isEnPassant ? move.capturedSq : move.to,
      byColor: prevState.turn,
      cause: 'MOVE',
      manaHarvested: fx.manaHarvested || 0,
      tetherBlockedMana: Boolean(fx.tetherBlockedMana),
      state: nextState
    });
  }

  if (fx.sanctuaryPushed && fx.sanctuaryPushed.length > 0) {
    emit('SPELL_CAST', {
      spellType: 'SANCTUARY_PULSE',
      color: prevState.turn,
      manaSpent: 0,
      sourceSq: move.to,
      pushed: fx.sanctuaryPushed,
      state: nextState
    });
  }

  if (fx.bastionTriggered) {
    showBanner(`RANTAI BENTENG! +${fx.bastionBonusMana}M & BEKU`, 'cyan', 1300);
    emit('SPELL_CAST', {
      spellType: 'BASTION_TRIGGER',
      color: fx.bastionOwner,
      manaSpent: 0,
      targetSq: fx.bastionFrozenSq >= 0 ? fx.bastionFrozenSq : move.to,
      state: nextState
    });
  }

  if (fx.eclipseDrained) {
    showBanner('SALIB GERHANA! -1 MANA', 'gold', 1100);
    emit('SPELL_CAST', {
      spellType: 'ECLIPSE_DRAIN',
      color: fx.eclipseOwner,
      manaSpent: 0,
      sourceSq: fx.eclipseFocusSq,
      state: nextState
    });
  }

  emit('MOVE_MADE', {
    move,
    prevState,
    state: nextState
  });

  emitRitualsUpdated(nextState, fx.disruptedRituals || []);

  emit('STATE_CHANGED', {
    reason: 'MOVE',
    state: nextState
  });

  if (isGameOver(nextState)) {
    emitGameOver(nextState);
  }
}

function commitMajorRitualDirect(ritualId, options = {}) {
  const prevState = getState();
  const nextState = executeMajorRitual(prevState, ritualId, options);
  if (nextState === prevState) return false;

  pushUndoSnapshot(prevState);
  setState(nextState);
  clearSelection();
  uiMode = 'NORMAL';
  selectedRitualId = null;
  selectedRayIndex = 0;
  selectedVoidTargetSq = -1;
  inspectorText = options.quip || '';

  const fx = nextState.lastEffect;
  overlay.lastFrom = fx.casterSquares[0];
  overlay.lastTo = fx.destroyed[0]?.sq ?? -1;
  syncCheckKingSq(nextState);

  const bannerMap = {
    RAILGUN: fx.reflected ? 'CERMIN PANTUL 180°!' : 'MERIAM LASER!',
    VOID_COLLAPSE: fx.reflected ? 'VOID TERTANGKAL!' : 'LUBANG HITAM!',
    PRISM_PARRY: 'CERMIN PANTUL AKTIF!',
    OBELISK_SEAL: 'TEMBOK OBELISK (3G)!',
    GRAVITY_WELL: 'PUSARAN GRAVITASI!',
    BLOOD_CORONATION: 'PENOBATAN DARAH!',
    SOLAR_FLARE: 'SUAR SURYA!'
  };
  const bannerVariant = (fx.spellType === 'RAILGUN' || fx.spellType === 'PRISM_PARRY') ? 'cyan' : 'gold';
  showBanner(options.quip || bannerMap[fx.spellType] || fx.spellType, bannerVariant, 1600);

  for (let i = 0; i < fx.destroyed.length; i++) {
    const d = fx.destroyed[i];
    emit('PIECE_CAPTURED', {
      piece: d.piece,
      sq: d.sq,
      byColor: fx.color,
      cause: fx.spellType,
      manaHarvested: d.manaHarvested,
      tetherBlockedMana: false,
      state: nextState
    });
  }

  emit('SPELL_CAST', {
    ...fx,
    state: nextState
  });

  emitRitualsUpdated(nextState);
  emit('STATE_CHANGED', { reason: 'RITUAL', state: nextState });

  if (isGameOver(nextState)) {
    emitGameOver(nextState);
  }
  return true;
}

function commitMajorRitual() {
  const prevState = getState();
  const castable = getCastableRituals(prevState);
  const ritual = castable.find((r) => r.id === selectedRitualId) || castable[0];
  if (!ritual) return;

  let options = {};
  if (ritual.type === 'RAILGUN') {
    const validRays = (ritual.rays || []).filter((r) => r.hasEnemyTarget);
    const chosen = validRays[selectedRayIndex % Math.max(1, validRays.length)];
    const rawIdx = ritual.rays.indexOf(chosen);
    options = { rayIndex: rawIdx >= 0 ? rawIdx : 0 };
  } else if (ritual.type === 'VOID_COLLAPSE') {
    options = { targetSq: selectedVoidTargetSq };
  }

  if (!commitMajorRitualDirect(ritual.id, options)) {
    showBanner('TIDAK BISA CAST (RAJA SKAK)', 'danger', 1100);
  }
}

function commitBotSurge(followUpSurge, quip) {
  const prevState = getState();
  const nextState = executeTacticalSurge(prevState, followUpSurge.surgeId, {
    targetSq: followUpSurge.targetSq
  });
  if (nextState === prevState) return;

  setState(nextState);
  syncCheckKingSq(nextState);
  inspectorText = quip || '';

  const fx = nextState.lastEffect;
  const surgeLabels = {
    CHAIN_LIGHT: 'PETIR BERANTAI!',
    PHASE_SHIFT: 'WUJUD HANTU!',
    SIPHON_LANCE: 'TOMBAK SEDOT!',
    SHADOW_STEP: 'LANGKAH BAYANGAN!',
    QUANTUM_SWAP: 'TUKAR CERMIN!'
  };
  showBanner(quip || surgeLabels[fx.spellType] || fx.spellType, 'cyan', 1450);

  emit('SPELL_CAST', {
    ...fx,
    state: nextState
  });

  emitRitualsUpdated(nextState);
  emit('STATE_CHANGED', { reason: 'SURGE', state: nextState });

  if (isGameOver(nextState)) {
    emitGameOver(nextState);
  }
}

function commitTacticalSurge() {
  if (!activeSurge) return;
  const prevState = getState();
  const nextState = executeTacticalSurge(prevState, activeSurge.id, {
    targetSq: selectedSurgeTargetSq
  });
  if (nextState === prevState) {
    exitSpecialMode();
    return;
  }

  setState(nextState);
  uiMode = 'NORMAL';
  activeSurge = null;
  selectedSurgeTargetSq = -1;
  syncCheckKingSq(nextState);

  const fx = nextState.lastEffect;
  const surgeBanners = {
    CHAIN_LIGHT: 'PETIR BERANTAI! TARGET BEKU',
    PHASE_SHIFT: 'WUJUD HANTU! KEBAL 1 GILIRAN',
    SIPHON_LANCE: `TOMBAK SEDOT! +${fx.manaStolen || 0} MANA`,
    SHADOW_STEP: 'LANGKAH BAYANGAN!',
    QUANTUM_SWAP: 'TUKAR CERMIN!'
  };
  showBanner(surgeBanners[fx.spellType] || fx.spellType, 'cyan', 1350);

  emit('SPELL_CAST', {
    ...fx,
    state: nextState
  });

  emitRitualsUpdated(nextState);
  emit('STATE_CHANGED', { reason: 'SURGE', state: nextState });

  if (isGameOver(nextState)) {
    emitGameOver(nextState);
  }
}

function commitSoulBurnDirect(sq, quip = '') {
  if (sq < 0) return false;
  const prevState = getState();
  const nextState = executeSoulBurn(prevState, sq);
  if (nextState === prevState) return false;

  pushUndoSnapshot(prevState);
  setState(nextState);
  clearSelection();
  uiMode = 'NORMAL';
  selectedBurnSq = -1;
  inspectorText = quip || '';

  const fx = nextState.lastEffect;
  overlay.lastFrom = fx.sq;
  overlay.lastTo = fx.sq;
  syncCheckKingSq(nextState);

  showBanner(quip || `BAKAR JIWA +${fx.manaGained} MANA!`, 'gold', 1350);

  emit('SOUL_BURN', {
    color: fx.color,
    sq: fx.sq,
    piece: fx.piece,
    manaGained: fx.manaGained,
    newMana: fx.newMana,
    state: nextState
  });

  emitRitualsUpdated(nextState);
  emit('STATE_CHANGED', { reason: 'SOUL_BURN', state: nextState });

  if (isGameOver(nextState)) {
    emitGameOver(nextState);
  }
  return true;
}

function commitSoulBurn() {
  if (!commitSoulBurnDirect(selectedBurnSq)) {
    showBanner('BIDAK INI TIDAK BISA DIKORBANKAN', 'danger', 1000);
  }
}

function tryExecuteToSquare(targetSq) {
  const matches = getMovesToTarget(targetSq);
  if (matches.length === 0) return false;

  if (matches.length > 1 && matches[0].promotion) {
    const state = getState();
    pendingPromotion = {
      from: matches[0].from,
      to: targetSq,
      color: state.turn,
      moves: matches
    };
    rebuildPreviewAndHud();
    return true;
  }

  commitMove(matches[0]);
  return true;
}

function loadBoardState(freshState, reason = 'RESET', bannerHint = '') {
  cancelBotSearch();
  undoStack.length = 0;
  setState(freshState);

  pendingPromotion = null;
  dragOriginSq = -1;
  pendingDeselectSq = -1;
  uiMode = 'NORMAL';
  activeSurge = null;
  selectedSurgeTargetSq = -1;
  selectedRitualId = null;
  selectedRayIndex = 0;
  selectedVoidTargetSq = -1;
  selectedBurnSq = -1;
  inspectorText = bannerHint;

  clearSelection();
  clearPreview();
  clearGameOverDelay();
  overlay.lastFrom = -1;
  overlay.lastTo = -1;
  overlay.checkKingSq = -1;
  moveAnim.active = false;
  moveAnim.rookActive = false;
  landingFx.active = false;
  clearParticles();
  clearSpellFx();
  clearBoardJuice();
  if (reason === 'RESET') {
    triggerSummonCascade();
  }

  syncCheckKingSq(freshState);
  emitRitualsUpdated(freshState);
  emit('STATE_CHANGED', { reason, state: freshState });
}

function startPuzzle(puzzleId) {
  const built = buildPuzzleState(puzzleId);
  if (!built) return;
  matchConfig.gameMode = 'puzzle';
  activePuzzle = built.puzzle;
  puzzleSolvedInSession = false;
  applyBoardFlip(false, false);
  loadBoardState(built.state, 'RESET', `TEKA-TEKI: ${built.puzzle.goal}`);
  showBanner(built.puzzle.title, 'gold', 1500);
}

function resetMatch() {
  if (matchConfig.gameMode === 'puzzle' && activePuzzle) {
    startPuzzle(activePuzzle.id);
    return;
  }
  activePuzzle = null;
  puzzleSolvedInSession = false;
  const fresh = createInitialState();
  syncRitualsForTurn(null, fresh);
  loadBoardState(fresh, 'RESET', '');
}

function handleTileDown(sq) {
  const state = getState();
  if (pendingPromotion || isGameOver(state) || botThinking) return;

  // Handle special targeting modes first
  if (uiMode === 'SURGE' && activeSurge) {
    if (
      (activeSurge.type === 'CHAIN_LIGHT' || activeSurge.type === 'SHADOW_STEP') &&
      activeSurge.targetSquares.includes(sq)
    ) {
      if (selectedSurgeTargetSq === sq) {
        commitTacticalSurge();
      } else {
        selectedSurgeTargetSq = sq;
        rebuildPreviewAndHud();
      }
      return;
    }
    // Tapping elsewhere on board skips surge & hands control cleanly
    if (state.rituals) state.rituals.pendingSurges = [];
    activeSurge = null;
    uiMode = 'NORMAL';
    selectedSurgeTargetSq = -1;
    clearPreview();
    if (isBotTurn(state)) {
      rebuildPreviewAndHud();
      scheduleBotTurn();
      return;
    }
  }

  // Lock human board moves during AI turn (allow tapping tiles only for Mini-Inspector)
  if (isBotTurn(state)) {
    inspectorText = inspectSquare(state, sq);
    rebuildPreviewAndHud();
    return;
  }

  if (uiMode === 'RITUAL_TARGET') {
    const castable = getCastableRituals(state);
    const ritual = castable.find((r) => r.id === selectedRitualId) || castable[0];
    if (!ritual || sq < 0) {
      exitSpecialMode();
      return;
    }
    if (ritual.type === 'VOID_COLLAPSE') {
      if (ritual.targetSquares.includes(sq)) {
        if (selectedVoidTargetSq === sq) {
          commitMajorRitual();
        } else {
          selectedVoidTargetSq = sq;
          rebuildPreviewAndHud();
        }
      }
      return;
    }
    if (ritual.type === 'RAILGUN') {
      const validRays = ritual.rays.filter((r) => r.hasEnemyTarget);
      const clickedRayIdx = validRays.findIndex((r) => r.beamSquares.includes(sq));
      if (clickedRayIdx >= 0) {
        if (clickedRayIdx === selectedRayIndex) {
          commitMajorRitual();
        } else {
          selectedRayIndex = clickedRayIdx;
          rebuildPreviewAndHud();
        }
      }
      return;
    }
    return;
  }

  if (uiMode === 'SOUL_BURN') {
    if (sq < 0) {
      exitSpecialMode();
      return;
    }
    if (legalBurnSquares.includes(sq)) {
      if (selectedBurnSq === sq) {
        commitSoulBurn();
      } else {
        selectedBurnSq = sq;
        rebuildPreviewAndHud();
      }
    }
    return;
  }

  // NORMAL CHESS PLAY
  dragOriginSq = -1;
  pendingDeselectSq = -1;

  if (sq < 0) {
    inspectorText = '';
    clearSelection();
    rebuildPreviewAndHud();
    return;
  }

  if (overlay.selectedSq >= 0 && isLegalTargetSq(sq)) {
    tryExecuteToSquare(sq);
    return;
  }

  const piece = state.board[sq];
  if (piece && piece.color === state.turn) {
    if (sq === overlay.selectedSq) {
      pendingDeselectSq = sq;
      dragOriginSq = sq;
    } else {
      selectSquare(state, sq);
      dragOriginSq = sq;
    }
    return;
  }

  // Tapping enemy piece or blocked tile displays Mini-Inspector info
  inspectorText = inspectSquare(state, sq);
  clearSelection();
  rebuildPreviewAndHud();
}

function handleTileMove(sq) {
  if (uiMode !== 'NORMAL' || dragOriginSq < 0 || pendingPromotion) return;
  const nextHover = sq >= 0 && isLegalTargetSq(sq) ? sq : -1;
  if (nextHover !== overlay.hoverSq) {
    overlay.hoverSq = nextHover;
    syncHoverHologram(nextHover);
  }
}

function handleTileUp(sq) {
  if (uiMode !== 'NORMAL' || pendingPromotion) {
    dragOriginSq = -1;
    pendingDeselectSq = -1;
    overlay.hoverSq = -1;
    return;
  }

  if (dragOriginSq >= 0 && sq >= 0 && sq !== dragOriginSq && isLegalTargetSq(sq)) {
    dragOriginSq = -1;
    pendingDeselectSq = -1;
    overlay.hoverSq = -1;
    tryExecuteToSquare(sq);
    return;
  }

  if (pendingDeselectSq >= 0 && sq === pendingDeselectSq) {
    inspectorText = '';
    clearSelection();
    rebuildPreviewAndHud();
  }

  dragOriginSq = -1;
  pendingDeselectSq = -1;
  overlay.hoverSq = -1;
  syncHoverHologram(-1);
}

function handleTouchCancel() {
  dragOriginSq = -1;
  pendingDeselectSq = -1;
  overlay.hoverSq = -1;
  syncHoverHologram(-1);
}

function updateAnimations(dt, elapsed) {
  const state = getState();
  updateAndRenderAmbientSanctuary(dt, elapsed, state);
  tickHudPortraits(state, elapsed, matchConfig, isBoardFlipped());

  if (moveAnim.active) {
    moveAnim.elapsed += dt;
    const rawT = Math.min(1, moveAnim.elapsed / moveAnim.duration);
    const inv = 1 - rawT;
    const ease = 1 - inv * inv * inv;
    const curX = Math.round(moveAnim.fromX + (moveAnim.toX - moveAnim.fromX) * ease);
    const curY = Math.round(moveAnim.fromY + (moveAnim.toY - moveAnim.fromY) * ease);
    const pt = moveAnim.piece?.type;

    // Signature mid-flight trails (Bishop afterimage, Rook stone scrape, Queen crown sparkles)
    if (pt === 'b' && rawT >= 0.28 && moveAnim.trailStep < 2) {
      if ((moveAnim.trailStep === 0 && rawT >= 0.28) || (moveAnim.trailStep === 1 && rawT >= 0.58)) {
        moveAnim.trailStep++;
        spawnAfterimage(moveAnim.piece, curX, curY, 0.14);
      }
    } else if (pt === 'q' && rawT >= 0.32 && moveAnim.trailStep < 2) {
      if ((moveAnim.trailStep === 0 && rawT >= 0.32) || (moveAnim.trailStep === 1 && rawT >= 0.62)) {
        moveAnim.trailStep++;
        spawnAfterimage(moveAnim.piece, curX, curY, 0.12);
        spawnBurst(curX + 12, curY + 12, 2, moveAnim.piece.color === 'w' ? '#fde047' : '#ff4d79', 24, 0.22, 1, 0);
      }
    } else if (pt === 'r' && rawT >= 0.25 && moveAnim.trailStep < 2) {
      if ((moveAnim.trailStep === 0 && rawT >= 0.25) || (moveAnim.trailStep === 1 && rawT >= 0.60)) {
        moveAnim.trailStep++;
        spawnBurst(curX + 12, curY + 19, 2, '#9e95b8', 22, 0.18, 0, 20);
      }
    }

    if (moveAnim.elapsed >= moveAnim.duration) {
      moveAnim.active = false;
      moveAnim.rookActive = false;
      landingFx.active = true;
      landingFx.elapsed = 0;

      // Piece-weight landing impact dust & subtle shake
      if (landingFx.pieceType === 'r' || landingFx.pieceType === 'q') {
        triggerShake(1.2, 0.07);
        spawnBurst(landingFx.cx, landingFx.cy, 5, landingFx.color, 34, 0.20, 1, 0);
      } else if (landingFx.pieceType === 'n') {
        spawnBurst(landingFx.cx, landingFx.cy, 6, '#dfd8f0', 38, 0.22, 0, 24);
      }
    }
  }

  if (landingFx.active) {
    landingFx.elapsed += dt;
    if (landingFx.elapsed >= landingFx.duration) {
      landingFx.active = false;
    }
  }

  updateBoardJuice(dt, state);
  const sweep = getTurnSweepState();
  overlay.turnSweepProgress = sweep.progress;
  overlay.turnSweepDir = sweep.dir;

  updateParticles(dt);
  updateSpellFx(dt);
}

function renderFrame(ctx, elapsed) {
  const state = getState();
  drawBoard(ctx, state, elapsed, overlay);
  renderAuras(ctx, state, elapsed);
  renderBoardJuiceUnder(ctx, state, elapsed);

  const board = state.board;
  for (let sq = 0; sq < 64; sq++) {
    const piece = board[sq];
    if (!piece) continue;
    if (moveAnim.active && (sq === moveAnim.toSq || (moveAnim.rookActive && sq === moveAnim.rookToSq))) {
      continue;
    }

    const tx = sqX(sq);
    const ty = sqY(sq);
    const isSelected = sq === overlay.selectedSq || (uiMode === 'SOUL_BURN' && sq === selectedBurnSq);
    const isPhased = isPiecePhased(state, piece, sq);
    const isCheckKing = sq === overlay.checkKingSq;
    const isLandingSquash = landingFx.active && landingFx.elapsed < 0.055 && sq === landingFx.sq;

    const jp = getPieceJuiceProps(sq, piece, elapsed, isSelected, isCheckKing, isLandingSquash);
    if (jp.hidden) continue;

    drawPiece(ctx, piece, tx, ty, jp.offsetY, jp.liftPx, isPhased ? 0.58 : 1, jp);
  }

  // Hover/Drag Tactical Hologram Ghost Piece on destination square
  if (overlay.hoverSq >= 0 && overlay.selectedSq >= 0 && state.board[overlay.selectedSq]) {
    const ghostPiece = state.board[overlay.selectedSq];
    drawPiece(ctx, ghostPiece, sqX(overlay.hoverSq), sqY(overlay.hoverSq), 0, 2, 0.44, {
      noShadow: true,
      glintColor: '#fde047'
    });
  }

  if (moveAnim.active) {
    const rawT = Math.min(1, moveAnim.elapsed / moveAnim.duration);
    const inv = 1 - rawT;
    const ease = 1 - inv * inv * inv;
    const hop = Math.round(Math.sin(rawT * Math.PI) * moveAnim.hopHeight);

    if (moveAnim.rookActive && moveAnim.rookPiece) {
      const rx = Math.round(moveAnim.rookFromX + (moveAnim.rookToX - moveAnim.rookFromX) * ease);
      const ry = Math.round(moveAnim.rookFromY + (moveAnim.rookToY - moveAnim.rookFromY) * ease);
      const rHop = Math.round(Math.sin(rawT * Math.PI) * 2);
      drawPiece(ctx, moveAnim.rookPiece, rx, ry, 0, rHop, 1);
    }

    const px = Math.round(moveAnim.fromX + (moveAnim.toX - moveAnim.fromX) * ease);
    const py = Math.round(moveAnim.fromY + (moveAnim.toY - moveAnim.fromY) * ease);
    drawPiece(ctx, moveAnim.piece, px, py, 0, hop, 1, {
      glintColor: moveAnim.piece.type === 'q' ? '#fde047' : null
    });
  }

  if (landingFx.active) {
    const t = Math.min(1, landingFx.elapsed / landingFx.duration);
    const spread = Math.round(3 + t * 6);
    const size = t < 0.5 ? 2 : 1;
    ctx.fillStyle = landingFx.color;
    ctx.fillRect((landingFx.cx - spread) | 0, (landingFx.cy - 1) | 0, size, size);
    ctx.fillRect((landingFx.cx + spread - size) | 0, (landingFx.cy - 1) | 0, size, size);
    ctx.fillRect((landingFx.cx - (spread >> 1)) | 0, (landingFx.cy + 2) | 0, size, size);
    ctx.fillRect((landingFx.cx + (spread >> 1)) | 0, (landingFx.cy + 2) | 0, size, size);
  }

  renderForegroundAuras(ctx, state, elapsed);
  renderBoardJuiceOver(ctx, state, elapsed);
  renderSpellFx(ctx);
  renderParticles(ctx);
}

function boot() {
  loadPrefsAndStats();
  const canvas = document.getElementById('game-canvas');
  initAmbientSanctuary(document.getElementById('ambient-bg-canvas'));
  initPixelCanvas(canvas);
  initBoardCache();
  initSpriteAtlas();
  initParticlePool();
  initSpellFx();
  initBoardJuice();
  initAudio();
  applyBoardFlip(matchConfig.flipped, false);

  initHud({
    onReset: resetMatch,
    onUndo: performUndo,
    onToggleFlip() {
      applyBoardFlip(!isBoardFlipped(), true);
      rebuildPreviewAndHud();
    },
    onToggleTabletop() {
      matchConfig.tabletop2p = !matchConfig.tabletop2p;
      savePrefs();
      rebuildPreviewAndHud();
      showBanner(matchConfig.tabletop2p ? 'MODE MEJA 180° AKTIF' : 'MODE SEJAJAR AKTIF', 'cyan', 900);
    },
    onOpenCodex() {
      openCodex();
    },
    onOpenMenu() {
      cancelBotSearch();
      showTitleScreen(statsStore, matchConfig);
    },
    getMatchConfig() {
      return { ...matchConfig };
    },
    onApplyMatchMode(nextCfg) {
      activePuzzle = null;
      matchConfig.gameMode = nextCfg.gameMode === 'ai' ? 'ai' : '2p';
      matchConfig.difficulty = AI_PROFILES[nextCfg.difficulty] ? nextCfg.difficulty : 'arcanist';
      matchConfig.humanColor = nextCfg.humanColor === 'b' ? 'b' : 'w';
      if (matchConfig.gameMode === 'ai') {
        applyBoardFlip(matchConfig.humanColor === 'b', true);
      } else {
        savePrefs();
      }
      resetMatch();
      if (matchConfig.gameMode === 'ai') {
        const label = AI_PROFILES[matchConfig.difficulty].label;
        showBanner(`LAWAN ${label} (${matchConfig.humanColor === 'w' ? 'PUTIH' : 'HITAM'})`, 'cyan', 1200);
      } else {
        showBanner('MAIN BERDUA (2P)', 'gold', 1000);
      }
    },
    onToggleMute() {
      toggleMute();
      rebuildPreviewAndHud();
    },
    onPromoteSelect(promoType) {
      if (!pendingPromotion) return;
      const chosen =
        pendingPromotion.moves.find((m) => m.promotion === promoType) ||
        pendingPromotion.moves[0];
      if (chosen) commitMove(chosen);
    },
    onPromoteCancel() {
      pendingPromotion = null;
      rebuildPreviewAndHud();
    },
    onOpenRitualMode() {
      const state = getState();
      const castable = getCastableRituals(state);
      if (castable.length === 0) return;
      clearSelection();
      uiMode = 'RITUAL_TARGET';
      selectedRitualId = castable[0].id;
      selectedRayIndex = 0;
      selectedVoidTargetSq =
        castable[0].type === 'VOID_COLLAPSE' ? castable[0].targetSquares[0] : -1;
      rebuildPreviewAndHud();
    },
    onPickRitual(ritualId) {
      selectedRitualId = ritualId;
      selectedRayIndex = 0;
      selectedVoidTargetSq = -1;
      rebuildPreviewAndHud();
    },
    onCycleRailgunRay() {
      selectedRayIndex++;
      rebuildPreviewAndHud();
    },
    onConfirmRitual() {
      commitMajorRitual();
    },
    onOpenBurnMode() {
      const state = getState();
      legalBurnSquares = getLegalSoulBurnSquares(state);
      if (legalBurnSquares.length === 0) return;
      clearSelection();
      uiMode = 'SOUL_BURN';
      selectedBurnSq = -1;
      rebuildPreviewAndHud();
    },
    onConfirmBurn() {
      commitSoulBurn();
    },
    onConfirmSurge() {
      commitTacticalSurge();
    },
    onSkipSurge() {
      const state = getState();
      if (state.rituals) state.rituals.pendingSurges = [];
      exitSpecialMode();
      scheduleBotTurn();
    },
    onCancelMode() {
      exitSpecialMode();
    }
  });

  initTouchInput(canvas, {
    onTileDown: handleTileDown,
    onTileMove: handleTileMove,
    onTileUp: handleTileUp,
    onCancel: handleTouchCancel
  });

  initTitleAndCodex({
    onStartVsBot(cfg) {
      activePuzzle = null;
      matchConfig.gameMode = 'ai';
      matchConfig.difficulty = AI_PROFILES[cfg.difficulty] ? cfg.difficulty : 'arcanist';
      matchConfig.humanColor = cfg.humanColor === 'b' ? 'b' : 'w';
      applyBoardFlip(matchConfig.humanColor === 'b', true);
      resetMatch();
      showBanner(`LAWAN ${AI_PROFILES[matchConfig.difficulty].label}!`, 'cyan', 1200);
    },
    onStartPassPlay() {
      activePuzzle = null;
      matchConfig.gameMode = '2p';
      applyBoardFlip(false, true);
      resetMatch();
      showBanner('MAIN BERDUA (2P)', 'gold', 1000);
    },
    onStartPuzzle(puzzleId) {
      startPuzzle(puzzleId);
    }
  });

  function checkPuzzleGoal(evName, ev) {
    if (!activePuzzle || puzzleSolvedInSession) return;
    if (activePuzzle.checkSolved(evName, ev)) {
      puzzleSolvedInSession = true;
      if (!statsStore.puzzlesSolved.includes(activePuzzle.id)) {
        statsStore.puzzlesSolved.push(activePuzzle.id);
        saveStats();
      }
      inspectorText = `★ TEKA-TEKI SELESAI! (${activePuzzle.title})`;
      showBanner('★ TEKA-TEKI SELESAI! ★', 'gold', 2200);
      rebuildPreviewAndHud();
    }
  }

  on('SPELL_CAST', (ev) => {
    statsStore.spellsCast++;
    saveStats();
    checkPuzzleGoal('SPELL_CAST', ev);
  });

  on('PIECE_CAPTURED', (ev) => {
    checkPuzzleGoal('PIECE_CAPTURED', ev);
  });

  on('STATE_CHANGED', ({ reason, state }) => {
    syncCheckKingSq(state);
    syncBoardJuiceState(state);
    rebuildPreviewAndHud();
      if (reason !== 'UNDO') {
        const delay = reason === 'RITUAL'
          ? 1450
          : (reason === 'SOUL_BURN' ? 1120 : (reason === 'SURGE' ? 980 : 180));
        scheduleBotTurn(delay);
      }
  });

  on('GAME_OVER', (ev) => {
    cancelBotSearch();
    if (matchConfig.gameMode !== 'puzzle') {
      statsStore.matches++;
      if (ev.status === 'CHECKMATE') {
        if (matchConfig.gameMode === 'ai') {
          if (ev.winner === matchConfig.humanColor) statsStore.humanWins++;
          else statsStore.botWins++;
        } else {
          statsStore.humanWins++;
        }
      } else {
        statsStore.draws++;
      }
      saveStats();
    }
    uiMode = 'NORMAL';
    activeSurge = null;
    clearPreview();
    rebuildPreviewAndHud();
  });

  const initialState = getState();
  syncRitualsForTurn(null, initialState);
  syncCheckKingSq(initialState);
  syncBoardJuiceState(initialState);
  rebuildPreviewAndHud();
  showTitleScreen(statsStore, matchConfig);

  startLoop(updateAnimations, renderFrame);
}

boot();
