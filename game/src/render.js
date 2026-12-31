// Rendering: pseudo-3D sheet (trapezoid narrowing to a big house) under a bright
// aurora curtain that stays visible behind translucent HUD chips, crowd stands,
// floodlights and ad boards, granite stones with shadows and brush trails, lunge-
// pose curlers (slider leg back, broom on the ice ahead of the stone), and a
// quantified HUD — giant end/score chips, numbered decision banner with a live
// shot clock, dominant power gauge and a 4-item shot checklist. Canvas 2D only.

import { SHEET, TEAMS, SHOT_TYPES, RINKS, makeRng, speedLabel } from './config.js';
import { scoreEnd, simulate } from './physics.js';

export function computeLayout(W, H, state) {
  const landscape = W >= H;
  // topY sits low enough that the whole house clears the HUD chips and a band of
  // aurora sky stays visible behind it; the portrait panel is tall enough for the
  // gauge + checklist + mode buttons on the cover.
  const layout = landscape
    ? { W, H, landscape, cx: W * 0.375, topY: H * 0.272, bottomY: H * 0.945, topHalf: W * 0.142, bottomHalf: W * 0.31, panel: { x: W * 0.705, y: H * 0.145, w: W * 0.278, h: H * 0.835 } }
    : { W, H, landscape, cx: W * 0.5, topY: H * 0.205, bottomY: H * 0.705, topHalf: W * 0.315, bottomHalf: W * 0.475, panel: { x: W * 0.03, y: H * 0.718, w: W * 0.94, h: H * 0.27 } };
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
// Shrink-to-fit text so HUD numbers stay giant but never overflow their chip.
function fitText(ctx, str, x, y, maxSize, maxW, colour = '#fff', align = 'center', weight = 800) {
  let size = maxSize;
  ctx.font = `${weight} ${size}px system-ui, 'Segoe UI', Arial, sans-serif`;
  const w = ctx.measureText(str).width;
  if (w > maxW) size = Math.max(10, Math.floor(size * maxW / w));
  text(ctx, str, x, y, size, colour, align, weight);
  return size;
}
const easeOut = (t) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
const easeInOut = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
// Translucent HUD chip: aurora and crowd keep glowing through the numbers.
function chip(ctx, x, y, w, h, fill = 'rgba(5,22,42,0.62)', stroke = 'rgba(140,220,255,0.75)') {
  rr(ctx, x, y, w, h, 12);
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke();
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
  fitText(ctx, label, x + w / 2, y + h / 2, opts.size || 15, w - 10, active ? '#231600' : '#eaf6ff');
  ctx.restore();
  state.buttons.push({ id, x, y, w, h });
}

function drawArena(ctx, layout, state) {
  const { W, H } = layout;
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#020b18'); sky.addColorStop(0.35, '#07263f'); sky.addColorStop(1, '#0e3a5c');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  // Stars (seeded, static), denser and brighter up top.
  const rng = makeRng(state.seed + 11);
  for (let i = 0; i < 220; i++) {
    const y = Math.pow(rng(), 1.6) * H * 0.42;
    ctx.fillStyle = `rgba(255,255,255,${0.35 + rng() * 0.65})`;
    const s = rng() < 0.12 ? 2.6 : 1.6;
    ctx.fillRect(rng() * W, y, s, s);
  }
  // Aurora curtains: three wavy bands with vertical light rays and a glowing
  // lower edge, hanging in the sky band ABOVE the sheet so the HUD chips (drawn
  // translucent, later) never hide them — this is the arena's depth backdrop.
  const horizon = layout.topY + H * 0.02;
  const bands = [
    { top: -0.08, depth: 0.26, hue: '36,255,138', alpha: 0.92, phase: 0.0, speed: 0.10 },
    { top: -0.03, depth: 0.22, hue: '24,232,196', alpha: 0.42, phase: 2.1, speed: 0.07 },
    { top: 0.02, depth: 0.17, hue: '150,120,255', alpha: 0.26, phase: 4.2, speed: 0.05 },
  ];
  for (const band of bands) {
    const edgeY = (x, lift) => H * (band.top + band.depth - lift)
      + Math.sin(x / W * 4.6 + band.phase + state.time * band.speed) * H * 0.028
      + Math.sin(x / W * 11 + band.phase * 2 - state.time * band.speed * 0.7) * H * 0.010
      + (x / W) * H * 0.035;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-8, edgeY(0, band.depth));
    for (let x = 0; x <= W + 16; x += 14) ctx.lineTo(x, edgeY(x, band.depth));
    for (let x = W + 16; x >= -8; x -= 14) ctx.lineTo(x, Math.min(edgeY(x, 0), horizon));
    ctx.closePath(); ctx.clip();
    // Curtain of vertical rays: alpha varies strongly across x so dark sky
    // shows between bright green sheets — a wash would read as fog, not aurora.
    for (let x = 0; x < W; x += 5) {
      const ray = Math.pow(0.5 + 0.5 * Math.sin(x * 0.085 + band.phase * 3
        + Math.sin(x * 0.011 + state.time * 0.22) * 2.6), 1.5);
      ctx.fillStyle = `rgba(${band.hue},${band.alpha * (0.10 + ray * 0.90)})`;
      ctx.fillRect(x, 0, 5, horizon);
    }
    // Fade the curtain into the night at its top and lower edge.
    const fade = ctx.createLinearGradient(0, 0, 0, horizon);
    fade.addColorStop(0, 'rgba(2,11,24,0.88)');
    fade.addColorStop(0.38, 'rgba(2,11,24,0)');
    fade.addColorStop(0.82, 'rgba(2,11,24,0.08)');
    fade.addColorStop(1, 'rgba(2,11,24,0.62)');
    ctx.fillStyle = fade; ctx.fillRect(0, 0, W, horizon);
    ctx.restore();
    // Glowing lower edge of the curtain.
    for (const [lw, a] of [[9, 0.16], [3.5, 0.55]]) {
      ctx.beginPath();
      for (let x = 0; x <= W + 14; x += 14) {
        const y = Math.min(edgeY(x, 0), horizon);
        x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.strokeStyle = `rgba(${band.hue},${a})`; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke();
    }
  }
  // Low mountain ridge silhouetted against the aurora — kept below the bright
  // curtain so the sky, not the ridge, owns the band behind the house.
  const ridgeBase = layout.topY + H * 0.035;
  ctx.fillStyle = '#0d2c46';
  ctx.beginPath(); ctx.moveTo(-6, ridgeBase);
  const peaks = [];
  for (let i = 0; i <= 10; i++) {
    const x = (i / 10) * (W + 12) - 6;
    const y = ridgeBase - (i % 2 ? H * 0.014 : H * 0.034) - ((i * 37) % 7);
    peaks.push([x, y]); ctx.lineTo(x, y);
  }
  ctx.lineTo(W + 6, ridgeBase); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(190,230,255,0.65)'; ctx.lineWidth = 2;
  peaks.forEach(([x, y], i) => {
    if (i % 2) return;
    ctx.beginPath(); ctx.moveTo(x - 9, y + 9); ctx.lineTo(x, y); ctx.lineTo(x + 9, y + 9); ctx.stroke();
  });
  // Crowd stands flanking the house sightline, under the ridge.
  const crowdRng = makeRng(state.seed + 23);
  const crowdColours = ['#ffd166', '#ef476f', '#8ecbff', '#b8e986', '#f4f1de', '#c39bff'];
  const standTop = layout.topY - H * 0.012;
  for (let i = 0; i < 650; i++) {
    const x = crowdRng() * W;
    if (Math.abs(x - layout.cx) < layout.topHalf * 1.08) continue; // keep the house sightline clear
    if (layout.landscape && x > layout.panel.x - 6) continue;
    const y = standTop + crowdRng() * H * 0.052;
    ctx.fillStyle = crowdColours[(crowdRng() * crowdColours.length) | 0];
    ctx.globalAlpha = 0.55 + crowdRng() * 0.45;
    ctx.beginPath(); ctx.arc(x, y, layout.landscape ? 2.5 : 2.9, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Floodlight towers either side of the far end, lamps glowing.
  for (const side of [-1, 1]) {
    const fx = layout.cx + side * (layout.topHalf + (layout.landscape ? 52 : 30));
    if (fx < 16 || fx > W - 16 || (layout.landscape && fx > layout.panel.x - 20)) continue;
    const fy = layout.topY - H * (layout.landscape ? 0.030 : 0.052);
    ctx.strokeStyle = 'rgba(180,215,245,0.9)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(fx, layout.topY + H * 0.07); ctx.lineTo(fx, fy + 8); ctx.stroke();
    const glow = ctx.createRadialGradient(fx, fy, 2, fx, fy, 52);
    glow.addColorStop(0, 'rgba(255,246,200,0.9)'); glow.addColorStop(1, 'rgba(255,246,200,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(fx, fy, 52, 0, 7); ctx.fill();
    rr(ctx, fx - 17, fy - 9, 34, 17, 3); ctx.fillStyle = '#2a4a6a'; ctx.fill();
    ctx.strokeStyle = 'rgba(200,230,255,0.8)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#fff8d6';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(fx - 11 + i * 7.5, fy, 3.1, 0, 7); ctx.fill(); }
  }
  // Ad boards flanking the far end (landscape) or running vertically down the
  // sheet margins (portrait, where the margins are too narrow for wide boards).
  const boards = [['AURORA ICE', '#0e5a8a'], ['SWEEP HARD!', '#a31621']];
  if (layout.landscape) {
    boards.forEach(([label, colour], i) => {
      const bw = W * 0.135;
      const bx = i === 0 ? layout.cx - layout.topHalf - bw - 12 : layout.cx + layout.topHalf + 12;
      const by = layout.topY + H * 0.085;
      if (bx < 4 || bx + bw > layout.panel.x - 6) return;
      rr(ctx, bx, by, bw, H * 0.052, 5); ctx.fillStyle = colour; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.stroke();
      fitText(ctx, label, bx + bw / 2, by + H * 0.026, 18, bw - 10, '#fff');
    });
  } else {
    boards.forEach(([label, colour], i) => {
      const bx = i === 0 ? 5 : W - 37;
      const by = H * 0.335, bh = H * 0.20;
      rr(ctx, bx, by, 32, bh, 6); ctx.fillStyle = colour; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.stroke();
      ctx.save();
      ctx.translate(bx + 16, by + bh / 2); ctx.rotate(-Math.PI / 2);
      fitText(ctx, label, 0, 0, 17, bh - 14, '#fff');
      ctx.restore();
    });
  }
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
  // Aurora light reflected in the ice: soft green/teal streaks down the sheet.
  for (const [yy, colour] of [[36, 'rgba(64,255,170,0.13)'], [27, 'rgba(45,225,205,0.10)'], [16, 'rgba(64,255,170,0.08)'], [7, 'rgba(150,120,255,0.07)']]) {
    ctx.beginPath();
    for (let x = -SHEET.halfWidth; x <= SHEET.halfWidth + 0.01; x += 0.3) {
      const p = project(layout, x, yy + Math.sin(x * 1.7 + yy) * 0.8);
      x === -SHEET.halfWidth ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y);
    }
    for (let x = SHEET.halfWidth; x >= -SHEET.halfWidth - 0.01; x -= 0.3) {
      const p = project(layout, x, yy - 2.6 + Math.sin(x * 1.7 + yy) * 0.8);
      ctx.lineTo(p.x, p.y);
    }
    ctx.closePath(); ctx.fillStyle = colour; ctx.fill();
  }
  // Centre line + hog line + tee line.
  const line = (x1, y1, x2, y2, colour, w) => {
    const a = project(layout, x1, y1), b = project(layout, x2, y2);
    ctx.strokeStyle = colour; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  };
  line(0, -1, 0, SHEET.length, 'rgba(30,90,160,0.35)', 2);
  // Lane guides + distance markers so the long sheet reads as measured ice.
  for (const lx of [-1.2, 1.2]) {
    ctx.save(); ctx.setLineDash([7, 9]);
    line(lx, 0, lx, SHEET.length, 'rgba(30,90,160,0.22)', 1.5);
    ctx.restore();
  }
  for (const d of [10, 20]) {
    const mp = project(layout, -SHEET.halfWidth + 0.18, d);
    text(ctx, `${d}m`, mp.x + 14, mp.y, 11, 'rgba(30,90,160,0.65)', 'left', 700);
  }
  line(-SHEET.halfWidth, SHEET.hogY, SHEET.halfWidth, SHEET.hogY, 'rgba(220,40,40,0.75)', 4);
  const hog = project(layout, -1.5, SHEET.hogY);
  text(ctx, 'HOG', hog.x, hog.y - 10, 11, 'rgba(180,30,30,0.9)');
  line(-SHEET.halfWidth, SHEET.houseY, SHEET.halfWidth, SHEET.houseY, 'rgba(30,90,160,0.5)', 2);
  // The house: 12ft blue, 8ft white, 4ft red, button — big and unmistakable,
  // with a soft floodlight glow so it reads as the subject of the scene.
  const c = project(layout, 0, SHEET.houseY);
  const glow = ctx.createRadialGradient(c.x, c.y, 4, c.x, c.y, SHEET.houseR * c.scale * 1.45);
  glow.addColorStop(0, 'rgba(255,250,220,0.35)'); glow.addColorStop(1, 'rgba(255,250,220,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.ellipse(c.x, c.y, SHEET.houseR * c.scale * 1.45, SHEET.houseR * c.scale * 0.72, 0, 0, 7); ctx.fill();
  const ring = (r, colour) => {
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, r * c.scale, r * c.scale * 0.40, 0, 0, 7);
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
  // Drawn 30% oversize vs physics so red-vs-yellow handles read at phone size.
  const r = Math.max(7, SHEET.stoneR * p.scale * 1.3);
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
  // Team-colour rim so the two sides separate at a glance, then the handle.
  ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 0.97, r * 0.79, 0, 0, 7);
  ctx.strokeStyle = team.handle; ctx.lineWidth = Math.max(2, r * 0.13); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(p.x, p.y - r * 0.16, r * 0.60, r * 0.36, 0, 0, 7);
  ctx.fillStyle = team.handle; ctx.fill();
  ctx.strokeStyle = team.dark; ctx.lineWidth = 1.5; ctx.stroke();
  rr(ctx, p.x - r * 0.50, p.y - r * 0.36, r * 1.0, r * 0.24, r * 0.12);
  ctx.fillStyle = team.handle; ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.ellipse(p.x - r * 0.38, p.y - r * 0.42, r * 0.22, r * 0.12, -0.6, 0, 7); ctx.fill();
}

// Curler silhouette in profile: torso leaning into the shot, front knee bent,
// slider leg stretched long behind with toe pointed, both arms driving the
// broom whose brush head sits on the ice ahead of the stone. `y` is the ice
// line under the feet, `s` the figure scale (full height ≈ 2.1·s), `dir` the
// facing (+1 right / −1 left). pose 'stand' is the skip calling the shot.
function drawFigure(ctx, x, y, s, colour, broomTo, bob = 0, opts = {}) {
  const dir = opts.dir || 1;
  const stand = opts.pose === 'stand';
  const lean = (opts.lean ?? (stand ? 0.06 : 0.5)) * s;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.scale(dir, 1);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // Contact shadow on the ice.
  ctx.beginPath(); ctx.ellipse(0, s * 0.05, s * 1.05, s * 0.16, 0, 0, 7);
  ctx.fillStyle = 'rgba(20,50,90,0.35)'; ctx.fill();
  const hip = { x: 0, y: -s * 0.98 };
  const shoulder = { x: lean, y: -s * 1.58 };
  const limb = (pts, width, style) => {
    ctx.strokeStyle = style; ctx.lineWidth = width;
    ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke();
  };
  if (stand) {
    limb([hip, { x: -s * 0.22, y: -s * 0.5 }, { x: -s * 0.26, y: -s * 0.04 }], s * 0.30, '#16283f');
    limb([hip, { x: s * 0.24, y: -s * 0.5 }, { x: s * 0.30, y: -s * 0.04 }], s * 0.30, '#1d3552');
  } else {
    // Slider leg stretched long behind, toe pointed; front leg bent under load.
    limb([hip, { x: -s * 0.58, y: -s * 0.58 }, { x: -s * 1.18, y: -s * 0.10 }], s * 0.30, '#16283f');
    limb([hip, { x: s * 0.46, y: -s * 0.64 }, { x: s * 0.40, y: -s * 0.05 }], s * 0.32, '#1d3552');
  }
  // Shoes: white slider sole on the back foot, dark gripper on the front.
  const shoe = (fx, fy, style) => {
    ctx.fillStyle = style;
    rr(ctx, fx - s * 0.16, fy - s * 0.10, s * 0.42, s * 0.13, s * 0.06); ctx.fill();
  };
  if (stand) { shoe(-s * 0.26, 0, '#e8f2fa'); shoe(s * 0.30, 0, '#22364e'); }
  else { shoe(-s * 1.24, -s * 0.04, '#e8f2fa'); shoe(s * 0.40, 0, '#22364e'); }
  // Torso: dark outline pass, then team jacket leaning over the broom.
  limb([hip, shoulder], s * 0.64, '#10233a');
  limb([hip, shoulder], s * 0.52, colour);
  limb([{ x: hip.x + lean * 0.35, y: -s * 1.22 }, { x: hip.x + lean * 0.55, y: -s * 1.34 }], s * 0.54, 'rgba(255,255,255,0.85)');
  // Broom: shaft from the hands down to the brush head on the ice.
  const brush = broomTo
    ? { x: dir * (broomTo.x - x), y: broomTo.y - y - bob }
    : { x: s * (stand ? 0.62 : 1.38), y: -s * 0.04 };
  const grip = { x: brush.x + (shoulder.x - brush.x) * 0.62, y: brush.y + (shoulder.y - brush.y) * 0.62 };
  limb([grip, brush], s * 0.10, '#8a5a2b');
  ctx.save();
  ctx.translate(brush.x, brush.y); ctx.rotate(stand ? 0 : -0.10);
  ctx.fillStyle = '#ffb020';
  rr(ctx, -s * 0.34, -s * 0.13, s * 0.68, s * 0.15, s * 0.05); ctx.fill();
  ctx.strokeStyle = '#c47f10'; ctx.lineWidth = Math.max(1.5, s * 0.045);
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath(); ctx.moveTo(i * s * 0.09, s * 0.02); ctx.lineTo(i * s * 0.10, s * 0.10); ctx.stroke();
  }
  ctx.restore();
  // Both arms driving down the shaft.
  limb([shoulder, { x: shoulder.x + s * 0.30, y: -s * 1.18 }, grip], s * 0.20, colour);
  limb([{ x: shoulder.x - s * 0.06, y: shoulder.y + s * 0.10 },
    { x: shoulder.x + s * 0.16, y: -s * 1.06 },
    { x: brush.x + (shoulder.x - brush.x) * 0.42, y: brush.y + (shoulder.y - brush.y) * 0.42 }], s * 0.18, colour);
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath(); ctx.arc(grip.x, grip.y, s * 0.11, 0, 7); ctx.fill();
  // Head in profile with toque, eyes on the house.
  const head = { x: shoulder.x + s * 0.22, y: shoulder.y - s * 0.30 };
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath(); ctx.arc(head.x, head.y, s * 0.30, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(head.x + s * 0.28, head.y + s * 0.05, s * 0.10, 0, 7); ctx.fill(); // nose
  ctx.fillStyle = colour;
  ctx.beginPath(); ctx.arc(head.x - s * 0.02, head.y - s * 0.08, s * 0.315, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  rr(ctx, head.x - s * 0.34, head.y - s * 0.16, s * 0.72, s * 0.13, s * 0.06); ctx.fill(); // toque brim
  ctx.fillStyle = '#10233a';
  ctx.beginPath(); ctx.arc(head.x + s * 0.16, head.y + s * 0.02, Math.max(1.6, s * 0.045), 0, 7); ctx.fill();
  ctx.restore();
}

function drawAimPreview(ctx, layout, state) {
  // Player preview while aiming/charging/on the cover; the CPU's called line
  // while it thinks, so the AI turn is motion and information, never a freeze.
  const ai = state.phase === 'aiThink' && state.aiAim;
  if (!ai && !['aim', 'charge', 'menu'].includes(state.phase)) return;
  const plan = ai ? state.aiAim : state;
  const team = ai ? 'cpu' : 'you';
  const { path, shot } = simulate(state.stones, team, plan.aimX, plan.power, plan.curl);
  const accent = ai ? '#f5b921' : '#ffb020';
  ctx.save();
  // Glowing dotted curl line, dots swelling as they near the house.
  path.forEach((pt, i) => {
    if (i === 0) return;
    const p = project(layout, pt.x, pt.y);
    const r = Math.min(6.5, Math.max(3, p.scale * 0.055));
    ctx.beginPath(); ctx.arc(p.x, p.y, r * 1.65, 0, 7);
    ctx.fillStyle = ai ? 'rgba(245,185,33,0.16)' : 'rgba(255,176,32,0.18)'; ctx.fill();
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7);
    ctx.fillStyle = i % 2 ? accent : '#ffffff';
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,50,0,0.55)'; ctx.lineWidth = 1; ctx.stroke();
  });
  if (!shot.removed) { // predicted resting spot: pulsing ring + X on the pin line
    const p = project(layout, shot.x, shot.y);
    const r = Math.max(11, SHEET.stoneR * p.scale * 1.45) + Math.sin(state.time * 5) * 2;
    ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.62, 0, 0, 7);
    ctx.strokeStyle = accent; ctx.lineWidth = 3.5; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p.x - r * 0.55, p.y - r * 0.34); ctx.lineTo(p.x + r * 0.55, p.y + r * 0.34);
    ctx.moveTo(p.x + r * 0.55, p.y - r * 0.34); ctx.lineTo(p.x - r * 0.55, p.y + r * 0.34);
    ctx.stroke();
  }
  // Broom target marker at the aim point on the house.
  const aim = project(layout, plan.aimX, SHEET.houseY);
  ctx.strokeStyle = ai ? '#f5b921' : '#e63b2e'; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.arc(aim.x, aim.y, 14, 0, 7); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(aim.x - 21, aim.y); ctx.lineTo(aim.x + 21, aim.y);
  ctx.moveTo(aim.x, aim.y - 21); ctx.lineTo(aim.x, aim.y + 21);
  ctx.stroke();
  ctx.restore();
}

