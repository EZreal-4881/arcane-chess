import { GRID, MAX_MANA, PIECE_MANA_VALUE } from '../core/01-config.js';
import { sqToAlgebraic } from '../core/03-chess-rules.js';
import { getSpriteCanvas } from '../render/12-pixel-sprites.js';
import { renderGuardianPortrait } from '../render/14-pixel-assets.js';

const PROMO_OPTIONS = [
  { type: 'q', label: 'M', name: 'Menteri' },
  { type: 'r', label: 'B', name: 'Benteng' },
  { type: 'b', label: 'G', name: 'Gajah' },
  { type: 'n', label: 'K', name: 'Kuda' }
];

const PIECE_NAMES = {
  p: 'PION',
  n: 'KUDA',
  b: 'GAJAH',
  r: 'BENTENG',
  q: 'MENTERI',
  k: 'RAJA'
};

const AI_LEVEL_META = [
  { id: 'novice',   label: 'PEMULA',    short: 'PML', desc: 'SANTAI • MUDAH TERPANCING JEBAKAN' },
  { id: 'arcanist', label: 'PENYIHIR',  short: 'PNY', desc: 'SEIMBANG • WASPADA TERHADAP RITUAL' },
  { id: 'archmage', label: 'MAHASIHIR', short: 'MHS', desc: 'KEJAM • AHLI PIN & KOMBO RITUAL' }
];

let dom = null;
let callbacks = {};
let bannerTimer = null;
let lastGameOverDismissed = false;
let lastPortraitTick = -1;
let draftMode = { gameMode: '2p', difficulty: 'arcanist', humanColor: 'w' };

