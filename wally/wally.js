'use strict';

const $ = id => document.getElementById(id);
const viewport = $('viewport');
const world = $('world');
const feedback = $('feedback');
const dialog = $('found');
const hintDialog = $('hint');
const hintButton = $('hint-button');
const retryButton = $('retry');
const loadStatus = $('map-load-status');
const HINT_AFTER_SECONDS = 30;
const { wallyKeys, wallyCoreKeys, readWallyBest } = BirthdayParkProgress;
const hunts = {
  shifen: {
    map: WALLY_MAP,
    saveKey: wallyKeys.shifen,
    photoAlt: '兩人在十分老街的鐵道上拿著粉紅色天燈。'
  },
  qingtiangang: {
    map: WALLY_QINGTIANGANG,
    saveKey: wallyKeys.qingtiangang,
    name: '擎天岡野餐',
    clue: '找到在野餐自拍的黑貓，和牠身旁吃迷你甜甜圈的浣熊。',
    photos: [
      { file: 'qingtiangang.webp?v=party1', alt: '兩人在擎天岡野餐自拍，其中一人拿著一盒迷你甜甜圈。' },
      { file: 'qingtiangang-donuts.webp', alt: '浣熊角色的參考照片，穿黑衣的旅人正咬著紅色迷你甜甜圈。' }
    ]
  },
  bangkok: {
    map: WALLY_BANGKOK,
    saveKey: wallyKeys.bangkok,
    name: '雨夜曼谷',
    clue: '找到雨中的浣熊和黑貓。',
    photoAlt: '兩人在雨夜的曼谷自拍，其中一人穿格紋襯衫、撐著雨傘。'
  },
  chishang: {
    map: WALLY_CHISHANG,
    saveKey: wallyKeys.chishang,
    name: '池上伯朗大道',
    clue: '找到浣熊和黑貓。',
    photoAlt: '兩人在池上伯朗大道稻田邊的三角木涼亭自拍。'
  },
  day6: {
    map: WALLY_DAY6,
    saveKey: wallyKeys.day6,
    name: 'DAY6 林口演唱會',
    clue: '找到坐在觀眾席的浣熊和黑貓。',
    photos: [
      { file: 'day6.webp', alt: '兩人在演唱會觀眾席拿著藍色應援手幅自拍，臉頰都貼了白色貼布。' },
      { file: 'day6-outfits.webp', alt: '兩人在石牆前合照，左側穿深綠上衣和淡黃領帶，右側穿淺藍襯衫和紅領帶。' }
    ]
  },
  seoul: {
    map: WALLY_SEOUL,
    saveKey: wallyKeys.seoul,
    name: '景福宮韓服',
    clue: '找出穿銀白韓服、拿手機自拍的黑貓，以及牠身旁穿灰紫韓服的浣熊。',
    photos: [
      { file: 'seoul-original.webp', alt: '兩人在景福宮前穿著銀白與灰紫韓服，戴著黑色寬簷帽自拍。' }
    ]
  }
};
const mapIds = Object.keys(hunts);
const coreMapIds = Object.keys(wallyCoreKeys);
const requestedHunt = new URLSearchParams(location.search).get('map');
const huntId = Object.hasOwn(hunts, requestedHunt) ? requestedHunt : 'shifen';
const { map: { width, height, tiles, target, maxZoom = 8 }, saveKey, name, clue, photoAlt,
  photos = [{ file: huntId + '.webp', alt: photoAlt }] } = hunts[huntId];
const pointers = new Map();

const activeMap = $('map-' + huntId);
activeMap.setAttribute('aria-current', 'page');
if (name) {
  $('hunt-description').textContent = clue;
  viewport.setAttribute('aria-label', name + '地圖');
  document.title = name + '｜尋找 Wally';
}

let best = readWallyBest(saveKey);
let startedAt = performance.now();
let completed = false;
let pausedAt = null;
let photoTimer;
let messageTimer;
$('memory-note').textContent = birthdayMemories[huntId].text;

function syncClock() {
  const now = performance.now();
  if (document.hidden || hintDialog.open) pausedAt ??= now;
  else if (pausedAt !== null) {
    startedAt += now - pausedAt;
    pausedAt = null;
  }
}
document.addEventListener('visibilitychange', syncClock);
hintDialog.addEventListener('close', syncClock);

function message(text) {
  clearTimeout(messageTimer);
  feedback.textContent = text;
  messageTimer = setTimeout(() => { feedback.textContent = ''; }, 1700);
}

let startPoint;
let dragged = false;
let scale = 1;
let fitScale = 1;
let viewWidth = 0;
let viewHeight = 0;
let framing = 'initial';
let left = 0;
let offsetY = 0;
let ready = false;
let drawTime = 0;
let missingTiles = 0;

