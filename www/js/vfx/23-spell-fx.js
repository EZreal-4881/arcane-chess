import { on } from '../core/06-event-bus.js';
import { triggerFlash, triggerHitstop, triggerShake } from '../render/10-pixel-canvas.js';
import { drawPixelCircle, sqCenterX, sqCenterY } from './20-pixel-draw.js';
import { spawnBurst, spawnFloatingText, spawnPixelDissolve } from './21-particle-pool.js';
import { RAILGUN_DURATION, renderRailgunFx, updateRailgunFx } from './spells/railgun-fx.js';
import {
  CHAIN_LIGHT_DURATION,
  PHASE_SHIFT_DURATION,
  renderChainLightFx,
  renderPhaseShiftFx,
  renderSanctuaryPulseFx,
  renderSoulBurnFx,
  SANCTUARY_PULSE_DURATION,
  SOUL_BURN_DURATION,
  updateChainLightFx,
  updatePhaseShiftFx,
  updateSanctuaryPulseFx,
  updateSoulBurnFx
} from './spells/surge-and-pulse-fx.js';
import { renderVoidCollapseFx, updateVoidCollapseFx, VOID_DURATION } from './spells/void-collapse-fx.js';
import {
  BASTION_TRIGGER_DURATION,
  BLOOD_CORONATION_DURATION,
  ECLIPSE_DRAIN_DURATION,
  GRAVITY_WELL_DURATION,
  OBELISK_SEAL_DURATION,
  PRISM_PARRY_DURATION,
  QUANTUM_SWAP_DURATION,
  renderBastionTriggerFx,
  renderBloodCoronationFx,
  renderEclipseDrainFx,
  renderGravityWellFx,
  renderObeliskSealFx,
  renderPrismParryFx,
  renderQuantumSwapFx,
  renderShadowStepFx,
  renderSiphonLanceFx,
  renderSolarFlareFx,
  SHADOW_STEP_DURATION,
  SIPHON_LANCE_DURATION,
  SOLAR_FLARE_DURATION,
  updateBastionTriggerFx,
  updateBloodCoronationFx,
  updateEclipseDrainFx,
  updateGravityWellFx,
  updateObeliskSealFx,
  updatePrismParryFx,
  updateQuantumSwapFx,
  updateShadowStepFx,
  updateSiphonLanceFx,
  updateSolarFlareFx
} from './spells/v2-spells-fx.js';

export const SPELL_POOL_SIZE = 16;

const CHECKMATE_DURATION = 1.25;

function updateCheckmateFx(slot) {
  // Fires right after the 2-Bit Noir Kill-Cam anatomy reveal (~0.48s)
  if (!slot.impactFired && slot.elapsed >= 0.48) {
    slot.impactFired = 1;
    triggerHitstop(4);
    triggerShake(4.5, 0.34);
    triggerFlash('#fde047', 3);
    if (slot.sourceSq >= 0) {
      const kx = sqCenterX(slot.sourceSq);
      const ky = sqCenterY(slot.sourceSq);
      // Dramatic golden crown shatter + crimson burst
      spawnBurst(kx, ky - 4, 34, '#fde047', 88, 0.58, 1, 90);
      spawnBurst(kx, ky, 24, '#ff2e55', 74, 0.48, 1, 0);
      spawnPixelDissolve(slot.sourceSq, 'k', slot.color, 0, 0, false);
      spawnFloatingText(kx, ky - 14, 'SKAKMAT!', '#fde047', 1.2);
    }
  }
}

