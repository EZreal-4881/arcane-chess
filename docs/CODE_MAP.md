# ARCANE CHESS (2D PIXEL EDITION) — MASTER CODE MAP

Sumber kebenaran arsitektur **Arcane Chess** (Geometric Ritual + Gambit Mana Chess) — **v1.0 Release Ready (Fase 0–5 Selesai)**.
Wajib dibaca sebelum memodifikasi modul mana pun. Peta historis per fase: [MAP_FASE_1.md](./MAP_FASE_1.md) · [MAP_FASE_2.md](./MAP_FASE_2.md) · [MAP_FASE_3.md](./MAP_FASE_3.md) · [MAP_FASE_4.md](./MAP_FASE_4.md) · [MAP_FASE_5.md](./MAP_FASE_5.md).

---

## 1. Aturan Keras (3 Hukum Emas + Pixel & Worker Guardrails)
- **Zero RNG:** 100% deterministik, nol `Math.random` di `js/core/` dan `js/ai/`.
- **Sovereign Ward:** Raja kebal eksekusi sihir (`RAILGUN`, `VOID_COLLAPSE`, `SOUL_BURN`, `CHAIN_LIGHT`); kemenangan tetap Skakmat.
- **Telegraph 1 Giliran:** Major Ritual (`RAILGUN`, `VOID_COLLAPSE`) hanya bisa di-cast jika `ready === true` (sudah terbentuk sebelum giliran pemain dimulai).
- **100% Code-Generated Pixel Art & Offline:** 0 aset gambar/MP3, 0 URL eksternal/CDN, 0 library render eksternal.
- **Grid Piksel Terkunci:** Virtual canvas `240x288` px, tile `24x24` px, board offset `(24, 48)`, sprite `16x18` px. Semua koordinat wajib integer (`| 0` / `Math.round`).

## 2. Batas Lapisan (Strict Layer Rules)
- `js/core/` → Hanya boleh import sesama `core/`. DILARANG sentuh Canvas/DOM/Audio.
- `js/render/` → Boleh baca `core/01, 02, 06`. DILARANG mutasi langsung `state.board` / `state.mana`.
- `js/vfx/` → Boleh akses `core/01, 06`, `render/10, 12`, dan sesama `vfx/`. DILARANG urus aturan catur.
- `js/audio/` → Hanya dengar `core/06`.
- `js/ai/` → Hanya import `core/` & sesama `ai/`. DILARANG sentuh DOM/Canvas (aman di Web Worker).
- `js/ui/` → `99-main.js` sebagai perakit utama semua modul.

---

## 3. Indeks Modul & Fungsi Lengkap (Semua `READY`)

### Core (`www/js/core/`) — 100% Pure JS
| File | Baris | Status | Export Utama |
| --- | ---: | :---: | --- |
| `core/01-config.js` | ~72 | `READY` | `GRID`, `MAX_MANA` (`12`), `PIECE_MANA_VALUE` (`p:1,n:3,b:3,r:5,q:9,k:0`), `RITUAL_DEFS` (16 definisi ritual v1+v2), `PALETTE`. |
| `core/02-state.js` | ~70 | `READY` | `sqToIdx`, `idxToSq`, `inBounds`, `createInitialState` (termasuk `prismMirrors`), `getState`, `setState`, `cloneState`. |
| `core/03-chess-rules.js` | ~640 | `READY` | `getLegalMoves`, `getAllLegalMoves`, `applyMove`, `isKingInCheck`, `isSquareAttacked`, `findKingSq`, `getGameStatus`, `isPieceFrozen`, `isPiecePhased`, `isTileBlocked`, `oppositeColor`, `sqToAlgebraic`. |
| `core/04-ritual-detect.js` | ~712 | `READY` | `scanBoardRituals` (v1+v2), `detectSoulTether`, `isPieceSoulTethered`, `detectAegisWalls`, `traceRailgunBeam`, `detectRailgunBatteries`, `detectVoidCollapseTriangles`, `detectTacticalSurges`. |
| `core/05-ritual-exec.js` | ~719 | `READY` | `harvestMana`, `tickStatuses`, `syncRitualsForTurn`, `applySanctuaryPulse`, `processChessMoveTurn`, `executeMajorRitual` (v1+v2 + Prism Parry 180°), `executeTacticalSurge` (v1+v2), `executeSoulBurn`, `getLegalSoulBurnSquares`. |
| `core/06-event-bus.js` | ~20 | `READY` | `on`, `off`, `emit`. |
| `core/07-spells-v2.js` | ~700 | `READY` | Zero-GC single-pass detectors & executors untuk 10 spell baru (`BASTION_LINK`, `ECLIPSE_CROSS`, `SIPHON_LANCE`, `SHADOW_STEP`, `QUANTUM_SWAP`, `PRISM_PARRY`, `OBELISK_SEAL`, `GRAVITY_WELL`, `BLOOD_CORONATION`, `SOLAR_FLARE`) + `checkPrismParryCounter`, `applyPassiveAuraHooksOnMove`, `tickPrismMirrors`. |

