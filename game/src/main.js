// AURORA ICE — Championship Curling. Game state machine: menu (the cover decision
// moment) -> aim -> charge -> slide/sweep -> AI think -> ... -> end scoring -> next
// end, over 10 ends with hammer, plus an 8-rink tournament ladder and ring-target
// practice. Screenshot scenes via ?shot=start|play|house|tourney&seed=N (frozen,
// deterministic); normal play needs no query string.

import { SHEET, SHOT_TYPES, RINKS, makeRng } from './config.js';
import { makeStone, releaseStone, stepPhysics, anyMoving, applyHogRule, scoreEnd, distToButton } from './physics.js';
import { chooseShot } from './ai.js';
import { Sound } from './audio.js';
import { computeLayout, draw, screenToAimX } from './render.js';
import { attachInput } from './input.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
const shotScene = params.get('shot');
const rng = makeRng(seed * 1000 + 17);
const sound = new Sound();
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const state = {
  seed, time: 0, phase: 'menu', mode: 'quick', frozen: false,
  stones: [], buttons: [], end: 7, score: { you: 6, cpu: 5 },
  endScores: { you: [2, 0, 1, 0, 2, 1], cpu: [0, 2, 0, 2, 0, 1] },
  hammer: 'you', shotIndex: 13, rink: RINKS[3], tourneyRound: 0,
  aimX: -0.65, power: 54, curl: 1, shotType: 'draw',
  sweepHeat: 0, activeId: -1, activeTeam: 'you', touched: false,
  decision: 'SHOT 14/16 · DRAW TO BUTTON · 0.4m TO PIN',
  phaseT: 1, shotClock: 27, aiAim: null, // eased phase entrances + live 30 s shot clock
  overlayTitle: '', overlaySub: '', continueLabel: 'CONTINUE ▶',
  practice: { stoneNo: 1, points: 0 }, zoom: 1, shake: 0, muted: false,
};
let layout = computeLayout(innerWidth, innerHeight, state);
let aiTimer = 0, aiChoice = null, settleTimer = 0, chargeDir = 1, sweepHeld = false, trailTimer = 0;
let lastPhase = state.phase;

function setDecision(text) {
  state.decision = text;
  statusEl.textContent = text;
}

// A curving brush trail behind a stone that has already been delivered (cover art
// is real game state: these are the same trail points the renderer draws in play).
function addTrail(stone, fromX) {
  stone.trail = [];
  for (let y = 2; y <= stone.y; y += 1.6) {
    const t = y / stone.y;
    stone.trail.push({ x: fromX + (stone.x - fromX) * t + Math.sin(t * Math.PI) * -0.35, y });
  }
  stone.trail.push({ x: stone.x, y: stone.y });
}

function place(team, x, y, trailFrom) {
  const st = makeStone(team, x, y);
  if (trailFrom !== undefined) addTrail(st, trailFrom);
  state.stones.push(st);
  return st;
}

// The cover moment: End 7, you lead 6-5 with hammer, CPU shot stone sits 0.4 m from
// the pin, your draw is called. This is also the live menu backdrop.
function setupCover() {
  state.stones = [];
  place('cpu', 0.28, 38.28);            // shot stone, 0.40 m from the button
  place('you', -0.75, 38.95, -1.15);    // your counter, brush trail curving in
  place('cpu', -1.05, 37.15);
  place('you', 1.30, 38.75);
  place('cpu', 1.05, 36.70);
  place('you', -0.92, 34.35);           // corner guard, draw line stays open
  place('cpu', 0.82, 35.25);
  place('you', 1.45, 37.05);            // wide counter, house reads crowded
  place('cpu', -1.35, 39.00);           // back-house yellow, still not counting
  place('you', 0, 0.6);                 // your stone on the hack, ready
  state.shotClock = 27; state.aiAim = null;
  state.end = 7; state.score = { you: 6, cpu: 5 };
  state.endScores = { you: [2, 0, 1, 0, 2, 1], cpu: [0, 2, 0, 2, 0, 1] };
  state.hammer = 'you'; state.shotIndex = 13;
  state.aimX = -0.65; state.power = 54; state.curl = 1; state.shotType = 'draw';
  state.sweepHeat = 0; state.zoom = 1;
  setDecision('SHOT 14/16 · DRAW TO BUTTON · 0.4m TO PIN');
}

function currentTeam() {
  const first = state.hammer === 'you' ? 'cpu' : 'you'; // non-hammer throws first
  return state.shotIndex % 2 === 0 ? first : state.hammer;
}

