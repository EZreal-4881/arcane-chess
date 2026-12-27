import { cloneState, idxToSq, inBounds, sqToIdx } from './02-state.js';

const FILES = 'abcdefgh';
const PROMOTION_TYPES = ['q', 'r', 'b', 'n'];

const KNIGHT_DELTAS = [
  [-2, -1], [-2, 1],
  [-1, -2], [-1, 2],
  [1, -2],  [1, 2],
  [2, -1],  [2, 1]
];

const BISHOP_DIRS = [
  [-1, -1], [-1, 1],
  [1, -1],  [1, 1]
];

const ROOK_DIRS = [
  [-1, 0], [1, 0],
  [0, -1], [0, 1]
];

const QUEEN_DIRS = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1],           [0, 1],
  [1, -1],  [1, 0],  [1, 1]
];

function isStatusActive(val) {
  if (!val) return false;
  if (typeof val === 'number') return val > 0;
  if (typeof val === 'boolean') return val;
  if (typeof val === 'object') {
    if ('turns' in val) return val.turns > 0;
    if ('remaining' in val) return val.remaining > 0;
    return true;
  }
  return Boolean(val);
}

export function isPieceFrozen(state, piece, sq = -1) {
  const frozen = state?.statuses?.frozen;
  if (!frozen || !piece) return false;
  if (piece.id && isStatusActive(frozen[piece.id])) return true;
  if (sq >= 0 && isStatusActive(frozen[sq])) return true;
  return false;
}

export function isPiecePhased(state, piece, sq = -1) {
  const phased = state?.statuses?.phased;
  if (!phased || !piece) return false;
  if (piece.id && isStatusActive(phased[piece.id])) return true;
  if (sq >= 0 && isStatusActive(phased[sq])) return true;
  return false;
}

export function isTileBlocked(state, sq) {
  const blocked = state?.statuses?.blockedTiles;
  if (!blocked) return false;
  return isStatusActive(blocked[sq]);
}

export function oppositeColor(color) {
  return color === 'w' ? 'b' : 'w';
}

export function sqToAlgebraic(sq) {
  if (sq < 0 || sq > 63) return '--';
  const { row, col } = idxToSq(sq);
  return `${FILES[col]}${8 - row}`;
}

export function findKingSq(state, color) {
  const board = state.board;
  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (p && p.type === 'k' && p.color === color) return sq;
  }
  return -1;
}

/**
 * Checks whether `targetSq` is attacked by any non-frozen piece of `byColor`.
 * Respects `statuses.frozen` (cannot attack/capture), `statuses.blockedTiles`
 * (cannot occupy or slide through), and `statuses.phased` (still blocks rays).
 */
