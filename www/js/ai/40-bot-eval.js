import { PIECE_MANA_VALUE } from '../core/01-config.js';
import {
  isPieceFrozen,
  isPiecePhased,
  oppositeColor
} from '../core/03-chess-rules.js';
import { scanBoardRituals } from '../core/04-ritual-detect.js';

export const MATERIAL_CP = Object.freeze({
  p: 100,
  n: 320,
  b: 335,
  r: 500,
  q: 900,
  k: 0
});

// Compact Piece-Square Tables (White orientation: index 0 = a8, 63 = h1)
const PST_PAWN = [
   0,  0,  0,  0,  0,  0,  0,  0,
  45, 45, 45, 50, 50, 45, 45, 45,
  12, 14, 20, 28, 28, 20, 14, 12,
   6,  6, 12, 24, 24, 12,  6,  6,
   0,  2,  6, 20, 20,  6,  2,  0,
   4, -4, -6,  2,  2, -6, -4,  4,
   4,  8,  8,-18,-18,  8,  8,  4,
   0,  0,  0,  0,  0,  0,  0,  0
];

const PST_KNIGHT = [
 -40,-30,-20,-20,-20,-20,-30,-40,
 -30,-12,  0,  4,  4,  0,-12,-30,
 -20,  4, 14, 18, 18, 14,  4,-20,
 -20,  6, 18, 24, 24, 18,  6,-20,
 -20,  4, 18, 24, 24, 18,  4,-20,
 -20,  6, 14, 18, 18, 14,  6,-20,
 -30,-12,  0,  4,  4,  0,-12,-30,
 -40,-30,-20,-20,-20,-20,-30,-40
];

const PST_BISHOP = [
 -18,-10,-10,-10,-10,-10,-10,-18,
 -10,  2,  0,  0,  0,  0,  2,-10,
 -10,  4,  8, 12, 12,  8,  4,-10,
 -10,  6, 10, 14, 14, 10,  6,-10,
 -10,  4, 12, 14, 14, 12,  4,-10,
 -10, 10, 10, 10, 10, 10, 10,-10,
 -10,  6,  0,  0,  0,  0,  6,-10,
 -18,-10,-10,-10,-10,-10,-10,-18
];

const PST_ROOK = [
   0,  0,  4,  6,  6,  4,  0,  0,
   6, 12, 12, 12, 12, 12, 12,  6,
  -4,  0,  0,  0,  0,  0,  0, -4,
  -4,  0,  0,  0,  0,  0,  0, -4,
  -4,  0,  0,  0,  0,  0,  0, -4,
  -4,  0,  0,  0,  0,  0,  0, -4,
  -4,  0,  0,  0,  0,  0,  0, -4,
   0,  0,  4, 10, 10,  4,  0,  0
];

const PST_QUEEN = [
 -18,-10,-10, -4, -4,-10,-10,-18,
 -10,  0,  0,  0,  0,  0,  0,-10,
 -10,  0,  6,  6,  6,  6,  0,-10,
  -4,  0,  6,  8,  8,  6,  0, -4,
   0,  0,  6,  8,  8,  6,  0, -4,
 -10,  4,  6,  6,  6,  6,  0,-10,
 -10,  0,  4,  0,  0,  0,  0,-10,
 -18,-10,-10, -4, -4,-10,-10,-18
];

const PST_KING = [
 -30,-40,-40,-50,-50,-40,-40,-30,
 -30,-40,-40,-50,-50,-40,-40,-30,
 -30,-40,-40,-50,-50,-40,-40,-30,
 -30,-40,-40,-50,-50,-40,-40,-30,
 -20,-30,-30,-40,-40,-30,-30,-20,
 -10,-20,-20,-20,-20,-20,-20,-10,
  16, 18,  0,  0,  0,  0, 18, 16,
  18, 28, 12,  0,  0, 12, 28, 18
];

