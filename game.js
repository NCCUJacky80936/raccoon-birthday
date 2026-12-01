'use strict';

const $ = id => document.getElementById(id);
const canvas = $('board');
const ctx = canvas.getContext('2d');
const canvasFont = getComputedStyle(canvas).fontFamily;
const result = $('result');
const confirmRestart = $('confirm');
const scoreLabel = $('score');
const bestLabel = $('best');
const feedback = $('feedback');
const finalTier = PIECES.length - 1;
const stampTier = BirthdayParkProgress.mergeStampTier;
const dropY = 64;
const progressKey = BirthdayParkProgress.mergeKey;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const saved = BirthdayParkProgress.readMergeProgress();
let best = Math.max(0, Number(saved.best) || 0);
const discoveredTiers = BirthdayParkProgress.readMergeCollection(saved, PIECES.length);
let stampEarned = BirthdayParkProgress.hasMergeStamp(saved);
let mute = saved.mute !== false;
let audioContext;
let score, current, upcoming, bag, aim, cooldown, ended, hasDropped;
let activePointer = null;
const effects = [];
const assetRoot = new URL('.', document.currentScript.src);

const images = PIECES.map(piece => {
  const img = new Image();
  img.src = new URL(piece.src, assetRoot);
  return img;
});

function saveProgress() {
  const latest = BirthdayParkProgress.readMergeProgress();
  const previousStamp = stampEarned;
  const previousTierCount = discoveredTiers.size;
  stampEarned ||= BirthdayParkProgress.hasMergeStamp(latest);
  for (const tier of BirthdayParkProgress.readMergeCollection(latest, PIECES.length)) discoveredTiers.add(tier);
  if (previousStamp !== stampEarned || previousTierCount !== discoveredTiers.size) updateCollection();

  try {
    localStorage.setItem(progressKey, JSON.stringify({
      best, mute, stampEarned, discoveredTiers: [...discoveredTiers],
    }));
  } catch {
    // The game remains playable when browser storage is unavailable.
  }
}

function updateCollection() {
  const levels = PIECES.map((piece, index) => {
    const item = document.createElement('li');
    const seen = discoveredTiers.has(index);
    item.classList.toggle('seen', seen);
    const number = document.createElement('span');
    number.textContent = String(index + 1);
    item.setAttribute('aria-label', '第 ' + (index + 1) + ' 級，' + (seen ? '已收集' : '未揭曉'));
    if (!seen) {
      const masked = document.createElement('span');
      masked.className = 'masked';
      masked.textContent = '？';
      masked.setAttribute('aria-hidden', 'true');
      item.append(masked, number);
    } else {
      const img = document.createElement('img');
      img.alt = '';
      img.src = new URL(piece.src, assetRoot);
      item.append(img, number);
    }
    return item;
  });
  $('levels').replaceChildren(...levels);
  $('ticket').classList.toggle('is-complete', stampEarned);
  $('ticket').setAttribute('aria-label', stampEarned ? '已蓋章' : '目標第 ' + (stampTier + 1) + ' 級');
  $('goal').textContent = 'Lv.' + (stampTier + 1);
  $('goal').hidden = stampEarned;
  $('merge-complete').toggleAttribute('hidden', !stampEarned);
  $('album-count').textContent = discoveredTiers.size + ' / ' + PIECES.length;
}