export function initHud(cbs = {}) {
  callbacks = cbs;
  lastGameOverDismissed = false;

  const app = document.getElementById('app');
  const topBar = document.getElementById('top-bar');
  const stageWrap = document.getElementById('stage-wrap');
  const bottomBar = document.getElementById('bottom-bar');
  const statusText = document.getElementById('status-text');
  const phaseBadge = document.getElementById('phase-badge');

  // Top Bar: clickable title (Home Menu) + AI Rival Portrait + Turn Pill + Mode + Codex (?) + Mute
  const titleEl = topBar?.querySelector('.title');
  const rivalPortrait = document.createElement('canvas');
  rivalPortrait.width = 20;
  rivalPortrait.height = 24;
  rivalPortrait.className = 'guardian-portrait portrait-sm portrait-b';
  rivalPortrait.style.display = 'none';
  rivalPortrait.title = 'Opponent Guardian';

  if (titleEl && topBar) {
    const brandWrap = document.createElement('div');
    brandWrap.className = 'hud-brand-wrap';
    titleEl.title = 'Buka Menu Utama';
    titleEl.addEventListener('click', () => {
      if (callbacks.onOpenMenu) callbacks.onOpenMenu();
    });
    topBar.insertBefore(brandWrap, titleEl);
    brandWrap.appendChild(rivalPortrait);
    brandWrap.appendChild(titleEl);
  }

  const actionsWrap = document.createElement('div');
  actionsWrap.className = 'hud-top-actions';

  const turnPill = document.createElement('span');
  turnPill.id = 'turn-pill';
  turnPill.className = 'turn-pill turn-w';
  turnPill.innerHTML = '<span class="turn-dot"></span><span class="turn-label">PUTIH</span>';

  const modeBtn = document.createElement('button');
  modeBtn.id = 'btn-mode';
  modeBtn.type = 'button';
  modeBtn.className = 'pixel-btn secondary mode-btn';
  modeBtn.textContent = '2P';
  modeBtn.setAttribute('aria-label', 'Mode Permainan');
  modeBtn.addEventListener('click', () => {
    openModeModal();
  });

  const codexBtn = document.createElement('button');
  codexBtn.id = 'btn-codex';
  codexBtn.type = 'button';
  codexBtn.className = 'pixel-btn secondary';
  codexBtn.textContent = '?';
  codexBtn.setAttribute('aria-label', 'Buku Panduan Sihir');
  codexBtn.addEventListener('click', () => {
    if (callbacks.onOpenCodex) callbacks.onOpenCodex();
  });

  const muteBtn = document.createElement('button');
  muteBtn.id = 'btn-mute';
  muteBtn.type = 'button';
  muteBtn.className = 'pixel-btn secondary mute-btn';
  muteBtn.textContent = 'SUARA';
  muteBtn.setAttribute('aria-label', 'Matikan atau Nyalakan Suara');
  muteBtn.addEventListener('click', () => {
    if (callbacks.onToggleMute) callbacks.onToggleMute();
  });

  actionsWrap.appendChild(turnPill);
  actionsWrap.appendChild(modeBtn);
  actionsWrap.appendChild(codexBtn);
  actionsWrap.appendChild(muteBtn);

  if (phaseBadge && phaseBadge.parentNode === topBar) {
    topBar.replaceChild(actionsWrap, phaseBadge);
  } else if (topBar) {
    topBar.appendChild(actionsWrap);
  }

  // Player 2 Top Arcane Dock (shown in 2P Pass & Play right above the board)
  const dockP2 = document.createElement('section');
  dockP2.id = 'arcane-dock-p2';
  if (app && stageWrap) {
    app.insertBefore(dockP2, stageWrap);
  }

  // One-Handed Arcane Action Dock (above #bottom-bar)
  const dock = document.createElement('section');
  dock.id = 'arcane-dock';
  if (app && bottomBar) {
    app.insertBefore(dock, bottomBar);
  }

  // Floating Check / Spell Banner
  const banner = document.createElement('div');
  banner.id = 'check-banner';
  banner.className = 'hud-banner';
  banner.textContent = 'SKAK!';
  stageWrap.appendChild(banner);

  // Bot Thinking Pixel Indicator (non-blocking top pill)
  const thinkPill = document.createElement('div');
  thinkPill.id = 'bot-thinking';
  thinkPill.className = 'bot-thinking-pill';
  thinkPill.innerHTML =
    '<span class="think-dots"><span></span><span></span><span></span></span>' +
    '<span class="think-label">BOT BERPIKIR</span>';
  stageWrap.appendChild(thinkPill);

  // Match Mode Setup Modal (Main Berdua 2P vs Lawan Bot)
  const modeBackdrop = document.createElement('div');
  modeBackdrop.id = 'mode-modal';
  modeBackdrop.className = 'hud-modal-backdrop';

  const modeBox = document.createElement('div');
  modeBox.className = 'hud-modal-box mode-modal-box';

  const modeTitle = document.createElement('div');
  modeTitle.className = 'hud-modal-title';
  modeTitle.textContent = 'PILIH MODE';

  const modeToggleRow = document.createElement('div');
  modeToggleRow.className = 'mode-seg-row';
  const btnMode2p = document.createElement('button');
  btnMode2p.type = 'button';
  btnMode2p.className = 'pixel-btn secondary';
  btnMode2p.textContent = 'MAIN BERDUA (2P)';
  const btnModeAi = document.createElement('button');
  btnModeAi.type = 'button';
  btnModeAi.className = 'pixel-btn secondary';
  btnModeAi.textContent = 'LAWAN BOT AI';
  modeToggleRow.appendChild(btnMode2p);
  modeToggleRow.appendChild(btnModeAi);

  const aiOptionsWrap = document.createElement('div');
  aiOptionsWrap.className = 'ai-options-wrap';

  const diffLabel = document.createElement('div');
  diffLabel.className = 'mode-section-label';
  diffLabel.textContent = 'TINGKAT KESULITAN';

  const diffRow = document.createElement('div');
  diffRow.className = 'mode-seg-row';
  const diffBtns = {};
  for (const lv of AI_LEVEL_META) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pixel-btn secondary';
    b.textContent = lv.label;
    b.addEventListener('click', () => {
      draftMode.difficulty = lv.id;
      syncModeModalUI();
    });
    diffRow.appendChild(b);
    diffBtns[lv.id] = b;
  }

  const diffDesc = document.createElement('div');
  diffDesc.className = 'hud-modal-meta';

  const colorLabel = document.createElement('div');
  colorLabel.className = 'mode-section-label';
  colorLabel.textContent = 'MAIN SEBAGAI';

  const colorRow = document.createElement('div');
  colorRow.className = 'mode-seg-row';
  const btnPlayW = document.createElement('button');
  btnPlayW.type = 'button';
  btnPlayW.className = 'pixel-btn secondary';
  btnPlayW.textContent = 'PUTIH (JALAN DULU)';
  const btnPlayB = document.createElement('button');
  btnPlayB.type = 'button';
  btnPlayB.className = 'pixel-btn secondary';
  btnPlayB.textContent = 'HITAM (KEDUA)';
  colorRow.appendChild(btnPlayW);
  colorRow.appendChild(btnPlayB);

  aiOptionsWrap.appendChild(diffLabel);
  aiOptionsWrap.appendChild(diffRow);
  aiOptionsWrap.appendChild(diffDesc);
  aiOptionsWrap.appendChild(colorLabel);
  aiOptionsWrap.appendChild(colorRow);

  const modeActions = document.createElement('div');
  modeActions.className = 'hud-modal-actions';
  const btnStartMode = document.createElement('button');
  btnStartMode.type = 'button';
  btnStartMode.className = 'pixel-btn ready-glow';
  btnStartMode.textContent = 'MULAI MAIN';
  const btnCloseMode = document.createElement('button');
  btnCloseMode.type = 'button';
  btnCloseMode.className = 'pixel-btn secondary';
  btnCloseMode.textContent = 'TUTUP';
  modeActions.appendChild(btnStartMode);
  modeActions.appendChild(btnCloseMode);

  modeBox.appendChild(modeTitle);
  modeBox.appendChild(modeToggleRow);
  modeBox.appendChild(aiOptionsWrap);
  modeBox.appendChild(modeActions);
  modeBackdrop.appendChild(modeBox);
  stageWrap.appendChild(modeBackdrop);

  function syncModeModalUI() {
    const isAi = draftMode.gameMode === 'ai';
    btnMode2p.classList.toggle('is-selected', !isAi);
    btnModeAi.classList.toggle('is-selected', isAi);
    aiOptionsWrap.style.display = isAi ? 'flex' : 'none';

    for (const lv of AI_LEVEL_META) {
      diffBtns[lv.id].classList.toggle('is-selected', draftMode.difficulty === lv.id);
      if (draftMode.difficulty === lv.id) {
        diffDesc.textContent = lv.desc;
      }
    }
    btnPlayW.classList.toggle('is-selected', draftMode.humanColor === 'w');
    btnPlayB.classList.toggle('is-selected', draftMode.humanColor === 'b');
  }

  function openModeModal() {
    if (callbacks.getMatchConfig) {
      draftMode = { ...callbacks.getMatchConfig() };
    }
    syncModeModalUI();
    modeBackdrop.classList.add('open');
  }

  btnMode2p.addEventListener('click', () => {
    draftMode.gameMode = '2p';
    syncModeModalUI();
  });
  btnModeAi.addEventListener('click', () => {
    draftMode.gameMode = 'ai';
    syncModeModalUI();
  });
  btnPlayW.addEventListener('click', () => {
    draftMode.humanColor = 'w';
    syncModeModalUI();
  });
  btnPlayB.addEventListener('click', () => {
    draftMode.humanColor = 'b';
    syncModeModalUI();
  });
  btnStartMode.addEventListener('click', () => {
    modeBackdrop.classList.remove('open');
    lastGameOverDismissed = false;
    if (callbacks.onApplyMatchMode) callbacks.onApplyMatchMode({ ...draftMode });
  });
  btnCloseMode.addEventListener('click', () => {
    modeBackdrop.classList.remove('open');
  });
  modeBackdrop.addEventListener('click', (e) => {
    if (e.target === modeBackdrop) modeBackdrop.classList.remove('open');
  });

  // Pixel-Art Promotion Modal
  const promoBackdrop = document.createElement('div');
  promoBackdrop.id = 'promo-modal';
  promoBackdrop.className = 'hud-modal-backdrop';

  const promoBox = document.createElement('div');
  promoBox.className = 'hud-modal-box';

  const promoTitle = document.createElement('div');
  promoTitle.className = 'hud-modal-title';
  promoTitle.textContent = 'PROMOSI PION';

  const promoSub = document.createElement('div');
  promoSub.className = 'hud-modal-sub';
  promoSub.textContent = 'PILIH BIDAK PENGGANTI';

  const promoGrid = document.createElement('div');
  promoGrid.className = 'promo-grid';

  const promoButtons = {};
  for (const opt of PROMO_OPTIONS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'promo-choice';
    btn.setAttribute('aria-label', opt.name);

    const iconCanvas = document.createElement('canvas');
    iconCanvas.width = GRID.SPRITE_W;
    iconCanvas.height = GRID.SPRITE_H;

    const lbl = document.createElement('span');
    lbl.textContent = opt.label;

    btn.appendChild(iconCanvas);
    btn.appendChild(lbl);
    btn.addEventListener('click', () => {
      if (callbacks.onPromoteSelect) callbacks.onPromoteSelect(opt.type);
    });

    promoGrid.appendChild(btn);
    promoButtons[opt.type] = iconCanvas;
  }

  const promoCancel = document.createElement('button');
  promoCancel.type = 'button';
  promoCancel.className = 'pixel-btn secondary';
  promoCancel.textContent = 'BATAL';
  promoCancel.addEventListener('click', () => {
    if (callbacks.onPromoteCancel) callbacks.onPromoteCancel();
  });

  promoBox.appendChild(promoTitle);
  promoBox.appendChild(promoSub);
  promoBox.appendChild(promoGrid);
  promoBox.appendChild(promoCancel);
  promoBackdrop.appendChild(promoBox);

  promoBackdrop.addEventListener('click', (e) => {
    if (e.target === promoBackdrop && callbacks.onPromoteCancel) {
      callbacks.onPromoteCancel();
    }
  });

  stageWrap.appendChild(promoBackdrop);

  // Game Over Modal
  const goBackdrop = document.createElement('div');
  goBackdrop.id = 'gameover-modal';
  goBackdrop.className = 'hud-modal-backdrop';

  const goBox = document.createElement('div');
  goBox.className = 'hud-modal-box';

  const goTitle = document.createElement('div');
  goTitle.className = 'hud-modal-title';

  const goSub = document.createElement('div');
  goSub.className = 'hud-modal-sub';

  const goMeta = document.createElement('div');
  goMeta.className = 'hud-modal-meta';

  const goActions = document.createElement('div');
  goActions.className = 'hud-modal-actions';

  const playAgainBtn = document.createElement('button');
  playAgainBtn.type = 'button';
  playAgainBtn.className = 'pixel-btn';
  playAgainBtn.textContent = 'MAIN LAGI';
  playAgainBtn.addEventListener('click', () => {
    lastGameOverDismissed = false;
    if (callbacks.onReset) callbacks.onReset();
  });

  const inspectBtn = document.createElement('button');
  inspectBtn.type = 'button';
  inspectBtn.className = 'pixel-btn secondary';
  inspectBtn.textContent = 'LIHAT PAPAN';
  inspectBtn.addEventListener('click', () => {
    lastGameOverDismissed = true;
    goBackdrop.classList.remove('open');
  });

  goActions.appendChild(playAgainBtn);
  goActions.appendChild(inspectBtn);

  goBox.appendChild(goTitle);
  goBox.appendChild(goSub);
  goBox.appendChild(goMeta);
  goBox.appendChild(goActions);
  goBackdrop.appendChild(goBox);
  stageWrap.appendChild(goBackdrop);

  // Persistent Animated Guardian Portrait Canvases for Bottom & Top Docks
  const portraitBottom = document.createElement('canvas');
  portraitBottom.width = 20;
  portraitBottom.height = 24;
  portraitBottom.className = 'guardian-portrait portrait-dock portrait-w';

  const portraitTop = document.createElement('canvas');
  portraitTop.width = 20;
  portraitTop.height = 24;
  portraitTop.className = 'guardian-portrait portrait-dock portrait-b';

  dom = {
    app,
    turnPill,
    turnLabel: turnPill.querySelector('.turn-label'),
    modeBtn,
    muteBtn,
    statusText,
    dock,
    dockP2,
    rivalPortrait,
    portraitBottom,
    portraitTop,
    banner,
    thinkPill,
    thinkLabel: thinkPill.querySelector('.think-label'),
    promoBackdrop,
    promoBox,
    promoButtons,
    goBackdrop,
    goTitle,
    goSub,
    goMeta
  };
}

