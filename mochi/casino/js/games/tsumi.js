/* tsumi.js — もっちーつみ */
/* ---- もっちーつみ（テーブルの上で積む） ---- */
const TCOL = ['#ffb3c8', '#fffdf6', '#a8dd94'];
GAME.tsumi = {
  place() { const [cx, cy] = onScreen(320, 300); this.box = { left: cx - 140, top: cy - 300, W: 280, H: 300 }; },
  setup() { $('felt').innerHTML = feltHtml(); this.place(); $('objs').innerHTML = ''; this.drawIdle(); showSetup('むずかしさとチップをえらんで、スタート！'); },
  canvas() {
    const b = this.box, d = Math.min(2, devicePixelRatio || 1) * SC;
    $('objs').innerHTML = `<canvas class="tower" id="tCv" width="${Math.round(b.W * d)}" height="${Math.round(b.H * d)}" style="left:${b.left}px;top:${b.top}px;width:${b.W}px;height:${b.H}px"></canvas>`;
    const c = $('tCv').getContext('2d'); c.scale(d, d); return c;
  },
  block(c, x, y, w, col, BH) { c.fillStyle = col; c.strokeStyle = '#6b5650'; c.lineWidth = 2.2; c.beginPath(); c.roundRect ? c.roundRect(x, y, w, BH - 1, 7) : c.rect(x, y, w, BH - 1); c.fill(); c.stroke(); c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(x + 6, y + 4, Math.max(0, w - 12), 3); },
  drawIdle() { const c = this.canvas(), b = this.box; c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(b.W / 2, b.H - 10, 90, 10, 0, 0, 7); c.fill(); this.block(c, b.W / 2 - 70, b.H - 34, 140, TCOL[0], 22); },
  start(tok) {
    const c = this.canvas(), W = this.box.W, H = this.box.H, BH = 22, w0 = 140;
    const T = { stack: [{ x: (W - w0) / 2, w: w0 }], cur: { x: -6, w: w0, dir: 1 }, v: 120, over: false, n: 0, target: GAMES.tsumi.conf[G.lv], cam: 0, falls: [], last: performance.now(), pops: [] };
    this.T = T; dsay(`タップでおとしてね！（${T.target}だんでクリア）`);
    const yOf = (i) => H - 14 - (i + 1) * BH + T.cam;
    const draw = (now) => {
      if (!alive(tok)) return; const dt = Math.min(0.05, (now - T.last) / 1000); T.last = now;
      const want = Math.max(0, (T.stack.length + 1) * BH - (H - 60)); T.cam += (want - T.cam) * Math.min(1, dt * 6);
      if (!T.over) { const q = T.cur; q.x += T.v * q.dir * dt; if (q.x + q.w > W + 6) { q.x = W + 6 - q.w; q.dir = -1; } if (q.x < -6) { q.x = -6; q.dir = 1; } }
      c.clearRect(0, 0, W, H);
      c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(W / 2, H - 10 + T.cam, 90, 10, 0, 0, 7); c.fill();
      T.stack.forEach((b, i) => this.block(c, b.x, yOf(i), b.w, TCOL[i % 3], BH));
      if (!T.over) this.block(c, T.cur.x, yOf(T.stack.length), T.cur.w, TCOL[T.stack.length % 3], BH);
      T.falls = T.falls.filter((f) => now - f.t < 900); T.falls.forEach((f) => { const u = (now - f.t) / 900; c.globalAlpha = 1 - u; this.block(c, f.x + f.vx * u * 40, f.y + u * u * 200, f.w, f.col, BH); c.globalAlpha = 1; });
      T.pops = T.pops.filter((p) => now - p.t < 700); T.pops.forEach((p) => { const u = (now - p.t) / 700; if (u < 0) return; c.globalAlpha = 1 - u; c.font = '900 20px sans-serif'; c.textAlign = 'center'; c.lineWidth = 5; c.strokeStyle = '#fff'; c.strokeText(p.s, W / 2, 40 - u * 20); c.fillStyle = '#e8434f'; c.fillText(p.s, W / 2, 40 - u * 20); c.globalAlpha = 1; });
      c.fillStyle = T.n >= T.target ? '#ffd45c' : '#fff'; c.font = '900 18px sans-serif'; c.textAlign = 'left'; c.fillText(`${T.n}だん`, 6, 20);
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw); G.busy = false; G.tap = () => this.tap(H, BH);
  },
  tap(H, BH) {
    const T = this.T; if (!T || T.over) return;
    const top = T.stack[T.stack.length - 1], q = T.cur, i = T.stack.length, col = TCOL[i % 3], y = H - 14 - (i + 1) * BH + T.cam;
    let x0 = Math.max(q.x, top.x), x1 = Math.min(q.x + q.w, top.x + top.w);
    if (Math.abs(q.x - top.x) <= 4) { x0 = top.x; x1 = top.x + top.w; T.pops.push({ t: performance.now(), s: 'ぴったり！' }); }
    if (x1 - x0 <= 1) { T.over = true; T.falls.push({ x: q.x, y, w: q.w, col, vx: q.dir, t: performance.now() }); finish(T.n >= T.target, { note: `${T.n}だん`, dl: T.n >= T.target ? `${T.n}だんも！ まけちゃった〜` : 'くずれちゃった〜！', resTop: 300 }); return; }
    if (q.x < x0) T.falls.push({ x: q.x, y, w: x0 - q.x, col, vx: -1, t: performance.now() });
    if (q.x + q.w > x1) T.falls.push({ x: x1, y, w: q.x + q.w - x1, col, vx: 1, t: performance.now() });
    T.stack.push({ x: x0, w: x1 - x0 }); T.n++;
    T.cur = { x: T.cur.dir > 0 ? -6 : this.box.W + 6 - (x1 - x0), w: x1 - x0, dir: T.cur.dir > 0 ? 1 : -1 }; T.v *= 1.06;
    if (T.n === T.target) { T.pops.push({ t: performance.now() + 1, s: 'クリア！' }); react('surprise'); dsay(`クリア！ どこまで積める？`); }
    else dsay(`${T.n}だん（あと${Math.max(0, T.target - T.n)}だん）`);
  },
};
