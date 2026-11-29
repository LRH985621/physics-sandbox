// Pointer input: converts screen points to world points, spawns bodies with
// the active tool, drags bodies with a spring, pours sand and water while
// the pointer is held, and stretches ropes from drag start to release.
import { WORLD } from './config.js';

export class PointerInput {
  constructor(canvas, state, toWorld) {
    this.canvas = canvas;
    this.state = state;
    this.toWorld = toWorld;
    this.dragging = null;
    this.dragBody = null;
    this.pouring = false;
    this.ropeFrom = null;
    this.ropeTo = null;
    this.lastPour = 0;
    canvas.addEventListener('pointerdown', (event) => this.onDown(event));
    canvas.addEventListener('pointermove', (event) => this.onMove(event));
    canvas.addEventListener('pointerup', (event) => this.onUp(event));
    canvas.addEventListener('pointercancel', () => this.onUp(null));
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  point(event) {
    const rect = this.canvas.getBoundingClientRect();
    return this.toWorld(event.clientX - rect.left, event.clientY - rect.top);
  }

  onDown(event) {
    event.preventDefault();
    this.canvas.setPointerCapture(event.pointerId);
    const p = this.point(event);
    const tool = this.state.tool;
    if (tool === 'grab') {
      const body = this.state.world.bodyAt(p.x, p.y);
      if (body) {
        this.dragBody = body;
        this.dragging = { x: p.x, y: p.y, bodyX: body.x, bodyY: body.y };
        body.sleeping = false;
        body.sleepTime = 0;
      }
      return;
    }
    if (tool === 'eraser') {
      this.state.removeAt(p.x, p.y);
      return;
    }
    if (tool === 'rope') {
      this.ropeFrom = p;
      this.ropeTo = p;
      return;
    }
    if (tool === 'sand' || tool === 'water') {
      this.pouring = true;
      this.state.pour(tool, p.x, p.y);
      this.lastPour = performance.now();
      return;
    }
    if (tool === 'pin') {
      this.state.spawn('pin', p.x, p.y, 0);
      return;
    }
    const angle = tool === 'plank' ? (Math.random() - 0.5) * 0.2 : 0;
    const body = this.state.spawn(tool, p.x, p.y, angle);
    if (body) {
      body.vy = 20;
      this.dragBody = body;
      this.dragging = { x: p.x, y: p.y, bodyX: body.x, bodyY: body.y };
    }
  }

  onMove(event) {
    const p = this.point(event);
    if (this.pouring) {
      const now = performance.now();
      if (now - this.lastPour > 28) {
        this.state.pour(this.state.tool, p.x, p.y);
        this.lastPour = now;
      }
      return;
    }
    if (this.ropeFrom) {
      this.ropeTo = p;
      return;
    }
    if (this.dragging) this.dragging = { ...this.dragging, x: p.x, y: p.y };
  }

  onUp(event) {
    if (this.ropeFrom && event) {
      const p = this.point(event);
      this.state.spawnRope(this.ropeFrom.x, this.ropeFrom.y, p.x, p.y);
    }
    this.ropeFrom = null;
    this.ropeTo = null;
    this.pouring = false;
    this.dragging = null;
    this.dragBody = null;
  }

  /** Pull the dragged body toward the pointer with a spring each frame. */
  applyDrag(dt) {
    if (!this.dragging || !this.dragBody) return;
    const body = this.dragBody;
    const dx = this.dragging.x - body.x;
    const dy = this.dragging.y - body.y;
    const spring = 0.18;
    body.vx += dx * spring * 60 * dt;
    body.vy += dy * spring * 60 * dt;
    body.vx *= 0.86;
    body.vy *= 0.86;
    body.va *= 0.9;
  }

  dragState() {
    if (this.ropeFrom && this.ropeTo) return { ropeFrom: this.ropeFrom, ropeTo: this.ropeTo };
    return null;
  }
}