export function showBanner(text, variant = 'danger', durationMs = 1350) {
  if (!dom) return;
  if (bannerTimer) clearTimeout(bannerTimer);

  dom.banner.textContent = text;
  dom.banner.classList.remove('banner-gold', 'banner-cyan');
  if (variant === 'gold') dom.banner.classList.add('banner-gold');
  else if (variant === 'cyan') dom.banner.classList.add('banner-cyan');
  dom.banner.classList.add('visible');

  bannerTimer = setTimeout(() => {
    dom.banner.classList.remove('visible');
    bannerTimer = null;
  }, durationMs);
}

function paintPromotionIcons(color) {
  if (!dom) return;
  for (const opt of PROMO_OPTIONS) {
    const iconCanvas = dom.promoButtons[opt.type];
    const src = getSpriteCanvas(opt.type, color);
    const ictx = iconCanvas.getContext('2d');
    ictx.imageSmoothingEnabled = false;
    ictx.clearRect(0, 0, iconCanvas.width, iconCanvas.height);
    if (src) ictx.drawImage(src, 0, 0);
  }
}

function makeBtn(label, className, onClick, disabled = false) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = className;
  b.textContent = label;
  b.disabled = disabled;
  if (onClick) b.addEventListener('click', onClick);
  return b;
}

