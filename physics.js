'use strict';

const BOARD_WIDTH = 424;
const BOARD_HEIGHT = 590;
const LEFT_WALL = 10;
const RIGHT_WALL = BOARD_WIDTH - LEFT_WALL;
const FLOOR = BOARD_HEIGHT - 12;
const DANGER_LINE = 180;
const STEP = 1 / 120;
const CONTACT_PASSES = 6;
const OVERFLOW_STEPS = Math.round(1.6 / STEP);

for (const piece of PIECES) {
  piece.radius = Math.max(...piece.parts.map(([x, y, r]) => Math.hypot(x, y) + r));
}

class PhotoPile {
  constructor(onMerge, onOverflow) {
    this.bodies = [];
    this.onMerge = onMerge;
    this.onOverflow = onOverflow;
    this.overflowSteps = 0;
  }

  get danger() {
    return this.overflowSteps / OVERFLOW_STEPS;
  }

  add(tier, x, y, vx = 0, vy = 0, angle = 0) {
    const piece = PIECES[tier];
    const inverseMass = (PIECES[0].radius / piece.radius) ** 1.65;
    const body = {
      tier, x, y, vx, vy, angle, spin: 0, inverseMass,
      inverseInertia: 2 * inverseMass / piece.radius ** 2,
      radius: piece.radius, circles: piece.parts.map(([, , r]) => ({ x: 0, y: 0, r })),
      landed: false, dead: false, squash: 0,
    };
    this.sync(body);
    this.bodies.push(body);
    return body;
  }

  sync(body) {
    const cosine = Math.cos(body.angle);
    const sine = Math.sin(body.angle);
    PIECES[body.tier].parts.forEach(([x, y], i) => {
      body.circles[i].x = body.x + x * cosine - y * sine;
      body.circles[i].y = body.y + x * sine + y * cosine;
    });
  }

  step() {
    for (const body of this.bodies) {
      body.vy += 1280 * STEP;
      body.vx *= 0.975;
      body.spin *= 0.994;
      body.x += body.vx * STEP;
      body.y += body.vy * STEP;
      body.angle += body.spin * STEP;
      body.squash = Math.max(0, body.squash - STEP * 1.5);
      this.sync(body);
    }

    for (let iteration = 0; iteration < CONTACT_PASSES; iteration++) {
      const count = this.bodies.length;
      for (let i = 0; i < count; i++) {
        const a = this.bodies[i];
        if (a.dead) continue;
        this.boundaries(a);
        for (let j = i + 1; j < count && !a.dead; j++) {
          const b = this.bodies[j];
          if (b.dead) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const reach = a.radius + b.radius;
          if (dx * dx + dy * dy > reach * reach) continue;
          const contact = this.contact(a, b);
          if (!contact) continue;
          a.landed = true;
          b.landed = true;
          if (a.tier === b.tier) this.combine(a, b);
          else this.resolve(a, b, contact.nx, contact.ny, contact.depth, contact.x, contact.y);
        }
      }
      this.bodies = this.bodies.filter(body => !body.dead);
    }
    this.checkOverflow();
  }

  contact(a, b) {
    let deepest = 0;
    let first;
    let second;
    for (const ca of a.circles) {
      for (const cb of b.circles) {
        const dx = cb.x - ca.x;
        const dy = cb.y - ca.y;
        const reach = ca.r + cb.r - deepest;
        if (reach <= 0 || dx * dx + dy * dy >= reach * reach) continue;
        deepest = ca.r + cb.r - Math.hypot(dx, dy);
        first = ca;
        second = cb;
      }
    }
    if (!first) return null;
    const dx = second.x - first.x;
    const dy = second.y - first.y;
    const distance = Math.hypot(dx, dy);
    const nx = distance > 0.001 ? dx / distance : 1;
    const ny = distance > 0.001 ? dy / distance : 0;
    return {
      nx, ny, depth: deepest,
      x: first.x + nx * (first.r - deepest / 2),
      y: first.y + ny * (first.r - deepest / 2),
    };
  }

