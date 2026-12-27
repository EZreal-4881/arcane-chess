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
| `core/01-config.js` | ~59 | `READY` | `GRID`, `MAX_MANA` (`12`), `PIECE_MANA_VALUE` (`p:1,n:3,b:3,r:5,q:9,k:0`), `RITUAL_DEFS`, `PALETTE`. |
| `core/02-state.js` | ~69 | `READY` | `sqToIdx`, `idxToSq`, `inBounds`, `createInitialState`, `getState`, `setState`, `cloneState`. |
| `core/03-chess-rules.js` | ~640 | `READY` | `getLegalMoves`, `getAllLegalMoves`, `applyMove`, `isKingInCheck`, `isSquareAttacked`, `findKingSq`, `getGameStatus`, `isPieceFrozen`, `isPiecePhased`, `isTileBlocked`, `oppositeColor`, `sqToAlgebraic`. |
| `core/04-ritual-detect.js` | ~692 | `READY` | `scanBoardRituals`, `detectSoulTether`, `isPieceSoulTethered`, `detectAegisWalls`, `traceRailgunBeam`, `detectRailgunBatteries`, `detectVoidCollapseTriangles`, `detectTacticalSurges`. |
| `core/05-ritual-exec.js` | ~667 | `READY` | `harvestMana`, `tickStatuses`, `syncRitualsForTurn`, `applySanctuaryPulse`, `processChessMoveTurn`, `executeMajorRitual`, `executeTacticalSurge`, `executeSoulBurn`, `getLegalSoulBurnSquares`. |
| `core/06-event-bus.js` | ~20 | `READY` | `on`, `off`, `emit`. |

### Render (`www/js/render/`) — Canvas 2D Integer-Only
| File | Baris | Status | Export Utama |
| --- | ---: | :---: | --- |
| `render/10-pixel-canvas.js` | ~88 | `READY` | `initPixelCanvas`, `getCtx`, `triggerShake`, `triggerHitstop`, `triggerFlash`, `startLoop`. |
| `render/11-board-render.js` | ~499 | `READY` | `initBoardCache` (normal + flipped), `setBoardFlipped`, `isBoardFlipped`, `drawBoard`, `drawBoardOverlays`, `drawAltars`, `sqToPixel`, `pixelToSq`. |
| `render/12-pixel-sprites.js` | ~216 | `READY` | `initSpriteAtlas`, `getPiecePixels`, `getSpriteCanvas`, `drawPiece(ctx, piece, tileX, tileY, offsetY?, liftPx?, alpha?)`. |
| `render/13-input-touch.js` | ~102 | `READY` | `clientToVirtual(canvasEl, clientX, clientY)`, `initTouchInput(canvasEl, handlers)`. |

### VFX (`www/js/vfx/` & `www/js/vfx/spells/`) — Static Pools, 0 `shadowBlur`
| File | Baris | Status | Export Utama |
| --- | ---: | :---: | --- |
| `vfx/20-pixel-draw.js` | ~326 | `READY` | `setVfxFlipped`, `isVfxFlipped`, `sqCenterX/Y`, `sqOriginX/Y`, `drawPixelLine`, `drawPixelCircle`, `drawDitherRect`, `drawPixelLightning`, `drawPixelText`. |
| `vfx/21-particle-pool.js` | ~356 | `READY` | `PARTICLE_POOL_SIZE` (`640`), `TEXT_POOL_SIZE` (`24`), `initParticlePool`, `clearParticles`, `spawnBurst`, `spawnFloatingText`, `spawnPixelDissolve`, `getAltarTargetX/Y`, `updateParticles`, `renderParticles`. |
| `vfx/22-aura-layer.js` | ~270 | `READY` | `renderAuras(ctx, state, elapsed)`, `renderForegroundAuras(ctx, state, elapsed)`. |
| `vfx/23-spell-fx.js` | ~251 | `READY` | `SPELL_POOL_SIZE` (`16`), `initSpellFx`, `playSpellFx`, `clearSpellFx`, `updateSpellFx`, `renderSpellFx` (termasuk `CHECKMATE_CROWN`). |
| `vfx/spells/railgun-fx.js` | ~128 | `READY` | `RAILGUN_DURATION`, `updateRailgunFx`, `renderRailgunFx`. |
| `vfx/spells/void-collapse-fx.js` | ~107 | `READY` | `VOID_DURATION`, `updateVoidCollapseFx`, `renderVoidCollapseFx`. |
| `vfx/spells/surge-and-pulse-fx.js` | ~220 | `READY` | `CHAIN_LIGHT`, `PHASE_SHIFT`, `SANCTUARY_PULSE`, `SOUL_BURN` update/render & durasi. |