function getSideCastableRituals(state, color) {
  const armed = state.rituals?.armed || [];
  const mana = state.mana[color] || 0;
  return armed.filter((r) => r.color === color && r.ready && r.hasValidTarget && mana >= r.cost);
}

function getSideChargingCount(state, color) {
  const armed = state.rituals?.armed || [];
  return armed.filter((r) => r.color === color && !r.ready && r.hasValidTarget).length;
}

const SPELL_SHORT_LABELS = {
  RAILGUN: 'LASER',
  VOID_COLLAPSE: 'VOID',
  PRISM_PARRY: 'CERMIN',
  OBELISK_SEAL: 'OBELISK',
  GRAVITY_WELL: 'GRAVITASI',
  BLOOD_CORONATION: 'NOBAT',
  SOLAR_FLARE: 'SURYA'
};

function renderSpecialModeIntoDock(dock, state, uiState, isOver) {
  const mode = uiState.mode || 'NORMAL';

  // MODE 1: SIHIR REAKSI / SURGE
  if (mode === 'SURGE' && uiState.activeSurge && !isOver) {
    dock.classList.add('mode-surge');
    const surge = uiState.activeSurge;
    const ownerLabel = surge.color === 'w' ? 'PUTIH' : 'HITAM';

    const info = document.createElement('div');
    info.className = 'dock-info';
    let btnVerb = 'PAKAI';
    let canConfirm = true;

    if (surge.type === 'CHAIN_LIGHT') {
      const targetSq = uiState.selectedTargetSq;
      const targetStr = targetSq >= 0 ? sqToAlgebraic(targetSq) : 'PILIH TARGET';
      info.innerHTML = `<strong>KOMBO (${ownerLabel}):</strong> PETIR BERANTAI (${surge.cost}M) → BEKUKAN ${targetStr} 1 GILIRAN`;
      btnVerb = 'BEKUKAN';
      canConfirm = typeof targetSq === 'number' && targetSq >= 0;
    } else if (surge.type === 'PHASE_SHIFT') {
      info.innerHTML = `<strong>KOMBO (${ownerLabel}):</strong> WUJUD HANTU (${surge.cost}M) → ${sqToAlgebraic(surge.sourceSq)} KEBAL 1 GILIRAN`;
      btnVerb = 'HANTU';
    } else if (surge.type === 'SIPHON_LANCE') {
      info.innerHTML = `<strong>KOMBO (${ownerLabel}):</strong> TOMBAK SEDOT (${surge.cost}M) → CURI 2M & BEKUKAN ${sqToAlgebraic(surge.backSq)}`;
      btnVerb = 'SEDOT';
    } else if (surge.type === 'SHADOW_STEP') {
      const targetSq = uiState.selectedTargetSq;
      const targetStr = targetSq >= 0 ? sqToAlgebraic(targetSq) : 'PILIH PETAK';
      info.innerHTML = `<strong>KOMBO (${ownerLabel}):</strong> LANGKAH BAYANGAN (${surge.cost}M) → GESER KE ${targetStr}`;
      btnVerb = 'GESER';
      canConfirm = typeof targetSq === 'number' && targetSq >= 0;
    } else if (surge.type === 'QUANTUM_SWAP') {
      info.innerHTML = `<strong>KOMBO (${ownerLabel}):</strong> TUKAR CERMIN (${surge.cost}M) → ${sqToAlgebraic(surge.sourceSq)} ⇄ ${sqToAlgebraic(surge.partnerSq)}`;
      btnVerb = 'TUKAR';
    }
    dock.appendChild(info);

    const row = document.createElement('div');
    row.className = 'dock-row';
    row.appendChild(
      makeBtn(
        `${btnVerb} (-${surge.cost}M)`,
        'pixel-btn arcane ready-glow',
        () => callbacks.onConfirmSurge && callbacks.onConfirmSurge(),
        !canConfirm
      )
    );
    row.appendChild(
      makeBtn(
        'LEWATI',
        'pixel-btn secondary compact',
        () => callbacks.onSkipSurge && callbacks.onSkipSurge()
      )
    );
    dock.appendChild(row);
    return true;
  }

  // MODE 2: PILIH TARGET RITUAL BESAR (Anti Salah Pencet)
  if (mode === 'RITUAL_TARGET' && !isOver) {
    dock.classList.add('mode-ritual');
    const rituals = uiState.castableRituals || [];
    const active = uiState.selectedRitual || rituals[0] || null;

    if (rituals.length > 1) {
      const chips = document.createElement('div');
      chips.className = 'ritual-chip-row';
      for (let i = 0; i < rituals.length; i++) {
        const r = rituals[i];
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = `ritual-chip ${active && r.id === active.id ? 'active' : ''}`;
        chip.textContent = `${SPELL_SHORT_LABELS[r.type] || r.type} ${r.cost}M`;
        chip.addEventListener('click', () => {
          if (callbacks.onPickRitual) callbacks.onPickRitual(r.id);
        });
        chips.appendChild(chip);
      }
      dock.appendChild(chips);
    }

    const info = document.createElement('div');
    info.className = 'dock-info';
    info.innerHTML = uiState.ritualPreviewText || '<strong>KETUK PETAK TARGET YANG MENYALA</strong>';
    dock.appendChild(info);

    const row = document.createElement('div');
    row.className = 'dock-row';
    if (active && active.type === 'RAILGUN' && (active.rays || []).filter((r) => r.hasEnemyTarget).length > 1) {
      row.appendChild(
        makeBtn(
          'ARAH ⇄',
          'pixel-btn secondary compact',
          () => callbacks.onCycleRailgunRay && callbacks.onCycleRailgunRay()
        )
      );
    }
    row.appendChild(
      makeBtn(
        active ? `LUNCURKAN (-${active.cost}M)` : 'LUNCURKAN',
        'pixel-btn ready-glow',
        () => callbacks.onConfirmRitual && callbacks.onConfirmRitual(),
        !uiState.canConfirmRitual
      )
    );
    row.appendChild(
      makeBtn(
        'BATAL',
        'pixel-btn secondary compact',
        () => callbacks.onCancelMode && callbacks.onCancelMode()
      )
    );
    dock.appendChild(row);
    return true;
  }

  // MODE 3: BAKAR JIWA (Tumbal Bidak Jadi Mana)
  if (mode === 'SOUL_BURN' && !isOver) {
    dock.classList.add('mode-burn');
    const sq = uiState.selectedBurnSq;
    const piece = sq >= 0 ? state.board[sq] : null;
    const info = document.createElement('div');
    info.className = 'dock-info';
    if (piece) {
      const val = PIECE_MANA_VALUE[piece.type] || 0;
      const nextMana = Math.min(MAX_MANA, (state.mana[state.turn] || 0) + val);
      info.innerHTML = `<strong>BAKAR JIWA:</strong> ${PIECE_NAMES[piece.type]}@${sqToAlgebraic(sq)} → +${val}M (${nextMana}/${MAX_MANA})`;
    } else {
      info.innerHTML = '<strong>BAKAR JIWA:</strong> KETUK BIDAK SENDIRI UNTUK JADI MANA';
    }
    dock.appendChild(info);

    const row = document.createElement('div');
    row.className = 'dock-row';
    row.appendChild(
      makeBtn(
        'BAKAR!',
        'pixel-btn burn',
        () => callbacks.onConfirmBurn && callbacks.onConfirmBurn(),
        !piece
      )
    );
    row.appendChild(
      makeBtn(
        'BATAL',
        'pixel-btn secondary compact',
        () => callbacks.onCancelMode && callbacks.onCancelMode()
      )
    );
    dock.appendChild(row);
    return true;
  }

  return false;
}

