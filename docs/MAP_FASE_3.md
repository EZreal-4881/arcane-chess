# ARCANE CHESS — PETA FASE 3 (Procedural Pixel VFX Engine & Chiptune Audio)

Ringkasan lengkap implementasi **Fase 3**: mesin VFX pixel art prosedural (100% integer, 0 `shadowBlur`, static object pools), koreografi mantra bergaya indie (*anticipation → hitstop → impact → aftermath*), Pixel-Dissolve Blood Harvest, dan synthesizer Chiptune Web Audio API (0 KB MP3).

---

## 1. File yang Dibuat / Diubah

| File | Baris | Peran Singkat |
| --- | ---: | --- |
| `www/js/vfx/20-pixel-draw.js` | ~312 | Primitif piksel murni integer: `drawPixelLine` (Bresenham + 16-bit `dashMask`), `drawPixelCircle` (Midpoint hollow/filled), `drawDitherRect` (matriks Bayer 4×4 + phase scroll), `drawPixelLightning` (petir patah-patah berbuffer statis), `drawPixelText` (font piksel 3×5 ber-outline 1px), `sqCenterX/Y`, `sqOriginX/Y`. |
| `www/js/vfx/21-particle-pool.js` | ~355 | Static pool 640 partikel + 24 *floating pixel text*: `spawnBurst`, `spawnFloatingText`, dan **Pixel-Dissolve Blood Harvest** (`spawnPixelDissolve`) yang membaca piksel asli sprite dari `getPiecePixels(type, color)` di `12-pixel-sprites.js`, meledakkan bidak jadi piksel warna aslinya, lalu menariknya melengkung masuk ke segmen Altar Mana pemiliknya (atau rontok jadi bara gelap jika diblokir `SOUL_TETHER`). |
| `www/js/vfx/22-aura-layer.js` | ~270 | Aura persisten papan (`renderAuras` sebelum bidak + `renderForegroundAuras` di atas bidak): perisai Bayer dither + jembatan energi diagonal (`AEGIS_WALL`), rantai plasma bergerak pinner→korban→Raja (`SOUL_TETHER`), garis *leyline* berdenyut (`RAILGUN` & segitiga `VOID_COLLAPSE` untuk status `CHARGING`/`ARMED`), jurang void berputar + angka sisa giliran (`blockedTiles`), kristal es (`frozen`), serta garis glitch horizontal (`phased`). |
| `www/js/vfx/23-spell-fx.js` | ~202 | Orkestrator mantra sekali tembak (pool 16 slot statis) yang langsung mendengarkan `EventBus` (`PIECE_CAPTURED`, `SPELL_CAST`, `SOUL_BURN`, `RITUALS_UPDATED`, `STATE_CHANGED`) dan merutekan ke modul spell di `vfx/spells/`. |
| `www/js/vfx/spells/railgun-fx.js` | ~128 | Koreografi **Piercing Railgun** (`0.64s`): cincin charge di kedua caster → hitstop 4f + shake + flash + sinar plasma 3 lapis → asap Bayer dither + kubah emas `BLOCKED!`/`WARD!` bila tertahan Aegis/Raja. |
| `www/js/vfx/spells/void-collapse-fx.js` | ~107 | Koreografi **Void Collapse** (`0.70s`): segitiga menyala + 3 berkas tarikan ke target → singularitas lubang hitam + hitstop 4f + shake + flash → gelombang kejut ungu + teks `SEALED!`. |
| `www/js/vfx/spells/surge-and-pulse-fx.js` | ~220 | Koreografi **Chain Lightning** (`0.50s`, petir patah + sangkar es + `FROZEN!`), **Phase Shift** (`0.44s`, cincin + scanline glitch + `PHASED!`), **Sanctuary Pulse** (`0.50s`, cincin kejut emas-cyan + garis dorong + `PULSE!`), dan **Soul Burn** (`0.54s`, kolom api ungu + bola Mana meluncur ke Altar + `BURN +XM`). |
| `www/js/audio/30-chiptune-sfx.js` | ~355 | Synthesizer Web Audio API 0 KB MP3: master `GainNode` + `DynamicsCompressorNode`, buffer noise 8-bit LFSR yang di-cache sekali, auto-unlock sentuhan pertama, mute persisten (`localStorage`), dan 17 patch chiptune (`move`, `castle`, `capture`, `harvest`, `tether_block`, `railgun`, `aegis_block`, `void_collapse`, `chain_light`, `phase_shift`, `sanctuary_pulse`, `soul_burn`, `ritual_break`, `ritual_armed`, `check`, `checkmate`, `draw`). |
| `www/js/render/11-board-render.js` | ~462 | Menghapus gambar aura/status sementara Fase 2 yang kini ditangani terpusat oleh `22-aura-layer.js` (0 duplikasi render). |
| `www/js/ui/50-hud.js` & `www/css/02-hud.css` | ~530 / ~378 | Menambah tombol toggle pixel **SFX / MUTE** (`#btn-mute`) di `#top-bar` beserta styling status muted. |
| `www/js/ui/99-main.js` | ~1067 | Menginisialisasi `initParticlePool`, `initSpellFx`, `initAudio`, menyambungkan tombol Mute, serta menjalankan urutan render layer: `drawBoard` → `renderAuras` → Bidak → `renderForegroundAuras` → `renderSpellFx` → `renderParticles`. |

