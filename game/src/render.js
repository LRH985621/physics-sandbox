// Canvas rendering: sky, walls, ropes, bodies with a painted look, impact
// particles, the star's glow, and the drag line. Everything is drawn from
// the state each frame; nothing here is an image asset.
import { WORLD } from './config.js';

export function drawSky(ctx, width, height) {
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, '#1d2b45');
  gradient.addColorStop(0.55, '#2c4266');
  gradient.addColorStop(1, '#3a2f4d');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 1;
  const step = 64;
  ctx.beginPath();
  for (let x = step; x < width; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let y = step; y < height; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();
}

export function drawWalls(ctx) {
  ctx.fillStyle = '#141a26';
  ctx.fillRect(0, 0, WORLD.width, WORLD.wall);
  ctx.fillRect(0, WORLD.height - WORLD.wall, WORLD.width, WORLD.wall);
  ctx.fillRect(0, 0, WORLD.wall, WORLD.height);
  ctx.fillRect(WORLD.width - WORLD.wall, 0, WORLD.wall, WORLD.height);
  ctx.fillStyle = '#2c3648';
  ctx.fillRect(0, WORLD.height - WORLD.wall, WORLD.width, 4);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(WORLD.wall, WORLD.wall, WORLD.width - WORLD.wall * 2, 2);
}

function drawBody(ctx, body) {
  ctx.save();
  ctx.translate(body.x, body.y);
  if (body.kind === 'circle') {
    const r = body.radius;
    const gradient = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
    gradient.addColorStop(0, lighten(body.color));
    gradient.addColorStop(1, body.dark);
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (body.star) {
      drawStarShape(ctx, 0, 0, r * 0.62, r * 1.15);
      ctx.fillStyle = '#fff3b0';
      ctx.fill();
      ctx.strokeStyle = '#c99a12';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else if (body.fixed) {
      ctx.fillStyle = '#d7dde8';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
      ctx.fill();
    } else if (r > 10) {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.arc(-r * 0.35, -r * 0.4, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.rotate(body.angle);
    const w = body.width;
    const h = body.height;
    const gradient = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    gradient.addColorStop(0, lighten(body.color));
    gradient.addColorStop(1, body.dark);
    ctx.fillStyle = gradient;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 2;
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (h > 30) {
      ctx.moveTo(-w / 2 + 6, -h / 4);
      ctx.lineTo(w / 2 - 6, -h / 4);
      ctx.moveTo(-w / 2 + 6, h / 4);
      ctx.lineTo(w / 2 - 6, h / 4);
    } else {
      ctx.moveTo(-w / 2 + 8, 0);
      ctx.lineTo(w / 2 - 8, 0);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.arc(-w / 2 + 7, -h / 2 + 7, 2.5, 0, Math.PI * 2);
    ctx.arc(w / 2 - 7, h / 2 - 7, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawStarShape(ctx, cx, cy, inner, outer) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function lighten(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) + 70);
  const g = Math.min(255, ((n >> 8) & 255) + 70);
  const b = Math.min(255, (n & 255) + 70);
  return `rgb(${r},${g},${b})`;
}

export function drawRope(ctx, rope) {
  ctx.strokeStyle = '#d8c49a';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(rope.points[0].x, rope.points[0].y);
  for (let i = 1; i < rope.points.length; i++) ctx.lineTo(rope.points[i].x, rope.points[i].y);
  ctx.stroke();
  ctx.fillStyle = '#8a6f3c';
  for (const p of rope.points) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawDragLine(ctx, from, to) {
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.setLineDash([6, 6]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.setLineDash([]);
}

/** Draw one frame of the whole sandbox. */
export function render(ctx, state, width, height, drag) {
  ctx.save();
  if (state.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  const scaleX = width / WORLD.width;
  const scaleY = height / WORLD.height;
  const scale = Math.min(scaleX, scaleY);
  const offsetX = (width - WORLD.width * scale) / 2;
  const offsetY = (height - WORLD.height * scale) / 2;
  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);
  drawSky(ctx, WORLD.width, WORLD.height);
  drawWalls(ctx);
  for (const rope of state.world.ropes) drawRope(ctx, rope);
  for (const body of state.world.bodies) {
    if (body.star && body.perched) {
      const glow = ctx.createRadialGradient(body.x, body.y, 4, body.x, body.y, 60);
      glow.addColorStop(0, 'rgba(255,217,74,0.45)');
      glow.addColorStop(1, 'rgba(255,217,74,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(body.x, body.y, 60, 0, Math.PI * 2);
      ctx.fill();
    }
    drawBody(ctx, body);
  }
  drawParticles(ctx, state.particles);
  if (drag && drag.ropeFrom) drawDragLine(ctx, drag.ropeFrom, drag.ropeTo);
  ctx.restore();
  return { scale, offsetX, offsetY };
}
