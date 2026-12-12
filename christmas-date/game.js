"use strict";

const { dateKey, requiredDateLevels, readDateClears, countRequiredDateClears } = BirthdayParkProgress;
const BIRTHDAY_REUNION_INDEX = 4;
const LEVELS_PER_RANGE = 10;
const TILE_ART = { "#": "stall", E: "cat", "*": "snow", T: "switch", G: "gate", M: "mat", O: "portal", "~": "ice" };
const TILE_KIND = { ...TILE_ART, "#": "wall", E: "exit", S: "start" };
const LEGEND = [
  ["stall", "攤位", "滑到攤位前一格就會停。"],
  ["snow", "雪堆", "撞到會停，雪堆會散開。"],
  ["box", "禮物箱", "前面有空格就推一格，浣熊也會停住。"],
  ["switch", "開關柵門", "滑過金色開關就會打開柵門。"],
  ["deer", "麋鹿", "每增加一步，牠就沿腳印走一格。遇到浣熊或箱子會等。"],
  ["mat", "暖毯", "滑上暖毯就停。"],
  ["turn", "箭頭冰道", "滑過箭頭時，立刻順著箭頭轉彎。"],
  ["portal", "花圈傳送門", "從另一個花圈出來，沿原方向繼續滑。"],
  ["ice", "薄冰", "離開時會裂開，裂縫會擋住之後的滑行。"],
];
const STOP_MESSAGES = {
  box: "箱子卡住了",
  gate: "柵門關著",
  deer: "麋鹿擋住了",
  mat: "停在暖毯上",
  ice: "前方薄冰已裂",
  "portal-blocked": "花圈出口被擋住了",
  loop: "冰道繞回原處",
};
const KEY_DIRECTIONS = {
  ArrowUp: "up", ArrowLeft: "left", ArrowDown: "down", ArrowRight: "right",
  w: "up", a: "left", s: "down", d: "right",
};

const $ = (id) => document.getElementById(id);
const board = $("board");
const feedback = $("feedback");
const arrived = $("arrived");
const route = $("route");
const advance = $("advance");
const continueButton = $("continue");
const undoButton = $("undo");
const legend = $("legend");
const directionButtons = [...document.querySelectorAll("[data-direction]")];
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const cleared = loadProgress();

let levelIndex = 0;
let level;
let state;
let history = [];
let tiles = [];
let raccoon;
let crate;
let deer;
let playback = null;
let swipe = null;

function loadProgress() {
  return readDateClears(CHRISTMAS_LEVELS.length);
}

const levelButtons = CHRISTMAS_LEVELS.map((_, index) => {
  const item = document.createElement("li");
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = index + 1;
  button.addEventListener("click", () => playLevel(index));
  item.append(button);
  $("level-picker").append(item);
  return button;
});

const rangeButtons = Array.from({ length: Math.ceil(CHRISTMAS_LEVELS.length / LEVELS_PER_RANGE) }, (_, index) => {
  const first = index * LEVELS_PER_RANGE + 1;
  const last = Math.min(first + LEVELS_PER_RANGE - 1, CHRISTMAS_LEVELS.length);
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = first + "–" + last;
  button.setAttribute("aria-label", "第 " + first + " 到 " + last + " 關");
  button.setAttribute("aria-controls", "level-picker");
  button.addEventListener("click", () => showRange(index));
  $("level-ranges").append(button);
  return button;
});

function showRange(range) {
  rangeButtons.forEach((button, index) => button.setAttribute("aria-pressed", index === range));
  levelButtons.forEach((button, index) => {
    button.parentElement.hidden = Math.floor(index / LEVELS_PER_RANGE) !== range;
  });
}

function makeSprite(name) {
  const sprite = document.createElement("span");
  sprite.className = "sprite sprite--" + name;
  sprite.setAttribute("aria-hidden", "true");
  return sprite;
}

function makePiece(name) {
  const piece = document.createElement("span");
  piece.className = "piece piece--" + name;
  piece.append(makeSprite(name));
  return piece;
}