---

## 2. Rincian Ukuran Static Object Pool (Zero Per-Frame GC)

| Buffer / Pool | Lokasi | Kapasitas | Catatan Alokasi |
| --- | --- | ---: | --- |
| `particles` | `vfx/21-particle-pool.js` | `640` slot | Pre-allocated sekali di `initParticlePool()`; memakai cursor recycle saat penuh. |
| `floatingTexts` | `vfx/21-particle-pool.js` | `24` slot | Pre-allocated untuk popup piksel (`+5 MANA`, `SEALED!`, `BLOCKED!`, `WARD!`, `FROZEN!`, `PHASED!`, `PULSE!`, `BREAK +1M!`). |
| `spellSlots` | `vfx/23-spell-fx.js` | `16` slot | Pre-allocated untuk efek mantra aktif simultan. |
| `boltX` / `boltY` | `vfx/20-pixel-draw.js` | `24` titik (`Int16Array`) | Dipakai ulang setiap panggilan `drawPixelLightning()`. |
| `noiseBuffer` | `audio/30-chiptune-sfx.js` | `1` detik (`AudioBuffer`) | LFSR 8-bit dibuat sekali saat `AudioContext` pertama kali dibuka. |

---

## 3. Cara Cepat Menambah 1 Efek Spell Baru

1. Buat file baru di `www/js/vfx/spells/<nama>-fx.js` yang mengekspor:
   - `export const MY_SPELL_DURATION = 0.55;`
   - `export function updateMySpellFx(slot, dt)` (picu `triggerHitstop`/`triggerShake`/`triggerFlash`/`spawnBurst`/`spawnFloatingText` tepat saat `slot.elapsed >= anticipationTime && !slot.impactFired`).
   - `export function renderMySpellFx(ctx, slot)` (gunakan primitif integer dari `../20-pixel-draw.js`).
2. Daftarkan 1 baris di `SPELL_REGISTRY` pada `www/js/vfx/23-spell-fx.js`:
   ```js
   MY_SPELL: { duration: MY_SPELL_DURATION, update: updateMySpellFx, render: renderMySpellFx }
   ```
3. *(Opsional)* Tambahkan 1 `case 'my_spell':` di `playSfx()` dan mapping di listener `SPELL_CAST` pada `www/js/audio/30-chiptune-sfx.js`.
4. Tidak perlu mengubah `99-main.js` selama `SPELL_CAST` dipancarkan dengan `spellType: 'MY_SPELL'`.

---

## 4. Verifikasi & Catatan Performa Android WebView

- **Smoke Test Integritas & Koordinat Integer (Node.js):**
  - Seluruh 6 efek spell + 640-slot particle pool + aura layer + semua primitif `20-pixel-draw.js` dieksekusi dengan mock Canvas 2D: **34.022 panggilan `fillRect`, 0 koordinat non-integer**.
  - Regresi `tests/test-chess-rules.mjs` (**16/16 PASS**) & `tests/test-fase2-rituals.mjs` (**10/10 PASS**) tetap hijau 100%.
  - Pemeriksaan statis: `node --check` semua modul lulus, **0 pemakaian `ctx.shadowBlur`**.
- **Catatan Performa WebView:**
  - `renderParticles()` memisahkan pass piksel normal dan pass `globalCompositeOperation = 'lighter'` sehingga hanya melakukan **1 kali switch composite state** per frame untuk ratusan partikel.
  - `spawnPixelDissolve()` melakukan *stride* `2` otomatis untuk bidak padat (> 85 piksel seperti Ratu/Benteng) agar jumlah partikel per ledakan tetap di kisaran optimal ~50–70 piksel di 60 FPS Android WebView.
  - Efek *fade-out* partikel dan teks menggunakan *retro blink* (stepped visibility di 20% akhir hidup) alih-alih mengubah `ctx.globalAlpha` per partikel, menjaga fill-rate GPU mobile tetap ringan.
  - Web Audio otomatis *unlock* pada `pointerdown`/`touchstart`/`keydown` pertama, dengan `DynamicsCompressorNode` agar bunyi `railgun + harvest + check` bersamaan tidak *clipping* di speaker HP.
