import assert from 'node:assert/strict';
import { createInitialState, sqToIdx } from '../www/js/core/02-state.js';
import {
  executeMajorRitual,
  executeTacticalSurge,
  processChessMoveTurn,
  syncRitualsForTurn
} from '../www/js/core/05-ritual-exec.js';

function alg(str) {
  const col = str.charCodeAt(0) - 97;
  const row = 8 - parseInt(str[1], 10);
  return sqToIdx(row, col);
}

function makeCustom(placements, mana = { w: 10, b: 10 }, turn = 'w') {
  const s = createInitialState();
  s.board.fill(null);
  s.turn = turn;
  s.turnNumber = 5;
  s.mana = { w: mana.w ?? 10, b: mana.b ?? 10 };
  s.statuses = { frozen: {}, phased: {}, blockedTiles: {}, prismMirrors: {} };
  s.rituals = { auras: [], armed: [], pendingSurges: [] };

  let uid = 500;
  for (const [sqStr, type, color] of placements) {
    s.board[alg(sqStr)] = { id: `${color}_${type}_${uid++}`, type, color, hasMoved: true };
  }
  syncRitualsForTurn(null, s);
  return s;
}

function armAll(state) {
  for (const r of state.rituals.armed) {
    r.ready = true;
  }
  return state;
}

console.log('Running Fase 6 (10 New Spells v2) Verification Suite...\n');

// 1. BASTION_LINK: Connected Rooks award +2 bonus Mana & freeze captor 1T
{
  const s = makeCustom([
    ['a1', 'k', 'w'], ['h8', 'k', 'b'],
    ['b7', 'r', 'b'], ['f7', 'r', 'b'],
    ['b2', 'q', 'w']
  ], { w: 0, b: 2 }, 'w');
  assert.ok(s.rituals.auras.some((a) => a.type === 'BASTION_LINK' && a.color === 'b'), 'BASTION_LINK detected');
  const next = processChessMoveTurn(s, { from: alg('b2'), to: alg('b7') });
  // Normal Blood Harvest (+5) + Bastion bonus (+2) = +7 -> 2 + 7 = 9 Mana!
  assert.equal(next.mana.b, 9, 'Bastion Link yields +2 bonus Mana on Rook capture');
  assert.ok(next.lastEffect.bastionTriggered, 'lastEffect marks bastionTriggered');
  const whiteQ = next.board[alg('b7')];
  assert.equal(next.statuses.frozen[whiteQ.id], 1, 'Capturing Queen is Frozen for 1 turn');
  console.log('  [PASS] 1. BASTION_LINK grants +2 bonus Mana and freezes captor 1T');
}

// 2. ECLIPSE_CROSS: Intersecting Bishop diagonals drain 1 Mana when enemy lands on focusSq
{
  const s = makeCustom([
    ['a1', 'k', 'w'], ['h8', 'k', 'b'],
    ['b7', 'b', 'b'], ['f7', 'b', 'b'], // Intersect on d5!
    ['d4', 'p', 'w']
  ], { w: 5, b: 2 }, 'w');
  const ecl = s.rituals.auras.find((a) => a.type === 'ECLIPSE_CROSS' && a.color === 'b');
  assert.ok(ecl && ecl.focusSq === alg('d5'), 'ECLIPSE_CROSS detected at d5');
  const next = processChessMoveTurn(s, { from: alg('d4'), to: alg('d5') });
  assert.equal(next.mana.w, 4, 'Mover loses 1 Mana on Eclipse focus');
  assert.equal(next.mana.b, 3, 'Eclipse owner gains 1 Mana');
  console.log('  [PASS] 2. ECLIPSE_CROSS drains 1 Mana when enemy lands on intersecting X-tile');
}

// 3. SIPHON_LANCE: Skewer steals up to 2 Mana from enemy altar & freezes rear piece
{
  const s = makeCustom([
    ['a2', 'k', 'w'], ['e8', 'k', 'b'],
    ['a4', 'r', 'w'], ['e5', 'q', 'b'], ['e7', 'r', 'b']
  ], { w: 4, b: 6 }, 'w');
  const afterMove = processChessMoveTurn(s, { from: alg('a4'), to: alg('e4') });
  const surge = afterMove.rituals.pendingSurges.find((x) => x.type === 'SIPHON_LANCE');
  assert.ok(surge, 'SIPHON_LANCE surge triggered on Rook skewer of Q + R');
  const afterSurge = executeTacticalSurge(afterMove, surge.id);
  // 4 - 2 cost + 2 stolen = 4; Black 6 - 2 = 4
  assert.equal(afterSurge.mana.w, 4, 'White spends 2M and steals 2M back');
  assert.equal(afterSurge.mana.b, 4, 'Black loses 2M directly from altar');
  assert.equal(afterSurge.statuses.frozen[afterSurge.board[alg('e7')].id], 1, 'Rear Rook is Frozen 1T');
  console.log('  [PASS] 3. SIPHON_LANCE steals 2 Mana from enemy altar & freezes rear skewered piece');
}

