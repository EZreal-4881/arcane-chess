import { MAX_MANA, PIECE_MANA_VALUE, RITUAL_DEFS } from './01-config.js';
import { idxToSq, inBounds, sqToIdx } from './02-state.js';
import {
  findKingSq,
  isKingInCheck,
  isPieceFrozen,
  isSquareAttacked,
  isTileBlocked,
  oppositeColor,
  sqToAlgebraic
} from './03-chess-rules.js';

const ORTHO_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const DIAG_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ALL_DIRS = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1],           [0, 1],
  [1, -1],  [1, 0],  [1, 1]
];

function isEligibleCaster(state, sq, color, tetheredSet) {
  const p = state.board[sq];
  if (!p || p.color !== color) return false;
  if (isPieceFrozen(state, p, sq)) return false;
  if (tetheredSet && tetheredSet.has(sq)) return false;
  return true;
}

// ============================================================================
// 1. PASSIVE AURAS (0 MANA): BASTION_LINK & ECLIPSE_CROSS
// ============================================================================

/**
 * BASTION_LINK (0M): Two allied Rooks directly connected along rank or file
 * with no pieces or blocked tiles between them.
 */
export function detectBastionLinks(state, color, tetheredSet = null) {
  const results = [];
  const board = state.board;
  const rooks = [];

  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (p && p.color === color && p.type === 'r' && isEligibleCaster(state, sq, color, tetheredSet)) {
      rooks.push(sq);
    }
  }
  if (rooks.length < 2) return results;

  for (let i = 0; i < rooks.length; i++) {
    for (let j = i + 1; j < rooks.length; j++) {
      const sqA = rooks[i];
      const sqB = rooks[j];
      const a = idxToSq(sqA);
      const b = idxToSq(sqB);
      if (a.row !== b.row && a.col !== b.col) continue;

      const dr = Math.sign(b.row - a.row);
      const dc = Math.sign(b.col - a.col);
      let r = a.row + dr;
      let c = a.col + dc;
      const lineSquares = [];
      let clear = true;

      while (r !== b.row || c !== b.col) {
        const midSq = sqToIdx(r, c);
        if (board[midSq] !== null || isTileBlocked(state, midSq)) {
          clear = false;
          break;
        }
        lineSquares.push(midSq);
        r += dr;
        c += dc;
      }

      if (clear) {
        results.push({
          id: `BASTION_LINK:${color}:${sqA}_${sqB}`,
          type: 'BASTION_LINK',
          color,
          cost: 0,
          label: RITUAL_DEFS.BASTION_LINK.label,
          squares: [sqA, sqB],
          pieceIds: [board[sqA].id, board[sqB].id],
          lineSquares
        });
      }
    }
  }

  return results;
}

// Pre-allocated scratch buffers for zero-GC ultra-fast ritual detection (safe in single-threaded JS & Worker)
const gravityHits = new Uint8Array(64);
const eclipseReachA = new Uint8Array(64);
const eclipseSeen = new Uint8Array(64);

/**
 * ECLIPSE_CROSS (0M): Two allied Bishops whose unobstructed diagonal attack rays
 * intersect on an empty square (forming an X focus tile that drains 1 Mana).
 * Ultra-fast zero-Set typed-array scan.
 */
export function detectEclipseCross(state, color, tetheredSet = null) {
  const results = [];
  const board = state.board;
  let b0 = -1;
  let b1 = -1;
  let bCount = 0;

  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (p && p.color === color && p.type === 'b' && isEligibleCaster(state, sq, color, tetheredSet)) {
      if (bCount === 0) b0 = sq;
      else if (bCount === 1) b1 = sq;
      bCount++;
    }
  }
  if (bCount < 2) return results;

  // Fast path for standard 2 bishops (covers 99.9% of chess positions)
  const bishops = bCount === 2 ? [b0, b1] : [];
  if (bCount > 2) {
    for (let sq = 0; sq < 64; sq++) {
      const p = board[sq];
      if (p && p.color === color && p.type === 'b' && isEligibleCaster(state, sq, color, tetheredSet)) {
        bishops.push(sq);
      }
    }
  }

  eclipseSeen.fill(0);
  for (let i = 0; i < bishops.length; i++) {
    eclipseReachA.fill(0);
    const rA = (bishops[i] / 8) | 0;
    const cA = bishops[i] & 7;
    let hasReach = false;
    for (let d = 0; d < 4; d++) {
      const dr = DIAG_DIRS[d][0];
      const dc = DIAG_DIRS[d][1];
      let r = rA + dr;
      let c = cA + dc;
      while (r >= 0 && r < 8 && c >= 0 && c < 8) {
        const sq = (r << 3) | c;
        if (board[sq] !== null || isTileBlocked(state, sq)) break;
        eclipseReachA[sq] = 1;
        hasReach = true;
        r += dr;
        c += dc;
      }
    }
    if (!hasReach) continue;

    for (let j = i + 1; j < bishops.length; j++) {
      const rB = (bishops[j] / 8) | 0;
      const cB = bishops[j] & 7;
      for (let d = 0; d < 4; d++) {
        const dr = DIAG_DIRS[d][0];
        const dc = DIAG_DIRS[d][1];
        let r = rB + dr;
        let c = cB + dc;
        while (r >= 0 && r < 8 && c >= 0 && c < 8) {
          const sq = (r << 3) | c;
          if (board[sq] !== null || isTileBlocked(state, sq)) break;
          if (eclipseReachA[sq] && !eclipseSeen[sq]) {
            eclipseSeen[sq] = 1;
            results.push({
              id: `ECLIPSE_CROSS:${color}:${bishops[i]}_${bishops[j]}_${sq}`,
              type: 'ECLIPSE_CROSS',
              color,
              cost: 0,
              label: RITUAL_DEFS.ECLIPSE_CROSS.label,
              squares: [bishops[i], bishops[j]],
              focusSq: sq
            });
          }
          r += dr;
          c += dc;
        }
      }
    }
  }

  return results;
}

