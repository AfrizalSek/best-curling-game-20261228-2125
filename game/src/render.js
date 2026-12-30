// Rendering: pseudo-3D sheet (trapezoid narrowing to a big house), aurora night arena
// with crowd stands and ad boards, granite stones with shadows and brush trails,
// sweepers, and a quantified HUD — end/hammer/score banner, decision banner, power
// gauge, curl dial and sweep meter. Canvas 2D only, no images, no network.

import { SHEET, TEAMS, SHOT_TYPES, RINKS, makeRng, speedLabel } from './config.js';
import { scoreEnd, simulate } from './physics.js';

export function computeLayout(W, H, state) {
  const landscape = W >= H;
  const layout = landscape
    ? { W, H, landscape, cx: W * 0.375, topY: H * 0.20, bottomY: H * 0.96, topHalf: W * 0.138, bottomHalf: W * 0.305, panel: { x: W * 0.705, y: H * 0.145, w: W * 0.278, h: H * 0.835 } }
    : { W, H, landscape, cx: W * 0.5, topY: H * 0.145, bottomY: H * 0.76, topHalf: W * 0.31, bottomHalf: W * 0.47, panel: { x: W * 0.03, y: H * 0.775, w: W * 0.94, h: H * 0.21 } };
  layout.zoom = state.zoom || 1;
  const house = projectRaw(layout, 0, SHEET.houseY);
  layout.focus = house;
  return layout;
}

function projectRaw(layout, x, y) {
  const t = Math.max(0, Math.min(1, 1 - y / SHEET.length)); // 1 at hack, 0 at far boards
  const sy = layout.topY + (layout.bottomY - layout.topY) * Math.pow(t, 1.32);
  const halfW = layout.topHalf + (layout.bottomHalf - layout.topHalf) * Math.pow(t, 0.85);
  const scale = halfW / SHEET.halfWidth; // px per metre across the sheet
  return { x: layout.cx + x * scale, y: sy, scale };
}

export function project(layout, x, y) {
  const p = projectRaw(layout, x, y);
  if (layout.zoom !== 1) {
    p.x = layout.focus.x + (p.x - layout.focus.x) * layout.zoom;
    p.y = layout.focus.y + (p.y - layout.focus.y) * layout.zoom;
    p.scale *= layout.zoom;
  }
  return p;
}

