// The physics engine: semi-implicit Euler integration with substeps, circle
// and oriented-box bodies, SAT box collision, impulse resolution with
// friction, verlet ropes with distance constraints, and wall bounds.
// No external library: every line here is the game's own simulation.
import { WORLD } from './config.js';

let nextId = 1;

/** A rigid body: a circle or an oriented box. */
export class Body {
  constructor(material, x, y, angle = 0) {
    this.id = nextId++;
    this.kind = material.shape;
    this.label = material.label;
    this.color = material.color;
    this.dark = material.dark;
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.angle = angle;
    this.va = 0;
    this.restitution = material.restitution;
    this.friction = material.friction;
    this.fixed = Boolean(material.fixed);
    this.sleeping = false;
    this.sleepTime = 0;
    this.star = false;
    this.perched = false;
    if (this.kind === 'circle') {
      this.radius = material.radius;
      this.mass = this.fixed ? Infinity : material.density * Math.PI * this.radius * this.radius / 100;
    } else {
      this.width = material.width;
      this.height = material.height;
      this.mass = this.fixed ? Infinity : material.density * this.width * this.height / 100;
      const inertia = this.mass * (this.width * this.width + this.height * this.height) / 12;
      this.inertia = inertia;
    }
    this.invMass = this.fixed ? 0 : 1 / this.mass;
    this.invInertia = this.kind === 'box' && !this.fixed ? 1 / this.inertia : 0;
  }

  speed() {
    return Math.hypot(this.vx, this.vy);
  }

  kineticEnergy() {
    if (this.fixed) return 0;
    const linear = 0.5 * this.mass * (this.vx * this.vx + this.vy * this.vy);
    const angular = this.kind === 'box' ? 0.5 * this.inertia * this.va * this.va : 0;
    return linear + angular;
  }

  /** The four corners of a box body, in world space. */
  corners() {
    const c = Math.cos(this.angle);
    const s = Math.sin(this.angle);
    const hw = this.width / 2;
    const hh = this.height / 2;
    const local = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
    return local.map(([lx, ly]) => ({ x: this.x + lx * c - ly * s, y: this.y + lx * s + ly * c }));
  }
}

/** A rope: verlet points joined by distance constraints. */
export class Rope {
  constructor(x1, y1, x2, y2, segments = 14) {
    this.id = nextId++;
    this.points = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      this.points.push({
        x: x1 + (x2 - x1) * t,
        y: y1 + (y2 - y1) * t,
        px: x1 + (x2 - x1) * t,
        py: y1 + (y2 - y1) * t,
        pinned: i === 0,
      });
    }
    this.rest = Math.hypot(x2 - x1, y2 - y1) / segments;
  }

  step(dt, gravity) {
    const damp = 0.985;
    for (const p of this.points) {
      if (p.pinned) continue;
      const vx = (p.x - p.px) * damp;
      const vy = (p.y - p.py) * damp;
      p.px = p.x;
      p.py = p.y;
      p.x += vx;
      p.y += vy + gravity * dt * dt;
    }
    for (let iter = 0; iter < 3; iter++) {
      for (let i = 0; i < this.points.length - 1; i++) {
        const a = this.points[i];
        const b = this.points[i + 1];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.0001;
        const diff = (dist - this.rest) / dist;
        dx *= diff;
        dy *= diff;
        if (a.pinned && b.pinned) continue;
        if (a.pinned) {
          b.x -= dx;
          b.y -= dy;
        } else if (b.pinned) {
          a.x += dx;
          a.y += dy;
        } else {
          a.x += dx * 0.5;
          a.y += dy * 0.5;
          b.x -= dx * 0.5;
          b.y -= dy * 0.5;
        }
      }
    }
    for (const p of this.points) {
      p.x = Math.max(WORLD.wall, Math.min(WORLD.width - WORLD.wall, p.x));
      p.y = Math.max(WORLD.wall, Math.min(WORLD.height - WORLD.wall, p.y));
    }
  }
}

/** The world: bodies, ropes, gravity and one fixed step of simulation. */
export class PhysicsWorld {
  constructor() {
    this.bodies = [];
    this.ropes = [];
    this.gravity = WORLD.gravity;
    this.bounceScale = 1;
    this.timeScale = 1;
    this.paused = false;
    this.impacts = [];
  }

