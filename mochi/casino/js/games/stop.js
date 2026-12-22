/* stop.js — ぴったりストップ */
/* ---- ぴったりストップ（テーブルの上のタイマー） ---- */
GAME.stop = {
  draw() {
    const [cx, cy] = onScreen(320, 270), T = GAMES.stop.conf[G.lv];
    $('objs').innerHTML = `<div class="dev" style="left:${cx - 110}px;top:${cy - 132}px;width:220px"><div class="box"><div class="disp" id="sDisp">0.00</div><div class="goal">めざせ <b>${T.toFixed(2)}</b> 秒</div><div class="tol" id="sTol"><b>±0.50秒</b>でクリア・<b>±0.05秒</b>でぴったり</div></div><i class="ft"></i></div>`;
  },
  setup() { $('felt').innerHTML = feltHtml(); this.draw(); showSetup('むずかしさとチップをえらんで、スタート！'); },
  start(tok) {
    this.draw(); const T = GAMES.stop.conf[G.lv]; this.s = { T, run: false, t0: 0 };
    $('tapw').className = 'tapw'; $('tapw').innerHTML = `<button class="bigbtn" id="sBtn">START</button><small>画面のどこをタップしてもOK</small>`;
    dsay(`${T}秒だと思ったら、とめてね`); G.busy = false;
    G.tap = () => this.tap(tok);
  },
  tap(tok) {
    const s = this.s;
    if (!s.run) {
      s.run = true; s.t0 = performance.now(); $('sBtn').textContent = 'STOP'; $('sBtn').classList.add('stop'); dsay('…');
      const loop = () => {
        if (!alive(tok) || !s.run) return; const t = (performance.now() - s.t0) / 1000, d = $('sDisp');
        if (t < 2) d.textContent = t.toFixed(2); else if (!d.classList.contains('hide')) { d.classList.add('hide'); d.textContent = '??.??'; react('surprise', 900); dsay('かくれた！ ここからは心の中で…'); }
        if (t > s.T + 5) { s.run = false; d.classList.remove('hide'); d.textContent = t.toFixed(2); $('sBtn').classList.add('off'); finish(false, { dl: 'とめわすれちゃった？', resTop: 300 }); return; }
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop); return;
    }
    s.run = false; G.tap = null;
    const t = (performance.now() - s.t0) / 1000, err = t - s.T, a = Math.abs(err), d = $('sDisp');
    d.classList.remove('hide'); d.textContent = t.toFixed(2); $('sBtn').classList.add('off');
    const pt = a <= 0.05, win = a <= 0.5;
    $('sTol').className = `tol ${win ? 'ok' : 'ng'}`; $('sTol').innerHTML = `ズレ <b>${err >= 0 ? '+' : '−'}${a.toFixed(2)}秒</b>　${pt ? 'ぴったり！' : win ? 'クリア（±0.50秒以内）' : '±0.50秒をこえた…'}`;
    setTimeout(() => { $('tapw').classList.add('off'); }, 300);
    finish(win, { mult: pt ? multOf() * 2 : 0, note: `ズレ ${err >= 0 ? '+' : '−'}${a.toFixed(2)}秒${pt ? '　ぴったり！ 倍率2倍' : ''}`, dl: win ? (pt ? 'ぴったり！？ すごすぎる！' : 'おしい！… じゃなくて、せいかい！') : 'ちょっとズレちゃったね〜', resTop: 330 });
  },
};