export function isSquareAttacked(state, targetSq, byColor) {
  if (targetSq < 0 || targetSq > 63) return false;
  if (isTileBlocked(state, targetSq)) return false;

  const board = state.board;
  const { row, col } = idxToSq(targetSq);

  // 1. Pawn attacks (a white pawn attacks upwards row-1, so it sits at row+1)
  const pawnOriginRow = byColor === 'w' ? row + 1 : row - 1;
  if (pawnOriginRow >= 0 && pawnOriginRow < 8) {
    for (const dc of [-1, 1]) {
      const pc = col + dc;
      if (pc < 0 || pc > 7) continue;
      const psq = sqToIdx(pawnOriginRow, pc);
      const p = board[psq];
      if (p && p.color === byColor && p.type === 'p' && !isPieceFrozen(state, p, psq)) {
        return true;
      }
    }
  }

  // 2. Knight attacks
  for (let i = 0; i < KNIGHT_DELTAS.length; i++) {
    const nr = row + KNIGHT_DELTAS[i][0];
    const nc = col + KNIGHT_DELTAS[i][1];
    if (!inBounds(nr, nc)) continue;
    const nsq = sqToIdx(nr, nc);
    const p = board[nsq];
    if (p && p.color === byColor && p.type === 'n' && !isPieceFrozen(state, p, nsq)) {
      return true;
    }
  }

  // 3. King attacks (1 square in any direction)
  for (let i = 0; i < QUEEN_DIRS.length; i++) {
    const kr = row + QUEEN_DIRS[i][0];
    const kc = col + QUEEN_DIRS[i][1];
    if (!inBounds(kr, kc)) continue;
    const ksq = sqToIdx(kr, kc);
    const p = board[ksq];
    if (p && p.color === byColor && p.type === 'k' && !isPieceFrozen(state, p, ksq)) {
      return true;
    }
  }

  // 4. Diagonal rays (Bishop / Queen)
  for (let i = 0; i < BISHOP_DIRS.length; i++) {
    const dr = BISHOP_DIRS[i][0];
    const dc = BISHOP_DIRS[i][1];
    let r = row + dr;
    let c = col + dc;
    while (inBounds(r, c)) {
      const sq = sqToIdx(r, c);
      if (isTileBlocked(state, sq)) break;
      const p = board[sq];
      if (p) {
        if (
          p.color === byColor &&
          (p.type === 'b' || p.type === 'q') &&
          !isPieceFrozen(state, p, sq)
        ) {
          return true;
        }
        break; // Blocked by any piece (including phased)
      }
      r += dr;
      c += dc;
    }
  }

  // 5. Orthogonal rays (Rook / Queen)
  for (let i = 0; i < ROOK_DIRS.length; i++) {
    const dr = ROOK_DIRS[i][0];
    const dc = ROOK_DIRS[i][1];
    let r = row + dr;
    let c = col + dc;
    while (inBounds(r, c)) {
      const sq = sqToIdx(r, c);
      if (isTileBlocked(state, sq)) break;
      const p = board[sq];
      if (p) {
        if (
          p.color === byColor &&
          (p.type === 'r' || p.type === 'q') &&
          !isPieceFrozen(state, p, sq)
        ) {
          return true;
        }
        break; // Blocked by any piece (including phased)
      }
      r += dr;
      c += dc;
    }
  }

  return false;
}

export function isKingInCheck(state, color = state.turn) {
  const kingSq = findKingSq(state, color);
  if (kingSq === -1) return false;
  return isSquareAttacked(state, kingSq, oppositeColor(color));
}