// 4. SHADOW_STEP: Knight capture unlocks 1-tile orthogonal slip surge
{
  const s = makeCustom([
    ['a1', 'k', 'w'], ['h8', 'k', 'b'],
    ['c3', 'n', 'w'], ['d5', 'p', 'b']
  ], { w: 5, b: 0 }, 'w');
  const afterCap = processChessMoveTurn(s, { from: alg('c3'), to: alg('d5') });
  const surge = afterCap.rituals.pendingSurges.find((x) => x.type === 'SHADOW_STEP');
  assert.ok(surge && surge.targetSquares.includes(alg('d4')), 'SHADOW_STEP offers orthogonal slip d4');
  const afterStep = executeTacticalSurge(afterCap, surge.id, { targetSq: alg('d4') });
  assert.equal(afterStep.board[alg('d5')], null, 'Knight left capture tile');
  assert.equal(afterStep.board[alg('d4')]?.type, 'n', 'Knight slipped safely onto d4');
  assert.equal(afterStep.mana.w, 2, 'Spent 3 Mana for Shadow Step');
  console.log('  [PASS] 4. SHADOW_STEP lets Knight slip 1 empty orthogonal tile after capture');
}

// 5. QUANTUM_SWAP: Landing on exact horizontal mirror swaps both allied pieces
{
  const s = makeCustom([
    ['a1', 'k', 'w'], ['h8', 'k', 'b'],
    ['b6', 'p', 'w'], ['g5', 'q', 'w']
  ], { w: 6, b: 0 }, 'w');
  const afterMove = processChessMoveTurn(s, { from: alg('g5'), to: alg('g6') });
  const surge = afterMove.rituals.pendingSurges.find((x) => x.type === 'QUANTUM_SWAP');
  assert.ok(surge && surge.partnerSq === alg('b6'), 'QUANTUM_SWAP triggered on b6 <-> g6 mirror');
  const afterSwap = executeTacticalSurge(afterMove, surge.id);
  assert.equal(afterSwap.board[alg('b6')]?.type, 'q', 'Queen teleported to b6');
  assert.equal(afterSwap.board[alg('g6')]?.type, 'p', 'Pawn swapped to g6');
  assert.equal(afterSwap.mana.w, 2, 'Spent 4 Mana for Quantum Swap');
  console.log('  [PASS] 5. QUANTUM_SWAP teleports horizontally mirrored allied pieces cleanly');
}

// 6. PRISM_PARRY: Arms 1T Crystal Mirror & reflects enemy RAILGUN 180° back onto its caster!
{
  const s = armAll(makeCustom([
    ['a1', 'k', 'w'], ['g8', 'k', 'b'],
    ['d4', 'b', 'w'], ['f4', 'n', 'w'], // V chevron focusing on e5!
    ['e8', 'r', 'b'], ['e7', 'r', 'b'], // Black Railgun aimed down file e!
    ['e2', 'q', 'w']
  ], { w: 6, b: 6 }, 'w'));
  const prism = s.rituals.armed.find((r) => r.type === 'PRISM_PARRY' && r.focusSq === alg('e5'));
  assert.ok(prism, 'PRISM_PARRY chevron detected at e5');
  const afterPrism = executeMajorRitual(s, prism.id);
  assert.ok(afterPrism.statuses.prismMirrors[alg('e5')], 'Prism Mirror active at e5');
  // Now it is Black's turn and Black's Railgun is already armed (survived turn)
  const blackRail = afterPrism.rituals.armed.find((r) => r.type === 'RAILGUN' && r.color === 'b');
  assert.ok(blackRail && blackRail.ready, 'Black Railgun ready');
  const afterParry = executeMajorRitual(afterPrism, blackRail.id);
  assert.equal(afterParry.lastEffect.reflected, true, 'Railgun was REFLECTED 180°!');
  assert.equal(afterParry.board[alg('e7')], null, 'Black front battery Rook destroyed by own reflected beam!');
  assert.equal(afterParry.board[alg('e2')]?.type, 'q', 'White Queen completely saved by Prism Parry!');
  console.log('  [PASS] 6. PRISM_PARRY reflects enemy RAILGUN 180° destroying firing battery Rook');
}

// 7. OBELISK_SEAL: Raises 2 Stone Obelisks (blockedTiles=3) between 2 aligned allies
{
  const s = armAll(makeCustom([
    ['a1', 'k', 'w'], ['h8', 'k', 'b'],
    ['b4', 'r', 'w'], ['e4', 'b', 'w']
  ], { w: 6, b: 0 }, 'w'));
  const ob = s.rituals.armed.find((r) => r.type === 'OBELISK_SEAL');
  assert.ok(ob, 'OBELISK_SEAL detected flanking c4 & d4');
  const next = executeMajorRitual(s, ob.id);
  assert.equal(next.statuses.blockedTiles[alg('c4')], 3, 'c4 sealed 3T');
  assert.equal(next.statuses.blockedTiles[alg('d4')], 3, 'd4 sealed 3T');
  assert.equal(next.mana.w, 2, 'Spent 4 Mana for Obelisk Seal');
  console.log('  [PASS] 7. OBELISK_SEAL raises 2 stone pillars sealing tiles for 3 turns');
}