function applyShotType(id) {
  const preset = SHOT_TYPES.find((s) => s.id === id);
  state.shotType = id;
  state.power = preset.power;
  state.curl = preset.curl;
  const cpuBest = state.stones.filter((s) => !s.removed && s.team === 'cpu')
    .sort((a, b) => distToButton(a) - distToButton(b))[0];
  if (id === 'draw') state.aimX = -0.65 * Math.sign(preset.curl || 1);
  else if (id === 'guard') state.aimX = 0;
  else if (id === 'takeout') state.aimX = cpuBest ? cpuBest.x : 0;
  else if (id === 'freeze') state.aimX = cpuBest ? cpuBest.x + 0.8 : 0.55;
}

// Quantified shot call for the player's turn, from the live house situation.
function playerCall() {
  const n = state.shotIndex + 1;
  const counting = scoreEnd(state.stones);
  const cpuBest = state.stones.filter((s) => !s.removed && s.team === 'cpu')
    .sort((a, b) => distToButton(a) - distToButton(b))[0];
  const pin = cpuBest ? `${distToButton(cpuBest).toFixed(1)}m TO PIN` : 'HOUSE EMPTY';
  if (counting.team === 'cpu' && counting.points >= 2 && n >= 13) {
    applyShotType('takeout');
    return `SHOT ${n}/16 · TAKEOUT! CPU COUNTS ${counting.points} · ${pin}`;
  }
  if (counting.team === 'you' && counting.points >= 2 && n <= 14) {
    applyShotType('guard');
    return `SHOT ${n}/16 · GUARD THE HOUSE · YOU COUNT ${counting.points}`;
  }
  if (counting.team === 'cpu' && n === 16) {
    applyShotType('draw');
    return `SHOT 16/16 · HAMMER DRAW FOR THE END · ${pin}`;
  }
  applyShotType('draw');
  return `SHOT ${n}/16 · DRAW TO BUTTON · ${pin}`;
}

function setupTurn() {
  state.sweepHeat = 0;
  state.activeId = -1;
  state.shotClock = 30; // every shot is called against the clock
  state.aiAim = null;
  if (state.mode === 'practice') {
    state.phase = 'aim';
    applyShotType('draw');
    setDecision(`STONE ${state.practice.stoneNo}/10 · DRAW TO THE BUTTON · 10 PTS ON THE PIN`);
    return;
  }
  if (currentTeam() === 'you') {
    state.phase = 'aim';
    setDecision(playerCall());
  } else {
    state.phase = 'aiThink';
    aiChoice = chooseShot(state, rng);
    aiTimer = 1.05;
    state.aiAim = aiChoice; // renderer draws the called line while CPU winds up
    state.shotType = aiChoice.type;
    setDecision(aiChoice.why);
  }
}

function deliver(team, aimX, power, curl) {
  const stone = makeStone(team, 0, 0.6);
  state.stones.push(stone);
  releaseStone(stone, aimX, power, curl);
  state.activeId = stone.id;
  state.activeTeam = team;
  state.touched = false;
  state.sweepHeat = 0;
  state.aiAim = null;
  state.phase = 'slide';
  trailTimer = 0;
  sound.ensure();
}

function startMatch(mode) {
  state.mode = mode;
  state.end = 1;
  state.score = { you: 0, cpu: 0 };
  state.endScores = { you: [], cpu: [] };
  state.hammer = 'you';
  state.rink = mode === 'tourney' ? RINKS[state.tourneyRound] : RINKS[3];
  state.zoom = 1;
  startEnd();
}

function startEnd() {
  state.stones = [];
  state.shotIndex = 0;
  setupTurn();
}

function finishEnd() {
  const r = scoreEnd(state.stones);
  state.endScores.you[state.end - 1] = r.team === 'you' ? r.points : 0;
  state.endScores.cpu[state.end - 1] = r.team === 'cpu' ? r.points : 0;
  if (r.team) {
    state.score[r.team] += r.points;
    state.hammer = r.team === 'you' ? 'cpu' : 'you'; // scorer gives up hammer
    if (r.team === 'you') sound.cheer(r.points >= 3);
  }
  const tied = state.score.you === state.score.cpu;
  if (state.end >= 10 && !tied) return finishMatch();
  state.phase = 'endScore';
  const endName = state.end > 10 ? 'EXTRA END' : `END ${state.end}`;
  state.overlayTitle = r.team
    ? `${endName} COMPLETE — ${r.team === 'you' ? 'YOU SCORE' : 'CPU SCORES'} ${r.points}`
    : `${endName} BLANKED — NO SCORE`;
  state.overlaySub = tied && state.end >= 10
    ? `Tied ${state.score.you}—${state.score.cpu}: EXTRA END decides it!`
    : `YOU ${state.score.you} — ${state.score.cpu} CPU · 🔨 hammer: ${state.hammer === 'you' ? 'YOU' : 'CPU'} next end`;
  // Never an impossible END 11/10: the decider is labelled EXTRA END.
  state.continueLabel = state.end >= 10 ? '▶ EXTRA END' : `▶ END ${state.end + 1}`;
  setDecision(state.overlayTitle);
}