### Render (`www/js/render/`) — Canvas 2D Integer-Only
| File | Baris | Status | Export Utama |
| --- | ---: | :---: | --- |
| `render/10-pixel-canvas.js` | ~101 | `READY` | `initPixelCanvas`, `getCtx`, `triggerShake`, `triggerDirectionalPunch`, `triggerHitstop`, `triggerFlash`, `startLoop`. |
| `render/11-board-render.js` | ~1146 | `READY` | `initBoardCache` (normal + flipped + Center Sanctum + Twin Stone Pillars), `setBoardFlipped`, `isBoardFlipped`, `drawBoard` (4 Braziers, Living Stone Frame, Soul Balance Bar, Turn Rune Pips, Ritual Totems, 1px Rim-Light), `drawBoardOverlays` (Tactical Hologram), `drawAltars` (Soul Trophy Tray + Material Lead, Liquid Shimmer, Ghost Drain/Gain, Cost Blink, Overcharge), `sqToPixel`, `pixelToSq`. |
| `render/12-pixel-sprites.js` | ~252 | `READY` | `initSpriteAtlas`, `getPiecePixels`, `getPieceAccentPixels`, `getSpriteCanvas`, `drawPiece(ctx, piece, tileX, tileY, offsetY?, liftPx?, alpha?, opts?)` (micro-squash, shakeX, Living Accent Gem glint). |
| `render/13-input-touch.js` | ~102 | `READY` | `clientToVirtual(canvasEl, clientX, clientY)`, `initTouchInput(canvasEl, handlers)`. |
| `render/14-pixel-assets.js` | ~354 | `READY` | `initPixelAssets`, `drawMiniTrophy` (`5x6px` mini captured pieces), `drawRitualTotem` (`7x7px` Aegis/Tether/Railgun/Void), `renderGuardianPortrait` (`20x24px` animated Solar Sentinel / Void Acolyte / Runic Mask Mage / Astral Lich). |

