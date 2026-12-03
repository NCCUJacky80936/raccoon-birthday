const SEOUL_TILE_WIDTH = 384;
const SEOUL_TILE_HEIGHT = 432;
const SEOUL_COLUMNS = 8;
const SEOUL_ROWS = 4;

const WALLY_SEOUL = {
  width: SEOUL_TILE_WIDTH * SEOUL_COLUMNS,
  height: SEOUL_TILE_HEIGHT * SEOUL_ROWS,
  tiles: Array.from({ length: SEOUL_COLUMNS * SEOUL_ROWS }, (_, index) => ({
    src: 'map/seoul-crowd/tile-' + String(index + 1).padStart(2, '0') + '.webp?v=palace-challenge',
    x: (index % SEOUL_COLUMNS) * SEOUL_TILE_WIDTH,
    y: Math.floor(index / SEOUL_COLUMNS) * SEOUL_TILE_HEIGHT,
    w: SEOUL_TILE_WIDTH,
    h: SEOUL_TILE_HEIGHT
  })),
  target: { x: 1237, y: 1151, w: 78, h: 87 }
};