// ============================================================================
// 2. TACTICAL SURGES V2: SIPHON_LANCE, SHADOW_STEP, QUANTUM_SWAP
// ============================================================================

export function detectSurgesV2(prevState, nextState, lastMove, tetheredSet = null) {
  const surges = [];
  if (!prevState || !nextState || !lastMove) return surges;

  const movedSq = lastMove.to;
  const movedPiece = nextState.board[movedSq];
  if (!movedPiece) return surges;
  if (tetheredSet && tetheredSet.has(movedSq)) return surges;

  const moverColor = movedPiece.color;
  const enemy = oppositeColor(moverColor);
  const board = nextState.board;
  const { row: mr, col: mc } = idxToSq(movedSq);

  // 1. SIPHON_LANCE (2M): Sliding piece (B/R/Q) Skewers a high-value enemy (K/Q/R)
  //    with a second enemy piece directly behind it along the same ray!
  if (movedPiece.type === 'b' || movedPiece.type === 'r' || movedPiece.type === 'q') {
    const dirs = movedPiece.type === 'b'
      ? DIAG_DIRS
      : (movedPiece.type === 'r' ? ORTHO_DIRS : ALL_DIRS);

    for (let d = 0; d < dirs.length; d++) {
      const dr = dirs[d][0];
      const dc = dirs[d][1];
      let r = mr + dr;
      let c = mc + dc;
      let frontSq = -1;
      let backSq = -1;

      while (inBounds(r, c)) {
        const sq = sqToIdx(r, c);
        if (isTileBlocked(nextState, sq)) break;
        const p = board[sq];
        if (p) {
          if (frontSq === -1) {
            if (p.color !== enemy) break;
            const val = p.type === 'k' ? 10 : (PIECE_MANA_VALUE[p.type] || 0);
            if (val < 5) break; // Front piece must be Rook, Queen, or King
            frontSq = sq;
          } else {
            if (p.color === enemy) backSq = sq;
            break;
          }
        }
        r += dr;
        c += dc;
      }

      if (frontSq >= 0 && backSq >= 0) {
        surges.push({
          id: `SIPHON_LANCE:${moverColor}:${movedPiece.id}:${frontSq}_${backSq}`,
          type: 'SIPHON_LANCE',
          color: moverColor,
          cost: RITUAL_DEFS.SIPHON_LANCE.cost,
          label: RITUAL_DEFS.SIPHON_LANCE.label,
          sourceSq: movedSq,
          frontSq,
          backSq,
          targetSquares: [backSq]
        });
        break; // Deterministic: first skewer ray found
      }
    }
  }

  // 2. SHADOW_STEP (3M): Knight just captured an enemy piece -> 1-tile orthogonal slip!
  if (movedPiece.type === 'n' && lastMove.capture) {
    const slipSquares = [];
    for (let d = 0; d < ORTHO_DIRS.length; d++) {
      const nr = mr + ORTHO_DIRS[d][0];
      const nc = mc + ORTHO_DIRS[d][1];
      if (!inBounds(nr, nc)) continue;
      const destSq = sqToIdx(nr, nc);
      if (board[destSq] !== null || isTileBlocked(nextState, destSq)) continue;

      const simBoard = board.slice();
      simBoard[destSq] = movedPiece;
      simBoard[movedSq] = null;
      if (!isKingInCheck({ board: simBoard, statuses: nextState.statuses }, moverColor)) {
        slipSquares.push(destSq);
      }
    }
    if (slipSquares.length > 0) {
      surges.push({
        id: `SHADOW_STEP:${moverColor}:${movedPiece.id}:${movedSq}`,
        type: 'SHADOW_STEP',
        color: moverColor,
        cost: RITUAL_DEFS.SHADOW_STEP.cost,
        label: RITUAL_DEFS.SHADOW_STEP.label,
        sourceSq: movedSq,
        targetSquares: slipSquares
      });
    }
  }

  // 3. QUANTUM_SWAP (4M): Non-King landed on exact horizontal mirror (col' = 7 - col)
  //    of another non-King allied piece on the same rank!
  if (movedPiece.type !== 'k') {
    const mirrorCol = 7 - mc;
    if (mirrorCol !== mc) {
      const partnerSq = sqToIdx(mr, mirrorCol);
      const partner = board[partnerSq];
      if (
        partner &&
        partner.color === moverColor &&
        partner.type !== 'k' &&
        !isPieceFrozen(nextState, partner, partnerSq) &&
        !(tetheredSet && tetheredSet.has(partnerSq))
      ) {
        const simBoard = board.slice();
        simBoard[movedSq] = partner;
        simBoard[partnerSq] = movedPiece;
        if (!isKingInCheck({ board: simBoard, statuses: nextState.statuses }, moverColor)) {
          surges.push({
            id: `QUANTUM_SWAP:${moverColor}:${movedSq}_${partnerSq}`,
            type: 'QUANTUM_SWAP',
            color: moverColor,
            cost: RITUAL_DEFS.QUANTUM_SWAP.cost,
            label: RITUAL_DEFS.QUANTUM_SWAP.label,
            sourceSq: movedSq,
            partnerSq,
            targetSquares: [partnerSq]
          });
        }
      }
    }
  }

  return surges;
}