const PST_MAP = {
  p: PST_PAWN,
  n: PST_KNIGHT,
  b: PST_BISHOP,
  r: PST_ROOK,
  q: PST_QUEEN,
  k: PST_KING
};

// Personality & difficulty profiles (100% deterministic — Zero RNG)
export const AI_PROFILES = Object.freeze({
  novice: Object.freeze({
    id: 'novice',
    label: 'PEMULA',
    desc: 'SANTAI • MUDAH TERPANCING JEBAKAN',
    maxDepth: 2,
    timeBudgetMs: 600,
    manaValue: 12,
    manaThresholdBonus: 12,
    ritualWeight: 0.65,
    aegisWeight: 0.65,
    tetherBonusPerMana: 10,
    allowSoulBurn: false,
    surgeThreshold: 70,
    quips: Object.freeze({
      RAILGUN: 'PEMULA: WIH! TEMBAK LASER!',
      VOID_COLLAPSE: 'PEMULA: ASYIK, SEGITIGA UNGU!',
      CHAIN_LIGHT: 'PEMULA: ZZZAP! DIAM DI SITU!',
      PHASE_SHIFT: 'PEMULA: GAK BISA KENA AKU!',
      SIPHON_LANCE: 'PEMULA: PINJAM MANA-NYA YA!',
      SHADOW_STEP: 'PEMULA: KABUR DULU AH!',
      QUANTUM_SWAP: 'PEMULA: TUKAR TEMPAT!',
      PRISM_PARRY: 'PEMULA: PASANG CERMIN!',
      OBELISK_SEAL: 'PEMULA: TUTUP JALANNYA!',
      GRAVITY_WELL: 'PEMULA: SINI SEMUA KUMPUL!',
      BLOOD_CORONATION: 'PEMULA: PIONKU NAIK PANGKAT!',
      SOLAR_FLARE: 'PEMULA: SILAU MEN!',
      SOUL_BURN: 'PEMULA: BUTUH MANA TAMBAHAN!'
    })
  }),
  arcanist: Object.freeze({
    id: 'arcanist',
    label: 'PENYIHIR',
    desc: 'SEIMBANG • WASPADA TERHADAP RITUAL',
    maxDepth: 3,
    timeBudgetMs: 900,
    manaValue: 20,
    manaThresholdBonus: 25,
    ritualWeight: 1.0,
    aegisWeight: 1.0,
    tetherBonusPerMana: 24,
    allowSoulBurn: true,
    surgeThreshold: 25,
    quips: Object.freeze({
      RAILGUN: 'PENYIHIR: BARISAN TERKUNCI — TEMBAK!',
      VOID_COLLAPSE: 'PENYIHIR: TERSEGEL DALAM KEHAMPAAN!',
      CHAIN_LIGHT: 'PENYIHIR: GARPU PETIR — BEKUKAN!',
      PHASE_SHIFT: 'PENYIHIR: MENEMBUS DIMENSI BAYANGAN!',
      SIPHON_LANCE: 'PENYIHIR: MANA-MU KINI MILIKKU!',
      SHADOW_STEP: 'PENYIHIR: SERANG LALU MENGHILANG!',
      QUANTUM_SWAP: 'PENYIHIR: PERTUKARAN CERMIN!',
      PRISM_PARRY: 'PENYIHIR: CERMIN PRISMA TERPASANG!',
      OBELISK_SEAL: 'PENYIHIR: BANGKITLAH TEMBOK OBELISK!',
      GRAVITY_WELL: 'PENYIHIR: PUSARAN GRAVITASI AKTIF!',
      BLOOD_CORONATION: 'PENYIHIR: PENGORBANAN BERBUAH KUASA!',
      SOLAR_FLARE: 'PENYIHIR: CAHAYA SURYA MEMBERSIHKAN PAPAN!',
      SOUL_BURN: 'PENYIHIR: PENGORBANAN YANG TERHITUNG.'
    })
  }),
  archmage: Object.freeze({
    id: 'archmage',
    label: 'MAHASIHIR',
    desc: 'KEJAM • AHLI PIN & KOMBO RITUAL',
    maxDepth: 4,
    timeBudgetMs: 1150,
    manaValue: 26,
    manaThresholdBonus: 35,
    ritualWeight: 1.3,
    aegisWeight: 1.25,
    tetherBonusPerMana: 42,
    allowSoulBurn: true,
    surgeThreshold: 10,
    quips: Object.freeze({
      RAILGUN: 'MAHASIHIR: FORMASI SEMPURNA — HANCURKAN!',
      VOID_COLLAPSE: 'MAHASIHIR: SEGITIGA MENELAN MANGSANYA!',
      CHAIN_LIGHT: 'MAHASIHIR: TERBELENGGU ES ABADI!',
      PHASE_SHIFT: 'MAHASIHIR: TAK TERSENTUH BESI FANA!',
      SIPHON_LANCE: 'MAHASIHIR: KUKURAS SELURUH ENERGI-MU!',
      SHADOW_STEP: 'MAHASIHIR: BAYANGAN TAK PERNAH TERKEJAR.',
      QUANTUM_SWAP: 'MAHASIHIR: RUANG TUNDUK PADA KEHENDAKKU!',
      PRISM_PARRY: 'MAHASIHIR: COBA SAJA TEMBAK SEKARANG.',
      OBELISK_SEAL: 'MAHASIHIR: TERKURUNG DALAM LABIRIN BATU!',
      GRAVITY_WELL: 'MAHASIHIR: TAK ADA YANG LOLOS DARI PUSARAN!',
      BLOOD_CORONATION: 'MAHASIHIR: DARAH PION MELAHIRKAN KSATRIA!',
      SOLAR_FLARE: 'MAHASIHIR: MURKA SURYA MENGHAPUS PERTAHANANMU!',
      SOUL_BURN: 'MAHASIHIR: RAGA JADI MANA. SKAKMAT MENDEKAT.'
    })
  })
});

