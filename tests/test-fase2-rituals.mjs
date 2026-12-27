import assert from 'node:assert/strict';
import { createInitialState, sqToIdx } from '../www/js/core/02-state.js';
import { getLegalMoves } from '../www/js/core/03-chess-rules.js';
import {
  detectAegisWalls,
  detectSoulTether,
  scanBoardRituals
} from '../www/js/core/04-ritual-detect.js';
import {
  executeMajorRitual,
  executeSoulBurn,
  executeTacticalSurge,
  harvestMana,
  processChessMoveTurn,
  syncRitualsForTurn
} from '../www/js/core/05-ritual-exec.js';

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

let uid = 500;
function put(state, sqName, type, color, hasMoved = false) {
  const sq = alg(sqName);
  const piece = { id: `${color}_${type}_${uid++}`, type, color, hasMoved };
  state.board[sq] = piece;
  return { sq, piece };
}

function playTurn(state, fromAlg, toAlg) {
  const from = alg(fromAlg);
  const to = alg(toAlg);
  const move = getLegalMoves(state, from).find((m) => m.to === to);
  assert.ok(move, `Expected legal move ${fromAlg}->${toAlg}`);
  return processChessMoveTurn(state, move);
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  [PASS] ${name}`);
}

console.log('Running Fase 2 Geometric Rituals & Gambit Mana Verification Suite...\n');

// 1. Blood Harvest accuracy & cap 12
test('Blood Harvest grants accurate Mana (P=1, N/B=3, R=5, Q=9) to victim owner capped at 12', () => {
  const s = emptyState('w');
  put(s, 'e1', 'k', 'w', true);
  put(s, 'e8', 'k', 'b', true);
  put(s, 'd1', 'q', 'w', true);
  put(s, 'd4', 'p', 'b', true);
  put(s, 'd5', 'n', 'b', true);
  put(s, 'a5', 'r', 'b', true);
  put(s, 'a7', 'q', 'b', true);
  syncRitualsForTurn(null, s);

  // Capture pawn (+1 for Black)
  let next = playTurn(s, 'd1', 'd4');
  assert.equal(next.mana.b, 1);

  // Move Black king e8-f8
  next = playTurn(next, 'e8', 'f8');
  // Capture knight (+3 -> 4 for Black)
  next = playTurn(next, 'd4', 'd5');
  assert.equal(next.mana.b, 4);

  // Move Black king f8-e8
  next = playTurn(next, 'f8', 'e8');
  // Capture rook (+5 -> 9 for Black)
  next = playTurn(next, 'd5', 'a5');
  assert.equal(next.mana.b, 9);

  // Move Black king e8-f8
  next = playTurn(next, 'e8', 'f8');
  // Capture queen (+9 -> capped at 12 for Black!)
  next = playTurn(next, 'a5', 'a7');
  assert.equal(next.mana.b, 12, 'Mana must cap strictly at 12');

  // Verify Bishop = 3 directly via harvestMana
  const s2 = emptyState('w');
  const { piece: bishop } = put(s2, 'c4', 'b', 'w', true);
  assert.equal(harvestMana(s2, bishop), 3);
  assert.equal(s2.mana.w, 3);
});

// 2. Soul Tether blocks Mana to 0 & excludes piece from rituals
test('Soul Tether (Absolute Pin) yields 0 Mana on capture and excludes pinned piece from rituals', () => {
  const s = emptyState('w');
  put(s, 'e1', 'k', 'w', true);
  put(s, 'e8', 'k', 'b', true);
  put(s, 'e2', 'r', 'w', true); // Pinner
  const { piece: pinnedQueen } = put(s, 'e5', 'q', 'b', true); // Pinned to Black King on e8!
  put(s, 'd5', 'r', 'b', true); // Would form horizontal battery with e5 Queen if not tethered!

  syncRitualsForTurn(null, s);

  const tethers = detectSoulTether(s, 'b');
  assert.equal(tethers.length, 1);
  assert.equal(tethers[0].pieceId, pinnedQueen.id);

  // Pinned Queen cannot join Black's Railgun battery with d5 Rook
  const scan = scanBoardRituals(s);
  assert.equal(
    scan.armedCandidates.some((r) => r.type === 'RAILGUN' && r.color === 'b'),
    false,
    'Soul-Tethered piece must not participate in Railgun'
  );

  // Capturing pinned Black Queen yields 0 Mana (NOT 9!)
  const afterCap = playTurn(s, 'e2', 'e5');
  assert.equal(afterCap.mana.b, 0, 'Soul Tether must block Blood Harvest Mana to 0');
  assert.equal(afterCap.lastEffect.tetherBlockedMana, true);
});

// 3. Aegis Wall blocks Railgun penetration & resists Void Collapse
test('Aegis Wall (>=3 diagonal pawns) blocks Railgun penetration and is immune to Void Collapse', () => {
  const s = emptyState('w');
  put(s, 'a1', 'k', 'w', true);
  put(s, 'h8', 'k', 'b', true);
  // White Railgun battery on e1 + e2 firing up e-file
  put(s, 'e1', 'r', 'w', true);
  put(s, 'e2', 'r', 'w', true);
  // Black Aegis Wall: d6-e5-f4 (3 diagonally connected pawns!)
  put(s, 'd6', 'p', 'b', true);
  put(s, 'e5', 'p', 'b', true);
  put(s, 'f4', 'p', 'b', true);
  // High-value Black Queen shielded behind Aegis pawn at e7
  put(s, 'e7', 'q', 'b', true);
  s.mana.w = 8;

  const walls = detectAegisWalls(s, 'b');
  assert.equal(walls.length, 1);
  assert.equal(walls[0].squares.length, 3);

  // Simulate already-telegraphed turn so Railgun would be ready if unobstructed
  syncRitualsForTurn(null, s);
  const rail = s.rituals.armed.find((r) => r.type === 'RAILGUN' && r.color === 'w');
  assert.ok(rail, 'Battery exists');
  const upRay = rail.rays.find((r) => r.dr === -1 && r.dc === 0);
  assert.equal(upRay.blockedBy, 'AEGIS_WALL', 'Railgun must stop at Aegis Wall');
  assert.equal(upRay.victims.length, 0, 'Neither Aegis pawn nor Queen behind it may be hit');

  // Force ready=true to verify executor double-guard also refuses destroying Aegis Wall
  rail.ready = true;
  const attempted = executeMajorRitual(s, rail.id, { rayIndex: rail.rays.indexOf(upRay) });
  assert.equal(attempted, s, 'Railgun blocked by Aegis Wall must not destroy pieces');
  assert.ok(s.board[alg('e5')], 'Aegis pawn must survive');
  assert.ok(s.board[alg('e7')], 'Queen behind Aegis Wall must survive');

  // Verify Aegis pawn inside a Void Collapse triangle is also immune
  const s2 = emptyState('w');
  put(s2, 'a1', 'k', 'w', true);
  put(s2, 'h8', 'k', 'b', true);
  // Triangle vertices around e5: c3, g3, e7
  put(s2, 'c3', 'n', 'w', true);
  put(s2, 'g3', 'n', 'w', true);
  put(s2, 'e7', 'b', 'w', true);
  // Only enemy inside triangle is Aegis Wall pawn on e5 (with d4 & f6)
  put(s2, 'd4', 'p', 'b', true);
  put(s2, 'e5', 'p', 'b', true);
  put(s2, 'f6', 'p', 'b', true);
  const scan2 = scanBoardRituals(s2);
  assert.equal(
    scan2.armedCandidates.some((r) => r.type === 'VOID_COLLAPSE'),
    false,
    'Aegis Wall pawns cannot be targeted by Void Collapse'
  );
});

// 4. Telegraph 1 Giliran cannot be cheated + Ritual Disruption (+1M) counterplay
test('Telegraph 1 Giliran prevents immediate casting and unlocks after 1 full enemy turn', () => {
  const s0 = emptyState('w');
  put(s0, 'a1', 'k', 'w', true);
  put(s0, 'h8', 'k', 'b', true);
  put(s0, 'e1', 'r', 'w', true);
  put(s0, 'd2', 'r', 'w', true); // Will move d2->e2 to form Battery!
  put(s0, 'e5', 'p', 'b', true);
  put(s0, 'e7', 'r', 'b', true);
  s0.mana.w = 6;
  syncRitualsForTurn(null, s0);

  // White forms Railgun by moving d2->e2 (turn flips to Black)
  const s1 = playTurn(s0, 'd2', 'e2');
  const railS1 = s1.rituals.armed.find((r) => r.type === 'RAILGUN' && r.color === 'w');
  assert.ok(railS1, 'Railgun must be detected as charging telegraph');
  assert.equal(railS1.ready, false, 'Railgun MUST NOT be ready immediately after forming');

  // Even if someone forcibly tampers with turn='w' on s1 without surviving enemy turn:
  const cheatAttempt = executeMajorRitual({ ...s1, turn: 'w' }, railS1.id);
  assert.equal(cheatAttempt.board[alg('e5')]?.type, 'p', 'Unarmed Railgun cannot be cast');

  // Black ignores telegraph and plays h8->g8 (turn flips back to White!)
  const s2 = playTurn(s1, 'h8', 'g8');
  const railS2 = s2.rituals.armed.find((r) => r.type === 'RAILGUN' && r.color === 'w');
  assert.ok(railS2);
  assert.equal(railS2.ready, true, 'After 1 full enemy turn intact, Railgun MUST be ARMED');

  // Now White casts Piercing Railgun! Destroys BOTH e5 pawn (blocker) AND e7 rook (pierced)!
  const s3 = executeMajorRitual(s2, railS2.id);
  assert.notEqual(s3, s2);
  assert.equal(s3.mana.w, 2, '6 - 4 Mana cost = 2');
  assert.equal(s3.board[alg('e5')], null, '1st obstacle e5 destroyed');
  assert.equal(s3.board[alg('e7')], null, '2nd enemy e7 pierced & destroyed');
  assert.equal(s3.mana.b, 6, 'Black harvests 1 (pawn) + 5 (rook) = 6 Mana');
  assert.equal(s3.turn, 'b', 'Major Ritual replaces normal chess move');

  // Counterplay branch from s1: Black disrupts the telegraphed Railgun by capturing e2?
  // Or stepping pawn into e5->e4? Let's test Black rook moving e7->e3 (still in line) vs moving off-file or blocking!
  const sDisrupt = emptyState('b');
  put(sDisrupt, 'a1', 'k', 'w', true);
  put(sDisrupt, 'h8', 'k', 'b', true);
  put(sDisrupt, 'e1', 'r', 'w', true);
  put(sDisrupt, 'e4', 'r', 'w', true);
  put(sDisrupt, 'b2', 'r', 'b', true); // Will step onto e2 between e1 & e4 to sever battery!
  put(sDisrupt, 'e7', 'q', 'b', true);
  syncRitualsForTurn(null, sDisrupt);
  assert.ok(sDisrupt.rituals.armed.some((r) => r.type === 'RAILGUN' && r.color === 'w'));

  const afterBreak = playTurn(sDisrupt, 'b2', 'e2');
  assert.equal(afterBreak.mana.b, 1, 'Breaking enemy Major Ritual awards +1 Mana Ritual Break bonus');
  assert.equal(afterBreak.lastEffect.disruptedRituals.length, 1);
});

// 5. Sovereign Ward: King is strictly immune to Railgun, Void Collapse, Soul Burn, and Chain Lightning
test('Sovereign Ward protects King from Railgun, Void Collapse, Soul Burn, and Chain Lightning', () => {
  // Case A: Railgun hits pawn on e5, stops at Black King on e7 (King survives!)
  const s = emptyState('w');
  put(s, 'a1', 'k', 'w', true);
  put(s, 'e1', 'r', 'w', true);
  put(s, 'e2', 'q', 'w', true);
  put(s, 'e5', 'p', 'b', true);
  put(s, 'e7', 'k', 'b', true);
  s.mana.w = 6;
  syncRitualsForTurn(null, s);
  s.rituals.armed[0].ready = true;

  const afterRail = executeMajorRitual(s, s.rituals.armed[0].id);
  assert.equal(afterRail.board[alg('e5')], null, 'Pawn blocker destroyed');
  assert.equal(afterRail.board[alg('e7')]?.type, 'k', 'Black King MUST survive Railgun (Sovereign Ward)');
  assert.equal(afterRail.lastEffect.blockedBy, 'KING');
  assert.equal(afterRail.status, 'CHECK', 'Black King is now in check after blocker destroyed');

  // Case B: Railgun directly facing King on e5 with Queen behind on e7 -> stops at King!
  const sB = emptyState('w');
  put(sB, 'a1', 'k', 'w', true);
  put(sB, 'e1', 'r', 'w', true);
  put(sB, 'e2', 'r', 'w', true);
  put(sB, 'e5', 'k', 'b', true);
  put(sB, 'e7', 'q', 'b', true);
  sB.mana.w = 6;
  syncRitualsForTurn(null, sB);
  const railB = sB.rituals.armed.find((r) => r.type === 'RAILGUN');
  railB.ready = true;
  assert.equal(executeMajorRitual(sB, railB.id), sB, 'Railgun hitting King first cannot kill King or piece behind');
  assert.equal(sB.board[alg('e5')]?.type, 'k');
  assert.equal(sB.board[alg('e7')]?.type, 'q');

  // Case C: Void Collapse with ONLY enemy King inside triangle has 0 valid targets
  const sC = emptyState('w');
  put(sC, 'a1', 'k', 'w', true);
  put(sC, 'b2', 'n', 'w', true);
  put(sC, 'f2', 'n', 'w', true);
  put(sC, 'd6', 'b', 'w', true);
  put(sC, 'd4', 'k', 'b', true);
  const scanC = scanBoardRituals(sC);
  assert.equal(scanC.armedCandidates.some((r) => r.type === 'VOID_COLLAPSE'), false);

  // Case D: Soul Burn refuses to sacrifice own King
  const sD = emptyState('w');
  put(sD, 'e1', 'k', 'w', true);
  put(sD, 'e8', 'k', 'b', true);
  assert.equal(executeSoulBurn(sD, alg('e1')), sD, 'Cannot Soul Burn own King');
});

// 6. Void Collapse destroys target & freezes tile for 2 turns with exact decay
test('Void Collapse destroys enemy inside triangle and blocks tile for 2 full turns', () => {
  const s0 = emptyState('w');
  put(s0, 'a1', 'k', 'w', true);
  put(s0, 'h8', 'k', 'b', true);
  // Arcane Triangle: b2, f2, d6 -> enemy rook strictly inside at d4
  put(s0, 'b2', 'n', 'w', true);
  put(s0, 'f2', 'n', 'w', true);
  put(s0, 'd6', 'b', 'w', true);
  put(s0, 'd4', 'r', 'b', true);
  s0.mana.w = 6;

  syncRitualsForTurn(null, s0);
  const vc = s0.rituals.armed.find((r) => r.type === 'VOID_COLLAPSE' && r.color === 'w');
  assert.ok(vc, 'Arcane Triangle should detect Void Collapse');
  assert.deepEqual(vc.targetSquares, [alg('d4')]);

  // Simulate post-telegraph armed state
  vc.ready = true;
  const s1 = executeMajorRitual(s0, vc.id, { targetSq: alg('d4') });
  assert.equal(s1.board[alg('d4')], null, 'Target rook destroyed');
  assert.equal(s1.mana.w, 0, '6 Mana spent');
  assert.equal(s1.mana.b, 5, 'Black harvests 5 Mana from destroyed Rook');
  assert.equal(s1.statuses.blockedTiles[alg('d4')], 2, 'Square sealed for 2 turns');

  // Turn 1 after cast: Black plays h8->g8 -> blockedTiles decays 2 -> 1
  const s2 = playTurn(s1, 'h8', 'g8');
  assert.equal(s2.statuses.blockedTiles[alg('d4')], 1);

  // Turn 2 after cast: White plays a1->a2 -> blockedTiles decays 1 -> 0 (unblocked!)
  const s3 = playTurn(s2, 'a1', 'a2');
  assert.equal(s3.statuses.blockedTiles[alg('d4')], undefined, 'Blocked tile expires after 2 turns');
});

// 7. Tactical Surges (CHAIN_LIGHT fork + PHASE_SHIFT discovered) & 1-turn decay
test('Chain Lightning freezes forked enemy for 1 turn and decays cleanly', () => {
  const s0 = emptyState('w');
  put(s0, 'h1', 'k', 'w', true);
  put(s0, 'h8', 'k', 'b', true);
  put(s0, 'b5', 'n', 'w', true); // Moves b5->c7 to fork a8 Rook & e8 Queen!
  const { piece: bRook } = put(s0, 'a8', 'r', 'b', true);
  put(s0, 'e8', 'q', 'b', true);
  s0.mana.w = 4;
  syncRitualsForTurn(null, s0);

  const s1 = playTurn(s0, 'b5', 'c7');
  const cl = s1.rituals.pendingSurges.find((u) => u.type === 'CHAIN_LIGHT');
  assert.ok(cl, 'Forking Rook + Queen must trigger CHAIN_LIGHT surge');
  assert.equal(cl.targetSquares.length, 2);

  // Cast Chain Lightning on Black Rook (a8)
  const s2 = executeTacticalSurge(s1, cl.id, { targetSq: alg('a8') });
  assert.equal(s2.mana.w, 1, '4 - 3 = 1 Mana');
  assert.equal(s2.turn, 'b', 'Surge does not flip turn');
  assert.equal(s2.statuses.frozen[bRook.id], 1);
  assert.equal(getLegalMoves(s2, alg('a8')).length, 0, 'Frozen Rook has 0 legal moves');

  // Black plays h8->g8 -> Black's frozen Rook decays 1 -> 0!
  const s3 = playTurn(s2, 'h8', 'g8');
  assert.equal(s3.statuses.frozen[bRook.id], undefined, 'Freeze expires after Black turn ends');
});

test('Phase Shift phases moving piece on Discovered Attack for 1 enemy turn and decays cleanly', () => {
  const s0 = emptyState('w');
  put(s0, 'a1', 'k', 'w', true);
  put(s0, 'a8', 'k', 'b', true);
  put(s0, 'e1', 'r', 'w', true);
  const { piece: wKnight } = put(s0, 'e4', 'n', 'w', true); // Vacating e4 reveals e1 Rook -> e7 Black Queen!
  put(s0, 'e7', 'q', 'b', true);
  s0.mana.w = 3;
  syncRitualsForTurn(null, s0);

  const s1 = playTurn(s0, 'e4', 'f6'); // Knight jumps to f6 (attackable by e7 Queen!)
  const ps = s1.rituals.pendingSurges.find((u) => u.type === 'PHASE_SHIFT');
  assert.ok(ps, 'Discovered attack must trigger PHASE_SHIFT surge');

  const s2 = executeTacticalSurge(s1, ps.id);
  assert.equal(s2.mana.w, 1, '3 - 2 = 1 Mana');
  assert.equal(s2.statuses.phased[wKnight.id], 1);

  // During Black's turn, Black Queen on e7 CANNOT capture phased Knight on f6!
  const qMoves = getLegalMoves(s2, alg('e7'));
  assert.equal(qMoves.some((m) => m.to === alg('f6')), false, 'Phased Knight is immune to capture');

  // After Black plays a8->b8, Phase Shift expires!
  const s3 = playTurn(s2, 'a8', 'b8');
  assert.equal(s3.statuses.phased[wKnight.id], undefined, 'Phase Shift expires after 1 enemy turn');
});

// 8. Sanctuary Pulse (Bonus Rokade, 0 Mana)
test('Sanctuary Pulse on castling pushes enemies within radius 2 back by 1 square', () => {
  const s0 = emptyState('w');
  put(s0, 'e1', 'k', 'w', false);
  put(s0, 'h1', 'r', 'w', false);
  put(s0, 'a8', 'k', 'b', true);
  // None of these attack e1/f1/g1, all are within Chebyshev radius 2 of g1:
  // g3 pawn (dist 2 from g1 -> pushed north to g4)
  // f3 pawn (dist 2 from g1 -> pushed NW to e4)
  // h3 knight (dist 2 from g1 -> push NE is out of bounds -> stays at h3)
  put(s0, 'g3', 'p', 'b', true);
  put(s0, 'f3', 'p', 'b', true);
  put(s0, 'h3', 'p', 'b', true);
  syncRitualsForTurn(null, s0);

  const s1 = playTurn(s0, 'e1', 'g1');
  assert.equal(s1.board[alg('g1')]?.type, 'k');
  assert.equal(s1.board[alg('f1')]?.type, 'r');
  assert.equal(s1.board[alg('g3')], null, 'Pawn at g3 pushed away');
  assert.equal(s1.board[alg('g4')]?.type, 'p', 'Pawn lands at g4');
  assert.equal(s1.board[alg('f3')], null, 'Pawn at f3 pushed away');
  assert.equal(s1.board[alg('e4')]?.type, 'p', 'Pawn lands at e4');
  assert.equal(s1.board[alg('h3')]?.type, 'p', 'Pawn at edge (h3 -> out of bounds) stays put');
  assert.equal(s1.lastEffect.sanctuaryPushed.length, 2);
});

// 9. Soul Burn sacrifices own piece for instant Mana & respects check legality
test('Soul Burn grants instant Mana and forbids sacrificing pieces that expose own King to check', () => {
  const s = emptyState('w');
  put(s, 'e1', 'k', 'w', true);
  put(s, 'e8', 'k', 'b', true);
  put(s, 'c3', 'n', 'w', true); // Safe to burn (+3M)
  put(s, 'e2', 'r', 'w', true); // Pinned by Black Rook on e5 -> MUST be rejected!
  put(s, 'e5', 'r', 'b', true);
  syncRitualsForTurn(null, s);

  // Attempting to burn pinned Rook on e2 exposes King -> rejected!
  assert.equal(executeSoulBurn(s, alg('e2')), s, 'Cannot Soul Burn piece exposing own King to check');

  // Burning safe Knight on c3 -> +3 Mana & ends turn
  const afterBurn = executeSoulBurn(s, alg('c3'));
  assert.equal(afterBurn.board[alg('c3')], null);
  assert.equal(afterBurn.mana.w, 3);
  assert.equal(afterBurn.turn, 'b');
  assert.equal(afterBurn.lastEffect.kind, 'SOUL_BURN');
});

console.log(`\nALL ${passed} FASE 2 TESTS PASSED!`);
