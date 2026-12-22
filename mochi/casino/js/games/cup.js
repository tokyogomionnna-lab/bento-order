/* cup.js — カップあて */
/* ---- カップあて ----
 * カップは、最初の場所（左はし）からのずれ（transform）だけで動かし、1コマずつ自分で書く。
 * ※ left の移動（transition）と影（filter: drop-shadow）を一緒に使うと、iPhone で前の位置の絵が消えずに半分だけ残るので使わない */
GAME.cup = {
  layout() {
    const C = GAMES.cup.conf[G.lv], N = C.n, [cx, cy] = onScreen(320, 290), W = 340;
    const size = N <= 3 ? 78 : N === 4 ? 66 : 56, gap = (W - N * size) / (N + 1), X = [...Array(N)].map((_, i) => gap + i * (size + gap));
    return { C, N, cx, cy, W, size, X, bs: Math.round(size * 0.78) };
  },
  draw() {
    const L = this.layout(); this.L = L;
    $('objs').innerHTML = `<div class="cupw" id="cupw" style="left:${L.cx - L.W / 2}px;top:${L.cy - 110}px;width:${L.W}px"><i class="cball hid" id="cBall" style="width:${L.bs}px;height:${L.bs}px">${ballSvg()}</i>${L.X.map((x, i) => `<button class="cup" data-c="${i}" style="width:${L.size}px;height:${L.size}px" disabled><i class="cupsh"></i>${cupSvg()}</button>`).join('')}</div>`;
    this.els = [...document.querySelectorAll('.cup')];
    this.at = L.X.map((x) => ({ x, y: 0, s: 1 }));   // それぞれのカップの今の場所
    this.at.forEach((_, i) => this.put(i));
  },
  put(i) { const p = this.at[i]; this.els[i].style.transform = `translate3d(${p.x.toFixed(2)}px,${p.y.toFixed(2)}px,0) scale(${p.s.toFixed(3)})`; },
  /** ms の間、1コマごとに fn(0〜1) を呼ぶ。テーブルを離れたら止める */
  run(ms, tok, fn) {
    return new Promise((res) => {
      const t0 = performance.now();
      const step = () => { if (!alive(tok)) { res(false); return; } const u = Math.min(1, (performance.now() - t0) / ms); fn(u); if (u < 1) requestAnimationFrame(step); else res(true); };
      step();
    });
  },
  /** カップを持ち上げる・おろす */
  lift(list, y, tok) {
    const from = list.map((i) => this.at[i].y);
    return this.run(240, tok, (u) => { const k = 1 - Math.pow(1 - u, 3); list.forEach((i, n) => { this.at[i].y = from[n] + (y - from[n]) * k; this.put(i); }); });
  },
  setup() { $('felt').innerHTML = feltHtml(); this.draw(); showSetup('むずかしさとチップをえらんで、スタート！'); },
  start(tok) {
    this.draw(); const L = this.L, C = L.C, N = L.N, ball = $('cBall'), all = [...Array(N).keys()];
    this.slot = [...all]; this.ball = Math.floor(Math.random() * N);
    ball.style.left = (L.X[this.ball] + (L.size - L.bs) / 2) + 'px'; ball.classList.remove('hid');
    this.lift(all, -46, tok);
    dsay('ちびもっちーが、ここにかくれるよ〜'); DL.aL = 0.8;
    (async () => {
      await sleep(1000); if (!alive(tok)) return; DL.aL = 0;
      if (!await this.lift(all, 0, tok)) return;
      await sleep(140); if (!alive(tok)) return; ball.classList.add('hid'); dsay('まぜまぜ〜…'); DL.bob = 1;
      for (let s = 0; s < C.sw; s++) {
        const pairs = []; const a = Math.floor(Math.random() * N); let b; do { b = Math.floor(Math.random() * N); } while (b === a);
        pairs.push([a, b]);
        if (N >= 4 && Math.random() < C.dbl) { const fr = all.filter((x) => x !== a && x !== b); pairs.push([fr[0], fr[1 + Math.floor(Math.random() * (fr.length - 1))]]); }
        // 動かすカップ：手前（少し下）と奥（少し上）を通って、入れ替わる
        const mv = [];
        pairs.forEach(([pa, pb], k) => {
          const ca = this.slot.indexOf(pa), cb = this.slot.indexOf(pb); this.slot[ca] = pb; this.slot[cb] = pa;
          mv.push({ i: ca, x0: L.X[pa], x1: L.X[pb], up: !k }, { i: cb, x0: L.X[pb], x1: L.X[pa], up: !!k });
        });
        mv.forEach((m) => { this.els[m.i].style.zIndex = m.up ? 3 : 2; });
        DL.aL = s % 2 ? 0.6 : 0; DL.aR = s % 2 ? 0 : 0.6;
        const ok = await this.run(C.ms, tok, (u) => {
          const k = u < 0.5 ? 2 * u * u : 1 - Math.pow(2 - 2 * u, 2) / 2, h = u < 1 ? Math.sin(Math.PI * u) : 0;
          mv.forEach((m) => { const p = this.at[m.i]; p.x = m.x0 + (m.x1 - m.x0) * k; p.y = m.up ? -14 * h : 4 * h; p.s = m.up ? 1 : 1 - 0.04 * h; this.put(m.i); });
        });
        if (!ok) return;
        await sleep(Math.max(30, C.ms * 0.15)); if (!alive(tok)) return;
      }
      DL.bob = 0; DL.aL = 0; DL.aR = 0; dsay('どのカップかな〜？');
      this.els.forEach((c) => { c.disabled = false; }); G.busy = false; this.pickable = true;
    })();
  },
  async pick(ci) {
    if (!this.pickable) return; this.pickable = false; G.busy = true;
    this.els.forEach((c) => { c.disabled = true; });
    const L = this.L, ball = $('cBall'), bc = this.ball, tok = G.tok;
    ball.style.left = (L.X[this.slot[bc]] + (L.size - L.bs) / 2) + 'px'; ball.classList.remove('hid');
    this.lift([ci], -46, tok); await sleep(450);
    if (ci !== bc) this.lift([bc], -46, tok);
    finish(ci === bc, { dl: ci === bc ? 'みつかっちゃった〜！' : 'こっちでした〜', resTop: 300 });
  },
};
$('objs').addEventListener('click', (e) => { const c = e.target.closest('.cup'); if (c && !c.disabled && G.id === 'cup') GAME.cup.pick(+c.dataset.c); });
