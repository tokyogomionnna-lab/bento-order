/* hanno.js — はんのうテスト */
/* ---- はんのうテスト（テーブルの上のランプ） ---- */
/** テーブルにのった押しボタン（ななめ上から見た形）。st：idle／go／ng／ok、down：押しこまれている */
const LAMPC = {
  idle: { side: ['#3c2c56', '#22182f'], top: ['#7a689a', '#3c2c56'], tx: '#d6cbe8', glow: 0 },
  go: { side: ['#ff8a2e', '#b84a10'], top: ['#fff8d0', '#ffb347', '#ff7a2e'], tx: '#fff', glow: 1 },
  ng: { side: ['#4b5a8c', '#2a3358'], top: ['#a8b6dc', '#4a5a88'], tx: '#fff', glow: 0 },
  ok: { side: ['#e0a52a', '#9a6a10'], top: ['#fff8d0', '#ffd45c'], tx: '#7a4a08', glow: 0.5 },
};
function lampSvg(st, text, down) {
  const c = LAMPC[st], cx = 110, yb = 150, K = 0.42;                 // K：ななめから見た、たてのつぶれ方
  const el = (rx, y) => `${cx - rx} ${y}`;
  const band = (rx, y0, y1, fill) => `<path d="M${el(rx, y0)}A${rx} ${rx * K} 0 0 0 ${cx + rx} ${y0}L${cx + rx} ${y1}A${rx} ${rx * K} 0 0 1 ${cx - rx} ${y1}Z" fill="${fill}"/>`;
  const capH = down ? 9 : 26, ringT = yb - 12, capT = ringT - capH;
  const g = (id, cols, rad) => rad ? `<radialGradient id="${id}" cx="42%" cy="36%" r="70%">${cols.map((x, i) => `<stop offset="${i / (cols.length - 1)}" stop-color="${x}"/>`).join('')}</radialGradient>`
    : `<linearGradient id="${id}" x1="0" x2="1">${[cols[1], cols[0], cols[0], cols[1]].map((x, i) => `<stop offset="${[0, 0.35, 0.55, 1][i]}" stop-color="${x}"/>`).join('')}</linearGradient>`;
  return `<svg viewBox="0 0 220 170" width="220" height="170"><defs>${g('lpS', c.side)}${g('lpT', c.top, 1)}
    <linearGradient id="lpR" x1="0" x2="1"><stop offset="0" stop-color="#6d6a78"/><stop offset=".4" stop-color="#f4f2fa"/><stop offset=".6" stop-color="#d6d3e0"/><stop offset="1" stop-color="#57545f"/></linearGradient>
    <radialGradient id="lpG"><stop offset="0" stop-color="rgba(255,190,80,.85)"/><stop offset="1" stop-color="rgba(255,150,40,0)"/></radialGradient></defs>
    ${c.glow ? `<ellipse cx="${cx}" cy="${yb}" rx="${108}" ry="${108 * K * 0.9}" fill="url(#lpG)" opacity="${c.glow}"/>` : ''}
    <ellipse cx="${cx}" cy="${yb + 6}" rx="94" ry="${94 * K}" fill="rgba(0,0,0,.45)"/>
    ${band(86, yb, yb - 5, '#1c1426')}<ellipse cx="${cx}" cy="${yb - 5}" rx="86" ry="${86 * K}" fill="#2e2440"/>
    ${band(72, yb - 5, ringT, 'url(#lpR)')}<ellipse cx="${cx}" cy="${ringT}" rx="72" ry="${72 * K}" fill="#bdbac8"/><ellipse cx="${cx}" cy="${ringT}" rx="64" ry="${64 * K}" fill="#16101e"/>
    ${band(60, ringT, capT, 'url(#lpS)')}<ellipse cx="${cx}" cy="${capT}" rx="60" ry="${60 * K}" fill="url(#lpT)"/>
    <ellipse cx="${cx - 18}" cy="${capT - 6}" rx="20" ry="6" fill="rgba(255,255,255,.35)"/>
    <text x="${cx}" y="${(capT + 7) / 0.8}" transform="scale(1 .8)" text-anchor="middle" font-size="21" font-weight="900" fill="${c.tx}" ${st === 'go' ? 'stroke="#b84a10" stroke-width="3" paint-order="stroke"' : ''}>${text}</text></svg>`;
}
GAME.hanno = {
  draw() { const [cx, cy] = onScreen(320, 330); $('objs').innerHTML = `<div class="dev lampdev" id="lamp" style="left:${cx - 110}px;top:${cy - 150}px;width:220px"></div>`; this.lamp('idle', '・・・'); },
  lamp(st, text, down) { this.ls = [st, text]; $('lamp').innerHTML = lampSvg(st, text, down); },
  /** 押した感じ：いったん沈んで、もどる */
  press() { const [st, tx] = this.ls; this.lamp(st, tx, true); setTimeout(() => { if ($('lamp') && this.ls[0] === st && this.ls[1] === tx) this.lamp(st, tx, false); }, 140); },
  setup() { $('felt').innerHTML = feltHtml(); this.draw(); showSetup('むずかしさとチップをえらんで、スタート！'); },
  start(tok) {
    this.draw(); const lim = GAMES.hanno.conf[G.lv]; this.h = { st: 'ready', lim, t0: 0, tm: 0 };
    $('tapw').className = 'tapw'; $('tapw').innerHTML = `<small>タップでスタート（画面のどこでもOK）</small>`;
    dsay(`${lim.toFixed(2)}秒いないに、タップしてね`); G.busy = false; G.tap = () => this.tap(tok);
  },
  tap(tok) {
    const h = this.h;
    if (h.st === 'ready') {
      h.st = 'wait'; $('tapw').innerHTML = `<small>光ったら、すぐタップ！</small>`; this.lamp('idle', 'まだだよ…'); this.press(); dsay('…');
      h.tm = setTimeout(() => { if (!alive(tok) || h.st !== 'wait') return; h.st = 'go'; this.lamp('go', 'いまだ！'); react('surprise', 600); requestAnimationFrame(() => { h.t0 = performance.now(); }); }, 1200 + Math.random() * 2800);
      return;
    }
    if (h.st === 'wait') { clearTimeout(h.tm); h.st = 'end'; G.tap = null; this.lamp('ng', 'フライング'); this.press(); $('tapw').classList.add('off'); finish(false, { dl: 'はやすぎ〜！', resTop: 330 }); return; }
    if (h.st === 'go') {
      const t = h.t0 ? (performance.now() - h.t0) / 1000 : 0; h.st = 'end'; G.tap = null; const win = t <= h.lim;
      this.lamp(win ? 'ok' : 'ng', `${t.toFixed(3)}秒`); this.press(); $('tapw').classList.add('off');
      finish(win, { note: `${t.toFixed(3)}秒`, dl: win ? 'はやっ！' : 'おしい！', resTop: 330 });
    }
  },
};