// Inverse for aiming: pointer x -> aim target x at the house.
export function screenToAimX(layout, sx) {
  const c = project(layout, 0, SHEET.houseY);
  return Math.max(-2.2, Math.min(2.2, (sx - c.x) / c.scale));
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function text(ctx, str, x, y, size, colour = '#fff', align = 'center', weight = 800) {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px system-ui, 'Segoe UI', Arial, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
function button(ctx, state, id, x, y, w, h, label, opts = {}) {
  const active = opts.active;
  ctx.save();
  rr(ctx, x, y, w, h, 10);
  ctx.fillStyle = active ? '#ffb020' : (opts.colour || 'rgba(16,42,72,0.92)');
  ctx.fill();
  ctx.strokeStyle = active ? '#ffe1a0' : 'rgba(140,200,255,0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2, opts.size || 15, active ? '#231600' : '#eaf6ff');
  ctx.restore();
  state.buttons.push({ id, x, y, w, h });
}

function drawArena(ctx, layout, state) {
  const { W, H } = layout;
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#04101f'); sky.addColorStop(0.45, '#0a2440'); sky.addColorStop(1, '#123a5c');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  // Stars (seeded, static).
  const rng = makeRng(state.seed + 11);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 130; i++) ctx.fillRect(rng() * W, rng() * H * 0.34, 1.6, 1.6);
  // Aurora ribbons.
  const bands = [['rgba(64,255,170,0.30)', 0.05, 46], ['rgba(64,200,255,0.22)', 0.10, 62], ['rgba(170,110,255,0.16)', 0.02, 36]];
  for (const [colour, base, amp] of bands) {
    ctx.beginPath();
    for (let x = 0; x <= W; x += 16) {
      const y = H * base + Math.sin(x / W * 5.2 + base * 40 + state.time * 0.12) * amp * 0.4 + x / W * H * 0.05;
      x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    for (let x = W; x >= 0; x -= 16) {
      const y = H * (base + 0.13) + Math.sin(x / W * 5.2 + base * 40 + state.time * 0.12) * amp * 0.4 + x / W * H * 0.05;
      ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.fillStyle = colour; ctx.fill();
  }
  // Mountains + crowd stands behind the far boards.
  ctx.fillStyle = '#0d2c49';
  ctx.beginPath(); ctx.moveTo(0, H * 0.20);
  for (let x = 0; x <= W; x += W / 9) ctx.lineTo(x, H * (0.13 + ((x / W * 9) % 2) * 0.045));
  ctx.lineTo(W, H * 0.20); ctx.closePath(); ctx.fill();
  const crowdRng = makeRng(state.seed + 23);
  const crowdColours = ['#ffd166', '#ef476f', '#8ecbff', '#b8e986', '#f4f1de', '#c39bff'];
  for (let i = 0; i < 420; i++) {
    const x = crowdRng() * W;
    const y = H * 0.155 + crowdRng() * H * 0.045;
    if (Math.abs(x - layout.cx) < layout.topHalf * 1.15) continue; // keep the house sightline clear
    ctx.fillStyle = crowdColours[(crowdRng() * crowdColours.length) | 0];
    ctx.globalAlpha = 0.55 + crowdRng() * 0.45;
    ctx.beginPath(); ctx.arc(x, y, 2.4, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Ad boards flanking the far end.
  const boards = [['AURORA ICE', '#0e5a8a'], ['SWEEP HARD!', '#a31621']];
  boards.forEach(([label, colour], i) => {
    const bw = layout.landscape ? W * 0.155 : W * 0.24;
    const bx = i === 0 ? layout.cx - layout.topHalf - bw - 14 : layout.cx + layout.topHalf + 14;
    const by = layout.topY + H * 0.01;
    if (bx < 4 || bx + bw > W - 4) return;
    rr(ctx, bx, by, bw, H * 0.042, 5); ctx.fillStyle = colour; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.stroke();
    text(ctx, label, bx + bw / 2, by + H * 0.021, Math.min(17, bw / 8.5), '#fff');
  });
}

function sheetPath(ctx, layout) {
  const tl = project(layout, -SHEET.halfWidth, SHEET.length);
  const tr = project(layout, SHEET.halfWidth, SHEET.length);
  const br = project(layout, SHEET.halfWidth, -1.2);
  const bl = project(layout, -SHEET.halfWidth, -1.2);
  ctx.beginPath();
  ctx.moveTo(tl.x, tl.y); ctx.lineTo(tr.x, tr.y); ctx.lineTo(br.x, br.y); ctx.lineTo(bl.x, bl.y);
  ctx.closePath();
  return { tl, tr, br, bl };
}

function drawSheet(ctx, layout, state) {
  const { tl, tr, br, bl } = sheetPath(ctx, layout);
  const ice = ctx.createLinearGradient(0, tl.y, 0, bl.y);
  ice.addColorStop(0, '#dceefb'); ice.addColorStop(0.5, '#eef7ff'); ice.addColorStop(1, '#cfe6f7');
  ctx.fillStyle = ice; ctx.fill();
  ctx.save();
  sheetPath(ctx, layout); ctx.clip();
  // Pebbled ice speckle + skate scratches (seeded).
  const rng = makeRng(state.seed + 37);
  ctx.fillStyle = 'rgba(120,170,215,0.35)';
  for (let i = 0; i < 700; i++) {
    const y = rng() * SHEET.length;
    const x = (rng() * 2 - 1) * SHEET.halfWidth;
    const p = project(layout, x, y);
    ctx.fillRect(p.x, p.y, 2, 1.4);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1;
  for (let i = 0; i < 26; i++) {
    const x = (rng() * 2 - 1) * 2, y = rng() * 40;
    const a = project(layout, x, y), b = project(layout, x + (rng() - 0.5) * 0.4, y + 2 + rng() * 3);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  // Centre line + hog line + tee line.
  const line = (x1, y1, x2, y2, colour, w) => {
    const a = project(layout, x1, y1), b = project(layout, x2, y2);
    ctx.strokeStyle = colour; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  };
  line(0, -1, 0, SHEET.length, 'rgba(30,90,160,0.35)', 2);
  line(-SHEET.halfWidth, SHEET.hogY, SHEET.halfWidth, SHEET.hogY, 'rgba(220,40,40,0.75)', 4);
  const hog = project(layout, -1.5, SHEET.hogY);
  text(ctx, 'HOG', hog.x, hog.y - 10, 11, 'rgba(180,30,30,0.9)');
  line(-SHEET.halfWidth, SHEET.houseY, SHEET.halfWidth, SHEET.houseY, 'rgba(30,90,160,0.5)', 2);
  // The house: 12ft blue, 8ft white, 4ft red, button — big and unmistakable.
  const c = project(layout, 0, SHEET.houseY);
  const ring = (r, colour) => {
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, r * c.scale, r * c.scale * 0.46, 0, 0, 7);
    ctx.fillStyle = colour; ctx.fill();
    ctx.strokeStyle = 'rgba(20,60,110,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
  };
  ring(SHEET.houseR, '#1d6fd1');
  ring(1.22, '#ffffff');
  ring(0.61, '#e63b2e');
  ring(0.16, '#ffffff');
  ctx.beginPath(); ctx.ellipse(c.x, c.y, 0.05 * c.scale, 0.05 * c.scale * 0.4, 0, 0, 7);
  ctx.fillStyle = '#123a5c'; ctx.fill();
  // Hack at the delivery end.
  const hack = project(layout, 0, 0.2);
  rr(ctx, hack.x - hack.scale * 0.28, hack.y, hack.scale * 0.56, 9, 4);
  ctx.fillStyle = '#33475e'; ctx.fill();
  ctx.restore();
  // Sheet edge boards.
  ctx.strokeStyle = '#7fb2dd'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(tl.x, tl.y); ctx.lineTo(bl.x, bl.y); ctx.moveTo(tr.x, tr.y); ctx.lineTo(br.x, br.y); ctx.stroke();
}

function drawTrail(ctx, layout, stone) {
  if (!stone.trail || stone.trail.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // Swept brush trail: a pale polished band curving behind the stone.
  for (const [widthF, colour] of [[1.7, 'rgba(150,205,245,0.35)'], [0.9, 'rgba(255,255,255,0.55)']]) {
    ctx.beginPath();
    stone.trail.forEach((pt, i) => {
      const p = project(layout, pt.x, pt.y);
      i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y);
    });
    const endP = project(layout, stone.x, stone.y);
    ctx.lineWidth = Math.max(2, SHEET.stoneR * endP.scale * widthF);
    ctx.strokeStyle = colour;
    ctx.stroke();
  }
  ctx.restore();
}

function drawStone(ctx, layout, stone, state, counting) {
  const p = project(layout, stone.x, stone.y);
  const r = Math.max(6, SHEET.stoneR * p.scale);
  // Shadow.
  ctx.beginPath(); ctx.ellipse(p.x + r * 0.25, p.y + r * 0.42, r * 1.02, r * 0.38, 0, 0, 7);
  ctx.fillStyle = 'rgba(20,50,90,0.35)'; ctx.fill();
  if (counting) { // pulsing ring on counting stones
    ctx.beginPath(); ctx.ellipse(p.x, p.y + r * 0.18, r * 1.35 + Math.sin(state.time * 5) * 2, (r * 1.35) * 0.5, 0, 0, 7);
    ctx.strokeStyle = '#ffb020'; ctx.lineWidth = 3; ctx.stroke();
  }
  // Granite body.
  const g = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.45, r * 0.15, p.x, p.y, r * 1.1);
  g.addColorStop(0, '#f2f5f8'); g.addColorStop(0.55, '#9fb2c4'); g.addColorStop(1, '#5d7288');
  ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.82, 0, 0, 7);
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(30,50,75,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
  // Running band + handle in team colour.
  ctx.beginPath(); ctx.ellipse(p.x, p.y + r * 0.30, r * 0.92, r * 0.30, 0, 0.15, Math.PI - 0.15);
  ctx.strokeStyle = 'rgba(40,60,85,0.55)'; ctx.lineWidth = Math.max(2, r * 0.16); ctx.stroke();
  const team = TEAMS[stone.team];
  ctx.beginPath(); ctx.ellipse(p.x, p.y - r * 0.18, r * 0.52, r * 0.30, 0, 0, 7);
  ctx.fillStyle = team.handle; ctx.fill();
  ctx.strokeStyle = team.dark; ctx.lineWidth = 1.5; ctx.stroke();
  rr(ctx, p.x - r * 0.42, p.y - r * 0.34, r * 0.84, r * 0.20, r * 0.1);
  ctx.fillStyle = team.handle; ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.ellipse(p.x - r * 0.38, p.y - r * 0.42, r * 0.22, r * 0.12, -0.6, 0, 7); ctx.fill();
}

function drawFigure(ctx, x, y, s, colour, broomTo, bob) {
  // Simple curler: legs, body, head, broom angled to the ice.
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.strokeStyle = '#1c2f47'; ctx.lineWidth = s * 0.16; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-s * 0.28, s * 0.85); ctx.moveTo(0, 0); ctx.lineTo(s * 0.30, s * 0.85); ctx.stroke();
  ctx.strokeStyle = colour; ctx.lineWidth = s * 0.52;
  ctx.beginPath(); ctx.moveTo(0, -s * 0.75); ctx.lineTo(0, s * 0.05); ctx.stroke();
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath(); ctx.arc(0, -s * 1.02, s * 0.30, 0, 7); ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath(); ctx.arc(0, -s * 1.12, s * 0.31, Math.PI, 7); ctx.fill(); // toque
  if (broomTo) {
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = s * 0.09;
    ctx.beginPath(); ctx.moveTo(s * 0.1, -s * 0.35); ctx.lineTo(broomTo.x - x, broomTo.y - y - bob); ctx.stroke();
    ctx.fillStyle = '#ffb020';
    rr(ctx, broomTo.x - x - s * 0.30, broomTo.y - y - bob - 3, s * 0.6, 7, 3); ctx.fill();
  }
  ctx.restore();
}

function drawAimPreview(ctx, layout, state) {
  if (!['aim', 'charge', 'menu'].includes(state.phase)) return;
  const { path, shot } = simulate(state.stones, 'you', state.aimX, state.power, state.curl);
  ctx.save();
  path.forEach((pt, i) => {
    if (i === 0) return;
    const p = project(layout, pt.x, pt.y);
    ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(2.5, p.scale * 0.045), 0, 7);
    ctx.fillStyle = i % 2 ? 'rgba(255,176,32,0.95)' : 'rgba(255,255,255,0.9)';
    ctx.fill();
  });
  if (!shot.removed) { // predicted resting spot: an X where the stone should stop
    const p = project(layout, shot.x, shot.y);
    const r = Math.max(8, SHEET.stoneR * p.scale);
    ctx.strokeStyle = '#ffb020'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x - r * 0.7, p.y - r * 0.5); ctx.lineTo(p.x + r * 0.7, p.y + r * 0.5);
    ctx.moveTo(p.x + r * 0.7, p.y - r * 0.5); ctx.lineTo(p.x - r * 0.7, p.y + r * 0.5);
    ctx.stroke();
  }
  // Broom target marker at the aim point on the house.
  const aim = project(layout, state.aimX, SHEET.houseY);
  ctx.strokeStyle = '#e63b2e'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(aim.x, aim.y, 13, 0, 7); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(aim.x - 19, aim.y); ctx.lineTo(aim.x + 19, aim.y);
  ctx.moveTo(aim.x, aim.y - 19); ctx.lineTo(aim.x, aim.y + 19);
  ctx.stroke();
  ctx.restore();
}

function drawBanners(ctx, layout, state) {
  const { W, H } = layout;
  const bh = layout.landscape ? H * 0.062 : H * 0.05;
  rr(ctx, W * 0.012, H * 0.012, W * 0.976, bh, 12);
  ctx.fillStyle = 'rgba(6,26,48,0.92)'; ctx.fill();
  ctx.strokeStyle = 'rgba(140,200,255,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
  const hammerName = state.hammer === 'you' ? 'YOU' : 'CPU';
  const title = state.mode === 'practice'
    ? `PRACTICE · STONE ${state.practice.stoneNo}/10 · ${state.practice.points} PTS`
    : `END ${state.end}/10 · 🔨 HAMMER: ${hammerName} · YOU ${state.score.you} — ${state.score.cpu} CPU`;
  text(ctx, title, W / 2, H * 0.012 + bh / 2, Math.min(30, W / 34), '#ffffff');
  // Decision banner: the quantified shot call.
  const dy = H * 0.012 + bh + 8;
  const dw = layout.landscape ? W * 0.665 : W * 0.976;
  rr(ctx, W * 0.012, dy, dw, bh * 0.92, 12);
  ctx.fillStyle = 'rgba(163,22,33,0.94)'; ctx.fill();
  ctx.strokeStyle = '#ffb3ab'; ctx.stroke();
  text(ctx, state.decision, W * 0.012 + dw / 2, dy + bh * 0.46, Math.min(24, W / 44), '#fff7e6');
}

function meter(ctx, x, y, w, h, frac, colour, label, value) {
  text(ctx, label, x, y - 11, 13, '#bfe3ff', 'left');
  if (value) text(ctx, value, x + w, y - 11, 13, '#ffffff', 'right');
  rr(ctx, x, y, w, h, h / 2); ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fill();
  if (frac > 0) {
    rr(ctx, x, y, Math.max(h, w * Math.min(1, frac)), h, h / 2);
    ctx.fillStyle = colour; ctx.fill();
  }
  ctx.strokeStyle = 'rgba(160,210,255,0.5)'; ctx.lineWidth = 1;
  rr(ctx, x, y, w, h, h / 2); ctx.stroke();
}

function drawPanel(ctx, layout, state) {
  const p = layout.panel;
  rr(ctx, p.x, p.y, p.w, p.h, 16);
  ctx.fillStyle = 'rgba(6,26,48,0.90)'; ctx.fill();
  ctx.strokeStyle = 'rgba(140,200,255,0.55)'; ctx.lineWidth = 1.5; ctx.stroke();
  const x = p.x + 16, w = p.w - 32;
  let y = p.y + 16;

  if (state.phase === 'menu' && !layout.landscape) {
    text(ctx, 'AURORA ICE · CHAMPIONSHIP CURLING', p.x + p.w / 2, y + 6, 19, '#ffffff');
    text(ctx, '10 ENDS · 8 RINKS · 4 SHOT TYPES · LADDER', p.x + p.w / 2, y + 30, 13, '#ffb020');
    const bw = (w - 16) / 3;
    button(ctx, state, 'quick', x, y + 48, bw, 52, '▶ QUICK', { colour: '#a31621', size: 15 });
    button(ctx, state, 'tourney', x + bw + 8, y + 48, bw, 52, '🏆 TOURNEY', { size: 15 });
    button(ctx, state, 'practice', x + (bw + 8) * 2, y + 48, bw, 52, '◎ PRACTICE', { size: 15 });
    text(ctx, 'Drag to aim · hold POWER · tap to sweep', p.x + p.w / 2, y + 122, 13, '#cfe9ff', 'center', 600);
    return;
  }
  if (state.phase === 'menu') {
    text(ctx, 'AURORA ICE', p.x + p.w / 2, y + 20, 38, '#ffffff');
    text(ctx, 'CHAMPIONSHIP CURLING', p.x + p.w / 2, y + (layout.landscape ? 52 : 42), 15, '#8ecbff');
    y += layout.landscape ? 78 : 58;
    text(ctx, '10 ENDS · 8 RIVAL RINKS', p.x + p.w / 2, y, 16, '#ffb020');
    text(ctx, '4 SHOT TYPES · TOURNAMENT LADDER', p.x + p.w / 2, y + 22, 16, '#ffb020');
    y += 44;
    const bh = layout.landscape ? 52 : 40;
    button(ctx, state, 'quick', x, y, w, bh, '▶  QUICK MATCH', { colour: '#a31621', size: 18 }); y += bh + 10;
    button(ctx, state, 'tourney', x, y, w, bh, '🏆  TOURNAMENT — 8 RINKS', { size: 17 }); y += bh + 10;
    button(ctx, state, 'practice', x, y, w, bh, '◎  PRACTICE — RING TARGETS', { size: 17 }); y += bh + 16;
    if (layout.landscape) {
      const lines = ['Aim: mouse / ← → · Curl: Q / E', 'Hold SPACE or mouse: charge power', 'Release to throw · tap SPACE: SWEEP!', 'Closest stone scores. Hammer throws last.'];
      lines.forEach((l, i) => text(ctx, l, p.x + p.w / 2, y + i * 21, 14, '#cfe9ff', 'center', 600));
    }
    return;
  }

  // Opponent + counting status.
  const counting = scoreEnd(state.stones);
  text(ctx, state.mode === 'practice' ? 'RING TARGETS' : `vs ${state.rink.name}`, x, y + 8, 16, '#8ecbff', 'left');
  const countLabel = counting.team
    ? `COUNTING: ${counting.team === 'you' ? 'YOU' : 'CPU'} ×${counting.points}`
    : 'HOUSE EMPTY';
  if (layout.landscape) text(ctx, countLabel, x, y + 32, 15, counting.team === 'you' ? '#7dff9a' : '#ffd166', 'left');
  else text(ctx, countLabel, x + w, y + 8, 14, counting.team === 'you' ? '#7dff9a' : '#ffd166', 'right');
  y += layout.landscape ? 52 : 34;

  if (layout.landscape) {
    // Shot type presets, 2x2.
    const bw = (w - 10) / 2;
    SHOT_TYPES.forEach((s, i) => {
      const bx = x + (i % 2) * (bw + 10), by = y + Math.floor(i / 2) * 58;
      button(ctx, state, `shot:${s.id}`, bx, by, bw, 50, s.name, { active: state.shotType === s.id, size: 17 });
      text(ctx, s.blurb, bx + bw / 2, by + 40, 10.5, state.shotType === s.id ? '#5c3d00' : '#9fc8ea', 'center', 600);
    });
    y += 128;
    // Power gauge (big) with ideal draw marker.
    meter(ctx, x, y + 14, w, 26, state.power / 100, state.phase === 'charge' ? '#ff5c39' : '#ffb020',
      'POWER — hold SPACE / mouse', `${state.power.toFixed(0)}% · ${speedLabel(state.power)}`);
    const drawX = x + w * 0.54;
    ctx.strokeStyle = '#7dff9a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(drawX, y + 10); ctx.lineTo(drawX, y + 44); ctx.stroke();
    text(ctx, 'DRAW', drawX, y + 54, 11, '#7dff9a');
    y += 78;
    // Curl dial: -2..2 handle.
    text(ctx, 'CURL (handle)', x, y, 13, '#bfe3ff', 'left');
    text(ctx, state.curl === 0 ? 'STRAIGHT' : `${state.curl > 0 ? '↷ RIGHT' : '↶ LEFT'} ${Math.abs(state.curl)}`, x + w, y, 14, '#fff', 'right');
    button(ctx, state, 'curl-', x, y + 12, 52, 40, '◀', { size: 18 });
    button(ctx, state, 'curl+', x + w - 52, y + 12, 52, 40, '▶', { size: 18 });
    for (let i = -2; i <= 2; i++) {
      const cxp = x + w / 2 + i * 34;
      ctx.beginPath(); ctx.arc(cxp, y + 32, i === state.curl ? 13 : 8, 0, 7);
      ctx.fillStyle = i === state.curl ? '#ffb020' : 'rgba(255,255,255,0.25)'; ctx.fill();
    }
    y += 68;
    meter(ctx, x, y + 14, w, 22, state.sweepHeat, '#5cf2c8', 'SWEEP METER — tap SPACE / click', `${Math.round(state.sweepHeat * 100)}%`);
    y += 62;
    if (state.phase === 'slide' && state.activeTeam === 'you') {
      const pulse = 1 + Math.sin(state.time * 10) * 0.03;
      button(ctx, state, 'sweep', x, y, w, 62 * pulse, '🧹 SWEEP! SWEEP!', { colour: '#0e7a5f', size: 24 });
    } else {
      button(ctx, state, 'power', x, y, w, 62, state.phase === 'charge' ? 'RELEASE TO THROW!' : 'HOLD: CHARGE POWER', { colour: '#a31621', size: 19 });
    }
    y += 76;
    button(ctx, state, 'mute', x, y, (w - 10) / 2, 40, state.muted ? '🔇 SOUND OFF' : '🔊 SOUND ON', { size: 14 });
    button(ctx, state, 'menu', x + (w + 10) / 2, y, (w - 10) / 2, 40, '☰ MENU', { size: 14 });
  } else {
    // Portrait: compact stacked controls.
    const bw = (w - 18) / 4;
    SHOT_TYPES.forEach((s, i) => button(ctx, state, `shot:${s.id}`, x + i * (bw + 6), y, bw, 38, s.name, { active: state.shotType === s.id, size: 13 }));
    y += 52;
    meter(ctx, x, y + 12, w * 0.62, 20, state.power / 100, '#ffb020', 'POWER', `${state.power.toFixed(0)}%`);
    meter(ctx, x + w * 0.66, y + 12, w * 0.34, 20, state.sweepHeat, '#5cf2c8', 'SWEEP', '');
    y += 48;
    button(ctx, state, 'curl-', x, y, w * 0.16, 44, '◀ CURL', { size: 13 });
    button(ctx, state, 'power', x + w * 0.18, y, w * 0.46, 44,
      state.phase === 'slide' ? '🧹 SWEEP!' : 'HOLD: POWER', { colour: state.phase === 'slide' ? '#0e7a5f' : '#a31621', size: 16 });
    button(ctx, state, 'curl+', x + w * 0.66, y, w * 0.16, 44, 'CURL ▶', { size: 13 });
    button(ctx, state, 'mute', x + w * 0.84, y, w * 0.16, 44, state.muted ? '🔇' : '🔊', { size: 16 });
  }
}

function scoreboard(ctx, layout, state, cx, cy, w) {
  const ends = 10;
  const cw = w / (ends + 2);
  text(ctx, '', cx, cy, 12);
  const rows = [['YOU', state.endScores.you, state.score.you], ['CPU', state.endScores.cpu, state.score.cpu]];
  for (let i = 0; i < ends; i++) text(ctx, `${i + 1}`, cx - w / 2 + cw * (i + 1.5), cy, 13, '#8ecbff');
  text(ctx, 'TOT', cx - w / 2 + cw * (ends + 1.5), cy, 13, '#ffb020');
  rows.forEach(([name, scores, total], r) => {
    const ry = cy + 26 + r * 28;
    text(ctx, name, cx - w / 2 + cw * 0.5, ry, 14, r === 0 ? '#ff8a7a' : '#ffd166');
    for (let i = 0; i < ends; i++) {
      text(ctx, scores[i] === undefined ? '·' : `${scores[i]}`, cx - w / 2 + cw * (i + 1.5), ry, 15, '#fff');
    }
    text(ctx, `${total}`, cx - w / 2 + cw * (ends + 1.5), ry, 17, '#ffb020');
  });
}

function drawOverlay(ctx, layout, state) {
  const { W, H } = layout;
  if (state.phase === 'tourney') {
    ctx.fillStyle = 'rgba(3,14,28,0.72)'; ctx.fillRect(0, 0, W, H);
    const w = Math.min(W * 0.86, 760), h = Math.min(H * 0.86, 620);
    const x = (W - w) / 2, y = (H - h) / 2;
    rr(ctx, x, y, w, h, 18); ctx.fillStyle = 'rgba(6,26,48,0.97)'; ctx.fill();
    ctx.strokeStyle = '#ffb020'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, '🏆 TOURNAMENT LADDER', W / 2, y + 36, 30, '#fff');
    text(ctx, 'Beat each rink over 10 ends to climb. Lose and the run ends.', W / 2, y + 66, 15, '#bfe3ff', 'center', 600);
    const rowH = (h - 190) / RINKS.length;
    [...RINKS].reverse().forEach((rink, i) => {
      const round = RINKS.length - 1 - i;
      const ry = y + 92 + i * rowH;
      const isNext = round === state.tourneyRound;
      const beaten = round < state.tourneyRound;
      if (isNext) { rr(ctx, x + 18, ry, w - 36, rowH - 6, 10); ctx.fillStyle = 'rgba(255,176,32,0.20)'; ctx.fill(); ctx.strokeStyle = '#ffb020'; ctx.stroke(); }
      text(ctx, beaten ? '✓' : `${round + 1}`, x + 48, ry + rowH / 2 - 3, 18, beaten ? '#7dff9a' : '#8ecbff');
      ctx.beginPath(); ctx.arc(x + 82, ry + rowH / 2 - 3, 11, 0, 7); ctx.fillStyle = rink.colour; ctx.fill();
      text(ctx, rink.name, x + 106, ry + rowH / 2 - 3, 19, isNext ? '#ffb020' : '#fff', 'left');
      text(ctx, `Skip ${rink.skip}`, x + w * 0.55, ry + rowH / 2 - 3, 14, '#9fc8ea', 'left', 600);
      // Skill bar.
      const bx = x + w - 190, bw = 120;
      rr(ctx, bx, ry + rowH / 2 - 9, bw, 12, 6); ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fill();
      rr(ctx, bx, ry + rowH / 2 - 9, bw * rink.skill, 12, 6); ctx.fillStyle = rink.colour; ctx.fill();
      text(ctx, `${Math.round(rink.skill * 100)}`, bx + bw + 26, ry + rowH / 2 - 3, 14, '#fff');
    });
    button(ctx, state, 'tourneyStart', x + w / 2 - 190, y + h - 72, 250, 52, `▶ PLAY ${RINKS[state.tourneyRound].name.toUpperCase()}`, { colour: '#a31621', size: 16 });
    button(ctx, state, 'menu', x + w / 2 + 76, y + h - 72, 114, 52, '☰ MENU', { size: 15 });
    return;
  }
  if (state.phase === 'endScore' || state.phase === 'gameOver') {
    ctx.fillStyle = 'rgba(3,14,28,0.55)'; ctx.fillRect(0, 0, W, H);
    const w = Math.min(W * 0.88, 720), h = state.phase === 'gameOver' ? 360 : 300;
    const x = (W - w) / 2, y = (H - h) / 2;
    rr(ctx, x, y, w, h, 18); ctx.fillStyle = 'rgba(6,26,48,0.97)'; ctx.fill();
    ctx.strokeStyle = '#ffb020'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, state.overlayTitle, W / 2, y + 42, 30, '#fff');
    text(ctx, state.overlaySub, W / 2, y + 76, 17, '#ffd166', 'center', 700);
    scoreboard(ctx, layout, state, W / 2, y + 116, w - 70);
    button(ctx, state, 'continue', W / 2 - 130, y + h - 72, 260, 52, state.continueLabel, { colour: '#a31621', size: 17 });
  }
}