function finishMatch() {
  const won = state.score.you > state.score.cpu;
  state.phase = 'gameOver';
  if (state.mode === 'tourney' && won && state.tourneyRound === RINKS.length - 1) {
    state.overlayTitle = '🏆 AURORA CHAMPION!';
    state.overlaySub = `You beat all 8 rinks — final ${state.score.you}—${state.score.cpu} over ${state.rink.name}`;
    state.continueLabel = '☰ MENU';
  } else if (won) {
    state.overlayTitle = '🏆 YOU WIN THE MATCH!';
    state.overlaySub = `${state.score.you}—${state.score.cpu} over ${state.rink.name} (Skip ${state.rink.skip})`;
    state.continueLabel = state.mode === 'tourney' ? '▶ NEXT RINK' : '☰ MENU';
    sound.cheer(true);
  } else {
    state.overlayTitle = 'CPU TAKES THE MATCH';
    state.overlaySub = `${state.score.cpu}—${state.score.you} to ${state.rink.name} — the ladder resets, run it back`;
    state.continueLabel = '☰ MENU';
  }
  setDecision(state.overlayTitle);
}

function nextShot() {
  if (state.mode === 'practice') {
    const stone = state.stones.find((s) => s.id === state.activeId);
    const d = stone && !stone.removed ? distToButton(stone) : 99;
    const pts = d <= 0.30 ? 10 : d <= 0.61 ? 7 : d <= 1.22 ? 4 : d <= SHEET.houseR ? 2 : 0;
    state.practice.points += pts;
    if (pts >= 7) sound.cheer(pts === 10);
    if (state.practice.stoneNo >= 10) {
      state.phase = 'gameOver';
      state.overlayTitle = '◎ PRACTICE COMPLETE';
      state.overlaySub = `${state.practice.points}/100 pts — ${state.practice.points >= 60 ? 'skip material!' : state.practice.points >= 35 ? 'solid draw weight' : 'keep sweeping, it comes'}`;
      state.continueLabel = '☰ MENU';
      setDecision(state.overlayTitle);
      return;
    }
    state.practice.stoneNo++;
    state.stones = [];
    setupTurn();
    setDecision(`+${pts} PTS (${d === 99 ? 'out' : d.toFixed(2) + 'm'}) · STONE ${state.practice.stoneNo}/10 · ${state.practice.points} PTS`);
    return;
  }
  state.shotIndex++;
  if (state.shotIndex >= 16) finishEnd();
  else setupTurn();
}

function sweepTap() {
  if (state.phase !== 'slide' || state.activeTeam !== 'you') return;
  state.sweepHeat = Math.min(1, state.sweepHeat + 0.34);
  sound.ensure(); sound.swish();
}

function pressButton(id) {
  sound.ensure(); sound.click();
  if (id === 'quick') startMatch('quick');
  else if (id === 'tourney') { state.phase = 'tourney'; setDecision(`TOURNAMENT · NEXT: ${RINKS[state.tourneyRound].name.toUpperCase()} · SKILL ${Math.round(RINKS[state.tourneyRound].skill * 100)}`); }
  else if (id === 'tourneyStart') startMatch('tourney');
  else if (id === 'practice') {
    state.mode = 'practice';
    state.practice = { stoneNo: 1, points: 0 };
    state.stones = []; state.zoom = 1;
    setupTurn();
  } else if (id === 'menu') { state.phase = 'menu'; state.mode = 'quick'; setupCover(); }
  else if (id === 'mute') { state.muted = sound.toggleMute(); }
  else if (id === 'continue') {
    if (state.phase === 'endScore') { state.end++; startEnd(); }
    else if (state.phase === 'gameOver') {
      if (state.mode === 'tourney' && state.score.you > state.score.cpu && state.tourneyRound < RINKS.length - 1) {
        state.tourneyRound++;
        state.phase = 'tourney';
        setDecision(`TOURNAMENT · NEXT: ${RINKS[state.tourneyRound].name.toUpperCase()}`);
      } else {
        if (state.mode === 'tourney') state.tourneyRound = 0;
        state.phase = 'menu'; state.mode = 'quick'; setupCover();
      }
    }
  } else if (id.startsWith('shot:') && ['aim', 'menu'].includes(state.phase)) applyShotType(id.slice(5));
  else if (id === 'curl-') state.curl = Math.max(-2, state.curl - 1);
  else if (id === 'curl+') state.curl = Math.min(2, state.curl + 1);
  else if (id === 'sweep') { sweepHeld = true; sweepTap(); }
  else if (id === 'power' && state.phase === 'aim') startCharge();
}

