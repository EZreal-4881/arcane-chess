import { PIECE_MANA_VALUE, RITUAL_DEFS } from './01-config.js';
import { idxToSq, inBounds, sqToIdx } from './02-state.js';
import {
  findKingSq,
  isPieceFrozen,
  isTileBlocked,
  oppositeColor
} from './03-chess-rules.js';
import {
  detectBastionLinks,
  detectEclipseCross,
  detectMajorsV2,
  detectSurgesV2
} from './07-spells-v2.js';

const ORTHO_DIRS = [
  [-1, 0], [1, 0],
  [0, -1], [0, 1]
];

const DIAG_DIRS = [
  [-1, -1], [-1, 1],
  [1, -1],  [1, 1]
];

const ALL_DIRS = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1],           [0, 1],
  [1, -1],  [1, 0],  [1, 1]
];

const KNIGHT_DELTAS = [
  [-2, -1], [-2, 1],
  [-1, -2], [-1, 2],
  [1, -2],  [1, 2],
  [2, -1],  [2, 1]
];

function gcd(a, b) {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

function cross2(ax, ay, bx, by, cx, cy) {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

/**
 * Detects all pieces of `color` currently under an Absolute Pin to their own King.
 * Pinned pieces receive SOUL_TETHER: cannot join rituals & yield 0 Mana if captured.
 */
export function detectSoulTether(state, color) {
  const results = [];
  const kingSq = findKingSq(state, color);
  if (kingSq === -1) return results;

  const { row: kr, col: kc } = idxToSq(kingSq);
  const board = state.board;
  const enemy = oppositeColor(color);

  for (let d = 0; d < ALL_DIRS.length; d++) {
    const dr = ALL_DIRS[d][0];
    const dc = ALL_DIRS[d][1];
    const isDiag = dr !== 0 && dc !== 0;

    let r = kr + dr;
    let c = kc + dc;
    let candidateSq = -1;
    let candidatePiece = null;

    while (inBounds(r, c)) {
      const sq = sqToIdx(r, c);
      if (isTileBlocked(state, sq)) break;
      const p = board[sq];
      if (p) {
        if (candidateSq === -1) {
          if (p.color !== color) break; // Enemy is first piece (not a pin)
          candidateSq = sq;
          candidatePiece = p;
        } else {
          if (
            p.color === enemy &&
            !isPieceFrozen(state, p, sq) &&
            (p.type === 'q' || (isDiag ? p.type === 'b' : p.type === 'r'))
          ) {
            results.push({
              id: `SOUL_TETHER:${color}:${candidatePiece.id}`,
              type: 'SOUL_TETHER',
              color,
              pieceId: candidatePiece.id,
              squares: [candidateSq],
              pinnerSq: sq,
              kingSq
            });
          }
          break;
        }
      }
      r += dr;
      c += dc;
    }
  }

  results.sort((a, b) => a.squares[0] - b.squares[0]);
  return results;
}

/**
 * Helper to check whether a piece (by pieceId or sq) is currently Soul Tethered.
 */
export function isPieceSoulTethered(state, pieceIdOrSq, colorHint = null) {
  const colors = colorHint ? [colorHint] : ['w', 'b'];
  for (let ci = 0; ci < colors.length; ci++) {
    const tethers = detectSoulTether(state, colors[ci]);
    for (let i = 0; i < tethers.length; i++) {
      if (typeof pieceIdOrSq === 'number') {
        if (tethers[i].squares[0] === pieceIdOrSq) return true;
      } else if (tethers[i].pieceId === pieceIdOrSq) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Detects AEGIS_WALL: connected components of >= 3 diagonally linked friendly pawns.
 * Pawns under SOUL_TETHER cannot participate in rituals.
 */
export function detectAegisWalls(state, color, tetheredSqSet = null) {
  const board = state.board;
  const pawnSqs = [];
  const pawnSet = new Set();

  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (!p || p.color !== color || p.type !== 'p') continue;
    if (tetheredSqSet && tetheredSqSet.has(sq)) continue;
    pawnSqs.push(sq);
    pawnSet.add(sq);
  }

  const visited = new Set();
  const walls = [];

  for (let i = 0; i < pawnSqs.length; i++) {
    const start = pawnSqs[i];
    if (visited.has(start)) continue;

    const comp = [];
    const queue = [start];
    visited.add(start);

    while (queue.length > 0) {
      const cur = queue.shift();
      comp.push(cur);
      const { row, col } = idxToSq(cur);
      for (let d = 0; d < DIAG_DIRS.length; d++) {
        const nr = row + DIAG_DIRS[d][0];
        const nc = col + DIAG_DIRS[d][1];
        if (!inBounds(nr, nc)) continue;
        const nsq = sqToIdx(nr, nc);
        if (pawnSet.has(nsq) && !visited.has(nsq)) {
          visited.add(nsq);
          queue.push(nsq);
        }
      }
    }

    if (comp.length >= 3) {
      comp.sort((a, b) => a - b);
      walls.push({
        id: `AEGIS_WALL:${color}:${comp.join('-')}`,
        type: 'AEGIS_WALL',
        color,
        squares: comp,
        pieceIds: comp.map((sq) => board[sq].id)
      });
    }
  }

  return walls;
}

/**
 * Traces a Railgun beam starting strictly beyond `frontSq` along `(dr, dc)`.
 * Destroys up to 1st non-King, non-Aegis blocker, then pierces to destroy
 * 1 non-King, non-Aegis enemy behind it. Stops immediately at AEGIS_WALL or King.
 */
export function traceRailgunBeam(state, casterColor, frontSq, dr, dc, aegisSqSet) {
  const board = state.board;
  const { row: startR, col: startC } = idxToSq(frontSq);
  const beamSquares = [];
  const victims = [];
  let hitFirst = false;
  let blockedBy = null;
  let blockedSq = -1;

  let r = startR + dr;
  let c = startC + dc;

  while (inBounds(r, c)) {
    const sq = sqToIdx(r, c);
    beamSquares.push(sq);

    const p = board[sq];
    if (p) {
      // Sovereign Ward: King is immune to magic and halts the Railgun
      if (p.type === 'k') {
        blockedBy = 'KING';
        blockedSq = sq;
        break;
      }
      // Aegis Wall: immune to spell destruction and blocks Railgun penetration
      if (aegisSqSet && aegisSqSet.has(sq)) {
        blockedBy = 'AEGIS_WALL';
        blockedSq = sq;
        break;
      }

      if (!hitFirst) {
        // First obstacle destroyed (can be enemy or friendly blocker)
        hitFirst = true;
        victims.push({ sq, piece: p, role: 'BLOCKER' });
      } else {
        // Behind first obstacle: destroy 1 enemy non-King, then stop
        if (p.color !== casterColor) {
          victims.push({ sq, piece: p, role: 'PIERCED' });
        }
        blockedBy = 'IMPACT';
        blockedSq = sq;
        break;
      }
    }

    r += dr;
    c += dc;
  }

  return {
    dr,
    dc,
    originSq: frontSq,
    beamSquares,
    victims,
    blockedBy,
    blockedSq,
    hasEnemyTarget: victims.some((v) => v.piece.color !== casterColor)
  };
}

/**
 * Detects RAILGUN batteries (R+R, R+Q, Q+Q orthogonal; B+Q, B+B, Q+Q diagonal)
 * with clear unblocked path between the two pieces.
 * Frozen or Soul-Tethered pieces cannot participate.
 */
export function detectRailgunBatteries(state, color, tetheredSqSet, aegisSqSet) {
  const board = state.board;
  const sliders = [];

  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (!p || p.color !== color) continue;
    if (p.type !== 'r' && p.type !== 'b' && p.type !== 'q') continue;
    if (isPieceFrozen(state, p, sq)) continue;
    if (tetheredSqSet && tetheredSqSet.has(sq)) continue;
    sliders.push({ sq, piece: p, ...idxToSq(sq) });
  }

  const candidates = [];

  for (let i = 0; i < sliders.length; i++) {
    for (let j = i + 1; j < sliders.length; j++) {
      const a = sliders[i];
      const b = sliders[j];
      const dRow = b.row - a.row;
      const dCol = b.col - a.col;
      const isOrtho = dRow === 0 || dCol === 0;
      const isDiag = Math.abs(dRow) === Math.abs(dCol);
      if (!isOrtho && !isDiag) continue;

      // Both pieces must support sliding along this axis
      if (isOrtho) {
        if ((a.piece.type !== 'r' && a.piece.type !== 'q') ||
            (b.piece.type !== 'r' && b.piece.type !== 'q')) {
          continue;
        }
      } else {
        if ((a.piece.type !== 'b' && a.piece.type !== 'q') ||
            (b.piece.type !== 'b' && b.piece.type !== 'q')) {
          continue;
        }
      }

      const stepR = Math.sign(dRow);
      const stepC = Math.sign(dCol);

      // Verify path strictly between a and b is empty & unblocked
      let r = a.row + stepR;
      let c = a.col + stepC;
      let clear = true;
      const betweenSquares = [];
      while (r !== b.row || c !== b.col) {
        const midSq = sqToIdx(r, c);
        if (board[midSq] !== null || isTileBlocked(state, midSq)) {
          clear = false;
          break;
        }
        betweenSquares.push(midSq);
        r += stepR;
        c += stepC;
      }
      if (!clear) continue;

      // Trace both firing ends (past b along +step, and past a along -step)
      const rayForward = traceRailgunBeam(state, color, b.sq, stepR, stepC, aegisSqSet);
      const rayBackward = traceRailgunBeam(state, color, a.sq, -stepR, -stepC, aegisSqSet);
      const rays = [];
      if (rayForward.beamSquares.length > 0) rays.push(rayForward);
      if (rayBackward.beamSquares.length > 0) rays.push(rayBackward);

      const id = `RAILGUN:${color}:${a.piece.id}-${b.piece.id}:${a.sq}-${b.sq}`;
      candidates.push({
        id,
        type: 'RAILGUN',
        color,
        cost: RITUAL_DEFS.RAILGUN.cost,
        label: RITUAL_DEFS.RAILGUN.label,
        casterSquares: [a.sq, b.sq],
        casterIds: [a.piece.id, b.piece.id],
        betweenSquares,
        rays,
        hasValidTarget: rays.some((ray) => ray.hasEnemyTarget),
        ready: false
      });
    }
  }

  return candidates;
}

/**
 * Checks whether all integer lattice points strictly between (r1,c1) and (r2,c2)
 * are empty and not in blockedTiles.
 */
function isSegmentClear(state, r1, c1, r2, c2) {
  const dr = r2 - r1;
  const dc = c2 - c1;
  const steps = gcd(dr, dc);
  if (steps <= 1) return true;
  const stepR = dr / steps;
  const stepC = dc / steps;
  const board = state.board;

  for (let k = 1; k < steps; k++) {
    const sq = sqToIdx(r1 + stepR * k, c1 + stepC * k);
    if (board[sq] !== null || isTileBlocked(state, sq)) {
      return false;
    }
  }
  return true;
}

/**
 * Detects VOID_COLLAPSE (Arcane Triangle): 3 friendly non-pawn pieces
 * (non-frozen, non-tethered) with clear lattice edges and >= 1 non-King,
 * non-Aegis enemy strictly inside the triangle.
 */
export function detectVoidCollapseTriangles(state, color, tetheredSqSet, aegisSqSet) {
  const board = state.board;
  const enemy = oppositeColor(color);
  const vertices = [];

  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (!p || p.color !== color || p.type === 'p') continue;
    if (isPieceFrozen(state, p, sq)) continue;
    if (tetheredSqSet && tetheredSqSet.has(sq)) continue;
    vertices.push({ sq, piece: p, ...idxToSq(sq) });
  }

  if (vertices.length < 3) return [];

  // Pre-collect valid enemy non-King, non-Aegis targets
  const enemies = [];
  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (!p || p.color !== enemy || p.type === 'k') continue;
    if (aegisSqSet && aegisSqSet.has(sq)) continue;
    enemies.push({ sq, piece: p, ...idxToSq(sq) });
  }
  if (enemies.length === 0) return [];

  const candidates = [];

  for (let i = 0; i < vertices.length; i++) {
    for (let j = i + 1; j < vertices.length; j++) {
      const a = vertices[i];
      const b = vertices[j];
      if (!isSegmentClear(state, a.row, a.col, b.row, b.col)) continue;

      for (let k = j + 1; k < vertices.length; k++) {
        const c = vertices[k];
        const area2 = cross2(a.col, a.row, b.col, b.row, c.col, c.row);
        if (area2 === 0) continue; // Collinear

        if (!isSegmentClear(state, b.row, b.col, c.row, c.col)) continue;
        if (!isSegmentClear(state, c.row, c.col, a.row, a.col)) continue;

        // Collect all valid enemy targets strictly inside triangle ABC
        const targetSquares = [];
        for (let ei = 0; ei < enemies.length; ei++) {
          const e = enemies[ei];
          const c1 = cross2(a.col, a.row, b.col, b.row, e.col, e.row);
          const c2 = cross2(b.col, b.row, c.col, c.row, e.col, e.row);
          const c3 = cross2(c.col, c.row, a.col, a.row, e.col, e.row);
          if ((c1 > 0 && c2 > 0 && c3 > 0) || (c1 < 0 && c2 < 0 && c3 < 0)) {
            targetSquares.push(e.sq);
          }
        }

        if (targetSquares.length === 0) continue;

        const id = `VOID_COLLAPSE:${color}:${a.piece.id}-${b.piece.id}-${c.piece.id}:${a.sq}-${b.sq}-${c.sq}`;
        candidates.push({
          id,
          type: 'VOID_COLLAPSE',
          color,
          cost: RITUAL_DEFS.VOID_COLLAPSE.cost,
          label: RITUAL_DEFS.VOID_COLLAPSE.label,
          casterSquares: [a.sq, b.sq, c.sq],
          casterIds: [a.piece.id, b.piece.id, c.piece.id],
          targetSquares,
          hasValidTarget: true,
          ready: false
        });
      }
    }
  }

  return candidates;
}

/**
 * Returns all enemy squares currently attacked by the single piece at `fromSq`.
 */
function getAttackedEnemySquares(state, fromSq) {
  const board = state.board;
  const piece = board[fromSq];
  if (!piece || isPieceFrozen(state, piece, fromSq)) return [];

  const enemy = oppositeColor(piece.color);
  const { row, col } = idxToSq(fromSq);
  const hits = [];

  if (piece.type === 'p') {
    const dir = piece.color === 'w' ? -1 : 1;
    for (const dc of [-1, 1]) {
      const nr = row + dir;
      const nc = col + dc;
      if (!inBounds(nr, nc)) continue;
      const sq = sqToIdx(nr, nc);
      if (isTileBlocked(state, sq)) continue;
      const t = board[sq];
      if (t && t.color === enemy) hits.push(sq);
    }
    return hits;
  }

  if (piece.type === 'n') {
    for (let i = 0; i < KNIGHT_DELTAS.length; i++) {
      const nr = row + KNIGHT_DELTAS[i][0];
      const nc = col + KNIGHT_DELTAS[i][1];
      if (!inBounds(nr, nc)) continue;
      const sq = sqToIdx(nr, nc);
      if (isTileBlocked(state, sq)) continue;
      const t = board[sq];
      if (t && t.color === enemy) hits.push(sq);
    }
    return hits;
  }

  if (piece.type === 'k') {
    for (let i = 0; i < ALL_DIRS.length; i++) {
      const nr = row + ALL_DIRS[i][0];
      const nc = col + ALL_DIRS[i][1];
      if (!inBounds(nr, nc)) continue;
      const sq = sqToIdx(nr, nc);
      if (isTileBlocked(state, sq)) continue;
      const t = board[sq];
      if (t && t.color === enemy) hits.push(sq);
    }
    return hits;
  }

  const dirs =
    piece.type === 'b' ? DIAG_DIRS :
    piece.type === 'r' ? ORTHO_DIRS :
    ALL_DIRS;

  for (let d = 0; d < dirs.length; d++) {
    let r = row + dirs[d][0];
    let c = col + dirs[d][1];
    while (inBounds(r, c)) {
      const sq = sqToIdx(r, c);
      if (isTileBlocked(state, sq)) break;
      const t = board[sq];
      if (t) {
        if (t.color === enemy) hits.push(sq);
        break;
      }
      r += dirs[d][0];
      c += dirs[d][1];
    }
  }

  return hits;
}

/**
 * Detects Tactical Surges triggered immediately by `lastMove` (transition prevState -> state):
 * - CHAIN_LIGHT (3 Mana): Fork attacking >= 2 enemy pieces valued >= 3 (King counts as royal fork).
 * - PHASE_SHIFT (2 Mana): Discovered Attack revealed by vacating `lastMove.from`.
 */
export function detectTacticalSurges(prevState, nextState, lastMove, tetheredSqSet = null) {
  const surges = [];
  if (!prevState || !nextState || !lastMove) return surges;

  const movedSq = lastMove.to;
  const movedPiece = nextState.board[movedSq];
  if (!movedPiece) return surges;
  if (tetheredSqSet && tetheredSqSet.has(movedSq)) return surges;

  const moverColor = movedPiece.color;
  const enemy = oppositeColor(moverColor);

  // 1. CHAIN_LIGHT (Fork >= 2 enemy pieces worth >= 3; King counts for fork detection, non-King targets are freezable)
  const attackedSqs = getAttackedEnemySquares(nextState, movedSq);
  const highValueTargets = [];
  const freezableTargets = [];
  for (let i = 0; i < attackedSqs.length; i++) {
    const sq = attackedSqs[i];
    const target = nextState.board[sq];
    if (!target) continue;
    const val = target.type === 'k' ? 10 : (PIECE_MANA_VALUE[target.type] || 0);
    if (val >= 3) {
      highValueTargets.push(sq);
      if (target.type !== 'k') {
        freezableTargets.push(sq);
      }
    }
  }

  if (highValueTargets.length >= 2 && freezableTargets.length >= 1) {
    surges.push({
      id: `CHAIN_LIGHT:${moverColor}:${movedPiece.id}:${movedSq}`,
      type: 'CHAIN_LIGHT',
      color: moverColor,
      cost: RITUAL_DEFS.CHAIN_LIGHT.cost,
      label: RITUAL_DEFS.CHAIN_LIGHT.label,
      sourceSq: movedSq,
      sourcePieceId: movedPiece.id,
      forkedSquares: highValueTargets,
      targetSquares: freezableTargets
    });
  }

  // 2. PHASE_SHIFT (Discovered Attack when vacating lastMove.from)
  const { row: fr, col: fc } = idxToSq(lastMove.from);
  const discoveredHits = [];
  const board = nextState.board;

  for (let d = 0; d < ALL_DIRS.length; d++) {
    const dr = ALL_DIRS[d][0];
    const dc = ALL_DIRS[d][1];
    const isDiag = dr !== 0 && dc !== 0;

    // Look backward (-dr, -dc) for a friendly sliding piece
    let br = fr - dr;
    let bc = fc - dc;
    let sliderSq = -1;
    while (inBounds(br, bc)) {
      const sq = sqToIdx(br, bc);
      if (isTileBlocked(nextState, sq)) break;
      const p = board[sq];
      if (p) {
        if (
          p.color === moverColor &&
          sq !== movedSq &&
          !isPieceFrozen(nextState, p, sq) &&
          !(tetheredSqSet && tetheredSqSet.has(sq)) &&
          (p.type === 'q' || (isDiag ? p.type === 'b' : p.type === 'r'))
        ) {
          sliderSq = sq;
        }
        break;
      }
      br -= dr;
      bc -= dc;
    }

    if (sliderSq === -1) continue;

    // Look forward (+dr, +dc) from vacated square in nextState for first piece
    let ar = fr + dr;
    let ac = fc + dc;
    while (inBounds(ar, ac)) {
      const sq = sqToIdx(ar, ac);
      if (isTileBlocked(nextState, sq)) break;
      const p = board[sq];
      if (p) {
        // Must not be the piece we just moved onto the same ray
        if (p.color === enemy) {
          discoveredHits.push({ sliderSq, targetSq: sq });
        }
        break;
      }
      ar += dr;
      ac += dc;
    }
  }

  if (discoveredHits.length > 0) {
    surges.push({
      id: `PHASE_SHIFT:${moverColor}:${movedPiece.id}:${movedSq}`,
      type: 'PHASE_SHIFT',
      color: moverColor,
      cost: RITUAL_DEFS.PHASE_SHIFT.cost,
      label: RITUAL_DEFS.PHASE_SHIFT.label,
      sourceSq: movedSq,
      sourcePieceId: movedPiece.id,
      discoveredHits
    });
  }

  return surges;
}

/**
 * Full board ritual scan for BOTH colors ('w' and 'b').
 * Pass optional `{ prevState, lastMove }` to also compute immediate Tactical Surges.
 * Returns `{ auras, armedCandidates, surges }`.
 */
export function scanBoardRituals(state, options = null) {
  const auras = [];
  const tetheredByColor = { w: new Set(), b: new Set() };
  const allAegisSqs = new Set();

  // 1. Detect SOUL_TETHER first (tethered pieces cannot join other rituals)
  for (const color of ['w', 'b']) {
    const tethers = detectSoulTether(state, color);
    for (let i = 0; i < tethers.length; i++) {
      auras.push(tethers[i]);
      tetheredByColor[color].add(tethers[i].squares[0]);
    }
  }

  // 2. Detect AEGIS_WALL, BASTION_LINK & ECLIPSE_CROSS for both colors
  for (const color of ['w', 'b']) {
    const walls = detectAegisWalls(state, color, tetheredByColor[color]);
    for (let i = 0; i < walls.length; i++) {
      auras.push(walls[i]);
      const sqs = walls[i].squares;
      for (let j = 0; j < sqs.length; j++) {
        allAegisSqs.add(sqs[j]);
      }
    }
    const bastions = detectBastionLinks(state, color, tetheredByColor[color]);
    for (let i = 0; i < bastions.length; i++) auras.push(bastions[i]);

    const eclipses = detectEclipseCross(state, color, tetheredByColor[color]);
    for (let i = 0; i < eclipses.length; i++) auras.push(eclipses[i]);
  }

  // 3. Detect Major Ritual candidates (v1 + v2) for both colors
  const armedCandidates = [];
  for (const color of ['w', 'b']) {
    const rails = detectRailgunBatteries(state, color, tetheredByColor[color], allAegisSqs);
    const voids = detectVoidCollapseTriangles(state, color, tetheredByColor[color], allAegisSqs);
    const majorsV2 = detectMajorsV2(state, color, tetheredByColor[color], allAegisSqs);
    for (let i = 0; i < rails.length; i++) armedCandidates.push(rails[i]);
    for (let i = 0; i < voids.length; i++) armedCandidates.push(voids[i]);
    for (let i = 0; i < majorsV2.length; i++) armedCandidates.push(majorsV2[i]);
  }

  // 4. Detect Tactical Surges (v1 + v2) if a chess move just occurred
  let surges = [];
  if (options && options.prevState && options.lastMove) {
    const moverColor = options.lastMove.piece?.color || oppositeColor(state.turn);
    surges = detectTacticalSurges(
      options.prevState,
      state,
      options.lastMove,
      tetheredByColor[moverColor]
    );
    const extraSurges = detectSurgesV2(
      options.prevState,
      state,
      options.lastMove,
      tetheredByColor[moverColor]
    );
    for (let i = 0; i < extraSurges.length; i++) surges.push(extraSurges[i]);
  }

  return { auras, armedCandidates, surges };
}