// ============================================================================
// 3. MAJOR RITUALS V2 (TELEGRAPH 1T):
//    PRISM_PARRY, OBELISK_SEAL, GRAVITY_WELL, BLOOD_CORONATION, SOLAR_FLARE
// ============================================================================

export function detectMajorsV2(state, color, tetheredSet = null, aegisSqs = null) {
  const candidates = [];
  const board = state.board;
  const enemy = oppositeColor(color);
  const aegis = aegisSqs || new Set();
  const mirrors = state.statuses?.prismMirrors;

  // Single 0..63 bucket pass for all eligible allied pieces (ZERO wasted board loops!)
  const eligible = [];
  const bishops = [];
  const pawns = [];
  const nonPawnNonKing = [];
  let kingSq = -1;

  gravityHits.fill(0);

  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (!p || p.color !== color) continue;
    if (p.type === 'k') kingSq = sq;
    if (!isEligibleCaster(state, sq, color, tetheredSet)) continue;

    eligible.push(sq);
    if (p.type === 'b') bishops.push(sq);
    else if (p.type === 'p') pawns.push(sq);
    if (p.type !== 'p' && p.type !== 'k') nonPawnNonKing.push(sq);

    // Pre-accumulate cardinal distance-2 hits for O(1) GRAVITY_WELL discovery!
    const r = (sq / 8) | 0;
    const c = sq & 7;
    if (r >= 2) gravityHits[((r - 2) << 3) | c]++;
    if (r <= 5) gravityHits[((r + 2) << 3) | c]++;
    if (c >= 2) gravityHits[(r << 3) | (c - 2)]++;
    if (c <= 5) gravityHits[(r << 3) | (c + 2)]++;
  }

  // --- A. PRISM_PARRY (3M): Start directly from friendly Bishops (0..2 pieces -> ~8 ops!) ---
  if (bishops.length > 0) {
    for (let i = 0; i < bishops.length; i++) {
      const bsq = bishops[i];
      const br = (bsq / 8) | 0;
      const bc = bsq & 7;

      for (let side = -1; side <= 1; side += 2) {
        const pc = bc + side * 2;
        if (pc < 0 || pc >= 8) continue;
        const psq = (br << 3) | pc;
        const pp = board[psq];
        if (!pp || pp.color !== color || pp.type === 'k') continue;
        if (!isEligibleCaster(state, psq, color, tetheredSet)) continue;
        // Deduplicate when both anchors are Bishops by keeping left->right order
        if (pp.type === 'b' && psq < bsq) continue;

        const sqA = bsq < psq ? bsq : psq;
        const sqB = bsq < psq ? psq : bsq;
        const fc = bc + side;

        for (let vdir = -1; vdir <= 1; vdir += 2) {
          const fr = br + vdir;
          if (fr < 0 || fr >= 8) continue;
          const fsq = (fr << 3) | fc;
          if (board[fsq] !== null || isTileBlocked(state, fsq)) continue;
          if (mirrors && mirrors[fsq]) continue;

          candidates.push({
            id: `PRISM_PARRY:${color}:${sqA}_${sqB}_${fsq}`,
            type: 'PRISM_PARRY',
            color,
            cost: RITUAL_DEFS.PRISM_PARRY.cost,
            label: RITUAL_DEFS.PRISM_PARRY.label,
            casterSquares: [sqA, sqB],
            focusSq: fsq,
            targetSquares: [fsq],
            hasValidTarget: true,
            ready: false
          });
        }
      }
    }
  }

  // --- B. OBELISK_SEAL (4M): Only check from non-pawn non-king anchors (East +3, South +24) ---
  for (let i = 0; i < nonPawnNonKing.length; i++) {
    const sqA = nonPawnNonKing[i];
    const rA = (sqA / 8) | 0;
    const cA = sqA & 7;
    const typeA = board[sqA].type;

    // East
    if (cA <= 4) {
      const s1 = sqA + 1;
      const s2 = sqA + 2;
      const sqB = sqA + 3;
      const pB = board[sqB];
      if (
        pB && pB.color === color && pB.type !== 'k' &&
        !(typeA === 'r' && pB.type === 'r') &&
        board[s1] === null && board[s2] === null &&
        !isTileBlocked(state, s1) && !isTileBlocked(state, s2) &&
        isEligibleCaster(state, sqB, color, tetheredSet)
      ) {
        candidates.push({
          id: `OBELISK_SEAL:${color}:${sqA}_${sqB}`,
          type: 'OBELISK_SEAL',
          color,
          cost: RITUAL_DEFS.OBELISK_SEAL.cost,
          label: RITUAL_DEFS.OBELISK_SEAL.label,
          casterSquares: [sqA, sqB],
          sealSquares: [s1, s2],
          targetSquares: [s1, s2],
          hasValidTarget: true,
          ready: false
        });
      }
    }
    // South
    if (rA <= 4) {
      const s1 = sqA + 8;
      const s2 = sqA + 16;
      const sqB = sqA + 24;
      const pB = board[sqB];
      if (
        pB && pB.color === color && pB.type !== 'k' &&
        !(typeA === 'r' && pB.type === 'r') &&
        board[s1] === null && board[s2] === null &&
        !isTileBlocked(state, s1) && !isTileBlocked(state, s2) &&
        isEligibleCaster(state, sqB, color, tetheredSet)
      ) {
        candidates.push({
          id: `OBELISK_SEAL:${color}:${sqA}_${sqB}`,
          type: 'OBELISK_SEAL',
          color,
          cost: RITUAL_DEFS.OBELISK_SEAL.cost,
          label: RITUAL_DEFS.OBELISK_SEAL.label,
          casterSquares: [sqA, sqB],
          sealSquares: [s1, s2],
          targetSquares: [s1, s2],
          hasValidTarget: true,
          ready: false
        });
      }
    }
  }

  // --- C. GRAVITY_WELL (5M): O(1) hit-table lookup — only checks squares with >=3 anchors! ---
  if (eligible.length >= 3) {
    for (let csq = 0; csq < 64; csq++) {
      if (gravityHits[csq] < 3) continue;
      if (board[csq] !== null || isTileBlocked(state, csq)) continue;

      const cr = (csq / 8) | 0;
      const cc = csq & 7;
      let hasEnemyInBox = false;
      const rMin = cr > 2 ? cr - 2 : 0;
      const rMax = cr < 5 ? cr + 2 : 7;
      const cMin = cc > 2 ? cc - 2 : 0;
      const cMax = cc < 5 ? cc + 2 : 7;
      for (let nr = rMin; nr <= rMax && !hasEnemyInBox; nr++) {
        for (let nc = cMin; nc <= cMax; nc++) {
          const tsq = (nr << 3) | nc;
          const tp = board[tsq];
          if (tp && tp.color === enemy && !aegis.has(tsq)) {
            hasEnemyInBox = true;
            break;
          }
        }
      }
      if (!hasEnemyInBox) continue;

      const anchors = [];
      if (cr >= 2 && isEligibleCaster(state, ((cr - 2) << 3) | cc, color, tetheredSet)) anchors.push(((cr - 2) << 3) | cc);
      if (cr <= 5 && isEligibleCaster(state, ((cr + 2) << 3) | cc, color, tetheredSet)) anchors.push(((cr + 2) << 3) | cc);
      if (cc >= 2 && isEligibleCaster(state, (cr << 3) | (cc - 2), color, tetheredSet)) anchors.push((cr << 3) | (cc - 2));
      if (cc <= 5 && isEligibleCaster(state, (cr << 3) | (cc + 2), color, tetheredSet)) anchors.push((cr << 3) | (cc + 2));

      if (anchors.length >= 3) {
        const chosen = anchors.slice(0, 3);
        candidates.push({
          id: `GRAVITY_WELL:${color}:${csq}:${chosen.join('_')}`,
          type: 'GRAVITY_WELL',
          color,
          cost: RITUAL_DEFS.GRAVITY_WELL.cost,
          label: RITUAL_DEFS.GRAVITY_WELL.label,
          casterSquares: chosen,
          centerSq: csq,
          targetSquares: [csq],
          hasValidTarget: true,
          ready: false
        });
      }
    }
  }

  // --- D. BLOOD_CORONATION (5M): Only iterate friendly Pawns (0..8 pieces!) ---
  if (pawns.length >= 3) {
    const wingDir = color === 'w' ? 1 : -1;
    for (let i = 0; i < pawns.length; i++) {
      const apexSq = pawns[i];
      const ar = (apexSq / 8) | 0;
      const ac = apexSq & 7;
      const wr = ar + wingDir;
      if (wr < 0 || wr >= 8 || ac < 1 || ac > 6) continue;
      const leftSq = (wr << 3) | (ac - 1);
      const rightSq = (wr << 3) | (ac + 1);
      if (
        board[leftSq]?.type === 'p' &&
        board[rightSq]?.type === 'p' &&
        isEligibleCaster(state, leftSq, color, tetheredSet) &&
        isEligibleCaster(state, rightSq, color, tetheredSet)
      ) {
        const evolveType = ((ar + ac) & 1) === 0 ? 'b' : 'n';
        candidates.push({
          id: `BLOOD_CORONATION:${color}:${apexSq}_${leftSq}_${rightSq}`,
          type: 'BLOOD_CORONATION',
          color,
          cost: RITUAL_DEFS.BLOOD_CORONATION.cost,
          label: RITUAL_DEFS.BLOOD_CORONATION.label,
          casterSquares: [apexSq, leftSq, rightSq],
          apexSq,
          wingSquares: [leftSq, rightSq],
          evolveType,
          targetSquares: [apexSq],
          hasValidTarget: true,
          ready: false
        });
      }
    }
  }

  // --- E. SOLAR_FLARE (6M): Royal Court — Own King + >=2 adjacent non-Pawn allies ---
  if (kingSq >= 0 && nonPawnNonKing.length >= 2 && !isPieceFrozen(state, board[kingSq], kingSq)) {
    const kr = (kingSq / 8) | 0;
    const kc = kingSq & 7;
    const guards = [];
    for (let i = 0; i < nonPawnNonKing.length; i++) {
      const gsq = nonPawnNonKing[i];
      const gr = (gsq / 8) | 0;
      const gc = gsq & 7;
      if (Math.abs(gr - kr) <= 1 && Math.abs(gc - kc) <= 1) {
        guards.push(gsq);
      }
    }

    if (guards.length >= 2) {
      let hasUsefulTarget = false;
      const rMin = kr > 3 ? kr - 3 : 0;
      const rMax = kr < 4 ? kr + 3 : 7;
      const cMin = kc > 3 ? kc - 3 : 0;
      const cMax = kc < 4 ? kc + 3 : 7;
      for (let nr = rMin; nr <= rMax && !hasUsefulTarget; nr++) {
        for (let nc = cMin; nc <= cMax; nc++) {
          const sq = (nr << 3) | nc;
          if (isTileBlocked(state, sq)) {
            hasUsefulTarget = true;
            break;
          }
          const p = board[sq];
          if (!p) continue;
          const dist = Math.max(Math.abs(nr - kr), Math.abs(nc - kc));
          if (p.color === enemy && (dist <= 2 || aegis.has(sq) || state.statuses?.phased?.[p.id])) {
            hasUsefulTarget = true;
            break;
          }
          if (p.color === color && state.statuses?.frozen?.[p.id]) {
            hasUsefulTarget = true;
            break;
          }
        }
      }

      if (hasUsefulTarget) {
        candidates.push({
          id: `SOLAR_FLARE:${color}:${kingSq}:${guards[0]}_${guards[1]}`,
          type: 'SOLAR_FLARE',
          color,
          cost: RITUAL_DEFS.SOLAR_FLARE.cost,
          label: RITUAL_DEFS.SOLAR_FLARE.label,
          casterSquares: [kingSq, guards[0], guards[1]],
          kingSq,
          targetSquares: [kingSq],
          hasValidTarget: true,
          ready: false
        });
      }
    }
  }

  return candidates;
}

