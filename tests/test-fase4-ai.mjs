import assert from 'node:assert/strict';
import { createInitialState, sqToIdx } from '../www/js/core/02-state.js';
import { getLegalMoves } from '../www/js/core/03-chess-rules.js';
import {
  executeMajorRitual,
  executeSoulBurn,
  executeTacticalSurge,
  processChessMoveTurn,
  syncRitualsForTurn
} from '../www/js/core/05-ritual-exec.js';
import { AI_PROFILES, evaluateState } from '../www/js/ai/40-bot-eval.js';
import { chooseBestAction } from '../www/js/ai/41-bot-worker.js';

function alg(str) {
  const col = str.charCodeAt(0) - 97;
  const row = 8 - parseInt(str[1], 10);
  return sqToIdx(row, col);
}

function emptyState(turn = 'w') {
  const s = createInitialState();
  s.board.fill(null);
  s.turn = turn;
  s.enPassantSq = null;
  s.status = 'PLAYING';
  s.winner = null;
  s.history = [];
  s.mana = { w: 0, b: 0 };
  s.statuses = { frozen: {}, phased: {}, blockedTiles: {} };
  s.rituals = { auras: [], armed: [], pendingSurges: [] };
  return s;
}

let uid = 900;
function put(state, sqName, type, color, hasMoved = false) {
  const sq = alg(sqName);
  const piece = { id: `${color}_${type}_${uid++}`, type, color, hasMoved };
  state.board[sq] = piece;
  return { sq, piece };
}