### VFX (`www/js/vfx/` & `www/js/vfx/spells/`) — Static Pools, 0 `shadowBlur`
| File | Baris | Status | Export Utama |
| --- | ---: | :---: | --- |
| `vfx/20-pixel-draw.js` | ~383 | `READY` | `setVfxFlipped`, `isVfxFlipped`, `sqCenterX/Y`, `sqOriginX/Y`, `drawPixelLine`, `drawPixelCircle`, `drawDitherRect`, `drawPixelLightning`, `drawPixelText`, `drawSuperVeil`, `drawChargeRays`, `drawOrbitGlyphs`, `drawStarFlare`. |
| `vfx/21-particle-pool.js` | ~475 | `READY` | **1,280-particle TypedArray SoA Engine** (`PARTICLE_POOL_SIZE = 1280`, `TEXT_POOL_SIZE = 32`, zero-GC, fillStyle-batched), `spawnBurst`, `spawnRingBurst`, `spawnVortex`, `spawnHomingStream`, `spawnFloatingText`, `spawnPixelDissolve`, `updateParticles`, `renderParticles`. |
| `vfx/22-aura-layer.js` | ~353 | `READY` | `renderAuras`, `renderForegroundAuras` (v1+v2 Auras: `AEGIS_WALL`, `SOUL_TETHER`, `BASTION_LINK`, `ECLIPSE_CROSS`, `prismMirrors` + Telegraph semua Major Ritual). |
| `vfx/23-spell-fx.js` | ~330 | `READY` | `SPELL_POOL_SIZE` (`16`), `SPELL_REGISTRY` (17 animasi spell termasuk 10 spell baru & `CHECKMATE_CROWN`). |
| `vfx/24-board-juice.js` | ~661 | `READY` | `initBoardJuice`, `clearBoardJuice`, `triggerSummonCascade`, `triggerTurnSweep`, `triggerPromotionPillar`, `triggerCaptureRipple`, `spawnAfterimage`, `syncBoardJuiceState`, `getPieceJuiceProps`, `getTurnSweepState`, `updateBoardJuice`, `renderBoardJuiceUnder`, `renderBoardJuiceOver` (Summon Cascade, Danger `!`, Promotion Pillar, Capture Ripple, Checkmate 2-Bit Noir Kill-Cam). |
| `vfx/25-ambient-sanctuary.js` | ~232 | `READY` | `initAmbientSanctuary`, `triggerSanctuarySurge`, `updateAndRenderAmbientSanctuary` (kanvas latar layar penuh `160x288` katedral batu, Astrolabe berputar, partikel aether, vignette Check & shockwave spell v1+v2). |
| `vfx/spells/railgun-fx.js` | ~238 | `READY` | Max-spectacle `RAILGUN` (`0.46s` charge, `1.38s` total): Super-Veil, Vortex, Charge Rays, 4-layer beam, recoil + 180° Prism Parry reflection. |
| `vfx/spells/void-collapse-fx.js` | ~193 | `READY` | Max-spectacle `VOID_COLLAPSE` (`0.52s` charge, `1.48s` total): Super-Veil, spiral vortex, singularity black hole & accretion rings. |
| `vfx/spells/surge-and-pulse-fx.js` | ~331 | `READY` | Max-spectacle `CHAIN_LIGHT`, `PHASE_SHIFT`, `SANCTUARY_PULSE`, `SOUL_BURN` dengan Super-Veil, charge rays, orbit glyphs & ring burst. |
| `vfx/spells/v2-spells-fx.js` | ~605 | `READY` | Koreografi penuh 3-babak untuk seluruh 10 spell v2 (`BASTION_TRIGGER`, `ECLIPSE_DRAIN`, `SIPHON_LANCE`, `SHADOW_STEP`, `QUANTUM_SWAP`, `PRISM_PARRY`, `OBELISK_SEAL`, `GRAVITY_WELL`, `BLOOD_CORONATION`, `SOLAR_FLARE`). |

### Audio & AI (`www/js/audio/`, `www/js/ai/`)
| File | Baris | Status | Export Utama |
| --- | ---: | :---: | --- |
| `audio/30-chiptune-sfx.js` | ~455 | `READY` | `initAudio`, `playSfx` (29 patch Web Audio API 0 KB MP3 untuk semua 16 spell v1+v2, `prism_reflect`, pitch bobot bidak & `promote`), `isMuted`, `setMuted`, `toggleMute`. |
| `ai/40-bot-eval.js` | ~399 | `READY` | `MATERIAL_CP`, `AI_PROFILES` (`novice`, `arcanist`, `archmage`), `getAiProfile`, `evaluateState`, `scoreActionForOrdering`. |
| `ai/41-bot-worker.js` | ~440 | `READY` | `AI_PROFILES`, `generateCandidateActions`, `chooseBestAction`, plus Web Worker `self.onmessage` terisolasi. |

