// Curling physics: ice friction, handle curl (grows as the stone slows), sweeping
// (less friction + straighter line), elastic stone collisions, out-of-play removal,
// and end scoring. Pure functions over plain stone objects — the AI reuses simulate()
// to test candidate shots before committing, and the aim preview draws its path.

import { SHEET, powerToSpeed } from './config.js';

let nextId = 1;
export function makeStone(team, x, y) {
  return { id: nextId++, team, x, y, vx: 0, vy: 0, spin: 0, moving: false, trail: [], removed: false };
}

export function releaseStone(stone, aimX, power, curl) {
  const speed = powerToSpeed(power);
  const dx = aimX - stone.x;
  const dy = SHEET.houseY - stone.y;
  const len = Math.hypot(dx, dy) || 1;
  stone.vx = (dx / len) * speed;
  stone.vy = (dy / len) * speed;
  stone.spin = curl; // -2..2 handle; sign = curl direction, magnitude = amount
  stone.moving = true;
  stone.trail = [{ x: stone.x, y: stone.y }];
}

// One physics step for every stone. sweepHeat (0..1) applies to the delivered stone:
// hard sweeping cuts friction by up to 38% and curl by up to 55%, so the stone runs
// farther and straighter — exactly the decision a real sweeper makes.
// Returns collision events [{a, b, impact}] for sound and screen shake.
export function stepPhysics(stones, dt, activeId = -1, sweepHeat = 0) {
  const events = [];
  const sub = 4;
  const h = dt / sub;
  for (let s = 0; s < sub; s++) {
    for (const st of stones) {
      if (st.removed || !st.moving) continue;
      const speed = Math.hypot(st.vx, st.vy);
      if (speed < 0.03) { st.vx = 0; st.vy = 0; st.moving = false; continue; }
      const swept = st.id === activeId && sweepHeat > 0.25;
      const friction = SHEET.friction * (swept ? 1 - 0.38 * sweepHeat : 1);
      // Curl bites late: lateral acceleration rises as the stone slows down.
      const late = Math.max(0, 1 - speed / 11);
      const curlAccel = st.spin * SHEET.curlK * late * late * (swept ? 1 - 0.55 * sweepHeat : 1);
      st.vx += curlAccel * h;
      const decel = Math.min(speed, friction * h);
      st.vx -= (st.vx / speed) * decel;
      st.vy -= (st.vy / speed) * decel;
      st.x += st.vx * h;
      st.y += st.vy * h;
    }
    // Stone-on-stone collisions: equal mass, near-elastic, so a takeout transfers
    // almost all momentum and the shooter rolls out — the heart of curling tactics.
    for (let i = 0; i < stones.length; i++) {
      for (let j = i + 1; j < stones.length; j++) {
        const a = stones[i], b = stones[j];
        if (a.removed || b.removed) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const min = SHEET.stoneR * 2;
        if (dist === 0 || dist >= min) continue;
        const nx = dx / dist, ny = dy / dist;
        const overlap = (min - dist) / 2;
        a.x -= nx * overlap; a.y -= ny * overlap;
        b.x += nx * overlap; b.y += ny * overlap;
        const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (rel <= 0) continue;
        const impulse = (rel * (1 + SHEET.restitution)) / 2;
        a.vx -= impulse * nx; a.vy -= impulse * ny;
        b.vx += impulse * nx; b.vy += impulse * ny;
        a.moving = b.moving = true;
        if (rel > 0.4) events.push({ a, b, impact: rel });
      }
    }
  }
  // Out of play: over the side lines or through the back boards.
  for (const st of stones) {
    if (st.removed) continue;
    if (Math.abs(st.x) > SHEET.halfWidth + SHEET.stoneR || st.y > SHEET.length + 0.4) {
      st.removed = true; st.moving = false;
    }
  }
  return events;
}

export function anyMoving(stones) {
  return stones.some((s) => !s.removed && s.moving);
}

// After everything stops: a delivered stone that never crossed the hog line and hit
// nothing is removed (real curling rule), unless it is sitting as a guard beyond it.
export function applyHogRule(stones, deliveredId, touched) {
  const st = stones.find((s) => s.id === deliveredId);
  if (st && !st.removed && !touched && st.y < SHEET.hogY) st.removed = true;
}

export function distToButton(st) {
  return Math.hypot(st.x, st.y - SHEET.houseY);
}

// End scoring: only the team with the closest stone scores, one point per stone
// closer than the opponent's best, counting only stones touching the house.
export function scoreEnd(stones) {
  const inHouse = stones.filter((s) => !s.removed && distToButton(s) <= SHEET.houseR + SHEET.stoneR);
  if (!inHouse.length) return { team: null, points: 0, counting: [] };
  const sorted = [...inHouse].sort((a, b) => distToButton(a) - distToButton(b));
  const winner = sorted[0].team;
  const counting = [];
  for (const st of sorted) {
    if (st.team !== winner) break;
    counting.push(st);
  }
  return { team: winner, points: counting.length, counting };
}

// Who is counting right now, and by how much — drives HUD banners and AI strategy.
export function countingNow(stones) {
  const r = scoreEnd(stones);
  return { team: r.team, points: r.points };
}

// Simulate a candidate delivery on cloned stones. Returns final stones + the path
// of the delivered stone (used for the dotted aim preview and AI shot search).
export function simulate(stones, team, aimX, power, curl, sweepHeat = 0) {
  const clones = stones.filter((s) => !s.removed).map((s) => ({ ...s, trail: [] }));
  const shot = makeStone(team, 0, 0.6);
  releaseStone(shot, aimX, power, curl);
  clones.push(shot);
  const path = [{ x: shot.x, y: shot.y }];
  let touched = false;
  for (let t = 0; t < 22 && anyMoving(clones); t += 1 / 30) {
    const ev = stepPhysics(clones, 1 / 30, shot.id, sweepHeat);
    if (ev.length) touched = true;
    if ((path.length === 0 || Math.hypot(shot.x - path[path.length - 1].x, shot.y - path[path.length - 1].y) > 1.1) && !shot.removed) {
      path.push({ x: shot.x, y: shot.y });
    }
  }
  applyHogRule(clones, shot.id, touched);
  return { stones: clones, shot, path };
}
