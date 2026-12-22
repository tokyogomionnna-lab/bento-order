/* cup.js — カップあて */
/* ---- カップあて ---- */
GAME.cup = {
  layout() {
    const C = GAMES.cup.conf[G.lv], N = C.n, [cx, cy] = onScreen(320, 290), W = 340;
    const size = N <= 3 ? 78 : N === 4 ? 66 : 56, gap = (W - N * size) / (N + 1), X = [...Array(N)].map((_, i) => gap + i * (size + gap));
    return { C, N, cx, cy, W, size, X, bs: Math.round(size * 0.78) };
  },
  draw() {
    const L = this.layout(); this.L = L;
    $('objs').innerHTML = `<div class="cupw" id="cupw" style="left:${L.cx - L.W / 2}px;top:${L.cy - 110}px;width:${L.W}px"><i class="cball hid" id="cBall" style="width:${L.bs}px;height:${L.bs}px">${ballSvg()}</i>${L.X.map((x, i) => `<button class="cup" data-c="${i}" style="left:${x}px;width:${L.size}px;height:${L.size}px;transition:left ${L.C.ms}ms cubic-bezier(.45,.05,.4,1),transform .25s ease" disabled>${cupSvg()}</button>`).join('')}</div>`;
  },
  setup() { $('felt').innerHTML = feltHtml(); this.draw(); showSetup('むずかしさとチップをえらんで、スタート！'); },
  start(tok) {
    this.draw(); const L = this.L, C = L.C, N = L.N, ball = $('cBall');
    this.slot = [...Array(N).keys()]; this.ball = Math.floor(Math.random() * N);
    ball.style.left = (L.X[this.ball] + (L.size - L.bs) / 2) + 'px'; ball.classList.remove('hid');
    document.querySelectorAll('.cup').forEach((c) => c.classList.add('up'));
    dsay('ちびもっちーが、ここにかくれるよ〜'); DL.aL = 0.8;
    (async () => {
      await sleep(1000); if (!alive(tok)) return; DL.aL = 0;
      document.querySelectorAll('.cup').forEach((c) => c.classList.remove('up'));
      await sleep(380); if (!alive(tok)) return; ball.classList.add('hid'); dsay('まぜまぜ〜…'); DL.bob = 1;
      for (let s = 0; s < C.sw; s++) {
        const pairs = []; const a = Math.floor(Math.random() * N); let b; do { b = Math.floor(Math.random() * N); } while (b === a);
        pairs.push([a, b]);
        if (N >= 4 && Math.random() < C.dbl) { const fr = [...Array(N).keys()].filter((x) => x !== a && x !== b); pairs.push([fr[0], fr[1 + Math.floor(Math.random() * (fr.length - 1))]]); }
        pairs.forEach(([pa, pb], k) => {
          const ca = this.slot.indexOf(pa), cb = this.slot.indexOf(pb); this.slot[ca] = pb; this.slot[cb] = pa;
          const ea = document.querySelector(`.cup[data-c="${ca}"]`), eb = document.querySelector(`.cup[data-c="${cb}"]`);
          ea.classList.add(k ? 'dip' : 'hop'); eb.classList.add(k ? 'hop' : 'dip'); ea.style.left = L.X[pb] + 'px'; eb.style.left = L.X[pa] + 'px';
        });
        DL.aL = s % 2 ? 0.6 : 0; DL.aR = s % 2 ? 0 : 0.6;
        await sleep(C.ms); if (!alive(tok)) return;
        document.querySelectorAll('.cup').forEach((c) => c.classList.remove('hop', 'dip')); await sleep(Math.max(30, C.ms * 0.15));
      }
      DL.bob = 0; DL.aL = 0; DL.aR = 0; dsay('どのカップかな〜？');
      document.querySelectorAll('.cup').forEach((c) => { c.disabled = false; }); G.busy = false; this.pickable = true;
    })();
  },
  async pick(ci) {
    if (!this.pickable) return; this.pickable = false; G.busy = true;
    document.querySelectorAll('.cup').forEach((c) => { c.disabled = true; });
    const L = this.L, ball = $('cBall'), bc = this.ball;
    ball.style.left = (L.X[this.slot[bc]] + (L.size - L.bs) / 2) + 'px'; ball.classList.remove('hid');
    document.querySelector(`.cup[data-c="${ci}"]`).classList.add('up'); await sleep(450);
    if (ci !== bc) document.querySelector(`.cup[data-c="${bc}"]`).classList.add('up');
    finish(ci === bc, { dl: ci === bc ? 'みつかっちゃった〜！' : 'こっちでした〜', resTop: 300 });
  },
};
$('objs').addEventListener('click', (e) => { const c = e.target.closest('.cup'); if (c && !c.disabled && G.id === 'cup') GAME.cup.pick(+c.dataset.c); });
