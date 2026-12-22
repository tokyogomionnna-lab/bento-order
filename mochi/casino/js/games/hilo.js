/* hilo.js — ハイ＆ロー */
/* ---- ハイ＆ロー（もっちーがカードを配る） ---- */
const pip = (n) => `<span class="pip">${n}</span><b>${n}</b><span class="pip r">${n}</span>`;
GAME.hilo = {
  setup() {
    $('felt').innerHTML = feltHtml(`<div class="tcard back" style="left:440px;top:40px"></div><div class="tcard back" style="left:444px;top:36px"></div><div class="spot" style="left:190px;top:150px"></div><div class="spot" style="left:330px;top:150px"></div>`);
    $('ctl').className = 'ctl'; $('ctl').style.bottom = ''; $('ctl').innerHTML = `<div class="lvsub">当てるたびに ×1.5 → ×2 → ×3 … 10回で<b>×32</b><small class="bm b">${HL_FREE}回からは上限なし・1回 ${BETMAX[1]}まいまで</small></div>${railHtml()}<button class="mbtn go" data-go="1">スタート</button>`; drawStack();
    dsay(capFull() ? HLCAPSAY : 'チップをおいて、スタート！');
  },
  async start(tok) {
    this.k = 0; this.n = 1 + Math.floor(Math.random() * 9);
    DL.aR = 0.9; $('felt').insertAdjacentHTML('beforeend', `<div class="tcard back in slide" id="hc0" style="left:190px;top:150px"></div>`); await sleep(420); DL.aR = 0;
    await flip($('hc0'), pip(this.n)); if (!alive(tok)) return;
    this.ui(); G.busy = false; dsay('つぎの数字は、上？ 下？');
  },
  ui() {
    const now = HL[this.k], nx = HL[Math.min(this.k + 1, 10)], lock = G.paid && this.k < HL_FREE && capRem() <= 0, canTake = this.k >= 1 && !lock && (G.paid ? true : this.k >= 3);
    const raw = Math.floor(G.paid * now) - G.paid, got = this.k >= HL_FREE ? raw : Math.min(raw, capRem());
    $('ctl').className = 'ctl'; $('ctl').innerHTML = `<div class="hlbar" style="position:static">${this.k}回つづけた<b>×${now}</b>つぎ ×${nx}<small class="hlf">${this.k >= HL_FREE ? '上限なし！' : `あと${HL_FREE - this.k}回で 上限なし`}</small></div>
      <div class="hlbtns"><button class="up" data-hl="up">HIGH<small>上</small></button><button class="dn" data-hl="dn">LOW<small>下</small></button></div>
      <button class="take" data-hl="take" ${canTake ? '' : 'disabled'}>ここでやめて受け取る${canTake && G.paid ? `（＋${got}${got < raw ? '・きょうの上限まで' : ''}）` : canTake ? '' : lock ? `（上限：${HL_FREE}回つづけたら）` : G.paid ? '（1回当てたら）' : '（3回つづけたら＋1）'}</button>`;
  },
  async guess(kind) {
    if (G.busy) return; G.busy = true; const tok = G.tok;
    if (kind === 'take') { $('ctl').classList.add('off'); finish(true, { mult: HL[this.k], nocap: this.k >= HL_FREE, note: `${this.k}回つづけて受け取った${this.k >= HL_FREE ? '（上限なし）' : ''}`, dl: 'うけとるんだね！ かしこい！', resTop: 330 }); return; }
    $('ctl').querySelectorAll('button').forEach((b) => { b.disabled = true; });
    const nx = 1 + Math.floor(Math.random() * 9);
    DL.aR = 0.9; $('felt').insertAdjacentHTML('beforeend', `<div class="tcard back in" id="hc1" style="left:330px;top:150px"></div>`); await sleep(420); DL.aR = 0;
    DL.bob = 1; dsay('めくるよ〜'); await sleep(450); DL.bob = 0; if (!alive(tok)) return;
    await flip($('hc1'), pip(nx)); await sleep(250); if (!alive(tok)) return;
    if (nx === this.n) { react('surprise'); dsay('おなじ数字！ セーフ'); }
    else if ((kind === 'up') !== (nx > this.n)) { $('hc1').classList.add('win'); $('ctl').classList.add('off'); finish(false, { note: `${this.k}回つづいた`, dl: 'はずれ〜！ ざんねん', resTop: 330 }); return; }
    else { this.k++; react('surprise'); dsay(`あたり！ いまは ×${HL[this.k]}`); }
    // めくったカードを左へ
    $('hc0').remove(); const c = $('hc1'); c.classList.add('slide'); c.id = 'hc0'; c.style.left = '190px'; this.n = nx; await sleep(420);
    if (this.k >= 10) { $('ctl').classList.add('off'); finish(true, { mult: HL[10], nocap: true, note: '10回つづいた！', dl: 'すごすぎるよ〜！', resTop: 330 }); return; }
    this.ui(); G.busy = false;
  },
};
$('ctl').addEventListener('click', (e) => { const b = e.target.closest('[data-hl]'); if (b && !b.disabled && G.id === 'hilo') GAME.hilo.guess(b.dataset.hl); });