function buildBoard() {
  board.style.setProperty("--columns", level.width);
  board.style.setProperty("--rows", level.height);
  $("exit-marker").style.left = ((level.exit % level.width + 0.5) / level.width * 100) + "%";
  tiles = Array.from(level.tiles, (symbol, cell) => {
    const tile = document.createElement("span");
    const isFence = cell < level.width && symbol === "#";
    const turn = level.turns.get(cell);
    const art = turn ? "turn" : TILE_ART[symbol];
    const kind = isFence ? "fence" : turn ? "turn" : TILE_KIND[symbol];
    tile.className = kind ? "tile tile--" + kind : "tile";
    tile.classList.toggle("tile--shade", (cell % level.width + Math.floor(cell / level.width)) % 2 === 0);
    tile.classList.toggle("deer-track", level.deerRoute.includes(cell));
    if (art && !isFence) {
      const sprite = makeSprite(art);
      if (turn) sprite.dataset.turn = turn;
      tile.append(sprite);
    }
    return tile;
  });
  $("tiles").replaceChildren(...tiles);

  raccoon = makePiece("raccoon");
  crate = state.box === -1 ? null : makePiece("box");
  deer = level.deerRoute.length ? makePiece("deer") : null;
  $("pieces").replaceChildren(...[crate, deer, raccoon].filter(Boolean));
}

function showLegend() {
  const available = [
    true, level.snow.size > 0, level.start.box !== -1, level.gate !== -1, level.deerRoute.length > 0,
    level.tiles.includes("M"), level.turns.size > 0, level.portals.size > 0, level.ice.size > 0,
  ];
  const items = LEGEND.filter((_, index) => available[index]).map(([art, title, description]) => {
    const item = document.createElement("li");
    const icon = document.createElement("button");
    const tip = document.createElement("span");
    tip.id = "mechanic-tip-" + art;
    tip.className = "mechanic-tip";
    tip.setAttribute("role", "tooltip");
    tip.textContent = description;
    icon.type = "button";
    icon.className = "mechanic-icon";
    icon.setAttribute("aria-expanded", "false");
    icon.setAttribute("aria-describedby", tip.id);
    icon.setAttribute("aria-controls", tip.id);
    icon.append(makeSprite(art), title);
    item.append(icon, tip);
    return item;
  });
  legend.replaceChildren(...items);
}

function earnedBirthdayStamp() {
  return countRequiredDateClears(cleared) === requiredDateLevels;
}

function showProgress() {
  const requiredClears = countRequiredDateClears(cleared);
  const complete = earnedBirthdayStamp();
  $("progress").textContent = "通過 " + cleared.size + " / " + CHRISTMAS_LEVELS.length + " 關";
  $("date-goal").textContent = requiredClears + " / " + requiredDateLevels;
  $("date-goal").hidden = complete;
  $("date-complete").toggleAttribute("hidden", !complete);
  $("date-status").classList.toggle("is-complete", complete);
  $("date-announcement").textContent = complete ? "已取得生日印章" : "生日進度 " + requiredClears + " / " + requiredDateLevels + " 關";
  $("stamp").hidden = !complete;
  levelButtons.forEach((button, index) => {
    const isCleared = cleared.has(index);
    button.classList.toggle("cleared", isCleared);
    if (index === levelIndex) button.setAttribute("aria-current", "step");
    else button.removeAttribute("aria-current");
    button.setAttribute("aria-label", "第 " + (index + 1) + " 關 " + CHRISTMAS_LEVELS[index].name + (isCleared ? "，已通過" : ""));
  });
}

function position(cell) {
  return "translate(" + (cell % level.width * 100) + "%, " + (Math.floor(cell / level.width) * 100) + "%)";
}

function drawBoard() {
  raccoon.style.transform = position(state.player);
  if (crate) crate.style.transform = position(state.box);
  if (deer) {
    deer.style.transform = position(level.deerRoute[state.deerStep]);
    const nextDeerCell = level.deerRoute[(state.deerStep + 1) % level.deerRoute.length];
    for (const cell of level.deerRoute) tiles[cell].classList.toggle("deer-next", cell === nextDeerCell);
  }
  for (const [cell, mask] of level.snow) tiles[cell].classList.toggle("snow-cleared", !(state.snowMask & mask));
  for (const [cell, mask] of level.ice) tiles[cell].classList.toggle("ice-broken", Boolean(state.brokenIceMask & mask));
  if (level.gate !== -1) {
    tiles[level.gate].classList.toggle("gate-open", state.gateOpen);
    tiles[level.switchCell].classList.toggle("switch-on", state.gateOpen);
  }

  const won = state.player === level.exit;
  const column = state.player % level.width + 1;
  const row = Math.floor(state.player / level.width) + 1;
  const exitColumn = level.exit % level.width + 1;
  board.classList.toggle("arrived", won);
  $("step-count").textContent = history.length;
  $("board-position").textContent = "浣熊在第 " + row + " 列第 " + column + " 欄，出口在第 1 列第 " + exitColumn + " 欄。";
  undoButton.disabled = history.length === 0;
  directionButtons.forEach((button) => { button.disabled = won; });
  advance.hidden = !won || playback !== null;
}

