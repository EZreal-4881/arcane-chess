import { MAX_MANA, PIECE_MANA_VALUE } from './01-config.js';
import { cloneState, idxToSq, inBounds, sqToIdx } from './02-state.js';
import {
  applyMove,
  getGameStatus,
  isKingInCheck,
  isSquareAttacked,
  isTileBlocked,
  oppositeColor,
  sqToAlgebraic
} from './03-chess-rules.js';
import {
  isPieceSoulTethered,
  scanBoardRituals,
  traceRailgunBeam
} from './04-ritual-detect.js';
import {
  applyPassiveAuraHooksOnMove,
  checkPrismParryCounter,
  executeMajorRitualV2,
  executeTacticalSurgeV2,
  tickPrismMirrors
} from './07-spells-v2.js';

function getStatusTurns(val) {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof val === 'boolean') return val ? 1 : 0;
  if (typeof val === 'object') {
    if (typeof val.turns === 'number') return val.turns;
    if (typeof val.remaining === 'number') return val.remaining;
    return 1;
  }
  return 0;
}

function findPieceColorById(board, pieceId) {
  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (p && p.id === pieceId) return p.color;
  }
  return null;
}

function getAegisSquareSet(auras) {
  const set = new Set();
  if (!auras) return set;
  for (let i = 0; i < auras.length; i++) {
    if (auras[i].type !== 'AEGIS_WALL') continue;
    const sqs = auras[i].squares;
    for (let j = 0; j < sqs.length; j++) set.add(sqs[j]);
  }
  return set;
}

function isTetheredInAuras(auras, pieceId) {
  if (!auras || !pieceId) return false;
  for (let i = 0; i < auras.length; i++) {
    if (auras[i].type === 'SOUL_TETHER' && auras[i].pieceId === pieceId) {
      return true;
    }
  }
  return false;
}

/**
 * Blood Harvest: captured piece fills its owner's Mana (P=1, N/B=3, R=5, Q=9, cap 12),
 * EXCEPT when the piece was under SOUL_TETHER (yields 0 Mana).
 * Updates `state.mana[color]` unless `options.dryRun` is true, and returns Mana gained.
 */
export function harvestMana(state, capturedPiece, options = {}) {
  if (!state || !capturedPiece) return 0;

  const baseVal = PIECE_MANA_VALUE[capturedPiece.type] || 0;
  if (baseVal <= 0) return 0;

  let tethered = false;
  if (options.prevAuras) {
    tethered = isTetheredInAuras(options.prevAuras, capturedPiece.id);
  } else if (options.prevState) {
    tethered =
      isTetheredInAuras(options.prevState.rituals?.auras, capturedPiece.id) ||
      isPieceSoulTethered(options.prevState, capturedPiece.id, capturedPiece.color);
  } else {
    tethered =
      isTetheredInAuras(state.rituals?.auras, capturedPiece.id) ||
      isPieceSoulTethered(state, capturedPiece.id, capturedPiece.color);
  }

  if (tethered) return 0;

  const owner = capturedPiece.color;
  const current = state.mana[owner] || 0;
  const nextMana = Math.min(MAX_MANA, current + baseVal);
  const gained = nextMana - current;

  if (!options.dryRun) {
    state.mana[owner] = nextMana;
  }
  return gained;
}

/**
 * Automatically decays turn-limited statuses at the end of `endedTurnColor`'s turn:
 * - `frozen`: decays pieces belonging to `endedTurnColor` (they just lost their turn).
 * - `phased`: decays pieces belonging to `oppositeColor(endedTurnColor)` (they survived 1 enemy turn).
 * - `blockedTiles`: decays all sealed squares by 1 turn.
 */