function buildActionRow(state, uiState, ownerColor, isOwnerActive, isOver) {
  const botBusy = Boolean(uiState.botThinking);
  const castable = isOwnerActive ? (uiState.castableRituals || []) : getSideCastableRituals(state, ownerColor);
  const chargingCount = isOwnerActive ? (uiState.chargingCount || 0) : getSideChargingCount(state, ownerColor);
  const canBurn = isOwnerActive && !isOver && !botBusy && (uiState.legalBurnCount || 0) > 0;

  let castLabel = 'SIHIR RITUAL';
  let castClass = 'pixel-btn';
  if (botBusy) {
    castLabel = 'BOT BERPIKIR...';
  } else if (!isOwnerActive) {
    if (castable.length > 0) castLabel = `SIAP (${castable.length})`;
    else if (chargingCount > 0) castLabel = `ISI DAYA (${chargingCount})`;
    else castLabel = 'SIHIR RITUAL';
  } else if (castable.length === 1) {
    const r = castable[0];
    castLabel = `${SPELL_SHORT_LABELS[r.type] || r.type} (${r.cost}M)`;
    castClass = 'pixel-btn ready-glow';
  } else if (castable.length > 1) {
    castLabel = `PILIH SIHIR (${castable.length})`;
    castClass = 'pixel-btn ready-glow';
  } else if (chargingCount > 0) {
    castLabel = `ISI DAYA (${chargingCount})`;
  }

  const row = document.createElement('div');
  row.className = 'dock-row';
  row.appendChild(
    makeBtn(
      castLabel,
      castClass,
      () => callbacks.onOpenRitualMode && callbacks.onOpenRitualMode(),
      !isOwnerActive || isOver || botBusy || castable.length === 0
    )
  );
  row.appendChild(
    makeBtn(
      'BAKAR JIWA',
      'pixel-btn burn compact',
      () => callbacks.onOpenBurnMode && callbacks.onOpenBurnMode(),
      !canBurn
    )
  );
  return row;
}