export function getAiProfile(level = 'arcanist') {
  return AI_PROFILES[level] || AI_PROFILES.arcanist;
}

function mirrorSq(sq) {
  const row = (sq / 8) | 0;
  const col = sq % 8;
  return (7 - row) * 8 + col;
}

function estimateRitualPotential(state, ritual) {
  const board = state.board;
  if (ritual.type === 'RAILGUN') {
    let best = 0;
    const rays = ritual.rays || [];
    for (let i = 0; i < rays.length; i++) {
      const ray = rays[i];
      if (!ray.hasEnemyTarget) continue;
      let rayScore = 0;
      const victims = ray.victims || [];
      for (let j = 0; j < victims.length; j++) {
        const v = victims[j];
        const mat = MATERIAL_CP[v.piece.type] || 100;
        if (v.piece.color !== ritual.color) {
          rayScore += mat;
        } else {
          // Friendly blocker sacrificed reduces net gain
          rayScore -= Math.round(mat * 0.7);
        }
      }
      if (rayScore > best) best = rayScore;
    }
    return best;
  }

  if (ritual.type === 'VOID_COLLAPSE') {
    let best = 0;
    const targets = ritual.targetSquares || [];
    for (let i = 0; i < targets.length; i++) {
      const p = board[targets[i]];
      if (p && p.color !== ritual.color) {
        const mat = (MATERIAL_CP[p.type] || 100) + 65; // +65 for 2-turn blockedTiles seal
        if (mat > best) best = mat;
      }
    }
    return best;
  }

  if (ritual.type === 'BLOOD_CORONATION') return 210; // Evolve pawn -> B/N + 3x3 Frost!
  if (ritual.type === 'GRAVITY_WELL') return 260;
  if (ritual.type === 'SOLAR_FLARE') return 240;
  if (ritual.type === 'OBELISK_SEAL') return 145;
  if (ritual.type === 'PRISM_PARRY') return 125;

  return 0;
}

