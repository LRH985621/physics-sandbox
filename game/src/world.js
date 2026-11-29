// Game state: what lives in the sandbox, how things are spawned, the build
// presets, the star challenge, and the little impact particles.
import { MATERIALS, PRESETS, WORLD } from './config.js';
import { Body, PhysicsWorld, Rope } from './physics.js';
import { makeRandom } from './rng.js';

export class GameState {
  constructor() {
    this.world = new PhysicsWorld();
    this.particles = [];
    this.score = 0;
    this.starsDropped = 0;
    this.totalSpawned = 0;
    this.tool = 'grab';
    this.shake = 0;
    this.flash = null;
    this.starBody = null;
    this.starTimer = 0;
    this.random = makeRandom(20261129);
    this.buildPerch();
  }

  /** The star's perch: two pins and a plank high on the right wall. */
  buildPerch() {
    const perchY = 210;
    const perchX = WORLD.width - 170;
    const pinA = new Body(MATERIALS.pin, perchX - 55, perchY, 0);
    const pinB = new Body(MATERIALS.pin, perchX + 55, perchY, 0);
    this.world.add(pinA);
    this.world.add(pinB);
    const plank = new Body(MATERIALS.plank, perchX, perchY - 16, 0);
    plank.width = 150;
    plank.height = 14;
    plank.sleeping = true;
    this.world.add(plank);
    const star = new Body(MATERIALS.star, perchX + 25, perchY - 43, 0);
    star.star = true;
    star.perched = true;
    star.sleeping = true;
    this.world.add(star);
    this.starBody = star;
  }

  spawn(materialId, x, y, angle = 0) {
    const material = MATERIALS[materialId];
    if (!material) return null;
    const body = new Body(material, x, y, angle);
    const added = this.world.add(body);
    if (added) this.totalSpawned++;
    return added;
  }

  spawnRope(x1, y1, x2, y2) {
    if (Math.hypot(x2 - x1, y2 - y1) < 40) return null;
    return this.world.addRope(new Rope(x1, y1, x2, y2, 16));
  }

  removeAt(x, y) {
    const body = this.world.bodyAt(x, y);
    if (body && !body.perched) {
      this.world.remove(body);
      this.burst(x, y, body.color, 10);
      return true;
    }
    return false;
  }

  clear() {
    this.world.clear();
    this.particles = [];
    this.buildPerch();
  }

  reset() {
    this.clear();
    this.score = 0;
    this.starsDropped = 0;
    this.totalSpawned = 0;
    this.buildPreset('tower');
  }

  buildPreset(id) {
    const rnd = makeRandom(1000 + PRESETS.findIndex((p) => p.id === id));
    const cx = WORLD.width / 2;
    const floor = WORLD.height - WORLD.wall;
    const before = this.world.bodies.length;
    if (id === 'tower') {
      // Levels are exactly one crate (52) plus one plank (16) tall, so every
      // piece starts flush with the one below — no overlap to blast apart.
      for (let level = 0; level < 6; level++) {
        const y = floor - 26 - level * 68;
        this.spawn('box', cx - 60 + (level % 2) * 8, y, 0);
        this.spawn('box', cx + 60 - (level % 2) * 8, y, 0);
        this.spawn('plank', cx, y - 34, 0);
      }
      this.spawn('bouncy', cx + 260, floor - 380, 0);
    } else if (id === 'domino') {
      for (let i = 0; i < 12; i++) {
        const x = 180 + i * 46;
        const plank = this.spawn('plank', x, floor - 60, 0.07);
        if (plank) {
          plank.width = 16;
          plank.height = 120;
          plank.angle = 0.07;
        }
      }
      // No ball: a rolling ball wedges between the first two dominoes and
      // blocks the chain. The first domino starts tipping instead (kicked
      // after the sleep-marking below, so it stays awake).
    } else if (id === 'bridge') {
      this.spawn('pin', 350, 330, 0);
      this.spawn('pin', 930, 330, 0);
      for (let i = 0; i < 5; i++) {
        this.spawn('plank', 360 + i * 140, 313, 0);
      }
      for (let i = 0; i < 4; i++) {
        this.spawn('box', 430 + i * 140, 279, 0);
      }
    } else if (id === 'pyramid') {
      const rows = 5;
      for (let row = 0; row < rows; row++) {
        const count = rows - row;
        for (let i = 0; i < count; i++) {
          const x = cx + (i - (count - 1) / 2) * 56;
          this.spawn('box', x, floor - 26 - row * 52, 0);
        }
      }
      this.spawn('ball', cx - 200, 200, 0);
      this.spawn('ball', cx + 200, 160, 0);
    } else if (id === 'rain') {
      for (let i = 0; i < 26; i++) {
        const kind = rnd.pick(['ball', 'bouncy', 'box']);
        this.spawn(kind, rnd.range(120, WORLD.width - 120), rnd.range(60, 320), rnd.jitter(0.6));
      }
    }
    // Boxes and planks in a preset start asleep, at rest exactly where they
    // were placed: a built structure stands until the player disturbs it,
    // and the first hit wakes it piece by piece. Balls always start awake
    // (they are meant to fall), and the rain preset is all falling pieces.
    if (id !== 'rain') {
      for (let i = before; i < this.world.bodies.length; i++) {
        const body = this.world.bodies[i];
        if (body.kind === 'box') {
          body.sleeping = true;
          body.sleepTime = 0;
          body.vx = 0;
          body.vy = 0;
          body.va = 0;
        }
      }
    }
    if (id === 'domino') {
      const first = this.world.bodies.find((b) => b.label === 'Plank' && b.height === 120);
      if (first) {
        first.sleeping = false;
        first.va = 1.5;
      }
    }
  }

