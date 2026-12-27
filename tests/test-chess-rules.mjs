import assert from 'node:assert/strict';
import { createInitialState, sqToIdx } from '../www/js/core/02-state.js';
import {
  applyMove,
  findKingSq,
  getAllLegalMoves,
  getGameStatus,
  getLegalMoves,
  isKingInCheck,
  isSquareAttacked,
  sqToAlgebraic
} from '../www/js/core/03-chess-rules.js';

function alg(str) {
  const col = str.charCodeAt(0) - 97; // 'a' = 0
  const row = 8 - parseInt(str[1], 10); // '8' = 0, '1' = 7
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
  return s;
}

let uid = 100;
function put(state, sqName, type, color, hasMoved = false) {
  const sq = alg(sqName);
  const piece = { id: `${color}_${type}_${uid++}`, type, color, hasMoved };
  state.board[sq] = piece;
  return { sq, piece };
}

function play(state, fromAlg, toAlg, promotion) {
  const from = alg(fromAlg);
  const to = alg(toAlg);
  const legal = getLegalMoves(state, from).filter((m) => m.to === to);
  assert.ok(legal.length > 0, `Expected legal move ${fromAlg}->${toAlg}`);
  const move = promotion
    ? legal.find((m) => m.promotion === promotion)
    : legal[0];
  assert.ok(move, `Expected matching move ${fromAlg}->${toAlg} (${promotion || ''})`);
  return applyMove(state, move);
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  [PASS] ${name}`);
}

console.log('Running Fase 1 Chess Rules Verification Suite...\n');

// 1. Opening & Immutability
test('Opening position has exactly 20 legal moves for White and 20 for Black', () => {
  const s0 = createInitialState();
  const wMoves = getLegalMoves(s0);
  assert.equal(wMoves.length, 20);
  assert.equal(getGameStatus(s0), 'PLAYING');

  const s1 = play(s0, 'e2', 'e4');
  // Immutability: s0 untouched
  assert.ok(s0.board[alg('e2')] !== null);
  assert.equal(s0.board[alg('e4')], null);
  assert.equal(s0.turn, 'w');

  // s1 updated
  assert.equal(s1.turn, 'b');
  assert.equal(s1.enPassantSq, alg('e3'));
  assert.equal(getLegalMoves(s1).length, 20);

  const s2 = play(s1, 'e7', 'e5');
  assert.equal(s2.turn, 'w');
  assert.equal(s2.turnNumber, 2);
  assert.equal(s2.enPassantSq, alg('e6'));
});

// 2. Pin & Check Legality
test('Absolute pin restricts pinned rook strictly to the pin ray', () => {
  const s = emptyState('w');
  put(s, 'e1', 'k', 'w', true);
  put(s, 'e2', 'r', 'w', true);
  put(s, 'e8', 'r', 'b', true);
  put(s, 'a8', 'k', 'b', true);

  const rookMoves = getLegalMoves(s, alg('e2'));
  const targets = rookMoves.map((m) => sqToAlgebraic(m.to)).sort();
  assert.deepEqual(targets, ['e3', 'e4', 'e5', 'e6', 'e7', 'e8']);
});

test('Double check allows ONLY King escape moves', () => {
  const s = emptyState('w');
  put(s, 'e1', 'k', 'w', true);
  put(s, 'a1', 'r', 'w', true);
  put(s, 'e8', 'r', 'b', true); // Rook checking along e-file
  put(s, 'g3', 'b', 'b', true); // Bishop checking along h4-d0 diagonal (g3-f2-e1)
  put(s, 'a8', 'k', 'b', true);

  assert.equal(isKingInCheck(s, 'w'), true);
  const rookMoves = getLegalMoves(s, alg('a1'));
  assert.equal(rookMoves.length, 0, 'Rook cannot block double check');

  const allMoves = getAllLegalMoves(s, 'w');
  assert.ok(allMoves.length > 0);
  for (const m of allMoves) {
    assert.equal(m.piece.type, 'k', 'Only King moves are legal in double check');
  }
});

// 3. Castling (King-side & Queen-side + edge cases)
test('King-side and Queen-side castling work and move both King and Rook', () => {
  const s = emptyState('w');
  put(s, 'e1', 'k', 'w', false);
  put(s, 'h1', 'r', 'w', false);
  put(s, 'a1', 'r', 'w', false);
  put(s, 'e8', 'k', 'b', false);

  const kMoves = getLegalMoves(s, alg('e1'));
  const kCastle = kMoves.find((m) => m.castle === 'K');
  const qCastle = kMoves.find((m) => m.castle === 'Q');
  assert.ok(kCastle, 'King-side castling should be legal');
  assert.ok(qCastle, 'Queen-side castling should be legal');

  const afterK = applyMove(s, kCastle);
  assert.equal(afterK.board[alg('g1')]?.type, 'k');
  assert.equal(afterK.board[alg('f1')]?.type, 'r');
  assert.equal(afterK.board[alg('e1')], null);
  assert.equal(afterK.board[alg('h1')], null);
  assert.equal(afterK.board[alg('g1')].hasMoved, true);
  assert.equal(afterK.board[alg('f1')].hasMoved, true);

  const afterQ = applyMove(s, qCastle);
  assert.equal(afterQ.board[alg('c1')]?.type, 'k');
  assert.equal(afterQ.board[alg('d1')]?.type, 'r');
  assert.equal(afterQ.board[alg('a1')], null);
});

test('Castling blocked when in check or passing through check, allowed when b1 is attacked', () => {
  const s = emptyState('w');
  put(s, 'e1', 'k', 'w', false);
  put(s, 'h1', 'r', 'w', false);
  put(s, 'a1', 'r', 'w', false);
  put(s, 'e8', 'k', 'b', false);
  // Black rook attacking b1 (col 1) -> Queen-side castling MUST STILL BE ALLOWED!
  put(s, 'b8', 'r', 'b', true);
  // Black rook attacking f1 (col 5) -> King-side castling MUST BE BLOCKED!
  put(s, 'f8', 'r', 'b', true);

  const kMoves = getLegalMoves(s, alg('e1'));
  assert.equal(kMoves.some((m) => m.castle === 'K'), false, 'Cannot castle through f1 check');
  assert.equal(kMoves.some((m) => m.castle === 'Q'), true, 'Can castle Q-side even if b1 attacked');
});

// 4. En Passant (normal + expiry + discovered horizontal check pin)
test('En Passant capture works and expires after one turn', () => {
  let s = createInitialState();
  s = play(s, 'e2', 'e4');
  s = play(s, 'a7', 'a6');
  s = play(s, 'e4', 'e5');
  s = play(s, 'd7', 'd5');

  assert.equal(s.enPassantSq, alg('d6'));
  const epMove = getLegalMoves(s, alg('e5')).find((m) => m.isEnPassant);
  assert.ok(epMove, 'En passant capture e5xd6 should be legal');

  const afterEp = applyMove(s, epMove);
  assert.equal(afterEp.board[alg('d6')]?.color, 'w');
  assert.equal(afterEp.board[alg('d6')]?.type, 'p');
  assert.equal(afterEp.board[alg('d5')], null, 'Captured black pawn on d5 must be removed');
  assert.equal(afterEp.enPassantSq, null);

  // If skipped, enPassantSq expires
  const skipped = play(s, 'a2', 'a3');
  assert.equal(skipped.enPassantSq, null);
});

test('En Passant rejected when it exposes King to horizontal discovered check', () => {
  const s = emptyState('w');
  put(s, 'a5', 'k', 'w', true);
  put(s, 'd5', 'p', 'w', true);
  put(s, 'e5', 'p', 'b', true);
  put(s, 'h5', 'r', 'b', true);
  put(s, 'h8', 'k', 'b', true);
  s.enPassantSq = alg('e6');

  const epMoves = getLegalMoves(s, alg('d5')).filter((m) => m.isEnPassant);
  assert.equal(epMoves.length, 0, 'Horizontal discovered check must forbid en passant');
});

// 5. Pawn Promotion (all 4 choices + capture promotion)
test('Pawn promotion generates Q/R/B/N variants and applies selected piece', () => {
  const s = emptyState('w');
  put(s, 'e1', 'k', 'w', true);
  put(s, 'a8', 'k', 'b', true);
  put(s, 'g7', 'p', 'w', true);
  put(s, 'h8', 'r', 'b', true);

  const moves = getLegalMoves(s, alg('g7'));
  const pushPromos = moves.filter((m) => m.to === alg('g8')).map((m) => m.promotion).sort();
  const capPromos = moves.filter((m) => m.to === alg('h8')).map((m) => m.promotion).sort();
  assert.deepEqual(pushPromos, ['b', 'n', 'q', 'r']);
  assert.deepEqual(capPromos, ['b', 'n', 'q', 'r']);

  const promotedN = play(s, 'g7', 'g8', 'n');
  assert.equal(promotedN.board[alg('g8')]?.type, 'n');
  assert.equal(promotedN.board[alg('g8')]?.color, 'w');

  const promotedQCap = play(s, 'g7', 'h8', 'q');
  assert.equal(promotedQCap.board[alg('h8')]?.type, 'q');
  assert.equal(promotedQCap.status, 'CHECK');
});

// 6. Quick Checkmates, Stalemate, and Draw
test("Fool's Mate (2-move checkmate) sets CHECKMATE and winner = 'b'", () => {
  let s = createInitialState();
  s = play(s, 'f2', 'f3');
  s = play(s, 'e7', 'e5');
  s = play(s, 'g2', 'g4');
  s = play(s, 'd8', 'h4');

  assert.equal(s.status, 'CHECKMATE');
  assert.equal(s.winner, 'b');
  assert.equal(isKingInCheck(s, 'w'), true);
  assert.equal(getLegalMoves(s).length, 0);
});

test("Scholar's Mate (4-move checkmate) sets CHECKMATE and winner = 'w'", () => {
  let s = createInitialState();
  s = play(s, 'e2', 'e4');
  s = play(s, 'e7', 'e5');
  s = play(s, 'f1', 'c4');
  s = play(s, 'b8', 'c6');
  s = play(s, 'd1', 'h5');
  s = play(s, 'g8', 'f6');
  s = play(s, 'h5', 'f7');

  assert.equal(s.status, 'CHECKMATE');
  assert.equal(s.winner, 'w');
  assert.equal(isKingInCheck(s, 'b'), true);
  assert.equal(getLegalMoves(s).length, 0);
});

test('Stalemate detection returns STALEMATE with null winner', () => {
  const s = emptyState('b');
  put(s, 'h8', 'k', 'b', true);
  put(s, 'g6', 'q', 'w', true);
  put(s, 'f7', 'k', 'w', true);

  assert.equal(isKingInCheck(s, 'b'), false);
  assert.equal(getLegalMoves(s).length, 0);
  assert.equal(getGameStatus(s), 'STALEMATE');
});

test('Insufficient material returns DRAW', () => {
  const s = emptyState('w');
  put(s, 'e1', 'k', 'w', true);
  put(s, 'e8', 'k', 'b', true);
  put(s, 'c4', 'b', 'w', true);
  assert.equal(getGameStatus(s), 'DRAW');
});

// 7. Arcane Status Effects: frozen, phased, blockedTiles
test('statuses.frozen prevents piece movement, captures, castling, and giving check', () => {
  const s = emptyState('w');
  put(s, 'e1', 'k', 'w', false);
  const { piece: wRook } = put(s, 'h1', 'r', 'w', false);
  put(s, 'e8', 'k', 'b', true);
  const { piece: bRook } = put(s, 'e5', 'r', 'b', true);

  // Freeze black rook on e5 -> cannot give check to White King on e1!
  s.statuses.frozen[bRook.id] = 1;
  assert.equal(isKingInCheck(s, 'w'), false, 'Frozen enemy rook must not give check');

  // Freeze white rook on h1 -> cannot move AND blocks castling
  s.statuses.frozen[wRook.id] = 1;
  assert.equal(getLegalMoves(s, alg('h1')).length, 0, 'Frozen rook cannot move');
  const kMoves = getLegalMoves(s, alg('e1'));
  assert.equal(kMoves.some((m) => m.castle === 'K'), false, 'Cannot castle with frozen rook');
});

test('statuses.phased prevents capture (normal & EP) while still blocking rays', () => {
  const s = emptyState('w');
  put(s, 'e1', 'k', 'w', true);
  put(s, 'a4', 'r', 'w', true);
  const { piece: phasedPawn } = put(s, 'd4', 'p', 'b', true);
  put(s, 'h4', 'r', 'b', true);
  put(s, 'e8', 'k', 'b', true);

  s.statuses.phased[phasedPawn.id] = 1;

  // White rook on a4 cannot capture phased pawn on d4 AND cannot slide past d4 to e4..h4
  const rTargets = getLegalMoves(s, alg('a4')).map((m) => sqToAlgebraic(m.to));
  assert.equal(rTargets.includes('d4'), false, 'Phased piece cannot be captured');
  assert.equal(rTargets.includes('e4'), false, 'Phased piece must still block sliding rays');
  assert.equal(rTargets.includes('c4'), true, 'Squares before phased piece remain reachable');

  // Phased piece shielding King from enemy Rook check
  const s2 = emptyState('w');
  put(s2, 'e1', 'k', 'w', true);
  const { piece: shield } = put(s2, 'e3', 'p', 'w', true);
  put(s2, 'e8', 'r', 'b', true);
  put(s2, 'a8', 'k', 'b', true);
  s2.statuses.phased[shield.id] = 1;
  assert.equal(isKingInCheck(s2, 'w'), false, 'Phased piece still blocks check rays');

  // Phased pawn cannot be captured via En Passant
  const s3 = emptyState('w');
  put(s3, 'e1', 'k', 'w', true);
  put(s3, 'a8', 'k', 'b', true);
  put(s3, 'e5', 'p', 'w', true);
  const { piece: epTarget } = put(s3, 'd5', 'p', 'b', true);
  s3.enPassantSq = alg('d6');
  s3.statuses.phased[epTarget.id] = 1;
  assert.equal(getLegalMoves(s3, alg('e5')).some((m) => m.isEnPassant), false);
});

test('statuses.blockedTiles blocks landing, sliding rays, pawn double-push, and castling', () => {
  const s = emptyState('w');
  put(s, 'e1', 'k', 'w', false);
  put(s, 'h1', 'r', 'w', false);
  put(s, 'a1', 'r', 'w', true);
  put(s, 'd2', 'p', 'w', false);
  put(s, 'e8', 'k', 'b', true);

  // Block f1 (castling transit), a4 (rook ray), d3 (pawn push)
  s.statuses.blockedTiles[alg('f1')] = 2;
  s.statuses.blockedTiles[alg('a4')] = 2;
  s.statuses.blockedTiles[alg('d3')] = 2;

  // Castling blocked by f1
  assert.equal(getLegalMoves(s, alg('e1')).some((m) => m.castle === 'K'), false);

  // Rook on a1 blocked by a4 (cannot land on a4 or pass to a5)
  const rTargets = getLegalMoves(s, alg('a1')).map((m) => sqToAlgebraic(m.to));
  assert.equal(rTargets.includes('a3'), true);
  assert.equal(rTargets.includes('a4'), false);
  assert.equal(rTargets.includes('a5'), false);

  // Pawn on d2 blocked by d3 (cannot step to d3 OR double-push to d4)
  assert.equal(getLegalMoves(s, alg('d2')).length, 0);

  // Attack check through blocked tile: black rook on e6 blocked by e4 cannot check e1
  const s2 = emptyState('w');
  put(s2, 'e1', 'k', 'w', true);
  put(s2, 'e6', 'r', 'b', true);
  put(s2, 'a8', 'k', 'b', true);
  s2.statuses.blockedTiles[alg('e4')] = 1;
  assert.equal(isSquareAttacked(s2, alg('e1'), 'b'), false);
  assert.equal(isKingInCheck(s2, 'w'), false);
});

// 8. Mathematical Perft(1..3) verification from initial chess position
test('Perft(1)=20, Perft(2)=400, Perft(3)=8902 from starting position', () => {
  function perft(state, depth) {
    if (depth === 0) return 1;
    const moves = getLegalMoves(state);
    if (depth === 1) return moves.length;
    let nodes = 0;
    for (let i = 0; i < moves.length; i++) {
      nodes += perft(applyMove(state, moves[i]), depth - 1);
    }
    return nodes;
  }

  const s0 = createInitialState();
  assert.equal(perft(s0, 1), 20);
  assert.equal(perft(s0, 2), 400);
  assert.equal(perft(s0, 3), 8902);
});

console.log(`\nALL ${passed} TESTS PASSED!`);
