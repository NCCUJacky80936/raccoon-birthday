"use strict";

const SLIDE_DIRECTIONS = {
  up: [0, -1],
  left: [-1, 0],
  down: [0, 1],
  right: [1, 0],
};
const SLIDE_TURNS = { "^": "up", "<": "left", v: "down", ">": "right" };

function prepareSlideLevel(definition) {
  const tiles = definition.rows.join("");
  const width = definition.rows[0].length;
  const snow = new Map();
  const ice = new Map();
  const turns = new Map();
  const portalCells = [];
  for (let cell = 0; cell < tiles.length; cell += 1) {
    const tile = tiles[cell];
    if (tile === "*") snow.set(cell, 1 << snow.size);
    if (tile === "~") ice.set(cell, 1 << ice.size);
    if (SLIDE_TURNS[tile]) turns.set(cell, SLIDE_TURNS[tile]);
    if (tile === "O") portalCells.push(cell);
  }
  const portals = new Map(portalCells.map((cell, index) => [cell, portalCells[1 - index]]));

  return {
    ...definition,
    width,
    height: definition.rows.length,
    tiles,
    snow,
    ice,
    turns,
    portals,
    exit: tiles.indexOf("E"),
    gate: tiles.indexOf("G"),
    switchCell: tiles.indexOf("T"),
    deerRoute: (definition.deerRoute ?? []).map(([column, row]) => row * width + column),
    start: {
      player: tiles.indexOf("S"),
      box: tiles.indexOf("B"),
      snowMask: (1 << snow.size) - 1,
      brokenIceMask: 0,
      gateOpen: false,
      deerStep: 0,
    },
  };
}

function adjacentSlideCell(level, cell, [dx, dy]) {
  const column = cell % level.width + dx;
  const row = Math.floor(cell / level.width) + dy;
  if (column < 0 || column >= level.width || row < 0 || row >= level.height) return -1;
  return row * level.width + column;
}

function slideObstacle(level, state, cell) {
  if (level.tiles[cell] === "#") return "wall";
  if (cell === level.gate && !state.gateOpen) return "gate";
  if (state.snowMask & level.snow.get(cell)) return "snow";
  if (state.brokenIceMask & level.ice.get(cell)) return "ice";
  if (cell === state.box) return "box";
  if (cell === level.deerRoute[state.deerStep]) return "deer";
  return null;
}

function resolveSlide(level, state, direction) {
  const next = { ...state };
  const path = [];
  const jumps = [];
  const visited = level.turns.size || level.portals.size ? new Set() : null;
  let heading = direction;
  let turns = 0;
  let stop = "edge";
  let brokenSnow = -1;

  function enter(cell) {
    next.brokenIceMask |= level.ice.get(next.player) ?? 0;
    next.player = cell;
    path.push(cell);
    if (cell === level.switchCell) next.gateOpen = true;
  }

  while (true) {
    if (visited) {
      // Only position, heading, the gate, and ice can change before a slide stops.
      const step = [next.player, heading, next.gateOpen, next.brokenIceMask].join(":");
      if (visited.has(step)) {
        stop = "loop";
        break;
      }
      visited.add(step);
    }

    const delta = SLIDE_DIRECTIONS[heading];
    const cell = adjacentSlideCell(level, next.player, delta);
    if (cell === -1) break;

    const obstacle = slideObstacle(level, next, cell);
    if (!obstacle) {
      enter(cell);
      if (cell === level.exit) {
        stop = "exit";
        break;
      }
      if (level.tiles[cell] === "M") {
        stop = "mat";
        break;
      }
      const turn = level.turns.get(cell);
      if (turn && turn !== heading) {
        heading = turn;
        turns += 1;
      }
      const destination = level.portals.get(cell);
      if (destination !== undefined) {
        if (slideObstacle(level, next, destination)) {
          stop = "portal-blocked";
          break;
        }
        jumps.push(path.length);
        enter(destination);
      }
      continue;
    }

    stop = obstacle;
    if (obstacle === "snow") {
      brokenSnow = cell;
      next.snowMask &= ~level.snow.get(cell);
    }
    if (obstacle === "box") {
      const beyond = adjacentSlideCell(level, cell, delta);
      if (beyond !== -1 && beyond !== level.exit && !slideObstacle(level, next, beyond)) {
        next.box = beyond;
        enter(cell);
      }
    }
    break;
  }

  if (!path.length && brokenSnow === -1) return { state, path, jumps, turns, stop, brokenSnow };

  // The reindeer keeps its position until the raccoon finishes sliding.
  if (level.deerRoute.length && stop !== "exit") {
    const step = (state.deerStep + 1) % level.deerRoute.length;
    const cell = level.deerRoute[step];
    if (cell !== next.player && !slideObstacle(level, next, cell)) next.deerStep = step;
  }

  return { state: next, path, jumps, turns, stop, brokenSnow };
}