// Tag on the stone that is currently counting closest: who holds the house and
// by how much, with a leader line — the quantified stakes, on the subject.
function drawShotStoneTag(ctx, layout, state) {
  if (!['aim', 'charge', 'menu', 'aiThink'].includes(state.phase)) return;
  const inHouse = state.stones.filter((s) => !s.removed
    && Math.hypot(s.x, s.y - SHEET.houseY) <= SHEET.houseR + SHEET.stoneR);
  if (!inHouse.length) return;
  const best = inHouse.sort((a, b) => Math.hypot(a.x, a.y - SHEET.houseY) - Math.hypot(b.x, b.y - SHEET.houseY))[0];
  const d = Math.hypot(best.x, best.y - SHEET.houseY);
  const p = project(layout, best.x, best.y);
  const label = `${best.team === 'you' ? 'YOU' : 'CPU'} SHOT · ${d.toFixed(1)}m`;
  const tw = Math.max(96, label.length * 8.6);
  // Portrait: tag floats beside the house. Landscape: below it, clear of the
  // decision banner and ad boards.
  const tx = layout.landscape
    ? Math.max(6, Math.min(layout.panel.x - tw - 10, p.x + 24))
    : Math.max(6, Math.min(layout.W - tw - 6, p.x + (best.x < 0 ? -tw - 26 : 26)));
  const ty = layout.landscape ? p.y + 34 : Math.max(layout.topY - 6, p.y - 52);
  ctx.save();
  ctx.strokeStyle = TEAMS[best.team].handle; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(p.x, p.y + (layout.landscape ? 8 : -8));
  ctx.lineTo(tx + tw / 2, layout.landscape ? ty : ty + 26); ctx.stroke();
  chip(ctx, tx, ty, tw, 27, 'rgba(5,22,42,0.88)', TEAMS[best.team].handle);
  fitText(ctx, label, tx + tw / 2, ty + 14, 15, tw - 10, '#ffffff');
  ctx.restore();
}

