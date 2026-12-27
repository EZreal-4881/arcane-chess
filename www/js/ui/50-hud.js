import { GRID, MAX_MANA, PIECE_MANA_VALUE } from '../core/01-config.js';
import { sqToAlgebraic } from '../core/03-chess-rules.js';
import { getSpriteCanvas } from '../render/12-pixel-sprites.js';

const PROMO_OPTIONS = [
  { type: 'q', label: 'Q', name: 'Queen' },
  { type: 'r', label: 'R', name: 'Rook' },
  { type: 'b', label: 'B', name: 'Bishop' },
  { type: 'n', label: 'N', name: 'Knight' }
];

const PIECE_NAMES = {
  p: 'PAWN',
  n: 'KNIGHT',
  b: 'BISHOP',
  r: 'ROOK',
  q: 'QUEEN',
  k: 'KING'
};

const AI_LEVEL_META = [
  { id: 'novice',   label: 'NOVICE',   short: 'NOV', desc: 'IMPULSIVE • EASILY BAITED BY GAMBITS' },
  { id: 'arcanist', label: 'ARCANIST', short: 'ARC', desc: 'BALANCED • GUARDS AGAINST RITUALS' },
  { id: 'archmage', label: 'ARCHMAGE', short: 'MAG', desc: 'RUTHLESS • SOUL TETHER & BATTERY MASTER' }
];