function applyBotResult(state, res) {
  assert.ok(res.action, 'Bot must return a non-null action on non-terminal state');
  let next = state;
  if (res.action.kind === 'MOVE') {
    const legal = getLegalMoves(state, res.action.from).filter((m) => m.to === res.action.to);
    assert.ok(legal.length > 0, `Bot MOVE must be legal (${res.action.from} -> ${res.action.to})`);
    const move = res.action.promotion
      ? legal.find((m) => m.promotion === res.action.promotion)
      : legal[0];
    assert.ok(move, 'Matching legal promotion move must exist');
    next = processChessMoveTurn(state, move);
    if (res.followUpSurge) {
      const afterSurge = executeTacticalSurge(next, res.followUpSurge.surgeId, {
        targetSq: res.followUpSurge.targetSq
      });
      assert.notEqual(afterSurge, next, 'Bot followUpSurge must be valid');
      next = afterSurge;
    }
  } else if (res.action.kind === 'MAJOR_RITUAL') {
    next = executeMajorRitual(state, res.action.ritualId, {
      rayIndex: res.action.rayIndex,
      targetSq: res.action.targetSq
    });
    assert.notEqual(next, state, 'Bot MAJOR_RITUAL must be valid and legal');
  } else if (res.action.kind === 'SOUL_BURN') {
    next = executeSoulBurn(state, res.action.sq);
    assert.notEqual(next, state, 'Bot SOUL_BURN must be valid and legal');
  } else {
    assert.fail(`Unknown bot action kind: ${res.action.kind}`);
  }
  return next;
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  [PASS] ${name}`);
}

console.log('Running Fase 4 Ritual-Aware AI Verification Suite...\n');

// 1. Heuristic evaluation sanity (Material, Gambit Mana, Soul Tether, Aegis Wall, Railgun threat)
test('evaluateState scores symmetric opening near 0 and rewards Mana, Soul Tether & Aegis Wall', () => {
  const s0 = createInitialState();
  syncRitualsForTurn(null, s0);
  assert.equal(evaluateState(s0, 'w', 'arcanist'), 0, 'Symmetric opening must evaluate to 0');

  // Gambit Mana value scales by difficulty personality
  const sMana = createInitialState();
  sMana.mana.w = 6;
  const novScore = evaluateState(sMana, 'w', 'novice');
  const magScore = evaluateState(sMana, 'w', 'archmage');
  assert.ok(novScore > 0, 'Mana must have positive score');
  assert.ok(magScore > novScore, 'Archmage values Gambit Mana more strongly than Novice');

  // Soul Tether on enemy Queen gives big positive bonus (Archmage > Novice)
  const sPin = emptyState('w');
  put(sPin, 'a1', 'k', 'w', true);
  put(sPin, 'e8', 'k', 'b', true);
  put(sPin, 'e2', 'r', 'w', true);
  put(sPin, 'e5', 'q', 'b', true); // Pinned to Black King on e8!
  syncRitualsForTurn(null, sPin);

  const sNoPin = emptyState('w');
  put(sNoPin, 'a1', 'k', 'w', true);
  put(sNoPin, 'e8', 'k', 'b', true);
  put(sNoPin, 'e2', 'r', 'w', true);
  put(sNoPin, 'd5', 'q', 'b', true); // Not pinned
  syncRitualsForTurn(null, sNoPin);

  const pinDiffArch = evaluateState(sPin, 'w', 'archmage') - evaluateState(sNoPin, 'w', 'archmage');
  const pinDiffNov = evaluateState(sPin, 'w', 'novice') - evaluateState(sNoPin, 'w', 'novice');
  assert.ok(pinDiffArch > 200, `Soul Tether on enemy Queen must give high bonus (got ${pinDiffArch})`);
  assert.ok(pinDiffArch > pinDiffNov, 'Archmage prioritizes Soul Tether more than Novice');
});

// 2. All 3 difficulties return legal moves cleanly within time budget
test('Novice, Arcanist, and Archmage return legal moves within responsive timeout bounds', () => {
  const s0 = createInitialState();
  syncRitualsForTurn(null, s0);

  for (const level of ['novice', 'arcanist', 'archmage']) {
    const budget = AI_PROFILES[level].timeBudgetMs;
    const res = chooseBestAction(s0, { difficulty: level, timeBudgetMs: budget });
    assert.ok(res.action, `${level} must return an action`);
    assert.ok(
      res.stats.elapsedMs <= budget + 250,
      `${level} exceeded timeout guard: ${res.stats.elapsedMs}ms > ${budget}ms`
    );
    const next = applyBotResult(s0, res);
    assert.equal(next.turn, 'b');
  }
});

// 3. Bot fires an ARMED Railgun when high-value targets are lined up
test('Bot fires ARMED Railgun to obliterate enemy Pawn + Queen and emits RPG quip', () => {
  const s = emptyState('b');
  put(s, 'a8', 'k', 'b', true);
  put(s, 'h1', 'k', 'w', true);
  // Black Railgun battery on e8 + e7 firing down e-file at White Pawn (e4) + White Queen (e2)
  put(s, 'e8', 'r', 'b', true);
  put(s, 'e7', 'r', 'b', true);
  put(s, 'e4', 'p', 'w', true);
  put(s, 'e2', 'q', 'w', true);
  s.mana.b = 6;
  syncRitualsForTurn(null, s);

  const rail = s.rituals.armed.find((r) => r.type === 'RAILGUN' && r.color === 'b');
  assert.ok(rail);
  rail.ready = true; // Armed since previous turn

  const res = chooseBestAction(s, { difficulty: 'arcanist', timeBudgetMs: 700 });
  assert.equal(res.action.kind, 'MAJOR_RITUAL', 'Bot must fire armed Railgun at Pawn + Queen');
  assert.equal(res.action.spellType, 'RAILGUN');
  assert.ok(res.quip && res.quip.length > 0, 'Bot should emit retro RPG quip when firing Railgun');

  const after = applyBotResult(s, res);
  assert.equal(after.board[alg('e4')], null, 'Pawn destroyed by bot Railgun');
  assert.equal(after.board[alg('e2')], null, 'Queen destroyed by bot Railgun');
});

// 4. Bot reacts defensively to an incoming telegraphed enemy Railgun!
test('Bot evades or disrupts a telegraphed enemy Railgun aimed at its Queen', () => {
  const s = emptyState('b');
  put(s, 'a1', 'k', 'w', true);
  put(s, 'h8', 'k', 'b', true);
  // White has a CHARGING Railgun (e1 + e2 Rooks, 4 Mana) aimed straight at Black Pawn (e5) + Black Queen (e7)!
  put(s, 'e1', 'r', 'w', true);
  put(s, 'e2', 'r', 'w', true);
  put(s, 'e5', 'p', 'b', true);
  const { piece: bQueen } = put(s, 'e7', 'q', 'b', true);
  s.mana.w = 4;
  syncRitualsForTurn(null, s);

  // Confirm White's Railgun currently threatens Black's Queen
  const threatBefore = s.rituals.armed.find((r) => r.type === 'RAILGUN' && r.color === 'w');
  assert.ok(threatBefore && threatBefore.hasValidTarget);

  const res = chooseBestAction(s, { difficulty: 'archmage', timeBudgetMs: 900 });
  const after = applyBotResult(s, res);

  // After Bot's defensive reply, White's armed Railgun must NO LONGER be able to kill Black's Queen!
  const whiteRailAfter = after.rituals.armed.find((r) => r.type === 'RAILGUN' && r.color === 'w');
  const queenStillInCrosshair = Boolean(
    whiteRailAfter &&
    whiteRailAfter.rays.some((ray) => ray.victims.some((v) => v.piece.id === bQueen.id))
  );
  assert.equal(
    queenStillInCrosshair,
    false,
    'Bot must move Queen out of line or disrupt the enemy Railgun battery!'
  );
});

// 5. Bot spots immediate Checkmate-in-1
test('Bot finds forced Checkmate-in-1 immediately', () => {
  const s = emptyState('w');
  put(s, 'g1', 'k', 'w', true);
  put(s, 'h8', 'k', 'b', true);
  put(s, 'g7', 'p', 'b', true);
  put(s, 'h7', 'p', 'b', true);
  put(s, 'a1', 'r', 'w', true); // Ra1->a8# back-rank mate!
  syncRitualsForTurn(null, s);

  const res = chooseBestAction(s, { difficulty: 'novice', timeBudgetMs: 500 });
  const after = applyBotResult(s, res);
  assert.equal(after.status, 'CHECKMATE', 'Bot must deliver Ra8# checkmate');
  assert.equal(after.winner, 'w');
});

// 6. Bot chains CHAIN_LIGHT Tactical Surge on a Fork when affordable
test('Bot chains CHAIN_LIGHT surge after executing a high-value Fork', () => {
  const s = emptyState('w');
  put(s, 'h3', 'k', 'w', true);
  put(s, 'f3', 'p', 'w', true); // Shields rank 3 so a8 Rook has no Zwischenzug check!
  put(s, 'h8', 'k', 'b', true);
  put(s, 'b5', 'n', 'w', true); // b5->c7 forks a8 Rook & e8 Queen!
  put(s, 'b6', 'p', 'w', true); // Defends c7 so Qe8xc7 loses the Queen!
  put(s, 'a8', 'r', 'b', true);
  put(s, 'e8', 'q', 'b', true);
  s.mana.w = 4;
  syncRitualsForTurn(null, s);

  const res = chooseBestAction(s, { difficulty: 'archmage', timeBudgetMs: 800 });
  assert.equal(res.action.kind, 'MOVE');
  assert.equal(res.action.to, alg('c7'), 'Archmage should play Knight fork b5->c7');
  assert.ok(res.followUpSurge && res.followUpSurge.spellType === 'CHAIN_LIGHT', 'Archmage should chain CHAIN_LIGHT surge');

  const after = applyBotResult(s, res);
  assert.equal(Object.keys(after.statuses.frozen).length, 1, 'One forked enemy piece must be frozen');
});

// 7. Mini self-play stability test (6 plies Bot vs Bot, zero illegal moves, zero hangs)
test('6-ply Bot vs Bot self-play produces 100% legal transitions without hanging', () => {
  let state = createInitialState();
  syncRitualsForTurn(null, state);
  const levels = ['novice', 'arcanist', 'archmage'];

  for (let ply = 0; ply < 6; ply++) {
    const lv = levels[ply % levels.length];
    const res = chooseBestAction(state, { difficulty: lv, timeBudgetMs: 350 });
    assert.ok(res.stats.elapsedMs < 600, `Ply ${ply} must stay responsive`);
    state = applyBotResult(state, res);
  }
  assert.equal(state.history.length, 6);
});

console.log(`\nALL ${passed} FASE 4 AI TESTS PASSED!`);
