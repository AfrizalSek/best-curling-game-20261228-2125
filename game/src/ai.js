// Opponent skip AI. Strategy first (what does this end need?), then a simulation
// search: every candidate aim/power/curl is thrown on cloned stones with the real
// physics and scored, so the AI genuinely finds takeouts, freezes and guards —
// then skill-based error is added so weaker rinks miss like humans.

import { SHEET, SHOT_TYPES } from './config.js';
import { simulate, scoreEnd, distToButton } from './physics.js';

// Decide the plan from the score, hammer and stones left — the quantified decision
// shown on the banner while the CPU thinks.
export function planShot(state) {
  const { stones, shotIndex, hammer, score } = state;
  const shotsLeft = 16 - shotIndex; // including this one
  const counting = scoreEnd(stones);
  const cpuCounting = counting.team === 'cpu';
  const youCounting = counting.team === 'you';
  const cpuHasHammer = hammer === 'cpu';
  const lastEnd = state.end >= 10;
  const trailing = score.cpu < score.you;

  if (youCounting && counting.points >= 2 && shotsLeft <= 4) {
    return { type: 'takeout', why: `CPU: TAKEOUT — you count ${counting.points}, must clear` };
  }
  if (youCounting && shotsLeft <= 2) {
    return { type: 'takeout', why: 'CPU: TAKEOUT — last chance to steal the end' };
  }
  if (cpuCounting && shotsLeft >= 3) {
    return { type: 'guard', why: `CPU: GUARD — protecting ${counting.points} counting` };
  }
  if (cpuCounting && !cpuHasHammer && shotsLeft <= 2) {
    return { type: 'freeze', why: 'CPU: FREEZE — sit on the shot stone, steal it' };
  }
  if (lastEnd && trailing && cpuHasHammer) {
    return { type: 'draw', why: `CPU: DRAW — needs ${score.you - score.cpu + 1} to win, hammer in hand` };
  }
  if (youCounting) return { type: 'draw', why: 'CPU: DRAW — out-draw your shot stone' };
  return { type: 'draw', why: cpuHasHammer ? 'CPU: DRAW — hammer end, build for two' : 'CPU: DRAW — steal position early' };
}

// Score a simulated outcome from the CPU's point of view.
function evaluate(stones, planType) {
  const r = scoreEnd(stones);
  let value = 0;
  if (r.team === 'cpu') value += 30 + r.points * 22;
  if (r.team === 'you') value -= 30 + r.points * 22;
  for (const st of stones) {
    if (st.removed) continue;
    const d = distToButton(st);
    if (st.team === 'cpu') {
      if (d <= SHEET.houseR) value += Math.max(0, 14 - d * 7); // close to button
      // A guard in front of the house is worth points when protecting.
      if (planType === 'guard' && st.y > SHEET.hogY && st.y < SHEET.houseY - SHEET.houseR && Math.abs(st.x) < 0.9) value += 16;
    } else if (d <= SHEET.houseR) {
      value -= Math.max(0, 10 - d * 5);
    }
  }
  return value;
}

// Search aim x power x curl around the plan's preset, pick the best simulated
// outcome, then blur it by (1 - skill): the Button Barons barely miss, the
// Puddle Penguins spray it.
export function chooseShot(state, rng) {
  const plan = planShot(state);
  const preset = SHOT_TYPES.find((s) => s.id === plan.type);
  const skill = state.rink.skill;
  let best = null;
  const aims = [-1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2];
  const powers = [preset.power - 8, preset.power - 4, preset.power, preset.power + 4, preset.power + 10];
  const curls = plan.type === 'takeout' ? [0, -1, 1] : [-2, -1, 0, 1, 2];
  for (const aimX of aims) {
    for (const power of powers) {
      if (power < 30 || power > 100) continue;
      for (const curl of curls) {
        const { stones } = simulate(state.stones, 'cpu', aimX, power, curl);
        const value = evaluate(stones, plan.type) + rng() * 2;
        if (!best || value > best.value) best = { aimX, power, curl, value };
      }
    }
  }
  const err = 1 - skill;
  best.aimX += (rng() + rng() - 1) * 0.6 * err;
  best.power += (rng() + rng() - 1) * 8 * err;
  best.power = Math.max(30, Math.min(100, best.power));
  return { ...best, type: plan.type, why: plan.why };
}