function drawBanners(ctx, layout, state) {
  const { W, H } = layout;
  // Eased entrance on every phase change — no hard cuts, no frozen frames.
  const enter = easeOut((state.phaseT || 0) / 0.4);
  ctx.save();
  ctx.globalAlpha = 0.35 + 0.65 * enter;
  ctx.translate(0, -(1 - enter) * 10);
  const m = 8;
  const chipH = Math.max(38, Math.min(56, H * 0.075));
  const endW = layout.landscape ? Math.min(230, W * 0.24) : W * 0.36;
  const hammerName = state.hammer === 'you' ? 'YOU' : 'CPU';
  // Giant END chip (extra end is labelled, never an impossible END 11/10).
  chip(ctx, m, m, endW, chipH);
  const endLabel = state.mode === 'practice' ? 'PRACTICE'
    : state.end > 10 ? 'EXTRA END' : `END ${state.end}/10`;
  fitText(ctx, endLabel, m + endW / 2, m + chipH * 0.36, chipH * 0.52, endW - 14, '#ffffff');
  fitText(ctx, state.mode === 'practice' ? `STONE ${state.practice.stoneNo}/10` : `🔨 HAMMER: ${hammerName}`,
    m + endW / 2, m + chipH * 0.78, chipH * 0.30, endW - 12, '#ffb020');
  // Giant score chip with team-colour stone dots and the counting situation.
  const scoreX = m + endW + 8, scoreW = W - scoreX - m;
  chip(ctx, scoreX, m, scoreW, chipH);
  const counting = scoreEnd(state.stones);
  const scoreLabel = state.mode === 'practice'
    ? `${state.practice.points} PTS`
    : `YOU ${state.score.you} — ${state.score.cpu} CPU`;
  fitText(ctx, scoreLabel, scoreX + scoreW / 2, m + chipH * 0.36, chipH * 0.54, scoreW - 54, '#ffffff');
  ctx.beginPath(); ctx.arc(scoreX + 17, m + chipH * 0.36, 8, 0, 7); ctx.fillStyle = TEAMS.you.handle; ctx.fill();
  ctx.beginPath(); ctx.arc(scoreX + scoreW - 17, m + chipH * 0.36, 8, 0, 7); ctx.fillStyle = TEAMS.cpu.handle; ctx.fill();
  const sub = state.mode === 'practice' ? '10 PTS ON THE PIN'
    : counting.team ? `COUNTING: ${counting.team === 'you' ? 'YOU' : 'CPU'} ×${counting.points} · vs ${state.rink.name}`
      : `HOUSE EMPTY · vs ${state.rink.name}`;
  fitText(ctx, sub, scoreX + scoreW / 2, m + chipH * 0.79, chipH * 0.29, scoreW - 16,
    counting.team === 'you' ? '#7dff9a' : '#ffd166');
  // Numbered decision banner: shot-number badge + quantified call + shot clock.
  const dy = m + chipH + 6;
  const dh = Math.max(32, Math.min(44, H * 0.06));
  const dw = layout.landscape ? layout.panel.x - m - 8 : W - m * 2;
  chip(ctx, m, dy, dw, dh, 'rgba(163,22,33,0.92)', '#ffb3ab');
  const numMatch = state.decision.match(/(?:SHOT|STONE) (\d+)\/(\d+)/);
  const showClock = ['menu', 'aim', 'charge', 'aiThink'].includes(state.phase);
  let textX = m + 12, textW = dw - 24 - (showClock ? 84 : 0);
  if (numMatch) {
    const br = dh * 0.40, bx = m + 8 + br, by = dy + dh / 2;
    ctx.beginPath(); ctx.arc(bx, by, br, 0, 7);
    ctx.fillStyle = '#ffb020'; ctx.fill();
    ctx.strokeStyle = '#fff3c4'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, numMatch[1], bx, by - dh * 0.10, dh * 0.42, '#231600');
    text(ctx, `/${numMatch[2]}`, bx, by + dh * 0.24, dh * 0.24, '#5c3d00');
    textX = bx + br + 10; textW = dw - (textX - m) - (showClock ? 84 : 12);
  }
  fitText(ctx, state.decision, textX + textW / 2, dy + dh / 2, dh * 0.52, textW, '#fff7e6');
  if (!showClock) { ctx.restore(); return; }
  // Live 30-second shot clock (real: expiry in aim throws the called shot).
  const clock = Math.max(0, Math.ceil(state.shotClock ?? 30));
  const clockLabel = `⏱ 0:${String(clock).padStart(2, '0')}`;
  const urgent = clock <= 10 && ['aim', 'charge'].includes(state.phase);
  chip(ctx, m + dw - 76, dy + 4, 68, dh - 8,
    urgent && Math.sin(state.time * 8) > 0 ? 'rgba(255,60,40,0.95)' : 'rgba(5,22,42,0.88)',
    urgent ? '#ffd166' : 'rgba(140,220,255,0.8)');
  fitText(ctx, clockLabel, m + dw - 42, dy + dh / 2, dh * 0.44, 62, '#ffffff');
  ctx.restore();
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