function stopPlayback() {
  const active = playback;
  playback = null;
  active?.animations.forEach((animation) => animation.cancel());
}

const help = $("help");
let replays = 0;
let helpTimer;
let extended = false;
let resultTimer;

// Each move costs one swipe, even when it breaks snow without moving.
function solveFrom(currentLevel, start) {
  const queue = [{ state: start, moves: [] }];
  const seen = new Set([JSON.stringify(start)]);
  for (let i = 0; i < queue.length; i++) {
    const node = queue[i];
    for (const direction of Object.keys(SLIDE_DIRECTIONS)) {
      const next = resolveSlide(currentLevel, node.state, direction).state;
      if (next === node.state) continue;
      const key = JSON.stringify(next);
      if (seen.has(key)) continue;
      const moves = node.moves.concat(direction);
      if (next.player === currentLevel.exit) return moves;
      seen.add(key);
      queue.push({ state: next, moves });
    }
  }
  return null;
}

help.onclick = () => {
  if (playback || state.player === level.exit) return;
  const moves = solveFrom(level, state);
  const arrow = { up: "↑", down: "↓", left: "←", right: "→" };
  feedback.textContent = moves
    ? "試試看 " + moves.slice(0, extended ? 3 : 1).map(d => arrow[d]).join("　")
    : "這裡走不到出口，試著復原或重玩。";
};

function startLevel(index) {
  clearTimeout(resultTimer);
  if (!level || index !== levelIndex || state.player === level.exit) {
    replays = 0;
    extended = false;
    clearTimeout(helpTimer);
    helpTimer = setTimeout(() => {
      extended = true;
      help.textContent = "看三步";
      help.classList.add("suggest");
    }, 180000);
  } else replays++;
  help.hidden = false;
  help.textContent = extended ? "看三步" : "提示";
  help.classList.toggle("suggest", extended || replays >= 2);
  stopPlayback();
  swipe = null;
  if (arrived.open) arrived.close();
  levelIndex = index;
  level = CHRISTMAS_LEVELS[index];
  state = level.start;
  history = [];
  $("level-number").textContent = index + 1;
  $("stage-title").textContent = level.name;
  $("minimum-moves").textContent = level.minimum;
  feedback.textContent = replays >= 2 ? "卡住了嗎？看提示也能拿印章！"
    : index === 0 ? "滑向黑貓，碰到攤位或邊界才會停。" : "滑動棋盤，點下方圖示看玩法。";
  buildBoard();
  drawBoard();
  showLegend();
  showRange(Math.floor(index / LEVELS_PER_RANGE));
  showProgress();
}

function describeSlide(before, result) {
  const messages = [];
  if (!before.gateOpen && result.state.gateOpen) messages.push("柵門已開");
  if (result.brokenSnow !== -1) messages.push("雪堆散開");
  if (result.state.box !== before.box) messages.push("禮物箱移動");
  if (result.turns) messages.push("轉彎 ×" + result.turns);
  if (result.jumps.length) messages.push("傳送 ×" + result.jumps.length);
  if (result.state.brokenIceMask !== before.brokenIceMask) messages.push("薄冰裂開");
  if (result.stop === "mat") messages.push(STOP_MESSAGES.mat);
  return messages.join(" · ") || STOP_MESSAGES[result.stop] || "";
}

function addAnimation(animations, piece, from, to, duration, delay = 0) {
  if (!piece || !duration || from === to) return;
  animations.push(piece.animate(
    [{ transform: position(from) }, { transform: position(to) }],
    { duration, delay, easing: "cubic-bezier(.15,.55,.3,1)", fill: "backwards" },
  ));
}

function animateRaccoon(animations, from, result, duration) {
  if (!duration || !result.path.length) return;
  if (!result.turns && !result.jumps.length) {
    addAnimation(animations, raccoon, from, result.state.player, duration);
    return;
  }

  const jumps = new Set(result.jumps);
  const ticks = result.path.length + 2 * jumps.size;
  let time = 0;
  let previous = from;
  const frames = [{ transform: position(from), opacity: 1, offset: 0 }];
  for (const [index, cell] of result.path.entries()) {
    if (jumps.has(index)) {
      frames.push({ transform: position(previous), opacity: 0, offset: ++time / ticks });
      frames.push({ transform: position(cell), opacity: 0, offset: ++time / ticks });
    }
    frames.push({ transform: position(cell), opacity: 1, offset: ++time / ticks });
    previous = cell;
  }
  animations.push(raccoon.animate(frames, { duration, fill: "backwards" }));
}