/**
 * Evaluates `state` from `perspectiveColor`'s point of view in centipawns.
 * Combines:
 * 1. Material + Piece-Square Tables + Frozen/Phased status adjustments
 * 2. Gambit Mana value & spell threshold readiness (4M Railgun / 6M Void)
 * 3. Major Ritual threats & armed bonuses (Railgun / Void Collapse)
 * 4. Passive Auras: AEGIS_WALL defense & SOUL_TETHER Mana-denial pin bonus
 */
export function evaluateState(state, perspectiveColor = state.turn, profileInput = 'arcanist') {
  if (!state || !state.board) return 0;

  // 1. Terminal checkmate / draw scores
  if (state.status === 'CHECKMATE') {
    return state.winner === perspectiveColor ? 100000 : -100000;
  }
  if (state.status === 'STALEMATE' || state.status === 'DRAW') {
    return 0;
  }

  const profile = typeof profileInput === 'string' ? getAiProfile(profileInput) : profileInput;
  const board = state.board;
  let score = 0;

  // 2. Material + Piece-Square Tables + Piece Statuses
  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (!p) continue;
    const sign = p.color === perspectiveColor ? 1 : -1;
    const pstIdx = p.color === 'w' ? sq : mirrorSq(sq);
    const pst = PST_MAP[p.type];
    let val = (MATERIAL_CP[p.type] || 0) + (pst ? pst[pstIdx] : 0);

    if (isPieceFrozen(state, p, sq)) val -= 35 + Math.round((MATERIAL_CP[p.type] || 100) * 0.14);
    if (isPiecePhased(state, p, sq)) val += 35 + Math.round((MATERIAL_CP[p.type] || 100) * 0.10);

    score += sign * val;
  }

  // 3. Gambit Mana Valuation (including 4M Railgun & 6M Void Collapse thresholds)
  const myMana = state.mana?.[perspectiveColor] || 0;
  const oppColor = oppositeColor(perspectiveColor);
  const oppMana = state.mana?.[oppColor] || 0;

  let myManaScore = myMana * profile.manaValue;
  let oppManaScore = oppMana * profile.manaValue;
  if (myMana >= 4) myManaScore += profile.manaThresholdBonus;
  if (myMana >= 6) myManaScore += profile.manaThresholdBonus;
  if (oppMana >= 4) oppManaScore += profile.manaThresholdBonus;
  if (oppMana >= 6) oppManaScore += profile.manaThresholdBonus;

  score += myManaScore - oppManaScore;

  // 4. Geometric Rituals & Auras (use state.rituals if synced, else live scan)
  const rituals =
    state.rituals && (state.rituals.auras.length > 0 || state.rituals.armed.length > 0)
      ? state.rituals
      : scanBoardRituals(state);

  const armedList = rituals.armed || rituals.armedCandidates || [];
  const auras = rituals.auras || [];

  let oppHasActiveRitual = false;
  let myHasActiveRitual = false;

  // 4a. Major Ritual Armed & Charging evaluation
  for (let i = 0; i < armedList.length; i++) {
    const r = armedList[i];
    if (!r.hasValidTarget) continue;

    const sign = r.color === perspectiveColor ? 1 : -1;
    if (r.color === oppColor) oppHasActiveRitual = true;
    else myHasActiveRitual = true;

    const casterMana = state.mana?.[r.color] || 0;
    const canAfford = casterMana >= r.cost;
    const nearMana = casterMana >= r.cost - 2;
    const dmg = estimateRitualPotential(state, r);

    let rScore = 0;
    const isOwn = r.color === perspectiveColor;
    if (isOwn) {
      // Offensive ritual setup bonus kept strictly below realized destruction gain
      // so the bot always fires an armed ritual instead of hoarding it!
      if (r.ready && canAfford) {
        rScore = Math.round(dmg * 0.32 + 65);
      } else if (canAfford) {
        rScore = Math.round(dmg * 0.24 + 45);
      } else if (nearMana) {
        rScore = Math.round(dmg * 0.14 + 28);
      } else {
        rScore = 24;
      }
    } else {
      // Defensive urgency: opponent's armed or charging ritual is a high-priority threat!
      if (r.ready && canAfford) {
        rScore = Math.round(dmg * 0.85 + 140);
      } else if (canAfford) {
        rScore = Math.round(dmg * 0.68 + 110);
      } else if (nearMana) {
        rScore = Math.round(dmg * 0.28 + 48);
      } else {
        rScore = 28;
      }
    }

    score += sign * Math.round(rScore * profile.ritualWeight);
  }

  // 4b. Passive Auras: AEGIS_WALL, SOUL_TETHER, BASTION_LINK, ECLIPSE_CROSS
  for (let i = 0; i < auras.length; i++) {
    const aura = auras[i];

    if (aura.type === 'AEGIS_WALL') {
      const sign = aura.color === perspectiveColor ? 1 : -1;
      const enemyThreat = aura.color === perspectiveColor ? oppHasActiveRitual : myHasActiveRitual;
      const wallVal = 50 + aura.squares.length * 16 + (enemyThreat ? 95 : 0);
      score += sign * Math.round(wallVal * profile.aegisWeight);
    } else if (aura.type === 'BASTION_LINK') {
      const sign = aura.color === perspectiveColor ? 1 : -1;
      score += sign * 48;
    } else if (aura.type === 'ECLIPSE_CROSS') {
      const sign = aura.color === perspectiveColor ? 1 : -1;
      score += sign * 38;
    } else if (aura.type === 'SOUL_TETHER') {
      // Pinned piece loses ritual participation & yields 0 Mana when captured!
      // Therefore, opponent's SOUL_TETHER is GOOD for perspectiveColor, own SOUL_TETHER is BAD.
      const pinnedPiece = board[aura.squares[0]];
      if (pinnedPiece) {
        const manaVal = PIECE_MANA_VALUE[pinnedPiece.type] || 1;
        const tetherScore = 32 + manaVal * profile.tetherBonusPerMana;
        const sign = aura.color === perspectiveColor ? -1 : 1;
        score += sign * tetherScore;
      }
    }
  }

  // 5. Check pressure bonus
  if (state.status === 'CHECK') {
    score += state.turn === perspectiveColor ? -35 : 35;
  }

  return Math.round(score);
}

