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
  AEGIS_WALL:    { kind: 'AURA',  cost: 0, label: 'Aegis Wall' },
  SOUL_TETHER:   { kind: 'AURA',  cost: 0, label: 'Soul Tether' },
  CHAIN_LIGHT:   { kind: 'SURGE', cost: 3, label: 'Chain Lightning' },
  PHASE_SHIFT:   { kind: 'SURGE', cost: 2, label: 'Phase Shift' },
  RAILGUN:       { kind: 'MAJOR', cost: 4, label: 'Piercing Railgun' },
  VOID_COLLAPSE: { kind: 'MAJOR', cost: 6, label: 'Void Collapse' }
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