### Audio & AI (`www/js/audio/`, `www/js/ai/`)
| File | Baris | Status | Export Utama |
| --- | ---: | :---: | --- |
| `audio/30-chiptune-sfx.js` | ~355 | `READY` | `initAudio`, `playSfx` (17 patch Web Audio API 0 KB MP3), `isMuted`, `setMuted`, `toggleMute`. |
| `ai/40-bot-eval.js` | ~399 | `READY` | `MATERIAL_CP`, `AI_PROFILES` (`novice`, `arcanist`, `archmage`), `getAiProfile`, `evaluateState`, `scoreActionForOrdering`. |
| `ai/41-bot-worker.js` | ~440 | `READY` | `AI_PROFILES`, `generateCandidateActions`, `chooseBestAction`, plus Web Worker `self.onmessage` terisolasi. |

### UI, Styles, Config & Tests (`www/js/ui/`, `www/css/`, `tests/`, root)
| File | Baris | Status | Peran / Export Utama |
| --- | ---: | :---: | --- |
| `ui/50-hud.js` | ~779 | `READY` | `initHud`, `renderHud`, `showBanner` — Top bar (`Turn`, `MODE`, `?` Codex, `SFX`), `#bot-thinking`, `#arcane-dock` (Mana, `UNDO`/`FLIP`/`RESET`/`MENU`, `CAST RITUAL`, `SOUL BURN`, Surge popup), modal Mode/Promosi/Game Over. |
| `ui/51-title-codex.js` | ~596 | `READY` | `QUICK_PUZZLES`, `buildPuzzleState`, `initTitleAndCodex`, `showTitleScreen`, `hideTitleScreen`, `openCodex`, `closeCodex`. |
| `ui/99-main.js` | ~1629 | `READY` | Perakit utama seluruh modul: Pass & Play, VS AI Web Worker + fallback, Quick Puzzles, Undo stack, Flip Board lockstep, `localStorage` prefs & stats, VFX pipeline, Audio, EventBus. |
| `www/index.html` | ~29 | `READY` | Shell aplikasi mobile `viewport-fit=cover`, tanpa aset/CDN eksternal. |
| `www/css/01-base.css` | ~92 | `READY` | Layout `100dvh`, safe-area notch/nav bar, scaling kanvas 16:9–21:9. |
| `www/css/02-hud.css` | ~670 | `READY` | Styling pixel-art HUD, Title Screen, Arcane Codex, `#arcane-dock`, modal & indikator bot berpikir. |
| `capacitor.config.json` | ~12 | `READY` | Konfigurasi Capacitor Android (`https` scheme, `webDir: "www"`, `#0c0a14`). |
| `.github/workflows/build-apk.yml` | ~50 | `READY` | CI Node 22 + Java 17: jalankan 3 test suite → `cap add/sync android` → `assembleDebug` → upload APK. |
| `tests/test-chess-rules.mjs` | ~377 | `READY` | 16 tes unit aturan catur + status arcane + Perft 1–3. |
| `tests/test-fase2-rituals.mjs` | ~429 | `READY` | 10 tes unit Blood Harvest, Soul Tether, Aegis Wall, Telegraph 1T, Sovereign Ward, ritual & turn decay. |
| `tests/test-fase4-ai.mjs` | ~250 | `READY` | 7 tes unit evaluator, 3 level AI, timeout, Railgun offense/defense, Checkmate-1, Fork+Surge, self-play. |

---

## 4. Kontrak State, `localStorage` Keys & Protokol Worker

### State Inti (`core/02-state.js`)
`board[0..63]` (`0=a8`, `63=h1`), `turn` (`'w'|'b'`), `turnNumber`, `mana: { w, b }` (`0..12`), `enPassantSq`, `statuses: { frozen, phased, blockedTiles }`, `rituals: { auras, armed, pendingSurges }`, `status`, `winner`, `history`, `lastEffect`.

### `localStorage` Keys (Semua Dibungkus `try/catch`)
| Key | Pemilik File | Bentuk Data |
| --- | --- | --- |
| `arcane_chess_muted` | `audio/30-chiptune-sfx.js` | `'1'` (muted) atau `'0'` (aktif) |
| `arcane_chess_prefs_v1` | `ui/99-main.js` | `{ gameMode: '2p'\|'ai', difficulty: 'novice'\|'arcanist'\|'archmage', humanColor: 'w'\|'b', flipped: boolean }` |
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
| `GAME_OVER` | `{ status, winner, defeatedKingSq, state }` | `emitGameOver` | `ui/99-main.js` (stats + modal), `vfx/23-spell-fx.js` (`CHECKMATE_CROWN`), `audio/30-chiptune-sfx.js` |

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