  /** Pour a fan of tiny grains (sand or water) around a point. */
  pour(materialId, x, y) {
    for (let i = 0; i < 3; i++) {
      const jx = x + this.random.jitter(10);
      const jy = y + this.random.jitter(6);
      const grain = this.spawn(materialId, jx, jy, 0);
      if (grain) {
        grain.vx = this.random.jitter(30);
        grain.vy = this.random.range(0, 40);
      }
    }
  }

  burst(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= WORLD.maxParticles) return;
      const angle = this.random.next() * Math.PI * 2;
      const speed = this.random.range(40, 260);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        life: this.random.range(0.3, 0.8),
        maxLife: 0.8,
        color,
        size: this.random.range(2, 5),
      });
    }
  }

  update(dt) {
    this.world.step(dt);
    for (const impact of this.world.impacts) {
      this.burst(impact.x, impact.y, '#ffd94a', Math.min(14, Math.floor(impact.power / 90)));
      if (impact.power > 520) this.shake = Math.min(7, impact.power / 140);
    }
    if (this.shake > 0.2) this.shake *= 0.86;
    else this.shake = 0;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vy += 500 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    if (this.flash) {
      this.flash.life -= dt;
      if (this.flash.life <= 0) this.flash = null;
    }
    this.checkStar();
  }

  /** The star counts as dropped once it falls well below its perch. */
  checkStar() {
    const star = this.starBody;
    if (!star || !star.perched) return;
    if (star.y > 330 || Math.abs(star.x - (WORLD.width - 170)) > 140) {
      star.perched = false;
      this.starsDropped++;
      this.score += 100;
      this.flash = { text: 'STAR DOWN! +100', life: 1.6 };
      this.burst(star.x, star.y, '#ffd94a', 40);
      this.starTimer = 2.5;
    }
  }

  respawnStar(dt) {
    if (this.starBody && !this.starBody.perched && this.starTimer > 0) {
      this.starTimer -= dt;
      if (this.starTimer <= 0) {
        const old = this.starBody;
        this.world.remove(old);
        const star = new Body(MATERIALS.star, WORLD.width - 170 + 25, 167, 0);
        star.star = true;
        star.perched = true;
        star.sleeping = true;
        this.world.add(star);
        this.starBody = star;
      }
    }
  }

  stats() {
    let energy = 0;
    let moving = 0;
    for (const b of this.world.bodies) {
      energy += b.kineticEnergy();
      if (!b.fixed && b.speed() > 30) moving++;
    }
    return {
      bodies: this.world.bodies.length,
      ropes: this.world.ropes.length,
      energy: Math.round(energy / 1000000),
      moving,
    };
  }
}