### UI, Styles, Config & Tests (`www/js/ui/`, `www/css/`, `tests/`, root)
| File | Baris | Status | Peran / Export Utama |
| --- | ---: | :---: | --- |
| `ui/50-hud.js` | ~1029 | `READY` | `initHud`, `renderHud`, `showBanner`, `tickHudPortraits` — Top bar (`Turn`, AI Rival Portrait, `MODE`, `?` Codex, `SFX`), `#bot-thinking`, `#arcane-dock-p2` (Player 2 Top Dock + Portrait + rotasi Tabletop `180°`), `#arcane-dock` (Portrait + Mana + QoL + Cast/Burn/Surge), modal Mode/Promosi/Game Over. |
| `ui/51-title-codex.js` | ~596 | `READY` | `QUICK_PUZZLES`, `buildPuzzleState`, `initTitleAndCodex`, `showTitleScreen`, `hideTitleScreen`, `openCodex`, `closeCodex`. |
| `ui/99-main.js` | ~1952 | `READY` | Perakit utama seluruh modul: Ambient Sanctuary, Dual-Dock 2P + Tabletop 180°, VS AI Worker (post-spell beat delay) + fallback, Quick Puzzles, Undo, Flip lockstep, Tactical Hologram, Signature Movement, Portraits, VFX, Audio, EventBus. |
| `www/index.html` | ~30 | `READY` | Shell aplikasi mobile `viewport-fit=cover` + `#ambient-bg-canvas`, tanpa aset/CDN eksternal. |
| `www/css/01-base.css` | ~111 | `READY` | Layout `100dvh`, `#ambient-bg-canvas` full-viewport, ornate 16-bit panel bevel, scaling kanvas 16:9–21:9 (termasuk `#app.is-2p-dual`). |
| `www/css/02-hud.css` | ~799 | `READY` | Styling pixel-art HUD, Guardian Portraits, Title Screen, Arcane Codex, `#arcane-dock` & `#arcane-dock-p2` (`.is-rotated-180`), modal & indikator bot berpikir. |
| `capacitor.config.json` | ~12 | `READY` | Konfigurasi Capacitor Android (`https` scheme, `webDir: "www"`, `#0c0a14`). |
| `.github/workflows/build-apk.yml` | ~50 | `READY` | CI Node 22 + Java 17: jalankan 3 test suite → `cap add/sync android` → `assembleDebug` → upload APK. |
| `tests/test-chess-rules.mjs` | ~377 | `READY` | 16 tes unit aturan catur + status arcane + Perft 1–3. |
| `tests/test-fase2-rituals.mjs` | ~429 | `READY` | 10 tes unit Blood Harvest, Soul Tether, Aegis Wall, Telegraph 1T, Sovereign Ward, ritual & turn decay. |
| `tests/test-fase4-ai.mjs` | ~250 | `READY` | 7 tes unit evaluator, 3 level AI, timeout, Railgun offense/defense, Checkmate-1, Fork+Surge, self-play. |
| `tests/test-fase6-spells-v2.mjs` | ~216 | `READY` | 10 tes unit untuk seluruh 10 spell baru v2 (termasuk Prism Parry 180°, Sovereign Ward Gravity Well, Solar Flare cleanse & Siphon Lance). |

---

## 4. Kontrak State, `localStorage` Keys & Protokol Worker

### State Inti (`core/02-state.js`)
`board[0..63]` (`0=a8`, `63=h1`), `turn` (`'w'|'b'`), `turnNumber`, `mana: { w, b }` (`0..12`), `enPassantSq`, `statuses: { frozen, phased, blockedTiles }`, `rituals: { auras, armed, pendingSurges }`, `status`, `winner`, `history`, `lastEffect`.

