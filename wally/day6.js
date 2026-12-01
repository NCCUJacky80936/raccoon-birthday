const DAY6_TILE_WIDTH = 512;
const DAY6_TILE_HEIGHT = 256;
const DAY6_GRID_SIZE = 4;

const WALLY_DAY6 = {
  width: DAY6_TILE_WIDTH * DAY6_GRID_SIZE,
  height: DAY6_TILE_HEIGHT * DAY6_GRID_SIZE,
  maxZoom: 12,
  tiles: Array.from({ length: DAY6_GRID_SIZE ** 2 }, (_, index) => ({
    src: 'map/day6-detail/tile-' + String(index + 1).padStart(2, '0') + '.webp',
    x: (index % DAY6_GRID_SIZE) * DAY6_TILE_WIDTH,
    y: Math.floor(index / DAY6_GRID_SIZE) * DAY6_TILE_HEIGHT,
    w: DAY6_TILE_WIDTH,
    h: DAY6_TILE_HEIGHT
  })),
  target: { x: 770, y: 422, w: 52, h: 32 }
};