function generatePseudoLegalMovesForSquare(state, sq) {
  const board = state.board;
  const piece = board[sq];
  if (!piece) return [];
  if (isPieceFrozen(state, piece, sq)) return [];

  const moves = [];
  const { row, col } = idxToSq(sq);
  const enemy = oppositeColor(piece.color);

  const pushMove = (to, extra = null) => {
    const move = {
      from: sq,
      to,
      piece,
      capture: extra && 'capture' in extra ? extra.capture : board[to],
      promotion: null,
      castle: null,
      rookFrom: -1,
      rookTo: -1,
      isEnPassant: false,
      capturedSq: -1,
      isDoublePawnPush: false
    };
    if (extra) Object.assign(move, extra);
    moves.push(move);
  };

  if (piece.type === 'p') {
    const dir = piece.color === 'w' ? -1 : 1;
    const startRow = piece.color === 'w' ? 6 : 1;
    const promoRow = piece.color === 'w' ? 0 : 7;

    const pushPawnTarget = (to, extra = null) => {
      const targetRow = (to / 8) | 0;
      if (targetRow === promoRow) {
        for (let i = 0; i < PROMOTION_TYPES.length; i++) {
          pushMove(to, { ...(extra || {}), promotion: PROMOTION_TYPES[i] });
        }
      } else {
        pushMove(to, extra);
      }
    };

    // Forward 1 square
    const r1 = row + dir;
    if (inBounds(r1, col)) {
      const sq1 = sqToIdx(r1, col);
      if (!board[sq1] && !isTileBlocked(state, sq1)) {
        pushPawnTarget(sq1, { capture: null });

        // Forward 2 squares from starting rank
        const r2 = row + dir * 2;
        if (!piece.hasMoved && row === startRow && inBounds(r2, col)) {
          const sq2 = sqToIdx(r2, col);
          if (!board[sq2] && !isTileBlocked(state, sq2)) {
            pushMove(sq2, { capture: null, isDoublePawnPush: true });
          }
        }
      }
    }

    // Diagonal captures & En Passant
    for (const dc of [-1, 1]) {
      const cr = row + dir;
      const cc = col + dc;
      if (!inBounds(cr, cc)) continue;
      const to = sqToIdx(cr, cc);
      if (isTileBlocked(state, to)) continue;

      const target = board[to];
      if (target && target.color === enemy && !isPiecePhased(state, target, to)) {
        pushPawnTarget(to, { capture: target, capturedSq: to });
      } else if (!target && state.enPassantSq === to) {
        const epCapturedSq = sqToIdx(row, cc);
        const epPawn = board[epCapturedSq];
        if (
          epPawn &&
          epPawn.color === enemy &&
          epPawn.type === 'p' &&
          !isPiecePhased(state, epPawn, epCapturedSq)
        ) {
          pushMove(to, {
            capture: epPawn,
            isEnPassant: true,
            capturedSq: epCapturedSq
          });
        }
      }
    }
    return moves;
  }

  if (piece.type === 'n') {
    for (let i = 0; i < KNIGHT_DELTAS.length; i++) {
      const nr = row + KNIGHT_DELTAS[i][0];
      const nc = col + KNIGHT_DELTAS[i][1];
      if (!inBounds(nr, nc)) continue;
      const to = sqToIdx(nr, nc);
      if (isTileBlocked(state, to)) continue;
      const target = board[to];
      if (!target) {
        pushMove(to, { capture: null });
      } else if (target.color === enemy && !isPiecePhased(state, target, to)) {
        pushMove(to, { capture: target, capturedSq: to });
      }
    }
    return moves;
  }

  if (piece.type === 'b' || piece.type === 'r' || piece.type === 'q') {
    const dirs =
      piece.type === 'b' ? BISHOP_DIRS :
      piece.type === 'r' ? ROOK_DIRS :
      QUEEN_DIRS;

    for (let i = 0; i < dirs.length; i++) {
      const dr = dirs[i][0];
      const dc = dirs[i][1];
      let r = row + dr;
      let c = col + dc;
      while (inBounds(r, c)) {
        const to = sqToIdx(r, c);
        if (isTileBlocked(state, to)) break;
        const target = board[to];
        if (!target) {
          pushMove(to, { capture: null });
        } else {
          if (target.color === enemy && !isPiecePhased(state, target, to)) {
            pushMove(to, { capture: target, capturedSq: to });
          }
          break; // Any piece (friendly, enemy, or phased) stops the sliding ray
        }
        r += dr;
        c += dc;
      }
    }
    return moves;
  }

  if (piece.type === 'k') {
    // 1-step king moves
    for (let i = 0; i < QUEEN_DIRS.length; i++) {
      const kr = row + QUEEN_DIRS[i][0];
      const kc = col + QUEEN_DIRS[i][1];
      if (!inBounds(kr, kc)) continue;
      const to = sqToIdx(kr, kc);
      if (isTileBlocked(state, to)) continue;
      const target = board[to];
      if (!target) {
        pushMove(to, { capture: null });
      } else if (target.color === enemy && !isPiecePhased(state, target, to)) {
        pushMove(to, { capture: target, capturedSq: to });
      }
    }

    // Castling (King-side & Queen-side)
    const homeRow = piece.color === 'w' ? 7 : 0;
    if (!piece.hasMoved && row === homeRow && col === 4 && !isKingInCheck(state, piece.color)) {
      // King-side (O-O): e->g, h->f
      const kRookSq = sqToIdx(homeRow, 7);
      const kRook = board[kRookSq];
      if (
        kRook &&
        kRook.color === piece.color &&
        kRook.type === 'r' &&
        !kRook.hasMoved &&
        !isPieceFrozen(state, kRook, kRookSq)
      ) {
        const fSq = sqToIdx(homeRow, 5);
        const gSq = sqToIdx(homeRow, 6);
        if (
          !board[fSq] && !board[gSq] &&
          !isTileBlocked(state, fSq) && !isTileBlocked(state, gSq) &&
          !isSquareAttacked(state, fSq, enemy) &&
          !isSquareAttacked(state, gSq, enemy)
        ) {
          pushMove(gSq, {
            capture: null,
            castle: 'K',
            rookFrom: kRookSq,
            rookTo: fSq
          });
        }
      }

      // Queen-side (O-O-O): e->c, a->d
      const qRookSq = sqToIdx(homeRow, 0);
      const qRook = board[qRookSq];
      if (
        qRook &&
        qRook.color === piece.color &&
        qRook.type === 'r' &&
        !qRook.hasMoved &&
        !isPieceFrozen(state, qRook, qRookSq)
      ) {
        const bSq = sqToIdx(homeRow, 1);
        const cSq = sqToIdx(homeRow, 2);
        const dSq = sqToIdx(homeRow, 3);
        if (
          !board[bSq] && !board[cSq] && !board[dSq] &&
          !isTileBlocked(state, bSq) && !isTileBlocked(state, cSq) && !isTileBlocked(state, dSq) &&
          !isSquareAttacked(state, dSq, enemy) &&
          !isSquareAttacked(state, cSq, enemy)
        ) {
          pushMove(cSq, {
            capture: null,
            castle: 'Q',
            rookFrom: qRookSq,
            rookTo: dSq
          });
        }
      }
    }
  }

  return moves;
}

