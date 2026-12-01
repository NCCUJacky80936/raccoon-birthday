const CHISHANG_TILE_WIDTH = 480;
const CHISHANG_TILE_HEIGHT = 320;
const CHISHANG_GRID_SIZE = 4;

const WALLY_CHISHANG = {
  width: CHISHANG_TILE_WIDTH * CHISHANG_GRID_SIZE,
  height: CHISHANG_TILE_HEIGHT * CHISHANG_GRID_SIZE,
  tiles: Array.from({ length: CHISHANG_GRID_SIZE ** 2 }, (_, index) => ({
    src: 'map/chishang-seams/tile-' + String(index + 1).padStart(2, '0') + '.webp?v=2',
    x: (index % CHISHANG_GRID_SIZE) * CHISHANG_TILE_WIDTH,
    y: Math.floor(index / CHISHANG_GRID_SIZE) * CHISHANG_TILE_HEIGHT,
    w: CHISHANG_TILE_WIDTH,
    h: CHISHANG_TILE_HEIGHT
  })),
  target: { x: 1617, y: 1054, w: 76, h: 68 }
};
