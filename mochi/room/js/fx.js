/* fx.js — 紙ふぶき・光 */
/* =========================================================
 * 6. 紙ふぶき・光（キャンバス）
 * ========================================================= */
const FX = (() => {
  const cv = $('fx'), c = cv.getContext('2d'); let ps = [], rings = [], raf = 0;
  const size = () => { const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); cv.width = Math.max(1, r.width * d); cv.height = Math.max(1, r.height * d); c.setTransform(d, 0, 0, d, 0, 0); return r; };
  function frame() {
    const r = cv.getBoundingClientRect(); c.clearRect(0, 0, r.width, r.height);
    for (let i = rings.length - 1; i >= 0; i--) { const q = rings[i]; q.r += q.v; q.a *= 0.92; c.globalAlpha = Math.max(0, q.a); c.strokeStyle = q.col; c.lineWidth = q.lw; c.beginPath(); c.arc(q.x, q.y, q.r, 0, 7); c.stroke(); if (q.a < 0.02) rings.splice(i, 1); }
    for (let i = ps.length - 1; i >= 0; i--) { const p = ps[i]; p.x += p.vx; p.y += p.vy; p.vy += p.g; p.vx *= 0.985; p.rot += p.vr; p.life -= p.dc; if (p.life <= 0) { ps.splice(i, 1); continue; }
      c.save(); c.globalAlpha = Math.min(1, p.life); c.translate(p.x, p.y); c.rotate(p.rot); c.fillStyle = p.col;
      if (p.sh === 'star') { star(c, 0, 0, p.s, 5); c.fill(); } else if (p.sh === 'conf') c.fillRect(-p.s, -p.s * 0.45, p.s * 2, p.s * 0.9); else if (p.sh === 'mochi') { c.beginPath(); c.ellipse(0, 0, p.s, p.s * 0.8, 0, 0, 7); c.fill(); } else { c.beginPath(); c.arc(0, 0, p.s, 0, 7); c.fill(); }
      c.restore(); }
    c.globalAlpha = 1; raf = ps.length || rings.length ? requestAnimationFrame(frame) : 0;
  }
  function burst(r = 'SR', n = 55, px, py) {
    const R = size(), cx = px == null ? R.width / 2 : px, cy = py == null ? R.height / 2 : py;
    const pal = { SR: ['#8fc6ff', '#d6ebff', '#ffffff', '#4d96ff'], SSR: ['#ffe799', '#f3c869', '#ffffff', '#ffb86c'], UR: ['#ffb3c7', '#ffe699', '#99e4ff', '#d6b4ff', '#ffffff', '#a4f5c7'] }[r];
    rings.push({ x: cx, y: cy, r: 14, v: r === 'UR' ? 13 : 9, a: 0.95, lw: r === 'UR' ? 7 : 4, col: pal[0] });
    if (r === 'SSR' || r === 'UR') rings.push({ x: cx, y: cy, r: 6, v: 6.5, a: 0.85, lw: 3, col: '#ffffff' });
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = (r === 'UR' ? 4.5 : 3) + Math.random() * (r === 'UR' ? 9 : 6.5);
      const shapes = r === 'UR' ? ['star', 'conf', 'mochi'] : ['conf', 'mochi'];
      ps.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.8, g: 0.14, s: 3 + Math.random() * (r === 'UR' ? 5.5 : 4), col: pal[Math.floor(Math.random() * pal.length)], sh: shapes[Math.floor(Math.random() * shapes.length)], rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.25, life: 1, dc: 0.012 + Math.random() * 0.015 }); }
    if (!raf) raf = requestAnimationFrame(frame);
  }
  return { burst, clear() { ps = []; rings = []; const r = cv.getBoundingClientRect(); c.clearRect(0, 0, r.width, r.height); } };
})();