// ============================================================================
// 4. EXECUTION HOOKS FOR PASSIVES, PRISM REFLECTION, MAJORS V2 & SURGES V2
// ============================================================================

export function tickPrismMirrors(state, endedTurnColor) {
  const mirrors = state.statuses?.prismMirrors;
  if (!mirrors) return;
  const opponent = oppositeColor(endedTurnColor);
  for (const key of Object.keys(mirrors)) {
    const m = mirrors[key];
    if (!m || m.color !== opponent) continue;
    m.turns -= 1;
    if (m.turns <= 0) delete mirrors[key];
  }
}

/**
 * Passive triggers after a normal chess move:
 * - BASTION_LINK: Capturing a linked enemy Rook grants victim owner +2 bonus Mana & freezes captor 1T.
 * - ECLIPSE_CROSS: Landing a non-King piece on an enemy Eclipse Focus steals 1 Mana!
 */
export function applyPassiveAuraHooksOnMove(prevState, next, resolvedMove) {
  const result = {
    bastionTriggered: false,
    bastionOwner: null,
    bastionFrozenSq: -1,
    bastionBonusMana: 0,
    eclipseDrained: false,
    eclipseOwner: null,
    eclipseFocusSq: -1
  };
  if (!prevState || !next || !resolvedMove) return result;

  const actingColor = prevState.turn;
  const enemyColor = oppositeColor(actingColor);
  const prevAuras = prevState.rituals?.auras || [];

  // 1. BASTION_LINK check on captured enemy Rook
  if (resolvedMove.capture && resolvedMove.capture.type === 'r') {
    const capId = resolvedMove.capture.id;
    const linked = prevAuras.find(
      (a) => a.type === 'BASTION_LINK' && a.color === enemyColor && a.pieceIds?.includes(capId)
    );
    if (linked) {
      const curM = next.mana[enemyColor] || 0;
      const nextM = Math.min(MAX_MANA, curM + 2);
      next.mana[enemyColor] = nextM;
      result.bastionTriggered = true;
      result.bastionOwner = enemyColor;
      result.bastionBonusMana = nextM - curM;

      const captor = next.board[resolvedMove.to];
      if (captor && captor.color === actingColor && captor.type !== 'k') {
        next.statuses.frozen[captor.id] = 1;
        result.bastionFrozenSq = resolvedMove.to;
      }
    }
  }

  // 2. ECLIPSE_CROSS check when landing non-King on enemy focusSq
  const moverPiece = next.board[resolvedMove.to];
  if (moverPiece && moverPiece.type !== 'k') {
    const eclipse = prevAuras.find(
      (a) => a.type === 'ECLIPSE_CROSS' && a.color === enemyColor && a.focusSq === resolvedMove.to
    );
    if (eclipse && (next.mana[actingColor] || 0) > 0) {
      next.mana[actingColor] -= 1;
      next.mana[enemyColor] = Math.min(MAX_MANA, (next.mana[enemyColor] || 0) + 1);
      result.eclipseDrained = true;
      result.eclipseOwner = enemyColor;
      result.eclipseFocusSq = resolvedMove.to;
    }
  }

  return result;
}