function renderCheckmateFx(ctx, slot) {
  if (slot.sourceSq < 0 || slot.elapsed < 0.48) return;
  const kx = sqCenterX(slot.sourceSq);
  const ky = sqCenterY(slot.sourceSq);
  const p = Math.min(1, (slot.elapsed - 0.48) / (CHECKMATE_DURATION - 0.48));
  const inv = 1 - p;
  const ease = 1 - inv * inv;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  drawPixelCircle(ctx, kx, ky, Math.round(4 + ease * 58), '#fde047', false);
  if (p < 0.72) {
    drawPixelCircle(ctx, kx, ky, Math.round(2 + ease * 36), '#ff4d79', false);
  }
  if (p < 0.35) {
    drawPixelCircle(ctx, kx, ky, Math.round(8 * (1 - p * 2.5)), '#ffffff', true);
  }
  ctx.restore();
}

const SPELL_REGISTRY = {
  RAILGUN:          { duration: RAILGUN_DURATION,          update: updateRailgunFx,          render: renderRailgunFx },
  VOID_COLLAPSE:    { duration: VOID_DURATION,             update: updateVoidCollapseFx,     render: renderVoidCollapseFx },
  CHAIN_LIGHT:      { duration: CHAIN_LIGHT_DURATION,      update: updateChainLightFx,       render: renderChainLightFx },
  PHASE_SHIFT:      { duration: PHASE_SHIFT_DURATION,      update: updatePhaseShiftFx,       render: renderPhaseShiftFx },
  SANCTUARY_PULSE:  { duration: SANCTUARY_PULSE_DURATION,  update: updateSanctuaryPulseFx,   render: renderSanctuaryPulseFx },
  SOUL_BURN:        { duration: SOUL_BURN_DURATION,        update: updateSoulBurnFx,         render: renderSoulBurnFx },
  BASTION_TRIGGER:  { duration: BASTION_TRIGGER_DURATION,  update: updateBastionTriggerFx,   render: renderBastionTriggerFx },
  ECLIPSE_DRAIN:    { duration: ECLIPSE_DRAIN_DURATION,    update: updateEclipseDrainFx,     render: renderEclipseDrainFx },
  SIPHON_LANCE:     { duration: SIPHON_LANCE_DURATION,     update: updateSiphonLanceFx,      render: renderSiphonLanceFx },
  SHADOW_STEP:      { duration: SHADOW_STEP_DURATION,      update: updateShadowStepFx,       render: renderShadowStepFx },
  QUANTUM_SWAP:     { duration: QUANTUM_SWAP_DURATION,     update: updateQuantumSwapFx,      render: renderQuantumSwapFx },
  PRISM_PARRY:      { duration: PRISM_PARRY_DURATION,      update: updatePrismParryFx,       render: renderPrismParryFx },
  OBELISK_SEAL:     { duration: OBELISK_SEAL_DURATION,     update: updateObeliskSealFx,      render: renderObeliskSealFx },
  GRAVITY_WELL:     { duration: GRAVITY_WELL_DURATION,     update: updateGravityWellFx,      render: renderGravityWellFx },
  BLOOD_CORONATION: { duration: BLOOD_CORONATION_DURATION, update: updateBloodCoronationFx,  render: renderBloodCoronationFx },
  SOLAR_FLARE:      { duration: SOLAR_FLARE_DURATION,      update: updateSolarFlareFx,       render: renderSolarFlareFx },
  CHECKMATE_CROWN:  { duration: CHECKMATE_DURATION,        update: updateCheckmateFx,        render: renderCheckmateFx }
};

// Static pre-allocated pool of 16 active spell slots (zero allocation per frame)
const spellSlots = new Array(SPELL_POOL_SIZE);
let initialized = false;
let boundToBus = false;
let slotCursor = 0;