### `localStorage` Keys (Semua Dibungkus `try/catch`)
| Key | Pemilik File | Bentuk Data |
| --- | --- | --- |
| `arcane_chess_muted` | `audio/30-chiptune-sfx.js` | `'1'` (muted) atau `'0'` (aktif) |
| `arcane_chess_prefs_v1` | `ui/99-main.js` | `{ gameMode: '2p'\|'ai', difficulty: 'novice'\|'arcanist'\|'archmage', humanColor: 'w'\|'b', flipped: boolean, tabletop2p: boolean }` |
| `arcane_chess_stats_v1` | `ui/99-main.js` | `{ matches, humanWins, botWins, draws, spellsCast, puzzlesSolved: string[] }` |

### Protokol Web Worker (`ui/99-main.js` ↔ `ai/41-bot-worker.js`)
- URL aman `localhost` & Capacitor: `new Worker(new URL('../ai/41-bot-worker.js', import.meta.url), { type: 'module' })` (fallback otomatis ke `chooseBestAction()` via `setTimeout`).
- **Request:** `{ type: 'THINK', requestId, state, difficulty, aiColor, timeBudgetMs }`
- **Response:** `{ type: 'BEST_ACTION', requestId, action, followUpSurge, quip, stats }` atau `{ type: 'ERROR', requestId, message }`

---

## 5. Peta Event (`core/06-event-bus.js`)

| Event | Payload Utama | Dipicu di (`ui/99-main.js`) | Didengar di |
| --- | --- | --- | --- |
| `PIECE_CAPTURED` | `{ piece, sq, byColor, cause, manaHarvested, tetherBlockedMana, state }` | `commitMove`, `commitMajorRitualDirect` | `vfx/23-spell-fx.js`, `audio/30-chiptune-sfx.js`, `ui/99-main.js` (puzzle check) |
| `MOVE_MADE` | `{ move, prevState, state }` | `commitMove` | `audio/30-chiptune-sfx.js` |
| `RITUALS_UPDATED` | `{ auras, armed, pendingSurges, disruptedRituals, state }` | semua commit, `performUndo`, `loadBoardState`, `boot` | `vfx/23-spell-fx.js`, `audio/30-chiptune-sfx.js` |
| `SPELL_CAST` | `{ spellType, color, manaSpent, casterSquares?, beamSquares?, triangleSquares?, sourceSq?, targetSq?, destroyed?, pushed?, blockedTilesAdded?, blockedBy?, blockedSq?, state }` | `commitMove` (Sanctuary), `commitMajorRitualDirect`, `commitTacticalSurge`, `commitBotSurge` | `vfx/23-spell-fx.js`, `audio/30-chiptune-sfx.js`, `ui/99-main.js` (stats + puzzle check) |
| `SOUL_BURN` | `{ color, sq, piece, manaGained, newMana, state }` | `commitSoulBurnDirect` | `vfx/23-spell-fx.js`, `audio/30-chiptune-sfx.js` |
| `STATE_CHANGED` | `{ reason: 'MOVE'\|'RITUAL'\|'SURGE'\|'SOUL_BURN'\|'UNDO'\|'RESET', state }` | semua commit, `performUndo`, `loadBoardState` | `ui/99-main.js` (HUD + trigger bot kecuali `'UNDO'`), `vfx/23-spell-fx.js` |
| `GAME_OVER` | `{ status, winner, defeatedKingSq, attackerSquares?, escapeSquares?, state }` | `emitGameOver` | `ui/99-main.js` (stats + deferred modal), `vfx/23-spell-fx.js` (`CHECKMATE_CROWN`), `vfx/24-board-juice.js` (2-Bit Noir Kill-Cam), `audio/30-chiptune-sfx.js` |

---

## 6. Tabel Navigasi Cepat (Maintenance Bug & Tambah Fitur)

