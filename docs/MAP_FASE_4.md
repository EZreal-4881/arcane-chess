# ARCANE CHESS — PETA FASE 4 (Ritual-Aware Chess AI Bot — Web Worker)

Ringkasan lengkap implementasi **Fase 4**: AI catur sadar Geometri Ritual & Gambit Mana (100% pure JS tanpa DOM/Canvas/RNG), pencarian Iterative-Deepening Minimax + Alpha-Beta Pruning di Web Worker, 3 tingkat kesulitan berkepribadian unik, komentar RPG retro saat melepas sihir, serta pemilih mode **VS AI Bot** / **Pass & Play (2P)**.

---

## 1. File yang Dibuat / Diubah

| File | Baris | Peran Singkat |
| --- | ---: | --- |
| `www/js/ai/40-bot-eval.js` | ~399 | Evaluator heuristik murni (`evaluateState`, `scoreActionForOrdering`, `AI_PROFILES`, `getAiProfile`, `MATERIAL_CP`): menyatukan material + Piece-Square Tables + penalti/bonus `frozen`/`phased` + bobot Gambit Mana + ancaman/bonus `RAILGUN`/`VOID_COLLAPSE` asimetris + `AEGIS_WALL` + `SOUL_TETHER`. |
| `www/js/ai/41-bot-worker.js` | ~440 | Web Worker Iterative-Deepening Minimax + Alpha-Beta Pruning + move ordering (`chooseBestAction`, `generateCandidateActions`). Mempertimbangkan langkah catur (`MOVE`), Major Ritual (`MAJOR_RITUAL`), Tactical Surge (`followUpSurge`: `CHAIN_LIGHT`/`PHASE_SHIFT`), dan `SOUL_BURN`, lengkap dengan `// GUARD:` isolasi Worker & batas timeout ketat. |
| `www/js/ui/50-hud.js` | ~730 | Menambah tombol `MODE` (`2P` / `AI:NOV` / `AI:ARC` / `AI:MAG`), modal **Match Setup** (pilih 2P vs VS AI, kesulitan, warna Putih/Hitam), dan indikator pixel non-blocking `#bot-thinking` saat bot berpikir. |
| `www/css/02-hud.css` | ~474 | Styling pixel-art untuk `.bot-thinking-pill` (animasi 3 titik berkedip), tombol mode AI, dan modal pemilih mode/kesulitan. |
| `www/js/ui/99-main.js` | ~1368 | Integrasi penuh Web Worker (`new URL('../ai/41-bot-worker.js', import.meta.url)` — aman di `localhost` & Capacitor Android WebView), fallback otomatis jika WebView membatasi module Worker, watchdog timeout UI, eksekusi berantai untuk `followUpSurge`, dan banner komentar RPG bot. |
| `tests/test-fase4-ai.mjs` | ~250 | Suite uji Node.js (7 skenario kritis) memverifikasi heuristik, 3 level kesulitan, timeout, menembak Railgun, menghindari/memutus Railgun lawan, Skakmat 1 langkah, kombo Fork + Chain Lightning, dan 6-ply self-play. |

---

## 2. Bobot Heuristik & Profil Kesulitan (`40-bot-eval.js`)

- **Material (centipawn):** `P = 100`, `N = 320`, `B = 335`, `R = 500`, `Q = 900`, `K = 0` (`CHECKMATE = ±100000` dengan bonus jarak ply lebih cepat).
- **Status Bidak:** `frozen = -(35 + 14% material)`, `phased = +(35 + 10% material)`.
- **Evaluasi Asimetris Ritual (anti *horizon hoarding*):**
  - **Ritual Sendiri (Ofensif):** `ready + mana` = `32% potensi damage + 65`, `charging + mana` = `24% + 45`. Sengaja lebih rendah daripada hasil penghancuran aktual sehingga bot **selalu menembakkan** Railgun/Void Collapse yang menguntungkan alih-alih menahannya terus-menerus.
  - **Ritual Lawan (Defensif):** `ready + mana` = `-(85% potensi damage + 140)`, `charging + mana` = `-(68% + 110)` — mendorong bot segera menyingkirkan bidak mahal, memblokir jalur battery, atau membangun `AEGIS_WALL` (`+50 + 16×pion + 95` bila musuh mengancam ritual!).
- **Soul Tether:** Pin pada bidak musuh bernilai `+(32 + manaValue × tetherBonusPerMana)` — mendorong Archmage menge-pin bidak mahal sebelum memakannya agar lawan mendapat `0 Mana`.

| Level | `maxDepth` | `timeBudgetMs` | `manaValue` (+4M/6M) | `ritualWeight` | `tetherBonus/M` | `allowSoulBurn` | `surgeThreshold` | Kepribadian |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | --- |
| **Novice** | `2` | `600 ms` | `12` (+12) | `0.65×` | `10` | `false` | `70` | Impulsif, gampang terpancing Gambit Mana. |
| **Arcanist** | `3` | `900 ms` | `20` (+25) | `1.00×` | `24` | `true` | `25` | Seimbang, disiplin mematahkan ritual lawan. |
| **Archmage** | `4` | `1150 ms` | `26` (+35) | `1.30×` | `42` | `true` | `10` | Licik, rajin membangun Battery & menyegel Mana dengan Soul Tether. |