function ensurePool() {
  if (initialized) return;
  for (let i = 0; i < SPELL_POOL_SIZE; i++) {
    spellSlots[i] = {
      active: 0,
      type: '',
      color: 'w',
      elapsed: 0,
      duration: 0.5,
      chargeStartFired: 0,
      chargePulseFired: 0,
      impactFired: 0,
      sourceSq: -1,
      targetSq: -1,
      focusSq: -1,
      centerSq: -1,
      apexSq: -1,
      kingSq: -1,
      frontSq: -1,
      backSq: -1,
      mirrorSq: -1,
      reflectTargetSq: -1,
      reflected: false,
      evolveType: 'n',
      manaStolen: 0,
      casterSquares: null,
      beamSquares: null,
      triangleSquares: null,
      sealSquares: null,
      wingSquares: null,
      blockedTilesAdded: null,
      forkedSquares: null,
      destroyed: null,
      burnedPiece: null,
      victimManaAfter: null,
      pushed: null,
      blockedBy: null,
      blockedSq: -1,
      manaGained: 0,
      newMana: 0
    };
  }
  initialized = true;
}

export function clearSpellFx() {
  ensurePool();
  for (let i = 0; i < SPELL_POOL_SIZE; i++) {
    spellSlots[i].active = 0;
  }
}

export function playSpellFx(type, payload = {}) {
  ensurePool();
  const def = SPELL_REGISTRY[type];
  if (!def) return;

  let slot = null;
  for (let n = 0; n < SPELL_POOL_SIZE; n++) {
    const idx = (slotCursor + n) % SPELL_POOL_SIZE;
    if (spellSlots[idx].active === 0) {
      slot = spellSlots[idx];
      slotCursor = (idx + 1) % SPELL_POOL_SIZE;
      break;
    }
  }
  if (!slot) {
    slot = spellSlots[slotCursor];
    slotCursor = (slotCursor + 1) % SPELL_POOL_SIZE;
  }

  slot.active = 1;
  slot.type = type;
  slot.color = payload.color || 'w';
  slot.elapsed = 0;
  slot.duration = def.duration;
  slot.chargeStartFired = 0;
  slot.chargePulseFired = 0;
  slot.impactFired = 0;
  slot.sourceSq = typeof payload.sourceSq === 'number' ? payload.sourceSq : (typeof payload.sq === 'number' ? payload.sq : -1);
  slot.targetSq = typeof payload.targetSq === 'number'
    ? payload.targetSq
    : (payload.destroyed && payload.destroyed.length > 0 ? payload.destroyed[0].sq : -1);
  slot.focusSq = typeof payload.focusSq === 'number' ? payload.focusSq : -1;
  slot.centerSq = typeof payload.centerSq === 'number' ? payload.centerSq : -1;
  slot.apexSq = typeof payload.apexSq === 'number' ? payload.apexSq : -1;
  slot.kingSq = typeof payload.kingSq === 'number' ? payload.kingSq : -1;
  slot.frontSq = typeof payload.frontSq === 'number' ? payload.frontSq : -1;
  slot.backSq = typeof payload.backSq === 'number' ? payload.backSq : -1;
  slot.mirrorSq = typeof payload.mirrorSq === 'number' ? payload.mirrorSq : -1;
  slot.reflectTargetSq = typeof payload.reflectTargetSq === 'number' ? payload.reflectTargetSq : -1;
  slot.reflected = Boolean(payload.reflected);
  slot.evolveType = payload.evolveType || 'n';
  slot.manaStolen = payload.manaStolen || 0;
  slot.casterSquares = payload.casterSquares || null;
  slot.beamSquares = payload.beamSquares || null;
  slot.triangleSquares = payload.triangleSquares || null;
  slot.sealSquares = payload.sealSquares || null;
  slot.wingSquares = payload.wingSquares || null;
  slot.blockedTilesAdded = payload.blockedTilesAdded || null;
  slot.forkedSquares = payload.forkedSquares || null;
  slot.destroyed = payload.destroyed || null;
  slot.burnedPiece = payload.piece || null;
  slot.victimManaAfter = payload.state?.mana ? { w: payload.state.mana.w, b: payload.state.mana.b } : null;
  slot.pushed = payload.pushed || null;
  slot.blockedBy = payload.blockedBy || null;
  slot.blockedSq = typeof payload.blockedSq === 'number' ? payload.blockedSq : -1;
  slot.manaGained = payload.manaGained || 0;
  slot.newMana = payload.newMana || 0;
}