/**
 * Fast action heuristic for Alpha-Beta move ordering (higher = searched first).
 */
export function scoreActionForOrdering(state, action, profile) {
  if (action.kind === 'MAJOR_RITUAL') {
    return 1200 + (action.estDamage || 300);
  }

  if (action.kind === 'SOUL_BURN') {
    // Only prioritize Soul Burn behind captures/rituals
    return -50;
  }

  // Standard chess MOVE
  const move = action.move;
  let order = 0;

  if (move.promotion) {
    order += 750 + (MATERIAL_CP[move.promotion] || 0);
  }

  if (move.capture) {
    const victimMat = MATERIAL_CP[move.capture.type] || 100;
    const attackerMat = MATERIAL_CP[move.piece.type] || 100;
    order += 350 + victimMat * 2 - (attackerMat >> 2);

    // Archmage/Arcanist strongly prioritize capturing SOUL_TETHERed pieces (0 Mana to enemy!)
    const auras = state.rituals?.auras;
    if (auras) {
      for (let i = 0; i < auras.length; i++) {
        if (auras[i].type === 'SOUL_TETHER' && auras[i].pieceId === move.capture.id) {
          order += 160 + (profile.tetherBonusPerMana || 20);
          break;
        }
      }
    }
  }

  if (move.castle) {
    order += 180;
  }

  // Slight central preference for quiet moves
  const toRow = (move.to / 8) | 0;
  const toCol = move.to % 8;
  const centerDist = Math.abs(toRow - 3.5) + Math.abs(toCol - 3.5);
  order += Math.round((7 - centerDist) * 4);

  return order;
}
