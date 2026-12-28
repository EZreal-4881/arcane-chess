const BACK_RANK = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];

let currentState = null;

export function sqToIdx(row, col) {
  return row * 8 + col;
}

export function idxToSq(idx) {
  return { row: (idx / 8) | 0, col: idx % 8 };
}

export function inBounds(row, col) {
  return row >= 0 && row < 8 && col >= 0 && col < 8;
}

export function createInitialState() {
  const board = new Array(64).fill(null);
  let uid = 1;

  const makePiece = (type, color) => ({
    id: `${color}_${type}_${uid++}`,
    type,
    color,
    hasMoved: false
  });

  for (let col = 0; col < 8; col++) {
    board[sqToIdx(0, col)] = makePiece(BACK_RANK[col], 'b');
    board[sqToIdx(1, col)] = makePiece('p', 'b');
    board[sqToIdx(6, col)] = makePiece('p', 'w');
    board[sqToIdx(7, col)] = makePiece(BACK_RANK[col], 'w');
  }

  return {
    board,
    turn: 'w',
    turnNumber: 1,
    mana: { w: 0, b: 0 },
    enPassantSq: null,
    statuses: {
      frozen: {},
      phased: {},
      blockedTiles: {},
      prismMirrors: {}
    },
    rituals: {
      auras: [],
      armed: [],
      pendingSurges: []
    },
    status: 'PLAYING',
    winner: null,
    history: []
  };
}

export function getState() {
  if (!currentState) currentState = createInitialState();
  return currentState;
}

export function setState(nextState) {
  currentState = nextState;
  return currentState;
}

export function cloneState(state) {
  return structuredClone(state);
}