  add(body) {
    if (this.bodies.length >= WORLD.maxBodies) return null;
    this.bodies.push(body);
    return body;
  }

  addRope(rope) {
    this.ropes.push(rope);
    return rope;
  }

  remove(body) {
    const index = this.bodies.indexOf(body);
    if (index !== -1) this.bodies.splice(index, 1);
    // Pulling a body out from under a pile must wake the rest, or the
    // sleepers would hang in mid-air.
    for (const b of this.bodies) {
      b.sleeping = false;
      b.sleepTime = 0;
    }
  }

  clear() {
    this.bodies = [];
    this.ropes = [];
    this.impacts = [];
  }

  bodyAt(x, y) {
    for (let i = this.bodies.length - 1; i >= 0; i--) {
      const b = this.bodies[i];
      if (b.fixed) continue;
      if (b.kind === 'circle') {
        if (Math.hypot(x - b.x, y - b.y) <= b.radius + 4) return b;
      } else {
        const c = Math.cos(-b.angle);
        const s = Math.sin(-b.angle);
        const dx = x - b.x;
        const dy = y - b.y;
        const lx = dx * c - dy * s;
        const ly = dx * s + dy * c;
        if (Math.abs(lx) <= b.width / 2 + 4 && Math.abs(ly) <= b.height / 2 + 4) return b;
      }
    }
    return null;
  }

  step(dt) {
    if (this.paused) return;
    const scaled = dt * this.timeScale;
    const sub = WORLD.substeps;
    const h = scaled / sub;
    this.impacts = [];
    for (let s = 0; s < sub; s++) {
      this.integrate(h);
      this.collide();
    }
    for (const rope of this.ropes) rope.step(scaled, this.gravity);
  }

  integrate(h) {
    for (const b of this.bodies) {
      if (b.fixed || b.sleeping) continue;
      b.vy += this.gravity * h;
      const drag = 1 - WORLD.airDrag * h;
      b.vx *= drag;
      b.vy *= drag;
      b.x += b.vx * h;
      b.y += b.vy * h;
      b.angle += b.va * h;
      b.va *= 1 - 0.9 * h;
      if (b.speed() < 80 && Math.abs(b.va) < 1.2) {
        // Near-rest damping: a stack's contacts resolve one after another,
        // and the leftover rocking feeds on itself level by level. Bleeding
        // off slow motion drains that rocking before it can walk a tower
        // apart; anything properly moving is far above these speeds.
        const damp = 1 - 2.5 * h;
        b.vx *= damp;
        b.vy *= damp;
        b.va *= damp;
      }
      this.walls(b);
      if (b.speed() < 25 && Math.abs(b.va) < 0.25) {
        b.sleepTime += h;
        if (b.sleepTime > 0.5) {
          b.sleeping = true;
          b.vx = 0;
          b.vy = 0;
          b.va = 0;
        }
      } else {
        b.sleepTime = 0;
      }
    }
  }

  walls(b) {
    const left = WORLD.wall;
    const right = WORLD.width - WORLD.wall;
    const top = WORLD.wall;
    const bottom = WORLD.height - WORLD.wall;
    if (b.kind === 'circle') {
      const r = b.radius;
      if (b.x < left + r) {
        b.x = left + r;
        if (b.vx < 0) b.vx = -b.vx * b.restitution * this.bounceScale;
      }
      if (b.x > right - r) {
        b.x = right - r;
        if (b.vx > 0) b.vx = -b.vx * b.restitution * this.bounceScale;
      }
      if (b.y < top + r) {
        b.y = top + r;
        if (b.vy < 0) b.vy = -b.vy * b.restitution * this.bounceScale;
      }
      if (b.y > bottom - r) {
        b.y = bottom - r;
        if (b.vy > 0) {
          const impact = Math.abs(b.vy);
          if (impact > 220) this.impacts.push({ x: b.x, y: bottom, power: impact });
          b.vy = -b.vy * b.restitution * this.bounceScale;
          if (Math.abs(b.vy) < 24) b.vy = 0;
          b.vx *= 1 - b.friction * 0.25;
        }
      }
      return;
    }
    // Boxes meet the walls corner by corner, so a beam can lean on the floor
    // and tip over instead of sliding flat. Position is corrected once, at
    // the deepest corner — but the bounce and friction run at EVERY
    // penetrating corner: a flat box held up at one corner only gets a
    // one-sided torque and walks itself apart, corner by corner.
    const corners = b.corners();
    const planes = [
      { nx: 0, ny: -1, pen: (c) => c.y - bottom },
      { nx: 0, ny: 1, pen: (c) => top - c.y },
      { nx: 1, ny: 0, pen: (c) => left - c.x },
      { nx: -1, ny: 0, pen: (c) => c.x - right },
    ];
    for (const plane of planes) {
      const penetrating = corners.filter((c) => plane.pen(c) > 0);
      if (penetrating.length === 0) continue;
      let deepest = penetrating[0];
      let deepestPen = plane.pen(deepest);
      for (const c of penetrating) {
        if (plane.pen(c) > deepestPen) {
          deepestPen = plane.pen(c);
          deepest = c;
        }
      }
      if (b.invMass !== 0) {
        b.x += plane.nx * deepestPen;
        b.y += plane.ny * deepestPen;
      }
      for (const corner of penetrating) {
        this.planeImpulse(b, plane.nx, plane.ny, corner);
      }
    }
  }

