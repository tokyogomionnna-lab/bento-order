/* hall.js — ホール（背景・電光掲示板の遊びの一覧・「これで遊びますか？」）と、遊びの一覧 GAMES */
const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/* ---- 画面の大きさに合わせる ---- */
const APP = $('app'); let SC = 1;
function fit() { SC = Math.min(innerWidth / 390, innerHeight / 760); APP.style.transform = `scale(${SC})`; APP.parentElement.style.paddingTop = Math.max(0, (innerHeight - 760 * SC) / 2) + 'px'; }
addEventListener('resize', fit); fit();

/* ---- もっちー（見えているキャンバスだけ描く） ---- */
const LIVE = new Set();
function paint(cv, o, t) {
  const w = cv.offsetWidth, h = cv.offsetHeight; if (!w || !h) return;
  const d = Math.min(2, devicePixelRatio || 1) * SC, W = Math.round(w * d), H = Math.round(h * d);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h);
  const s = Math.min(w / 3.3, h / 2.6);
  drawMochi(c, w / 2, h - s * 0.32, s, o.pose(t), o.look, t);
}
(function loop(now) { const t = now / 1000; LIVE.forEach((o) => { if (o.cv.offsetParent !== null && (!o.when || o.when())) paint(o.cv, o, t); }); requestAnimationFrame(loop); })(0);
const MY = { color: 'white', acc: {} };   // あなたのもっちー（財布の「着ている物」を入れる：wallet-link.js）
const DEALER = { color: 'white', acc: { head: 'ribbon', neck: 'bowtie' } };   // ディーラーのときは、ちょうネクタイ
const ME = { k: 0, face: 0 };   // face：0＝向こう向き（掲示板を見ている）、1＝こっち向き（出るとき）
LIVE.add({ cv: $('meCv'), when: () => !$('hall').classList.contains('zoom'), look: MY, pose: (t) => { const k = Math.sin(t * 1.3); return { expr: ME.face > 0.5 ? 'happy' : 'normal', rotY: Math.PI * (1 - ME.face), sy: 1 + Math.sin(t * 2.4) * 0.03, aL: -0.75 - Math.max(0, k) * 0.6 - ME.k, aR: 0.75 + Math.max(0, -k) * 0.6 + ME.k }; } });
const DL = { ex: null, aL: 0, aR: 0, bob: 0, shake: 0 };
LIVE.add({ cv: $('dCv'), when: () => $('game').classList.contains('on'), look: DEALER, pose: (t) => { const b = DL.bob ? Math.abs(Math.sin(t * 9)) : 0; return { expr: DL.ex || 'normal', blink: !DL.ex && (t % 4.1) < 0.12, tilt: DL.shake ? Math.sin(t * 40) * 0.06 : 0, sy: 1 + Math.sin(t * 2.2) * 0.02 + b * 0.05, aL: -0.1 - DL.aL - b * 0.3, aR: 0.1 + DL.aR + b * 0.3 }; } });