function startCharge() {
  state.phase = 'charge';
  state.power = 30;
  chargeDir = 1;
  sound.ensure();
}
function releaseCharge() {
  if (state.phase !== 'charge') return;
  deliver('you', state.aimX, state.power, state.curl);
  setDecision(state.mode === 'practice'
    ? `STONE AWAY AT ${state.power.toFixed(0)}% · TAP SPACE TO SWEEP IT HOME`
    : `SHOT ${state.shotIndex + 1}/16 AWAY · ${state.power.toFixed(0)}% POWER · TAP SPACE TO SWEEP`);
}

function buttonAt(x, y) {
  return [...state.buttons].reverse().find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
}

attachInput(canvas, {
  pointerMove(x, y, type, down) {
    if (state.phase === 'aim' && (type === 'mouse' || down)) {
      if (!buttonAt(x, y)) state.aimX = screenToAimX(layout, x);
    }
  },
  pointerDown(x, y, type) {
    sound.ensure();
    const b = buttonAt(x, y);
    if (b) { pressButton(b.id); return; }
    if (state.phase === 'slide') { sweepTap(); return; }
    if (state.phase === 'aim' && type === 'mouse') startCharge();
    else if (state.phase === 'aim') state.aimX = screenToAimX(layout, x);
  },
  pointerUp() {
    sweepHeld = false;
    if (state.phase === 'charge') releaseCharge();
  },
  keyDown(code, repeat) {
    sound.ensure();
    if (code === 'Space' && !repeat) {
      if (state.phase === 'aim') startCharge();
      else if (state.phase === 'slide') sweepTap();
      else if (state.phase === 'menu') startMatch('quick');
    } else if (code === 'ArrowLeft' && state.phase === 'aim') state.aimX = Math.max(-2.2, state.aimX - 0.09);
    else if (code === 'ArrowRight' && state.phase === 'aim') state.aimX = Math.min(2.2, state.aimX + 0.09);
    else if (code === 'KeyQ' && !repeat) state.curl = Math.max(-2, state.curl - 1);
    else if (code === 'KeyE' && !repeat) state.curl = Math.min(2, state.curl + 1);
    else if (code === 'KeyM' && !repeat) state.muted = sound.toggleMute();
    else if (code === 'Enter' && !repeat) {
      if (state.phase === 'menu') startMatch('quick');
      else if (['endScore', 'gameOver'].includes(state.phase)) pressButton('continue');
      else if (state.phase === 'tourney') startMatch('tourney');
    } else if (['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(code) && !repeat) {
      applyShotType(SHOT_TYPES[Number(code.slice(5)) - 1].id);
    }
  },
  keyUp(code) {
    if (code === 'Space' && state.phase === 'charge') releaseCharge();
  },
});

function update(dt) {
  // Phase age drives eased entrances in the renderer (banner, AI wind-up).
  if (state.phase !== lastPhase) { state.phaseT = 0; lastPhase = state.phase; }
  else state.phaseT += dt;
  if (!state.frozen) state.time += dt; // frozen screenshot scenes stay deterministic
  state.shake = Math.max(0, state.shake - dt * 14);
  if (state.frozen) return;

  // Live shot clock: menu demo loops it, a real turn expiring throws the
  // currently called shot — the timer on the banner is never decoration.
  if (['menu', 'aim', 'charge', 'aiThink'].includes(state.phase)) {
    state.shotClock -= dt;
    if (state.shotClock <= 0) {
      if (state.phase === 'menu') state.shotClock = 30;
      else if (state.phase === 'charge') releaseCharge();
      else if (state.phase === 'aim') {
        deliver('you', state.aimX, state.power, state.curl);
        setDecision(`CLOCK! SHOT ${state.shotIndex + 1}/16 AWAY AT ${state.power.toFixed(0)}% · TAP SPACE TO SWEEP`);
      }
    }
  }

  if (state.phase === 'charge') {
    state.power += chargeDir * dt * 58;
    if (state.power >= 100) { state.power = 100; chargeDir = -1; }
    if (state.power <= 28) { state.power = 28; chargeDir = 1; }
  }
  if (state.phase === 'aiThink') {
    aiTimer -= dt;
    if (aiTimer <= 0 && aiChoice) {
      deliver('cpu', aiChoice.aimX, aiChoice.power, aiChoice.curl);
      setDecision(`${aiChoice.why} · ${aiChoice.power.toFixed(0)}% POWER`);
      aiChoice = null;
    }
  }
  if (state.phase === 'slide') {
    if (sweepHeld) sweepTap();
    state.sweepHeat = Math.max(0, state.sweepHeat - dt * 0.55);
    const active = state.stones.find((s) => s.id === state.activeId);
    // CPU sweepers work a draw that is dying short of the house.
    if (state.activeTeam === 'cpu' && active && !active.removed) {
      const speed = Math.hypot(active.vx, active.vy);
      if (speed < 3.1 && active.y > 24 && active.y < SHEET.houseY - 2.5) state.sweepHeat = Math.min(0.8, state.sweepHeat + dt * 2.2);
    }
    const events = stepPhysics(state.stones, dt * SHEET.timeScale, state.activeId, state.sweepHeat);
    for (const ev of events) {
      state.touched = true;
      sound.clack(ev.impact);
      state.shake = Math.min(7, ev.impact * 1.6);
    }
    trailTimer += dt;
    if (active && !active.removed && trailTimer > 0.07) {
      active.trail.push({ x: active.x, y: active.y });
      trailTimer = 0;
    }
    const speed = active && !active.removed ? Math.hypot(active.vx, active.vy) : 0;
    sound.setSlide(speed);
    if (!anyMoving(state.stones)) {
      sound.setSlide(0);
      settleTimer += dt;
      if (settleTimer > 0.4) { // short eased beat, then the next call — no freeze
        settleTimer = 0;
        applyHogRule(state.stones, state.activeId, state.touched);
        nextShot();
      }
    } else settleTimer = 0;
  } else {
    sound.setSlide(0);
  }
}

function resize() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  layout = computeLayout(innerWidth, innerHeight, state);
}
addEventListener('resize', resize);