export function tickStatuses(state, endedTurnColor) {
  if (!state || !state.statuses) return state;
  const board = state.board;
  const opponent = oppositeColor(endedTurnColor);

  // 1. Decay frozen pieces owned by endedTurnColor
  const frozen = state.statuses.frozen;
  if (frozen) {
    for (const key of Object.keys(frozen)) {
      const color = findPieceColorById(board, key);
      if (!color) {
        delete frozen[key];
        continue;
      }
      if (color !== endedTurnColor) continue;
      const nextTurns = getStatusTurns(frozen[key]) - 1;
      if (nextTurns <= 0) delete frozen[key];
      else frozen[key] = nextTurns;
    }
  }

  // 2. Decay phased pieces owned by opponent (survived endedTurnColor's turn)
  const phased = state.statuses.phased;
  if (phased) {
    for (const key of Object.keys(phased)) {
      const color = findPieceColorById(board, key);
      if (!color) {
        delete phased[key];
        continue;
      }
      if (color !== opponent) continue;
      const nextTurns = getStatusTurns(phased[key]) - 1;
      if (nextTurns <= 0) delete phased[key];
      else phased[key] = nextTurns;
    }
  }

  // 3. Decay blockedTiles by 1 turn per ply
  const blocked = state.statuses.blockedTiles;
  if (blocked) {
    for (const key of Object.keys(blocked)) {
      const nextTurns = getStatusTurns(blocked[key]) - 1;
      if (nextTurns <= 0) delete blocked[key];
      else blocked[key] = nextTurns;
    }
  }

  // 4. Decay enemy PRISM_PARRY mirrors that survived 1 full enemy turn
  tickPrismMirrors(state, endedTurnColor);

  return state;
}

/**
 * Synchronizes `nextState.rituals` (auras, armed Major Rituals with strict
 * 1-turn Telegraph enforcement, and immediate Tactical Surges).
 * Optionally awards +1 Mana Ritual Disruption bonus when `options.awardDisruption` is true.
 */
export function syncRitualsForTurn(prevState, nextState, options = {}) {
  const { lastMove = null, preserveReadyOnly = false, awardDisruption = false } = options;

  const scan = scanBoardRituals(nextState, lastMove ? { prevState, lastMove } : null);
  const prevArmedList = prevState?.rituals?.armed || [];
  const prevArmedById = new Map();
  for (let i = 0; i < prevArmedList.length; i++) {
    prevArmedById.set(prevArmedList[i].id, prevArmedList[i]);
  }

  const armed = [];
  for (let i = 0; i < scan.armedCandidates.length; i++) {
    const cand = scan.armedCandidates[i];
    const prevMatch = prevArmedById.get(cand.id);
    if (preserveReadyOnly) {
      cand.ready = Boolean(prevMatch && prevMatch.ready);
    } else {
      // Telegraph 1 Giliran:
      // Only READY if the exact formation already existed BEFORE the active player's turn began!
      cand.ready = Boolean(prevMatch) && nextState.turn === cand.color;
    }
    armed.push(cand);
  }

  // Creative deterministic counterplay: Ritual Break (+1 Mana) when a chess move
  // dismantles an opponent's charging/armed Major Ritual!
  const disruptedRituals = [];
  if (awardDisruption && lastMove && prevArmedList.length > 0) {
    const actingColor = lastMove.piece?.color || oppositeColor(nextState.turn);
    const enemyColor = oppositeColor(actingColor);
    const nextIds = new Set(armed.map((r) => r.id));

    for (let i = 0; i < prevArmedList.length; i++) {
      const prevR = prevArmedList[i];
      if (prevR.color === enemyColor && !nextIds.has(prevR.id)) {
        disruptedRituals.push({
          id: prevR.id,
          type: prevR.type,
          color: prevR.color,
          casterSquares: prevR.casterSquares
        });
      }
    }

    if (disruptedRituals.length > 0) {
      nextState.mana[actingColor] = Math.min(MAX_MANA, (nextState.mana[actingColor] || 0) + 1);
    }
  }

  nextState.rituals = {
    auras: scan.auras,
    armed,
    pendingSurges: preserveReadyOnly ? [] : scan.surges
  };

  return { scan, disruptedRituals };
}

/**
 * Sanctuary Pulse (0 Mana castling bonus): pushes enemy pieces within Chebyshev
 * radius 2 of the King's new square away by 1 square if the behind square is empty
 * and unblocked. Processed farthest-first for 100% deterministic chain clearance.
 */
