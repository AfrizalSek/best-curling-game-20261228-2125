// Input: mouse, touch and keyboard, all feeding the same game API.
//  - Move mouse / drag on the sheet: aim the broom target
//  - Hold mouse or SPACE (or the POWER button): charge power, release to throw
//  - Tap SPACE / click / SWEEP button while your stone slides: sweep harder
//  - ←/→ fine aim · Q/E curl · 1-4 shot type · M mute · Enter confirm

export function attachInput(canvas, api) {
  const pos = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  canvas.addEventListener('pointermove', (e) => {
    const p = pos(e);
    api.pointerMove(p.x, p.y, e.pointerType, e.buttons > 0);
  });

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    const p = pos(e);
    api.pointerDown(p.x, p.y, e.pointerType);
  });

  const release = (e) => {
    const p = pos(e);
    api.pointerUp(p.x, p.y, e.pointerType);
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') e.preventDefault();
    api.keyDown(e.code, e.repeat);
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') e.preventDefault();
    api.keyUp(e.code);
  });
}
