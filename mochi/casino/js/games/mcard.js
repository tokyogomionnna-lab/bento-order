/* mcard.js — Mカード */
const mcCard = (k) => `${mcSvg(k)}<span>${MCN[k]}</span>`;
const LEARN = { king: { p: [0, 0, 0, 0, 0, 0], r: [0, 0, 0, 0, 0, 0] }, mouse: { p: [0, 0, 0, 0, 0, 0], r: [0, 0, 0, 0, 0, 0] } };   // あなたのクセ（どのターンで切り札を出したか）
GAME.mcard = {
  cfg: { mode: 3, team: 'auto' },
  setup() {
    $('felt').innerHTML = feltHtml(`<div class="spot" style="left:261px;top:61px"></div><div class="spot" style="left:261px;top:265px"></div>`);
    $('ctl').className = 'ctl'; $('ctl').style.bottom = ''; $('ctl').innerHTML = this.setupHtml(); drawStack(); this.gain();
    dsay('Mカードで勝負だよ。ルールをえらんでね');
  },
  setupHtml() {
    const m = this.cfg.mode, t = this.cfg.team;
    return `<div class="seg s3">${[[1, '1戦'], [3, '3戦'], [12, '12戦（本格）']].map(([v, n]) => `<button data-mm="${v}" class="${m === v ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="seg s3">${[['king', 'おうさま'], ['mouse', 'ねずみ'], ['auto', 'おまかせ']].map(([v, n]) => `<button data-mt="${v}" class="${t === v ? 'on' : ''}">${n}<i>${m === 12 ? 'さいしょ' : v === 'auto' ? 'ランダム' : 'チーム'}</i></button>`).join('')}</div>
      <div class="lvsub">${GAMES.mcard.sub[G.lv]}<small class="bm">1回 ${BETMAX[G.lv]}まいまで</small></div><div class="seg">${LV4.map((n, i) => `<button data-lv="${i}" class="${i === G.lv ? 'on' : ''}">${n}</button>`).join('')}</div>${railHtml()}<div class="mgain" id="mGain"></div><button class="mbtn go" data-go="1">スタート</button>`;
  },
  gain() {
    const B = G.bet, el = $('mGain'); if (!el) return;
    el.innerHTML = B ? `<span>おうさまチーム　勝つと<b class="up">＋${B}</b>　負けると<b class="dn">−${B * 5}</b></span><span>ねずみチーム　勝つと<b class="up">＋${B * 5}</b>　負けると<b class="dn">−${B}</b></span>` : '<span>むりょう：1戦勝つごとに <b class="up">＋1</b>（負けてもへらない）</span>';
  },
  start(tok) {
    this.tok = tok; this.n = this.cfg.mode; this.g = 0; this.log = []; this.net = 0;
    this.side0 = this.cfg.team === 'auto' ? (Math.random() < 0.5 ? 'king' : 'mouse') : this.cfg.team;
    if (G.paid) { setCoins(coins + G.paid); G.paid = 0; } HOLD = 0;          // Mカードは1戦ごとに精算（先にはひかない）
    this.B = G.bet;
    if (this.B && this.sideOf(0) === 'king' && coins < this.B * 5) {
      toast(`おうさまチームは ${this.B * 5}まい（5倍）ひつようだよ`); G.busy = false; this.setup(); return;
    }
    $('objs').innerHTML = `<div class="mscore" id="mScore"></div>`;
    this.sen();
  },
  sideOf(g) { const other = this.side0 === 'king' ? 'mouse' : 'king'; return this.n === 12 ? (Math.floor(g / 3) % 2 ? other : this.side0) : this.side0; },
  score() {
    const s = this.me;
    $('mScore').innerHTML = `<b>${this.g + 1}<small>/${this.n}戦</small></b><span class="${s}">あなた：${TEAM[s]}</span><i>${this.log.map((w) => `<em class="${w ? 'w' : 'l'}">${w ? '○' : '●'}</em>`).join('')}</i><span>${this.B ? `${this.net >= 0 ? '＋' : '−'}${Math.abs(this.net)}` : ''}</span>`;
  },
  async sen() {
    const tok = this.tok; this.me = this.sideOf(this.g); this.ai = this.me === 'king' ? 'mouse' : 'king';
    if (this.B && this.me === 'king' && coins < this.B * 5) { toast('コインがたりないので、ここまで'); return this.end(); }
    this.t = 1; this.myHand = [this.me, 'mura', 'mura', 'mura', 'mura']; this.aiKey = true; this.myKeyTurn = 0;
    this.score(); document.querySelectorAll('#felt .tcard, #felt .mdisc, #felt .mdh').forEach((e) => e.remove()); $('res').className = 'res';
    $('felt').insertAdjacentHTML('beforeend', `<div class="mdh" id="mDH">${[0, 1, 2, 3, 4].map(() => '<i class="tcard back"></i>').join('')}</div><div class="mdisc" id="mDisc"></div>`);
    this.drawHand(); react('happy'); dsay(this.g && this.n === 12 && this.g % 3 === 0 ? `チーム交代！ こんどは${TEAM[this.me]}だよ` : `${this.g + 1}戦目。あなたは${TEAM[this.me]}だね`);
    await sleep(900); if (!alive(tok)) return; this.turn();
  },
  drawHand() {
    const n = this.myHand.length;
    $('hand').className = 'hand mhand'; $('hand').innerHTML = this.myHand.map((k, i) => { const o = i - (n - 1) / 2; return `<button class="hc mc" data-mi="${i}" style="transform:translate(${o * 62}px,${Math.abs(o) * 6}px) rotate(${o * 6}deg)">${mcCard(k)}</button>`; }).join('');
  },
  /** もっちーが、このターンで切り札（おうさま・ねずみ）を出すかどうか */
  aiPlaysKey() {
    const t = this.t, R = 6 - t; if (R <= 1) return true;
    const lv = G.lv; if (lv < 2) return Math.random() < 1 / R;
    const L = LEARN[this.me], h = (u) => (L.p[u] + 1 / (6 - u)) / (L.r[u] + 1);
    const q = []; let keep = 1;
    for (let u = t; u <= 5; u++) { const hu = u === 5 ? 1 : h(u); q.push(keep * hu); keep *= 1 - hu; }
    const k = lv === 3 ? 12 : 7, sign = this.ai === 'mouse' ? 1 : -1;     // ねずみなら合わせにいく・おうさまならさける
    const w = q.map((x) => Math.exp(sign * k * x)), pm = w[0] / w.reduce((a, b) => a + b, 0);
    const mix = lv === 3 ? 0.1 : 0.3;
    return Math.random() < mix / R + (1 - mix) * pm;
  },
  tell(isKey) {
    const lv = G.lv; let show = false;
    if (lv === 0) show = Math.random() < (isKey ? 0.8 : 0.1);
    if (lv === 3) show = Math.random() < 0.35;
    if (show) { react('surprise', 2200, true); dsay(['…ど、どうぞ…', 'あ、あせってないよ？', '…ドキドキ…'][Math.floor(Math.random() * 3)]); }
    else { react('normal', 1000); dsay(['さあ、どうぞ', 'きみの番だよ', 'ふせたよ。どれにする？'][Math.floor(Math.random() * 3)]); }
  },
  async aiPlace() {
    this.aiCard = this.aiKey && this.aiPlaysKey() ? this.ai : 'mura';
    const dh = $('mDH'); if (dh && dh.lastElementChild) dh.lastElementChild.remove();
    DL.aR = 0.9; await sleep(150); $('felt').insertAdjacentHTML('beforeend', `<div class="tcard back in" id="cD" style="left:261px;top:61px"></div>`); await sleep(320); DL.aR = 0;
  },
  async turn() {
    const tok = this.tok; if (!alive(tok)) return;
    this.first = (this.t + this.g) % 2 === 1 ? 'ai' : 'me';
    if (this.first === 'ai') { dsay('さきに ボクがふせるね'); await sleep(600); await this.aiPlace(); if (!alive(tok)) return; this.tell(this.aiCard !== 'mura'); }
    else { react('normal'); dsay(`ターン${this.t}：さきに ふせてね`); }
    this.pickable = true;
  },
  async pick(i) {
    if (!this.pickable) return; this.pickable = false; const tok = this.tok;
    const k = this.myHand[i]; this.myHand.splice(i, 1); this.myCard = k; if (k !== 'mura') this.myKeyTurn = this.t;
    const b = $('hand').querySelector(`[data-mi="${i}"]`); b.classList.add('go2');
    await sleep(280); if (!alive(tok)) return; this.drawHand();
    $('felt').insertAdjacentHTML('beforeend', `<div class="tcard back inp" id="cP" style="left:261px;top:265px"></div>`);
    if (this.first === 'me') { DL.bob = 1; dsay('うーん…'); await sleep(900); DL.bob = 0; if (!alive(tok)) return; await this.aiPlace(); }
    dsay('オープン！'); await sleep(500); if (!alive(tok)) return;
    await Promise.all([flip($('cP'), mcCard(this.myCard)), flip($('cD'), mcCard(this.aiCard))]); await sleep(450); if (!alive(tok)) return;
    const a = this.myCard, d = this.aiCard;
    if (a === 'mura' && d === 'mura') {
      react('surprise'); dsay('むらびとどうし、ひきわけ！'); await sleep(900); if (!alive(tok)) return;
      ['cP', 'cD'].forEach((id) => $(id).remove()); $('mDisc').insertAdjacentHTML('beforeend', '<i></i><i></i>');
      this.t++; return this.turn();
    }
    const beats = { king: 'mura', mura: 'mouse', mouse: 'king' }, win = beats[a] === d;
    $(win ? 'cP' : 'cD').classList.add('win');
    // クセを覚える（あなたの切り札を出したターン。出さないまま終わったら、そこまでは「持っていた」）
    const L = LEARN[this.me], end = this.t, kt = this.myKeyTurn;
    for (let u = 1; u <= (kt || end); u++) L.r[u] += 1; if (kt) L.p[kt] += 1;
    if (G.lv === 3) for (let u = 1; u <= 5; u++) { L.p[u] *= 0.92; L.r[u] *= 0.92; }
    let delta = 0;
    if (this.B) delta = win ? (this.me === 'king' ? this.B : this.B * 5) : -(this.me === 'king' ? this.B * 5 : this.B);
    else if (win && freeOne()) delta = 1;
    if (delta) setCoins(coins + delta); this.net += delta;
    this.log.push(win); this.score();
    if (win) { react('sad', 1800); dsay(a === 'mouse' ? 'ねずみに やられた〜！' : 'まけちゃった〜'); if (delta > 0) rain(Math.min(16, 4 + delta)); }
    else { react('happy', 1800); dsay(d === 'mouse' ? 'ねずみで おうさまを たおしたよ！' : 'ボクのかち〜！'); }
    $('resB').textContent = win ? 'WIN' : 'LOSE'; $('resE').textContent = `${this.g + 1}戦目　${MCN[a]} と ${MCN[d]}`; $('resS').textContent = delta ? `${delta > 0 ? '＋' : '−'}${Math.abs(delta)}コイン` : this.B ? '' : 'コインはへらないよ';
    $('hand').className = 'hand mhand off'; $('hand').innerHTML = ''; $('res').style.top = '548px'; $('res').className = 'res sm on ' + (win ? 'win' : 'lose');
    this.g++;
    if (this.g >= this.n) { await sleep(1300); return this.end(); }
    $('ctl').className = 'ctl'; $('ctl').style.bottom = ''; $('ctl').innerHTML = `<button class="mbtn go" data-mnext="1">つぎの戦へ（${this.g + 1}/${this.n}）</button>`;
  },
  async next() { if (!$('ctl').querySelector('[data-mnext]')) return; $('ctl').classList.add('off'); $('ctl').innerHTML = ''; $('res').className = 'res'; this.sen(); },
  async end() {
    $('hand').className = 'hand off'; $('hand').innerHTML = ''; G.busy = true;
    const w = this.log.filter((x) => x).length, l = this.log.length - w;
    const win = this.B ? this.net > 0 : w > l;
    $('resB').textContent = this.n === 1 ? (this.log[0] ? 'WIN' : 'LOSE') : (win ? 'WIN' : this.net === 0 && this.B ? 'DRAW' : 'LOSE');
    $('resE').textContent = `${this.log.length}戦　${w}勝${l}敗`; $('resS').textContent = this.B ? `ぜんぶで ${this.net >= 0 ? '＋' : '−'}${Math.abs(this.net)}コイン` : this.net < w ? `＋${this.net}コイン（むりょうの＋1は 1日${FREE_MAX}回まで）` : `＋${this.net}コイン`;
    $('res').style.top = '548px'; $('res').className = 'res sm on ' + (win ? 'win' : 'lose');
    dsay(win ? 'つよかった〜！ またあそんでね' : 'ボクのかちだね！ またあそぼ');
    await sleep(700); $('after').classList.add('on'); G.busy = false;
  },
};
$('hand').addEventListener('click', (e) => { const b = e.target.closest('.mc'); if (b && G.id === 'mcard') GAME.mcard.pick(+b.dataset.mi); });
$('ctl').addEventListener('click', (e) => {
  if (G.id !== 'mcard') return; const M = GAME.mcard;
  const m = e.target.closest('[data-mm],[data-mt],[data-mnext]'); if (!m) { M.gain(); return; }
  if (m.dataset.mnext) { M.next(); return; }
  if (m.dataset.mm) M.cfg.mode = +m.dataset.mm; if (m.dataset.mt) M.cfg.team = m.dataset.mt;
  $('ctl').innerHTML = M.setupHtml(); drawStack(); M.gain();
});
