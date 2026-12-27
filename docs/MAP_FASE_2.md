# ARCANE CHESS — PETA FASE 2 (Geometric Rituals & Gambit Mana Engine)

Ringkasan lengkap implementasi **Fase 2** (Deteksi Geometri Ritual, Gambit Mana / Blood Harvest, Eksekusi Major Ritual & Tactical Surge, Sanctuary Pulse, Soul Burn, UX 1-tangan anti salah pencet, dan verifikasi Node.js).

---

## 1. File yang Dibuat / Diubah

| File | Status | Peran Singkat |
| --- | --- | --- |
| `www/js/core/04-ritual-detect.js` | Diimplementasikan (`READY`, ~692 baris) | Pemindai pola geometris 100% deterministik (0% DOM/RNG): `SOUL_TETHER` (pin absolut), `AEGIS_WALL` (≥ 3 pion diagonal), `RAILGUN` (battery 2 slider segaris + tracing beam), `VOID_COLLAPSE` (Arcane Triangle 3 non-pion bersisi bersih), serta Tactical Surge `CHAIN_LIGHT` (Fork ≥ 2 musuh bernilai ≥ 3) & `PHASE_SHIFT` (Discovered Attack). |
| `www/js/core/05-ritual-exec.js` | Diimplementasikan (`READY`, ~667 baris) | Eksekutor mekanik sihir & Mana: `harvestMana` (Blood Harvest + blokir Soul Tether), `tickStatuses` (peluruhan giliran `frozen`/`phased`/`blockedTiles`), `syncRitualsForTurn` (Telegraph 1 Giliran & bonus Ritual Break), `applySanctuaryPulse` (bonus rokade 0 Mana), `processChessMoveTurn`, `executeMajorRitual`, `executeTacticalSurge`, `executeSoulBurn`, `getLegalSoulBurnSquares`. |
| `www/js/render/11-board-render.js` | Diperbarui (`READY`, ~592 baris) | Menambah angka Mana piksel `m:00/12` pada altar, indikator papan untuk `AEGIS_WALL`, `SOUL_TETHER`, `CHARGING`/`ARMED` ritual, angka sisa giliran pada `blockedTiles`, serta lapisan preview target sihir (`previewSquares` / `previewKinds`: jalur beam, korban, terblokir Aegis/Raja, kandidat pilih, target siap konfirmasi). |
| `www/js/ui/50-hud.js` | Diperbarui (`READY`, ~513 baris) | Menambah **One-Handed Arcane Action Dock** (`#arcane-dock`) dengan 4 mode kontekstual: Normal (Mana readout + `CAST RITUAL` + `SOUL BURN`), Surge popup cepat (`CAST FREEZE`/`PHASE` + `SKIP`), Ritual Target Preview (switcher ritual + `AIM ⇄` + `CONFIRM CAST` + `CANCEL`), Soul Burn Preview (`CONFIRM BURN` + `CANCEL`), plus Mini-Inspector di `#status-text`. |
| `www/css/02-hud.css` | Diperbarui (`READY`, ~366 baris) | Styling pixel-art untuk `#arcane-dock`, tombol denyut `.ready-glow`, chip Mana, chip pemilih ritual, dan penyesuaian tinggi kanvas mobile agar dock 1-tangan pas tanpa scroll. |
| `www/js/ui/99-main.js` | Diperbarui (`READY`, ~1042 baris) | Mengalihkan langkah catur ke `processChessMoveTurn`, menghubungkan mode `NORMAL`/`SURGE`/`RITUAL_TARGET`/`SOUL_BURN`, mengisi buffer preview zero-allocation, dan memancarkan event `PIECE_CAPTURED`, `RITUALS_UPDATED`, `SPELL_CAST`, `SOUL_BURN`, `MOVE_MADE`, `STATE_CHANGED`, `GAME_OVER` dengan payload koordinat lengkap untuk VFX Fase 3. |
| `tests/test-fase2-rituals.mjs` | Baru (~429 baris) | Suite verifikasi Node.js (10 skenario kritis) yang membuktikan seluruh 3 Hukum Emas, aturan ritual, dan peluruhan giliran. |

---

## 2. Ringkasan Aturan & Improvisasi yang Terpasang

### Aturan Inti Fase 2
- **Aura Pasif (0 Mana):**
  - `AEGIS_WALL`: komponen terhubung ≥ 3 pion sewarna secara diagonal → kebal hancur oleh sihir (`RAILGUN` & `VOID_COLLAPSE`) dan menghentikan tembusan `RAILGUN`.
  - `SOUL_TETHER`: bidak yang terkena *Absolute Pin* ke Raja sendiri → dilarang ikut ritual apa pun dan menghasilkan **0 Mana** jika dimakan/hancur.
