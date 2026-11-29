// Staged screenshot scenes behind ?shot=. Each one builds a real scene from
// the game's own spawn and preset code, steps the physics forward a fixed
// number of steps, and leaves the world paused on a frame a player could
// have made — the same seed always gives the same frame.
import { WORLD } from './config.js';
import { makeRandom } from './rng.js';

const STEP = 1 / 60;

function stepWorld(state, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) state.update(STEP);
}

/**
 * Stage the named scene on `state` and return the tool to highlight and the
 * caption to show. Names: dashboard, playing, tools, phone.
 */
export function stageShot(name, state) {
  state.world.paused = false;
  if (name === 'playing') {
    state.buildPreset('pyramid');
    state.buildPreset('rain');
    state.spawn('bouncy', 300, 120, 0);
    state.spawn('ball', 900, 90, 0);
    stepWorld(state, 1.6);
    return { tool: 'ball', caption: 'Pyramid under a ball rain — everything mid-tumble.' };
  }
  if (name === 'tools') {
    state.buildPreset('tower');
    stepWorld(state, 0.4);
    const rnd = makeRandom(77);
    for (let i = 0; i < 46; i++) {
      state.pour('sand', 620 + rnd.jitter(16), 300 + i * 2);
    }
    stepWorld(state, 1.1);
    state.pour('sand', 620, 300);
    return { tool: 'sand', caption: 'Sand pours over the tower — pick a material and paint it in.' };
  }
  if (name === 'phone') {
    state.buildPreset('bridge');
    state.spawn('ball', 480, 120, 0);
    state.spawn('bouncy', 760, 90, 0);
    stepWorld(state, 0.45);
    return { tool: 'grab', caption: 'A bridge on pins, balls incoming. Grab any piece and fling it.' };
  }
  state.buildPreset('tower');
  state.spawn('ball', 260, 140, 0);
  state.spawn('bouncy', 1010, 110, 0);
  state.spawn('plank', 640, 120, 0.3);
  stepWorld(state, 0.9);
  return { tool: 'grab', caption: 'Build towers, pour sand, knock the star down.' };
}