// 4-item quantified shot checklist: aim / power / curl / sweep, each ticked
// when set — readable in two seconds at phone width.
function drawChecklist(ctx, x, y, w, state) {
  const ai = state.phase === 'aiThink' && state.aiAim;
  const plan = ai ? state.aiAim : state;
  const sweepVal = state.phase === 'slide' ? `${Math.round(state.sweepHeat * 100)}%` : 'READY';
  const items = [
    ['AIM', `${plan.aimX >= 0 ? '+' : ''}${plan.aimX.toFixed(2)}m`, true],
    ['POWER', `${plan.power.toFixed(0)}%`, true],
    ['CURL', plan.curl === 0 ? 'STRAIGHT' : `${plan.curl > 0 ? '↷' : '↶'} ${Math.abs(plan.curl)}`, true],
    ['SWEEP', sweepVal, state.phase === 'slide' ? state.sweepHeat > 0.25 : true],
  ];
  const cols = w >= 190 ? 4 : 2;
  const rows = Math.ceil(items.length / cols);
  const cw = (w - (cols - 1) * 6) / cols, ch = 34;
  items.forEach(([label, value, done], i) => {
    const cxp = x + (i % cols) * (cw + 6), cyp = y + Math.floor(i / cols) * (ch + 6);
    chip(ctx, cxp, cyp, cw, ch, done ? 'rgba(10,60,44,0.85)' : 'rgba(5,22,42,0.8)',
      done ? 'rgba(92,242,200,0.8)' : 'rgba(140,200,255,0.5)');
    if (cw < 66) { // narrow landscape panel: centred two-line chip
      fitText(ctx, `${done ? '✓' : i + 1} ${label}`, cxp + cw / 2, cyp + 11, 11, cw - 6, '#bfe3ff');
      fitText(ctx, value, cxp + cw / 2, cyp + 24, 13.5, cw - 6, '#ffffff');
      return;
    }
    ctx.beginPath(); ctx.arc(cxp + 13, cyp + ch / 2, 9, 0, 7);
    ctx.fillStyle = done ? '#5cf2c8' : 'rgba(255,255,255,0.25)'; ctx.fill();
    text(ctx, done ? '✓' : `${i + 1}`, cxp + 13, cyp + ch / 2, 12, '#04231a');
    fitText(ctx, `${i + 1} ${label}`, cxp + 26, cyp + 11, 11.5, cw - 30, '#bfe3ff', 'left');
    fitText(ctx, value, cxp + 26, cyp + 24, 14, cw - 30, '#ffffff', 'left');
  });
  return rows * ch + (rows - 1) * 6;
}