function playTone(type, tier = 0) {
  if (mute || !audioContext || audioContext.state !== 'running') return;
  const now = audioContext.currentTime;
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  const duration = type === 'merge' ? 0.19 : 0.10;
  const pitch = type === 'merge' ? 290 + tier * 53 : 210;
  oscillator.type = 'sine';
  oscillator.frequency.setValueAtTime(pitch, now);
  oscillator.frequency.exponentialRampToValueAtTime(pitch * (type === 'merge' ? 1.52 : 0.62), now + duration);
  gain.gain.setValueAtTime(0.055, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  oscillator.connect(gain).connect(audioContext.destination);
  oscillator.start(now);
  oscillator.stop(now + duration);
}

function updateSound() {
  $('sound-on').toggleAttribute('hidden', mute);
  $('sound-off').toggleAttribute('hidden', !mute);
  $('sound').setAttribute('aria-pressed', String(!mute));
}

$('sound').addEventListener('click', () => {
  mute = !mute;
  enableSound();
  updateSound();
  saveProgress();
});

function enableSound() {
  if (mute || !window.AudioContext) return;
  audioContext ??= new AudioContext();
  if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
}

function nextTier() {
  if (!bag.length) {
    bag = [0, 0, 0, 1, 1, 2, 2, 3, 3, 4];
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
  }
  return bag.pop();
}

function previewNext() {
  $('next').src = images[upcoming].src;
  $('next').alt = '第 ' + (upcoming + 1) + ' 級照片';
}

function merge(tier, x, y, topPair) {
  const points = 2 ** (tier + Number(topPair));
  score += points;
  best = Math.max(best, score);
  scoreLabel.textContent = score;
  bestLabel.textContent = best;
  const earnedNow = !stampEarned && tier >= stampTier;
  const tierDiscovered = !discoveredTiers.has(tier);
  discoveredTiers.add(tier);
  stampEarned ||= earnedNow;
  if (tierDiscovered || earnedNow) updateCollection();
  if (topPair) feedback.textContent = '雙壓軸清場！';
  else if (earnedNow) feedback.textContent = '通關印章到手！';
  else if (tierDiscovered && tier === finalTier) feedback.textContent = '壓軸照片解鎖！';
  effects.push({ x, y, points, age: 0 });
  saveProgress();
  playTone('merge', tier);
}

function finish() {
  if (ended) return;
  ended = true;
  $('result-text').textContent = '本局 ' + score + ' 分　·　最高 ' + best + ' 分';
  result.showModal();
}

let pile;

function restart() {
  if (result.open) result.close();
  if (confirmRestart.open) confirmRestart.close();
  pile = new PhotoPile(merge, finish);
  score = 0;
  current = 0;
  bag = [];
  upcoming = nextTier();
  aim = BOARD_WIDTH / 2;
  cooldown = 0;
  ended = false;
  hasDropped = false;
  activePointer = null;
  effects.length = 0;
  scoreLabel.textContent = score;
  feedback.textContent = '';
  previewNext();
  updateCollection();
}

function requestRestart() {
  if (!hasDropped || ended) restart();
  else if (!confirmRestart.open) confirmRestart.showModal();
}

$('again').addEventListener('click', () => { restart(); canvas.focus(); });
$('restart').addEventListener('click', requestRestart);
$('cancel').addEventListener('click', () => confirmRestart.close());
$('reset').addEventListener('click', () => { restart(); canvas.focus(); });
result.addEventListener('close', () => { if (ended) feedback.textContent = '本局結束'; });

function clampAim(x) {
  const piece = PIECES[current];
  return Math.max(LEFT_WALL - piece.left, Math.min(RIGHT_WALL - piece.left - piece.w, x));
}

function drop() {
  if (ended || confirmRestart.open || cooldown > 0) return;
  enableSound();
  pile.add(current, aim, dropY);
  hasDropped = true;
  playTone('drop');
  current = upcoming;
  upcoming = nextTier();
  cooldown = 0.48;
  aim = clampAim(aim);
  previewNext();
}

function pointToAim(event) {
  const rect = canvas.getBoundingClientRect();
  aim = clampAim((event.clientX - rect.left) * BOARD_WIDTH / rect.width);
}

canvas.addEventListener('pointermove', event => {
  if (event.pointerType === 'mouse' || event.pointerId === activePointer) pointToAim(event);
});

canvas.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0 || ended) return;
  event.preventDefault();
  canvas.focus({ preventScroll: true });
  pointToAim(event);
  if (event.pointerType === 'mouse') {
    drop();
  } else {
    activePointer = event.pointerId;
    canvas.setPointerCapture(event.pointerId);
  }
});

canvas.addEventListener('pointerup', event => {
  if (event.pointerId !== activePointer) return;
  activePointer = null;
  pointToAim(event);
  drop();
});

canvas.addEventListener('lostpointercapture', () => { activePointer = null; });
canvas.addEventListener('pointercancel', () => { activePointer = null; });
canvas.addEventListener('keydown', event => {
  if (!['ArrowLeft', 'ArrowRight', ' ', 'Enter'].includes(event.key)) return;
  event.preventDefault();
  if (event.key === 'ArrowLeft') aim = clampAim(aim - 12);
  else if (event.key === 'ArrowRight') aim = clampAim(aim + 12);
  else if (!event.repeat) drop();
});

