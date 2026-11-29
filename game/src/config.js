// Shared constants and the material catalogue for Tumbleworks.
// Every spawnable thing in the sandbox is one entry here: its shape, size,
// density, bounce, grip and the colour the renderer paints it with.
export const WORLD = {
  width: 1280,
  height: 800,
  wall: 26,
  gravity: 980,
  airDrag: 0.12,
  maxBodies: 900,
  maxParticles: 420,
  substeps: 3,
};

export const TOOLS = [
  { id: 'grab', label: 'Grab', hint: 'Drag bodies around, fling them' },
  { id: 'ball', label: 'Ball', hint: 'Click to drop a wooden ball' },
  { id: 'bouncy', label: 'Bouncy', hint: 'A super-bouncy rubber ball' },
  { id: 'box', label: 'Crate', hint: 'A wooden crate, good for towers' },
  { id: 'plank', label: 'Plank', hint: 'A long beam for bridges and ramps' },
  { id: 'sand', label: 'Sand', hint: 'Hold and drag to pour sand' },
  { id: 'water', label: 'Water', hint: 'Hold and drag to splash water' },
  { id: 'rope', label: 'Rope', hint: 'Drag from one point to another to hang a rope' },
  { id: 'pin', label: 'Pin', hint: 'A fixed peg other things can rest on' },
  { id: 'eraser', label: 'Eraser', hint: 'Click a body to remove it' },
];

export const MATERIALS = {
  ball: { shape: 'circle', radius: 22, density: 1.0, restitution: 0.35, friction: 0.45, color: '#e07840', dark: '#a34d22', label: 'Ball' },
  bouncy: { shape: 'circle', radius: 18, density: 0.9, restitution: 0.92, friction: 0.25, color: '#ff5d8f', dark: '#c22c5e', label: 'Bouncy' },
  box: { shape: 'box', width: 52, height: 52, density: 1.0, restitution: 0.15, friction: 0.6, color: '#c98f4e', dark: '#8a5a26', label: 'Crate' },
  plank: { shape: 'box', width: 150, height: 16, density: 0.7, restitution: 0.2, friction: 0.85, color: '#b07a3e', dark: '#7d5222', label: 'Plank' },
  sand: { shape: 'circle', radius: 4.5, density: 1.6, restitution: 0.05, friction: 0.9, color: '#e8c97a', dark: '#b89a4a', label: 'Sand' },
  water: { shape: 'circle', radius: 6, density: 0.9, restitution: 0.1, friction: 0.05, color: '#4aa8e8', dark: '#2a6ea8', label: 'Water' },
  pin: { shape: 'circle', radius: 9, density: 0, restitution: 0.4, friction: 0.5, color: '#5a6270', dark: '#333945', label: 'Pin', fixed: true },
  star: { shape: 'circle', radius: 20, density: 0.5, restitution: 0.3, friction: 0.15, color: '#ffd94a', dark: '#c99a12', label: 'Star' },
};

export const PRESETS = [
  { id: 'tower', label: 'Tower' },
  { id: 'domino', label: 'Dominoes' },
  { id: 'bridge', label: 'Bridge' },
  { id: 'pyramid', label: 'Pyramid' },
  { id: 'rain', label: 'Ball rain' },
];

export const CHALLENGE = {
  title: 'Knock the star down!',
  body: 'The golden star sits on its perch (top right). Build, fling and collapse things to knock it off — every star you drop scores.',
};