export function applySanctuaryPulse(state, kingSq, moverColor) {
  const { row: kr, col: kc } = idxToSq(kingSq);
  const board = state.board;
  const enemy = oppositeColor(moverColor);
  const candidates = [];

  for (let sq = 0; sq < 64; sq++) {
    if (sq === kingSq) continue;
    const p = board[sq];
    if (!p || p.color !== enemy) continue;
    const { row, col } = idxToSq(sq);
    const dist = Math.max(Math.abs(row - kr), Math.abs(col - kc));
    if (dist <= 2) {
      candidates.push({ sq, row, col, dist, piece: p });
    }
  }

  // Push outer ring (dist 2) before inner ring (dist 1); tie-break by sq index
  candidates.sort((a, b) => (b.dist - a.dist) || (a.sq - b.sq));

  const pushed = [];
  for (let i = 0; i < candidates.length; i++) {
    const item = candidates[i];
    const stepR = Math.sign(item.row - kr);
    const stepC = Math.sign(item.col - kc);
    const nr = item.row + stepR;
    const nc = item.col + stepC;
    if (!inBounds(nr, nc)) continue;

    const destSq = sqToIdx(nr, nc);
    if (board[destSq] !== null || isTileBlocked(state, destSq)) continue;

    // Sovereign Ward safety: never push an enemy King onto an attacked square
    if (item.piece.type === 'k' && isSquareAttacked(state, destSq, moverColor)) {
      continue;
    }

    board[destSq] = item.piece;
    board[item.sq] = null;
    pushed.push({
      pieceId: item.piece.id,
      type: item.piece.type,
      color: item.piece.color,
      from: item.sq,
      to: destSq
    });
  }

  return pushed;
}

/**
 * Full Fase 2 turn pipeline for a normal chess move:
 * 1. Apply chess move (`03-chess-rules.js`).
 * 2. Blood Harvest (if capture, respecting SOUL_TETHER).
 * 3. Decay turn statuses (`tickStatuses`).
 * 4. Sanctuary Pulse (if castling).
 * 5. Re-evaluate game status & sync geometric rituals / telegraph / surges / disruption bonus.
 */
export function processChessMoveTurn(prevState, moveInput) {
  const next = applyMove(prevState, moveInput);
  if (next === prevState) return prevState;

  const lastHist = next.history[next.history.length - 1];
  const actingColor = prevState.turn;
  const resolvedMove = moveInput.piece
    ? moveInput
    : {
        ...moveInput,
        piece: prevState.board[moveInput.from],
        capture: lastHist?.capturedId
          ? { id: lastHist.capturedId, type: lastHist.capturedType, color: oppositeColor(actingColor) }
          : null,
        castle: lastHist?.castle || null,
        isEnPassant: Boolean(lastHist?.isEnPassant)
      };

  // 1. Blood Harvest on capture
  let manaHarvested = 0;
  let tetherBlockedMana = false;
  if (resolvedMove.capture) {
    const baseVal = PIECE_MANA_VALUE[resolvedMove.capture.type] || 0;
    const wasTethered =
      isTetheredInAuras(prevState.rituals?.auras, resolvedMove.capture.id) ||
      isPieceSoulTethered(prevState, resolvedMove.capture.id, resolvedMove.capture.color);
    tetherBlockedMana = wasTethered && baseVal > 0;
    manaHarvested = harvestMana(next, resolvedMove.capture, { prevState });
  }

  // 2. Tick statuses for completed turn
  tickStatuses(next, actingColor);

  // 2b. Passive v2 Aura triggers (BASTION_LINK & ECLIPSE_CROSS)
  const passiveFx = applyPassiveAuraHooksOnMove(prevState, next, resolvedMove);

  // 3. Sanctuary Pulse bonus on castling (0 Mana)
  let sanctuaryPushed = [];
  if (resolvedMove.castle) {
    sanctuaryPushed = applySanctuaryPulse(next, resolvedMove.to, actingColor);
  }

  // 4. Recompute check/checkmate/stalemate after status decay & Sanctuary Pulse
  next.status = getGameStatus(next);
  next.winner = next.status === 'CHECKMATE' ? actingColor : null;

  // 5. Sync rituals, telegraph 1 turn, tactical surges, and disruption bonus
  const { disruptedRituals } = syncRitualsForTurn(prevState, next, {
    lastMove: resolvedMove,
    awardDisruption: true
  });

  next.lastEffect = {
    kind: 'MOVE',
    color: actingColor,
    move: resolvedMove,
    manaHarvested,
    tetherBlockedMana,
    sanctuaryPushed,
    disruptedRituals,
    surges: next.rituals.pendingSurges,
    ...passiveFx
  };

  return next;
}