function getPortraitVariant(color, matchConfig) {
  if (color === 'w') return 'white';
  if (matchConfig?.gameMode === 'ai') {
    if (matchConfig.difficulty === 'archmage') return 'black_archmage';
    if (matchConfig.difficulty === 'arcanist') return 'black_arcanist';
    return 'black_novice';
  }
  return 'black_novice';
}

function getPortraitMood(state, color) {
  if (!state) return 'idle';
  if (state.status === 'CHECKMATE') {
    return state.winner === color ? 'victory' : 'check';
  }
  if (state.status === 'CHECK' && state.turn === color) return 'check';
  const armed = state.rituals?.armed || [];
  for (let i = 0; i < armed.length; i++) {
    if (armed[i].color === color && armed[i].ready && armed[i].hasValidTarget) return 'armed';
  }
  return state.turn === color ? 'active' : 'idle';
}

export function tickHudPortraits(state, elapsed, matchConfig, flipped) {
  if (!dom || !state) return;
  const tick = (elapsed * 7) | 0;
  if (tick === lastPortraitTick) return;
  lastPortraitTick = tick;

  const is2p = matchConfig?.gameMode === '2p';
  const isAi = matchConfig?.gameMode === 'ai';
  const topColor = flipped ? 'w' : 'b';
  const bottomColor = flipped ? 'b' : 'w';

  // Bottom dock portrait (active player in 1P/Puzzle, or bottomColor in 2P)
  const botPortraitColor = is2p ? bottomColor : (isAi ? (matchConfig.humanColor || 'w') : state.turn);
  if (dom.portraitBottom && dom.portraitBottom.isConnected) {
    dom.portraitBottom.className = `guardian-portrait portrait-dock portrait-${botPortraitColor}`;
    renderGuardianPortrait(
      dom.portraitBottom,
      getPortraitVariant(botPortraitColor, matchConfig),
      getPortraitMood(state, botPortraitColor),
      tick
    );
  }

  // Top dock portrait (2P mode)
  if (is2p && dom.portraitTop && dom.portraitTop.isConnected) {
    dom.portraitTop.className = `guardian-portrait portrait-dock portrait-${topColor}`;
    renderGuardianPortrait(
      dom.portraitTop,
      getPortraitVariant(topColor, matchConfig),
      getPortraitMood(state, topColor),
      tick + 3
    );
  }

  // Top bar AI Rival Portrait (VS AI mode!)
  if (dom.rivalPortrait) {
    if (isAi) {
      const aiColor = matchConfig.humanColor === 'w' ? 'b' : 'w';
      dom.rivalPortrait.style.display = 'block';
      dom.rivalPortrait.className = `guardian-portrait portrait-sm portrait-${aiColor}`;
      renderGuardianPortrait(
        dom.rivalPortrait,
        aiColor === 'b' ? getPortraitVariant('b', matchConfig) : 'white',
        getPortraitMood(state, aiColor),
        tick + 5
      );
    } else {
      dom.rivalPortrait.style.display = 'none';
    }
  }
}

function wrapWithPortrait(dock, portraitCanvas, buildContentFn) {
  const shell = document.createElement('div');
  shell.className = 'dock-shell';
  const main = document.createElement('div');
  main.className = 'dock-main';
  buildContentFn(main);
  if (portraitCanvas) shell.appendChild(portraitCanvas);
  shell.appendChild(main);
  dock.appendChild(shell);
}

function renderDualPlayerTopDock(state, uiState, topColor, activeOwner, isOver) {
  const dockP2 = dom.dockP2;
  if (!dockP2) return;

  dockP2.innerHTML = '';
  dockP2.className = `owner-${topColor}`;
  if (uiState.tabletop2p) {
    dockP2.classList.add('is-rotated-180');
  }

  const isTopActive = !isOver && activeOwner === topColor;
  dockP2.classList.add(isTopActive ? 'is-owner-turn' : 'is-waiting');

  wrapWithPortrait(dockP2, dom.portraitTop, (main) => {
    if (isTopActive && renderSpecialModeIntoDock(main, state, uiState, isOver)) {
      if (main.classList.contains('mode-surge')) dockP2.classList.add('mode-surge');
      if (main.classList.contains('mode-ritual')) dockP2.classList.add('mode-ritual');
      if (main.classList.contains('mode-burn')) dockP2.classList.add('mode-burn');
      return;
    }

    const sideName = topColor === 'w' ? 'P1 PUTIH' : 'P2 HITAM';
    const manaVal = state.mana[topColor] | 0;
    const metaRow = document.createElement('div');
    metaRow.className = 'p2-meta-row';

    const statusText = isOver
      ? 'LAGA SELESAI'
      : (isTopActive
          ? (state.status === 'CHECK' ? '★ SKAK! GILIRANMU' : '★ GILIRANMU')
          : 'MENUNGGU...');

    metaRow.innerHTML =
      `<span class="mana-chip chip-${topColor}">${sideName} ${manaVal}/${MAX_MANA}M</span>` +
      `<span class="p2-status-tag ${isTopActive ? 'is-active' : ''}">${statusText}</span>`;

    main.appendChild(metaRow);
    main.appendChild(buildActionRow(state, uiState, topColor, isTopActive, isOver));
  });
}