// Dominant power gauge: segmented bar, DRAW-weight marker, giant percent.
function drawPowerGauge(ctx, x, y, w, state) {
  const ai = state.phase === 'aiThink' && state.aiAim;
  const power = ai ? state.aiAim.power : state.power;
  text(ctx, ai ? 'CPU POWER' : (w < 380 ? 'POWER' : 'POWER — hold SPACE / mouse / button'), x, y + 8, 13, '#bfe3ff', 'left');
  fitText(ctx, `${power.toFixed(0)}% · ${speedLabel(power)}`, x + w, y + 8, 17, w * 0.42, '#ffffff', 'right');
  const by = y + 20, bh = 26;
  rr(ctx, x, by, w, bh, bh / 2); ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, '#5cf2c8'); grad.addColorStop(0.54, '#ffb020'); grad.addColorStop(0.86, '#ff5c39'); grad.addColorStop(1, '#e63b2e');
  rr(ctx, x, by, Math.max(bh, w * Math.min(1, power / 100)), bh, bh / 2);
  ctx.fillStyle = grad; ctx.fill();
  ctx.strokeStyle = 'rgba(160,210,255,0.55)'; ctx.lineWidth = 1;
  rr(ctx, x, by, w, bh, bh / 2); ctx.stroke();
  // Segment ticks every 10% + the draw-weight marker at 54%.
  ctx.strokeStyle = 'rgba(4,20,38,0.45)'; ctx.lineWidth = 2;
  for (let i = 1; i < 10; i++) {
    ctx.beginPath(); ctx.moveTo(x + w * i / 10, by + 3); ctx.lineTo(x + w * i / 10, by + bh - 3); ctx.stroke();
  }
  const drawX = x + w * 0.54;
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(drawX, by - 4); ctx.lineTo(drawX, by + bh + 4); ctx.stroke();
  text(ctx, w < 270 ? 'DRAW' : 'DRAW 54%', drawX, by + bh + 11, 11, '#7dff9a');
  text(ctx, w < 270 ? 'TAKEOUT' : 'TAKEOUT 86%', x + w * 0.86, by + bh + 11, 11, '#ff9d8a');
  return bh + 48;
}