// ---- Screenshot scenes (frozen, deterministic) ----
function setupShotScene() {
  setupCover();
  state.frozen = true;
  state.time = 2.4; // fixed aurora/pulse phase for reproducible screenshots
  state.phaseT = 1;
  if (shotScene === 'start') {
    state.phase = 'menu';
  } else if (shotScene === 'play') {
    state.phase = 'slide';
    state.stones = state.stones.filter((s) => !(s.team === 'you' && s.y < 1));
    const active = place('you', -0.38, 24.5, -1.05);
    active.moving = true; active.vy = 5.1; active.spin = 1;
    state.activeId = active.id; state.activeTeam = 'you';
    state.sweepHeat = 0.78;
    setDecision('SHOT 14/16 · SWEEP! 22.7 km/h · 5.0m TO HOG LINE');
  } else if (shotScene === 'house') {
    state.phase = 'still';
    state.zoom = 1.32;
    state.stones = [];
    place('you', 0.18, 38.22, -0.9);    // shot stone, 0.28 m from the pin
    place('you', -0.52, 38.55);         // second counter — you score 2
    place('cpu', 0.85, 37.50);
    place('cpu', -0.95, 37.60);
    place('you', 1.20, 38.70);
    place('cpu', -0.30, 36.90);
    place('you', -1.15, 38.95);
    place('cpu', 0.62, 39.20);
    place('you', -0.80, 34.40);
    state.score = { you: 8, cpu: 5 };
    setDecision('END 7 COMPLETE · YOU SCORE 2 · YOU 8 — 5 CPU');
  } else if (shotScene === 'tourney') {
    state.phase = 'tourney';
    state.tourneyRound = 3;
    setDecision('TOURNAMENT · NEXT: MIDNIGHT SWEEPERS · SKILL 62');
  }
  state.phaseT = 1; lastPhase = state.phase; // settled entrances in stills
  resize();
}

if (shotScene) setupShotScene();
else { setupCover(); resize(); }

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  layout = computeLayout(innerWidth, innerHeight, state);
  draw(ctx, layout, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