---

## 3. Protokol Pesan Web Worker (`99-main.js` ↔ `41-bot-worker.js`)

### Request (`99-main.js` → `41-bot-worker.js`)
```js
{
  type: 'THINK',
  requestId: number,         // Monotonic ID untuk membuang balasan basi (stale guard)
  state: GameState,          // Snapshot state aktif (02-state.js)
  difficulty: 'novice' | 'arcanist' | 'archmage',
  aiColor: 'w' | 'b',
  timeBudgetMs: number       // Batas waktu pencarian keras di dalam Worker
}
```

### Response (`41-bot-worker.js` → `99-main.js`)
```js
{
  type: 'BEST_ACTION',       // atau 'ERROR' { requestId, message }
  requestId: number,
  action:
    | { kind: 'MOVE', from: number, to: number, promotion: string | null }
    | { kind: 'MAJOR_RITUAL', ritualId: string, spellType: 'RAILGUN'|'VOID_COLLAPSE', rayIndex?, targetSq? }
    | { kind: 'SOUL_BURN', sq: number }
    | null,
  followUpSurge: null | { surgeId: string, spellType: 'CHAIN_LIGHT'|'PHASE_SHIFT', targetSq: number },
  quip: string | null,       // Komentar RPG 1 baris singkat saat bot melepas ritual/surge/burn
  stats: { depthReached: number, nodes: number, elapsedMs: number, score: number }
}
```

### Guard & Isolasi Web Worker (`// GUARD:`)
1. **Path Aman Localhost & Capacitor:** `new URL('../ai/41-bot-worker.js', import.meta.url)` — tidak bergantung pada path absolut `/js/...`.
2. **Isolasi Scope Dual-Env:** `41-bot-worker.js` hanya memasang `self.onmessage` saat `typeof self.postMessage === 'function' && typeof window === 'undefined'`, sehingga aman di-import langsung di Node.js untuk tes unit.
3. **Batas Waktu Ganda:** Cek deadline tiap 64 node di dalam Alpha-Beta (`timeBudgetMs`) + *UI watchdog timer* (`timeBudgetMs + 2200ms`) + `worker.terminate()` langsung saat `resetMatch()` atau ganti mode.
4. **Fallback Otomatis:** Jika WebView menolak `type: 'module'` Worker, `99-main.js` otomatis fallback ke `chooseBestAction()` via `setTimeout` dengan budget ringan (`<= 450ms`).
5. **Anti-Race Surge Manusia:** Jika manusia memicu popup Surge (`CHAIN_LIGHT` / `PHASE_SHIFT`), bot menunggu sampai manusia menekan `CAST` atau `SKIP` sebelum memulai giliran bot.

---

## 4. Hasil Verifikasi Node.js

- `node tests/test-chess-rules.mjs`: **16/16 PASS** (regresi Fase 1 + Perft 1–3).
- `node tests/test-fase2-rituals.mjs`: **10/10 PASS** (regresi Fase 2).
- `node tests/test-fase4-ai.mjs`: **7/7 PASS**:
  1. `evaluateState` simetris (`0` di posisi awal), memberi skor Mana (Archmage > Novice), dan bonus besar untuk `SOUL_TETHER` pada Ratu lawan.
  2. Ketiga level (`novice`, `arcanist`, `archmage`) selalu mengembalikan aksi legal dalam batas timeout.
  3. Bot menembakkan `RAILGUN` *armed* untuk menghancurkan Pion + Ratu lawan dan mengirim komentar RPG.
  4. Bot secara defensif menyingkirkan Ratu atau memutus garis saat lawan mengarahkan `RAILGUN` *charging* ke Ratunya.
  5. Bot langsung menemukan Skakmat dalam 1 langkah (`Ra8#`).
  6. Bot mengeksekusi Fork Kuda dan langsung merangkai Tactical Surge `CHAIN_LIGHT` untuk membekukan target.
  7. 6-ply self-play Bot vs Bot menghasilkan 100% transisi legal tanpa hang.
- Pemeriksaan statis: `node --check` semua file lulus, **0 DOM/Canvas** dan **0 `Math.random`** di `www/js/ai/`.

---

## 5. Cara Mengatur Kesulitan, Timeout, atau Menambah Ritual ke AI

- **Ubah kecepatan / kekuatan level:** edit `maxDepth`, `timeBudgetMs`, atau bobot (`manaValue`, `ritualWeight`, `tetherBonusPerMana`, `surgeThreshold`) di `AI_PROFILES` pada `www/js/ai/40-bot-eval.js`.
- **Ajarkan Ritual Baru ke Bot:**
  1. Tambahkan penilaian potensi ritual baru di `estimateRitualPotential()` (`www/js/ai/40-bot-eval.js`).
  2. Tambahkan generator kandidat aksinya di `generateCandidateActions()` (`www/js/ai/41-bot-worker.js`) & pastikan `applyAction()` memanggil eksekutornya di `05-ritual-exec.js`.
  3. Tambahkan komentar RPG opsionalnya di `AI_PROFILES.<level>.quips`.
