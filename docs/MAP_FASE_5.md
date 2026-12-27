# ARCANE CHESS — PETA FASE 5 (Polish, Arcane Codex & Android APK Release Audit)

Ringkasan finalisasi rilis **Arcane Chess (2D Pixel Edition)**: layar judul beranimasi piksel, panduan visual in-game (*Arcane Codex*), mode mini *Quick Puzzles*, QoL mobile lengkap (*Undo*, *Flip Board*, *Mute*, *Restart*, persistensi `localStorage`), efek *Checkmate Crown Shatter*, dan audit rilis Android APK Capacitor + GitHub Actions.

---

## 1. Daftar Fitur Final Fase 5

| Fitur | File Terkait | Deskripsi Singkat |
| --- | --- | --- |
| **Pixel Title Screen + Backdrop Animasi** | `ui/51-title-codex.js`, `css/02-hud.css` | Layar pembuka dengan kanvas starfield/mote piksel prosedural (berhenti otomatis saat ditutup = 0% CPU saat main), emblem sprite 3× (`R+K+Q`), ringkasan statistik persisten, peluncur cepat **Play vs Bot** (pilih level & warna), **Pass & Play (2P)**, **Quick Puzzles**, dan **Arcane Codex**. |
| **Arcane Codex (In-Game Guide)** | `ui/51-title-codex.js`, `ui/50-hud.js` | Grimoire 3 tab (`LAWS & MANA`, `MAJOR RITUALS`, `AURAS & SURGES`) lengkap dengan diagram mini piksel `48×48` prosedural untuk 6 pola ritual (`RAILGUN`, `VOID_COLLAPSE`, `AEGIS_WALL`, `SOUL_TETHER`, `CHAIN_LIGHT`, `PHASE_SHIFT`). Dapat dibuka dari Title Screen maupun tombol `?` di top bar kapan saja. |
| **Quick Arcane Puzzles (3 Tantangan)** | `ui/51-title-codex.js`, `ui/99-main.js` | 3 skenario taktis singkat langsung di papan hidup: *1. Piercing Railgun*, *2. Soul Tether Denial*, dan *3. Royal Fork Surge*, lengkap dengan deteksi selesai otomatis & lencana `★ [SOLVED]` tersimpan di `localStorage`. |
| **Undo Aman (2P, VS Bot & Puzzle)** | `ui/99-main.js`, `ui/50-hud.js` | Stack snapshot `undoStack` (maks 120 ply). Di mode 2P/Puzzle membatalkan 1 langkah; di mode VS AI membatalkan pencarian Worker aktif dan mundur tepat ke giliran pemain manusia sebelumnya tanpa race condition. |
| **Flip Board 180° Sinkron Penuh** | `render/11-board-render.js`, `vfx/20-pixel-draw.js`, `vfx/21-particle-pool.js`, `ui/99-main.js` | Memutar papan, koordinat piksel (`1–8` & `h–a` di `boardCacheFlipped`), sentuhan `pixelToSq`, posisi altar Mana, semua aura, spell VFX, dan arah homing Blood Harvest secara serempak. |
| **Persistensi `localStorage` Aman** | `ui/99-main.js`, `audio/30-chiptune-sfx.js` | 3 key dibungkus `try/catch` aman untuk WebView ketat: `arcane_chess_prefs_v1`, `arcane_chess_stats_v1`, dan `arcane_chess_muted`. |
| **Checkmate Crown Shatter VFX** | `vfx/23-spell-fx.js`, `ui/99-main.js` | Saat `GAME_OVER` (`CHECKMATE`), `defeatedKingSq` memicu `CHECKMATE_CROWN`: hitstop 5f, shake, flash emas, pecahnya sprite Raja + 34 percikan mahkota emas + 2 gelombang kejut + teks `CHECKMATE!`. |

---

## 2. Hasil Audit Android WebView & Performa

1. **Responsivitas Layar Potret (16:9 s/d 20:9+, Notch & Gesture Bar):**
   - `#app` memakai `100dvh` dengan `max(env(safe-area-inset-*), 6px)` dan `overflow: hidden`.
   - `#game-canvas` memakai rumus adaptif `min(95vw, 440px, calc((100dvh - 182px - safe-area-top - safe-area-bottom) * (240 / 288)))` + `max-height: 100%` sehingga tidak pernah terpotong di layar pendek 16:9 (`360×640`) maupun layar panjang 20:9 ber-notch (`412×915`).
2. **100% Offline & Zero External Dependencies:**
   - Hasil grep seluruh `www/`: **0 URL `http://`/`https://`**, **0 CDN**, **0 file `.mp3`/`.wav`/`.png`/`.jpg`/`.webp`**.
3. **Zero `shadowBlur` & Koordinat Integer:**
   - Hasil grep `www/js/`: **0 `shadowBlur`**.
   - Verifikasi Flip Board 64 petak (normal & terbalik) + 3 Quick Puzzles + `CHECKMATE_CROWN`: **0 koordinat non-integer**.
4. **Strict Layer Purity:**
   - `www/js/core/`: **0 DOM/Canvas**, **0 `Math.random`**.
   - `www/js/ai/`: **0 DOM/Canvas**, **0 `Math.random`**.
5. **Regresi Penuh (33/33 Tes + Audit Fase 5 PASS):**
   - `tests/test-chess-rules.mjs`: **16/16 PASS** (termasuk Perft 1–3 = `20 / 400 / 8902`).
   - `tests/test-fase2-rituals.mjs`: **10/10 PASS**.
   - `tests/test-fase4-ai.mjs`: **7/7 PASS**.
   - Semua 21 file JS lulus `node --check`.

---

## 3. Checklist Rilis & Build APK Android

- [x] **`capacitor.config.json`**: `appId: "com.arcanechess.pixel"`, `webDir: "www"`, `server.androidScheme: "https"` (menjamin ES Modules, `type: "module"` Web Worker, dan `localStorage` berjalan normal di Android WebView), `android.backgroundColor: "#0c0a14"`, `allowMixedContent: false`.
- [x] **`.github/workflows/build-apk.yml`**:
  - Menggunakan Node.js **22** LTS & Java **17** Temurin.
  - Menjalankan automated test gate (`test-chess-rules.mjs`, `test-fase2-rituals.mjs`, `test-fase4-ai.mjs`) sebelum sinkronisasi Android.
  - Langkah `npx cap add android` dibuat idempoten (`if [ ! -d "android" ]`) lalu `npx cap sync android` → `./gradlew assembleDebug` → upload artifact `arcane-chess-debug-apk`.
- [x] **Fallback Web Worker:** Jika perangkat Android WebView lama membatasi module Worker, `99-main.js` otomatis beralih ke pencarian asinkron `setTimeout` tanpa error console.
- [x] **Web Audio Auto-Unlock:** `AudioContext` terbuka otomatis pada sentuhan pertama pemain tanpa peringatan *autoplay policy*.
