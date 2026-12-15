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
const roundKey = progressKey + '.round';
const portrait = $('portrait');
const resume = $('resume');
let combo = 0;
let awardPending = false;
let noticeTimer;

function notice(text) {
  clearTimeout(noticeTimer);
  $('guide').textContent = text;
  noticeTimer = setTimeout(() => { $('guide').textContent = ''; }, 2300);
}

function showPortrait(tier, earned = false) {
  portrait.classList.toggle('earned', earned);
  $('portrait-title').textContent = earned ? '生日印章到手！' : '第 ' + (tier + 1) + ' 級造型';
  $('portrait-photo').src = images[tier].src;
  $('portrait-photo').alt = '第 ' + (tier + 1) + ' 級照片';
  $('keep').textContent = earned ? '繼續挑戰' : '回到遊戲';
  portrait.showModal();
}
$('keep').onclick = () => portrait.close();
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
    BirthdayParkProgress.warnStorage();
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
      const zoom = document.createElement('button');
      zoom.type = 'button';
      zoom.setAttribute('aria-label', '放大第 ' + (index + 1) + ' 級照片');
      zoom.append(img, number);
      zoom.onclick = () => showPortrait(index);
      item.append(zoom);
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

const starMessage = $('star-message');
let celebration = null;
const ribbonColors = ['#e9ad33', '#ef8472', '#55ad89', '#88bddd', '#ac94cd'];

function celebrateCollection(message) {
  feedback.textContent = message;
  starMessage.textContent = message;
  starMessage.hidden = false;
  celebration = {
    age: 0,
    ribbons: reducedMotion ? [] : Array.from({ length: 64 }, (_, i) => ({
      side: i % 2 ? 1 : -1,
      delay: Math.random() * .16,
      speed: 80 + Math.random() * 315,
      lift: 420 + Math.random() * 305,
      spin: 5 + Math.random() * 10,
      color: ribbonColors[i % ribbonColors.length],
    })),
  };
}

function drawCelebration() {
  const { age, ribbons } = celebration;
  ctx.save();
  ctx.globalAlpha = Math.min(1, (2.6 - age) / .55);
  for (const ribbon of ribbons) {
    const t = age - ribbon.delay;
    if (t < 0) continue;
    const travel = ribbon.speed * (1 - Math.exp(-.9 * t)) / .9;
    ctx.save();
    ctx.translate((ribbon.side > 0 ? 0 : BOARD_WIDTH) + ribbon.side * travel,
      355 - ribbon.lift * t + 390 * t * t);
    ctx.rotate(t * ribbon.spin);
    ctx.fillStyle = ribbon.color;
    ctx.fillRect(-3, -7, 6, 14 * Math.cos(t * ribbon.spin * .7));
    ctx.restore();
  }
  const enter = reducedMotion ? 1 : Math.min(1, age / .32);
  ctx.globalAlpha *= enter;
  const lift = reducedMotion ? 0 : 28 * (1 - enter) ** 3 - age * 5;
  starMessage.style.opacity = ctx.globalAlpha;
  starMessage.style.transform = 'translateY(' + (lift / BOARD_WIDTH * 100) + 'cqw)';
  ctx.translate(BOARD_WIDTH / 2, 218 + lift);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#ffffffed';
  ctx.fillStyle = '#ffbd32';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5;
    const r = i % 2 ? 13 : 26;
    ctx.lineTo(Math.sin(a) * r, -Math.cos(a) * r);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  ctx.restore();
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
  awardPending ||= earnedNow;
  combo++;
  if (tierDiscovered) notice('解鎖新造型 · Lv.' + (tier + 1));
  else if (combo > 1) notice('連續合成 × ' + combo);
  if (tierDiscovered || earnedNow) updateCollection();
  if (topPair) feedback.textContent = '雙壓軸清場！';
  else if (earnedNow) feedback.textContent = '通關印章到手！';
  if (tierDiscovered && discoveredTiers.size === PIECES.length) {
    celebrateCollection('造型全收集，獲得一顆星！');
  } else if (tier === finalTier && !topPair) {
    celebrateCollection('合成成功！壓軸浣熊登場');
  }
  effects.push({ x, y, points, age: 0 });
  saveProgress();
  playTone('merge', tier);
}

function finish() {
  if (ended) return;
  ended = true;
  clearRound();
  $('result-text').textContent = '本局 ' + score + ' 分　·　最高 ' + best + ' 分';
  result.showModal();
}

let pile;

function clearRound() {
  try { localStorage.removeItem(roundKey); }
  catch { BirthdayParkProgress.warnStorage(); }
}