/**
 * Connects VFX engine directly to core EventBus contracts:
 * - PIECE_CAPTURED -> Pixel-Dissolve Blood Harvest + capture spark burst
 * - SPELL_CAST     -> Choreographed spell animation
 * - SOUL_BURN      -> Sacrificial vortex + Pixel-Dissolve into caster altar
 * - RITUALS_UPDATED -> Ritual Break (+1M) shatter popup
 */
export function initSpellFx() {
  ensurePool();
  if (boundToBus) return;
  boundToBus = true;

  on('PIECE_CAPTURED', (ev) => {
    if (!ev || !ev.piece || typeof ev.sq !== 'number') return;
    // Major ritual victims dissolve at exact impact moment inside their spell FX!
    if (
      ev.cause === 'RAILGUN' ||
      ev.cause === 'VOID_COLLAPSE' ||
      ev.cause === 'GRAVITY_WELL' ||
      ev.cause === 'BLOOD_CORONATION'
    ) return;
    const ownerMana = ev.state?.mana?.[ev.piece.color] ?? 0;
    spawnPixelDissolve(
      ev.sq,
      ev.piece.type,
      ev.piece.color,
      ev.manaHarvested || 0,
      ownerMana,
      Boolean(ev.tetherBlockedMana)
    );
    if (ev.cause === 'MOVE') {
      spawnBurst(sqCenterX(ev.sq), sqCenterY(ev.sq), 12, '#ff4d79', 56, 0.28, 1, 0);
    }
  });

  on('SPELL_CAST', (ev) => {
    if (!ev || !ev.spellType) return;
    playSpellFx(ev.spellType, ev);
  });

  on('SOUL_BURN', (ev) => {
    if (!ev || !ev.piece) return;
    // Delayed dissolve now fires inside updateSoulBurnFx at 0.34s after sacrificial charge-up!
    playSpellFx('SOUL_BURN', ev);
  });

  on('RITUALS_UPDATED', (ev) => {
    const broken = ev?.disruptedRituals;
    if (!broken || broken.length === 0) return;
    const sq = broken[0].casterSquares?.[0];
    if (typeof sq === 'number' && sq >= 0) {
      const cx = sqCenterX(sq);
      const cy = sqCenterY(sq);
      spawnBurst(cx, cy, 18, '#38bdf8', 62, 0.34, 1, 0);
      spawnFloatingText(cx, cy - 10, 'PUTUS +1M!', '#38bdf8', 1.0);
    }
  });

  on('STATE_CHANGED', (ev) => {
    if (ev?.reason === 'RESET') {
      clearSpellFx();
    }
  });

  on('GAME_OVER', (ev) => {
    if (ev?.status === 'CHECKMATE' && typeof ev.defeatedKingSq === 'number' && ev.defeatedKingSq >= 0) {
      const loserColor = ev.winner === 'w' ? 'b' : 'w';
      playSpellFx('CHECKMATE_CROWN', { sourceSq: ev.defeatedKingSq, color: loserColor });
    }
  });
}

export function updateSpellFx(dt) {
  if (!initialized) return;
  for (let i = 0; i < SPELL_POOL_SIZE; i++) {
    const slot = spellSlots[i];
    if (slot.active === 0) continue;

    slot.elapsed += dt;
    const def = SPELL_REGISTRY[slot.type];
    if (def && def.update) def.update(slot, dt);

    if (slot.elapsed >= slot.duration) {
      slot.active = 0;
    }
  }
}

export function renderSpellFx(ctx) {
  if (!initialized) return;
  for (let i = 0; i < SPELL_POOL_SIZE; i++) {
    const slot = spellSlots[i];
    if (slot.active === 0) continue;
    const def = SPELL_REGISTRY[slot.type];
    if (def && def.render) def.render(ctx, slot);
  }
}