  /** Bounce a box off a wall plane at one corner, with friction and torque. */
  planeImpulse(b, nx, ny, corner) {
    if (b.invMass === 0) return;
    const rx = corner.x - b.x;
    const ry = corner.y - b.y;
    const rCrossN = rx * ny - ry * nx;
    const velAlong = (b.vx - b.va * ry) * nx + (b.vy + b.va * rx) * ny;
    if (velAlong >= 0) return;
    const denom = b.invMass + rCrossN * rCrossN * b.invInertia;
    if (denom === 0) return;
    const restitution = Math.abs(velAlong) > 60 ? b.restitution * this.bounceScale : 0;
    const j = -(1 + restitution) * velAlong / denom;
    b.vx += j * nx * b.invMass;
    b.vy += j * ny * b.invMass;
    b.va += b.invInertia * rCrossN * j;
    const impact = Math.abs(velAlong);
    if (impact > 260) this.impacts.push({ x: corner.x, y: corner.y, power: impact });
    if (ny === -1 && Math.abs(b.vy) < 60) {
      // Snap a nearly-flat, nearly-still box flat so piles settle instead
      // of jittering on their corners. No angular damping here: damping a
      // pivoting domino's spin every substep stops it tipping at all.
      const snapped = Math.round(b.angle / (Math.PI / 2)) * (Math.PI / 2);
      if (Math.abs(b.angle - snapped) < 0.08 && Math.abs(b.va) < 0.4) {
        b.angle = snapped;
        b.va = 0;
      }
    }
    const tx = -ny;
    const ty = nx;
    const velTangent = (b.vx - b.va * ry) * tx + (b.vy + b.va * rx) * ty;
    const rCrossT = rx * ty - ry * tx;
    const denomT = b.invMass + rCrossT * rCrossT * b.invInertia;
    if (denomT === 0) return;
    const jt = Math.max(-j * b.friction, Math.min(j * b.friction, -velTangent / denomT));
    b.vx += jt * tx * b.invMass;
    b.vy += jt * ty * b.invMass;
    b.va += b.invInertia * rCrossT * jt;
  }