| Jika ada bug X / mau ubah atau tambah Y | Langsung buka File | Fungsi / Bagian Spesifik |
| --- | --- | --- |
| Bug gerak bidak, rokade, en passant, promosi, pin/skak, atau skakmat | `www/js/core/03-chess-rules.js` | `generatePseudoLegalMovesForSquare`, `isSquareAttacked`, `leavesKingInCheck`, `getGameStatus`, `applyMove` |
| Bug deteksi 6 pola ritual (`AEGIS_WALL`, `SOUL_TETHER`, `RAILGUN`, `VOID_COLLAPSE`, `CHAIN_LIGHT`, `PHASE_SHIFT`) | `www/js/core/04-ritual-detect.js` | `detectSoulTether`, `detectAegisWalls`, `traceRailgunBeam`, `detectRailgunBatteries`, `detectVoidCollapseTriangles`, `detectTacticalSurges` |
| Bug Blood Harvest, Telegraph 1T, turn decay, Sanctuary Pulse, atau Soul Burn | `www/js/core/05-ritual-exec.js` | `harvestMana`, `tickStatuses`, `syncRitualsForTurn`, `applySanctuaryPulse`, `processChessMoveTurn`, `executeMajorRitual`, `executeTacticalSurge`, `executeSoulBurn` |
| Ubah bobot heuristik AI, kepribadian level, atau quip RPG | `www/js/ai/40-bot-eval.js` | `AI_PROFILES`, `estimateRitualPotential`, `evaluateState`, `scoreActionForOrdering` |
| Ubah kedalaman pencarian, timeout, atau aksi kandidat Worker AI | `www/js/ai/41-bot-worker.js` | `generateCandidateActions`, `resolveBestSurge`, `chooseBestAction`, `self.onmessage` |
| Bug Flip Board, koordinat sentuh, atau orientasi altar Mana | `render/11-board-render.js`, `render/13-input-touch.js`, `vfx/20-pixel-draw.js`, `vfx/21-particle-pool.js` | `setBoardFlipped`, `sqToPixel`, `pixelToSq`, `clientToVirtual`, `setVfxFlipped`, `getAltarTargetY` |
| Bug Undo, stats/prefs `localStorage`, atau sinkronisasi giliran VS Bot | `www/js/ui/99-main.js` | `performUndo`, `loadPrefsAndStats`, `savePrefs`, `saveStats`, `scheduleBotTurn`, `executeBotDecision` |
| Ubah Title Screen, Arcane Codex, atau tambah Quick Puzzle baru | `www/js/ui/51-title-codex.js` | `QUICK_PUZZLES`, `CODEX_TABS`, `drawCodexDiagram`, `initTitleAndCodex` |
| Ubah HUD 1-tangan, tombol QoL (`UNDO`/`FLIP`/`RESET`/`MENU`), atau layout mobile 16:9–20:9 | `www/js/ui/50-hud.js`, `www/css/01-base.css`, `www/css/02-hud.css` | `initHud`, `renderArcaneDock`, `#game-canvas`, `#arcane-dock` |
| Ubah efek Pixel-Dissolve, aura persisten, koreografi spell, atau Checkmate Shatter | `www/js/vfx/20`–`23` & `vfx/spells/*.js` | `spawnPixelDissolve`, `renderAuras`, `SPELL_REGISTRY` (`CHECKMATE_CROWN`) |
| Ubah patch SFX chiptune atau perilaku Mute & auto-unlock | `www/js/audio/30-chiptune-sfx.js` | `playSfx`, `initAudio`, `toggleMute` |
| Ubah build APK Android / CI GitHub Actions | `capacitor.config.json`, `.github/workflows/build-apk.yml` | `webDir`, `androidScheme`, step test gate & `assembleDebug` |
| Verifikasi regresi penuh (33 tes) | `tests/test-*.mjs` | Jalankan `test-chess-rules.mjs`, `test-fase2-rituals.mjs`, `test-fase4-ai.mjs` via `node` |