/**
 * Executes an armed Major Ritual (RAILGUN or VOID_COLLAPSE), replacing the player's
 * normal chess move. Enforces Telegraph 1 Giliran (`ready === true`), Mana cost,
 * Sovereign Ward (King immune), Aegis Wall immunity, and own-King check safety.
 * Returns a new state on success, or the original `state` reference if invalid.
 */
export function executeMajorRitual(state, ritualId, options = {}) {
  if (!state || !ritualId) return state;

  const actingColor = state.turn;
  const armedList = state.rituals?.armed || [];
  const ritual = armedList.find((r) => r.id === ritualId && r.color === actingColor);
  if (!ritual) return state;

  // Law 3: Telegraph 1 Giliran — cannot cast unless armed before turn started
  if (!ritual.ready) return state;

  // Mana check
  if ((state.mana[actingColor] || 0) < ritual.cost) return state;

  const next = cloneState(state);
  const prevAuras = state.rituals?.auras || [];
  const aegisSqs = getAegisSquareSet(prevAuras);

  next.mana[actingColor] -= ritual.cost;
  tickStatuses(next, actingColor);

  const destroyed = [];
  let beamSquares = [];
  let triangleSquares = [];
  let blockedTilesAdded = [];
  let blockedBy = null;
  let blockedSq = -1;
  let notation = '';
  let historyTo = ritual.casterSquares[0];
  let extraEffect = {};

  if (ritual.type === 'RAILGUN') {
    const rays = ritual.rays || [];
    let chosenRay = null;
    if (typeof options.rayIndex === 'number' && rays[options.rayIndex]) {
      chosenRay = rays[options.rayIndex];
    } else if (typeof options.targetSq === 'number' && options.targetSq >= 0) {
      chosenRay = rays.find((r) => r.beamSquares.includes(options.targetSq)) || null;
    } else {
      chosenRay = rays.find((r) => r.hasEnemyTarget) || rays[0] || null;
    }
    if (!chosenRay) return state;

    // Re-trace deterministically against current board & Aegis Wall
    const freshRay = traceRailgunBeam(
      state,
      actingColor,
      chosenRay.originSq,
      chosenRay.dr,
      chosenRay.dc,
      aegisSqs
    );

    if (!freshRay.hasEnemyTarget || freshRay.victims.length === 0) return state;

    // Check PRISM_PARRY 180° Mirror Reflection!
    const reflected = checkPrismParryCounter(
      state, next, actingColor, 'RAILGUN', freshRay.beamSquares, -1, ritual, harvestMana, aegisSqs
    );
    if (reflected) {
      beamSquares = reflected.beamSquares;
      for (let i = 0; i < reflected.destroyed.length; i++) destroyed.push(reflected.destroyed[i]);
      blockedBy = 'PRISM_PARRY';
      blockedSq = reflected.mirrorSq;
      notation = reflected.notation;
      historyTo = reflected.mirrorSq;
      extraEffect = { reflected: true, mirrorSq: reflected.mirrorSq, reflectTargetSq: reflected.reflectTargetSq };
    } else {
      beamSquares = freshRay.beamSquares;
      blockedBy = freshRay.blockedBy;
      blockedSq = freshRay.blockedSq;

      for (let i = 0; i < freshRay.victims.length; i++) {
        const v = freshRay.victims[i];
        const livePiece = next.board[v.sq];
        if (!livePiece) continue;
        if (livePiece.type === 'k' || aegisSqs.has(v.sq)) continue;

        next.board[v.sq] = null;
        if (next.statuses?.frozen) delete next.statuses.frozen[livePiece.id];
        if (next.statuses?.phased) delete next.statuses.phased[livePiece.id];

        const manaGained = harvestMana(next, livePiece, { prevState: state });
        destroyed.push({
          sq: v.sq,
          piece: livePiece,
          role: v.role,
          manaHarvested: manaGained
        });
      }

      if (destroyed.length === 0) return state;
      historyTo = destroyed[0].sq;
      notation = `RAILGUN→${destroyed.map((d) => sqToAlgebraic(d.sq)).join(',')}`;
    }
  } else if (ritual.type === 'VOID_COLLAPSE') {
    const validTargets = ritual.targetSquares || [];
    const chosenSq =
      typeof options.targetSq === 'number' && validTargets.includes(options.targetSq)
        ? options.targetSq
        : validTargets[0];

    if (typeof chosenSq !== 'number' || !validTargets.includes(chosenSq)) return state;

    const victim = next.board[chosenSq];
    if (!victim || victim.color === actingColor) return state;
    if (victim.type === 'k' || aegisSqs.has(chosenSq)) return state;

    triangleSquares = ritual.casterSquares.slice();
    const reflected = checkPrismParryCounter(
      state, next, actingColor, 'VOID_COLLAPSE', [], chosenSq, ritual, harvestMana, aegisSqs
    );
    if (reflected) {
      blockedBy = 'PRISM_PARRY';
      blockedSq = reflected.mirrorSq;
      historyTo = chosenSq;
      notation = reflected.notation;
      extraEffect = { reflected: true, mirrorSq: reflected.mirrorSq, targetSq: chosenSq };
    } else {
      next.board[chosenSq] = null;
      if (next.statuses?.frozen) delete next.statuses.frozen[victim.id];
      if (next.statuses?.phased) delete next.statuses.phased[victim.id];

      const manaGained = harvestMana(next, victim, { prevState: state });
      destroyed.push({
        sq: chosenSq,
        piece: victim,
        role: 'VOID_VICTIM',
        manaHarvested: manaGained
      });

      next.statuses.blockedTiles[chosenSq] = 2;
      blockedTilesAdded = [chosenSq];
      historyTo = chosenSq;
      notation = `VOID@${sqToAlgebraic(chosenSq)}`;
    }
  } else {
    const v2 = executeMajorRitualV2(state, next, ritual, options, aegisSqs, harvestMana);
    if (!v2) return state;
    for (let i = 0; i < v2.destroyed.length; i++) destroyed.push(v2.destroyed[i]);
    blockedTilesAdded = v2.blockedTilesAdded;
    historyTo = v2.historyTo;
    notation = v2.notation;
    extraEffect = v2.extra || {};
  }

  // Legal check guard: casting a Major Ritual may not leave own King in check
  if (isKingInCheck(next, actingColor)) {
    return state;
  }

  // Advance turn (Major Ritual replaces chess move)
  next.enPassantSq = null;
  next.turn = oppositeColor(actingColor);
  if (actingColor === 'b') {
    next.turnNumber += 1;
  }

  next.status = getGameStatus(next);
  next.winner = next.status === 'CHECKMATE' ? actingColor : null;

  next.history.push({
    turnNumber: state.turnNumber,
    color: actingColor,
    from: ritual.casterSquares[0],
    to: historyTo,
    pieceType: ritual.type,
    capturedType: destroyed[0]?.piece?.type || null,
    capturedId: destroyed[0]?.piece?.id || null,
    promotion: null,
    castle: null,
    isEnPassant: false,
    notation
  });

  syncRitualsForTurn(state, next);

  next.lastEffect = {
    kind: 'MAJOR_RITUAL',
    spellType: ritual.type,
    ritualId: ritual.id,
    color: actingColor,
    manaSpent: ritual.cost,
    casterSquares: ritual.casterSquares.slice(),
    beamSquares,
    triangleSquares,
    destroyed,
    blockedTilesAdded,
    blockedBy,
    blockedSq,
    ...extraEffect
  };

  return next;
}