/**
 * Lightweight board simulation (no full structuredClone) to test whether a
 * pseudo-legal move leaves the moving side's King in check.
 */
function leavesKingInCheck(state, move, movingColor) {
  const simBoard = state.board.slice();
  const movedPiece = simBoard[move.from];
  simBoard[move.from] = null;

  if (move.isEnPassant && move.capturedSq >= 0) {
    simBoard[move.capturedSq] = null;
  }

  simBoard[move.to] = move.promotion
    ? { ...movedPiece, type: move.promotion }
    : movedPiece;

  if (move.castle && move.rookFrom >= 0 && move.rookTo >= 0) {
    simBoard[move.rookTo] = simBoard[move.rookFrom];
    simBoard[move.rookFrom] = null;
  }

  const simState = {
    board: simBoard,
    statuses: state.statuses
  };
  return isKingInCheck(simState, movingColor);
}

/**
 * Returns legal moves for a single square `sq` (if provided) or all legal
 * moves for `state.turn` (if `sq` is omitted/null/undefined).
 */
export function getLegalMoves(state, sq) {
  if (!state || !state.board) return [];

  if (typeof sq === 'number') {
    if (sq < 0 || sq > 63) return [];
    const piece = state.board[sq];
    if (!piece || piece.color !== state.turn) return [];
    const pseudo = generatePseudoLegalMovesForSquare(state, sq);
    const legal = [];
    for (let i = 0; i < pseudo.length; i++) {
      if (!leavesKingInCheck(state, pseudo[i], piece.color)) {
        legal.push(pseudo[i]);
      }
    }
    return legal;
  }

  return getAllLegalMoves(state, state.turn);
}

export function getAllLegalMoves(state, color = state.turn) {
  const board = state.board;
  const all = [];
  for (let sq = 0; sq < 64; sq++) {
    const piece = board[sq];
    if (!piece || piece.color !== color) continue;
    const pseudo = generatePseudoLegalMovesForSquare(state, sq);
    for (let i = 0; i < pseudo.length; i++) {
      if (!leavesKingInCheck(state, pseudo[i], color)) {
        all.push(pseudo[i]);
      }
    }
  }
  return all;
}

function isInsufficientMaterial(board) {
  const minors = [];
  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (!p || p.type === 'k') continue;
    if (p.type === 'p' || p.type === 'r' || p.type === 'q') return false;
    minors.push({ type: p.type, color: p.color, sq });
  }
  if (minors.length === 0) return true; // K vs K
  if (minors.length === 1) return true; // K+B vs K or K+N vs K
  if (
    minors.length === 2 &&
    minors[0].type === 'b' &&
    minors[1].type === 'b' &&
    minors[0].color !== minors[1].color
  ) {
    const sq0 = idxToSq(minors[0].sq);
    const sq1 = idxToSq(minors[1].sq);
    return ((sq0.row + sq0.col) % 2) === ((sq1.row + sq1.col) % 2);
  }
  return false;
}

export function getGameStatus(state) {
  const color = state.turn;
  const inCheck = isKingInCheck(state, color);
  const legal = getAllLegalMoves(state, color);

  if (legal.length === 0) {
    return inCheck ? 'CHECKMATE' : 'STALEMATE';
  }
  if (isInsufficientMaterial(state.board)) {
    return 'DRAW';
  }
  return inCheck ? 'CHECK' : 'PLAYING';
}

