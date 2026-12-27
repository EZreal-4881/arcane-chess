# ARCANE CHESS — PETA FASE 1 (Playable 2D Pixel Chess Core)

Ringkasan lengkap implementasi **Fase 1** (Pass & Play 1 HP berdua, aturan catur penuh + status efek siap pakai, input sentuh presisi, animasi taktil piksel, modal promosi, dan verifikasi Node.js).

---

## 1. File yang Dibuat / Diubah

| File | Status | Peran Singkat |
| --- | --- | --- |
| `www/js/core/03-chess-rules.js` | Diimplementasikan (`READY`, ~640 baris) | Engine aturan catur murni (0% DOM/Canvas): validasi semua gerak bidak, skak, pin absolut, double-check, rokade `O-O`/`O-O-O`, en passant (termasuk pin horizontal), promosi `Q/R/B/N`, skakmat, stalemate, remis material kurang, serta dukungan penuh `statuses.frozen`, `statuses.phased`, dan `statuses.blockedTiles`. |
| `www/js/render/13-input-touch.js` | Diimplementasikan (`READY`, ~102 baris) | Konversi `PointerEvent` layar HP ke koordinat virtual integer `240×288` lalu ke indeks petak `0..63` (kompensasi border CSS presisi), mendukung tap-to-move dan drag-and-drop. |
| `www/js/render/11-board-render.js` | Diperbarui (`READY`, ~451 baris) | Pre-render papan dungeon + koordinat piksel `a–h`/`1–8`, sorotan giliran altar aktif, indikator last move rune retro, bahaya skak merah, seleksi petak, target gerak/makan/rokade/promosi, status `blockedTiles`/`frozen`/`phased`, dan reticle drag. |
| `www/js/render/12-pixel-sprites.js` | Diperbarui (`READY`, ~216 baris) | Menambah `getSpriteCanvas(type, color)` (dipakai modal promosi) dan memperbarui `drawPiece(..., liftPx, alpha)` untuk efek bidak terangkat dengan bayangan mengecil serta transparansi bidak `phased`. |
| `www/js/ui/50-hud.js` | Diimplementasikan (`READY`, ~281 baris) | HUD Pass & Play: turn pill (`WHITE`/`BLACK`), tombol `RESET`, banner non-blocking `CHECK!`, modal pixel art promosi pion (`Q/R/B/N` memakai sprite atlas asli 2× + `CANCEL`), dan modal Game Over (`PLAY AGAIN` / `BOARD`). |
| `www/css/02-hud.css` | Diimplementasikan (`READY`, ~217 baris) | Styling pixel-art tanpa blur/rounding untuk tombol taktil, turn pill, banner skak, modal promosi 4 kolom ramah jempol, dan modal skakmat/remis. |
| `www/js/ui/99-main.js` | Diperbarui (`READY`, ~489 baris) | Perakit utama Pass & Play: interaksi tap & drag, animasi hop/slide + rokade simultan, efek percikan pendaratan 4 piksel, feedback shake/flash/hitstop, dan pemancaran event bus (`PIECE_CAPTURED`, `MOVE_MADE`, `STATE_CHANGED`, `GAME_OVER`). |
| `www/index.html` | Diperbarui (~29 baris) | Memperbarui label awal `#phase-badge` dari `FASE 0` menjadi `PASS & PLAY` sebelum diganti oleh `50-hud.js`. |
| `tests/test-chess-rules.mjs` | Baru (~377 baris) | Suite uji otomatis Node.js (16 kasus uji termasuk Perft depth 1–3) untuk memverifikasi seluruh aturan catur dan status arcane. |

---

## 2. Fitur Improvisasi Kreatif & Titik Integrasi

1. **Tap-Tap & Press-Drag-Release Hibrida:**
   - **Integrasi:** `13-input-touch.js` (`initTouchInput`) → `99-main.js` (`handleTileDown`, `handleTileMove`, `handleTileUp`).
   - Pemain dapat mengetuk bidak lalu mengetuk petak tujuan, ATAU menahan dan menggeser jari langsung ke petak legal (dengan reticle putih `overlay.hoverSq` di `11-board-render.js`).
2. **Animasi Hop/Slide Piksel Snappy & Rokade Simultan:**
   - **Integrasi:** `99-main.js` (`moveAnim`, `startMoveAnimation`, `updateAnimations`, `renderFrame`) → `12-pixel-sprites.js` (`drawPiece`).
   - Menggunakan kurva *ease-out cubic* (`0.13s`, Kuda `0.16s` dengan lompatan `7px`), tanpa alokasi objek baru per frame. Saat rokade, Raja dan Benteng meluncur bersamaan.
3. **Efek Bidak Terangkat Saat Seleksi + Bayangan Mengecil:**
   - **Integrasi:** `99-main.js` (`renderFrame`) → `12-pixel-sprites.js` (`drawPiece` parameter `liftPx`).
   - Bidak terpilih terangkat `2–3px` di atas petak sementara bayangan elips piksel di bawahnya mengecil (`12px → 8–10px`) dan memudar.