function timeText(seconds) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

function updateStatus() {
  $('best').textContent = best === null ? '' : '最快 ' + timeText(best);
  const coreIncomplete = [];
  let seoulCleared = false;
  for (const id of mapIds) {
    const link = $('map-' + id);
    const cleared = (id === huntId ? best : readWallyBest(hunts[id].saveKey)) !== null;
    if (id === 'seoul') seoulCleared = cleared;
    else if (!cleared) coreIncomplete.push(id);
    link.classList.toggle('map-cleared', cleared);
    link.setAttribute('aria-label', link.textContent + (id === 'seoul'
      ? (cleared ? '，已獲得加碼星星' : '，加碼星星尚未獲得')
      : (cleared ? '，已通過' : '，尚未通過')));
  }
  const foundCount = coreMapIds.length - coreIncomplete.length;
  const progress = $('hunt-progress');
  if (huntId === 'seoul') {
    $('hunt-count').textContent = seoulCleared ? '加碼完成' : '加碼挑戰';
    $('hunt-complete').hidden = true;
    progress.setAttribute('aria-label', seoulCleared ? '景福宮加碼地圖已完成，已獲得星星' : '景福宮加碼地圖尚未完成，星星尚未獲得');
    progress.classList.toggle('is-complete', seoulCleared);
  } else {
    $('hunt-count').textContent = foundCount + ' / ' + coreMapIds.length;
    $('hunt-count').hidden = false;
    $('hunt-complete').toggleAttribute('hidden', coreIncomplete.length !== 0);
    progress.setAttribute('aria-label', '已找到 ' + foundCount + ' 張主線地圖，共 ' + coreMapIds.length + ' 張');
    progress.classList.toggle('is-complete', coreIncomplete.length === 0);
  }

  const currentIndex = coreMapIds.indexOf(huntId);
  const nextId = coreIncomplete.find(id => coreMapIds.indexOf(id) > currentIndex) ?? coreIncomplete[0]
    ?? (seoulCleared ? null : 'seoul');
  const nextLink = $('next-map');
  $('hunt-home').hidden = !nextId;
  if (nextId) {
    const mapLink = $('map-' + nextId);
    nextLink.href = mapLink.href;
    nextLink.textContent = nextId === 'seoul' ? '挑戰加碼地圖・景福宮' : '下一張 ' + mapLink.textContent;
  } else {
    nextLink.href = '../?v=party1';
    nextLink.textContent = '回首頁';
  }
}

function tick() {
  if (!completed && ready) {
    drawTime = Math.floor(((pausedAt ?? performance.now()) - startedAt) / 1000);
  }
  $('elapsed').textContent = timeText(drawTime);
  hintButton.hidden = completed || drawTime < HINT_AFTER_SECONDS;
}

function showPhoto(photoDialog) {
  const gallery = photoDialog.querySelector('.hunt-photos');
  if (!gallery.childElementCount) {
    gallery.classList.toggle('paired', photos.length > 1);
    for (const { file, alt } of photos) {
      const photo = document.createElement('img');
      photo.alt = alt;
      photo.src = 'photos/' + file;
      gallery.append(photo);
    }
  }
  photoDialog.showModal();
  photoDialog.scrollTop = 0;
  syncClock();
}

function setView() {
  const availableX = viewport.clientWidth - width * scale;
  const availableY = viewport.clientHeight - height * scale;
  left = availableX >= 0 ? availableX / 2 : Math.max(availableX, Math.min(0, left));
  offsetY = availableY >= 0 ? availableY / 2 : Math.max(availableY, Math.min(0, offsetY));
  world.style.transform = 'translate(' + left + 'px, ' + offsetY + 'px) scale(' + scale + ')';
  $('minus').disabled = !ready || scale <= fitScale * 1.001;
  $('plus').disabled = !ready || scale >= fitScale * maxZoom * 0.999;
}

function fitMap() {
  const previousWidth = viewWidth;
  const previousHeight = viewHeight;
  viewWidth = viewport.clientWidth;
  viewHeight = viewport.clientHeight;
  if (!viewWidth || !viewHeight || (viewWidth === previousWidth && viewHeight === previousHeight)) return;
  fitScale = Math.min(viewWidth / width, viewHeight / height);
  if (framing === 'manual') {
    zoomTo(scale, viewWidth / 2, viewHeight / 2, previousWidth / 2, previousHeight / 2);
  } else {
    resetView(framing);
  }
}

function resetView(mode) {
  framing = mode;
  scale = fitScale;
  if (mode === 'initial') {
    const coverScale = Math.max(viewWidth / width, viewHeight / height);
    scale = Math.min(fitScale * maxZoom, Math.max(coverScale, fitScale * 1.4));
  }
  left = (viewWidth - width * scale) / 2;
  offsetY = (viewHeight - height * scale) / 2;
  setView();
}