function formatMoveNotation(move, nextStatus) {
  let text = '';
  if (move.castle === 'K') {
    text = 'O-O';
  } else if (move.castle === 'Q') {
    text = 'O-O-O';
  } else {
    const prefix = move.piece.type === 'p' ? '' : move.piece.type.toUpperCase();
    const sep = move.capture ? 'x' : '-';
    const promo = move.promotion ? `=${move.promotion.toUpperCase()}` : '';
    text = `${prefix}${sqToAlgebraic(move.from)}${sep}${sqToAlgebraic(move.to)}${promo}`;
  }
  if (nextStatus === 'CHECKMATE') text += '#';
  else if (nextStatus === 'CHECK') text += '+';
  return text;
}

/**
 * Pure state transition: returns a new state with `move` applied.
 * Accepts either a full move object from `getLegalMoves` or a minimal
 * `{ from, to, promotion? }` descriptor.
 */
export function applyMove(state, moveInput) {
  if (!state || !moveInput) return state;

  // Normalize minimal move descriptors against legal moves
  let move = moveInput;
  if (!move.piece) {
    const candidates = getLegalMoves(state, moveInput.from).filter(
      (m) => m.to === moveInput.to
    );
    if (candidates.length === 0) return state;
    if (candidates.length > 1) {
      const wantedPromo = moveInput.promotion || 'q';
      move = candidates.find((m) => m.promotion === wantedPromo) || candidates[0];
    } else {
      move = candidates[0];
    }
  }

  const next = cloneState(state);
  const movedPiece = next.board[move.from];
  if (!movedPiece) return state;

  const movingColor = movedPiece.color;
  const fromSq = move.from;
  const toSq = move.to;

  // Resolve capture
  let capturedPiece = null;
  if (move.isEnPassant && move.capturedSq >= 0) {
    capturedPiece = next.board[move.capturedSq];
    next.board[move.capturedSq] = null;
  } else if (next.board[toSq]) {
    capturedPiece = next.board[toSq];
  }

  // Clean up statuses belonging to a captured piece
  if (capturedPiece && capturedPiece.id) {
    if (next.statuses?.frozen) delete next.statuses.frozen[capturedPiece.id];
    if (next.statuses?.phased) delete next.statuses.phased[capturedPiece.id];
  }

  // Move piece
  next.board[fromSq] = null;
  movedPiece.hasMoved = true;

  // Handle promotion
  const targetRow = (toSq / 8) | 0;
  if (movedPiece.type === 'p' && (targetRow === 0 || targetRow === 7)) {
    movedPiece.type = move.promotion || 'q';
  }
  next.board[toSq] = movedPiece;

  // Handle castling rook
  if (move.castle && move.rookFrom >= 0 && move.rookTo >= 0) {
    const rook = next.board[move.rookFrom];
    if (rook) {
      next.board[move.rookFrom] = null;
      rook.hasMoved = true;
      next.board[move.rookTo] = rook;
    }
  }

  // Update en passant square
  const fromRow = (fromSq / 8) | 0;
  if (move.piece.type === 'p' && Math.abs(targetRow - fromRow) === 2) {
    const midRow = (fromRow + targetRow) / 2;
    const fromCol = fromSq % 8;
    next.enPassantSq = sqToIdx(midRow, fromCol);
  } else {
    next.enPassantSq = null;
  }

  // Advance turn
  next.turn = oppositeColor(movingColor);
  if (movingColor === 'b') {
    next.turnNumber += 1;
  }

  // Evaluate resulting game status
  next.status = getGameStatus(next);
  if (next.status === 'CHECKMATE') {
    next.winner = movingColor;
  } else {
    next.winner = null;
  }

  // Record history entry
  next.history.push({
    turnNumber: state.turnNumber,
    color: movingColor,
    from: fromSq,
    to: toSq,
    pieceType: move.piece.type,
    capturedType: capturedPiece ? capturedPiece.type : null,
    capturedId: capturedPiece ? capturedPiece.id : null,
    promotion: move.promotion || null,
    castle: move.castle || null,
    isEnPassant: Boolean(move.isEnPassant),
    notation: formatMoveNotation(move, next.status)
  });

  return next;
}
