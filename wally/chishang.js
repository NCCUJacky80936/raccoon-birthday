const CHISHANG_TILE_WIDTH = 240;
const CHISHANG_TILE_HEIGHT = 320;
const CHISHANG_COLUMNS = 8;
const CHISHANG_ROWS = 4;

const WALLY_CHISHANG = {
  width: CHISHANG_TILE_WIDTH * CHISHANG_COLUMNS,
  height: CHISHANG_TILE_HEIGHT * CHISHANG_ROWS,
  tiles: Array.from({ length: CHISHANG_COLUMNS * CHISHANG_ROWS }, (_, index) => ({
    src: 'map/chishang-faces/tile-' + String(index + 1).padStart(2, '0') + '.webp',
    x: (index % CHISHANG_COLUMNS) * CHISHANG_TILE_WIDTH,
    y: Math.floor(index / CHISHANG_COLUMNS) * CHISHANG_TILE_HEIGHT,
    w: CHISHANG_TILE_WIDTH,
    h: CHISHANG_TILE_HEIGHT
  })),
  target: { x: 1617, y: 1054, w: 76, h: 68 }
};