let dom = null;
let callbacks = {};
let bannerTimer = null;
let lastGameOverDismissed = false;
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

  // Top Bar: clickable title (Home Menu) + Turn Pill + Mode + Codex (?) + Mute
  const titleEl = topBar?.querySelector('.title');
  if (titleEl) {
    titleEl.title = 'Open Menu';
    titleEl.addEventListener('click', () => {
      if (callbacks.onOpenMenu) callbacks.onOpenMenu();
    });
  }

  const actionsWrap = document.createElement('div');
  actionsWrap.className = 'hud-top-actions';

  const turnPill = document.createElement('span');
  turnPill.id = 'turn-pill';
  turnPill.className = 'turn-pill turn-w';
  turnPill.innerHTML = '<span class="turn-dot"></span><span class="turn-label">WHITE</span>';

  const modeBtn = document.createElement('button');
  modeBtn.id = 'btn-mode';
  modeBtn.type = 'button';
  modeBtn.className = 'pixel-btn secondary mode-btn';
  modeBtn.textContent = '2P';
  modeBtn.setAttribute('aria-label', 'Match Mode');
  modeBtn.addEventListener('click', () => {
    openModeModal();
  });

  const codexBtn = document.createElement('button');
  codexBtn.id = 'btn-codex';
  codexBtn.type = 'button';
  codexBtn.className = 'pixel-btn secondary';
  codexBtn.textContent = '?';
  codexBtn.setAttribute('aria-label', 'Arcane Codex');
  codexBtn.addEventListener('click', () => {
    if (callbacks.onOpenCodex) callbacks.onOpenCodex();
  });

  const muteBtn = document.createElement('button');
  muteBtn.id = 'btn-mute';
  muteBtn.type = 'button';
  muteBtn.className = 'pixel-btn secondary mute-btn';
  muteBtn.textContent = 'SFX';
  muteBtn.setAttribute('aria-label', 'Toggle Sound');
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
  banner.textContent = 'CHECK!';
  stageWrap.appendChild(banner);

  // Bot Thinking Pixel Indicator (non-blocking top pill)
  const thinkPill = document.createElement('div');
  thinkPill.id = 'bot-thinking';
  thinkPill.className = 'bot-thinking-pill';
  thinkPill.innerHTML =
    '<span class="think-dots"><span></span><span></span><span></span></span>' +
    '<span class="think-label">AI THINKING</span>';
  stageWrap.appendChild(thinkPill);

  // Match Mode Setup Modal (Pass & Play 2P vs VS AI Bot)
  const modeBackdrop = document.createElement('div');
  modeBackdrop.id = 'mode-modal';
  modeBackdrop.className = 'hud-modal-backdrop';

  const modeBox = document.createElement('div');
  modeBox.className = 'hud-modal-box mode-modal-box';

  const modeTitle = document.createElement('div');
  modeTitle.className = 'hud-modal-title';
  modeTitle.textContent = 'MATCH MODE';

  const modeToggleRow = document.createElement('div');
  modeToggleRow.className = 'mode-seg-row';
  const btnMode2p = document.createElement('button');
  btnMode2p.type = 'button';
  btnMode2p.className = 'pixel-btn secondary';
  btnMode2p.textContent = 'PASS & PLAY (2P)';
  const btnModeAi = document.createElement('button');
  btnModeAi.type = 'button';
  btnModeAi.className = 'pixel-btn secondary';
  btnModeAi.textContent = 'VS AI BOT';
  modeToggleRow.appendChild(btnMode2p);
  modeToggleRow.appendChild(btnModeAi);

  const aiOptionsWrap = document.createElement('div');
  aiOptionsWrap.className = 'ai-options-wrap';

  const diffLabel = document.createElement('div');
  diffLabel.className = 'mode-section-label';
  diffLabel.textContent = 'DIFFICULTY';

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
  colorLabel.textContent = 'PLAY AS';

  const colorRow = document.createElement('div');
  colorRow.className = 'mode-seg-row';
  const btnPlayW = document.createElement('button');
  btnPlayW.type = 'button';
  btnPlayW.className = 'pixel-btn secondary';
  btnPlayW.textContent = 'WHITE (1ST)';
  const btnPlayB = document.createElement('button');
  btnPlayB.type = 'button';
  btnPlayB.className = 'pixel-btn secondary';
  btnPlayB.textContent = 'BLACK (2ND)';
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
  btnStartMode.textContent = 'START MATCH';
  const btnCloseMode = document.createElement('button');
  btnCloseMode.type = 'button';
  btnCloseMode.className = 'pixel-btn secondary';
  btnCloseMode.textContent = 'CLOSE';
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
  promoTitle.textContent = 'PROMOTE PAWN';

  const promoSub = document.createElement('div');
  promoSub.className = 'hud-modal-sub';
  promoSub.textContent = 'CHOOSE ASCENSION PIECE';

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
  promoCancel.textContent = 'CANCEL';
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
  playAgainBtn.textContent = 'PLAY AGAIN';
  playAgainBtn.addEventListener('click', () => {
    lastGameOverDismissed = false;
    if (callbacks.onReset) callbacks.onReset();
  });

  const inspectBtn = document.createElement('button');
  inspectBtn.type = 'button';
  inspectBtn.className = 'pixel-btn secondary';
  inspectBtn.textContent = 'BOARD';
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

  dom = {
    turnPill,
    turnLabel: turnPill.querySelector('.turn-label'),
    modeBtn,
    muteBtn,
    statusText,
    dock,
    banner,
    thinkPill,
    thinkLabel: thinkPill.querySelector('.think-label'),
    promoBackdrop,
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

function renderArcaneDock(state, uiState) {
  const dock = dom.dock;
  if (!dock) return;

  dock.innerHTML = '';
  dock.className = '';

  const isOver =
    state.status === 'CHECKMATE' ||
    state.status === 'STALEMATE' ||
    state.status === 'DRAW';

  const mode = uiState.mode || 'NORMAL';

  // MODE 1: TACTICAL SURGE POPUP (after Fork / Discovered Attack)
  if (mode === 'SURGE' && uiState.activeSurge && !isOver) {
    dock.classList.add('mode-surge');
    const surge = uiState.activeSurge;
    const ownerLabel = surge.color === 'w' ? 'WHITE' : 'BLACK';

    const info = document.createElement('div');
    info.className = 'dock-info';
    if (surge.type === 'CHAIN_LIGHT') {
      const targetSq = uiState.selectedTargetSq;
      const targetStr = targetSq >= 0 ? sqToAlgebraic(targetSq) : 'TAP TARGET';
      info.innerHTML = `<strong>SURGE (${ownerLabel}):</strong> CHAIN LIGHTNING (${surge.cost}M) → FREEZE ${targetStr} 1T`;
    } else {
      const srcStr = sqToAlgebraic(surge.sourceSq);
      info.innerHTML = `<strong>SURGE (${ownerLabel}):</strong> PHASE SHIFT (${surge.cost}M) → PHASE ${srcStr} 1T`;
    }
    dock.appendChild(info);

    const row = document.createElement('div');
    row.className = 'dock-row';
    const canConfirm =
      surge.type === 'PHASE_SHIFT' ||
      (typeof uiState.selectedTargetSq === 'number' && uiState.selectedTargetSq >= 0);

    row.appendChild(
      makeBtn(
        `CAST ${surge.type === 'CHAIN_LIGHT' ? 'FREEZE' : 'PHASE'} (-${surge.cost}M)`,
        'pixel-btn arcane ready-glow',
        () => callbacks.onConfirmSurge && callbacks.onConfirmSurge(),
        !canConfirm
      )
    );
    row.appendChild(
      makeBtn(
        'SKIP',
        'pixel-btn secondary compact',
        () => callbacks.onSkipSurge && callbacks.onSkipSurge()
      )
    );
    dock.appendChild(row);
    return;
  }

  // MODE 2: MAJOR RITUAL TARGETING & PREVIEW (Anti-Misclick)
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
        chip.textContent = `${r.type === 'RAILGUN' ? 'RAILGUN' : 'VOID'} ${r.cost}M`;
        chip.addEventListener('click', () => {
          if (callbacks.onPickRitual) callbacks.onPickRitual(r.id);
        });
        chips.appendChild(chip);
      }
      dock.appendChild(chips);
    }

    const info = document.createElement('div');
    info.className = 'dock-info';
    info.innerHTML = uiState.ritualPreviewText || '<strong>TAP HIGHLIGHTED TARGET</strong>';
    dock.appendChild(info);

    const row = document.createElement('div');
    row.className = 'dock-row';
    if (active && active.type === 'RAILGUN' && (active.rays || []).filter((r) => r.hasEnemyTarget).length > 1) {
      row.appendChild(
        makeBtn(
          'AIM ⇄',
          'pixel-btn secondary compact',
          () => callbacks.onCycleRailgunRay && callbacks.onCycleRailgunRay()
        )
      );
    }
    row.appendChild(
      makeBtn(
        active ? `CONFIRM CAST (-${active.cost}M)` : 'CONFIRM CAST',
        'pixel-btn ready-glow',
        () => callbacks.onConfirmRitual && callbacks.onConfirmRitual(),
        !uiState.canConfirmRitual
      )
    );
    row.appendChild(
      makeBtn(
        'CANCEL',
        'pixel-btn secondary compact',
        () => callbacks.onCancelMode && callbacks.onCancelMode()
      )
    );
    dock.appendChild(row);
    return;
  }

  // MODE 3: SOUL BURN SACRIFICE PREVIEW (Anti-Misclick)
  if (mode === 'SOUL_BURN' && !isOver) {
    dock.classList.add('mode-burn');
    const sq = uiState.selectedBurnSq;
    const piece = sq >= 0 ? state.board[sq] : null;
    const info = document.createElement('div');
    info.className = 'dock-info';
    if (piece) {
      const val = PIECE_MANA_VALUE[piece.type] || 0;
      const nextMana = Math.min(MAX_MANA, (state.mana[state.turn] || 0) + val);
      info.innerHTML = `<strong>SOUL BURN:</strong> ${PIECE_NAMES[piece.type]}@${sqToAlgebraic(sq)} → +${val}M (${nextMana}/${MAX_MANA})`;
    } else {
      info.innerHTML = '<strong>SOUL BURN:</strong> TAP AN OWN PIECE TO HARVEST MANA';
    }
    dock.appendChild(info);

    const row = document.createElement('div');
    row.className = 'dock-row';
    row.appendChild(
      makeBtn(
        'CONFIRM BURN',
        'pixel-btn burn',
        () => callbacks.onConfirmBurn && callbacks.onConfirmBurn(),
        !piece
      )
    );
    row.appendChild(
      makeBtn(
        'CANCEL',
        'pixel-btn secondary compact',
        () => callbacks.onCancelMode && callbacks.onCancelMode()
      )
    );
    dock.appendChild(row);
    return;
  }

  // MODE 0: NORMAL PLAY DOCK (Mana + QoL Undo/Flip/Reset/Menu + CAST RITUAL + SOUL BURN)
  const chips = document.createElement('div');
  chips.className = 'mana-chips';
  chips.innerHTML =
    `<span class="mana-chip chip-w">W ${state.mana.w}/${MAX_MANA}M</span>` +
    `<span class="mana-chip chip-b">B ${state.mana.b}/${MAX_MANA}M</span>`;

  const qolRow = document.createElement('div');
  qolRow.className = 'qol-row';
  const botBusy = Boolean(uiState.botThinking);

  qolRow.appendChild(
    makeBtn(
      'UNDO',
      'pixel-btn secondary qol-btn',
      () => callbacks.onUndo && callbacks.onUndo(),
      botBusy || !uiState.canUndo
    )
  );
  qolRow.appendChild(
    makeBtn(
      'FLIP',
      `pixel-btn secondary qol-btn ${uiState.flipped ? 'is-active' : ''}`,
      () => callbacks.onToggleFlip && callbacks.onToggleFlip()
    )
  );
  qolRow.appendChild(
    makeBtn(
      'RESET',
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
  dock.appendChild(chips);

  const castable = uiState.castableRituals || [];
  const chargingCount = uiState.chargingCount || 0;
  const canBurn = !isOver && !botBusy && (uiState.legalBurnCount || 0) > 0;

  let castLabel = 'CAST RITUAL';
  let castClass = 'pixel-btn';
  if (botBusy) {
    castLabel = 'BOT THINKING...';
  } else if (castable.length === 1) {
    const r = castable[0];
    castLabel = `${r.type === 'RAILGUN' ? 'RAILGUN' : 'VOID'} (${r.cost}M)`;
    castClass = 'pixel-btn ready-glow';
  } else if (castable.length > 1) {
    castLabel = `CAST RITUAL (${castable.length})`;
    castClass = 'pixel-btn ready-glow';
  } else if (chargingCount > 0) {
    castLabel = `CHARGING (${chargingCount})`;
  }

  const row = document.createElement('div');
  row.className = 'dock-row';
  row.appendChild(
    makeBtn(
      castLabel,
      castClass,
      () => callbacks.onOpenRitualMode && callbacks.onOpenRitualMode(),
      isOver || botBusy || castable.length === 0
    )
  );
  row.appendChild(
    makeBtn(
      'SOUL BURN',
      'pixel-btn burn compact',
      () => callbacks.onOpenBurnMode && callbacks.onOpenBurnMode(),
      !canBurn
    )
  );
  dock.appendChild(row);
}

export function renderHud(state, uiState = {}) {
  if (!dom || !state) return;

  const isWhite = state.turn === 'w';
  const sideLabel = isWhite ? 'WHITE' : 'BLACK';

  dom.turnPill.className = `turn-pill ${isWhite ? 'turn-w' : 'turn-b'}`;
  dom.turnLabel.textContent = uiState.botThinking ? 'AI...' : sideLabel;

  if (dom.modeBtn && uiState.matchConfig) {
    const mc = uiState.matchConfig;
    if (mc.gameMode === 'puzzle') {
      dom.modeBtn.textContent = 'PZL';
      dom.modeBtn.classList.add('is-ai');
    } else if (mc.gameMode === 'ai') {
      const lv = AI_LEVEL_META.find((m) => m.id === mc.difficulty) || AI_LEVEL_META[1];
      dom.modeBtn.textContent = `AI:${lv.short}`;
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
      dom.thinkLabel.textContent = `${lv.label} THINKING`;
    }
  }

  if (dom.muteBtn && typeof uiState.muted === 'boolean') {
    dom.muteBtn.textContent = uiState.muted ? 'MUTE' : 'SFX';
    dom.muteBtn.classList.toggle('is-muted', uiState.muted);
  }

  // Render Arcane Dock
  renderArcaneDock(state, uiState);

  // Bottom bar status line (or Mini-Inspector tooltip)
  const lastHist = state.history.length > 0 ? state.history[state.history.length - 1] : null;
  const lastNote = lastHist ? `${lastHist.notation} • ` : '';

  dom.statusText.classList.remove('is-check', 'is-gameover', 'is-inspect');
  if (state.status === 'CHECKMATE') {
    const winnerLabel = state.winner === 'w' ? 'WHITE' : 'BLACK';
    dom.statusText.textContent = `CHECKMATE • ${winnerLabel} WINS!`;
    dom.statusText.classList.add('is-gameover');
  } else if (state.status === 'STALEMATE') {
    dom.statusText.textContent = 'STALEMATE • DRAW';
    dom.statusText.classList.add('is-gameover');
  } else if (state.status === 'DRAW') {
    dom.statusText.textContent = 'DRAW • INSUFFICIENT MATERIAL';
    dom.statusText.classList.add('is-gameover');
  } else if (uiState.inspectorText) {
    dom.statusText.textContent = uiState.inspectorText;
    dom.statusText.classList.add('is-inspect');
  } else if (state.status === 'CHECK') {
    dom.statusText.textContent = `${lastNote}CHECK! ${sideLabel} KING IN DANGER`;
    dom.statusText.classList.add('is-check');
  } else {
    dom.statusText.textContent = `T${state.turnNumber} • ${lastNote}${sideLabel} TO MOVE`;
  }

  // Promotion Modal visibility
  const pendingPromo = uiState.pendingPromotion || null;
  if (pendingPromo) {
    paintPromotionIcons(pendingPromo.color);
    dom.promoBackdrop.classList.add('open');
  } else {
    dom.promoBackdrop.classList.remove('open');
  }

  // Game Over Modal visibility
  const isOver =
    state.status === 'CHECKMATE' ||
    state.status === 'STALEMATE' ||
    state.status === 'DRAW';

  if (!isOver) {
    lastGameOverDismissed = false;
    dom.goBackdrop.classList.remove('open');
  } else if (!lastGameOverDismissed) {
    if (state.status === 'CHECKMATE') {
      const winnerLabel = state.winner === 'w' ? 'WHITE' : 'BLACK';
      dom.goTitle.textContent = 'CHECKMATE!';
      dom.goSub.textContent = `${winnerLabel} CLAIMS THE THRONE`;
    } else if (state.status === 'STALEMATE') {
      dom.goTitle.textContent = 'STALEMATE';
      dom.goSub.textContent = 'NO LEGAL MOVES • MATCH DRAW';
    } else {
      dom.goTitle.textContent = 'DRAW';
      dom.goSub.textContent = 'INSUFFICIENT MATERIAL';
    }
    dom.goMeta.textContent = `TURN ${state.turnNumber} • ${state.history.length} PLIES`;
    dom.goBackdrop.classList.add('open');
  }
}
