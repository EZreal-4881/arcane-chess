export const GRID = Object.freeze({
  VIRTUAL_W: 240,
  VIRTUAL_H: 288,
  BOARD_SIZE: 8,
  TILE_SIZE: 24,
  OFFSET_X: 24,
  OFFSET_Y: 48,
  SPRITE_W: 16,
  SPRITE_H: 18
});

export const MAX_MANA = 12;

export const PIECE_MANA_VALUE = Object.freeze({
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0
});

export const RITUAL_DEFS = Object.freeze({
  // Aura Pasif (0 Mana)
  AEGIS_WALL:       { kind: 'AURA',  cost: 0, label: 'Perisai Aegis' },
  SOUL_TETHER:      { kind: 'AURA',  cost: 0, label: 'Rantai Jiwa' },
  BASTION_LINK:     { kind: 'AURA',  cost: 0, label: 'Rantai Benteng' },
  ECLIPSE_CROSS:    { kind: 'AURA',  cost: 0, label: 'Salib Gerhana' },
  // Sihir Reaksi / Surge (setelah langkah catur)
  PHASE_SHIFT:      { kind: 'SURGE', cost: 2, label: 'Wujud Hantu' },
  SIPHON_LANCE:     { kind: 'SURGE', cost: 2, label: 'Tombak Sedot' },
  CHAIN_LIGHT:      { kind: 'SURGE', cost: 3, label: 'Petir Berantai' },
  SHADOW_STEP:      { kind: 'SURGE', cost: 3, label: 'Langkah Bayangan' },
  QUANTUM_SWAP:     { kind: 'SURGE', cost: 4, label: 'Tukar Cermin' },
  // Ritual Besar (Siap setelah 1 giliran)
  PRISM_PARRY:      { kind: 'MAJOR', cost: 3, label: 'Cermin Pantul' },
  RAILGUN:          { kind: 'MAJOR', cost: 4, label: 'Meriam Laser' },
  OBELISK_SEAL:     { kind: 'MAJOR', cost: 4, label: 'Tembok Obelisk' },
  GRAVITY_WELL:     { kind: 'MAJOR', cost: 5, label: 'Pusaran Gravitasi' },
  BLOOD_CORONATION: { kind: 'MAJOR', cost: 5, label: 'Penobatan Darah' },
  VOID_COLLAPSE:    { kind: 'MAJOR', cost: 6, label: 'Lubang Hitam' },
  SOLAR_FLARE:      { kind: 'MAJOR', cost: 6, label: 'Suar Surya' }
});

export const PALETTE = Object.freeze({
  voidBg: '#0c0a14',
  altarBg: '#141024',
  frameDark: '#231d3a',
  frameMid: '#3d3363',
  frameGold: '#d4a64a',
  tileLight: '#3b3556',
  tileLightAlt: '#433d61',
  tileDark: '#221d36',
  tileDarkAlt: '#28223f',
  outline: '#0b0812',
  shadow: 'rgba(6, 4, 14, 0.55)',
  whitePiece: {
    dark: '#9e95b8',
    mid: '#dfd8f0',
    light: '#ffffff',
    accent: '#f7c948'
  },
  blackPiece: {
    dark: '#221b38',
    mid: '#4a3d73',
    light: '#7e6db0',
    accent: '#ff4d79'
  },
  manaWhite: '#5eead4',
  manaBlack: '#f43f5e',
  manaEmpty: '#1f1a33'
});