function zoomTo(next, x, y, previousX = x, previousY = y) {
  const newScale = Math.min(fitScale * maxZoom, Math.max(fitScale, next));
  left = x - (previousX - left) * newScale / scale;
  offsetY = y - (previousY - offsetY) * newScale / scale;
  scale = newScale;
  framing = 'manual';
  setView();
}

function zoomCenter(ratio) {
  zoomTo(scale * ratio, viewport.clientWidth / 2, viewport.clientHeight / 2);
}

function pointOf(event) {
  const bounds = viewport.getBoundingClientRect();
  return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
}

function checkAnswer(x, y, touch = false) {
  if (!ready || completed || missingTiles) return;
  const mapX = (x - left) / scale;
  const mapY = (y - offsetY) / scale;
  if (mapX < 0 || mapX > width || mapY < 0 || mapY > height) return;
  if (scale < fitScale * 1.35) {
    zoomTo(fitScale * 2.15, x, y);
    message('已放大，再點一下角色！');
    return;
  }
  const margin = touch ? 20 / scale : 0;
  const inTarget = Math.abs(mapX - target.x) <= Math.max(target.w / 2, margin)
    && Math.abs(mapY - target.y) <= Math.max(target.h / 2, margin);
  if (!inTarget) {
    const ring = document.createElement('span');
    ring.className = 'tap-ring';
    ring.style.left = x + 'px';
    ring.style.top = y + 'px';
    viewport.append(ring);
    setTimeout(() => ring.remove(), 480);
    message('再找找看！');
    return;
  }

  tick();
  completed = true;
  hintButton.hidden = true;
  const seconds = Math.max(1, drawTime);
  best = Math.min(best ?? Infinity, readWallyBest(saveKey) ?? Infinity, seconds);
  try {
    localStorage.setItem(saveKey, String(best));
  } catch {
    BirthdayParkProgress.warnStorage();
  }
  updateStatus();
  message('找到了！');
  const marker = document.createElement('span');
  marker.className = 'found-marker';
  marker.style.cssText = 'left:' + (target.x - target.w / 2) + 'px;top:' + (target.y - target.h / 2)
    + 'px;width:' + target.w + 'px;height:' + target.h + 'px;';
  world.append(marker);
  $('found-message').textContent = (huntId === 'seoul' ? '獲得加碼星星 · ' : '') + '用時 ' + timeText(seconds);
  zoomTo(Math.max(scale, fitScale * 5), viewWidth / 2, viewHeight / 2,
    left + target.x * scale, offsetY + target.y * scale);
  // Let the release click land on the map before presenting any actions.
  photoTimer = setTimeout(() => showPhoto(dialog), 700);
}

viewport.addEventListener('pointerdown', event => {
  if (!ready || event.button !== 0) return;
  if (!pointers.size) {
    startPoint = pointOf(event);
    dragged = false;
    viewport.focus({ preventScroll: true });
  }
  pointers.set(event.pointerId, pointOf(event));
  viewport.setPointerCapture(event.pointerId);
  if (pointers.size > 1) dragged = true;
});

viewport.addEventListener('pointermove', event => {
  const previous = pointers.get(event.pointerId);
  if (!previous) return;
  const current = pointOf(event);
  pointers.set(event.pointerId, current);
  if (pointers.size > 1) {
    const other = [...pointers].find(([id]) => id !== event.pointerId)[1];
    const oldDistance = Math.hypot(previous.x - other.x, previous.y - other.y);
    const newDistance = Math.hypot(current.x - other.x, current.y - other.y);
    zoomTo(scale * newDistance / Math.max(1, oldDistance),
      (current.x + other.x) / 2, (current.y + other.y) / 2,
      (previous.x + other.x) / 2, (previous.y + other.y) / 2);
    return;
  }

  if (!dragged && Math.hypot(current.x - startPoint.x, current.y - startPoint.y) > 5) dragged = true;
  if (dragged) {
    viewport.classList.add('dragging');
    framing = 'manual';
    left += current.x - previous.x;
    offsetY += current.y - previous.y;
    setView();
  }
});

viewport.addEventListener('pointerup', event => {
  if (!pointers.delete(event.pointerId) || pointers.size) return;
  viewport.classList.remove('dragging');
  if (!dragged) {
    const { x, y } = pointOf(event);
    checkAnswer(x, y, event.pointerType !== 'mouse');
  }
});

for (const eventName of ['pointercancel', 'lostpointercapture']) {
  viewport.addEventListener(eventName, event => {
    pointers.delete(event.pointerId);
    if (!pointers.size) viewport.classList.remove('dragging');
  });
}