/* ---- ホールの背景（遠近法） ---- */
const VX = 195, VY = 250, F = 300, HF = 5, HC = 4.67;
const P = (x, y, z) => [VX + F * x / z, VY - F * y / z];
const poly = (pts, fill, extra) => `<polygon points="${pts.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ')}" fill="${fill}" ${extra || ''}/>`;
function hallSvg() {
  let s = `<defs>
    <linearGradient id="wl" x1="0" x2="1"><stop offset="0" stop-color="#241238"/><stop offset="1" stop-color="#3d2360"/></linearGradient>
    <linearGradient id="wr" x1="1" x2="0"><stop offset="0" stop-color="#241238"/><stop offset="1" stop-color="#3d2360"/></linearGradient>
    <linearGradient id="bw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1745"/><stop offset="1" stop-color="#3b2160"/></linearGradient>
    <radialGradient id="glow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="rgba(255,230,170,.55)"/><stop offset="1" stop-color="rgba(255,230,170,0)"/></radialGradient>
    <linearGradient id="bm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(255,240,190,.35)"/><stop offset="1" stop-color="rgba(255,240,190,0)"/></linearGradient>
    <linearGradient id="bm2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(255,140,210,.3)"/><stop offset="1" stop-color="rgba(255,140,210,0)"/></linearGradient>
    <radialGradient id="vig" cx="50%" cy="45%" r="75%"><stop offset=".55" stop-color="rgba(0,0,0,0)"/><stop offset="1" stop-color="rgba(0,0,0,.7)"/></radialGradient>
  </defs>`;
  const zB = 10, xW = 4.5;
  s += `<rect width="390" height="400" fill="#0f0819"/>`;
  for (let x = -4.5; x <= 4.5; x += 1.5) { const a = P(x, HC, 2.2), b = P(x, HC, zB); s += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="rgba(245,200,76,.18)" stroke-width="1.4"/>`; }
  for (let z = 3; z <= zB; z *= 1.32) { const a = P(-xW, HC, z), b = P(xW, HC, z); s += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="rgba(245,200,76,.15)" stroke-width="1.2"/>`; }
  const bl = P(-xW, HC, zB), br = P(xW, -HF, zB);
  s += `<rect x="${bl[0]}" y="${bl[1]}" width="${br[0] - bl[0]}" height="${br[1] - bl[1]}" fill="url(#bw)"/>`;
  for (let i = 0; i <= 6; i++) { const x = bl[0] + (br[0] - bl[0]) * i / 6; s += `<rect x="${x - 3}" y="${bl[1]}" width="6" height="${br[1] - bl[1]}" fill="rgba(245,200,76,.25)"/>`; }
  s += poly([P(-xW, HC, 2.4), P(-xW, HC, zB), P(-xW, -HF, zB), P(-xW, -HF, 2.4)], 'url(#wl)');
  s += poly([P(xW, HC, 2.4), P(xW, HC, zB), P(xW, -HF, zB), P(xW, -HF, 2.4)], 'url(#wr)');
  [-xW, xW].forEach((x) => { const a = P(x, -2.2, 2.4), b = P(x, -2.2, zB); s += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="rgba(245,200,76,.45)" stroke-width="2"/>`; });
  const cols = ['#5a0e2a', '#6d1534'];
  for (let zi = 0; ; zi++) {
    const z0 = 2.2 * Math.pow(1.16, zi), z1 = Math.min(zB, 2.2 * Math.pow(1.16, zi + 1)); if (z0 >= zB) break;
    for (let xi = -6; xi < 6; xi++) {
      const x0 = xi * 0.75, x1 = x0 + 0.75;
      s += poly([P(x0, -HF, z1), P(x1, -HF, z1), P(x1, -HF, z0), P(x0, -HF, z0)], cols[(xi + zi + 100) % 2]);
      const zc = (z0 + z1) / 2, xc = x0 + 0.375, dz = (z1 - z0) * 0.28;
      s += poly([P(xc, -HF, zc - dz), P(xc + 0.16, -HF, zc), P(xc, -HF, zc + dz), P(xc - 0.16, -HF, zc)], 'rgba(245,200,76,.35)');
    }
  }
  [-1, 1].forEach((sd) => {
    [[8.7, 9.6], [7.3, 8.2], [5.9, 6.8], [4.6, 5.5]].forEach(([za, zb], i) => {
      const xf = sd * 3.7, xw = sd * xW, yb = -HF, yt = -2.5, ys1 = -3.1, ys2 = -4.0, c = ['#b3263a', '#7b3fd0'][i % 2];
      s += poly([P(xf, yt, za), P(xf, yt, zb), P(xw, yt, zb), P(xw, yt, za)], '#3a1f55');
      s += poly([P(xf, yt, za), P(xf, yt, zb), P(xf, yb, zb), P(xf, yb, za)], c, 'stroke="rgba(0,0,0,.35)" stroke-width="1"');
      s += poly([P(xf, ys2, za + 0.15), P(xf, ys2, zb - 0.15), P(xf, ys1, zb - 0.15), P(xf, ys1, za + 0.15)], '#fff1b0', `class="slotscr ${i % 2 ? 'b' : ''}"`);
      s += poly([P(xf, -2.5, za + 0.2), P(xf, -2.5, zb - 0.2), P(xf, -2.1, zb - 0.25), P(xf, -2.1, za + 0.25)], '#ffd45c', 'class="topper"');
      s += poly([P(xf, -4.5, za + 0.1), P(xf, -4.5, zb - 0.1), P(xf, -4.35, zb - 0.1), P(xf, -4.35, za + 0.1)], '#f5c84c');
    });
  });
  s += `<g class="beam"><polygon points="195,30 120,760 270,760" fill="url(#bm)"/></g><g class="beam r"><polygon points="195,30 260,760 360,760" fill="url(#bm2)"/></g>`;
  s += `<ellipse cx="195" cy="34" rx="70" ry="40" fill="url(#glow)" class="chand"/>`;
  s += `<g><line x1="195" y1="0" x2="195" y2="16" stroke="#d9a441" stroke-width="2"/><path d="M160 26Q195 46 230 26" fill="none" stroke="#d9a441" stroke-width="3"/><path d="M170 22Q195 36 220 22" fill="none" stroke="#ffd96a" stroke-width="2"/>${[164, 176, 188, 202, 214, 226].map((x, i) => `<path d="M${x} ${26 - Math.abs(i - 2.5) * 2 + 6}l3 7-3 7-3-7z" fill="#fff6e0" opacity=".9"/>`).join('')}<circle cx="195" cy="18" r="4" fill="#ffd96a"/></g>`;
  s += `<rect width="390" height="760" fill="url(#vig)"/>`;
  return s;
}
$('bg').innerHTML = hallSvg();
for (let i = 0; i < 14; i++) { const e = document.createElement('i'); e.style.left = (Math.random() * 100) + '%'; e.style.top = (8 + Math.random() * 80) + '%'; e.style.animationDelay = (Math.random() * 2.6).toFixed(2) + 's'; $('sparks').appendChild(e); }

/* ---- 遊びの一覧 ---- */
const LV4 = ['かんたん', 'ふつう', 'むずかしい', 'げきむず'], M4 = [2, 3, 4, 6];
const HL = [1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24, 32];
const GAMES = {
  jan: { name: 'じゃんけん', desc: 'もっちーディーラーと、カードでじゃんけん勝負！ グー・チョキ・パーのカードを1まいえらんでね。勝つと×2。', mult: [2] },
  cup: { name: 'カップあて', desc: 'もっちーがテーブルの上でカップをまぜるよ。ちびもっちーが入ったカップを、目で追ってさがそう。', mult: M4, sub: ['カップ3こ・ゆっくり', 'カップ3こ・はやい', 'カップ4こ・はやい', 'カップ5こ・とてもはやい'],
    conf: [{ n: 3, ms: 430, sw: 5, dbl: 0 }, { n: 3, ms: 270, sw: 8, dbl: 0 }, { n: 4, ms: 230, sw: 10, dbl: 0.25 }, { n: 5, ms: 185, sw: 13, dbl: 0.4 }] },
  stop: { name: 'ぴったりストップ', desc: 'テーブルのタイマーで勝負。2秒たつと数字がかくれるよ。ズレ±0.5秒でクリア、±0.05秒の「ぴったり」は倍率2倍！', mult: M4, sub: ['5秒でとめる', '10秒でとめる', '15秒でとめる', '20秒でとめる'], conf: [5, 10, 15, 20] },
  hilo: { name: 'ハイ＆ロー', desc: 'もっちーが配るカードの、つぎの数字は上か下か。当てるほど倍率アップ。いつでもやめて受け取れるよ。', hl: true },
  tsumi: { name: 'もっちーつみ', desc: 'テーブルの上で、うごくおもちをタップで落として積もう。ずれた分は切れちゃうよ。', mult: M4, sub: ['5だん積む', '8だん積む', '12だん積む', '16だん積む'], conf: [5, 8, 12, 16] },
  hanno: { name: 'はんのうテスト', desc: 'テーブルのランプが光ったら、すぐタップ。はやすぎはフライング。', mult: M4, sub: ['0.50秒いない', '0.40秒いない', '0.32秒いない', '0.26秒いない'], conf: [0.5, 0.4, 0.32, 0.26] },
};
GAMES.roul = { name: 'ルーレット', desc: '本物のカジノと同じルール（0〜36）。数字・線・角・外がわの好きな所にチップを置いてね。何か所でもOK。ストレートは36倍！' };
ICON.roul = `<svg viewBox="0 0 64 64"><circle cx="32" cy="34" r="25" fill="#7a4a22" stroke="#6b5650" stroke-width="2.4"/><circle cx="32" cy="34" r="20" fill="#221f33"/>${[...Array(12)].map((_, i) => { const a0 = i * Math.PI / 6, a1 = a0 + Math.PI / 6; const p = (a, r) => [32 + Math.cos(a) * r, 34 + Math.sin(a) * r].map((v) => v.toFixed(1)).join(' '); return `<path d="M${p(a0, 20)}A20 20 0 0 1 ${p(a1, 20)}L${p(a1, 12)}A12 12 0 0 0 ${p(a0, 12)}Z" fill="${i === 0 ? '#1d8a5a' : i % 2 ? '#d83a4a' : '#221f33'}"/>`; }).join('')}<circle cx="32" cy="34" r="11" fill="#ffd45c" stroke="#b8822a" stroke-width="1.5"/><path d="M32 26v16M24 34h16" stroke="#b8822a" stroke-width="2.4" stroke-linecap="round"/><path d="M44 12q4 2 4 6t-4 6-4-6 4-6z" fill="#fff" stroke="#6b5650" stroke-width="1.8"/></svg>`;
SCENE.roul = `<svg viewBox="0 0 300 140"><ellipse cx="96" cy="74" rx="78" ry="44" fill="#5a3417"/><ellipse cx="96" cy="70" rx="72" ry="40" fill="#7a4a22" stroke="#d9a441" stroke-width="2"/>${[...Array(18)].map((_, i) => { const a0 = i * Math.PI / 9, a1 = a0 + Math.PI / 9; const p = (a, r) => [96 + Math.cos(a) * r, 70 + Math.sin(a) * r * 0.55].map((v) => v.toFixed(1)).join(' '); return `<path d="M${p(a0, 62)}L${p(a1, 62)}L${p(a1, 42)}L${p(a0, 42)}Z" fill="${i === 0 ? '#1d8a5a' : i % 2 ? '#d83a4a' : '#221f33'}"/>`; }).join('')}<ellipse cx="96" cy="70" rx="38" ry="21" fill="#e0b050"/><ellipse cx="150" cy="50" rx="7" ry="6" fill="#fff" stroke="#6b5650" stroke-width="1.6"/><g transform="translate(186 34)">${[...Array(12)].map((_, c) => [0, 1, 2].map((r) => `<rect x="${c * 8.5}" y="${r * 17}" width="8.5" height="17" fill="${(c + r) % 2 ? '#d83a4a' : '#221f33'}" stroke="#fff" stroke-width=".6"/>`).join('')).join('')}<rect x="0" y="54" width="102" height="14" fill="#1d6a4a" stroke="#fff" stroke-width=".6"/><circle cx="30" cy="25" r="7" fill="#e8434f" stroke="#fff" stroke-width="2"/><circle cx="64" cy="8" r="7" fill="#2e9e63" stroke="#fff" stroke-width="2"/></g></svg>`;

/* =========================================================
 * Mカード（Eカードのオマージュ。もっちーの世界：おうさま・むらびと・ねずみ）
 *   おうさまチーム：おうさま×1・むらびと×4 ／ ねずみチーム：ねずみ×1・むらびと×4
 *   おうさま＞むらびと、むらびと＞ねずみ、ねずみ＞おうさま、むらびとどうしは引き分け（カードを使って次のターンへ）
 *   1戦／3戦／12戦（3戦ごとにチーム交代）。コインは1戦ごと：
 *     おうさまチーム 勝つと＋1倍・負けると−5倍 ／ ねずみチーム 勝つと＋5倍・負けると−1倍（お互いに公平な形）
 *   もっちーの強さ：かんたん＝顔に出る ／ ふつう＝ランダム ／ むずかしい＝クセを読む ／ げきむず＝読んだうえに、うその顔もする
 * ========================================================= */
const MINK = '#6b5650';
function mcSvg(k) {
  const body = (extra) => `<path d="M14 56Q12 30 40 28Q68 30 66 56Q66 68 40 68Q14 68 14 56Z" fill="#fffaf2" stroke="${MINK}" stroke-width="2.6"/><circle cx="32" cy="50" r="2.4" fill="${MINK}"/><circle cx="48" cy="50" r="2.4" fill="${MINK}"/><ellipse cx="26" cy="56" rx="4" ry="2.4" fill="#ffb3c4"/><ellipse cx="54" cy="56" rx="4" ry="2.4" fill="#ffb3c4"/>${extra}`;
  if (k === 'king') return `<svg viewBox="0 0 80 80"><path d="M10 66Q8 40 22 34L58 34Q72 40 70 66Z" fill="#d83a4a" stroke="#7a1a24" stroke-width="2"/>${body('<path d="M37 55q3 2.4 6 0" fill="none" stroke="#6b5650" stroke-width="2" stroke-linecap="round"/>')}<path d="M24 30l3-16 8 9 5-12 5 12 8-9 3 16z" fill="#ffd45c" stroke="#b8822a" stroke-width="2" stroke-linejoin="round"/><circle cx="40" cy="22" r="2.6" fill="#e8434f"/></svg>`;
  if (k === 'mura') return `<svg viewBox="0 0 80 80">${body('<path d="M36 55q4 3 8 0" fill="none" stroke="#6b5650" stroke-width="2" stroke-linecap="round"/><path d="M18 62q22 10 44 0" fill="none" stroke="#5aa86a" stroke-width="5" stroke-linecap="round"/>')}<ellipse cx="40" cy="30" rx="24" ry="6" fill="#e0b46a" stroke="#9a6b2a" stroke-width="2"/><path d="M28 30q0-12 12-12t12 12z" fill="#e0b46a" stroke="#9a6b2a" stroke-width="2"/><path d="M28 27h24" stroke="#d83a4a" stroke-width="3"/></svg>`;
  return `<svg viewBox="0 0 80 80"><path d="M58 60q14 2 12-10" fill="none" stroke="#9a8fa8" stroke-width="3" stroke-linecap="round"/><circle cx="22" cy="28" r="12" fill="#b9b2c4" stroke="${MINK}" stroke-width="2.4"/><circle cx="22" cy="28" r="6.5" fill="#ffc2d4"/><circle cx="58" cy="28" r="12" fill="#b9b2c4" stroke="${MINK}" stroke-width="2.4"/><circle cx="58" cy="28" r="6.5" fill="#ffc2d4"/><path d="M14 56Q12 32 40 32Q68 32 66 56Q66 68 40 68Q14 68 14 56Z" fill="#cfc8d8" stroke="${MINK}" stroke-width="2.6"/><circle cx="32" cy="50" r="2.6" fill="${MINK}"/><circle cx="48" cy="50" r="2.6" fill="${MINK}"/><ellipse cx="40" cy="56" rx="3.4" ry="2.6" fill="#ff8fb0"/><path d="M20 56h10M20 60l10-2M60 56H50M60 60l-10-2" stroke="${MINK}" stroke-width="1.4" stroke-linecap="round"/></svg>`;
}
const MCN = { king: 'おうさま', mura: 'むらびと', mouse: 'ねずみ' };
const TEAM = { king: 'おうさまチーム', mouse: 'ねずみチーム' };
GAMES.mcard = { name: 'Mカード', desc: 'おうさま・むらびと・ねずみの3すくみ。おうさまはむらびとに、むらびとはねずみに、ねずみはおうさまに勝つ。むらびとどうしは引き分けで、次のターンへ。ねずみチームで勝つと5倍！', gain: () => (G.bet ? `おうさまの時<br>最大 <b class="dn">−${G.bet * 5}</b>` : 'むりょう<br>1戦勝つと <b>＋1</b>'), sub: ['もっちーは顔に出ちゃう', 'もっちーはポーカーフェイス', 'もっちーがクセを読んでくる', 'クセを読んで、うその顔もする'] };
ICON.mcard = `<svg viewBox="0 0 64 64"><g transform="rotate(-14 20 40)"><rect x="6" y="14" width="28" height="40" rx="5" fill="#fff" stroke="${MINK}" stroke-width="2"/><g transform="translate(6 18) scale(.35)">${mcSvg('mouse').replace(/<\/?svg[^>]*>/g, '')}</g></g><g transform="rotate(12 44 36)"><rect x="30" y="10" width="28" height="40" rx="5" fill="#fff" stroke="${MINK}" stroke-width="2"/><g transform="translate(30 14) scale(.35)">${mcSvg('king').replace(/<\/?svg[^>]*>/g, '')}</g></g></svg>`;
SCENE.mcard = (() => {
  // おうさま（上）→ むらびと（左下）→ ねずみ（右下）→ おうさま … と、矢印の先に勝つ
  const C = { king: [150, 40], mura: [58, 128], mouse: [242, 128] }, W = 58, H = 74;
  const card = (k) => { const [cx, cy] = C[k], x = cx - W / 2, y = cy - H / 2; return `<rect x="${x}" y="${y}" width="${W}" height="${H}" rx="9" fill="#fff" stroke="#e8dccb" stroke-width="2"/><g transform="translate(${x + 6} ${y + 2}) scale(.58)">${mcSvg(k).replace(/<\/?svg[^>]*>/g, '')}</g><text x="${cx}" y="${y + H - 8}" text-anchor="middle" font-size="11" font-weight="900" fill="#2a1d45">${MCN[k]}</text>`; };
  const arrow = (a, b) => {
    const [ax, ay] = C[a], [bx, by] = C[b], L = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / L, uy = (by - ay) / L, m = 46;
    const x1 = ax + ux * m, y1 = ay + uy * m, x2 = bx - ux * m, y2 = by - uy * m, mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    const ox = mx - 150, oy = my - 99, ol = Math.hypot(ox, oy), lx = mx + ox / ol * 15, ly = my + oy / ol * 15;
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#ffd45c" stroke-width="4.5" stroke-linecap="round" marker-end="url(#mcAh)"/><text x="${lx}" y="${ly + 4}" text-anchor="middle" font-size="12" font-weight="900" fill="#ffd45c" stroke="#2a1d45" stroke-width="3" paint-order="stroke">かつ</text>`;
  };
  return `<svg viewBox="0 0 300 170" style="height:146px"><defs><marker id="mcAh" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto"><path d="M0 0L10 5L0 10z" fill="#ffd45c"/></marker></defs>${arrow('king', 'mura')}${arrow('mura', 'mouse')}${arrow('mouse', 'king')}${card('king')}${card('mura')}${card('mouse')}</svg>`;
})();
GAMES.race = { name: 'もっちーレース', desc: 'もっちーたちの競馬！ 出馬表（能力・調子・オッズ）を見て馬券を買って、レースを観戦しよう。単勝・複勝・馬連・ワイド・馬単・3連複・3連単。オッズは本物と同じく、みんなが買った割合で決まるよ。', gain: () => (G.bet ? `1まいあたり<br><b>${G.bet}</b>まい` : 'むりょう<br>当たると <b>＋1</b>') };
ICON.race = `<svg viewBox="0 0 64 64"><ellipse cx="34" cy="56" rx="20" ry="3.5" fill="rgba(0,0,0,.18)"/><path d="M6 30h10M3 38h12M8 46h8" stroke="#c9bce0" stroke-width="3" stroke-linecap="round"/><path d="M18 50Q16 24 36 22Q56 24 56 44Q56 54 38 54Q20 54 18 50Z" fill="#fffaf2" stroke="#6b5650" stroke-width="2.6"/><path d="M27 26Q36 12 50 24Q56 28 60 27" fill="#e8323c" stroke="#6b5650" stroke-width="2.2" stroke-linejoin="round"/><rect x="22" y="36" width="12" height="10" rx="2" fill="#fff" stroke="#6b5650" stroke-width="1.8"/><text x="28" y="44.5" text-anchor="middle" font-size="9" font-weight="900" fill="#2a1d45">3</text><circle cx="44" cy="36" r="2.2" fill="#6b5650"/><circle cx="52" cy="36" r="2.2" fill="#6b5650"/><ellipse cx="46" cy="42" rx="3" ry="1.8" fill="#ffb3c4"/><path d="M28 54l-4 6M44 54l5 5" stroke="#6b5650" stroke-width="3" stroke-linecap="round"/></svg>`;
SCENE.race = (() => {
  const m = (x, y, body, cap, n, s) => `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cx="0" cy="17" rx="15" ry="3" fill="rgba(0,0,0,.25)"/><path d="M-6 12l-5 6M7 12l6 5" stroke="#6b5650" stroke-width="3" stroke-linecap="round"/><path d="M-15 8Q-16 -12 0 -13Q16 -12 16 6Q16 14 0 14Q-14 14 -15 8Z" fill="${body}" stroke="#6b5650" stroke-width="2.2"/><path d="M-6 -11Q2 -22 13 -11Q17 -8 20 -8" fill="${cap}" stroke="#6b5650" stroke-width="2"/><rect x="-11" y="-2" width="9" height="8" rx="1.5" fill="#fff" stroke="#6b5650" stroke-width="1.4"/><text x="-6.5" y="4.6" text-anchor="middle" font-size="7" font-weight="900" fill="#2a1d45">${n}</text><circle cx="6" cy="-2" r="1.8" fill="#6b5650"/><circle cx="12" cy="-2" r="1.8" fill="#6b5650"/><path d="M-22 -4h-8M-24 4h-10" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".7"/></g>`;
  let rail = ''; for (let x = 0; x <= 300; x += 14) rail += `<rect x="${x}" y="40" width="3" height="10" fill="#fff"/>`;
  let rail2 = ''; for (let x = 6; x <= 300; x += 22) rail2 += `<rect x="${x}" y="118" width="4" height="16" fill="#fff"/>`;
  let st = ''; for (let x = 0; x < 300; x += 30) st += `<rect x="${x}" y="54" width="15" height="62" fill="rgba(255,255,255,.05)"/>`;
  return `<svg viewBox="0 0 300 140"><rect width="300" height="40" fill="#8fd0f0"/><path d="M0 40V24q30-14 60-4t60-2 60 4 60-6 60 2V40z" fill="#5c9e5a"/><rect y="40" width="300" height="100" fill="#3e9a4a"/>${st}<rect y="38" width="300" height="3" fill="#fff"/>${rail}<rect x="220" y="14" width="4" height="40" fill="#fff"/><rect x="214" y="12" width="16" height="8" fill="#e8323c"/>${m(205, 66, '#ffc3d6', '#f59ac0', 8, 1.15)}${m(150, 86, '#fffaf2', '#e8323c', 3, 1.25)}${m(88, 100, '#e8c486', '#f2d33a', 5, 1.3)}<rect y="116" width="300" height="3" fill="#fff"/>${rail2}</svg>`;
})();
const ORDER = ['race', 'roul', 'mcard', 'jan', 'cup', 'stop', 'hilo', 'tsumi', 'hanno'];
$('tiles').innerHTML = ORDER.map((k) => `<button class="tile" data-g="${k}"><em>${ICON[k]}</em><span>${GAMES[k].name}</span></button>`).join('');
// いちばん下まで見たら、スクロールの案内を消す
const scrH = () => { const t = $('tiles'); $('scrH').classList.toggle('off', t.scrollTop + t.clientHeight >= t.scrollHeight - 6); };
$('tiles').addEventListener('scroll', scrH, { passive: true }); requestAnimationFrame(scrH);
const toast = (t) => { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 1800); };
let pick = null;
$('tiles').addEventListener('click', (e) => {
  const b = e.target.closest('[data-g]'); if (!b) return; pick = b.dataset.g; const g = GAMES[pick];
  $('askImg').innerHTML = SCENE[pick]; $('askT').textContent = g.name; $('askD').textContent = g.desc;
  $('ask').classList.add('on'); $('hs').textContent = g.name + '、いいね〜！'; ME.k = 0.5; setTimeout(() => { ME.k = 0; }, 400);
});
$('no').onclick = () => { $('ask').classList.remove('on'); $('hs').textContent = 'どれにしようかな〜？'; };
$('yes').onclick = async () => {
  $('ask').classList.remove('on'); $('hs').textContent = 'いってきま〜す！';
  openGame(pick); $('ttl').textContent = GAMES[pick].name;
  await new Promise(requestAnimationFrame);
  $('game').classList.add('on'); clearTimeout(hallT); hallT = setTimeout(() => { if ($('game').classList.contains('on')) $('hall').classList.add('zoom'); }, 450);
};
let hallT = 0;
