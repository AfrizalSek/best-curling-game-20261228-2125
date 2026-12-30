// AURORA ICE — Championship Curling: shared constants, rinks, shot presets, seeded RNG.
// Sheet coordinates are metres: x across the sheet (-2.375..2.375), y up the sheet
// from the hack (0) to the back boards (44). The house centre (the button) sits at y=38.

export const SHEET = {
  halfWidth: 2.375, // 4.75 m wide sheet
  length: 44,
  houseY: 38, // button / tee line
  houseR: 1.83, // 12-foot ring
  hogY: 29.5, // far hog line: a stone stopping short of it is removed
  guardY: 33.4, // where a centre guard wants to sit
  stoneR: 0.19, // slightly oversized vs real granite, for legibility
  friction: 1.4, // m/s^2 deceleration on pebbled ice
  curlK: 0.24, // lateral acceleration scale from handle spin
  restitution: 0.92, // stone-on-stone bounce
  timeScale: 1.65, // physics runs faster than real time so a draw takes ~4.5 s
};

export const TEAMS = {
  you: { name: 'YOU', handle: '#e63b2e', dark: '#8f1d12', label: 'RED' },
  cpu: { name: 'CPU', handle: '#f5b921', dark: '#9a6d05', label: 'YELLOW' },
};

// 4 shot types: power presets (percent) + what they are for. The player can still
// fine-tune aim, power and curl after picking one.
export const SHOT_TYPES = [
  { id: 'draw', name: 'DRAW', power: 54, curl: 1, blurb: 'to the button' },
  { id: 'guard', name: 'GUARD', power: 46, curl: 0, blurb: 'protect the house' },
  { id: 'takeout', name: 'TAKEOUT', power: 86, curl: 0, blurb: 'blast them out' },
  { id: 'freeze', name: 'FREEZE', power: 57, curl: -1, blurb: 'stick to their stone' },
];

// Tournament ladder: 8 original rival rinks, weakest first. skill 0..1 drives AI aim error.
export const RINKS = [
  { name: 'Puddle Penguins', skip: 'P. Waddell', skill: 0.30, colour: '#7fd4ff' },
  { name: 'Fjord Foxes', skip: 'F. Halvorsen', skill: 0.42, colour: '#ff9d5c' },
  { name: 'Granite Gnomes', skip: 'G. Pebble', skill: 0.52, colour: '#b8e986' },
  { name: 'Midnight Sweepers', skip: 'M. Okafor', skill: 0.62, colour: '#c39bff' },
  { name: 'Aurora Aces', skip: 'A. Lindqvist', skill: 0.72, colour: '#5cf2c8' },
  { name: 'Iron Broom Union', skip: 'I. Kovac', skill: 0.80, colour: '#ffd166' },
  { name: 'Polar Vortex', skip: 'V. Saarinen', skill: 0.88, colour: '#8ecbff' },
  { name: 'The Button Barons', skip: 'B. MacAllister', skill: 0.95, colour: '#ff6b81' },
];

export const MATCH = { ends: 10, stonesPerEnd: 8 }; // 8 stones each = 16 shots per end

// Deterministic RNG (mulberry32) so ?seed= screenshots and AI errors are reproducible.
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Power percent -> release speed (m/s). 54% draws to the button, 86% is a firm takeout.
export function powerToSpeed(power) {
  return 5.2 + (power / 100) * 9.4;
}
export function speedLabel(power) {
  return `${(powerToSpeed(power) * 3.6).toFixed(1)} km/h`;
}