  collide() {
    const list = this.bodies;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        if (a.fixed && b.fixed) continue;
        if (a.sleeping && b.sleeping) continue;
        // Broadphase first: only a pair whose bounding circles actually
        // overlap can touch. Waking sleepers here, before this test, woke
        // the whole world the moment one awake body existed.
        const ra = a.kind === 'circle' ? a.radius : Math.hypot(a.width, a.height) / 2;
        const rb = b.kind === 'circle' ? b.radius : Math.hypot(b.width, b.height) / 2;
        if (Math.hypot(b.x - a.x, b.y - a.y) > ra + rb + 2) continue;
        // A real hit wakes sleepers; a gentle rest does not. A sleeper that
        // is only rested on is resolved as if it were fixed: it holds the
        // other body up without waking, so a built structure stands until
        // something actually strikes it.
        const relSpeed = Math.hypot(b.vx - a.vx, b.vy - a.vy);
        const hardHit = (a.sleeping || b.sleeping) && relSpeed > 40;
        if (hardHit) {
          a.sleeping = false;
          a.sleepTime = 0;
          b.sleeping = false;
          b.sleepTime = 0;
        }
        let stashed = null;
        if (!hardHit && (a.sleeping || b.sleeping)) {
          stashed = [];
          for (const body of [a, b]) {
            if (!body.sleeping) continue;
            stashed.push([body, body.invMass, body.invInertia]);
            body.invMass = 0;
            body.invInertia = 0;
          }
        }
        if (a.kind === 'circle' && b.kind === 'circle') this.circleCircle(a, b);
        else if (a.kind === 'circle' && b.kind === 'box') this.circleBox(a, b);
        else if (a.kind === 'box' && b.kind === 'circle') this.circleBox(b, a);
        else this.boxBox(a, b);
        if (stashed) {
          for (const [body, invMass, invInertia] of stashed) {
            body.invMass = invMass;
            body.invInertia = invInertia;
          }
        }
      }
    }
  }

  circleCircle(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    const min = a.radius + b.radius;
    if (dist >= min || dist === 0) return;
    const nx = dx / dist;
    const ny = dy / dist;
    const overlap = min - dist;
    this.separate(a, b, nx, ny, overlap, { x: a.x + nx * a.radius, y: a.y + ny * a.radius });
    this.impulse(a, b, nx, ny, { x: a.x + nx * a.radius, y: a.y + ny * a.radius });
  }

  circleBox(circle, box) {
    const c = Math.cos(-box.angle);
    const s = Math.sin(-box.angle);
    const dx = circle.x - box.x;
    const dy = circle.y - box.y;
    const lx = dx * c - dy * s;
    const ly = dx * s + dy * c;
    const hw = box.width / 2;
    const hh = box.height / 2;
    const cx = Math.max(-hw, Math.min(hw, lx));
    const cy = Math.max(-hh, Math.min(hh, ly));
    const inside = lx >= -hw && lx <= hw && ly >= -hh && ly <= hh;
    let nx;
    let ny;
    let overlap;
    let px;
    let py;
    if (inside) {
      const pushLeft = lx + hw;
      const pushRight = hw - lx;
      const pushTop = ly + hh;
      const pushBottom = hh - ly;
      const minPush = Math.min(pushLeft, pushRight, pushTop, pushBottom);
      let localNx = 0;
      let localNy = 0;
      if (minPush === pushLeft) localNx = -1;
      else if (minPush === pushRight) localNx = 1;
      else if (minPush === pushTop) localNy = -1;
      else localNy = 1;
      overlap = minPush + circle.radius;
      const wc = Math.cos(box.angle);
      const ws = Math.sin(box.angle);
      nx = localNx * wc - localNy * ws;
      ny = localNx * ws + localNy * wc;
      px = circle.x;
      py = circle.y;
    } else {
      const ddx = lx - cx;
      const ddy = ly - cy;
      const dist = Math.hypot(ddx, ddy);
      if (dist >= circle.radius) return;
      overlap = circle.radius - dist;
      const wc = Math.cos(box.angle);
      const ws = Math.sin(box.angle);
      const localNx = ddx / (dist || 1);
      const localNy = ddy / (dist || 1);
      nx = localNx * wc - localNy * ws;
      ny = localNx * ws + localNy * wc;
      px = box.x + (cx * wc - cy * ws);
      py = box.y + (cx * ws + cy * wc);
    }
    // The normal must point from the circle toward the box (the a-to-b
    // direction separate() and impulse() expect). The closest-point
    // direction is box-to-circle, so it is negated here: with it the wrong
    // way round a ball resting on a crate is pushed into the crate instead
    // of held up, and the star slowly sinks through its perch.
    this.separate(circle, box, -nx, -ny, overlap, { x: px, y: py });
    this.impulse(circle, box, -nx, -ny, { x: px, y: py });
  }

  boxBox(a, b) {
    // Separating-axis test, tracking which box each axis belongs to.
    const axes = [];
    for (const [box, owner] of [[a, 'a'], [b, 'b']]) {
      const c = Math.cos(box.angle);
      const s = Math.sin(box.angle);
      axes.push({ x: c, y: s, owner });
      axes.push({ x: -s, y: c, owner });
    }
    const cornersA = a.corners();
    const cornersB = b.corners();
    let bestOverlap = Infinity;
    let bestAxis = null;
    for (const axis of axes) {
      const proj = (corners) => {
        let lo = Infinity;
        let hi = -Infinity;
        for (const p of corners) {
          const v = p.x * axis.x + p.y * axis.y;
          if (v < lo) lo = v;
          if (v > hi) hi = v;
        }
        return [lo, hi];
      };
      const [loA, hiA] = proj(cornersA);
      const [loB, hiB] = proj(cornersB);
      const overlap = Math.min(hiA, hiB) - Math.max(loA, loB);
      if (overlap <= 0) return;
      if (overlap < bestOverlap) {
        bestOverlap = overlap;
        bestAxis = axis;
      }
    }
    let nx = bestAxis.x;
    let ny = bestAxis.y;
    if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) {
      nx = -nx;
      ny = -ny;
    }
    // Contact manifold by reference/incident face clipping: the reference
    // face is the face of the axis-owner box most facing the other box, the
    // incident face is the other box's most opposing face, clipped to the
    // reference face's sides. One contact point cannot hold a beam steady
    // on two supports — it rocks around the single point forever — while
    // two spread points make a stable couple, so towers settle and a
    // falling domino pushes the next one high up, where the torque arm is.
    const contacts = this.clipManifold(a, b, bestAxis.owner, nx, ny);
    if (contacts.length === 0) return;
    const share = contacts.length > 1 ? 0.5 : 1;
    for (const contact of contacts) {
      this.separate(a, b, nx, ny, contact.depth * 0.8 * share, contact);
      this.impulse(a, b, nx, ny, contact);
    }
  }

  /** The corners of a box in a fixed order: -u-v, +u-v, +u+v, -u+v. */
  faceCorners(box) {
    const c = Math.cos(box.angle);
    const s = Math.sin(box.angle);
    const ux = c;
    const uy = s;
    const vx = -s;
    const vy = c;
    const hw = box.width / 2;
    const hh = box.height / 2;
    const at = (su, sv) => ({
      x: box.x + su * hw * ux + sv * hh * vx,
      y: box.y + su * hw * uy + sv * hh * vy,
    });
    return [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)];
  }

  /** The two corners of `face` (+u, -u, +v or -v) of a box. */
  faceSegment(box, face) {
    const corners = this.faceCorners(box);
    if (face === '+u') return [corners[1], corners[2]];
    if (face === '-u') return [corners[3], corners[0]];
    if (face === '+v') return [corners[2], corners[3]];
    return [corners[0], corners[1]];
  }

  /**
   * Clip the incident face to the reference face and return the penetrating
   * contact points with their depths. `owner` is which box owns the
   * separating axis; `nx, ny` point from the first box toward the second.
   */
  clipManifold(a, b, owner, nx, ny) {
    const ref = owner === 'a' ? a : b;
    const inc = owner === 'a' ? b : a;
    const flip = owner === 'a' ? 1 : -1;
    // Reference face: the ref box's face whose outward normal is closest to n.
    const rc = Math.cos(ref.angle);
    const rs = Math.sin(ref.angle);
    const dotU = (nx * rc + ny * rs) * flip;
    const dotV = (nx * -rs + ny * rc) * flip;
    let refFace;
    let refHalfLen;
    let refHalfN;
    if (Math.abs(dotU) >= Math.abs(dotV)) {
      refFace = dotU >= 0 ? '+u' : '-u';
      refHalfLen = ref.width / 2;
      refHalfN = ref.width / 2;
    } else {
      refFace = dotV >= 0 ? '+v' : '-v';
      refHalfLen = ref.height / 2;
      refHalfN = ref.height / 2;
    }
    // Incident face: the inc box's face whose outward normal is most opposed to n.
    const ic = Math.cos(inc.angle);
    const is = Math.sin(inc.angle);
    const candidates = [
      { face: '+u', d: (nx * ic + ny * is) * flip },
      { face: '-u', d: -(nx * ic + ny * is) * flip },
      { face: '+v', d: (nx * -is + ny * ic) * flip },
      { face: '-v', d: -(nx * -is + ny * ic) * flip },
    ];
    let incFace = candidates[0];
    for (const candidate of candidates) {
      if (candidate.d < incFace.d) incFace = candidate;
    }
    let segment = this.faceSegment(inc, incFace.face);
    // Clip the incident segment to the reference face's sides.
    const tx = -ny;
    const ty = nx;
    const clipPlane = (points, keepPositive) => {
      if (points.length < 2) return points;
      const inside = (p) => {
        const along = (p.x - ref.x) * tx + (p.y - ref.y) * ty;
        return keepPositive ? along <= refHalfLen : along >= -refHalfLen;
      };
      const intersect = (p1, p2) => {
        const d1 = (p1.x - ref.x) * tx + (p1.y - ref.y) * ty;
        const d2 = (p2.x - ref.x) * tx + (p2.y - ref.y) * ty;
        const bound = keepPositive ? refHalfLen : -refHalfLen;
        const t = (bound - d1) / (d2 - d1 || 0.0001);
        return { x: p1.x + (p2.x - p1.x) * t, y: p1.y + (p2.y - p1.y) * t };
      };
      const [p0, p1] = points;
      const in0 = inside(p0);
      const in1 = inside(p1);
      if (in0 && in1) return [p0, p1];
      if (!in0 && !in1) return [];
      const hit = intersect(p0, p1);
      return in0 ? [p0, hit] : [hit, p1];
    };
    segment = clipPlane(segment, true);
    if (segment.length === 0) return [];
    segment = clipPlane(segment, false);
    if (segment.length === 0) return [];
    // Keep the clipped points that penetrate the reference face's plane.
    const facePoint = { x: ref.x + nx * flip * refHalfN, y: ref.y + ny * flip * refHalfN };
    const contacts = [];
    for (const p of segment) {
      const separation = (p.x - facePoint.x) * nx * flip + (p.y - facePoint.y) * ny * flip;
      if (separation <= 0.5) {
        contacts.push({ x: p.x, y: p.y, depth: Math.max(0, -separation) });
      }
    }
    return contacts;
  }

  separate(a, b, nx, ny, overlap, _contact) {
    const total = a.invMass + b.invMass;
    if (total === 0) return;
    const correction = overlap * 0.8;
    a.x -= nx * correction * (a.invMass / total);
    a.y -= ny * correction * (a.invMass / total);
    b.x += nx * correction * (b.invMass / total);
    b.y += ny * correction * (b.invMass / total);
  }

  /** Impulse at a contact point, with torque: the hit can spin a box. */
  impulse(a, b, nx, ny, contact) {
    const rax = contact.x - a.x;
    const ray = contact.y - a.y;
    const rbx = contact.x - b.x;
    const rby = contact.y - b.y;
    const crossA = rax * ny - ray * nx;
    const crossB = rbx * ny - rby * nx;
    const rvx = b.vx - b.va * rby - (a.vx - a.va * ray);
    const rvy = b.vy + b.va * rbx - (a.vy + a.va * rax);
    const velAlong = rvx * nx + rvy * ny;
    if (velAlong > 0) return;
    const restitution = Math.abs(velAlong) > 60 ? Math.min(a.restitution, b.restitution) * this.bounceScale : 0;
    const denom = a.invMass + b.invMass + crossA * crossA * a.invInertia + crossB * crossB * b.invInertia;
    if (denom === 0) return;
    const j = -(1 + restitution) * velAlong / denom;
    const jx = j * nx;
    const jy = j * ny;
    a.vx -= jx * a.invMass;
    a.vy -= jy * a.invMass;
    a.va -= a.invInertia * crossA * j;
    b.vx += jx * b.invMass;
    b.vy += jy * b.invMass;
    b.va += b.invInertia * crossB * j;
    const impact = Math.abs(velAlong);
    if (impact > 260) {
      this.impacts.push({ x: contact.x, y: contact.y, power: impact });
    }
    const friction = Math.sqrt(a.friction * b.friction);
    const tx = -ny;
    const ty = nx;
    const crossAt = rax * ty - ray * tx;
    const crossBt = rbx * ty - rby * tx;
    const rvtx = b.vx - b.va * rby - (a.vx - a.va * ray);
    const rvty = b.vy + b.va * rbx - (a.vy + a.va * rax);
    const velTangent = rvtx * tx + rvty * ty;
    const denomT = a.invMass + b.invMass + crossAt * crossAt * a.invInertia + crossBt * crossBt * b.invInertia;
    if (denomT === 0) return;
    const jt = Math.max(-j * friction, Math.min(j * friction, -velTangent / denomT));
    a.vx -= jt * tx * a.invMass;
    a.vy -= jt * ty * a.invMass;
    a.va -= a.invInertia * crossAt * jt;
    b.vx += jt * tx * b.invMass;
    b.vy += jt * ty * b.invMass;
    b.va += b.invInertia * crossBt * jt;
  }
}