function slide(direction) {
  if (state.player === level.exit || arrived.open || route.open) return;
  if (playback) {
    playback.queuedDirection = direction;
    return;
  }

  const before = state;
  const result = resolveSlide(level, state, direction);
  if (result.state === state) {
    feedback.textContent = STOP_MESSAGES[result.stop] || "滑不動";
    return;
  }

  history.push(before);
  state = result.state;
  const duration = reducedMotion.matches ? 0
    : Math.min(430, 72 + 22 * result.path.length + 76 * result.jumps.length);
  const animations = [];
  const move = { animations, queuedDirection: null };
  playback = move;
  drawBoard();
  animateRaccoon(animations, before.player, result, duration);
  addAnimation(animations, crate, before.box, state.box, Math.min(90, duration), Math.max(0, duration - 80));
  addAnimation(animations, deer, level.deerRoute[before.deerStep], level.deerRoute[state.deerStep], duration && 85, duration);
  if (duration && result.brokenSnow !== -1) {
    const snow = tiles[result.brokenSnow].firstElementChild;
    animations.push(snow.animate([
      { opacity: 1, transform: "scale(1)" },
      { opacity: 0, transform: "scale(1.22) translateY(-12%)" },
    ], { duration: 130, delay: Math.max(0, duration - 50), fill: "backwards" }));
  }

  Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
    if (playback !== move) return;
    playback = null;
    if (state.player === level.exit) {
      finishLevel();
      return;
    }
    feedback.textContent = describeSlide(before, result);
    if (move.queuedDirection) slide(move.queuedDirection);
  });
}

function undo() {
  const previous = history.pop();
  if (!previous) return;
  stopPlayback();
  state = previous;
  drawBoard();
  feedback.textContent = "已復原";
}

function nextIndex() {
  const next = (levelIndex + 1) % CHRISTMAS_LEVELS.length;
  if (next !== 0 || cleared.size === CHRISTMAS_LEVELS.length) return next;
  return CHRISTMAS_LEVELS.findIndex((_, index) => !cleared.has(index));
}

function playLevel(index) {
  if (route.open) route.close();
  startLevel(index);
  board.focus({ preventScroll: true });
  board.scrollIntoView({ block: "nearest" });
}

function goNext() {
  playLevel(nextIndex());
}

function finishLevel() {
  clearTimeout(helpTimer);
  help.hidden = true;
  for (const index of loadProgress()) cleared.add(index);
  const hadStamp = earnedBirthdayStamp();
  const hadFinishedRoute = cleared.size === CHRISTMAS_LEVELS.length;
  cleared.add(levelIndex);
  let saved = true;
  try {
    localStorage.setItem(dateKey, JSON.stringify([...cleared]));
  } catch {
    saved = false;
    BirthdayParkProgress.warnStorage();
  }

  const allCleared = cleared.size === CHRISTMAS_LEVELS.length;
  const finalLevel = levelIndex === CHRISTMAS_LEVELS.length - 1;
  const reunion = levelIndex === BIRTHDAY_REUNION_INDEX;
  const hasNewStamp = !hadStamp && earnedBirthdayStamp();
  let title = "過關！";
  if (reunion) title = "赴約成功！";
  if (levelIndex === 9) title = "星燈亮起來了！";
  if (finalLevel) title = "抵達終點！";
  if (allCleared && !hadFinishedRoute) title = CHRISTMAS_LEVELS.length + " 關全通過！";
  else if (hasNewStamp && !reunion) title = "赴約成功！";
  $("result-title").textContent = title;
  $("result-message").textContent = "滑行 " + history.length + " 步 · 最少 " + level.minimum + " 步";
  $("result-stamp").hidden = !hasNewStamp;
  const total = saved ? BirthdayParkProgress.stampCount() : 0;
  $("result-stamp").textContent = ["進度尚未儲存", "第一枚生日印章到手！",
    "再一枚就可以拆生日禮物了！", "三枚集滿了！可以拆生日禮物了！"][total];
  const returnHome = hasNewStamp || allCleared;
  $("home").classList.toggle("primary", returnHome);
  $("home").textContent = hasNewStamp && total === 3 ? "回去拆禮物" : "回集章卡";
  continueButton.classList.toggle("primary", !returnHome);
  continueButton.autofocus = !returnHome;
  $("home").autofocus = returnHome;
  advance.textContent = finalLevel ? "去第 " + (nextIndex() + 1) + " 關" : "下一關";
  continueButton.textContent = hasNewStamp && levelIndex === requiredDateLevels - 1 && !allCleared
    ? "挑戰加碼關" : advance.textContent;
  feedback.textContent = title;
  drawBoard();
  showProgress();
  if (route.open) route.close();
  // Keep the release click of the last swipe away from the dialog buttons.
  resultTimer = setTimeout(() => {
    if (state.player !== level.exit) return;
    if (route.open) route.close();
    arrived.showModal();
  }, 280);
}