/**
 * Executes a Tactical Surge (CHAIN_LIGHT or PHASE_SHIFT) immediately after a chess
 * move without flipping the turn again.
 * Returns a new state on success, or original `state` if invalid / insufficient Mana.
 */
export function executeTacticalSurge(state, surgeIdOrType, options = {}) {
  if (!state || !surgeIdOrType) return state;

  const surges = state.rituals?.pendingSurges || [];
  const surge = surges.find((s) => s.id === surgeIdOrType || s.type === surgeIdOrType);
  if (!surge) return state;

  const casterColor = surge.color;
  if ((state.mana[casterColor] || 0) < surge.cost) return state;

  const next = cloneState(state);
  next.mana[casterColor] -= surge.cost;

  let targetSq = -1;
  let targetPiece = null;
  let extraSurge = {};

  if (surge.type === 'CHAIN_LIGHT') {
    const targets = surge.targetSquares || [];
    const chosenSq =
      typeof options.targetSq === 'number' && targets.includes(options.targetSq)
        ? options.targetSq
        : targets[0];

    if (typeof chosenSq !== 'number' || !targets.includes(chosenSq)) return state;
    const piece = next.board[chosenSq];
    if (!piece || piece.color === casterColor || piece.type === 'k') return state;

    next.statuses.frozen[piece.id] = 1;
    targetSq = chosenSq;
    targetPiece = piece;
  } else if (surge.type === 'PHASE_SHIFT') {
    const sourcePiece = next.board[surge.sourceSq];
    if (!sourcePiece || sourcePiece.color !== casterColor) return state;

    next.statuses.phased[sourcePiece.id] = 1;
    targetSq = surge.sourceSq;
    targetPiece = sourcePiece;
  } else {
    const resV2 = executeTacticalSurgeV2(state, next, surge, options);
    if (!resV2) return state;
    targetSq = resV2.targetSq;
    targetPiece = resV2.targetPiece;
    extraSurge = resV2.extra || {};
  }

  // Recompute game status (freezing/moving/swapping may affect check/mate)
  next.status = getGameStatus(next);
  next.winner = next.status === 'CHECKMATE' ? casterColor : null;

  // Refresh auras & rituals while preserving current turn's `ready` state and clearing surges
  syncRitualsForTurn(state, next, { preserveReadyOnly: true });

  next.lastEffect = {
    kind: 'TACTICAL_SURGE',
    spellType: surge.type,
    color: casterColor,
    manaSpent: surge.cost,
    sourceSq: surge.sourceSq,
    targetSq,
    targetPiece,
    forkedSquares: surge.forkedSquares ? surge.forkedSquares.slice() : [],
    discoveredHits: surge.discoveredHits ? surge.discoveredHits.slice() : [],
    ...extraSurge
  };

  return next;
}