// 8. GRAVITY_WELL: Pulls 5x5 pieces inward, crushes into blockedTiles, respects Sovereign Ward
{
  const s = armAll(makeCustom([
    ['a1', 'k', 'w'], ['d6', 'k', 'b'],
    ['d2', 'r', 'w'], ['b4', 'b', 'w'], ['f4', 'n', 'w'], // 3 cardinal dist-2 anchors around d4!
    ['e5', 'q', 'b'], ['c5', 'r', 'b']
  ], { w: 8, b: 0 }, 'w'));
  // Put a Void crater on d4? No, center must be empty; put crater at c4 so c5->d4 and e5->d4 collide!
  const gw = s.rituals.armed.find((r) => r.type === 'GRAVITY_WELL' && r.centerSq === alg('d4'));
  assert.ok(gw, 'GRAVITY_WELL detected centered at d4');
  const next = executeMajorRitual(s, gw.id);
  // First closest piece pulls onto d4, second colliding piece gets crushed!
  assert.ok(next.lastEffect.destroyed.length >= 1, 'Colliding pulled piece crushed');
  // Sovereign Ward: Black King must still be alive on board!
  const blackKingAlive = next.board.some((p) => p && p.color === 'b' && p.type === 'k');
  assert.ok(blackKingAlive, 'Sovereign Ward keeps Black King alive');
  console.log('  [PASS] 8. GRAVITY_WELL pulls 5×5 pieces, crushes collisions & upholds Sovereign Ward');
}

// 9. BLOOD_CORONATION: Sacrifices 2 wing pawns, evolves apex to B/N & freezes 3×3 enemies
{
  const s = armAll(makeCustom([
    ['a1', 'k', 'w'], ['h8', 'k', 'b'],
    ['d5', 'p', 'w'], ['c4', 'p', 'w'], ['e4', 'p', 'w'], // Wedge apex on d5 (row=3,col=3 -> light sq -> Bishop!)
    ['d6', 'r', 'b']
  ], { w: 7, b: 0 }, 'w'));
  const bc = s.rituals.armed.find((r) => r.type === 'BLOOD_CORONATION');
  assert.ok(bc && bc.evolveType === 'b', 'BLOOD_CORONATION detected (light square -> Bishop)');
  const next = executeMajorRitual(s, bc.id);
  assert.equal(next.board[alg('c4')], null, 'Left wing pawn sacrificed');
  assert.equal(next.board[alg('e4')], null, 'Right wing pawn sacrificed');
  assert.equal(next.board[alg('d5')]?.type, 'b', 'Apex pawn evolved into Bishop!');
  assert.equal(next.statuses.frozen[next.board[alg('d6')].id], 1, 'Adjacent enemy Rook frozen 1T');
  console.log('  [PASS] 9. BLOOD_CORONATION sacrifices wings, evolves apex & freezes 3×3 enemies');
}

// 10. SOLAR_FLARE: Royal Court clears blocked tiles, cleanses ally freeze & pushes enemies
{
  const s = makeCustom([
    ['g1', 'k', 'w'], ['f1', 'r', 'w'], ['h2', 'b', 'w'], ['e2', 'n', 'w'],
    ['h8', 'k', 'b'], ['e3', 'r', 'b']
  ], { w: 8, b: 0 }, 'w');
  s.statuses.blockedTiles[alg('f2')] = 2;
  s.statuses.frozen[s.board[alg('e2')].id] = 1;
  syncRitualsForTurn(null, s);
  armAll(s);
  const sf = s.rituals.armed.find((r) => r.type === 'SOLAR_FLARE');
  assert.ok(sf, 'SOLAR_FLARE Royal Court detected around g1');
  const next = executeMajorRitual(s, sf.id);
  assert.equal(next.statuses.blockedTiles[alg('f2')], undefined, 'Blocked tile f2 cleansed!');
  assert.equal(next.statuses.frozen[next.board[alg('e2')].id], undefined, 'Ally Knight freeze cleansed!');
  assert.equal(next.board[alg('d4')]?.type, 'r', 'Enemy Rook on e3 pushed outward to d4!');
  assert.equal(next.mana.w, 2, 'Spent 6 Mana for Solar Flare');
  console.log('  [PASS] 10. SOLAR_FLARE clears blocked tiles, cleanses ally freeze & pushes enemies');
}

console.log('\nALL 10 FASE 6 NEW SPELL TESTS PASSED!');
