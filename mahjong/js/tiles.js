export const SUITS = ['m', 'p', 's'];
export const WINDS = ['E', 'S', 'W', 'N'];
export const DRAGONS = ['C', 'F', 'P']; // Red (Chun), Green (Hatsu), White (Haku)

export const BASE_TYPES = (() => {
  const list = [];
  for (const s of SUITS) {
    for (let v = 1; v <= 9; v++) list.push(`${v}${s}`);
  }
  list.push(...WINDS, ...DRAGONS);
  return list;
})();

export const BASE_INDEX = Object.fromEntries(BASE_TYPES.map((t, i) => [t, i]));

export const SPRITE_GRID = { cols: 10, rows: 4 };

// 10x4 spritesheet cell coordinates [col, row]
export const TILE_SPRITE_POS = (() => {
  const map = {};
  for (let v = 1; v <= 9; v++) {
    map[`${v}m`] = [v - 1, 0];
    map[`${v}p`] = [v - 1, 1];
    map[`${v}s`] = [v - 1, 2];
  }
  map['0m'] = [9, 0];
  map['0p'] = [9, 1];
  map['0s'] = [9, 2];
  WINDS.forEach((w, i) => (map[w] = [i, 3]));
  DRAGONS.forEach((d, i) => (map[d] = [4 + i, 3]));
  map.BACK = [7, 3];
  return map;
})();

export const TILE_DISPLAY = {
  '0m': ['五', '5M★', 'suit-man aka-dora'],
  '1m': ['一', '1M', 'suit-man'], '2m': ['二', '2M', 'suit-man'], '3m': ['三', '3M', 'suit-man'],
  '4m': ['四', '4M', 'suit-man'], '5m': ['五', '5M', 'suit-man'], '6m': ['六', '6M', 'suit-man'],
  '7m': ['七', '7M', 'suit-man'], '8m': ['八', '8M', 'suit-man'], '9m': ['九', '9M', 'suit-man'],
  '0p': ['⑤', '5P★', 'suit-pin aka-dora'],
  '1p': ['①', '1P', 'suit-pin'], '2p': ['②', '2P', 'suit-pin'], '3p': ['③', '3P', 'suit-pin'],
  '4p': ['④', '4P', 'suit-pin'], '5p': ['⑤', '5P', 'suit-pin'], '6p': ['⑥', '6P', 'suit-pin'],
  '7p': ['⑦', '7P', 'suit-pin'], '8p': ['⑧', '8P', 'suit-pin'], '9p': ['⑨', '9P', 'suit-pin'],
  '0s': ['5', '5S★', 'suit-sou aka-dora'],
  '1s': ['1', '1S', 'suit-sou'], '2s': ['2', '2S', 'suit-sou'], '3s': ['3', '3S', 'suit-sou'],
  '4s': ['4', '4S', 'suit-sou'], '5s': ['5', '5S', 'suit-sou'], '6s': ['6', '6S', 'suit-sou'],
  '7s': ['7', '7S', 'suit-sou'], '8s': ['8', '8S', 'suit-sou'], '9s': ['9', '9S', 'suit-sou'],
  E: ['東', 'E', 'suit-wind'], S: ['南', 'S', 'suit-wind'],
  W: ['西', 'W', 'suit-wind'], N: ['北', 'N', 'suit-wind'],
  C: ['中', 'Red', 'dragon-C'], F: ['發', 'Grn', 'dragon-F'], P: ['白', 'Wht', 'dragon-P']
};

export function normTile(t) {
  if (t === '0m') return '5m';
  if (t === '0p') return '5p';
  if (t === '0s') return '5s';
  return t;
}

export function isRedFive(t) {
  return t === '0m' || t === '0p' || t === '0s';
}

export function isTerminalOrHonor(t) {
  const n = normTile(t);
  const idx = BASE_INDEX[n];
  if (idx >= 27) return true;
  const v = idx % 9;
  return v === 0 || v === 8;
}

export function nextDoraFromIndicator(ind) {
  const n = normTile(ind);
  const idx = BASE_INDEX[n];
  if (idx < 27) {
    const suit = n[1];
    const v = parseInt(n[0], 10);
    return `${v === 9 ? 1 : v + 1}${suit}`;
  }
  if (idx < 31) return WINDS[(idx - 27 + 1) % 4];
  const dOrder = ['P', 'F', 'C'];
  return dOrder[(dOrder.indexOf(n) + 1) % 3];
}

export function sortTiles(tiles) {
  return [...tiles].sort((a, b) => {
    const diff = BASE_INDEX[normTile(a)] - BASE_INDEX[normTile(b)];
    if (diff !== 0) return diff;
    return isRedFive(a) ? -1 : isRedFive(b) ? 1 : 0;
  });
}

export function createWall() {
  const wall = [];
  for (const t of BASE_TYPES) {
    if (t === '5m' || t === '5p' || t === '5s') {
      wall.push(`0${t[1]}`, t, t, t);
    } else {
      for (let i = 0; i < 4; i++) wall.push(t);
    }
  }
  for (let i = wall.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [wall[i], wall[j]] = [wall[j], wall[i]];
  }
  return wall;
}