/**
 * Checks if an enemy PRISM_PARRY mirror intercepts a RAILGUN or VOID_COLLAPSE!
 * Returns null if not intercepted, or reflection payload if parried.
 */
export function checkPrismParryCounter(state, next, actingColor, spellType, beamSquares, targetSq, ritual, harvestFn, aegisSqs) {
  const mirrors = state.statuses?.prismMirrors;
  if (!mirrors) return null;
  const enemy = oppositeColor(actingColor);

  if (spellType === 'RAILGUN' && beamSquares && beamSquares.length > 0) {
    let hitMirrorSq = -1;
    for (let i = 0; i < beamSquares.length; i++) {
      const m = mirrors[beamSquares[i]];
      if (m && m.color === enemy) {
        hitMirrorSq = beamSquares[i];
        break;
      }
    }
    if (hitMirrorSq < 0) return null;

    if (next.statuses?.prismMirrors) delete next.statuses.prismMirrors[hitMirrorSq];
    // Reflect 180° back onto the firing battery's closest caster (respecting Sovereign Ward & Aegis)
    const destroyed = [];
    const casters = ritual.casterSquares || [];
    const hitPos = idxToSq(hitMirrorSq);
    let reflectTargetSq = -1;
    let minDist = 999;
    for (let i = 0; i < casters.length; i++) {
      const cpos = idxToSq(casters[i]);
      const d = Math.abs(cpos.row - hitPos.row) + Math.abs(cpos.col - hitPos.col);
      if (d < minDist) {
        minDist = d;
        reflectTargetSq = casters[i];
      }
    }

    const victim = reflectTargetSq >= 0 ? next.board[reflectTargetSq] : null;
    if (victim && victim.type !== 'k' && !aegisSqs.has(reflectTargetSq)) {
      next.board[reflectTargetSq] = null;
      if (next.statuses?.frozen) delete next.statuses.frozen[victim.id];
      if (next.statuses?.phased) delete next.statuses.phased[victim.id];
      const manaGained = harvestFn(next, victim, { prevState: state });
      destroyed.push({ sq: reflectTargetSq, piece: victim, role: 'REFLECTED', manaHarvested: manaGained });
    }

    const truncBeam = beamSquares.slice(0, beamSquares.indexOf(hitMirrorSq) + 1);
    return {
      reflected: true,
      mirrorSq: hitMirrorSq,
      reflectTargetSq,
      beamSquares: truncBeam,
      destroyed,
      notation: `RAILGUN⚡PARRIED@${sqToAlgebraic(hitMirrorSq)}`
    };
  }

  if (spellType === 'VOID_COLLAPSE' && typeof targetSq === 'number') {
    const m = mirrors[targetSq];
    if (!m || m.color !== enemy) return null;
    if (next.statuses?.prismMirrors) delete next.statuses.prismMirrors[targetSq];
    return {
      reflected: true,
      mirrorSq: targetSq,
      reflectTargetSq: -1,
      beamSquares: [],
      destroyed: [],
      notation: `VOID⚡PARRIED@${sqToAlgebraic(targetSq)}`
    };
  }

  return null;
}

