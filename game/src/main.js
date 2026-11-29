// Bootstrap and the game loop: wires the toolbar, sliders, preset buttons
// and challenge panel to the GameState, runs requestAnimationFrame, and
// stages a deterministic screenshot scene when ?shot= is present.
import { CHALLENGE, PRESETS, TOOLS, WORLD } from './config.js';
import { GameState } from './world.js';
import { render } from './render.js';
import { PointerInput } from './input.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const state = new GameState();
window.__tumbleworks = state;

let view = { scale: 1, offsetX: 0, offsetY: 0 };

function resize() {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.max(320, Math.round(rect.width * dpr));
  canvas.height = Math.max(320, Math.round(rect.height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);

const input = new PointerInput(canvas, state, (sx, sy) => ({
  x: (sx - view.offsetX) / view.scale,
  y: (sy - view.offsetY) / view.scale,
}));

const toolbar = document.getElementById('toolbar');
const hint = document.getElementById('tool-hint');
const caption = document.getElementById('caption');

function selectTool(id) {
  state.tool = id;
  for (const button of toolbar.querySelectorAll('button[data-tool]')) {
    button.classList.toggle('active', button.dataset.tool === id);
    button.setAttribute('aria-pressed', button.dataset.tool === id ? 'true' : 'false');
  }
  const tool = TOOLS.find((t) => t.id === id);
  if (tool) hint.textContent = tool.hint;
}

for (const tool of TOOLS) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.tool = tool.id;
  button.textContent = tool.label;
  button.setAttribute('aria-pressed', 'false');
  button.addEventListener('click', () => selectTool(tool.id));
  toolbar.appendChild(button);
}

const presetsBox = document.getElementById('presets');
for (const preset of PRESETS) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = preset.label;
  button.addEventListener('click', () => {
    state.buildPreset(preset.id);
    flashCaption(`${preset.label} built — now break it.`);
  });
  presetsBox.appendChild(button);
}

function flashCaption(text) {
  caption.textContent = text;
}

document.getElementById('challenge-title').textContent = CHALLENGE.title;
document.getElementById('challenge-body').textContent = CHALLENGE.body;

const pauseButton = document.getElementById('pause-btn');
const stepButton = document.getElementById('step-btn');
const resetButton = document.getElementById('reset-btn');
const clearButton = document.getElementById('clear-btn');
const gravitySlider = document.getElementById('gravity');
const gravityValue = document.getElementById('gravity-value');
const bounceSlider = document.getElementById('bounce');
const bounceValue = document.getElementById('bounce-value');
const speedSlider = document.getElementById('speed');
const speedValue = document.getElementById('speed-value');
const soundToggle = document.getElementById('sound');

function setPaused(paused) {
  state.world.paused = paused;
  pauseButton.textContent = paused ? '▶ Play' : '⏸ Pause';
  pauseButton.setAttribute('aria-pressed', paused ? 'true' : 'false');
}

pauseButton.addEventListener('click', () => setPaused(!state.world.paused));
stepButton.addEventListener('click', () => {
  state.world.paused = true;
  pauseButton.textContent = '▶ Play';
  state.update(1 / 60);
});
resetButton.addEventListener('click', () => {
  state.reset();
  setPaused(false);
});
clearButton.addEventListener('click', () => {
  state.clear();
  setPaused(false);
});
gravitySlider.addEventListener('input', () => {
  state.world.gravity = Number(gravitySlider.value);
  gravityValue.textContent = `${gravitySlider.value} px/s²`;
});
bounceSlider.addEventListener('input', () => {
  state.world.bounceScale = Number(bounceSlider.value) / 100;
  bounceValue.textContent = `${bounceSlider.value}%`;
});
speedSlider.addEventListener('input', () => {
  state.world.timeScale = Number(speedSlider.value) / 100;
  speedValue.textContent = `${speedSlider.value}%`;
});

let audioContext = null;
function blip(power) {
  if (!soundToggle.checked) return;
  try {
    audioContext ??= new (window.AudioContext || window.webkitAudioContext)();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = 140 + Math.min(300, power / 4);
    gain.gain.value = Math.min(0.12, power / 6000);
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.12);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(audioContext.currentTime + 0.13);
  } catch {
    // Sound is a garnish; a blocked AudioContext never stops the game.
  }
}

const scoreEl = document.getElementById('score');
const starsEl = document.getElementById('stars');
const bodiesEl = document.getElementById('bodies');
const energyEl = document.getElementById('energy');
const fpsEl = document.getElementById('fps');

function updateHud(fps) {
  const stats = state.stats();
  scoreEl.textContent = String(state.score);
  starsEl.textContent = String(state.starsDropped);
  bodiesEl.textContent = String(stats.bodies);
  energyEl.textContent = String(stats.energy);
  fpsEl.textContent = String(Math.round(fps));
  if (state.flash) {
    caption.textContent = state.flash.text;
  }
}

let lastTime = performance.now();
let fpsSmooth = 60;
let frames = 0;
let fpsTime = 0;

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  frames++;
  fpsTime += dt;
  if (fpsTime >= 0.5) {
    fpsSmooth = frames / fpsTime;
    frames = 0;
    fpsTime = 0;
  }
  input.applyDrag(dt);
  state.update(dt);
  state.respawnStar(dt);
  if (state.world.impacts.length > 0) {
    const loudest = state.world.impacts.reduce((a, b) => (a.power > b.power ? a : b));
    if (loudest.power > 420) blip(loudest.power);
  }
  const rect = canvas.getBoundingClientRect();
  view = render(ctx, state, rect.width, rect.height, input.dragState());
  updateHud(fpsSmooth);
  requestAnimationFrame(frame);
}

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
selectTool('grab');
resize();
state.buildPreset('tower');
if (shot) {
  state.clear();
  const staged = stageShot(shot, state);
  selectTool(staged.tool);
  caption.textContent = staged.caption;
  state.world.paused = true;
  resize();
  const rect = canvas.getBoundingClientRect();
  view = render(ctx, state, rect.width, rect.height, null);
  updateHud(60);
  document.body.classList.add('shot');
} else {
  setPaused(false);
  requestAnimationFrame(frame);
}
