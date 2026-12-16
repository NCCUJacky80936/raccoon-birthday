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
  const shelves = [...park.querySelectorAll('.stamp-card, .game-card')].map(element => ({ element }));
  // The same grains stay in the globe for the entire visit.
  const mix = [
    { count: 30, radius: 5.3, kind: 'large' },
    { count: 60, radius: 3.6, kind: 'medium' },
    { count: 48, radius: 2.2, kind: 'small' },
    { count: 12, radius: 3.5, kind: 'glitter' },
  ];
  const flakes = mix.flatMap(({ count, radius, kind }) =>
    Array.from({ length: count }, () => ({
      kind, baseRadius: radius + Math.random(), phase: Math.random() * Math.PI * 2,
      resistance: 2 + Math.random() * 6, vx: 0, vy: 0, spin: Math.random() * 2 - 1,
    })));
  // Stagger the four groups so sizes are mixed throughout the fall.
  for (let i = flakes.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [flakes[i], flakes[j]] = [flakes[j], flakes[i]];
  }
  flakes.forEach((f, i) => { f.delay = 6 * (i + Math.random()) / flakes.length; });
  const glitter = flakes.filter(f => f.kind === 'glitter');
  const glints = [...glitter, ...flakes.filter(f => f.kind === 'large').slice(0, 8)];
  const sound = document.getElementById('snow-sound');
  const soundKey = 'birthday-globe-muted';
  const Audio = window.AudioContext || window.webkitAudioContext;
  let audio, output, unlocking, muted = false, lastSparkle = -Infinity;
  function setMuted(value) {
    muted = value;
    sound.setAttribute('aria-pressed', String(!muted));
    sound.title = muted ? '開啟玩雪音效' : '關閉玩雪音效';
    if (output) output.gain.setTargetAtTime(muted ? 0 : 1, audio.currentTime, .005);
  }
  function readSound() {
    try { setMuted(localStorage.getItem(soundKey) === '1'); } catch {}
  }
  readSound();
  window.addEventListener('storage', e => { if (e.key === soundKey) readSound(); });
  sound.onclick = () => {
    setMuted(!muted);
    try { localStorage.setItem(soundKey, muted ? '1' : '0'); } catch {}
    if (!muted) prepareAudio();
  };
  // Motion events alone cannot unlock mobile audio. Prepare silently on a tap.
  function prepareAudio() {
    if (muted || !Audio || reduced.matches || document.hidden || audio?.state === 'running') return;
    try {
      if (!audio) {
        audio = new Audio();
        output = audio.createGain();
        output.connect(audio.destination);
      }
      unlocking = audio.resume().catch(() => {});
    } catch { /* Snow still works without Web Audio. */ }
  }
  for (const event of ['touchend', 'pointerup', 'click']) {
    document.addEventListener(event, prepareAudio, { capture: true, passive: true });
  }
  function chime(strength) {
    if (muted || !audio || audio.state !== 'running') return;
    const now = audio.currentTime;
    const root = [783.99, 880, 1046.5][Math.floor(Math.random() * 3)];
    for (const [ratio, delay, level] of [[1, 0, .018], [1.5, .065, .011], [2, .14, .006]]) {
      const tone = audio.createOscillator();
      const envelope = audio.createGain();
      const start = now + delay;
      tone.frequency.value = root * ratio;
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(level * clamp(strength, .6, 1), start + .018);
      envelope.gain.exponentialRampToValueAtTime(.00001, start + .39);
      tone.connect(envelope).connect(output);
      tone.start(start);
      tone.stop(start + .4);
    }
  }
  const sparkle = new Path2D('M0 -1 Q.1 -.1 .85 0 Q.1 .1 0 1 Q-.1 .1 -.85 0 Q-.1 -.1 0 -1Z');
  let width, height, frame, last, carry = 0, clock = 0, quiet = 0;
  let tiltX = 0, tiltY = 1, gravityX = 0, gravityY = 1;
  let drag, messageTimer, paused = true;
  const step = 1 / 90;
  const buckets = new Map();
  function layout() {
    const bounds = park.getBoundingClientRect();
    const ratio = Math.min(2, devicePixelRatio);
    const oldW = width, oldH = height;
    width = bounds.width;
    height = bounds.height;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    // Keep settled grains attached to their ledge through a viewport reflow.
    const anchors = flakes.map(f => oldW && shelves.find(s =>
      f.x >= s.left && f.x <= s.right && f.y <= s.top && s.top - f.y < 44
      && Math.abs(f.vy) < 28));
    for (const s of shelves) {
      const box = s.element.getBoundingClientRect();
      s.before = { left: s.left, right: s.right, top: s.top };
      s.left = box.left - bounds.left;
      s.right = box.right - bounds.left;
      s.top = box.top - bounds.top;
      s.bottom = box.bottom - bounds.top;
      s.radius = Math.min(parseFloat(getComputedStyle(s.element).borderTopLeftRadius), box.height / 2);
    }
    const first = shelves[0];
    const sizeScale = clamp((first.top - header.offsetTop) / 135, .68, 1);
    for (const [i, f] of flakes.entries()) {
      f.r = f.baseRadius * sizeScale;
      const ledge = anchors[i];
      if (!oldW || f.delay > 0) {
        f.x = first.left + 49 + Math.random() * (first.right - first.left - 98);
        f.y = f.r;
      } else if (ledge) {
        const old = ledge.before;
        const fraction = (f.x - old.left) / (old.right - old.left);
        f.x = ledge.left + fraction * (ledge.right - ledge.left);
        f.y = Math.max(f.r, ledge.top - (old.top - f.y));
      } else {
        f.x = clamp(f.x * width / oldW, f.r, width - f.r);
        f.y = clamp(f.y * height / oldH, f.r, height - f.r);
      }
    }
    for (const f of flakes) constrain(f);
    paint();
    wake();
  }

  // Soft snow absorbs slow contacts and barely rebounds even after a shake.
  const rebound = speed => speed > 55 ? Math.min(speed * .035, 10) : 0;

  // Resolve a disc against the full rounded rectangle, including its underside.
  function constrain(f) {
    if (f.x < f.r || f.x > width - f.r) {
      f.x = clamp(f.x, f.r, width - f.r);
      f.vx = f.x === f.r ? rebound(-f.vx) : -rebound(f.vx);
    }
    if (f.y < f.r) {
      f.y = f.r;
      f.vy = rebound(-f.vy);
    }
    if (f.y > height - f.r) {
      f.y = height - f.r;
      f.vy = -rebound(f.vy);
      f.vx *= .94;
    }
    for (const s of shelves) {
      if (f.x + f.r <= s.left || f.x - f.r >= s.right ||
          f.y + f.r <= s.top || f.y - f.r >= s.bottom) continue;
      const r = s.radius;
      let nx = f.x - clamp(f.x, s.left + r, s.right - r);
      let ny = f.y - clamp(f.y, s.top + r, s.bottom - r);
      const dist = Math.sqrt(nx * nx + ny * ny);
      if (dist >= r + f.r) continue;
      if (dist > 0) {
        nx /= dist;
        ny /= dist;
        f.x += nx * (r + f.r - dist);
        f.y += ny * (r + f.r - dist);
      } else {
        // A reflow can place a particle deep inside a resized card.
        const nearest = Math.min(f.x - s.left, s.right - f.x, f.y - s.top, s.bottom - f.y);
        if (nearest === f.y - s.top) ny = -1;
        else if (nearest === s.bottom - f.y) ny = 1;
        else nx = nearest === f.x - s.left ? -1 : 1;
        f.x += nx * (nearest + f.r);
        f.y += ny * (nearest + f.r);
      }
      const impact = Math.min(0, f.vx * nx + f.vy * ny);
      const impulse = rebound(-impact) - impact;
      f.vx += nx * impulse;
      f.vy += ny * impulse;
      if (Math.abs(ny) > .98) f.vx *= Math.abs(gravityX) < .04 ? .68 : .96;
    }
  }

  function separate(a, b) {
    const dx = a.x - b.x, dy = a.y - b.y;
    const min = a.r + b.r;
    const squared = dx * dx + dy * dy;
    if (squared >= min * min) return;
    const distance = Math.sqrt(squared) || .001;
    const nx = dx / distance, ny = dy / distance;
    const share = b.r ** 2 / (a.r ** 2 + b.r ** 2);
    const overlap = min - distance;
    a.x += nx * overlap * share;
    a.y += ny * overlap * share;
    b.x -= nx * overlap * (1 - share);
    b.y -= ny * overlap * (1 - share);
    const hit = Math.min(0, (a.vx - b.vx) * nx + (a.vy - b.vy) * ny);
    a.vx -= hit * nx * share;
    a.vy -= hit * ny * share;
    b.vx += hit * nx * (1 - share);
    b.vy += hit * ny * (1 - share);
  }

  function advance(dt) {
    clock += dt;
    gravityX += (tiltX - gravityX) * .12;
    gravityY += (tiltY - gravityY) * .12;
    let active = false;
    for (const f of flakes) {
      if (f.delay > 0) {
        f.delay -= dt;
        active = true;
        if (f.delay > 0) continue;
      }
      f.previous = f.y;
      f.previousX = f.x;
      const airborne = Math.min(1, Math.abs(f.vy) / 42);
      const flutter = Math.sin(f.phase + clock * 2.45) * 92 * airborne;
      f.vx += (gravityX * 825 + flutter) * dt;
      f.vy += gravityY * 420 * dt;
      // Small crystals settle more slowly. A strong throw briefly overcomes drag.
      const drag = f.vy * gravityY >= 0 ? 14 / f.baseRadius : 1.45;
      // Cushion only the descent, preserving upward throws and tilt response.
      const cushion = f.vy > 0 && gravityY > 0 ? f.resistance * airborne * gravityY : 0;
      f.vx /= 1 + dt * drag;
      f.vy /= 1 + dt * (drag + cushion);
      // Substep a fast throw so it cannot jump across a corner.
      const moves = Math.ceil(Math.max(Math.abs(f.vx), Math.abs(f.vy)) * dt / 4) || 1;
      for (let n = 0; n < moves; n++) {
        f.x += f.vx * dt / moves;
        f.y += f.vy * dt / moves;
        constrain(f);
      }
      f.phase += f.spin * .65 * dt * airborne;
    }
    // Local contact passes let the grains pile, roll and spill over the ends.
    for (let pass = 0; pass < 3; pass++) {
      buckets.clear();
      for (const f of flakes) {
        if (f.delay > 0) continue;
        const key = Math.floor(f.x / 14) + Math.floor(f.y / 14) * 512;
        for (let row = key - 512; row <= key + 512; row += 512) {
          for (let j = row - 1; j <= row + 1; j++) {
            for (let b = buckets.get(j); b; b = b.next) separate(f, b);
          }
        }
        f.next = buckets.get(key);
        buckets.set(key, f);
      }
      for (const f of flakes) if (f.delay <= 0) constrain(f);
    }
    for (const f of flakes) {
      // Static friction keeps a settled heap from slowly squeezing itself
      // off the ends. A real tilt releases the grains again.
      if (Math.abs(gravityX) < .04 && Math.abs(f.vx) < 22 && Math.abs(f.vy) < 18) {
        f.vx *= .25;
        // Packed snow resists small sideways contact corrections too.
        if (Math.abs(f.y - f.previous) < .15) {
          f.x += (f.previousX - f.x) * .94;
          constrain(f);
        }
      }
      if (Math.abs(f.vx) > 8 || Math.abs(f.y - f.previous) > .14) active = true;
    }
    quiet = active ? 0 : quiet + dt;
  }

  // Render each crystal independently, including while resting on a ledge.
  function paint() {
    ctx.clearRect(0, 0, width, height);
    const crystals = new Path2D();
    for (const f of flakes) {
      if (f.delay > 0 || f.kind === 'glitter') continue;
      for (let arm = 0; arm < 6; arm++) {
        const angle = f.phase + arm * Math.PI / 3;
        const dx = f.r * Math.cos(angle), dy = f.r * Math.sin(angle);
        crystals.moveTo(f.x, f.y);
        crystals.lineTo(f.x + dx, f.y + dy);
        if (f.kind !== 'large') continue;
        for (const sign of [-1, 1]) {
          crystals.moveTo(f.x + dx * .5, f.y + dy * .5);
          crystals.lineTo(f.x + dx * .72 - sign * dy * .23, f.y + dy * .72 + sign * dx * .23);
        }
      }
    }
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#7399ae52';
    ctx.lineWidth = 2.2;
    ctx.stroke(crystals);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.45;
    ctx.stroke(crystals);
    ctx.restore();
    for (const [i, f] of glitter.entries()) {
      if (f.delay > 0) continue;
      const motion = f.previous == null ? 0 : clamp((Math.hypot(f.x - f.previousX, f.y - f.previous) / step - 12) / 55, 0, 1);
      const flash = motion * (.5 + .5 * Math.sin(clock * 4 + f.phase)) ** 4;
      const size = f.r * .8 + motion + flash * 3;
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.phase * .45);
      ctx.scale(size, size);
      ctx.shadowOffsetY = 0;
      ctx.shadowBlur = 1 + flash * 3;
      ctx.shadowColor = i % 2 ? '#94b3ce' : '#f6c458';
      ctx.fillStyle = i % 2 ? '#a5bfd4' : '#edb846';
      ctx.globalAlpha = .68 + motion * .32;
      ctx.fill(sparkle);
      ctx.fillStyle = '#fff';
      ctx.scale(.38 + flash * .38, .38 + flash * .38);
      ctx.fill(sparkle);
      ctx.restore();
    }
    if (reduced.matches) return;
    for (const [i, f] of glints.entries()) {
      if (!f.glowUntil || f.glowUntil <= clock) continue;
      const progress = (f.glowUntil - clock) / .48;
      if (progress >= 1) continue;
      const light = Math.sin(progress * Math.PI) ** 2 * f.brightness;
      const size = f.r + 5 * light;
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.phase + progress * .65);
      ctx.scale(size, size);
      const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, 1.65);
      halo.addColorStop(0, i % 2 ? '#addefe' : '#ffda78');
      halo.addColorStop(1, i % 2 ? '#addefe00' : '#ffda7800');
      ctx.globalAlpha = light * .85;
      ctx.fillStyle = halo;
      ctx.fillRect(-1.65, -1.65, 3.3, 3.3);
      ctx.fillStyle = '#fff';
      ctx.fill(sparkle);
      ctx.restore();
    }
  }

  function animate(now) {
    frame = null;
    carry += Math.min(.055, (now - last) / 1000);
    last = now;
    while (carry >= step) {
      advance(step);
      carry -= step;
    }
    paint();
    if (quiet < .65) frame = requestAnimationFrame(animate);
  }
  function wake() {
    quiet = 0;
    if (paused || frame != null) return;
    if (reduced.matches) {
      paint();
      return;
    }
    last = performance.now();
    frame = requestAnimationFrame(animate);
  }
  function sync() {
    cancelAnimationFrame(frame);
    frame = null;
    paused = document.hidden || !!document.querySelector('dialog[open]');
    if (!paused && !announceTea()) wake();
  }

  function sparkleBurst(strength) {
    // One visible burst earns one point, even when mobile audio is unavailable.
    const thrownAt = performance.now();
    if (thrownAt - lastSparkle < 540) return;
    lastSparkle = thrownAt;
    // Allow a first tap to finish unlocking audio, but never replay a stale toss.
    unlocking?.then(() => {
      if (!paused && !reduced.matches && performance.now() - thrownAt < 120) chime(strength);
    });
    for (const f of glints) {
      f.glowUntil = clock + .48 + Math.random() * .06;
      f.brightness = clamp(strength, .65, 1);
    }
    if (shakes >= rewardTarget) return;
    shakes++;
    try { localStorage.setItem(shakeKey, String(shakes)); } catch {}
    // Let the final chime and glow finish before the dialog pauses the globe.
    if (shakes === rewardTarget) setTimeout(showReward, 540);
  }

  function toss(strength, direction = 0) {
    if (paused || reduced.matches) return;
    sparkleBurst(strength);
    for (const f of flakes) {
      f.delay = 0;
      const impulse = strength * (.42 + Math.random() * .85);
      f.vx = clamp(.25 * f.vx + (direction * 370 + (Math.random() - .5) * 1260) * impulse, -1100, 1100);
      const lift = 270 + f.y * .83 + Math.random() * 1100;
      f.vy = clamp(.18 * f.vy - lift * impulse, -2250, 250);
    }
    wake();
  }

  function say(text) {
    clearTimeout(messageTimer);
    note.textContent = text;
    messageTimer = setTimeout(() => { note.textContent = ''; }, 2500);
  }
  tree.onclick = () => {
    if (reduced.matches) return;
    toss(1);
    tree.querySelector('svg').animate([0, -9, 7, -4, 0].map(a => ({ transform: 'rotate(' + a + 'deg)' })), { duration: 460 });
  };

  // A swipe on the title works even without sensor access.
  header.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.target.closest('button')) return;
    header.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, time: e.timeStamp };
  });
  header.addEventListener('pointerup', e => {
    if (!drag || !header.hasPointerCapture(e.pointerId)) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    const length = Math.hypot(dx, dy);
    if (length > 15) toss(clamp(length / Math.max(70, e.timeStamp - drag.time) * 1.7, .45, 1.35), dx / length);
    drag = null;
  });
  header.addEventListener('lostpointercapture', () => { drag = null; });

  const key = 'birthday-globe-motion';
  const orientation = window.DeviceOrientationEvent;
  const motion = window.DeviceMotionEvent;
  let enabled = false, watchdog, choice, lastPulse = -Infinity, baseline;
  function readChoice() {
    try { choice = localStorage.getItem(key); } catch {}
    if (!choice) {
      try { choice = sessionStorage.getItem(key); } catch {}
      if (choice) remember(choice);
    }
  }
  readChoice();
  function remember(value) {
    choice = value;
    try { localStorage.setItem(key, value); }
    catch { try { sessionStorage.setItem(key, value); } catch {} }
  }
  function screenAngle() {
    const degrees = screen.orientation?.angle ?? window.orientation ?? 0;
    if (innerHeight > innerWidth && Math.abs(degrees) % 180 === 90) return 0;
    return degrees * Math.PI / 180;
  }
  function orient({ beta, gamma }) {
    if (paused || !Number.isFinite(beta) || !Number.isFinite(gamma)) return;
    clearTimeout(watchdog);
    const rad = Math.PI / 180, angle = screenAngle();
    // Project gravity onto the screen axes, including landscape rotation.
    const right = Math.sin(gamma * rad) * Math.cos(beta * rad);
    const down = Math.sin(beta * rad);
    const lateral = Math.cos(angle) * right + Math.sin(angle) * down;
    const vertical = Math.cos(angle) * down - Math.sin(angle) * right;
    const x = Math.sign(lateral) * clamp((Math.abs(lateral) - .055) * 2.6, 0, 1);
    // Keep the initial fall on a level table. Once tilted, either end can be downhill.
    const levelBias = .32 * clamp(1 - Math.abs(vertical) / .07, 0, 1);
    const y = clamp(vertical * 2.5 + levelBias, -1, 1);
    if (Math.abs(x - tiltX) > .018 || Math.abs(y - tiltY) > .018 ||
        (!x && tiltX) || (!y && tiltY)) {
      tiltX = x;
      tiltY = y;
      wake();
    }
  }

  const shakeKey = 'birthday-globe-shakes-v1';
  const rewardTarget = 50;
  const teaNoticeKey = 'birthday-tea-announced-v1';
  let shakes = 0, announced = false;
  function announceTea() {
    if (shakes < rewardTarget || announced || document.hidden || document.querySelector('dialog[open]')) return false;
    try { announced = localStorage.getItem(teaNoticeKey) === '1'; } catch {}
    if (announced) return false;
    const ticket = document.getElementById('tea-ticket');
    if (!ticket) return false;
    const title = ticket.querySelector('h2');
    const label = ticket.querySelector('.ticket-number');
    const original = title.textContent;
    title.textContent = '🎉 隱藏任務解鎖！';
    label.hidden = true;
    ticket.addEventListener('close', () => {
      title.textContent = original;
      label.hidden = false;
    }, { once: true });
    ticket.showModal();
    announced = true;
    try { localStorage.setItem(teaNoticeKey, '1'); } catch {}
    return true;
  }
  function restoreShakes() {
    try {
      const saved = Number(localStorage.getItem(shakeKey));
      if (Number.isSafeInteger(saved)) shakes = Math.max(shakes, saved);
    } catch {}
    if (shakes >= rewardTarget) showReward();
  }
  function showReward() {
    if (document.getElementById('tea-ticket')) return;
    document.body.append(document.getElementById('tea-reward').content.cloneNode(true));
    const ticket = document.getElementById('tea-ticket');
    const button = document.getElementById('tea-open');
    setupVoucher(ticket, '謝謝黑貓大帥哥的德國珍奶🧋');
    toggle.before(button);
    button.onclick = () => ticket.showModal();
    announceTea();
  }
  restoreShakes();
  window.addEventListener('pageshow', restoreShakes);
  window.addEventListener('storage', e => {
    if (e.key === shakeKey) restoreShakes();
  });

  function shake(event) {
    if (paused) return;
    let a = event.acceleration;
    if (!Number.isFinite(a?.x)) {
      // Remove the slowly changing gravity component when only raw data exists.
      const raw = event.accelerationIncludingGravity;
      if (!Number.isFinite(raw?.x)) return;
      baseline ??= { x: raw.x, y: raw.y, z: raw.z };
      a = {};
      for (const axis of ['x', 'y', 'z']) {
        baseline[axis] += (raw[axis] - baseline[axis]) * .18;
        a[axis] = raw[axis] - baseline[axis];
      }
    }
    if (![a.x, a.y, a.z].every(Number.isFinite)) return;
    clearTimeout(watchdog);
    const force = Math.hypot(a.x, a.y, a.z);
    const now = performance.now();
    // Physics can respond faster than the shared sound and sparkle cooldown.
    if (force < 4.5 || now - lastPulse < 200) return;
    lastPulse = now;
    const angle = screenAngle();
    const side = (-a.x * Math.cos(angle) + a.y * Math.sin(angle)) / force;
    toss(clamp(force / 11, .52, 1.4), side);
  }
  function setTilt(on, silent = false) {
    clearTimeout(watchdog);
    enabled = on;
    tiltX = 0;
    tiltY = 1;
    baseline = null;
    toggle.setAttribute('aria-pressed', String(on));
    toggle.textContent = on ? '關閉感測' : '搖動玩雪';
    window.removeEventListener('deviceorientation', orient);
    window.removeEventListener('devicemotion', shake);
    if (!on) {
      wake();
      return;
    }
    window.addEventListener('deviceorientation', orient);
    window.addEventListener('devicemotion', shake);
    watchdog = setTimeout(() => {
      setTilt(false);
      if (!silent) say('沒收到感測訊號，點聖誕樹也能搖雪');
    }, 5000);
  }
  async function enable() {
    invite.close();
    toggle.disabled = true;
    try {
      // Both requests must start in the same user gesture on iOS.
      const requests = [motion, orientation].filter(api => api?.requestPermission);
      const grants = await Promise.all(requests.map(api => api.requestPermission()));
      if (grants.some(value => value !== 'granted')) {
        say('未開啟感測，點聖誕樹也能搖雪');
        return;
      }
      if (reduced.matches) return;
      remember('on');
      setTilt(true);
    } catch {
      say('無法開啟感測，試試點聖誕樹');
    } finally { toggle.disabled = false; }
  }
  toggle.onclick = () => {
    if (!enabled) return enable();
    remember('off');
    setTilt(false);
  };
  const welcomeKey = 'birthday-park-welcome-v1';
  const option = document.getElementById('motion-option');
  const allow = document.getElementById('snow-allow');
  let welcomeSeen = false;
  function visited() {
    if (welcomeSeen) return true;
    try { if (localStorage.getItem(welcomeKey)) return true; } catch {}
    // A browser can allow reads while refusing writes (e.g. storage quota).
    try { if (sessionStorage.getItem(welcomeKey)) return true; } catch {}
    return false;
  }
  invite.querySelector('form').onsubmit = event => {
    event.preventDefault();
    if (!option.hidden && allow.checked) enable();
    else invite.close();
  };
  function setup() {
    const touch = navigator.maxTouchPoints > 0 || 'ontouchstart' in window || matchMedia('(pointer: coarse)').matches;
    const available = !!(motion || orientation) && isSecureContext && (touch || !!motion?.requestPermission || !!orientation?.requestPermission) && !reduced.matches;
    tree.disabled = reduced.matches;
    sound.hidden = !Audio || reduced.matches;
    toggle.hidden = !available;
    setTilt(available && choice === 'on', true);
    option.hidden = !available || !!choice;
    if (!visited() && !document.querySelector('dialog[open]')) {
      invite.showModal();
      welcomeSeen = true;
      try { localStorage.setItem(welcomeKey, '1'); }
      catch { try { sessionStorage.setItem(welcomeKey, '1'); } catch {} }
    }
    sync();
  }
  const observer = new ResizeObserver(layout);
  for (const el of [park, header, ...shelves.map(c => c.element)]) observer.observe(el);
  new MutationObserver(sync).observe(park.parentElement, { subtree: true, attributeFilter: ['open'] });
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', setup);
  window.addEventListener('pageshow', e => {
    if (e.persisted) {
      readSound();
      readChoice();
      setup();
    } else sync();
  });
  window.addEventListener('pagehide', () => {
    // Back/forward cache preserves open dialogs along with the page.
    if (invite.open) invite.close();
    setTilt(false);
    cancelAnimationFrame(frame);
  });
  layout();
  setup();
})();