/**
 * Executes the 5 new Major Rituals cleanly. Returns an effect descriptor or null if invalid.
 */
export function executeMajorRitualV2(state, next, ritual, options, aegisSqs, harvestFn) {
  const actingColor = state.turn;
  const enemy = oppositeColor(actingColor);
  const board = next.board;
  const destroyed = [];
  const pushed = [];
  let blockedTilesAdded = [];
  let extra = {};
  let notation = '';
  let historyTo = ritual.casterSquares[0];

  if (ritual.type === 'PRISM_PARRY') {
    const fsq = ritual.focusSq;
    if (typeof fsq !== 'number' || isTileBlocked(next, fsq)) return null;
    if (!next.statuses.prismMirrors) next.statuses.prismMirrors = {};
    next.statuses.prismMirrors[fsq] = { color: actingColor, turns: 1 };
    historyTo = fsq;
    extra = { focusSq: fsq };
    notation = `PRISM@${sqToAlgebraic(fsq)}`;
  } else if (ritual.type === 'OBELISK_SEAL') {
    const [s1, s2] = ritual.sealSquares || [];
    if (board[s1] !== null || board[s2] !== null) return null;
    next.statuses.blockedTiles[s1] = 3;
    next.statuses.blockedTiles[s2] = 3;
    blockedTilesAdded = [s1, s2];
    historyTo = s1;
    extra = { sealSquares: [s1, s2] };
    notation = `OBELISK@${sqToAlgebraic(s1)},${sqToAlgebraic(s2)}`;
  } else if (ritual.type === 'GRAVITY_WELL') {
    const csq = ritual.centerSq;
    if (board[csq] !== null || isTileBlocked(next, csq)) return null;
    const { row: cr, col: cc } = idxToSq(csq);

    // Gather all pieces in 5x5 (excluding Aegis-protected pieces) sorted closest-first
    const pullList = [];
    for (let sq = 0; sq < 64; sq++) {
      if (sq === csq) continue;
      const p = board[sq];
      if (!p || aegisSqs.has(sq)) continue;
      const { row, col } = idxToSq(sq);
      const dist = Math.max(Math.abs(row - cr), Math.abs(col - cc));
      if (dist <= 2) {
        pullList.push({ sq, row, col, dist, piece: p });
      }
    }
    pullList.sort((a, b) => (a.dist - b.dist) || (a.sq - b.sq));

    for (let i = 0; i < pullList.length; i++) {
      const item = pullList[i];
      if (board[item.sq] !== item.piece) continue;
      const nr = item.row + Math.sign(cr - item.row);
      const nc = item.col + Math.sign(cc - item.col);
      if (!inBounds(nr, nc)) continue;
      const destSq = sqToIdx(nr, nc);

      // Sovereign Ward: Kings can NEVER be crushed or pulled into illegal check!
      if (item.piece.type === 'k') {
        if (board[destSq] !== null || isTileBlocked(next, destSq)) continue;
        const simBoard = board.slice();
        simBoard[destSq] = item.piece;
        simBoard[item.sq] = null;
        if (isKingInCheck({ board: simBoard, statuses: next.statuses }, item.piece.color)) continue;
        board[destSq] = item.piece;
        board[item.sq] = null;
        pushed.push({ pieceId: item.piece.id, type: item.piece.type, color: item.piece.color, from: item.sq, to: destSq });
        continue;
      }

      if (isTileBlocked(next, destSq)) {
        // Slammed into Void crater / Obelisk -> crushed!
        board[item.sq] = null;
        if (next.statuses?.frozen) delete next.statuses.frozen[item.piece.id];
        if (next.statuses?.phased) delete next.statuses.phased[item.piece.id];
        const mg = harvestFn(next, item.piece, { prevState: state });
        destroyed.push({ sq: item.sq, piece: item.piece, role: 'GRAVITY_CRUSH', manaHarvested: mg });
      } else if (board[destSq] !== null) {
        const blocker = board[destSq];
        if (blocker.type === 'k') continue; // Sovereign Ward blocks crushing King
        // Pulled piece slams into blocker -> moving piece crushed!
        board[item.sq] = null;
        if (next.statuses?.frozen) delete next.statuses.frozen[item.piece.id];
        if (next.statuses?.phased) delete next.statuses.phased[item.piece.id];
        const mg = harvestFn(next, item.piece, { prevState: state });
        destroyed.push({ sq: item.sq, piece: item.piece, role: 'GRAVITY_COLLIDE', manaHarvested: mg });
      } else {
        board[destSq] = item.piece;
        board[item.sq] = null;
        pushed.push({ pieceId: item.piece.id, type: item.piece.type, color: item.piece.color, from: item.sq, to: destSq });
      }
    }

    historyTo = csq;
    extra = { centerSq: csq, pushed };
    notation = `GRAVITY@${sqToAlgebraic(csq)}`;
  } else if (ritual.type === 'BLOOD_CORONATION') {
    const apexSq = ritual.apexSq;
    const [w1, w2] = ritual.wingSquares || [];
    const apex = board[apexSq];
    const p1 = board[w1];
    const p2 = board[w2];
    if (!apex || !p1 || !p2) return null;

    // Sacrifice both wing pawns
    board[w1] = null;
    board[w2] = null;
    if (next.statuses?.frozen) {
      delete next.statuses.frozen[p1.id];
      delete next.statuses.frozen[p2.id];
    }
    destroyed.push({ sq: w1, piece: p1, role: 'SACRIFICE', manaHarvested: 0 });
    destroyed.push({ sq: w2, piece: p2, role: 'SACRIFICE', manaHarvested: 0 });

    // Evolve apex pawn deterministically (light square -> Bishop, dark -> Knight)
    const evolveType = ritual.evolveType || 'n';
    board[apexSq] = { ...apex, type: evolveType, hasMoved: true };

    // 3x3 Frost Shockwave freezing adjacent non-King enemies
    const { row: ar, col: ac } = idxToSq(apexSq);
    const frozenSquares = [];
    for (let d = 0; d < ALL_DIRS.length; d++) {
      const nr = ar + ALL_DIRS[d][0];
      const nc = ac + ALL_DIRS[d][1];
      if (!inBounds(nr, nc)) continue;
      const esq = sqToIdx(nr, nc);
      const ep = board[esq];
      if (ep && ep.color === enemy && ep.type !== 'k' && !aegisSqs.has(esq)) {
        next.statuses.frozen[ep.id] = 1;
        frozenSquares.push(esq);
      }
    }

    historyTo = apexSq;
    extra = { apexSq, wingSquares: [w1, w2], evolveType, frozenSquares };
    notation = `CORONATE@${sqToAlgebraic(apexSq)}=${evolveType.toUpperCase()}`;
  } else if (ritual.type === 'SOLAR_FLARE') {
    const ksq = findKingSq(next, actingColor);
    if (ksq < 0) return null;
    const { row: kr, col: kc } = idxToSq(ksq);

    const cleansedSquares = [];
    const clearedTiles = [];
    const frozenSquares = [];

    // 1. Cleanse 7x7: remove blockedTiles, enemy phased, enemy prismMirrors, and ally frozen!
    for (let dr = -3; dr <= 3; dr++) {
      for (let dc = -3; dc <= 3; dc++) {
        const nr = kr + dr;
        const nc = kc + dc;
        if (!inBounds(nr, nc)) continue;
        const sq = sqToIdx(nr, nc);

        if (next.statuses?.blockedTiles?.[sq]) {
          delete next.statuses.blockedTiles[sq];
          clearedTiles.push(sq);
        }
        if (next.statuses?.prismMirrors?.[sq]?.color === enemy) {
          delete next.statuses.prismMirrors[sq];
          clearedTiles.push(sq);
        }
        const p = board[sq];
        if (!p) continue;
        if (p.color === actingColor && next.statuses?.frozen?.[p.id]) {
          delete next.statuses.frozen[p.id];
          cleansedSquares.push(sq);
        } else if (p.color === enemy && next.statuses?.phased?.[p.id]) {
          delete next.statuses.phased[p.id];
          cleansedSquares.push(sq);
        }
      }
    }

    // 2. Push enemies within radius 2 outward by 1 tile (farthest-first); blocked non-Kings freeze 1T!
    const enemies = [];
    for (let sq = 0; sq < 64; sq++) {
      const p = board[sq];
      if (!p || p.color !== enemy) continue;
      const { row, col } = idxToSq(sq);
      const dist = Math.max(Math.abs(row - kr), Math.abs(col - kc));
      if (dist <= 2) enemies.push({ sq, row, col, dist, piece: p });
    }
    enemies.sort((a, b) => (b.dist - a.dist) || (a.sq - b.sq));

    for (let i = 0; i < enemies.length; i++) {
      const item = enemies[i];
      const nr = item.row + Math.sign(item.row - kr);
      const nc = item.col + Math.sign(item.col - kc);
      if (inBounds(nr, nc)) {
        const destSq = sqToIdx(nr, nc);
        const canMove = board[destSq] === null && !isTileBlocked(next, destSq) &&
          (item.piece.type !== 'k' || !isSquareAttacked(next, destSq, actingColor));
        if (canMove) {
          board[destSq] = item.piece;
          board[item.sq] = null;
          pushed.push({ pieceId: item.piece.id, type: item.piece.type, color: item.piece.color, from: item.sq, to: destSq });
          continue;
        }
      }
      if (item.piece.type !== 'k') {
        next.statuses.frozen[item.piece.id] = 1;
        frozenSquares.push(item.sq);
      }
    }

    historyTo = ksq;
    extra = { kingSq: ksq, pushed, cleansedSquares, clearedTiles, frozenSquares };
    notation = `SOLAR_FLARE@${sqToAlgebraic(ksq)}`;
  } else {
    return null;
  }

  return {
    destroyed,
    pushed,
    blockedTilesAdded,
    historyTo,
    notation,
    extra
  };
}