function renderArcaneDock(state, uiState) {
  const dock = dom.dock;
  if (!dock) return;

  const is2pDual = uiState.matchConfig?.gameMode === '2p';
  if (dom.app) {
    dom.app.classList.toggle('is-2p-dual', is2pDual);
  }

  const isOver =
    state.status === 'CHECKMATE' ||
    state.status === 'STALEMATE' ||
    state.status === 'DRAW';

  const mode = uiState.mode || 'NORMAL';
  const activeOwner = (mode === 'SURGE' && uiState.activeSurge)
    ? uiState.activeSurge.color
    : state.turn;
  const topColor = uiState.flipped ? 'w' : 'b';
  const bottomColor = uiState.flipped ? 'b' : 'w';

  // Render Player 2 Top Dock whenever in 2P Pass & Play mode
  if (is2pDual) {
    renderDualPlayerTopDock(state, uiState, topColor, activeOwner, isOver);
  } else if (dom.dockP2) {
    dom.dockP2.innerHTML = '';
    dom.dockP2.className = '';
  }

  dock.innerHTML = '';
  dock.className = '';

  const isBottomActive = !is2pDual || (!isOver && activeOwner === bottomColor);
  if (is2pDual) {
    dock.classList.add(`owner-${bottomColor}`, isBottomActive ? 'is-owner-turn' : 'is-waiting');
  }

  wrapWithPortrait(dock, dom.portraitBottom, (main) => {
    // If this dock owns the active Special Mode (SURGE / RITUAL_TARGET / SOUL_BURN), render it here
    if (isBottomActive && renderSpecialModeIntoDock(main, state, uiState, isOver)) {
      if (main.classList.contains('mode-surge')) dock.classList.add('mode-surge');
      if (main.classList.contains('mode-ritual')) dock.classList.add('mode-ritual');
      if (main.classList.contains('mode-burn')) dock.classList.add('mode-burn');
      return;
    }

    // MODE 0: DOCK NORMAL (Mana + QoL Batal/Balik/180°/Ulang/Menu + SIHIR + BAKAR JIWA)
    const chips = document.createElement('div');
    chips.className = 'mana-chips';
    if (is2pDual) {
      const bName = bottomColor === 'w' ? 'P1 PUTIH' : 'P2 HITAM';
      chips.innerHTML = `<span class="mana-chip chip-${bottomColor}">${bName} ${state.mana[bottomColor]}/${MAX_MANA}M</span>`;
    } else {
      chips.innerHTML =
        `<span class="mana-chip chip-w">P ${state.mana.w}/${MAX_MANA}M</span>` +
        `<span class="mana-chip chip-b">H ${state.mana.b}/${MAX_MANA}M</span>`;
    }

    const qolRow = document.createElement('div');
    qolRow.className = 'qol-row';
    const botBusy = Boolean(uiState.botThinking);

    qolRow.appendChild(
      makeBtn(
        'BATAL',
        'pixel-btn secondary qol-btn',
        () => callbacks.onUndo && callbacks.onUndo(),
        botBusy || !uiState.canUndo
      )
    );
    qolRow.appendChild(
      makeBtn(
        'BALIK',
        `pixel-btn secondary qol-btn ${uiState.flipped ? 'is-active' : ''}`,
        () => callbacks.onToggleFlip && callbacks.onToggleFlip()
      )
    );
    if (is2pDual) {
      qolRow.appendChild(
        makeBtn(
          uiState.tabletop2p ? '180°' : 'SEJAJAR',
          `pixel-btn secondary qol-btn ${uiState.tabletop2p ? 'is-active' : ''}`,
          () => callbacks.onToggleTabletop && callbacks.onToggleTabletop()
        )
      );
    }
    qolRow.appendChild(
      makeBtn(
        'ULANG',
        'pixel-btn secondary qol-btn',
        () => {
          lastGameOverDismissed = false;
          if (callbacks.onReset) callbacks.onReset();
        }
      )
    );
    qolRow.appendChild(
      makeBtn(
        'MENU',
        'pixel-btn secondary qol-btn',
        () => callbacks.onOpenMenu && callbacks.onOpenMenu()
      )
    );

    chips.appendChild(qolRow);
    main.appendChild(chips);
    main.appendChild(buildActionRow(state, uiState, is2pDual ? bottomColor : state.turn, isBottomActive, isOver));
  });

  // Immediately repaint portraits after DOM update
  lastPortraitTick = -1;
}