viewport.addEventListener('wheel', event => {
  if (!ready) return;
  event.preventDefault();
  const { x, y } = pointOf(event);
  zoomTo(scale * Math.exp(-Math.max(-120, Math.min(120, event.deltaY)) * 0.0045), x, y);
}, { passive: false });

viewport.addEventListener('keydown', event => {
  if (!ready) return;
  const directions = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] };
  const direction = directions[event.key];
  if (direction) {
    framing = 'manual';
    left += direction[0];
    offsetY += direction[1];
    setView();
  } else if (event.key === '+' || event.key === '=') zoomCenter(1.42);
  else if (event.key === '-') zoomCenter(1 / 1.42);
  else if (event.key === 'Enter' || event.key === ' ') checkAnswer(viewport.clientWidth / 2, viewport.clientHeight / 2);
  else return;
  event.preventDefault();
});

$('plus').addEventListener('click', () => zoomCenter(1.42));
$('minus').addEventListener('click', () => zoomCenter(1 / 1.42));
$('fit').addEventListener('click', () => resetView('all'));
retryButton.addEventListener('click', () => {
  if (missingTiles) {
    location.reload();
    return;
  }
  clearTimeout(photoTimer);
  world.querySelector('.found-marker')?.remove();
  completed = false;
  startedAt = performance.now();
  tick();
  feedback.textContent = '';
  resetView('initial');
});
$('keep-looking').addEventListener('click', () => dialog.close());
hintButton.addEventListener('click', () => {
  const side = target.x < width / 2 ? '左' : '右';
  const half = target.y < height / 2 ? '上' : '下';
  $('clue').textContent = drawTime >= 60
    ? '從全圖的' + side + half + '方找找看。' : '看看照片裡的衣服和動作，找找畫裡的我們。';
  $('focus-area').hidden = drawTime < 90;
  $('focus-area').textContent = drawTime >= 120 ? '帶我到他們身邊' : '縮小搜尋範圍';
  showPhoto(hintDialog);
});
$('focus-area').addEventListener('click', () => {
  hintDialog.close();
  const closeUp = drawTime >= 120;
  zoomTo(fitScale * (closeUp ? maxZoom : 4), viewWidth * (closeUp ? .5 : .35),
    viewHeight * (closeUp ? .5 : .65), left + target.x * scale, offsetY + target.y * scale);
});
$('close-hint').addEventListener('click', () => hintDialog.close());

world.style.width = width + 'px';
world.style.height = height + 'px';
let loaded = 0;
fitMap();
function visibleTile(t) {
  return left + t.x * scale < viewWidth && left + (t.x + t.w) * scale > 0
    && offsetY + t.y * scale < viewHeight && offsetY + (t.y + t.h) * scale > 0;
}
for (const tile of [...tiles].sort((a, b) => Number(visibleTile(b)) - Number(visibleTile(a)))) {
  const picture = document.createElement('img');
  picture.fetchPriority = visibleTile(tile) ? 'high' : 'low';
  picture.alt = '';
  picture.draggable = false;
  picture.style.cssText = 'left:' + tile.x + 'px;top:' + tile.y + 'px;width:' + tile.w + 'px;height:' + tile.h + 'px;';
  picture.addEventListener('load', () => {
    loaded++;
    if (!missingTiles) loadStatus.firstElementChild.textContent = '地圖載入中 ' + Math.round(100 * loaded / tiles.length) + '%';
    if (loaded === tiles.length) {
      pausedAt = null;
      syncClock();
      startedAt = pausedAt ?? performance.now();
      ready = true;
      viewport.setAttribute('aria-busy', 'false');
      loadStatus.replaceChildren();
      $('fit').disabled = false;
      retryButton.disabled = false;
      setView();
      tick();
    }
  }, { once: true });
  picture.addEventListener('error', () => {
    missingTiles++;
    if (missingTiles === 1) {
      viewport.setAttribute('aria-busy', 'false');
      viewport.classList.add('map-unavailable');
      loadStatus.firstElementChild.textContent = '地圖載入失敗';
      retryButton.textContent = '重新載入';
      retryButton.disabled = false;
    }
  }, { once: true });
  world.append(picture);
  picture.src = tile.src;
}
new ResizeObserver(fitMap).observe(viewport);
updateStatus();
const mapNav = activeMap.parentElement;
const chipBounds = activeMap.getBoundingClientRect();
mapNav.scrollLeft += chipBounds.left - mapNav.getBoundingClientRect().left
  - (mapNav.clientWidth - chipBounds.width) / 2;
window.addEventListener('pageshow', event => {
  if (event.persisted) {
    const savedBest = readWallyBest(saveKey);
    if (savedBest !== null) best = Math.min(best ?? Infinity, savedBest);
    updateStatus();
  }
});
setInterval(tick, 250);
