import { MAX_MANA, PIECE_MANA_VALUE } from '../core/01-config.js';
import { getLegalMoves } from '../core/03-chess-rules.js';
import {
  executeMajorRitual,
  executeSoulBurn,
  executeTacticalSurge,
  getLegalSoulBurnSquares,
  processChessMoveTurn
} from '../core/05-ritual-exec.js';
import {
  AI_PROFILES,
  evaluateState,
  getAiProfile,
  MATERIAL_CP,
  scoreActionForOrdering
} from './40-bot-eval.js';

const INF = 999999;

function nowMs() {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

/**
 * Generates all legal candidate actions for `state.turn`:
 * - Standard chess moves (`MOVE`)
 * - Armed & affordable Major Rituals (`MAJOR_RITUAL`: RAILGUN / VOID_COLLAPSE)
 * - Pruned high-value Soul Burn sacrifices (`SOUL_BURN`, when profile enables it)
 */
export function generateCandidateActions(state, profile, includeSoulBurn = true) {
  const actions = [];
  const color = state.turn;
  const mana = state.mana?.[color] || 0;

  // 1. Armed Major Rituals (Telegraph 1 Giliran enforced via `r.ready`)
  const armed = state.rituals?.armed || [];
  for (let i = 0; i < armed.length; i++) {
    const r = armed[i];
    if (r.color !== color || !r.ready || !r.hasValidTarget || mana < r.cost) continue;

    if (r.type === 'RAILGUN') {
      const rays = r.rays || [];
      for (let ri = 0; ri < rays.length; ri++) {
        if (!rays[ri].hasEnemyTarget) continue;
        let estDamage = 0;
        for (let v = 0; v < rays[ri].victims.length; v++) {
          const vp = rays[ri].victims[v].piece;
          estDamage += vp.color !== color ? (MATERIAL_CP[vp.type] || 100) : -(MATERIAL_CP[vp.type] || 100);
        }
        actions.push({
          kind: 'MAJOR_RITUAL',
          ritualId: r.id,
          spellType: 'RAILGUN',
          rayIndex: ri,
          estDamage
        });
      }
    } else if (r.type === 'VOID_COLLAPSE') {
      const targets = r.targetSquares || [];
      for (let ti = 0; ti < targets.length; ti++) {
        const tsq = targets[ti];
        const tp = state.board[tsq];
        const estDamage = tp ? (MATERIAL_CP[tp.type] || 100) + 65 : 100;
        actions.push({
          kind: 'MAJOR_RITUAL',
          ritualId: r.id,
          spellType: 'VOID_COLLAPSE',
          targetSq: tsq,
          estDamage
        });
      }
    } else if (
      r.type === 'PRISM_PARRY' ||
      r.type === 'OBELISK_SEAL' ||
      r.type === 'GRAVITY_WELL' ||
      r.type === 'BLOOD_CORONATION' ||
      r.type === 'SOLAR_FLARE'
    ) {
      actions.push({
        kind: 'MAJOR_RITUAL',
        ritualId: r.id,
        spellType: r.type,
        targetSq: r.targetSquares?.[0] ?? -1,
        estDamage: r.type === 'BLOOD_CORONATION' || r.type === 'GRAVITY_WELL' ? 240 : 180
      });
    }
  }

  // 2. All legal chess moves
  const moves = getLegalMoves(state);
  for (let i = 0; i < moves.length; i++) {
    actions.push({
      kind: 'MOVE',
      move: moves[i]
    });
  }

  // 3. Tactical Soul Burn (only at root/shallow plies when Mana < 6 & helpful)
  if (includeSoulBurn && profile.allowSoulBurn && mana < 6) {
    const hasPendingRitual = armed.some((r) => r.color === color && r.hasValidTarget && mana < r.cost);
    if (hasPendingRitual || mana < 3) {
      const burnSqs = getLegalSoulBurnSquares(state);
      // Sort cheapest pieces first so bot sacrifices pawns/minors before rooks/queens
      burnSqs.sort((a, b) => {
        const va = PIECE_MANA_VALUE[state.board[a].type] || 0;
        const vb = PIECE_MANA_VALUE[state.board[b].type] || 0;
        return va - vb || a - b;
      });
      const limit = Math.min(3, burnSqs.length);
      for (let i = 0; i < limit; i++) {
        const bsq = burnSqs[i];
        const val = PIECE_MANA_VALUE[state.board[bsq].type] || 0;
        if (val > 0 && mana + val <= MAX_MANA) {
          actions.push({
            kind: 'SOUL_BURN',
            sq: bsq
          });
        }
      }
    }
  }

  return actions;
}

/**
 * Evaluates optional post-move Tactical Surge (CHAIN_LIGHT / PHASE_SHIFT).
 * Returns `{ state, surgeAction }` where `surgeAction` is null if skipping is better.
 */
function resolveBestSurge(afterMoveState, moverColor, profile) {
  const surges = afterMoveState.rituals?.pendingSurges;
  if (!surges || surges.length === 0) {
    return { state: afterMoveState, surgeAction: null };
  }

  const mana = afterMoveState.mana?.[moverColor] || 0;
  const baseEval = evaluateState(afterMoveState, moverColor, profile);
  let bestState = afterMoveState;
  let bestEval = baseEval;
  let bestSurgeAction = null;

  for (let i = 0; i < surges.length; i++) {
    const s = surges[i];
    if (s.color !== moverColor || mana < s.cost) continue;

    if (s.type === 'CHAIN_LIGHT') {
      const targets = s.targetSquares || [];
      for (let t = 0; t < targets.length; t++) {
        const candidate = executeTacticalSurge(afterMoveState, s.id, { targetSq: targets[t] });
        if (candidate === afterMoveState) continue;
        // Freezing a high-value forked enemy gives strong tactical value
        const victimMat = MATERIAL_CP[afterMoveState.board[targets[t]]?.type] || 300;
        const ev = evaluateState(candidate, moverColor, profile) + Math.round(victimMat * 0.25);
        if (ev > bestEval + profile.surgeThreshold) {
          bestEval = ev;
          bestState = candidate;
          bestSurgeAction = {
            surgeId: s.id,
            spellType: 'CHAIN_LIGHT',
            targetSq: targets[t]
          };
        }
      }
    } else if (s.type === 'PHASE_SHIFT') {
      const candidate = executeTacticalSurge(afterMoveState, s.id);
      if (candidate === afterMoveState) continue;
      const srcMat = MATERIAL_CP[afterMoveState.board[s.sourceSq]?.type] || 100;
      const ev = evaluateState(candidate, moverColor, profile) + Math.round(srcMat * 0.20);
      if (ev > bestEval + profile.surgeThreshold) {
        bestEval = ev;
        bestState = candidate;
        bestSurgeAction = {
          surgeId: s.id,
          spellType: 'PHASE_SHIFT',
          targetSq: s.sourceSq
        };
      }
    } else if (s.type === 'SIPHON_LANCE' || s.type === 'QUANTUM_SWAP') {
      const candidate = executeTacticalSurge(afterMoveState, s.id);
      if (candidate === afterMoveState) continue;
      const bonus = s.type === 'SIPHON_LANCE' ? 85 : 35;
      const ev = evaluateState(candidate, moverColor, profile) + bonus;
      if (ev > bestEval + profile.surgeThreshold) {
        bestEval = ev;
        bestState = candidate;
        bestSurgeAction = {
          surgeId: s.id,
          spellType: s.type,
          targetSq: s.targetSquares?.[0] ?? s.sourceSq
        };
      }
    } else if (s.type === 'SHADOW_STEP') {
      const targets = s.targetSquares || [];
      for (let t = 0; t < targets.length; t++) {
        const candidate = executeTacticalSurge(afterMoveState, s.id, { targetSq: targets[t] });
        if (candidate === afterMoveState) continue;
        const ev = evaluateState(candidate, moverColor, profile) + 45;
        if (ev > bestEval + profile.surgeThreshold) {
          bestEval = ev;
          bestState = candidate;
          bestSurgeAction = {
            surgeId: s.id,
            spellType: 'SHADOW_STEP',
            targetSq: targets[t]
          };
        }
      }
    }
  }

  return { state: bestState, surgeAction: bestSurgeAction };
}

function applyAction(state, action, profile) {
  if (action.kind === 'MAJOR_RITUAL') {
    const next = executeMajorRitual(state, action.ritualId, {
      rayIndex: action.rayIndex,
      targetSq: action.targetSq
    });
    return { next, followUpSurge: null };
  }

  if (action.kind === 'SOUL_BURN') {
    const next = executeSoulBurn(state, action.sq);
    return { next, followUpSurge: null };
  }

  const afterMove = processChessMoveTurn(state, action.move);
  if (afterMove === state) return { next: state, followUpSurge: null };

  const { state: finalState, surgeAction } = resolveBestSurge(afterMove, state.turn, profile);
  return { next: finalState, followUpSurge: surgeAction };
}

function isTerminal(state) {
  return (
    state.status === 'CHECKMATE' ||
    state.status === 'STALEMATE' ||
    state.status === 'DRAW'
  );
}

/**
 * Iterative-deepening Minimax + Alpha-Beta Pruning with strict timeout guard.
 * Always returns a verified legal action (or null ONLY if game is already over).
 */
export function chooseBestAction(state, options = {}) {
  if (!state || isTerminal(state)) {
    return {
      action: null,
      followUpSurge: null,
      quip: null,
      stats: { depthReached: 0, nodes: 0, elapsedMs: 0, score: 0 }
    };
  }

  const profile = getAiProfile(options.difficulty || 'arcanist');
  const maxDepth = Math.max(1, options.maxDepth || profile.maxDepth);
  // GUARD: Hard search timeout prevents Worker hangs on mobile WebView
  const timeBudgetMs = Math.max(120, Math.min(2500, options.timeBudgetMs || profile.timeBudgetMs));
  const startTime = nowMs();
  const rootColor = state.turn;

  const ctx = {
    nodes: 0,
    aborted: false,
    deadline: startTime + timeBudgetMs
  };

  function checkTime() {
    // GUARD: Check deadline every 64 nodes for low-overhead strict timeout compliance
    if ((ctx.nodes & 63) === 0 && nowMs() >= ctx.deadline) {
      ctx.aborted = true;
    }
    return ctx.aborted;
  }

  function alphabeta(nodeState, depth, alpha, beta, maximizing, ply) {
    ctx.nodes++;
    if (checkTime()) return 0;

    if (nodeState.status === 'CHECKMATE') {
      // Prefer faster checkmates & delay losing checkmates
      const mateScore = nodeState.winner === rootColor ? (100000 - ply * 50) : (-100000 + ply * 50);
      return mateScore;
    }
    if (nodeState.status === 'STALEMATE' || nodeState.status === 'DRAW') {
      return 0;
    }
    if (depth <= 0) {
      return evaluateState(nodeState, rootColor, profile);
    }

    const actions = generateCandidateActions(nodeState, profile, ply <= 1);
    if (actions.length === 0) {
      return evaluateState(nodeState, rootColor, profile);
    }

    // Move ordering for fast Alpha-Beta cutoffs
    actions.sort(
      (a, b) => scoreActionForOrdering(nodeState, b, profile) - scoreActionForOrdering(nodeState, a, profile)
    );

    if (maximizing) {
      let best = -INF;
      for (let i = 0; i < actions.length; i++) {
        const { next } = applyAction(nodeState, actions[i], profile);
        if (next === nodeState) continue;
        const val = alphabeta(next, depth - 1, alpha, beta, false, ply + 1);
        if (ctx.aborted) return 0;
        if (val > best) best = val;
        if (best > alpha) alpha = best;
        if (beta <= alpha) break;
      }
      return best === -INF ? evaluateState(nodeState, rootColor, profile) : best;
    } else {
      let best = INF;
      for (let i = 0; i < actions.length; i++) {
        const { next } = applyAction(nodeState, actions[i], profile);
        if (next === nodeState) continue;
        const val = alphabeta(next, depth - 1, alpha, beta, true, ply + 1);
        if (ctx.aborted) return 0;
        if (val < best) best = val;
        if (best < beta) beta = best;
        if (beta <= alpha) break;
      }
      return best === INF ? evaluateState(nodeState, rootColor, profile) : best;
    }
  }

  const rootActions = generateCandidateActions(state, profile, true);
  if (rootActions.length === 0) {
    return {
      action: null,
      followUpSurge: null,
      quip: null,
      stats: { depthReached: 0, nodes: 0, elapsedMs: Math.round(nowMs() - startTime), score: 0 }
    };
  }

  // Filter strictly valid root transitions upfront so bot NEVER returns an illegal action
  const validRoot = [];
  for (let i = 0; i < rootActions.length; i++) {
    const act = rootActions[i];
    const { next, followUpSurge } = applyAction(state, act, profile);
    if (next === state) continue;
    validRoot.push({
      action: act,
      next,
      followUpSurge,
      orderScore: scoreActionForOrdering(state, act, profile)
    });
  }

  if (validRoot.length === 0) {
    return {
      action: null,
      followUpSurge: null,
      quip: null,
      stats: { depthReached: 0, nodes: 0, elapsedMs: Math.round(nowMs() - startTime), score: 0 }
    };
  }

  validRoot.sort((a, b) => b.orderScore - a.orderScore);

  // Guaranteed safe fallback before iterative deepening
  let bestEntry = validRoot[0];
  let bestScore = evaluateState(bestEntry.next, rootColor, profile);
  let depthReached = 1;

  // Iterative Deepening: depth 1 -> maxDepth
  for (let depth = 1; depth <= maxDepth; depth++) {
    ctx.aborted = false;
    let iterBest = null;
    let iterBestScore = -INF;
    let alpha = -INF;
    const beta = INF;

    // Search previous iteration's PV move first for maximal pruning
    if (depth > 1 && bestEntry) {
      const idx = validRoot.indexOf(bestEntry);
      if (idx > 0) {
        validRoot.splice(idx, 1);
        validRoot.unshift(bestEntry);
      }
    }

    for (let i = 0; i < validRoot.length; i++) {
      const entry = validRoot[i];
      const val =
        depth === 1
          ? evaluateState(entry.next, rootColor, profile)
          : alphabeta(entry.next, depth - 1, alpha, beta, false, 1);

      if (ctx.aborted && depth > 1) break;

      if (val > iterBestScore) {
        iterBestScore = val;
        iterBest = entry;
      }
      if (iterBestScore > alpha) alpha = iterBestScore;
    }

    if (ctx.aborted && depth > 1) {
      break; // Keep completed depth result cleanly
    }

    if (iterBest) {
      bestEntry = iterBest;
      bestScore = iterBestScore;
      depthReached = depth;
    }

    // Early exit on forced checkmate found
    if (bestScore >= 90000) break;
    if (nowMs() >= ctx.deadline) break;
  }

  // Pick short retro RPG quip when casting a Major Ritual, Surge, or Soul Burn
  let quip = null;
  if (bestEntry.action.kind === 'MAJOR_RITUAL') {
    quip = profile.quips[bestEntry.action.spellType] || null;
  } else if (bestEntry.action.kind === 'SOUL_BURN') {
    quip = profile.quips.SOUL_BURN || null;
  } else if (bestEntry.followUpSurge) {
    quip = profile.quips[bestEntry.followUpSurge.spellType] || null;
  }

  // Strip piece object references from MOVE payload so postMessage stays ultra-clean
  const cleanAction =
    bestEntry.action.kind === 'MOVE'
      ? {
          kind: 'MOVE',
          from: bestEntry.action.move.from,
          to: bestEntry.action.move.to,
          promotion: bestEntry.action.move.promotion || null
        }
      : bestEntry.action;

  return {
    action: cleanAction,
    followUpSurge: bestEntry.followUpSurge,
    quip,
    stats: {
      depthReached,
      nodes: ctx.nodes,
      elapsedMs: Math.round(nowMs() - startTime),
      score: bestScore
    }
  };
}

// GUARD: Web Worker isolation — only attach message handler inside a real Worker scope
// (allows safe direct ES module import inside Node.js tests without DOM/Worker globals)
if (typeof self !== 'undefined' && typeof self.postMessage === 'function' && typeof window === 'undefined') {
  self.onmessage = (event) => {
    const msg = event?.data;
    if (!msg || msg.type !== 'THINK') return;

    try {
      const result = chooseBestAction(msg.state, {
        difficulty: msg.difficulty || 'arcanist',
        timeBudgetMs: msg.timeBudgetMs
      });

      self.postMessage({
        type: 'BEST_ACTION',
        requestId: msg.requestId,
        action: result.action,
        followUpSurge: result.followUpSurge,
        quip: result.quip,
        stats: result.stats
      });
    } catch (err) {
      self.postMessage({
        type: 'ERROR',
        requestId: msg.requestId,
        message: err?.message || 'AI worker error'
      });
    }
  };
}

export { AI_PROFILES };