- **Major Ritual (Wajib Telegraph 1 Giliran, menggantikan langkah catur):**
  - `RAILGUN` (4 Mana): battery 2 bidak geser segaris (`R+R`, `R+Q`, `Q+Q` ortogonal; `B+Q`, `B+B`, `Q+Q` diagonal) dengan jalur antar keduanya kosong & tidak terblokir → menghancurkan penghalang pertama dan 1 musuh non-Raja di belakangnya; berhenti total jika mengenai `AEGIS_WALL` atau Raja (*Sovereign Ward*).
  - `VOID_COLLAPSE` (6 Mana): segitiga 3 bidak non-pion (non-frozen, non-tethered) dengan semua titik kisi pada ketiga sisinya bersih dan ≥ 1 musuh (non-Raja, non-Aegis) ketat di dalam segitiga → menghancurkan 1 target & menyegel petak tersebut di `blockedTiles` selama **2 giliran**.
- **Tactical Surge (Muncul instan pasca-langkah jika Mana cukup, tidak membalik giliran):**
  - `CHAIN_LIGHT` (3 Mana): langkah menciptakan Fork ke ≥ 2 bidak musuh bernilai ≥ 3 (Raja dihitung sebagai *Royal Fork*, target beku dibatasi non-Raja) → membekukan 1 target 1 giliran (`frozen`).
  - `PHASE_SHIFT` (2 Mana): langkah menciptakan *Discovered Attack* dari bidak geser kawan di belakang petak asal → bidak yang bergerak menjadi `phased` (kebal dimakan, tetap memblokir) 1 giliran lawan.
- **Sanctuary Pulse (Bonus Rokade, 0 Mana):**
  - Mendorong semua bidak musuh dalam radius Chebyshev ≤ 2 dari petak baru Raja sejauh 1 petak menjauh (diproses dari cincin luar dist 2 ke dist 1 agar deterministik 100%, tidak mendorong ke petak terisi/terblokir/luar papan, dan tidak mendorong Raja lawan ke petak terserang).
- **Blood Harvest & Soul Burn:**
  - Bidak dimakan mengisi Mana pemiliknya (`P=1, N/B=3, R=5, Q=9`, cap `12`), kecuali sedang `SOUL_TETHER` (`0` Mana).
  - `SOUL_BURN` mengorbankan 1 bidak sendiri (non-Raja, tidak boleh meninggalkan Raja sendiri dalam skak) untuk panen Mana instan, menggantikan langkah normal.

### Improvisasi Kreatif
1. **Counterplay Deterministik — Ritual Break (+1 Mana):**
   - Jika langkah catur seorang pemain berhasil mematahkan Major Ritual lawan yang sedang `CHARGING`/`ARMED` (memakan caster, memutus garis battery/segitiga, atau mem-pin caster dengan `SOUL_TETHER`), pematah ritual langsung mendapat **+1 Mana** (cap `12`) dan banner `RITUAL BROKEN +1M!`.
   - Menciptakan dilema Gambit Mana yang tajam: memakan musuh memberi Mana ke musuh, tetapi mematahkan geometri ritual musuh memberi Mana ke dirimu sendiri!
2. **UX 1-Tangan Anti Salah Pencet (`#arcane-dock` + Preview Papan):**
   - Semua kontrol sihir berada di dock jempol tepat di atas `#bottom-bar`.
   - Memilih `CAST RITUAL` atau `SOUL BURN` tidak langsung mengeksekusi — sistem menyorot jalur/korban/segel di papan terlebih dahulu; pemain dapat menekan `[CONFIRM]` di dock **atau** mengetuk petak target yang sama sekali lagi untuk konfirmasi instan.
   - **Mini-Inspector:** menyentuh bidak/petak berstatus menampilkan keterangan ringkas (`AEGIS WALL`, `SOUL TETHER • 0 MANA`, `RAILGUN CHARGING (1T)`, `VOID SEAL • BLOCKED 2T`) di status bar bawah.

---

## 3. Hasil Verifikasi Node.js