  boundaries(body) {
    const sides = [
      { nx: -1, ny: 0, depth: circle => LEFT_WALL - circle.x + circle.r },
      { nx: 1, ny: 0, depth: circle => circle.x + circle.r - RIGHT_WALL },
      { nx: 0, ny: 1, depth: circle => circle.y + circle.r - FLOOR },
    ];
    for (const { nx, ny, depth } of sides) {
      let overlap = 0;
      let part;
      for (const circle of body.circles) {
        const penetration = depth(circle);
        if (penetration <= overlap) continue;
        overlap = penetration;
        part = circle;
      }
      if (!part) continue;
      if (ny) body.landed = true;
      this.resolve(body, null, nx, ny, overlap, part.x + nx * part.r, part.y + ny * part.r);
    }
  }

  resolve(a, b, nx, ny, depth, x, y) {
    const inverseMass = a.inverseMass + (b?.inverseMass ?? 0);
    const ax = x - a.x;
    const ay = y - a.y;
    const bx = b ? x - b.x : 0;
    const by = b ? y - b.y : 0;
    const dvx = (b ? b.vx - b.spin * by : 0) - (a.vx - a.spin * ay);
    const dvy = (b ? b.vy + b.spin * bx : 0) - (a.vy + a.spin * ax);
    const normalSpeed = dvx * nx + dvy * ny;

    if (normalSpeed < 0) {
      const an = ax * ny - ay * nx;
      const bn = bx * ny - by * nx;
      const normalMass = inverseMass + an * an * a.inverseInertia + bn * bn * (b?.inverseInertia ?? 0);
      const bounce = normalSpeed < -80 ? 0.15 : 0;
      const impulse = -(1 + bounce) * normalSpeed / normalMass;
      const tangentSpeed = -dvx * ny + dvy * nx;
      const at = ax * nx + ay * ny;
      const bt = bx * nx + by * ny;
      const tangentMass = inverseMass + at * at * a.inverseInertia + bt * bt * (b?.inverseInertia ?? 0);
      const frictionLimit = impulse * 0.65;
      const friction = Math.max(-frictionLimit, Math.min(frictionLimit, -tangentSpeed / tangentMass));
      const ix = impulse * nx - friction * ny;
      const iy = impulse * ny + friction * nx;
      a.vx -= ix * a.inverseMass;
      a.vy -= iy * a.inverseMass;
      a.spin -= (ax * iy - ay * ix) * a.inverseInertia;
      if (b) {
        b.vx += ix * b.inverseMass;
        b.vy += iy * b.inverseMass;
        b.spin += (bx * iy - by * ix) * b.inverseInertia;
      }
      if (normalSpeed < -130) {
        a.squash = Math.max(a.squash, Math.min(0.13, -normalSpeed / 4200));
      }
    }

    const correction = Math.max(0, depth - 0.12) * 0.8 / inverseMass;
    a.x -= nx * correction * a.inverseMass;
    a.y -= ny * correction * a.inverseMass;
    this.sync(a);
    if (b) {
      b.x += nx * correction * b.inverseMass;
      b.y += ny * correction * b.inverseMass;
      this.sync(b);
    }
  }

  combine(a, b) {
    a.dead = true;
    b.dead = true;
    const top = a.tier === PIECES.length - 1;
    const tier = a.tier + (top ? 0 : 1);
    const x = (a.x + b.x) / 2;
    const y = (a.y + b.y) / 2;
    if (!top) {
      const body = this.add(tier, x, y, (a.vx + b.vx) * 0.32, Math.min(90, (a.vy + b.vy) * 0.34), (a.angle + b.angle) * 0.2);
      body.landed = true;
      body.squash = 0.13;
    }
    this.onMerge(tier, x, y, top);
  }

  checkOverflow() {
    const stackTouchesLine = this.bodies.some(body => body.landed
      && body.circles.some(part => part.y - part.r <= DANGER_LINE));
    this.overflowSteps = stackTouchesLine ? this.overflowSteps + 1 : 0;
    if (this.overflowSteps === OVERFLOW_STEPS) this.onOverflow();
  }
}