export function renderHud(state, uiState = {}) {
  if (!dom || !state) return;

  const isWhite = state.turn === 'w';
  const sideLabel = isWhite ? 'PUTIH' : 'HITAM';

  dom.turnPill.className = `turn-pill ${isWhite ? 'turn-w' : 'turn-b'}`;
  dom.turnLabel.textContent = uiState.botThinking ? 'BOT...' : sideLabel;

  if (dom.modeBtn && uiState.matchConfig) {
    const mc = uiState.matchConfig;
    if (mc.gameMode === 'puzzle') {
      dom.modeBtn.textContent = 'TEKA';
      dom.modeBtn.classList.add('is-ai');
    } else if (mc.gameMode === 'ai') {
      const lv = AI_LEVEL_META.find((m) => m.id === mc.difficulty) || AI_LEVEL_META[1];
      dom.modeBtn.textContent = `BOT:${lv.short}`;
      dom.modeBtn.classList.add('is-ai');
    } else {
      dom.modeBtn.textContent = '2P';
      dom.modeBtn.classList.remove('is-ai');
    }
  }

  if (dom.thinkPill) {
    const activeThink = Boolean(uiState.botThinking);
    dom.thinkPill.classList.toggle('visible', activeThink);
    if (activeThink && uiState.matchConfig) {
      const lv = AI_LEVEL_META.find((m) => m.id === uiState.matchConfig.difficulty) || AI_LEVEL_META[1];
      dom.thinkLabel.textContent = `${lv.label} BERPIKIR`;
    }
  }

  if (dom.muteBtn && typeof uiState.muted === 'boolean') {
    dom.muteBtn.textContent = uiState.muted ? 'BISU' : 'SUARA';
    dom.muteBtn.classList.toggle('is-muted', uiState.muted);
  }

  // Render Arcane Dock
  renderArcaneDock(state, uiState);

  // Bottom bar status line (or Mini-Inspector tooltip)
  const lastHist = state.history.length > 0 ? state.history[state.history.length - 1] : null;
  const lastNote = lastHist ? `${lastHist.notation} • ` : '';

  dom.statusText.classList.remove('is-check', 'is-gameover', 'is-inspect');
  if (state.status === 'CHECKMATE') {
    const winnerLabel = state.winner === 'w' ? 'PUTIH' : 'HITAM';
    dom.statusText.textContent = `SKAKMAT • ${winnerLabel} MENANG!`;
    dom.statusText.classList.add('is-gameover');
  } else if (state.status === 'STALEMATE') {
    dom.statusText.textContent = 'PAT (SERI) • TAK ADA LANGKAH';
    dom.statusText.classList.add('is-gameover');
  } else if (state.status === 'DRAW') {
    dom.statusText.textContent = 'SERI • BIDAK TIDAK CUKUP';
    dom.statusText.classList.add('is-gameover');
  } else if (uiState.inspectorText) {
    dom.statusText.textContent = uiState.inspectorText;
    dom.statusText.classList.add('is-inspect');
  } else if (state.status === 'CHECK') {
    dom.statusText.textContent = `${lastNote}SKAK! RAJA ${sideLabel} TERANCAM`;
    dom.statusText.classList.add('is-check');
  } else {
    dom.statusText.textContent = `G${state.turnNumber} • ${lastNote}GILIRAN ${sideLabel}`;
  }

  // Promotion Modal visibility (rotates 180° for Player 2 when Tabletop Mode is active!)
  const pendingPromo = uiState.pendingPromotion || null;
  if (pendingPromo) {
    paintPromotionIcons(pendingPromo.color);
    if (dom.promoBox) {
      const topColor = uiState.flipped ? 'w' : 'b';
      const rotatePromo =
        uiState.matchConfig?.gameMode === '2p' &&
        Boolean(uiState.tabletop2p) &&
        pendingPromo.color === topColor;
      dom.promoBox.classList.toggle('is-rotated-180', rotatePromo);
    }
    dom.promoBackdrop.classList.add('open');
  } else {
    dom.promoBackdrop.classList.remove('open');
  }

  // Game Over Modal visibility (deferred briefly during Checkmate 2-Bit Noir Kill-Cam!)
  const isOver =
    state.status === 'CHECKMATE' ||
    state.status === 'STALEMATE' ||
    state.status === 'DRAW';

  if (!isOver) {
    lastGameOverDismissed = false;
    dom.goBackdrop.classList.remove('open');
  } else if (uiState.deferGameOverModal) {
    dom.goBackdrop.classList.remove('open');
  } else if (!lastGameOverDismissed) {
    if (state.status === 'CHECKMATE') {
      const winnerLabel = state.winner === 'w' ? 'PUTIH' : 'HITAM';
      dom.goTitle.textContent = 'SKAKMAT!';
      dom.goSub.textContent = `${winnerLabel} MERAIH TAKHTA!`;
    } else if (state.status === 'STALEMATE') {
      dom.goTitle.textContent = 'SERI (PAT)';
      dom.goSub.textContent = 'TIDAK ADA LANGKAH SAH';
    } else {
      dom.goTitle.textContent = 'SERI';
      dom.goSub.textContent = 'BIDAK TIDAK CUKUP UNTUK SKAKMAT';
    }
    dom.goMeta.textContent = `GILIRAN ${state.turnNumber} • ${state.history.length} LANGKAH`;
    dom.goBackdrop.classList.add('open');
  }
}