export function draw(ctx, layout, state) {
  state.buttons = [];
  ctx.save();
  if (state.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  drawArena(ctx, layout, state);
  if (layout.zoom !== 1 && layout.landscape) { // keep the zoomed sheet out of the panel
    ctx.beginPath(); ctx.rect(0, 0, layout.panel.x - 8, layout.H); ctx.clip();
  }
  drawSheet(ctx, layout, state);
  // Brush trails under stones.
  for (const st of state.stones) if (!st.removed) drawTrail(ctx, layout, st);
  drawAimPreview(ctx, layout, state);
  const counting = scoreEnd(state.stones);
  const countingIds = new Set(counting.counting.map((s) => s.id));
  const sorted = [...state.stones].filter((s) => !s.removed).sort((a, b) => b.y - a.y);
  for (const st of sorted) drawStone(ctx, layout, st, state, countingIds.has(st.id));
  // Sweepers beside the sliding stone; thrower at the hack while aiming.
  const active = state.stones.find((s) => s.id === state.activeId && !s.removed);
  if (state.phase === 'slide' && active) {
    const p = project(layout, active.x, active.y);
    const s = Math.max(14, p.scale * 0.34);
    const bob = state.sweepHeat > 0.25 ? Math.sin(state.time * 16) * 3 : Math.sin(state.time * 6) * 1.5;
    drawFigure(ctx, p.x - s * 1.7, p.y - s * 0.4, s, TEAMS[active.team].handle, { x: p.x - s * 0.5, y: p.y + s * 0.75 }, bob);
    drawFigure(ctx, p.x + s * 1.7, p.y - s * 0.4, s, TEAMS[active.team].handle, { x: p.x + s * 0.5, y: p.y + s * 0.75 }, -bob);
    if (state.sweepHeat > 0.25) text(ctx, 'SWEEPING! +DISTANCE', p.x, p.y - s * 2.1, 17, '#5cf2c8');
  }
  if (['aim', 'charge', 'menu'].includes(state.phase)) {
    const p = project(layout, 0.55, 0.1);
    drawFigure(ctx, p.x, p.y - p.scale * 0.1, Math.max(20, p.scale * 0.36), TEAMS.you.handle, null, 0);
  }
  ctx.restore();
  drawBanners(ctx, layout, state);
  drawPanel(ctx, layout, state);
  drawOverlay(ctx, layout, state);
}