function saveRound() {
  if (!hasDropped || ended) return;
  const bodies = pile.bodies.map(({tier,x,y,vx,vy,angle,spin,landed}) =>
    ({tier,x,y,vx,vy,angle,spin,landed}));
  try {
    localStorage.setItem(roundKey, JSON.stringify({
      bodies, score, current, upcoming, bag, aim, cooldown, overflow: pile.overflowSteps,
    }));
  } catch { BirthdayParkProgress.warnStorage(); }
}

function loadRound() {
  let raw;
  try { raw = localStorage.getItem(roundKey); }
  catch { BirthdayParkProgress.warnStorage(); return; }
  if (!raw) return;
  try {
    const r = JSON.parse(raw);
    const tierOK = t => Number.isInteger(t) && !!PIECES[t];
    if (![r.current, r.upcoming, ...r.bag].every(tierOK)
      || ![r.score, r.aim, r.cooldown, r.overflow].every(Number.isFinite)
      || r.bodies.length > 200 || !r.bodies.every(b => tierOK(b.tier)
        && [b.x,b.y,b.vx,b.vy,b.angle,b.spin].every(Number.isFinite))) throw Error('Invalid round');
    for (const b of r.bodies) {
      const body = pile.add(b.tier,b.x,b.y,b.vx,b.vy,b.angle);
      body.spin = b.spin;
      body.landed = b.landed;
    }
    pile.overflowSteps = r.overflow;
    ({score, current, upcoming, bag, aim, cooldown} = r);
    hasDropped = true;
    scoreLabel.textContent = score;
    previewNext();
    $('resume-score').textContent = '上次玩到 ' + score + ' 分，照片都還在。';
    resume.showModal();
  } catch {
    clearRound();
    restart();
    notice('上次的棋盤無法讀取，已開新局。');
  }
}
window.addEventListener('pagehide', saveRound);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveRound(); });
$('resume-play').onclick = () => resume.close();
$('fresh').onclick = () => { resume.close(); requestRestart(); };

function restart() {
  if (hasDropped) clearRound();
  awardPending = false;
  combo = 0;
  clearTimeout(noticeTimer);
  $('guide').textContent = matchMedia('(pointer: fine)').matches
    ? '移動滑鼠瞄準，點一下投放。相同照片碰在一起就能合成！'
    : '左右拖曳，放開投下。相同照片碰在一起就能合成！';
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
  celebration = null;
  starMessage.hidden = true;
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
  if (!hasDropped) $('guide').textContent = '';
  combo = 0;
  hasDropped = true;
  playTone('drop');
  current = upcoming;
  upcoming = nextTier();
  cooldown = 0.48;
  aim = clampAim(aim);
  previewNext();
  saveRound();
}

function pointToAim(event) {
  const rect = canvas.getBoundingClientRect();
  aim = clampAim((event.clientX - rect.left) * BOARD_WIDTH / rect.width);
}

canvas.addEventListener('pointermove', event => {
  if (event.pointerType === 'mouse' || event.pointerId === activePointer) pointToAim(event);
});

canvas.addEventListener('blur', () => canvas.classList.remove('pointer-focus'));
canvas.addEventListener('keydown', () => canvas.classList.remove('pointer-focus'));
canvas.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0 || ended) return;
  event.preventDefault();
  canvas.classList.add('pointer-focus');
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
  const dangerColor = pile.danger > 0 ? '#b13d32' : '#687d70';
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
  ctx.fillText(pile.danger > 0 ? '快滿了！別讓照片超過警戒線' : '警戒線', LEFT_WALL + 7, DANGER_LINE - 8);
  if (pile.danger > 0) {
    ctx.fillRect(LEFT_WALL, DANGER_LINE + 2, (RIGHT_WALL - LEFT_WALL) * Math.min(1, pile.danger), 6);
  }

  if (!ended) {
    ctx.strokeStyle = '#35704460';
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
    ctx.strokeStyle = '#35704460';
    ctx.fillStyle = '#357044';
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
  if (celebration) drawCelebration();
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
  if (!ended && !confirmRestart.open && !portrait.open && !resume.open && !document.hidden) {
    carry += elapsed;
    while (carry >= STEP && !ended) {
      cooldown = Math.max(0, cooldown - STEP);
      pile.step();
      carry -= STEP;
      if (awardPending && !ended) {
        awardPending = false;
        saveRound();
        showPortrait(stampTier, true);
        break;
      }
    }
  } else {
    carry = 0;
  }
  if (celebration && (celebration.age += elapsed) >= 2.6) {
    celebration = null;
    starMessage.hidden = true;
  }
  for (const effect of effects) effect.age += elapsed;
  while (effects[0]?.age >= 0.68) effects.shift();
  render();
  requestAnimationFrame(frame);
}

bestLabel.textContent = best;
updateSound();
restart();
loadRound();
if (hasDropped) $('guide').textContent = '';
requestAnimationFrame(frame);