directionButtons.forEach((button) => {
  button.addEventListener("click", () => slide(button.dataset.direction));
});
undoButton.addEventListener("click", undo);
$("reset").addEventListener("click", () => playLevel(levelIndex));
$("retry").addEventListener("click", () => playLevel(levelIndex));
advance.addEventListener("click", goNext);
continueButton.addEventListener("click", goNext);
$("choose-level").addEventListener("click", () => {
  showRange(Math.floor(levelIndex / LEVELS_PER_RANGE));
  route.showModal();
  levelButtons[levelIndex].focus();
});

function clickedBackdrop(event) {
  const { top, right, bottom, left } = route.getBoundingClientRect();
  return event.target === route
    && (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom);
}

let pointerStartedOnBackdrop = false;
route.addEventListener("pointerdown", (event) => {
  pointerStartedOnBackdrop = clickedBackdrop(event);
});
route.addEventListener("click", (event) => {
  if (pointerStartedOnBackdrop && clickedBackdrop(event)) route.close();
  pointerStartedOnBackdrop = false;
});

function dismissMechanicTips(except) {
  for (const icon of legend.querySelectorAll(".mechanic-icon[aria-expanded='true']")) {
    if (icon !== except) icon.setAttribute("aria-expanded", "false");
  }
}

document.addEventListener("click", (event) => {
  const icon = event.target.closest(".mechanic-icon");
  if (!icon) {
    dismissMechanicTips();
    return;
  }
  const expanded = icon.getAttribute("aria-expanded") === "true";
  dismissMechanicTips(icon);
  icon.setAttribute("aria-expanded", !expanded);
  icon.toggleAttribute("data-tip-dismissed", expanded);
});

legend.addEventListener("focusout", (event) => {
  event.target.removeAttribute("data-tip-dismissed");
});
legend.addEventListener("focusin", (event) => {
  dismissMechanicTips(event.target);
});
legend.addEventListener("pointerout", (event) => {
  const icon = event.target.closest(".mechanic-icon");
  if (icon && !icon.contains(event.relatedTarget)) icon.removeAttribute("data-tip-dismissed");
});

document.addEventListener("keydown", (event) => {
  if (arrived.open || route.open || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key === "Escape") {
    dismissMechanicTips();
    for (const icon of legend.querySelectorAll(".mechanic-icon:is(:hover, :focus-visible)")) {
      icon.setAttribute("data-tip-dismissed", "");
    }
    return;
  }
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  const direction = KEY_DIRECTIONS[key];
  if (!direction && key !== "z") return;
  event.preventDefault();
  if (event.repeat) return;
  if (direction) slide(direction);
  else undo();
});

board.addEventListener("pointerdown", (event) => {
  if (!event.isPrimary || event.button !== 0) return;
  swipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
  board.setPointerCapture(event.pointerId);
});

board.addEventListener("pointerup", (event) => {
  if (swipe?.id !== event.pointerId) return;
  const dx = event.clientX - swipe.x;
  const dy = event.clientY - swipe.y;
  swipe = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
  if (Math.abs(dx) > Math.abs(dy)) slide(dx > 0 ? "right" : "left");
  else slide(dy > 0 ? "down" : "up");
});
board.addEventListener("lostpointercapture", (event) => {
  if (swipe?.id === event.pointerId) swipe = null;
});

const requestedLevel = Number(new URLSearchParams(location.search).get("level")) - 1;
const nextUncleared = CHRISTMAS_LEVELS.findIndex((_, index) => !cleared.has(index));
startLevel(CHRISTMAS_LEVELS[requestedLevel] ? requestedLevel : Math.max(0, nextUncleared));
$("choose-level").disabled = false;
