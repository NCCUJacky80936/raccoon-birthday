'use strict';

(() => {
  const park = document.querySelector('.park');
  const header = park.querySelector('header');
  const tree = header.querySelector('.fir');
  const toggle = document.getElementById('tilt-snow');
  const invite = document.getElementById('snow-invite');
  const note = document.getElementById('snow-note');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.createElement('canvas');
  canvas.className = 'snowfall';
  canvas.setAttribute('aria-hidden', 'true');
  park.append(canvas);
  const ctx = canvas.getContext('2d');
  const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
  const cards = [...park.querySelectorAll('.stamp-card, .game-card')].map(element => ({
    element, grains: [], depths: new Float32Array(65), offset: 0, speed: 0,
  }));
  const flakes = [];
  let width, height, frame, last = 0, budget = 0, burst = 0;
  let tilt = 0, push = 0, drag, messageTimer;

  function layout() {
    const bounds = park.getBoundingClientRect();
    const ratio = Math.min(2, devicePixelRatio);
    width = bounds.width;
    height = bounds.height;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    for (const card of cards) {
      const box = card.element.getBoundingClientRect();
      card.left = box.left - bounds.left + 21;
      card.span = box.width - 42;
      card.top = box.top - bounds.top;
    }
    if (reduced.matches) paint();
  }

  // Flakes at different depths pass in front of nearer edges until they
  // intersect their own ledge. Tilt never changes the path through the air.
  function spawn() {
    const ledge = cards[Math.floor(Math.random() * cards.length)];
    flakes.push({
      ledge, x: Math.random() * .94 + .03, y: -4,
      radius: 1.4 + Math.random() * 1.7, phase: Math.random() * Math.PI * 2,
      speed: 65 + Math.random() * 56,
    });
  }

  function deposit(card, x, size) {
    if (card.grains.length >= 56) return;
    const restX = (x - Math.max(0, card.offset)) / (1 - Math.abs(card.offset));
    card.grains.push({ x: clamp(restX, 0, 1), size });
  }

  function advance(dt) {
    budget += dt * (burst > 0 ? 22 : 6);
    burst -= dt;
    while (budget >= 1) {
      budget--;
      spawn();
    }
    for (let i = flakes.length - 1; i >= 0; i--) {
      const f = flakes[i], c = f.ledge;
      f.y += f.speed * dt;
      f.x += Math.sin(f.phase + f.y * .024) * dt * .044;
      const x = clamp(f.x, 0, 1);
      if (f.y + f.radius >= c.top - c.depths[Math.round(x * 64)]) {
        deposit(c, x, f.radius);
        flakes.splice(i, 1);
      }
    }
    push *= Math.exp(-3.2 * dt);
    for (const c of cards) {
      // Damped motion lets snow carry a little momentum when the phone stops.
      const target = clamp(tilt * .36 + push, -.43, .43);
      c.speed += ((target - c.offset) * 42 - c.speed * 9) * dt;
      c.offset = clamp(c.offset + c.speed * dt, -.46, .46);
    }
  }

  function ridge(c) {
    const d = c.depths;
    d.fill(0);
    for (const grain of c.grains) {
      // Compress toward the downhill end without piling outside the card.
      const center = 64 * (grain.x * (1 - Math.abs(c.offset)) + Math.max(0, c.offset));
      for (let j = Math.max(0, Math.floor(center) - 3); j <= Math.min(64, center + 3); j++) {
        const weight = Math.max(0, 1 - ((j - center) / 3) ** 2);
        d[j] += grain.size * weight * weight;
      }
    }
    const cap = clamp(height / 110, 4, 8);
    const step = c.span / 64;
    ctx.beginPath();
    ctx.moveTo(c.left, c.top);
    for (let j = 0; j <= 64; j++) {
      d[j] = cap * (1 - Math.exp(-d[j] / cap)) * Math.min(1, j / 2, (64 - j) / 2);
      const x = c.left + j * step;
      ctx.quadraticCurveTo(x - step, c.top - (d[j-1] || 0), x - step / 2, c.top - (d[j] + (d[j-1] || 0)) / 2);
    }
    for (let j = 64; j >= 0; j--) {
      ctx.lineTo(c.left + j * step, c.top + d[j] * .53);
    }
    ctx.closePath();
    ctx.shadowColor = '#799eaa99';
    ctx.shadowBlur = 3;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.shadowColor = 'transparent';
  }

  function paint() {
    ctx.clearRect(0, 0, width, height);
    for (const c of cards) if (c.grains.length) ridge(c);
    for (const f of flakes) {
      const x = f.ledge.left + clamp(f.x, 0, 1) * f.ledge.span;
      ctx.beginPath();
      ctx.arc(x, f.y, f.radius, 0, Math.PI * 2);
      ctx.fillStyle = f.y < cards[0].top ? '#fff' : '#f5fbffbe';
      ctx.fill();
      ctx.lineWidth = .7;
      ctx.strokeStyle = '#9ebeca70';
      ctx.stroke();
    }
  }

  function animate(now) {
    frame = requestAnimationFrame(animate);
    if (now - last < 31) return;
    advance(Math.min(.05, (now - last) / 1000));
    last = now;
    paint();
  }
  function sync() {
    cancelAnimationFrame(frame);
    if (document.hidden || document.querySelector('dialog[open]')) return;
    last = performance.now();
    if (reduced.matches) {
      flakes.length = 0;
      paint();
    } else frame = requestAnimationFrame(animate);
  }

  function say(text) {
    clearTimeout(messageTimer);
    note.textContent = text;
    messageTimer = setTimeout(() => { note.textContent = ''; }, 2500);
  }
  tree.onclick = () => {
    if (reduced.matches) {
      for (const card of cards) for (let j = 0; j < 5; j++) deposit(card, Math.random(), 3);
      paint();
      return;
    }
    burst = 1.4;
    tree.querySelector('svg').animate([0, -9, 7, -4, 0].map(a => ({ transform: 'rotate(' + a + 'deg)' })), { duration: 460 });
  };
  header.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.target.closest('button')) return;
    header.setPointerCapture(e.pointerId);
    drag = e.clientX;
  });
  header.addEventListener('pointermove', e => {
    if (drag == null || !header.hasPointerCapture(e.pointerId)) return;
    push = clamp(push + (e.clientX - drag) / 100, -.8, .8);
    drag = e.clientX;
    if (reduced.matches) {
      for (const c of cards) c.offset = clamp(push, -.42, .42);
      paint();
    }
  });
  header.addEventListener('lostpointercapture', () => { drag = null; });

  // Remember consent only in this tab. Never store orientation samples.
  const key = 'birthday-snow-tilt';
  const sensor = window.DeviceOrientationEvent;
  let enabled = false, watchdog, choice;
  try { choice = sessionStorage.getItem(key); } catch {}
  function remember(value) {
    choice = value;
    try { sessionStorage.setItem(key, value); } catch {}
  }
  function orient({ beta, gamma }) {
    if (!Number.isFinite(beta) || !Number.isFinite(gamma)) return;
    clearTimeout(watchdog);
    const rad = Math.PI / 180;
    // Some mobile WebViews report the host display's rotation in portrait.
    const rotation = screen.orientation?.angle ?? window.orientation ?? 0;
    const portrait = window.innerHeight > window.innerWidth;
    const angle = portrait && Math.abs(rotation) % 180 === 90 ? 0 : rotation * rad;
    const gravity = Math.cos(angle) * Math.sin(gamma * rad) * Math.cos(beta * rad)
      + Math.sin(angle) * Math.sin(beta * rad);
    tilt = Math.abs(gravity) < .04 ? 0 : clamp(gravity * 3, -1, 1);
  }
  function setTilt(on) {
    clearTimeout(watchdog);
    enabled = on;
    tilt = 0;
    toggle.setAttribute('aria-pressed', String(on));
    toggle.textContent = on ? '關閉傾斜' : '傾斜玩雪';
    window.removeEventListener('deviceorientation', orient);
    if (!on) return;
    window.addEventListener('deviceorientation', orient);
    watchdog = setTimeout(() => {
      remember('off');
      setTilt(false);
      say('沒收到感測訊號，左右滑動標題也能玩雪');
    }, 4000);
  }
  async function enable() {
    invite.close();
    toggle.disabled = true;
    try {
      if (sensor.requestPermission && await sensor.requestPermission() !== 'granted') {
        say('未開啟感測，左右滑動標題也能玩雪');
        return;
      }
      remember('on');
      setTilt(true);
    } catch {
      say('無法開啟感測，試試左右滑動標題');
    } finally { toggle.disabled = false; }
  }
  toggle.onclick = () => {
    if (!enabled) return enable();
    remember('off');
    setTilt(false);
  };
  document.getElementById('snow-allow').onclick = enable;
  function setup() {
    const touch = navigator.maxTouchPoints > 0 || 'ontouchstart' in window || matchMedia('(pointer: coarse)').matches;
    const available = !!sensor && isSecureContext && (touch || !!sensor.requestPermission) && !reduced.matches;
    toggle.hidden = !available;
    setTilt(available && choice === 'on');
    if (available && !choice && !document.querySelector('dialog[open]')) {
      remember('off');
      invite.showModal();
    }
    if (!available && invite.open) invite.close();
    sync();
  }
  const observer = new ResizeObserver(layout);
  for (const el of [park, header, ...cards.map(c => c.element)]) observer.observe(el);
  new MutationObserver(sync).observe(park.parentElement, { subtree: true, attributeFilter: ['open'] });
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', setup);
  window.addEventListener('pageshow', e => {
    if (e.persisted) {
      try { choice = sessionStorage.getItem(key); } catch {}
      setup();
    } else sync();
  });
  window.addEventListener('pagehide', () => {
    setTilt(false);
    cancelAnimationFrame(frame);
  });
  layout();
  setup();
})();