4. **Percikan Debu Pendaratan & Impact Feedback:**
   - **Integrasi:** `99-main.js` (`landingFx`, `commitMove`) → `10-pixel-canvas.js` (`triggerShake`, `triggerFlash`, `triggerHitstop`).
   - Pendaratan memicu 4 piksel percikan warna aksi (cyan gerak, merah makan, emas rokade); makan/skak/skakmat memicu micro-shake dan flash layar singkat.
5. **Papan Dungeon Berkoordinat Piksel & Rune Giliran:**
   - **Integrasi:** `11-board-render.js` (`MINI_GLYPHS`, `initBoardCache`, `drawBoardOverlays`, `drawAltars`).
   - Font piksel prosedural 3×5 untuk koordinat `8–1` & `a–h` di-bake ke `boardCache`, bevel bayangan 3D tiap ubin, sorotan altar pemain aktif, rune sudut emas *last move*, bingkai merah berkedip untuk Raja kena skak, serta ikon legal berbeda untuk gerak biasa, makan, rokade, dan promosi.
6. **Modal Promosi Pakai Sprite Atlas Asli:**
   - **Integrasi:** `12-pixel-sprites.js` (`getSpriteCanvas`) → `50-hud.js` (`paintPromotionIcons`).
   - Tombol `Q/R/B/N` menggambar langsung sprite `16×18` warna pemain yang promosi (diperbesar 2× `image-rendering: pixelated`), sehingga 100% konsisten dengan bidak di papan.

---

## 3. Hasil Verifikasi Node.js

Perintah: `node tests/test-chess-rules.mjs` (Node `v26.15.1`) — **16/16 PASS**:
- Pembukaan: 20 langkah Putih, 20 langkah Hitam, immutability `applyMove`, `turnNumber` & `enPassantSq`.
- Pin absolut & *double check* (hanya Raja boleh bergerak).
- Rokade `O-O` dan `O-O-O`: validasi path kosong, bukan dalam skak, tidak melewati petak terserang, tetap boleh `O-O-O` bila `b1` terserang.
- En passant: eksekusi, kedaluwarsa 1 giliran, dan penolakan kasus pin horizontal (*discovered check*).
- Promosi pion: 4 varian `q/r/b/n` (maju & makan) dan penerapan tipe bidak baru.
- Skakmat cepat: *Fool's Mate* (2 langkah, pemenang `'b'`) dan *Scholar's Mate* (4 langkah, pemenang `'w'`).
- Stalemate (`STALEMATE`, `winner: null`) dan remis material kurang (`DRAW`).
- Status Arcane: `statuses.frozen` (tidak bisa gerak/makan/rokade/memberi skak), `statuses.phased` (kebal makan biasa & EP tapi tetap memblokir garis serang), `statuses.blockedTiles` (blokir mendarat, sinar bidak luncur, lompat 2 pion, dan rokade).
- **Perft Matematis dari posisi awal:** `Perft(1) = 20`, `Perft(2) = 400`, `Perft(3) = 8902` (100% cocok standar catur).
- Pemeriksaan statis: `node --check` semua modul lulus, `0` pemakaian `shadowBlur`, dan `0` referensi DOM/Canvas di `www/js/core/`.

---

## 4. Potensi Jebakan (*Gotchas*) untuk Fase Berikutnya

1. **Durasi/Pengurangan Timer Status (`statuses.frozen`, `phased`, `blockedTiles`):**
   - `applyMove()` di `03-chess-rules.js` **hanya menghapus** entri `frozen`/`phased` milik bidak yang baru saja dimakan. Pengurangan durasi giliran (tick-down) sengaja **belum** dilakukan di `applyMove()` agar kontrak durasi di Fase 2/3 (`05-ritual-exec.js`) bisa menentukan secara presisi apakah status habis di awal atau akhir giliran pemiliknya.
2. **Koordinat Sentuh & CSS Border Canvas:**
   - `13-input-touch.js` membaca `getComputedStyle(canvasEl)` untuk mengurangkan lebar border CSS. Jika di fase mendatang `#game-canvas` diberi `padding` atau `object-fit: contain` yang menyisakan letterbox, `clientToVirtual()` perlu diperbarui agar ikut menghitung padding/content-box.
3. **`applyMove()` Bersifat Murni (Pure) & Tidak Memancarkan Event:**
   - Jangan memancarkan `emit(...)` dari dalam `03-chess-rules.js` karena `ai/41-bot-worker.js` akan memanggil `applyMove()` ribuan kali saat pencarian Minimax. Semua event gameplay tetap dipancarkan dari orchestrator (`99-main.js` atau eksekutor aksi UI/bot).
4. **Zero-Allocation Render Overlay:**
   - `overlay.legalTargets` (`Int8Array(64)`) dan `overlay.legalKinds` (`Uint8Array(64)`) di `99-main.js` dipakai ulang terus-menerus tanpa alokasi array baru per frame. Saat Fase 2/3 menambahkan target spell/ritual, ikuti pola pre-allocated buffer yang sama.
5. **Node.js ESM Warning:**
   - `package.json` belum memiliki `"type": "module"` (sengaja tidak diubah agar aman dengan Capacitor CLI). Saat menjalankan tes Node.js, Node v26 otomatis memuat ES module dengan peringatan ringan non-fatal.