/**
 * Returns all squares containing friendly pieces of `state.turn` that can legally
 * be sacrificed via Soul Burn (non-King, and removing them does not leave own King in check).
 */
export function getLegalSoulBurnSquares(state) {
  if (!state || !state.board) return [];
  const color = state.turn;
  const squares = [];

  for (let sq = 0; sq < 64; sq++) {
    const p = state.board[sq];
    if (!p || p.color !== color || p.type === 'k') continue;

    const simBoard = state.board.slice();
    simBoard[sq] = null;
    const simState = { board: simBoard, statuses: state.statuses };
    if (!isKingInCheck(simState, color)) {
      squares.push(sq);
    }
  }
  return squares;
}

/**
 * Soul Burn: voluntarily sacrifices 1 own non-King piece (replacing the chess move)
 * to instantly harvest its Mana value (capped at MAX_MANA = 12).
 * Rejected if sacrificing leaves own King in check.
 */
export function executeSoulBurn(state, sq) {
  if (!state || typeof sq !== 'number' || sq < 0 || sq > 63) return state;

  const actingColor = state.turn;
  const piece = state.board[sq];
  if (!piece || piece.color !== actingColor) return state;
  // Sovereign Ward: King can never be sacrificed
  if (piece.type === 'k') return state;

  const next = cloneState(state);
  const sacrificed = next.board[sq];
  next.board[sq] = null;

  if (next.statuses?.frozen) delete next.statuses.frozen[sacrificed.id];
  if (next.statuses?.phased) delete next.statuses.phased[sacrificed.id];

  // Cannot sacrifice a piece if own King remains or becomes in check
  if (isKingInCheck(next, actingColor)) {
    return state;
  }

  const manaGained = harvestMana(next, sacrificed, { prevState: state });
  tickStatuses(next, actingColor);

  next.enPassantSq = null;
  next.turn = oppositeColor(actingColor);
  if (actingColor === 'b') {
    next.turnNumber += 1;
  }

  next.status = getGameStatus(next);
  next.winner = next.status === 'CHECKMATE' ? actingColor : null;

  next.history.push({
    turnNumber: state.turnNumber,
    color: actingColor,
    from: sq,
    to: sq,
    pieceType: 'SOUL_BURN',
    capturedType: sacrificed.type,
    capturedId: sacrificed.id,
    promotion: null,
    castle: null,
    isEnPassant: false,
    notation: `BURN:${sacrificed.type.toUpperCase()}${sqToAlgebraic(sq)}(+${manaGained}M)`
  });

  syncRitualsForTurn(state, next);

  next.lastEffect = {
    kind: 'SOUL_BURN',
    color: actingColor,
    sq,
    piece: sacrificed,
    manaGained,
    newMana: next.mana[actingColor]
  };

  return next;
}