function drawPhoto(tier, x, y, angle, squash, opacity = 1) {
  const img = images[tier];
  const piece = PIECES[tier];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const stretch = reducedMotion ? 0 : squash;
  ctx.scale(1, 1 - stretch * 0.48);
  ctx.globalAlpha = opacity;
  if (img.complete && img.naturalWidth) {
    ctx.shadowColor = '#110a24a8';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;
    ctx.drawImage(img, piece.left, piece.top, piece.w, piece.h);
  } else {
    ctx.fillStyle = piece.color;
    for (const [partX, partY, radius] of piece.parts) {
      ctx.beginPath();
      ctx.arc(partX, partY, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function render() {
  ctx.setTransform(canvas.width / BOARD_WIDTH, 0, 0, canvas.height / BOARD_HEIGHT, 0, 0);
  ctx.clearRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT);

  ctx.strokeStyle = '#1f212015';
  ctx.lineWidth = 2;
  ctx.strokeRect(LEFT_WALL, DANGER_LINE, RIGHT_WALL - LEFT_WALL, FLOOR - DANGER_LINE);
  const dangerColor = '#a65442';
  ctx.strokeStyle = dangerColor;
  ctx.lineWidth = 1;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(LEFT_WALL, DANGER_LINE);
  ctx.lineTo(RIGHT_WALL, DANGER_LINE);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = '12px ' + canvasFont;
  ctx.fillStyle = dangerColor;
  ctx.fillText('警戒線', LEFT_WALL + 7, DANGER_LINE - 8);
  if (pile.danger > 0) {
    ctx.fillRect(LEFT_WALL, DANGER_LINE + 2, (RIGHT_WALL - LEFT_WALL) * Math.min(1, pile.danger), 2);
  }

  if (!ended) {
    ctx.strokeStyle = '#3a4f4660';
    ctx.setLineDash([4, 7]);
    ctx.beginPath();
    ctx.moveTo(aim, dropY + PIECES[current].top + PIECES[current].h + 4);
    ctx.lineTo(aim, FLOOR);
    ctx.stroke();
    ctx.setLineDash([]);
    drawPhoto(current, aim, dropY, 0, 0, cooldown > 0 ? 0.45 : 1);
  }
  for (const body of pile.bodies) drawPhoto(body.tier, body.x, body.y, body.angle, body.squash);

  for (const effect of effects) {
    const progress = effect.age / 0.68;
    ctx.save();
    ctx.globalAlpha = 1 - progress;
    ctx.strokeStyle = '#3a4f4660';
    ctx.fillStyle = '#3a4f46';
    ctx.lineWidth = 2;
    if (!reducedMotion) {
      ctx.beginPath();
      ctx.arc(effect.x, effect.y, 13 + progress * 31, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.font = '700 19px ' + canvasFont;
    ctx.textAlign = 'center';
    ctx.fillText('+' + effect.points, effect.x, effect.y - 20 - (reducedMotion ? 0 : progress * 28));
    ctx.restore();
  }
}

function resizeCanvas() {
  const width = Math.max(1, Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2)));
  canvas.width = width;
  canvas.height = Math.round(width * BOARD_HEIGHT / BOARD_WIDTH);
}

new ResizeObserver(resizeCanvas).observe(canvas);
let previous = performance.now();
let carry = 0;

function frame(now) {
  const elapsed = Math.min(0.043, (now - previous) / 1000);
  previous = now;
  if (!ended && !confirmRestart.open && !document.hidden) {
    carry += elapsed;
    while (carry >= STEP && !ended) {
      cooldown = Math.max(0, cooldown - STEP);
      pile.step();
      carry -= STEP;
    }
  } else {
    carry = 0;
  }
  for (const effect of effects) effect.age += elapsed;
  while (effects[0]?.age >= 0.68) effects.shift();
  render();
  requestAnimationFrame(frame);
}

bestLabel.textContent = best;
updateSound();
restart();
requestAnimationFrame(frame);