- `node tests/test-chess-rules.mjs`: **16/16 PASS** (regresi Fase 1 + Perft 1–3 = `20 / 400 / 8902` 100% utuh).
- `node tests/test-fase2-rituals.mjs`: **10/10 PASS**:
  1. Blood Harvest akurat (`P=1, N/B=3, R=5, Q=9`) & cap ketat `12`.
  2. `SOUL_TETHER` memblokir Blood Harvest menjadi `0` Mana & mengeluarkan bidak dari ritual.
  3. `AEGIS_WALL` menahan `RAILGUN` (bidak Aegis & Ratu di belakangnya selamat) dan kebal `VOID_COLLAPSE`.
  4. Telegraph 1 Giliran anti-curang: ritual baru berstatus `ready: false` (ditolak executor), terbuka menjadi `ready: true` setelah bertahan 1 giliran lawan; pematahan ritual lawan memicu bonus **Ritual Break +1 Mana**.
  5. *Sovereign Ward*: Raja kebal dari `RAILGUN` (baik di belakang penghalang maupun di depan Ratu), `VOID_COLLAPSE`, `SOUL_BURN`, dan `CHAIN_LIGHT`.
  6. `VOID_COLLAPSE` menghancurkan target & menyegel petak di `blockedTiles` selama 2 giliran lalu meluruh tepat `2 → 1 → hapus`.
  7. `CHAIN_LIGHT` membekukan target fork 1 giliran lalu mencair otomatis setelah giliran pemilik bidak selesai.
  8. `PHASE_SHIFT` memberi `phased` pada Discovered Attack 1 giliran lawan lalu habis otomatis.
  9. `Sanctuary Pulse` saat rokade mendorong mundur musuh radius 2 secara deterministik.
  10. `SOUL_BURN` panen Mana instan & menolak pengorbanan yang membuka skak pada Raja sendiri.
- Pemeriksaan statis: `node --check` semua file lulus, `0` `shadowBlur`, `0` DOM/Canvas di `core/`, dan `0` `Math.random` di `core/`.

---

## 4. Catatan *Gotchas* (Urutan Giliran & Turn Decay)

1. **Urutan Wajib Akhir Giliran (`processChessMoveTurn` / `executeMajorRitual` / `executeSoulBurn`):**
   - Selalu jalankan: **(a) aksi & Blood Harvest (memakai `prevState` untuk cek `SOUL_TETHER` SEBELUM papan berubah!)** → **(b) `tickStatuses(next, actingColor)`** → **(c) tambah status BARU dari aksi ini (mis. `blockedTiles[sq] = 2`)** → **(d) `getGameStatus(next)`** → **(e) `syncRitualsForTurn(prevState, next)`**.
   - Jika `tickStatuses` dijalankan *setelah* menambah `blockedTiles[sq] = 2`, maka segel langsung turun ke `1` pada giliran yang sama! Urutan saat ini mencegah bug tersebut.
2. **Aturan *Turn Decay* per Jenis Status (`tickStatuses(state, endedTurnColor)`):**
   - `frozen`: meluruh di akhir giliran **pemilik bidak** (`color === endedTurnColor`) agar musuh yang dibekukan benar-benar kehilangan tepat 1 gilirannya.
   - `phased`: meluruh di akhir giliran **lawan pemilik bidak** (`color === oppositeColor(endedTurnColor)`) agar bidak yang bergeser benar-benar kebal selama tepat 1 giliran penuh lawan.
   - `blockedTiles`: meluruh `-1` setiap akhir giliran (ply) setelah giliran penciptaannya, sehingga durasi `2` = 1 giliran lawan + 1 giliran sendiri.
3. **Telegraph 1 Giliran Menggunakan Identitas Formasi (`ritual.id`):**
   - `id` menggabungkan warna + ID bidak caster + posisi petaknya (`RAILGUN:w:id1-id2:sq1-sq2`). Jika salah satu bidak caster bergeser petak, itu dianggap formasi **baru** sehingga harus melewati Telegraph 1 giliran lagi (tidak bisa digeser lalu langsung ditembak di giliran yang sama).
4. **Tactical Surge Tidak Membalik Giliran & Memakai `preserveReadyOnly: true`:**
   - Saat `executeTacticalSurge` dipanggil, `next.turn` tetap milik pemain berikutnya (yang belum melangkah). Pemanggilan `syncRitualsForTurn(..., { preserveReadyOnly: true })` menjaga status `ready` ritual lawan tanpa memajukan siklus telegraph.
5. **AI Minimax (Fase 4) Harus Memanggil `processChessMoveTurn`:**
   - Saat membangun bot di Fase 4, gunakan `processChessMoveTurn`, `executeMajorRitual`, `executeTacticalSurge`, dan `executeSoulBurn` dari `05-ritual-exec.js` (bukan `applyMove` mentah saja) agar simulasi AI memperhitungkan Mana, Telegraph, dan Ritual.