/**
 * Executes the 3 new Tactical Surges: SIPHON_LANCE, SHADOW_STEP, QUANTUM_SWAP.
 */
export function executeTacticalSurgeV2(state, next, surge, options = {}) {
  const casterColor = surge.color;
  const enemy = oppositeColor(casterColor);

  if (surge.type === 'SIPHON_LANCE') {
    const backSq = surge.backSq;
    const backPiece = next.board[backSq];
    if (!backPiece || backPiece.color !== enemy) return null;

    // Steal up to 2 Mana directly from enemy altar!
    const enemyMana = next.mana[enemy] || 0;
    const stolen = Math.min(2, enemyMana);
    next.mana[enemy] = enemyMana - stolen;
    next.mana[casterColor] = Math.min(MAX_MANA, (next.mana[casterColor] || 0) + stolen);

    // Freeze the rear skewered piece (Sovereign Ward protects King!)
    if (backPiece.type !== 'k') {
      next.statuses.frozen[backPiece.id] = 1;
    }

    return {
      targetSq: backSq,
      targetPiece: backPiece,
      extra: { frontSq: surge.frontSq, backSq, manaStolen: stolen }
    };
  }

  if (surge.type === 'SHADOW_STEP') {
    const valid = surge.targetSquares || [];
    const chosenSq =
      typeof options.targetSq === 'number' && valid.includes(options.targetSq)
        ? options.targetSq
        : valid[0];
    if (typeof chosenSq !== 'number' || !valid.includes(chosenSq)) return null;

    const knight = next.board[surge.sourceSq];
    if (!knight || knight.color !== casterColor || next.board[chosenSq] !== null) return null;

    next.board[chosenSq] = knight;
    next.board[surge.sourceSq] = null;
    if (isKingInCheck(next, casterColor)) return null;

    return {
      targetSq: chosenSq,
      targetPiece: knight,
      extra: { fromSq: surge.sourceSq, toSq: chosenSq }
    };
  }

  if (surge.type === 'QUANTUM_SWAP') {
    const sqA = surge.sourceSq;
    const sqB = surge.partnerSq;
    const pA = next.board[sqA];
    const pB = next.board[sqB];
    if (!pA || !pB || pA.color !== casterColor || pB.color !== casterColor) return null;
    if (pA.type === 'k' || pB.type === 'k') return null;

    next.board[sqA] = pB;
    next.board[sqB] = pA;
    if (isKingInCheck(next, casterColor)) return null;

    return {
      targetSq: sqB,
      targetPiece: pB,
      extra: { swapA: sqA, swapB: sqB }
    };
  }

  return null;
}