function drawPanel(ctx, layout, state) {
  const p = layout.panel;
  rr(ctx, p.x, p.y, p.w, p.h, 16);
  ctx.fillStyle = 'rgba(6,26,48,0.90)'; ctx.fill();
  ctx.strokeStyle = 'rgba(140,200,255,0.55)'; ctx.lineWidth = 1.5; ctx.stroke();
  const x = p.x + 16, w = p.w - 32;
  let y = p.y + 16;

  if (state.phase === 'menu') {
    // Cover panel = the decision moment, quantified: thesis title, honest
    // content scale, dominant power gauge, shot checklist, then mode buttons.
    if (!layout.landscape) {
      fitText(ctx, 'AURORA ICE — SWEEP THE DRAW HOME', p.x + p.w / 2, y + 4, 21, w, '#ffffff');
      y += 20;
      chip(ctx, x, y, w, 25, 'rgba(90,55,0,0.55)', 'rgba(255,176,32,0.85)');
      fitText(ctx, '10 ENDS · 16 SHOTS/END · 8 RINKS · 4 SHOT TYPES · 3 MODES',
        p.x + p.w / 2, y + 13, 13.5, w - 12, '#ffb020');
      y += 31;
      y += drawPowerGauge(ctx, x, y, w, state) - 4;
      y += drawChecklist(ctx, x, y, w, state) + 8;
      const bw = (w - 16) / 3;
      button(ctx, state, 'quick', x, y, bw, 46, '▶ QUICK', { colour: '#a31621', size: 15 });
      button(ctx, state, 'tourney', x + bw + 8, y, bw, 46, '🏆 TOURNEY', { size: 15 });
      button(ctx, state, 'practice', x + (bw + 8) * 2, y, bw, 46, '◎ PRACTICE', { size: 15 });
      return;
    }
    const u = Math.max(0.55, Math.min(1, layout.H / 720));
    fitText(ctx, 'AURORA ICE', p.x + p.w / 2, y + 16 * u, 40 * u, w, '#ffffff');
    fitText(ctx, 'SWEEP THE DRAW HOME', p.x + p.w / 2, y + 44 * u, 16 * u + 3, w, '#5cf2c8');
    y += 58 * u + 6;
    chip(ctx, x, y, w, 40, 'rgba(90,55,0,0.55)', 'rgba(255,176,32,0.85)');
    fitText(ctx, '10 ENDS · 16 SHOTS/END', p.x + p.w / 2, y + 12, 14, w - 12, '#ffb020');
    fitText(ctx, '8 RINKS · 4 SHOT TYPES · 3 MODES', p.x + p.w / 2, y + 29, 14, w - 12, '#ffb020');
    y += 48;
    y += drawPowerGauge(ctx, x, y, w, state) - 4;
    y += drawChecklist(ctx, x, y, w, state) + 10;
    const bw = (w - 16) / 3, bh = Math.max(46, 58 * u);
    button(ctx, state, 'quick', x, y, bw, bh, '▶ QUICK', { colour: '#a31621', size: 14 });
    button(ctx, state, 'tourney', x + bw + 8, y, bw, bh, '🏆 TOURNEY', { size: 14 });
    button(ctx, state, 'practice', x + (bw + 8) * 2, y, bw, bh, '◎ PRACTICE', { size: 14 });
    y += bh + 14;
    if (p.y + p.h - y <= 120 && p.y + p.h - y > 26) {
      fitText(ctx, 'Drag to aim · hold POWER · tap to SWEEP', p.x + p.w / 2, y, 12.5, w, '#cfe9ff', 'center', 600);
    }
    // Roomy panels also carry the end-by-end scoreboard + controls.
    if (p.y + p.h - y > 120) {
      text(ctx, 'SCOREBOARD — END BY END', p.x + p.w / 2, y, 13, '#8ecbff');
      scoreboard(ctx, layout, state, p.x + p.w / 2, y + 22, w - 8);
      y += 112;
      const lines = ['Aim: mouse / drag / ← → · Curl: Q / E', 'Hold SPACE: charge · release: throw', 'Tap SPACE while sliding: SWEEP!', 'Closest stone scores. Hammer throws last.'];
      lines.forEach((l, i) => fitText(ctx, l, p.x + p.w / 2, y + i * 21, 14, w, '#cfe9ff', 'center', 600));
    }
    return;
  }

  if (layout.landscape) {
    // u scales the stack so a short landscape phone (844×390) still fits every
    // control inside the panel; at desktop height u = 1.
    const u = Math.max(0.52, Math.min(1, layout.H / 720));
    const counting = scoreEnd(state.stones);
    // Rink name here; counting already rides in the score chip sub-line, so a
    // narrow panel never has to cram both onto one row.
    fitText(ctx, state.mode === 'practice' ? 'RING TARGETS' : `vs ${state.rink.name}`, x, y + 6, 15,
      w >= 300 ? w * 0.56 : w, '#8ecbff', 'left');
    if (w >= 300) {
      fitText(ctx, counting.team ? `COUNTING ${counting.team === 'you' ? 'YOU' : 'CPU'} ×${counting.points}` : 'HOUSE EMPTY',
        x + w, y + 6, 13, w * 0.42, counting.team === 'you' ? '#7dff9a' : '#ffd166', 'right');
    }
    y += 20;
    y += drawChecklist(ctx, x, y, w, state) + 8 * u;
    // Shot type presets, 2x2.
    const bw = (w - 10) / 2, sh = 50 * u;
    SHOT_TYPES.forEach((s, i) => {
      const bx = x + (i % 2) * (bw + 10), by = y + Math.floor(i / 2) * (sh + 8 * u);
      button(ctx, state, `shot:${s.id}`, bx, by, bw, sh, s.name, { active: state.shotType === s.id, size: Math.max(12, 17 * u) });
      if (u > 0.7) text(ctx, s.blurb, bx + bw / 2, by + sh - 10, 10.5, state.shotType === s.id ? '#5c3d00' : '#9fc8ea', 'center', 600);
    });
    y += sh * 2 + 16 * u;
    y += drawPowerGauge(ctx, x, y, w, state);
    // Curl dial: -2..2 handle.
    text(ctx, 'CURL (handle)', x, y, 13, '#bfe3ff', 'left');
    text(ctx, state.curl === 0 ? 'STRAIGHT' : `${state.curl > 0 ? '↷ RIGHT' : '↶ LEFT'} ${Math.abs(state.curl)}`, x + w, y, 14, '#fff', 'right');
    const chh = 40 * u;
    button(ctx, state, 'curl-', x, y + 10, 52, chh, '◀', { size: 18 });
    button(ctx, state, 'curl+', x + w - 52, y + 10, 52, chh, '▶', { size: 18 });
    for (let i = -2; i <= 2; i++) {
      const cxp = x + w / 2 + i * Math.min(34, w / 9);
      ctx.beginPath(); ctx.arc(cxp, y + 10 + chh / 2, i === state.curl ? 12 : 7.5, 0, 7);
      ctx.fillStyle = i === state.curl ? '#ffb020' : 'rgba(255,255,255,0.25)'; ctx.fill();
    }
    y += chh + 24 * u;
    meter(ctx, x, y + 12, w, 20, state.sweepHeat, '#5cf2c8', w < 270 ? 'SWEEP METER' : 'SWEEP METER — tap SPACE / click', `${Math.round(state.sweepHeat * 100)}%`);
    y += 52 * u;
    const bigH = 60 * u;
    if (state.phase === 'slide' && state.activeTeam === 'you') {
      const pulse = 1 + Math.sin(state.time * 10) * 0.03;
      button(ctx, state, 'sweep', x, y, w, bigH * pulse, '🧹 SWEEP! SWEEP!', { colour: '#0e7a5f', size: Math.max(15, 24 * u) });
    } else {
      button(ctx, state, 'power', x, y, w, bigH, state.phase === 'charge' ? 'RELEASE TO THROW!' : 'HOLD: CHARGE POWER', { colour: '#a31621', size: Math.max(13, 19 * u) });
    }
    y += bigH + 12 * u;
    button(ctx, state, 'mute', x, y, (w - 10) / 2, 38 * u, state.muted ? '🔇 SOUND OFF' : '🔊 SOUND ON', { size: 13 });
    button(ctx, state, 'menu', x + (w + 10) / 2, y, (w - 10) / 2, 38 * u, '☰ MENU', { size: 13 });
  } else {
    // Portrait: checklist, shot types, dominant gauge, thumb row. Counting and
    // opponent already ride in the score chip, so the panel stays decision-only.
    y -= 6;
    y += drawChecklist(ctx, x, y, w, state) + 8;
    const bw = (w - 18) / 4;
    SHOT_TYPES.forEach((s, i) => button(ctx, state, `shot:${s.id}`, x + i * (bw + 6), y, bw, 40, s.name, { active: state.shotType === s.id, size: 13 }));
    y += 48;
    y += drawPowerGauge(ctx, x, y, w, state) - 2;
    button(ctx, state, 'curl-', x, y, w * 0.16, 46, '◀ CURL', { size: 13 });
    button(ctx, state, 'power', x + w * 0.18, y, w * 0.46, 46,
      state.phase === 'slide' ? '🧹 SWEEP!' : 'HOLD: POWER', { colour: state.phase === 'slide' ? '#0e7a5f' : '#a31621', size: 16 });
    button(ctx, state, 'curl+', x + w * 0.66, y, w * 0.16, 46, 'CURL ▶', { size: 13 });
    button(ctx, state, 'mute', x + w * 0.84, y, w * 0.16, 46, state.muted ? '🔇' : '🔊', { size: 16 });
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
  // Sweepers in lunge pose beside the sliding stone, brushes working the ice
  // AHEAD of it with an eased side-to-side stroke — motion never freezes.
  const active = state.stones.find((s) => s.id === state.activeId && !s.removed);
  if (state.phase === 'slide' && active) {
    const p = project(layout, active.x, active.y);
    const s = Math.max(16, p.scale * 0.40);
    const stroke = Math.sin(state.time * (state.sweepHeat > 0.25 ? 13 : 6));
    const bob = stroke * s * 0.045;
    const brushY = p.y - s * 0.55;
    drawFigure(ctx, p.x - s * 1.85, p.y + s * 0.55, s, TEAMS[active.team].handle,
      { x: p.x - s * 0.45 + stroke * s * 0.22, y: brushY }, bob, { dir: 1 });
    drawFigure(ctx, p.x + s * 1.85, p.y + s * 0.55, s, TEAMS[active.team].handle,
      { x: p.x + s * 0.45 - stroke * s * 0.22, y: brushY }, -bob, { dir: -1 });
    if (state.sweepHeat > 0.25) {
      chip(ctx, p.x - 92, p.y - s * 2.55, 184, 30, 'rgba(4,50,38,0.88)', 'rgba(92,242,200,0.9)');
      fitText(ctx, 'SWEEPING! +DISTANCE', p.x, p.y - s * 2.55 + 15, 16, 172, '#5cf2c8');
    }
  }
  // Thrower at the hack while aiming / on the cover: big foreground lunge,
  // slider leg stretched back, broom planted ahead of the stone. The opposing
  // skip stands at the house calling the line. Breathing bob keeps it alive.
  if (['aim', 'charge', 'menu'].includes(state.phase)) {
    const p = project(layout, 0.62, 0.1);
    const s = Math.min(layout.landscape ? 37 : 40, Math.max(26, p.scale * 0.44));
    const bob = Math.sin(state.time * 2.2) * s * 0.02;
    const stoneP = project(layout, 0, 0.6);
    drawFigure(ctx, p.x, Math.min(p.y + s * 0.35, layout.bottomY - 2), s, TEAMS.you.handle,
      { x: stoneP.x - s * 0.55, y: stoneP.y - s * 0.85 }, bob, { dir: -1, lean: 0.42 });
    const skip = project(layout, -2.00, 33.8);
    drawFigure(ctx, skip.x, skip.y + skip.scale * 0.22, Math.max(16, skip.scale * 0.44),
      TEAMS.cpu.handle, null, Math.sin(state.time * 1.8 + 1) * 1.2, { dir: 1, pose: 'stand' });
  }
  // CPU thrower slides into the hack with easing while it thinks, broom tapping
  // the ice — the AI turn reads as a delivery winding up, not a freeze frame.
  if (state.phase === 'aiThink') {
    const enter = easeInOut((state.phaseT || 0) / 1.05);
    const p = project(layout, 0.62 + (1 - enter) * 1.5, 0.1);
    const s = Math.min(layout.landscape ? 37 : 40, Math.max(26, p.scale * 0.44));
    const stoneP = project(layout, 0, 0.6);
    const tap = Math.abs(Math.sin(state.time * 5)) * s * 0.10;
    drawFigure(ctx, p.x, Math.min(p.y + s * 0.35, layout.bottomY - 2), s, TEAMS.cpu.handle,
      { x: stoneP.x - s * 0.55, y: stoneP.y - s * 0.85 - tap }, 0,
      { dir: -1, lean: 0.18 + enter * 0.30 });
    const skip = project(layout, 2.00, 33.8);
    drawFigure(ctx, skip.x, skip.y + skip.scale * 0.22, Math.max(15, skip.scale * 0.40),
      TEAMS.you.handle, null, Math.sin(state.time * 1.8) * 1.2, { dir: -1, pose: 'stand' });
  }
  drawShotStoneTag(ctx, layout, state);
  ctx.restore();
  drawBanners(ctx, layout, state);
  drawPanel(ctx, layout, state);
  drawOverlay(ctx, layout, state);
}
