/**
 * mochi.js — 案内キャラ「もっちー」
 *  ・その日はじめてアプリを開いたら、ポンッと登場してあいさつ（2回目からは最初から座っている）
 *  ・タップすると「何について知りたい？」。選んだことを、画面の状態に合わせて案内する（押す場所は矢印と、ボタンの内側の光）
 *  ・ドラッグで好きな場所へ動かせる（端末ごとに覚える）
 *  ・しばらく操作しないと、たまにひと言しゃべる
 *  ・下のメニューの「もっちー」で呼ぶ／帰す。マイページで表示しない、管理者は全員分を止められる
 * 注文・取消などのデータには一切さわらない（見た目と案内だけ）。
 */
import { state, isAdminDevice, hasOrder, isLocked, local, uiPref } from './store.js';
import { KEYS, MOCHI_API_URL } from './config.js';
import '../mochi/shared/body.js'; // もっちーの体・顔・色（へや・カジノと共通。window.MochiBody）
import { todayKey, addDays, weekday, noticeMatchesDate } from './util.js';
import { chatToday, sceneLine } from './mochiLines.js'; // しゃべる文章（設定 › もっちー › せりふ）

const W = 120, H = 130;          // もっちーの描画枠（CSSピクセル）
const UNIT = H / 4.8, GY = H * 0.86;
const HIT_W = 74, HIT_H = 58;    // タップ・ドラッグを受ける範囲（体のあたりだけ）
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeIn = (t) => t * t * t;
const settle = (u, amt, freq) => amt * Math.exp(-5 * u) * Math.cos(u * (freq || 15));
const reduceMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------------- 形・顔・色（へや・カジノと同じ body.js で描く） ---------------- */
const MB = window.MochiBody;
const BODY = MB.create();
const { OFF, TOP } = MB;

/* ---------------- 着せかえ（もっちーのへやで選んだ色と装飾品） ----------------
 * 色は body.js でそのまま描く。装飾品は、へやで作った「止まった絵」（mochi/shared/look-image.js）を重ねるだけ
 * （お弁当画面では、重い装飾品の描き方を読み込まない）。絵の決まりは look-image.js の VER と同じ番号のときだけ使う */
export const LOOK_VER = 2;
let look = { color: 'white', img: null, meta: null, src: '' };
/** もっちーのコイン・持ち物・着せかえの持ち主のID（メンバーID。管理者の端末は ADMIN）。
 *  全員リセット（設定 › もっちー）をすると、うしろに _r＋日時 が付いて、別の人＝まっさらな記録になる（前の記録はサーバーに残る） */
export function mochiUserId() {
  const b = isAdminDevice() ? 'ADMIN' : state.me, r = state.settings && state.settings.mochiReset;
  return b ? b + (r ? '_r' + r : '') : '';
}
/** この端末に控えてある着せかえを使う（へやを使える設置で、この端末を使っている人の分だけ） */
export function applyCachedLook() {
  let rec = null;
  try { rec = local.load(KEYS.mochiLook); } catch (e) { rec = null; }
  setMochiLook(MOCHI_API_URL && rec && rec.id && rec.id === mochiUserId() ? rec : null);
}
/** rec = { color, url, meta, src, ver }（mochiHost.js から。null なら元のしろいもっちー） */
export function setMochiLook(rec) {
  const ok = rec && (rec.ver === LOOK_VER);
  const color = ok && MB.COLORS[rec.color] ? rec.color : 'white';
  const src = ok ? rec.src || '' : '';
  if (src && src === look.src && color === look.color) return;
  look = { color, img: null, meta: null, src };
  if (ok && rec.url && rec.meta) {
    const im = new Image();
    im.onload = () => { if (look.src === src) { look.img = im; look.meta = rec.meta; if (root && !root.hidden) render(); } };
    im.src = rec.url;
  }
  if (root && !root.hidden) render();
}
/** 装飾品の絵の1こまを、今の体の座標に描く（tf：こまごとの動かし方） */
function accLayer(name, tf) {
  const m = look.meta, im = look.img;
  if (!m || !im || m.has.indexOf(name) < 0) return;
  const i = m.groups.indexOf(name), F = m.frame, fw = F.x1 - F.x0, fh = F.y1 - F.y0, tw = Math.ceil(fw * m.ppu), th = Math.ceil(fh * m.ppu);
  g.save();
  if (tf && tf() === false) { g.restore(); return; }
  g.drawImage(im, i * tw, 0, tw, th, F.x0, F.y0, fw, fh);
  g.restore();
}

/* ---------------- 動き ---------------- */
const P = { x: 0, y: 0, sx: 1, sy: 1, tilt: 0, rotY: 0, aLz: 0, aLx: 0, aRz: 0, aRx: 0, scale: 1, visible: false, hang: 0, swing: 0, dangle: 0, fly: 0 };
let swingV = 0;
let expr = 'normal', exprAct = null, act = null, now = 0;
const poke = { v: 0, s: 0 };
let blinkUntil = 0, nextBlink = 1.5;
const faceNow = { expr: 'normal', blink: false };
const once = (a, key, fn) => { if (!a[key]) { a[key] = true; fn(); } };

const POSES = {
  wave: { d: 2.2, expr: 'happy', f: (t, p) => { p.aRz = 2.35 + 0.42 * Math.sin(t * 11); p.aRx = -0.25; p.tilt = 0.07 * Math.sin(t * 3); } },
  jump: { d: 1.35, expr: 'happy', f: (t, p) => {
    if (t < 0.25) { const u = t / 0.25; p.sy = 1 - 0.2 * ease(u); p.sx = 1 + 0.12 * ease(u); }
    else if (t < 0.9) { const u = (t - 0.25) / 0.65; p.y = 0.9 * 4 * u * (1 - u); p.sy = 1 + 0.12 * Math.sin(Math.PI * u); p.sx = 1 - 0.07 * Math.sin(Math.PI * u); p.aLz = -2.2 * Math.sin(Math.PI * u); p.aRz = 2.2 * Math.sin(Math.PI * u); }
    else { const u = (t - 0.9) / 0.45; const k = settle(u, 1); p.sy = 1 - 0.22 * k; p.sx = 1 + 0.13 * k; }
  } },
  spin: { d: 1.3, expr: 'happy', f: (t, p) => { const u = t / 1.3; p.rotY = ease(u) * Math.PI * 2; p.y = 0.4 * Math.sin(Math.PI * u); p.aLz = -0.9 * Math.sin(Math.PI * u); p.aRz = 0.9 * Math.sin(Math.PI * u); } },
  tilt: { d: 2.0, expr: 'surprise', f: (t, p) => { const u = Math.min(1, t / 0.45) * (t > 1.6 ? Math.max(0, 1 - (t - 1.6) / 0.4) : 1); p.tilt = 0.3 * ease(u); p.rotY = 0.28 * ease(u); p.aRz = 0.6 * u; } },
  shy: { d: 2.4, expr: 'shy', f: (t, p) => { p.aLx = p.aRx = -0.7; p.aLz = 0.3 + 0.12 * Math.sin(t * 9); p.aRz = -0.3 - 0.12 * Math.sin(t * 9); p.rotY = 0.35 * Math.sin(t * 2.4); p.tilt = 0.08 * Math.sin(t * 2.4); } },
  guts: { d: 1.6, expr: 'sparkle', f: (t, p) => {
    if (t < 0.22) { const u = t / 0.22; p.sy = 1 - 0.12 * u; p.sx = 1 + 0.07 * u; }
    else { const u = Math.min(1, (t - 0.22) / 0.18); const sh = 0.12 * Math.sin(t * 34) * Math.exp(-(t - 0.22) * 3); p.aLz = -2.75 * u + sh; p.aRz = 2.75 * u - sh; if (t < 0.7) { const v = (t - 0.22) / 0.48; p.y = 0.35 * Math.sin(Math.PI * v); } }
  } },
  sleep: { d: 4.0, expr: 'sleep', f: (t, p) => { const u = Math.min(1, t / 0.6) * (t > 3.6 ? Math.max(0, 1 - (t - 3.6) / 0.4) : 1); p.tilt = 0.2 * ease(u); p.sy = 1 + 0.045 * Math.sin(t * 1.7) * u; p.aLz = 0.15 * u; p.aRz = -0.15 * u; } },
  point: { d: 1.8, expr: 'happy', f: (t, p) => { const u = Math.min(1, t / 0.3); p.aRz = 1.6 * u + 0.12 * Math.sin(t * 8); p.tilt = -0.05 * u; } },
};

/* 登場・退場：ポンッ */
const POP_IN = { d: 1.2, f: (t, p, a) => {
  once(a, 'puff', () => { puff(0, 0.85, 10, 0.95); });
  p.visible = t > 0.1;
  const u = Math.max(0, t - 0.1);
  p.scale = clamp(1 - Math.exp(-7 * u) * Math.cos(u * 13), 0, 2);
  p.sy = 1 + 0.12 * Math.exp(-6 * u) * Math.sin(u * 20);
  p.aLz = -1.6 * Math.exp(-4 * u); p.aRz = 1.6 * Math.exp(-4 * u);
  if (t > 0.18) once(a, 'stars', () => burstAt(0, 1.3, 12));
  exprAct = t < 0.6 ? 'surprise' : 'happy';
} };
const POP_OUT = { d: 0.9, f: (t, p, a) => {
  p.aRz = 2.3 + 0.4 * Math.sin(t * 11); exprAct = 'happy';
  if (t > 0.35) { const u = Math.min(1, (t - 0.35) / 0.22); p.sy = 1 - 0.18 * u; p.sx = 1 + 0.1 * u; }
  if (t > 0.57) { once(a, 'puff', () => puff(0, 0.85, 10, 0.95)); p.scale = Math.max(0, 1 - easeIn(Math.min(1, (t - 0.57) / 0.16))); }
  p.visible = t < 0.73;
} };

/* 落とされて「ぐへっ」→ ぷるぷる首を振って、にっこり */
const GUHE = { d: 2.2, f: (t, p, a) => {
  once(a, 'dust', () => { dust(); word('ぐへっ'); });
  if (t < 1.0) { const u = t; const k = Math.exp(-3.2 * u) * Math.cos(u * 11); p.sy = 1 - 0.42 * k; p.sx = 1 + 0.3 * k; p.aLz = 0.5 * (1 - u); p.aRz = -0.5 * (1 - u); exprAct = 'guhe'; }
  else if (t < 1.75) { const u = (t - 1.0) / 0.75; p.rotY = 0.45 * Math.sin(u * Math.PI * 4) * (1 - u); exprAct = 'sad'; }
  else exprAct = 'happy';
} };

function play(name, onEnd) {
  if (act && act.full && name !== 'out' && name !== 'in') return false;
  if (name === 'in') act = { full: true, a: POP_IN, t0: now, end: onEnd };
  else if (name === 'out') act = { full: true, a: POP_OUT, t0: now, end: onEnd };
  else if (name === 'guhe') act = { full: true, a: GUHE, t0: now, end: onEnd };
  else act = { full: false, a: POSES[name], t0: now, end: onEnd };
  wake();
  return true;
}

function base(t) {
  return { x: 0, y: 0, sx: 1 - 0.012 * Math.sin(t * 2.4), sy: 1 + 0.025 * Math.sin(t * 2.4), tilt: 0.025 * Math.sin(t * 0.9), rotY: 0.12 * Math.sin(t * 0.55), aLz: -0.06 * Math.sin(t * 2.4), aLx: 0, aRz: 0.06 * Math.sin(t * 2.4), aRx: 0, scale: 1, visible: P.visible };
}
const PKEYS = ['x', 'y', 'sx', 'sy', 'tilt', 'rotY', 'aLz', 'aLx', 'aRz', 'aRx', 'scale'];
function update(dt) {
  const b = base(now);
  let target = b, w = 0;
  exprAct = null;
  if (act) {
    const t = now - act.t0;
    const p = Object.assign({}, b);
    if (!act.full) { p.sy = 1; p.sx = 1; p.rotY = 0; p.tilt = 0; p.aLz = 0; p.aRz = 0; }
    act.a.f(Math.min(t, act.a.d), p, act);
    if (act.a.expr) exprAct = act.a.expr;
    w = act.full ? 1 : Math.min(1, t / 0.18) * Math.min(1, Math.max(0, (act.a.d - t) / 0.25));
    target = p;
    if (act.full) P.visible = p.visible;
    if (t >= act.a.d) { const e = act.end; act = null; if (e) e(); }
  }
  for (const k of PKEYS) P[k] = lerp(b[k], target[k], w);
  // つままれている（落ちている途中も）：体全体がたてにのびて、手足をわたわた。頭のてっぺんを中心に、動かす向きと逆に揺れる
  const hangT = (drag && drag.moved) || (tween && tween.fall) ? 1 : 0;
  P.hang += (hangT - P.hang) * Math.min(1, dt * 12);
  if (P.hang > 0.01) {
    const h = P.hang;
    P.sy = lerp(P.sy, 1.2, h); P.sx = lerp(P.sx, 0.88, h);
    P.aLz = lerp(P.aLz, -0.9 + 0.55 * Math.sin(now * 19), h); P.aRz = lerp(P.aRz, 0.9 + 0.55 * Math.sin(now * 19 + 1.3), h);
    P.dangle = h; P.tilt = lerp(P.tilt, 0, h); P.rotY = lerp(P.rotY, 0, h);
    if (h > 0.5) exprAct = 'wawa';
  } else P.dangle = 0;
  // 下から出てくる画面：潜るときは両手をあげてするっと。顔を出しているときは、両手を画面のふちにかける。出てくるときはばんざい
  if (peek && peek.phase === 'sink') { P.aLz = -2.3; P.aRz = 2.3; P.sx = 0.94; P.sy = 1.08; if (!exprAct) exprAct = 'wink'; }
  else if (peek) { P.aLz = -1.2 + 0.04 * Math.sin(now * 3); P.aRz = 1.2 - 0.04 * Math.sin(now * 3 + 1); P.tilt = 0.06 * Math.sin(now * 1.3); P.rotY *= 0.5; P.sx = 1; P.sy = 1; if (!exprAct && peek.r < 0.97) exprAct = 'surprise'; }
  if (emerge) { const u = Math.min(1, (now - emerge.t0) / emerge.d); P.aLz = -1.5 * (1 - u * 0.6); P.aRz = 1.5 * (1 - u * 0.6); if (!exprAct) exprAct = 'happy'; }
  if (drag && drag.moved && performance.now() - (drag.lastMove || 0) > 90) drag.vx *= Math.pow(0.001, dt); // 指を止めたら揺れも止まっていく
  const vx = drag && drag.moved ? drag.vx : 0;
  swingV += (clamp(vx * 0.0016, -0.75, 0.75) - P.swing) * 60 * dt - swingV * 6 * dt;
  P.swing += swingV * dt;
  if (!drag || !drag.moved) P.swing *= Math.pow(0.02, dt);
  poke.v += (-poke.s * 160 - poke.v * 9) * dt; poke.s += poke.v * dt;
  P.sy *= 1 - poke.s; P.sx *= 1 + poke.s * 0.6;
  if (now > nextBlink) { blinkUntil = now + 0.12; nextBlink = now + 2.2 + Math.random() * 3; }
  const ex = exprAct || expr;
  faceNow.expr = ex; faceNow.blink = now < blinkUntil && ex !== 'wawa' && ex !== 'guhe';
}

/* 煙・星 */
const parts = [], clouds = [];
function burstAt(x, y, n) { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, sp = 1.2 + Math.random() * 1.4; parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp + 0.6, life: 0.6 + Math.random() * 0.4, age: 0, c: ['#ffd84d', '#ffb3e6', '#9ff3ff', '#ffffff'][i % 4] }); } }
function puff(x, y, n, R) { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + Math.random() * 0.4; clouds.push({ x: x + Math.cos(a) * R * 0.45, y: y + Math.sin(a) * R * 0.45, vx: Math.cos(a) * 1.1, vy: Math.sin(a) * 0.9 + 0.3, r0: 0.3, r1: 0.5 + Math.random() * 0.18, age: 0, life: 0.6 + Math.random() * 0.2 }); } clouds.push({ x, y, vx: 0, vy: 0.2, r0: 0.5, r1: 0.9, age: 0, life: 0.5 }); }
function dust() { [-1, 1].forEach((s) => { for (let i = 0; i < 4; i++) clouds.push({ x: s * (0.7 + i * 0.12), y: 0.08, vx: s * (1.4 + Math.random()), vy: 0.3 + Math.random() * 0.3, r0: 0.1, r1: 0.22 + Math.random() * 0.12, age: 0, life: 0.55 + Math.random() * 0.25, dust: 1 }); }); }
/** 「ぐへっ」などの文字（もっちーの頭の上にポンッと出る） */
function word(w) {
  const s = document.createElement('span');
  s.className = 'mochi-word'; s.textContent = w; s.setAttribute('aria-hidden', 'true');
  s.style.left = Math.round(curX + W / 2) + 'px'; s.style.top = Math.round(curY + GY - TOP * UNIT - 4) + 'px';
  if (root && root.classList.contains('on-sheet')) s.classList.add('on-sheet');
  document.body.appendChild(s); setTimeout(() => s.remove(), 1150);
}
function stepParts(dt) {
  for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.age += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy -= 3 * dt; if (q.age > q.life) parts.splice(i, 1); }
  for (let i = clouds.length - 1; i >= 0; i--) { const q = clouds[i]; q.age += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 1 - dt * 3; q.vy *= 1 - dt * 3; if (q.age > q.life) clouds.splice(i, 1); }
}

/* ---------------- 描く ---------------- */
let root = null, cv = null, g = null, hit = null, sayEl = null;
function render() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const cx = W / 2;
  const toS = (x, y) => [cx + x * UNIT, GY - y * UNIT];
  if (P.visible) {
    if (P.hang < 0.5) { const s = Math.max(0.3, 1 - P.y / 2.6) * P.scale; const [sx, sy] = toS(P.x, 0); g.fillStyle = `rgba(30,70,60,${0.2 * Math.max(0.25, 1 - P.y / 2)})`; g.beginPath(); g.ellipse(sx, sy, 1.05 * UNIT * s, 0.2 * UNIT * s, 0, 0, 7); g.fill(); }
    const [fx, fy] = toS(P.x, P.y);
    g.save(); g.translate(fx, fy);
    // つままれているときは、頭のてっぺんを中心に揺れる。はじいて飛んでいる間は少し回る
    const piv = TOP * UNIT * P.sy * P.scale;
    if (Math.abs(P.swing) > 0.001) { g.translate(0, -piv); g.rotate(P.swing); g.translate(0, piv); }
    g.rotate(-P.tilt);
    if (P.fly) { g.translate(0, -piv * 0.5); g.rotate(P.fly); g.translate(0, piv * 0.5); }
    const cr = Math.cos(P.rotY), sr = Math.sin(P.rotY);
    g.scale(P.sx * P.scale * UNIT * (1 - 0.07 * Math.abs(sr)), P.sy * P.scale * UNIT);
    drawMochi(cr, sr);
    g.restore();
  }
  const cl = clouds.map((q) => { const u = q.age / q.life; const [x, y] = toS(q.x, q.y); return { x, y, r: lerp(q.r0, q.r1, 1 - Math.pow(1 - u, 3)) * UNIT, a: 1 - u * u, d: q.dust }; });
  cl.forEach((c) => { g.globalAlpha = c.a; g.fillStyle = c.d ? 'rgba(170,160,140,.55)' : 'rgba(175,188,205,.7)'; g.beginPath(); g.arc(c.x, c.y, c.r + 1.5, 0, 7); g.fill(); });
  cl.forEach((c) => { g.globalAlpha = c.a; g.fillStyle = c.d ? '#efe9de' : '#ffffff'; g.beginPath(); g.arc(c.x, c.y, c.r, 0, 7); g.fill(); });
  for (const q of parts) { const [x, y] = toS(q.x, q.y); g.globalAlpha = 1 - q.age / q.life; g.fillStyle = q.c; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 1.2 : 3.4; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.fill(); }
  g.globalAlpha = 1;
}

/* 体（body.js）と、着せかえの装飾品の絵を、決まった順に重ねる */
function drawMochi(cr, sr) {
  const hand = () => { const h = MB.handPos(P.aRz, P.aRx, 1, cr), m = look.meta; g.translate(h[0] - m.hand[0], h[1] - m.hand[1]); };
  accLayer('b');
  accLayer('hb', hand);
  BODY.draw(g, { color: look.color, cr, sr, aL: P.aLz, aR: P.aRz, aLx: P.aLx, aRx: P.aRx, dangle: P.dangle, t: now, expr: faceNow.expr, blink: faceNow.blink, brow: !(look.img && look.meta && look.meta.brow) });
  accLayer('f0');
  // 顔の物：顔の絵と同じ動き（横を向くと寄って細くなり、うしろを向くと消える）
  accLayer('ff', () => { const a = Math.max(0, Math.min(1, cr * 2.5)); if (a < 0.01) return false; g.translate(sr * 0.62, 0); g.scale(0.6 + 0.4 * cr, 1); g.globalAlpha *= a; return true; });
  accLayer('f1');
  accLayer('fh', hand);
}

/* ---------------- 置き場所・ドラッグ ---------------- */
let pos = null;              // { x, y }＝画面の左上からの割合（ドラッグしたあと）。null は「おまかせ」
let curX = 0, curY = 0;
let tween = null;            // 落ちる・はじかれて飛ぶときの移動
let hop = null;              // 下のタブで画面を変えたとき：ぴょんと跳んで、その画面の場所へ
let peek = null;             // 下から出てくる画面：潜っている（sink）／画面のふちから顔を出している（peek）
let emerge = null;           // 画面が閉じたあと、元の場所の足もとから出てくる途中
let shadowEl = null;
function bounds() {
  const hdr = document.getElementById('appHeader');
  const nav = document.getElementById('bottomNav');
  const top = hdr ? hdr.getBoundingClientRect().bottom : 0;
  const bottom = nav ? nav.getBoundingClientRect().top : window.innerHeight;
  // 体（足もとから上へ約50px）がヘッダーと下のメニューのあいだに収まり、左右の端で体が切れないように
  return { minX: -14, maxX: window.innerWidth - W + 14, minY: top - (GY - 52), maxY: bottom - GY };
}
/** おまかせの場所：左下。どの画面でも同じ高さに立つ（画面を変えるたびに上下しないように）。
 *  高さは、下にある操作（発注一覧・注文の確認のボタンなど）のすぐ上。注文画面が「1画面」の端末は、注文ボタンの分だけ高い。
 *  それより背の高い操作がある画面だけ、隠さないように上へよける */
const FOOT_H = { slide: 82, normal: 121 };
const footH = () => (uiPref('orderMode', 'slide') === 'normal' ? FOOT_H.normal : FOOT_H.slide);
function autoSpot() {
  const b = bounds();
  const page = document.querySelector('main > .page:not([hidden])');
  const main = document.querySelector('main');
  let floor = b.maxY + GY - footH();
  if (page) {
    page.querySelectorAll('.page-foot, .sl-foot, .foot-bar').forEach((f) => {
      const r = f.getBoundingClientRect();
      if (r.width < 40 || r.height < 10 || r.left > window.innerWidth - 20 || r.right < 20) return;
      if (r.top < floor) floor = r.top;
    });
  }
  const left = main ? main.getBoundingClientRect().left : 0;
  return { x: left - 14, y: floor - GY + 4 };
}
/** ふだんの置き場所（ドラッグして置いた場所、なければおまかせ） */
function homeSpot() {
  const b = bounds();
  let x, y;
  if (pos) { x = pos.x * window.innerWidth; y = pos.y * window.innerHeight; }
  else { const a = autoSpot(); x = a.x; y = a.y; }
  return { x: clamp(x, b.minX, b.maxX), y: clamp(y, b.minY, b.maxY) };
}
function setPos(x, y) {
  curX = x; curY = y;
  if (root) root.style.transform = `translate3d(${Math.round(curX)}px, ${Math.round(curY)}px, 0)`;
  placeSay();
}
function place() {
  if (!root || drag || tween || peek || emerge || hop) return;
  const h = homeSpot();
  setPos(h.x, h.y);
}
/** 立つ場所が変わっていたら、ぴょんと跳んで移る（急に位置が飛ばないように）。わずかなずれは、そのまま合わせる */
function settleHome() {
  if (!root || drag || tween || peek || emerge || hop) return;
  const h = homeSpot();
  if (P.visible && Math.hypot(h.x - curX, h.y - curY) > 3) startHop();
  else place();
}

/* ---- 下から出てくる画面（確認など）：もっちーはその場で足もとへ潜り、画面の左上で後ろからひょこっと顔を出す。
 *      閉じると画面と一緒に引っこみ、元の場所の足もとからひょこっと出てくる。
 *      位置は毎フレーム、画面のふちに合わせる（せり上がる・下がる動きにそのまま付いていく）。
 *      画面が出ている・動いている間は、ふちより下にあるもっちーの部分を切り取って、画面の後ろにいるように見せる ---- */
const HID = TOP * UNIT + 12;  // 足もとからこれだけ下がると、全部隠れる
const PEEK_G = 15;            // 顔を出しているとき：画面のふちから足もとまで
const SINK_D = 0.24, RISE_D = 0.38;
const sheetEl = () => document.querySelector('.sheet-backdrop .sheet');                 // 閉じる途中も含む
const sheetOpenEl = () => document.querySelector('.sheet-backdrop:not(.closing) .sheet');
function sheetTopY() { const s = sheetEl(); return s ? s.getBoundingClientRect().top : Infinity; }
function setClip(bot) {
  const st = sheetTopY();
  if (st < window.innerHeight) bot = bot == null ? st : Math.min(bot, st);
  root.style.clipPath = bot == null ? '' : `inset(0 0 ${Math.max(0, Math.round(curY + H - bot))}px 0)`;
}
function setLayer(on) { root.classList.toggle('on-sheet', on); if (sayEl) sayEl.classList.toggle('on-sheet', on); checkDim(); }
/** 潜りはじめ・引っこみはじめ：案内の光と矢印をすぐ消す（顔を出したら／元の場所に戻ったら、案内し直す） */
function guidePause() { if (!guide) return; clearFocus(); guide.el = null; guide.key = null; guide.prevRect = null; placeArrow(); }
function stopSheetMotion() { peek = null; emerge = null; if (root) { root.style.clipPath = ''; setLayer(false); } }
/** 毎フレーム：画面が出た・閉じたのを見て、潜る／顔を出す／引っこむ／出てくる を進める */
function stepSheet(dt) {
  const open = !!sheetOpenEl();
  if (open && !peek && want && P.visible && !drag && !(tween && tween.fall)) startSink();
  else if (open && peek && peek.phase === 'peek') peek.target = 1;            // 引っこむ途中で、また画面が出た
  else if (!open && peek) {
    if (peek.phase === 'sink') { const cur = peek.cur; peek = null; startEmerge(cur); } // 潜っている途中で閉じた：顔は出さずに戻る
    else if (peek.target) { peek.target = 0; hideSay(); guidePause(); }
  }
  if (peek) stepPeek(dt);
  if (emerge) stepEmerge();
}
function startSink() {
  // 出てくる途中なら、そこから潜り直す
  let x = curX, gH = curY + GY, g0 = gH;
  if (emerge) { x = emerge.x; gH = emerge.g1; g0 = emerge.cur; emerge = null; }
  tween = null; act = null; P.visible = true; P.scale = 1;
  hideSay(); guidePause(); setLayer(true);
  const d = reduceMotion() ? 0.001 : SINK_D * clamp((gH + HID - g0) / HID, 0.2, 1);
  peek = { phase: 'sink', t0: now, d, x, g0, g1: gH + HID, cur: g0, clipBot: gH + 2, r: 0, v: 0, target: 1 };
  wake();
}
function stepPeek(dt) {
  if (peek.phase === 'sink') {
    const u = Math.min(1, (now - peek.t0) / peek.d);
    peek.cur = lerp(peek.g0, peek.g1, u * u);
    setPos(peek.x, peek.cur - GY); setClip(peek.clipBot);
    if (u >= 1) { peek.phase = 'peek'; peek.r = reduceMotion() ? 1 : 0; peek.v = 0; }
    return;
  }
  // ばね：顔を出すときは少し行き過ぎてぷるん、引っこむときはすっと
  if (reduceMotion()) peek.r = peek.target;
  else { const k = peek.target ? 170 : 420, c = peek.target ? 13 : 38; peek.v += ((peek.target - peek.r) * k - peek.v * c) * dt; peek.r += peek.v * dt; }
  const s = sheetEl();
  if (!s || (!peek.target && peek.r < 0.03)) { peek = null; startEmerge(); return; }
  const r = s.getBoundingClientRect();
  setPos(clamp(r.left + 6, -14, window.innerWidth - W + 14), r.top + lerp(HID, PEEK_G, clamp(peek.r, -0.2, 1.3)) - GY);
  setClip(r.top);
}
/** 元の場所の足もとから、ひょこっと出てくる（cur：途中からのときの、今の足もとの深さ） */
function startEmerge(cur) {
  const h = homeSpot(), gH = h.y + GY, g0 = cur == null ? gH + HID : Math.max(cur, gH);
  emerge = { x: h.x, g0, g1: gH, cur: g0, t0: now, d: reduceMotion() ? 0.001 : RISE_D * clamp((g0 - gH) / HID, 0.3, 1), clipBot: gH + 2 };
  P.visible = true; P.scale = 1;
  stepEmerge();
}
function stepEmerge() {
  const e = emerge, u = Math.min(1, (now - e.t0) / e.d);
  const k = 1 + 2.2 * Math.pow(u - 1, 3) + 1.2 * Math.pow(u - 1, 2); // 少し行き過ぎてから戻る（ひょこっ）
  e.cur = lerp(e.g0, e.g1, k);
  setPos(e.x, e.cur - GY); setClip(e.clipBot);
  if (u >= 1) { emerge = null; setPos(e.x, e.g1 - GY); root.style.clipPath = ''; setLayer(false); if (guide) guide.key = null; }
}

/* ---- つまんで連れ去る → 離すと落ちて「ぐへっ」（はじくと、その向きへ少し飛んでから落ちる） ---- */
export const DRAG_DEF = { x: -25, y: 50, k: 12 };
export const DRAG_RANGE = { x: [-120, 120], y: [-140, 140], k: [4, 30] };
let dragCfg = Object.assign({}, DRAG_DEF);
const FALL = 34; // つまんでいる高さから、落ちるまでの距離
function landing() { const b = bounds(); return { x: clamp(curX, b.minX, b.maxX), y: clamp(curY + FALL, b.minY, b.maxY) }; }
function showShadow(x, y) {
  if (!shadowEl) return;
  shadowEl.style.transform = `translate3d(${Math.round(x + W / 2)}px, ${Math.round(y + GY)}px, 0)`;
  shadowEl.classList.add('on');
}
let drag = null, suppressTap = false;
function onDown(e) {
  if (!P.visible) return;
  e.stopPropagation();
  // 下から出てくる画面から顔を出している間・潜る／出てくる途中・落ちている途中は、つまめない（タップだけ）
  const fixed = !!peek || !!emerge || !!(tween && tween.fall) || !!(act && act.full && act.a !== GUHE);
  drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, moved: false, fixed, lx: e.clientX, lt: performance.now(), vx: 0, pts: [] };
  try { hit.setPointerCapture(e.pointerId); } catch (er) { /* 無視 */ }
}
function onMove(e) {
  if (!drag || e.pointerId !== drag.id) return;
  e.stopPropagation();
  if (drag.fixed) return;
  const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
  if (!drag.moved && Math.hypot(dx, dy) < 8) return;
  if (!drag.moved) { drag.moved = true; root.classList.add('dragging'); hideSay(); if (act && (!act.full || act.a === GUHE)) act = null; tween = null; }
  e.preventDefault();
  const t = performance.now(), dtm = Math.max(8, t - drag.lt);
  drag.vx = drag.vx * 0.7 + ((e.clientX - drag.lx) / dtm * 1000) * 0.3; drag.lx = e.clientX; drag.lt = t;
  drag.lastMove = t;
  drag.pts.push({ x: e.clientX, y: e.clientY, t }); if (drag.pts.length > 10) drag.pts.shift();
  // 指から（左右・上下）ずらした所に「頭のてっぺん」が来るように（指で隠れないように）。位置は毎フレームなめらかに追いつく
  const b = bounds();
  drag.tx = clamp(e.clientX + dragCfg.x - W / 2, b.minX, b.maxX);
  drag.ty = clamp(e.clientY + dragCfg.y - (GY - TOP * UNIT * 1.2) + 6, b.minY - 40, b.maxY - FALL);
  wake();
}
/** 離す直前（0.1秒）の指の速さ。指を止めてから離したときは 0 */
function releaseVel(d) {
  const p = d.pts; if (p.length < 2) return { x: 0, y: 0 };
  const last = p[p.length - 1]; if (performance.now() - last.t > 90) return { x: 0, y: 0 };
  let f = last; for (let i = p.length - 1; i >= 0 && last.t - p[i].t <= 100; i--) f = p[i];
  const dt = (last.t - f.t) / 1000; if (dt < 0.012) return { x: 0, y: 0 };
  return { x: (last.x - f.x) / dt, y: (last.y - f.y) / dt };
}
function onUp(e) {
  if (!drag || e.pointerId !== drag.id) return;
  e.stopPropagation();
  const d = drag;
  drag = null; root.classList.remove('dragging');
  if (!d.moved) { onTap(); return; }
  suppressTap = true; setTimeout(() => { suppressTap = false; }, 50);
  const b = bounds(), L = landing();
  const v = releaseVel(d), sp = Math.hypot(v.x, v.y), flick = sp > 450 && !reduceMotion();
  let x1 = L.x, y1 = L.y, arc = 0, dur = 0.22, spin = 0;
  if (flick) {
    x1 = clamp(curX + clamp(v.x * 0.17, -150, 150), b.minX, b.maxX);
    y1 = clamp(curY + FALL + clamp(v.y * 0.17, -130, 130), b.minY, b.maxY);
    arc = 18 + Math.max(0, -(y1 - curY - FALL)) * 0.35;
    dur = 0.34 + 0.12 * Math.min(1, sp / 2200);
    spin = clamp((x1 - curX) / 150, -1, 1) * 0.55;
  }
  tween = { x0: curX, y0: curY, x1, y1, t0: now, d: dur, arc, fall: true, flick, spin, done: () => {
    P.hang = 0.1; P.fly = 0; if (shadowEl) shadowEl.classList.remove('on');
    pos = { x: curX / window.innerWidth, y: curY / window.innerHeight };
    local.save(KEYS.mochiPos, pos);
    play('guhe');
  } };
  wake();
}
/* ---- 下のタブで画面を変えたとき：その場でかがんで、ぴょんと跳び、その画面での場所に着地する（場所が同じなら、その場でぴょん）。
 *      着地する場所は跳んでいる間も毎フレーム見直す（新しい画面の中身が出そろう前に決めてしまわないように） ---- */
const HOP_UP = 0.25, HOP_AIR = 0.65; // POSES.jump の「かがむ」「空中」の長さ（秒）
function startHop() {
  if (!root || !P.visible || drag || tween || peek || emerge || reduceMotion()) { hop = null; place(); return; }
  if (!play('jump')) return;                    // ほかの大きな動きの途中：終わってから settleHome が跳ばせる
  const h = homeSpot();
  hop = { t0: now, x0: curX, y0: curY, x1: h.x, y1: h.y };
}
function stepHop(dt) {
  const t = now - hop.t0;
  if (drag || tween || peek || emerge) { hop = null; return; }
  const h = homeSpot(), u = clamp((t - HOP_UP) / HOP_AIR, 0, 1), k = ease(u);
  const f = 1 - Math.pow(0.000001, dt);          // 行き先が途中で変わっても、なめらかに向きを変える
  hop.x1 = lerp(hop.x1, h.x, f); hop.y1 = lerp(hop.y1, h.y, f);
  setPos(lerp(hop.x0, hop.x1, k), lerp(hop.y0, hop.y1, k));
  if (u >= 1 && Math.hypot(h.x - hop.x1, h.y - hop.y1) < 1) hop = null;
}
/** 毎フレーム：つまんでいる間は指を追いかけ、落ちる・飛ぶ動きを進める */
function stepMove(dt) {
  if (hop) stepHop(dt);
  if (drag && drag.moved && drag.tx !== undefined) {
    const k = 1 - Math.exp(-dragCfg.k * dt);
    setPos(lerp(curX, drag.tx, k), lerp(curY, drag.ty, k));
  }
  if (tween && now >= tween.t0) {
    const u = Math.min(1, (now - tween.t0) / tween.d);
    if (tween.flick) {
      // 横はすっと進み、縦は山なりに落ちる。少し回る
      setPos(lerp(tween.x0, tween.x1, 1 - (1 - u) * (1 - u)), lerp(tween.y0, tween.y1, u * u) - tween.arc * 4 * u * (1 - u));
      P.fly = tween.spin * Math.sin(Math.PI * u);
    } else {
      const k = tween.fall ? u * u : ease(u);
      setPos(lerp(tween.x0, tween.x1, k), lerp(tween.y0, tween.y1, k) - tween.arc * 4 * u * (1 - u));
    }
    if (tween.fall) showShadow(tween.x1, tween.y1);
    if (u >= 1) { const dn = tween.done; tween = null; if (dn) dn(); }
  }
  // 持ち上げている間：落ちる場所に影
  if (drag && drag.moved) { const L = landing(); showShadow(L.x, L.y); }
  else if (shadowEl && (!tween || !tween.fall)) shadowEl.classList.remove('on');
}

/* ---------------- 吹き出し ---------------- */
let sayTimer = 0, sayActions = null, menu = null;
const sayMs = (text) => Math.max(3200, text.length * 140);
function say(text, opt) {
  const o = opt || {};
  if (!sayEl || !P.visible) return;
  menu = o.menu ? menu : null;
  if (nt && !o.notice) dropNotice();
  sayEl.querySelector('.ms-t').textContent = text;
  sayEl.classList.toggle('menu', !!o.menu);
  sayEl.classList.toggle('notice', !!o.notice);
  const hd = sayEl.querySelector('.ms-h'); hd.hidden = !o.notice; hd.textContent = o.notice || '';
  sayEl.querySelector('.ms-t').scrollTop = 0;
  fillActions(o.actions);
  sayEl.hidden = false;
  sayEl.classList.remove('on'); void sayEl.offsetWidth; sayEl.classList.add('on');
  sayLock = null;                      // 新しい吹き出し（案内の次のステップ）は、場所を選び直す
  placeSay();
  clearTimeout(sayTimer);
  if (!o.stay) sayTimer = setTimeout(hideSay, o.ms || sayMs(text));
}
function fillActions(actions) {
  const acts = sayEl.querySelector('.ms-a');
  sayActions = actions || null;
  acts.innerHTML = (actions || []).map((a, i) => `<button type="button" class="ms-b ${a.main ? 'main' : ''}" data-i="${i}">${a.label}</button>`).join('');
  acts.hidden = !(actions && actions.length);
  const pg = sayEl.querySelector('.ms-p'), x = sayEl.querySelector('.ms-x');
  x.hidden = !menu;
  const many = !!(menu && menu.pages.length > 1), room = !!(menu && roomBtnOn());
  pg.hidden = !(many || room);
  pg.classList.toggle('one', !many);           // 1ページだけのときは ‹ › を見えなくする（へやのボタンの場所は同じ）
  if (many) {
    pg.querySelector('.ms-n').textContent = `${menu.i + 1} / ${menu.pages.length}`;
    pg.querySelector('[data-pg="-1"]').disabled = menu.i === 0;
    pg.querySelector('[data-pg="1"]').disabled = menu.i === menu.pages.length - 1;
  }
  const rb = pg.querySelector('.ms-room');
  rb.hidden = !room;
  if (room && !rb.innerHTML) { rb.innerHTML = roomBtn.html; rb.setAttribute('aria-label', roomBtn.label); }
}
/** 「何について知りたい？」の ‹ › の左に出す、もっちーのへやのボタン（mochiHost.js が決める）。{ html, label, when(), run() } */
let roomBtn = null;
export function setMochiRoomButton(b) { roomBtn = b || null; if (sayEl) sayEl.querySelector('.ms-room').innerHTML = ''; }
function roomBtnOn() { try { return !!(roomBtn && (!roomBtn.when || roomBtn.when())); } catch (e) { return false; } }
/** 重要なお知らせが「わかった」の前に消えた：もう一度出す（押すまで） */
function dropNotice() { nt = null; ntUntil = Infinity; if (!ntTimer) ntTimer = setInterval(tryNotice, 500); }
function hideSay() { if (!sayEl) return; if (nt) dropNotice(); clearTimeout(sayTimer); sayLock = null; sayEl.classList.remove('on', 'menu'); sayEl.hidden = true; sayActions = null; menu = null; }
/** 吹き出しの場所：もっちーの上・右・左・下に、それぞれ少しずらした位置も含めて候補を作り、
 *  案内中に押してほしい所（紫の枠）と重ならない中で、一番もっちーに近い所を選ぶ。吹き出しにツノは付けない（体のすぐ近くに置く）。
 *  どうしても重なるときも離れた所には出さず、重なりが一番少ない所に出す（吹き出しは押せないので、下のボタンはそのまま押せる）。
 *  ・一度決めた場所は、その吹き出し（案内の1ステップ）の間は変えない。画面からはみ出す・紫の枠に重なるなど、置けなくなったときだけ選び直す
 *    （毎回選び直すと、もっちーの小さな動きだけで上と左を行ったり来たりするため）
 *  ・もっちーの体の揺れ（ふわふわ・ぷにっ）には付いていかない。止まっているときの体の位置で決める
 *  画面のふちから顔を出しているときは、画面（シート）の上には出さない */
let sayLock = null;
function placeSay() {
  if (!sayEl || sayEl.hidden) return;
  const bw = sayEl.offsetWidth, bh = sayEl.offsetHeight, vw = window.innerWidth;
  const hdr = document.getElementById('appHeader'), nav = document.getElementById('bottomNav');
  const pk = !!(peek && peek.phase === 'peek');
  const st = pk ? sheetTopY() : 0;
  const sheetUp = !!sheetOpenEl();
  const topL = (pk ? 0 : (hdr ? hdr.getBoundingClientRect().bottom : 0)) + 6;
  const botL = (pk ? st : sheetUp ? window.innerHeight : (nav ? nav.getBoundingClientRect().top : window.innerHeight)) - 6;
  const g = guide && guide.el && isShown(guide.el) ? guide.el.getBoundingClientRect() : null;
  const tr = g ? { left: g.left - 6, top: g.top - 6, right: g.right + 6, bottom: g.bottom + 6 } : null;
  const G = 4, HALF = 40;                     // 吹き出しはツノなしで、もっちーの体のなるべく近くに（アプリ全体のきまり）
  const cx = curX + W / 2, headY = curY + GY - TOP * UNIT - 4, footY = curY + GY + 4;
  const midY = pk ? Math.min((headY + st) / 2, st - 14) : curY + GY - TOP * UNIT * 0.55;
  const cX = (x) => clamp(x, 6, vw - bw - 6), cY = (y) => clamp(y, topL, Math.max(topL, botL - bh));
  const C = [];
  // 上・下：横に3通り（真ん中・右へ寄せる・左へ寄せる）。右・左：縦に3通り。順番が早いほど、少しだけ選ばれやすい
  [0.5, 0.2, 0.8].forEach((f, i) => C.push({ id: 't' + i, side: 'top', x: cX(cx - bw * f), y: headY - G - bh, p: 0 }));
  [0.5, 0.25, 0.75].forEach((f, i) => { const y = cY(midY - bh * f); C.push({ id: 'r' + i, side: 'right', x: cx + HALF + G, y, p: 24 }, { id: 'l' + i, side: 'left', x: cx - HALF - G - bw, y, p: 24 }); });
  if (!pk) [0.5, 0.2, 0.8].forEach((f, i) => C.push({ id: 'b' + i, side: 'bottom', x: cX(cx - bw * f), y: footY + G, p: 36 }));
  const fits = (c) => c.x >= 6 && c.x + bw <= vw - 6 && c.y >= topL && c.y + bh <= botL;
  const tailOk = (c) => (c.side === 'top' || c.side === 'bottom') ? cx >= c.x + 18 && cx <= c.x + bw - 18 : midY >= c.y + 16 && midY <= c.y + bh - 16;
  const over = (c) => tr ? Math.max(0, Math.min(c.x + bw, tr.right) - Math.max(c.x, tr.left)) * Math.max(0, Math.min(c.y + bh, tr.bottom) - Math.max(c.y, tr.top)) : 0;
  let best = null;
  C.forEach((c) => {
    if (!fits(c)) return;
    c.o = over(c); c.d = Math.hypot(c.x + bw / 2 - cx, c.y + bh / 2 - midY) + c.p + (tailOk(c) ? 0 : 60);
    if (!best || c.o < best.o - 1 || (Math.abs(c.o - best.o) <= 1 && c.d < best.d)) best = c;
  });
  // 決めてある場所が、まだ置ける（はみ出さない・紫の枠への重なりが一番少ない所と変わらない）なら、そのまま
  const kept = sayLock && C.find((c) => c.id === sayLock && c.o !== undefined);
  if (kept && best && kept.o <= best.o + 1) best = kept;
  if (!best) { const mid = Math.round((vw - bw) / 2); best = { id: '', side: '', x: mid, y: cY(topL + 4), o: 0 }; } // 画面が小さすぎるとき
  sayLock = best.id || null;
  sayEl.style.transform = `translate3d(${Math.round(best.x)}px, ${Math.round(best.y)}px, 0)`;
  sayEl.dataset.side = best.side;
  sayEl.classList.toggle('float', !best.side);
  if (best.side === 'top' || best.side === 'bottom') sayEl.style.setProperty('--tail', Math.round(clamp(cx - best.x, 18, bw - 18)) + 'px');
  else if (best.side) sayEl.style.setProperty('--tail', Math.round(clamp(midY - best.y, 16, bh - 16)) + 'px');
}

/* ---------------- 案内（タップ →「何について知りたい？」→ 選んだことだけを案内） ----------------
 * 決まった順番で進めるのではなく、そのときの画面の状態（今どの画面か・出ている確認の画面・注文する人を選んだか など）を
 * 見て、次にすることを決める。違う操作をしても、その状態に合わせて案内し直す。押す場所は矢印と、ボタンの内側の光で示す。 */
let page = '';
let guide = null, guideTimer = 0, arrowEl = null;
const isShown = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.right > 4 && r.left < window.innerWidth - 4 && r.bottom > 0 && r.top < window.innerHeight; };
/** 今の画面にあるか。スクロールして上下に隠れているものも「ある」に入れる（見えているものだけで探すと、スクロールするたびに別のボタンへ移って、画面を引き戻してしまう） */
const isPlaced = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.right > 4 && r.left < window.innerWidth - 4; };
const allPlaced = (sel) => [...document.querySelectorAll(sel)].filter((el) => isPlaced(el) && !el.disabled && !el.closest('[inert]'));
const firstShown = (sel) => allPlaced(sel)[0] || null;
const inOrder = (sel) => sel.split(',').map((x) => '#page-order ' + x.trim()).join(',');
const inSheet = (sel) => sel.split(',').map((x) => '.sheet-backdrop:not(.closing) .sheet ' + x.trim()).join(',');
const oq = (sel) => firstShown(inOrder(sel));
const sq = (sel) => firstShown(inSheet(sel));
/* 「この中から選ぶ」とき：選べるもの全部に枠を付ける（els）。1つだけ光らせると、それを押さないといけないように見えるため */
const oAll = (sel) => allPlaced(inOrder(sel));
const sAll = (sel) => allPlaced(inSheet(sel));

/** 今出ている確認などの画面の種類（題名で見分ける。中の文章で見分けると、エラーの説明などを「取り消し」と間違えるため） */
const openSheetEl = () => document.querySelector('.sheet-backdrop:not(.closing) .sheet');
function sheetKind() {
  const s = openSheetEl();
  if (!s) return '';
  if (s.querySelector('.member-pick')) return 'member';
  if (s.querySelector('.cal [data-act="d"], .quick-days')) return 'dates';
  const t = ((s.querySelector('.sheet-head h3') || {}).textContent || '').trim();
  if (t === '受け付けました') return 'success';
  if (t === '予約内容の確認') return 'resConfirm';
  if (t === '注文内容の確認') return 'confirm';
  if (t === '注文なしの確認') return 'noneConfirm';
  if (t === '取消の確認') return 'cancelConfirm';
  return 'other';
}
/** 注文の画面が、今どうなっているか */
function orderState() {
  const track = document.querySelector('#page-order .sl-track');
  const who = oq('.one-line'), nm = who && !who.querySelector('.lnk.call') ? (who.querySelector('.txt b') || {}).textContent || '' : '';
  return {
    slide: !!track,
    pane: track ? Number(track.getAttribute('data-pane')) : -1,
    res: !!document.querySelector('#page-order [data-act="stopRes"], #page-order .date-chip-btn.on'),
    card: !!oq('.done-card'),                       // 今日の分がもう決まっている（注文済み・注文なし）
    none: !!oq('.done-card.none'),
    done: oq('[data-act="cancelToday"]'),            // 取り消しのボタン（締め切ったあとは無い）
    proxy: !!oq('[data-act="backToMe"]'),            // ほかの人の分を注文しているところ
    name: nm,                                        // 注文する人（まだ選んでいなければ ''）
    closed: isLocked(state.day),
    sheet: sheetKind(),
  };
}

/* 注文・予約・注文なし・取り消しが、本当に終わったときの知らせ（pages/order.js が送る）。
 * 「できたよ」は、選んだ項目ではなく、必ずこれを見て言う */
let lastResult = null;
document.addEventListener('order-result', (e) => {
  lastResult = e.detail;
  if (!guide) return;
  if (lastResult.kind === 'cancel' && guide.id !== 'cancel' && guide.id !== 'sheet') return; // 取り消してから注文し直す：そのまま続ける
  guide.result = lastResult;
});
function resultText(r) {
  const who = r.proxy ? `${r.name}さんの分を` : '';
  if (r.kind === 'res') return `${who}予約できたよ！ 予約は履歴のカレンダーでも見られるよ`;
  if (r.kind === 'none') return r.reserve ? `${who}「注文なし」にしたよ` : `${who}「今日は注文しない」にしたよ`;
  if (r.kind === 'cancel') return `${who}取り消したよ`;
  return `${who}注文できたよ！ おつかれさま`;
}

/* ---- 確認などの画面が出ているとき ---- */
const sheetActs = () => { const s = openSheetEl(); return s ? [...s.querySelectorAll('.sheet-actions [data-sheet-action]')].filter((x) => !x.disabled) : []; };
const lab = (b) => '「' + b.textContent.trim() + '」';
/** その画面が何なのかと、どうすればいいか（「この画面はなに？」） */
function explainSheet(sk) {
  const acts = sheetActs(), first = acts[0] || null, last = acts[acts.length - 1] || null;
  if (sk === 'member') return { els: sAll('.member-pick .pick'), say: 'だれの注文かを、名前をタップして選んでね', key: 'member' };
  if (sk === 'dates') {
    return sq('.date-chip')
      ? { el: last, say: '日付を選んだら「決定」を押してね（ほかの日も足せるよ）', key: 'datesOk' }
      : { els: sAll('.cal [data-act="d"]'), say: '予約する日をタップしてね。いくつでも選べるよ', key: 'dates' };
  }
  if (sk === 'success') {
    const k = lastResult && lastResult.kind;
    return { el: last, say: (k === 'res' ? '予約が、ちゃんと受け付けられたよ。' : k === 'none' ? '「お弁当を注文しない」で受け付けられたよ。' : k === 'order' ? '注文が、ちゃんと受け付けられたよ。' : 'ちゃんと受け付けられたよ。') + '「閉じる」を押せばおしまい', key: 'success' };
  }
  if (sk === 'confirm' || sk === 'resConfirm') return { els: acts, say: `まだ${sk === 'confirm' ? '注文' : '予約'}は終わっていないよ。内容が合っていたら${lab(last)}、直すときは${lab(first)}を押してね`, key: sk };
  if (sk === 'noneConfirm') return { els: acts, say: `お弁当を「注文しない」ことにする確認だよ。注文しないなら${lab(last)}、注文したいなら${lab(first)}を押してね`, key: sk };
  if (sk === 'cancelConfirm') return { els: acts, say: `注文を取り消す確認だよ。取り消すなら${lab(last)}、そのままにするなら${lab(first)}を押してね`, key: sk };
  // そのほか（お知らせ・注意・ほかの画面の確認など）：書いてあることと、押せるボタンを伝える
  const s = openSheetEl(), input = !!s && !!s.querySelector('.sheet-body input, .sheet-body textarea, .sheet-body select');
  const key = 'other' + acts.length + (s ? (s.querySelector('.sheet-head h3') || {}).textContent || '' : '');
  if (!acts.length) { const x = sq('[data-sheet-close]'); return { el: x, say: x ? '見終わったら、右上の✕で閉じられるよ' : '画面に書いてあるとおりに進めてね', key, ok: true }; }
  if (input) return { el: last, say: `書いたり選んだりし終わったら、${lab(last)}を押してね`, key };
  if (acts.length === 1) return { el: last, say: `書いてあることを読んだら、${lab(last)}を押してね`, key };
  return { els: acts, say: acts.length === 2 ? `書いてあることを読んで、${lab(first)}か${lab(last)}を選んでね` : '書いてあることを読んで、この中から選んでね', key };
}
/** 選んだ項目の案内の途中で、確認などの画面が出たとき。選んだことと違う画面なら、進めずに戻るように言う */
const WANT = { order: '今日のお弁当を注文する', quick: '今日のお弁当を注文する', change: '注文し直す', res: '予約をする', none: '「今日は注文しない」にする', cancel: '注文を取り消す', proxy: '注文する', me: '自分の注文に戻る' };
function sheetStep(sk, g) {
  const id = g.id, acts = sheetActs(), first = acts[0] || null, last = acts[acts.length - 1] || null;
  const wrong = (what) => ({ el: first, say: `これは${what}だよ。${WANT[id]}なら、${first ? lab(first) : '✕'}を押してね`, key: 'wrong-' + sk });
  const today = id === 'order' || id === 'quick' || id === 'change';
  if (sk === 'dates' && (today || id === 'none' || id === 'cancel')) return wrong('予約する日を選ぶ画面');
  if (sk === 'confirm') return id === 'res' ? wrong('今日の注文の確認') : id === 'none' || id === 'cancel' ? wrong('注文の確認') : { el: last, say: '内容を確かめて、合っていたらこのボタンを押してね', key: sk };
  if (sk === 'resConfirm') return id === 'res' || id === 'proxy' ? { el: last, say: '内容を確かめて、合っていたらこのボタンを押してね', key: sk } : wrong('予約の確認');
  if (sk === 'noneConfirm') return id === 'none' ? { el: last, say: 'お弁当を注文しないなら、このボタンを押してね', key: sk } : wrong('お弁当を「注文しない」ことにする確認');
  if (sk === 'cancelConfirm') {
    if (id === 'cancel') return { el: last, say: '取り消してよければ、このボタンを押してね', key: sk };
    if (id === 'change') return { el: last, say: 'ここで一度取り消すよ。そのあと、続けて注文し直そうね', key: sk };
    return wrong('注文を取り消す確認');
  }
  return explainSheet(sk);
}

/* ---- 注文の画面 ---- */
const resBtn = () => oq('[data-act="startRes"], [data-act="reserveFromCard"], [data-act="dates"]');
const SHOP_SAY = (s) => (s.res ? 'この中から、予約するお店を選んでね' : 'この中から、好きなお店を選んでね。「休」と出ているお店は、今日はお休みだよ');
/** お店を選ぶところ。選べるお店が1つもないとき（全部お休み）は、そう伝えて予約を案内する */
function shopStep(s, act) {
  const els = oAll(`[data-act="${act}"]`);
  if (els.length || !oq('[data-act="holShop"]')) return { els, say: SHOP_SAY(s), key: 'shop' };
  return { el: resBtn(), say: '今日は、どのお店もお休みだよ。明日以降の分なら、ここから予約できるよ', key: 'allOff', info: true, last: true };
}
const NO_MENU = 'このお店には、まだお弁当が登録されていないみたい。ほかのお店を選んでね';
/** お店 → お弁当 → オプション → 確認（今日の注文でも予約でも同じ流れ） */
function flowStep(s) {
  // 選んだ人の今日の分が、もう決まっている
  if (s.card) return { el: oq('.one-line'), say: `${s.name}さんの今日の分は、もう${s.none ? '「注文なし」' : '注文済み'}だよ。ほかの人にするなら、ここから選び直してね`, key: 'whoDone', info: true, last: true };
  if (s.slide) {
    if (s.pane === 0) return shopStep(s, 'slideShop');
    if (s.pane === 1) {
      const els = oAll('[data-act="slideMenu"]');
      return els.length ? { els, say: 'この中から、食べたいお弁当をタップしてね', key: 'menu' } : { el: oq('[data-act="slideGo"][data-n="1"]'), say: NO_MENU, key: 'noMenu' };
    }
    if (s.pane === 2) {
      const go = oq('[data-act="optGo"]');
      if (go) {
        return oq('.opt-foot.ready')
          ? { el: go, say: /日付/.test(go.textContent) ? '選んだら、このボタンで日付を選びに進もう' : '選んだら「確認へ」を押してね', key: 'optGo' }
          : { els: oAll('[data-act="optT"], [data-act="optNone"]'), say: 'いるオプションをタップしてね。いくつでも選べるよ。いらないときは「オプションなし」を押してね', key: 'optMulti' };
      }
      return { els: oAll('[data-act="optOne"], [data-act="optNone"]'), say: '揚げ物抜きなどにするなら、そのボタンを押してね。いらないときは「オプションなし」を押してね', key: 'optOne' };
    }
    if (s.pane === 3) {
      if (oq('.cf-row .need') && oq('.cf-row[data-act="pickMember"] .need')) return { el: oq('.cf-row[data-act="pickMember"]'), say: 'だれの注文かを選んでね', key: 'who' };
      const b = oq('[data-act="slideSend"]');
      if (b && !b.classList.contains('ok')) return notReady(s, oq('.cf-row[data-act="dates"]'));
      return { el: b, say: s.res ? '内容を確かめて、このボタンで予約してね' : '内容を確かめて、このボタンで注文してね', key: 'send' };
    }
    return { el: null, say: 'ちょっと待ってね', key: 'wait' };
  }
  // 1画面の表示
  const who = oq('.one-line[data-act="pickMember"] .lnk.call');
  if (who) return { el: who.closest('.one-line'), say: 'まず、だれの注文かを選んでね', key: 'who' };
  if (!oq('.shop-tab.sel')) return shopStep(s, 'shop');
  if (!oq('.tile.menu.sel')) { const els = oAll('[data-act="menu"]'); return els.length ? { els, say: 'この中から、食べたいお弁当をタップしてね', key: 'menu' } : { els: oAll('[data-act="shop"]'), say: NO_MENU, key: 'noMenu' }; }
  const b = oq('[data-act="submit"]');
  if (b && !b.classList.contains('ok')) return notReady(s, oq('[data-act="dates"]'));
  return { el: b, say: s.res ? 'このボタンで予約してね' : '揚げ物抜きなどがあれば上で選んでから、このボタンで注文してね', key: 'submit' };
}
/** 注文（予約）のボタンがまだ押せないとき：直すところを案内する */
function notReady(s, dates) {
  if (s.res) return { el: dates, say: '予約できない日が入っているか、まだ日付を選んでいないみたい。ここで、予約する日を選んでね', key: 'fixDates' };
  return backToShops(s, 'このお店は、今日はお休みみたい。') || { els: oAll('[data-act="shop"]'), say: 'このお店は、今日はお休みみたい。ほかのお店を選んでね', key: 'fixShop' };
}
const backToShops = (s, why) => (s.slide && s.pane !== 0 ? { el: oq('[data-act="slideGo"][data-n="1"]'), say: why + '「お店」に戻ってね', key: 'back' } : null);
/** 予約の画面から、今日の注文に戻る */
const leaveRes = (s) => (s.slide
  ? { el: oq('.one-line [data-act="stopRes"]') || oq('[data-act="stopRes"]'), say: 'いまは予約の画面だよ。今日の分にするときは「やめる」を押してね', key: 'stopRes' }
  : { el: oq('[data-act="dates"]'), say: 'いまは予約になっているよ。ここを押して「今日の注文に戻す」を選んでね', key: 'stopRes' });

const CLOSED = '今日の注文は、もう締め切られたよ。';
/** 今日の分が締め切られているとき（予約の画面では関係ない）。できないことを、そのまま伝えて終わる */
const closedStep = (s) => (!s.res && s.closed ? { done: CLOSED + (s.card ? '変えたり、取り消したりはできないんだ' : '明日以降の分なら「明日以降の予約をする」で頼めるよ'), pose: 'tilt' } : null);

/* 案内の中身。今の画面を見て、次にすることを1つ返す（el＝押す所／els＝この中から選ぶ／done＝おしまい） */
const orderFn = (g) => {
  const s = orderState();
  if (s.sheet) return sheetStep(s.sheet, g);
  if (s.res) return leaveRes(s);
  const c = closedStep(s); if (c) return c;
  if (s.card && g.id === 'change') return { el: s.done, say: s.none ? 'まず、ここで「注文なし」を取り消してね。そのあと、続けて注文できるよ' : 'まず、ここで今の注文を取り消してね。そのあと、続けて注文し直せるよ', key: 'change' };
  if (s.card) return g.skip.has('already') ? { done: '' } : { el: s.done, say: `${s.proxy || isAdminDevice() ? s.name + 'さんの' : ''}今日の分は、もう${s.none ? '「注文なし」になって' : '注文して'}いるよ。変えたいときは、ここで取り消してから注文し直してね`, key: 'already', info: true, last: true };
  return flowStep(s);
};
const GUIDES = {
  /** 確認などの画面が出ているときの「この画面はなに？」。画面が閉じたら終わる */
  sheet: { fn: () => { const sk = sheetKind(); return sk ? explainSheet(sk) : { done: '' }; } },
  order: { fn: orderFn },
  change: { fn: orderFn },
  closed: { fn: () => closedStep(orderState()) || { done: '' } },
  quick: { fn: (g) => {
    const s = orderState();
    if (s.sheet) return sheetStep(s.sheet, g);
    if (s.res) return leaveRes(s);
    const c = closedStep(s); if (c) return c;
    if (s.card || (s.slide && s.pane === 3)) return flowStep(s);
    const q = oq('[data-act="quick"]');
    if (q) return { el: q, say: 'ここを押すと、前回と同じお弁当ですぐ確認の画面に進むよ', key: 'quick' };
    return backToShops(s, '前回と同じお弁当のボタンは、お店の画面にあるよ。') || flowStep(s);
  } },
  res: { fn: (g) => {
    const s = orderState();
    if (s.sheet) return sheetStep(s.sheet, g);
    if (s.res) return flowStep(s);
    const b = resBtn();
    if (b) return { el: b, say: b.getAttribute('data-act') === 'dates' ? 'ここを押して、予約する日を選んでね' : '「明日以降の予約はこちら」を押してね', key: 'startRes' };
    return backToShops(s, '予約はお店の画面から始めるよ。') || { el: null, say: 'ちょっと待ってね', key: 'wait' };
  } },
  none: { fn: (g) => {
    const s = orderState();
    if (s.sheet) return sheetStep(s.sheet, g);
    if (s.res) return leaveRes(s);
    const c = closedStep(s); if (c) return c;
    if (s.card) return flowStep(s);
    const b = oq('[data-act="noOrder"]');
    if (b) return { el: b, say: `${lab(b)}を押してね`, key: 'none' };
    return backToShops(s, '「今日は注文しない」は、お店の画面にあるよ。') || { el: null, say: 'ちょっと待ってね', key: 'wait' };
  } },
  cancel: { fn: (g) => {
    const s = orderState();
    if (s.sheet) return sheetStep(s.sheet, g);
    if (s.done) return { el: s.done, say: 'このボタンで、今日の注文を取り消せるよ', key: 'cancel' };
    return closedStep(s) || { el: null, say: 'ちょっと待ってね', key: 'wait' };
  } },
  proxy: { fn: (g) => {
    const s = orderState();
    if (s.sheet === 'member') { g.asked = true; return sheetStep(s.sheet, g); }
    if (s.sheet) return sheetStep(s.sheet, g);
    const c = closedStep(s); if (c && !g.asked) return c;
    // 名前を選ばずに閉じたときは、自分の分に進まないように、もう一度選んでもらう
    if (s.proxy || (g.asked && isAdminDevice() && s.name)) g.picked = true;
    if (g.picked) return c || flowStep(s);
    const b = oq('.one-line[data-act="pickMember"]');
    if (b) return { el: b, say: isAdminDevice() ? 'ここで、だれの注文かを選べるよ' : 'ほかの人の分は、ここの「代理で注文」からその人を選んでね', key: 'pick' };
    return { el: null, say: 'ちょっと待ってね', key: 'wait' };
  } },
  me: { fn: (g) => {
    const s = orderState();
    if (s.sheet) return sheetStep(s.sheet, g);
    const b = oq('[data-act="backToMe"]');
    return b ? { el: b, say: 'ここを押すと、自分の注文に戻るよ', key: 'me' } : { done: '自分の注文に戻ったよ' };
  } },
  /** ほかの画面から：まず注文の画面へ。着いたら「お弁当を注文する」の案内に続く（mochiPage） */
  go: { fn: () => { const sk = sheetKind(); return sk ? explainSheet(sk) : { el: firstPlaced('#bottomNav [data-nav="order"]'), say: 'お弁当の注文は、下の「注文」からできるよ。押してみて', key: 'go' }; } },
};
/** 今の画面で、本当に案内できるか（最初の一歩で押す所があるか）を確かめる。案内できない項目は出さない */
function canGuide(id) {
  try {
    const st = (id === 'page' ? pageGuide(PAGE_STEPS[page]) : GUIDES[id]).fn({ id, skip: new Set() });
    return !!st && st.done === undefined && !!(st.ok || st.el || (st.els && st.els.length));
  } catch (e) { return false; }
}
function orderTopics() {
  const s = orderState(), L = [], admin = isAdminDevice();
  const others = !!s.name && (s.proxy || admin);           // ほかの人（管理者なら選んだ人）の分を扱っている
  const add = (id, label) => { if (canGuide(id)) L.push([id, label]); };
  if (s.res) {                                              // 予約の画面
    add('res', '明日以降の予約をする');
    add('order', '今日の分の注文に戻る');
    if (!s.slide && !s.proxy) add('proxy', admin ? '予約する人を選ぶ' : 'ほかの人の分を予約する（代理）');
    return L;
  }
  if (s.closed) L.push(['closed', s.card ? '今日の注文は変えられる？' : '今日の注文はまだできる？']);
  else if (s.card) {
    add('change', s.none ? 'やっぱりお弁当を注文する' : '注文を変える');
    if (!s.none) add('cancel', '今日の注文を取り消す');
  } else {
    add('order', others ? `${s.name}さんの分を注文する` : 'お弁当を注文する');
    if (oq('[data-act="quick"]')) add('quick', '前回と同じお弁当をすぐ注文する');
  }
  add('res', others ? `${s.name}さんの予約をする` : '明日以降の予約をする');
  if (!s.closed && !s.card) add('none', others ? `${s.name}さんは今日は注文しない` : '今日は注文しない');
  if (s.proxy) add('me', '自分の注文に戻る');
  else if (!s.closed) add('proxy', admin ? (s.name ? '注文する人を変える' : '注文する人を選ぶ') : 'ほかの人の分を注文する（代理）');
  return L;
}
/** 「何について知りたい？」に出す項目 */
function topicsNow() {
  if (sheetOpenEl()) return [['sheet', 'この画面はなに？']];  // 確認などの画面が出ている間は、その画面のことだけ
  if (page === 'order') return orderTopics();
  const L = [];
  if (PAGE_STEPS[page] && canGuide('page')) L.push(['page', PAGE_STEPS[page].label]);
  if (canGuide('go')) L.push(['go', 'お弁当を注文したい']);
  return L;
}

/* ほかの画面（まずは「この画面の使い方」をひとつ） */
const PAGE_STEPS = {
  summary: { label: '発注一覧の使い方', done: 'わからなくなったら、またボクをタップしてね', steps: [
    ['#page-summary [data-act="nextDay"], #page-summary .date-btn', '日付は矢印か、一覧を左右にはらうと変えられるよ'],
    ['#page-summary .bx-f', 'お店に頼むときは、お弁当の行をタップしてチェックしていくと便利だよ'],
    ['#page-summary .names-fab', 'このボタンで、だれが注文したかが見られるよ'],
    ['#page-summary .sc-head [data-act="copy"]', 'お店ごとの注文をコピーして、LINEに貼り付けられるよ'],
    ['#page-summary [data-act="lock"]', '電話で注文し終わったら、ここで締め切ってね']] },
  history: { label: '履歴の使い方', done: '自分の注文の記録は、ここで見てね', steps: [
    ['#page-history [data-act="tab"]', '個人別と店舗別を切り替えられるよ'],
    ['#page-history .fsw', 'カレンダーとランキングを切り替えられるよ'],
    ['#page-history [data-act="personalDay"]', '日付をタップすると、その日の注文が見られるよ']] },
  mypage: { label: 'マイページの使い方', done: 'ボクのことも、よろしくね', steps: [
    ['#page-mypage .theme-grid', '好きな色を選べるよ'],
    ['#page-mypage .share-card', 'アプリのQRコードとURLはここ。みんなに教えてあげてね']] },
  admin: { label: '設定の使い方', done: 'むずかしいところは、使い方のページも見てね', steps: [
    ['#page-admin .sticky-tabs', '管理者の設定は、上のタブで切り替えるよ']] },
};
/** 「次へ」で進む案内：「次へ」を押すまで、今のステップのまま（スクロールして見えなくなっても、ほかのステップへ移らない） */
const firstPlaced = (sel) => { for (const el of document.querySelectorAll(sel)) if (isPlaced(el) && !el.closest('[inert]')) return el; return null; };
function pageGuide(def) {
  return { done: def.done, fn: (g) => {
    for (let i = 0; i < def.steps.length; i++) {
      if (g.skip.has('p' + i)) continue;
      const el = firstPlaced(def.steps[i][0]);
      if (!el) continue;
      const rest = def.steps.slice(i + 1).some((x) => firstPlaced(x[0]));
      return { el, say: def.steps[i][1], key: 'p' + i, info: true, last: !rest };
    }
    return { done: g.doneText };
  } };
}

/** 押す場所の色：そのテーマで使っていない、目立つ色を選ぶ */
function pickHighlight() {
  const cs = getComputedStyle(document.documentElement);
  const cv = document.createElement('canvas').getContext('2d');
  const hues = ['--primary', '--em', '--ok', '--hdr-bg', '--accent', '--price', '--danger'].map((v) => {
    const c = cs.getPropertyValue(v).trim(); if (!c) return null;
    cv.fillStyle = '#000'; cv.fillStyle = c; const hx = cv.fillStyle;
    if (!/^#[0-9a-f]{6}$/i.test(hx)) return null;
    const r = parseInt(hx.slice(1, 3), 16) / 255, gg = parseInt(hx.slice(3, 5), 16) / 255, b = parseInt(hx.slice(5, 7), 16) / 255;
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), d = mx - mn;
    if (d < 0.15) return null; // ほぼ灰色は気にしない
    let h = mx === r ? ((gg - b) / d) % 6 : mx === gg ? (b - r) / d + 2 : (r - gg) / d + 4;
    return (h * 60 + 360) % 360;
  }).filter((h) => h !== null);
  const C = [['#ff2e93', 330], ['#8b5cf6', 262], ['#ff7a00', 28], ['#0ea5e9', 199], ['#e11d48', 350], ['#22c55e', 142], ['#facc15', 50]];
  const dist = (a, b) => { const x = Math.abs(a - b) % 360; return Math.min(x, 360 - x); };
  let best = C[0], bs = -1;
  C.forEach((c) => { const s = hues.length ? Math.min(...hues.map((h) => dist(h, c[1]))) : 180; if (s > bs) { bs = s; best = c; } });
  document.documentElement.style.setProperty('--mochi-hl', best[0]);
}

function clearFocus(keep) {
  const off = [...document.querySelectorAll('.mochi-focus')].filter((x) => !keep || !keep.includes(x));
  if (!off.length) return;
  off.forEach((x) => { x.classList.add('mochi-cut'); x.classList.remove('mochi-focus', 'any'); }); // どの枠も同時に消す
  setTimeout(() => off.forEach((x) => x.classList.remove('mochi-cut')), 60);
}
/** 「何について知りたい？」：1ページに3つまで。‹ › か、吹き出しを左右にはらってページを変える。最後のページの最後に「おしゃべりする」 */
function showMenu(text) {
  hideSay();
  const items = topicsNow().map(([v, label]) => ({ label, v: 'g:' + v })).concat([{ label: 'おしゃべりする', v: 'chat' }]);
  const pages = []; for (let i = 0; i < items.length; i += 3) pages.push(items.slice(i, i + 3));
  menu = { pages, i: 0 };
  say(text || '何について知りたい？', { actions: pages[0], stay: true, menu: true });
}
function menuGo(d) {
  if (!menu) return;
  const i = clamp(menu.i + d, 0, menu.pages.length - 1);
  if (i === menu.i) return;
  menu.i = i; fillActions(menu.pages[i]);
  const a = sayEl.querySelector('.ms-a'); a.classList.remove('pg-l', 'pg-r'); void a.offsetWidth; a.classList.add(d > 0 ? 'pg-r' : 'pg-l');
  placeSay();
}
function startGuide(id) {
  const def = id === 'page' ? pageGuide(PAGE_STEPS[page]) : GUIDES[id];
  if (!def) return;
  endGuide();
  pickHighlight();
  guide = { id, page, fn: def.fn, doneText: def.done || '', result: null, skip: new Set(), key: null, el: null, prevRect: null };
  play('point');
  guideTimer = setInterval(guideTick, 220);
  guideTick();
}
function guideTick() {
  if (!guide) return;
  if (page !== guide.page || !P.visible) { endGuide(); return; }
  let st;
  // 確認などの画面が出て、もっちーが潜って顔を出すまで（閉じて元の場所から出てくるまで）は、光と矢印を消して待つ
  const sheetUp = !!sheetOpenEl();
  const moving = (peek && (peek.phase === 'sink' || !peek.target || peek.r < 0.85)) || emerge || (sheetUp && !peek && want) || !!document.querySelector('.busy.show'); // 送信中も待つ
  if (moving || (guide.el && !guide.el.isConnected) || (guide.el && guide.el.closest('.sheet-backdrop.closing'))) {
    if (guide.el) { clearFocus(); guide.el = null; }
    guide.prevRect = null; guide.key = null; guide.lost = 0; placeArrow();
    if (sayEl && !sayEl.hidden) hideSay();
    return;
  }
  if (guide.result) { finishGuide(resultText(guide.result)); return; }     // 注文などが本当に終わった
  try { st = guide.fn(guide) || { done: '' }; } catch (e) { st = { done: '' }; }
  if (st.done !== undefined) { finishGuide(st.done, st.pose); return; }
  const many = !!st.els;
  if (many) st.el = st.els[0] || null;
  // 押す場所が見つからないまま（約3秒。案内の途中で画面が変わったなど）なら、待ち続けずに、今の画面でできることを出し直す
  if (!st.el && !st.ok) { guide.lost = (guide.lost || 0) + 1; if (guide.lost > 14) { endGuide(); showMenu('画面が変わったみたい。何をしたい？'); return; } } else guide.lost = 0;
  // 横にスライドしている途中などは、止まるまで待つ（途中で探すと「見つからない」と間違えるため）
  if (st.el) {
    const r = st.el.getBoundingClientRect(), pr = guide.prevRect;
    guide.prevRect = { l: r.left, t: r.top };
    if (!pr || Math.abs(pr.l - r.left) > 1.5 || Math.abs(pr.t - r.top) > 1.5) return;
  } else guide.prevRect = null;
  if (st.el !== guide.el || many !== guide.many) {
    clearFocus();
    guide.el = st.el; guide.many = many;
    if (st.el && !many) {
      st.el.classList.add('mochi-focus');
      try { st.el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' }); } catch (e) { /* 無視 */ }
    }
  }
  // 「この中から選ぶ」：選べるもの全部に細い枠。画面は動かさない
  if (many) {
    clearFocus(st.els);
    st.els.forEach((x) => { if (!x.classList.contains('any')) x.classList.add('mochi-focus', 'any'); });
  }
  if (st.key !== guide.key) {
    guide.key = st.key;
    const actions = (st.info ? [{ label: st.last ? 'わかった' : '次へ', v: 'next', main: true }] : []).concat([{ label: 'おわる', v: 'end' }]);
    say(st.say, { actions, stay: true });
  }
  placeArrow();
}
function finishGuide(text, pose) {
  endGuide();
  if (text) { play(pose || 'guts'); say(text); }
}
function endGuide() {
  clearInterval(guideTimer); guideTimer = 0;
  if (!guide) return;
  guide = null;
  clearFocus(); placeArrow(); hideSay();
}
/** 「ここを押してね」の矢印。ボタンの上（上に場所がないときは下）に出して、上下にぴょこぴょこ動かす */
function placeArrow() {
  if (!arrowEl) return;
  const el = guide && guide.el;
  if (!el || guide.many || !isShown(el)) { arrowEl.hidden = true; return; }
  const r = el.getBoundingClientRect();
  const hdr = document.getElementById('appHeader');
  const sheet = el.closest('.sheet');
  const topLimit = sheet ? sheet.getBoundingClientRect().top + 2 : (hdr ? hdr.getBoundingClientRect().bottom : 0) + 2;
  const up = r.top - 46 < topLimit;
  const x = clamp(r.left + r.width / 2 - 17, 4, window.innerWidth - 38);
  const y = up ? r.bottom + 4 : r.top - 44;
  arrowEl.hidden = false;
  arrowEl.classList.toggle('up', up);
  arrowEl.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
}

/* ---------------- しゃべること ---------------- */
const L2 = (id) => { const l = sceneLine(id); return [l.text, l.pose]; };
function greeting() {
  const h = new Date().getHours();
  return L2(h < 10 ? 'hello1' : h < 14 ? 'hello2' : h < 17 ? 'hello3' : 'hello4');
}
function workday(k) {
  const w = weekday(k);
  if (w === 0 || w === 6) return false;
  if ((state.holidays || {})[k]) return false;
  if ((state.settings.officeHolidays || []).indexOf(k) >= 0) return false;
  return true;
}
function contextLines() {
  const t = todayKey(), L = [];
  const me = state.me && state.me !== 'ADMIN' ? state.me : null;
  if (me && workday(t) && !isLocked(t) && !hasOrder(me, t)) L.push(L2('unordered'));
  const tm = addDays(t, 1), hn = (state.holidays || {})[tm];
  if (hn) { const l = L2('holiday'); L.push([l[0].replace(/\{祝日\}/g, hn), l[1]]); }
  if (weekday(t) === 5) L.push(L2('friday'));
  const h = new Date().getHours();
  if (h >= 11 && h < 14) L.push(L2('lunch'));
  return L;
}
const pickOne = (a) => a[Math.floor(Math.random() * a.length)];
/** 今日のおしゃべり。dated：日や曜日が決まっているものだけ */
const chatPool = (dated) => chatToday().filter((l) => !dated || l.type).map((l) => [l.text, l.pose]);
/** 動きをつけてしゃべる */
function speak(line) {
  const [text, pose] = line;
  if (POSES[pose]) play(pose); else { expr = 'happy'; setTimeout(() => { expr = 'normal'; }, 1800); }
  say(text);
}
function chatter(withContext) {
  const ctx = withContext ? contextLines() : [], dated = chatPool(true), all = ctx.concat(chatPool(false));
  if (!all.length) { speak(['もちもち〜', 'shy']); return; }                       // おしゃべりをぜんぶ消したとき
  speak(ctx.length && Math.random() < 0.6 ? pickOne(ctx) : dated.length && Math.random() < 0.5 ? pickOne(dated) : pickOne(all));
}
/** 設定画面の「試す」。もっちーが出ていなければ false */
export function previewMochiLine(text, pose) {
  if (!root || root.hidden || !P.visible || paused) return false;
  if (guide) endGuide();
  speak([text.replace(/\{祝日\}/g, '元日'), pose]);
  return true;
}

/* ---------------- 重要なお知らせ（設定 › お知らせ で「重要」にしたもの） ----------------
 * アプリを開いたとき（起動・裏から戻ったとき）に、その日に出ている分を1件ずつ話す。「わかった」を押した分は、その日はもう話さない。
 * 押す前に画面を変えた・確認の画面が出たなどで消えたときは、落ち着いてからもう一度出す。もっちーを帰している人には出さない */
let nt = null, ntTimer = 0, ntUntil = 0, ntAfter = null;
function importantToday() {
  const t = todayKey(), L = [], top = (state.settings.announcement || '').trim();
  if (top && state.settings.announceImportant) L.push({ id: '_top', text: top });
  state.notices.forEach((n) => { if (n.imp && noticeMatchesDate(n, t)) L.push({ id: n.id, text: n.text }); });
  const h = local.load(KEYS.mochiNotice) || {}, read = h.d === t ? h.r || {} : {};
  return L.filter((x) => read[x.id] !== x.text);
}
function markRead(x) {
  const t = todayKey(); let h = local.load(KEYS.mochiNotice) || {};
  if (h.d !== t) h = { d: t, r: {} };
  h.r[x.id] = x.text; local.save(KEYS.mochiNotice, h);
}
/** 開いてから30秒の間、出せるときを待つ（最新のお知らせが届くのも待てる） */
function askNotice() {
  ntUntil = Math.max(ntUntil, Date.now() + 30000);
  if (!ntTimer) ntTimer = setInterval(tryNotice, 500);
}
function stopNotice() { clearInterval(ntTimer); ntTimer = 0; ntUntil = 0; }
function tryNotice() {
  if (nt) return;
  if (!want || Date.now() > ntUntil) { stopNotice(); return; }
  if (!P.visible || paused || document.hidden || guide || act || hop || drag || tween || peek || emerge || sheetOpenEl() || !sayEl.hidden || root.classList.contains('dim')) return;
  const list = importantToday();
  if (!list.length) return;
  nt = { list, i: 0 }; showNotice();
}
function showNotice() {
  const x = nt.list[nt.i], n = nt.list.length;
  play('point');
  say(x.text, { stay: true, notice: n > 1 ? `重要なお知らせ ${nt.i + 1}/${n}` : '重要なお知らせ', actions: [{ label: nt.i < n - 1 ? '次へ' : 'わかった', v: 'notice', main: true }] });
}
function nextNotice() {
  if (!nt) return;
  markRead(nt.list[nt.i]);
  if (++nt.i < nt.list.length) { showNotice(); return; }
  nt = null; ntUntil = Date.now() + 30000; hideSay();
  const f = ntAfter; ntAfter = null; if (f) f();
}

/* ---------------- タップ ---------------- */
function onTap() {
  if (suppressTap || emerge || (peek && (peek.phase === 'sink' || !peek.target)) || (act && act.full && act.a !== GUHE)) return;
  if (act && act.a === GUHE) act = null;
  poke.v += 3.2;
  if (guide) { guide.key = null; guideTick(); return; }
  if (nt) return;                              // 重要なお知らせの途中：吹き出しのボタンで進む
  if (sayActions && sayEl && !sayEl.hidden && sayEl.classList.contains('menu')) { hideSay(); return; }
  play('point');
  showMenu();
}

/* ---------------- 表示の管理 ---------------- */
let enabledGlobal = true, running = false, lastFrame = 0, frameN = 0, lastInput = Date.now(), lastTalk = Date.now();
const prefOn = () => local.load(KEYS.mochiOn) !== false;
function canShow() {
  if (!enabledGlobal) return false;
  if (document.querySelector('.fullscreen')) return false; // 登録画面・メンテナンス中
  return true;
}
let paused = false;
/** もっちーのへやを開いている間は、案内のもっちーを描かない（へやの後ろで電池を使わないように） */
export function mochiPause(on) { paused = !!on; if (on) hideSay(); else wake(); }
function wake() { if (!running && !paused && root && !root.hidden) { running = true; lastFrame = performance.now(); requestAnimationFrame(loop); } }
function loop(t) {
  if (!root || root.hidden || document.hidden || paused) { running = false; return; }
  const dt = Math.min(0.05, (t - lastFrame) / 1000); lastFrame = t; now += dt;
  stepMove(dt); stepSheet(dt);
  update(dt); stepParts(dt);
  // じっとしているときは描く回数を減らす（電池のため）
  const busy = act || parts.length || clouds.length || drag || tween || peek || emerge || P.hang > 0.01 || Math.abs(P.swing) > 0.002 || Math.abs(poke.s) > 0.002;
  frameN++;
  if (busy || frameN % 3 === 0) render();
  if (guide) { placeArrow(); if (frameN % 6 === 0) placeSay(); }
  if (frameN % 30 === 0) { settleHome(); checkDim(); }
  if (!P.visible && !act) { root.hidden = true; running = false; return; }
  requestAnimationFrame(loop);
}
function checkDim() {
  if (!root) return;
  const busyEl = document.querySelector('.busy.show');
  const sheet = document.querySelector('.sheet-backdrop');
  // 下から出てくる画面のふちに乗っているときは、うすくしない（そのほかの、画面の後ろにいるときだけ）
  const dim = !!(busyEl || (sheet && !root.classList.contains('on-sheet')));
  root.classList.toggle('dim', dim);
  if (sayEl) { sayEl.classList.toggle('dim', dim && !guide); if (guide) placeSay(); }
}

let want = false; // 呼ばれているか（帰したときは false）
function syncNav() {
  document.querySelectorAll('[data-mochi-btn]').forEach((b) => { b.classList.toggle('out', want); b.setAttribute('aria-pressed', String(want)); });
}
export function showMochi(anim) {
  if (!root || !canShow()) return;
  want = true; syncNav();
  if (P.visible && !act) return;
  root.hidden = false;
  stopSheetMotion(); tween = null;
  place();
  if (anim && !reduceMotion()) { play('in'); }
  else { P.visible = true; P.scale = 1; }
  wake();
}
export function hideMochi(anim) {
  if (!root) return;
  want = false; syncNav(); stopSheetMotion(); tween = null; drag = null;
  if (shadowEl) shadowEl.classList.remove('on');
  endGuide(); hideSay();
  if (!P.visible) { root.hidden = true; return; }
  if (anim && !reduceMotion()) play('out', () => { P.visible = false; });
  else { P.visible = false; act = null; root.hidden = true; }
  wake();
}
/** 下のメニューの「もっちー」：呼ぶ／帰す */
export function toggleMochi() {
  if (!canShow()) return;
  if (want) { local.save(KEYS.mochiOn, false); hideMochi(true); }
  else {
    local.save(KEYS.mochiOn, true);
    showMochi(true);
    setTimeout(() => { speak(L2(pickOne(['call1', 'call2', 'call3']))); askNotice(); }, 1250);
  }
}
export function mochiVisible() { return P.visible; }
/** 下のメニューの「もっちー」ボタンの中身（A：帰っているときは寝顔と「z」、呼ぶと目を開けた顔がポンッ） */
export function mochiNavIcon() {
  const dome = '<path d="M3.5 18.5c0-6.4 3.8-10.5 8.5-10.5s8.5 4.1 8.5 10.5z" fill="#fff" stroke="#8b97ab" stroke-width="1.5" stroke-linejoin="round"/><ellipse cx="7.2" cy="15.6" rx="1.4" ry=".9" fill="#ffb3c4"/><ellipse cx="16.8" cy="15.6" rx="1.4" ry=".9" fill="#ffb3c4"/>';
  const awake = '<circle cx="9.5" cy="13.6" r="1.2" fill="#2a2a33"/><circle cx="14.5" cy="13.6" r="1.2" fill="#2a2a33"/><path d="M11 15.7c.6.5 1.4.5 2 0" fill="none" stroke="#2a2a33" stroke-width="1.1" stroke-linecap="round"/>';
  const sleep = '<path d="M8.3 13.4q1.2 1.1 2.4 0M13.3 13.4q1.2 1.1 2.4 0" fill="none" stroke="#2a2a33" stroke-width="1.1" stroke-linecap="round"/><ellipse cx="12" cy="16" rx=".7" ry=".75" fill="#5b2733"/><text class="zz" x="17.2" y="7.6" font-size="6.5" font-weight="900" fill="#8b97ab" font-family="sans-serif">z</text>';
  return `<svg class="mf f-off" viewBox="0 0 24 24" aria-hidden="true">${dome}${sleep}</svg><svg class="mf f-on" viewBox="0 0 24 24" aria-hidden="true">${dome}${awake}</svg>`;
}
export function mochiWanted() { return want; }
export function mochiEnabled() { return enabledGlobal; }

/** 画面が切り替わったとき */
export function mochiPage(id) {
  const goOrder = !!guide && guide.id === 'go' && id === 'order'; // 「お弁当を注文したい」で、注文の画面に着いた
  if (guide) endGuide();
  const moved = !!page && page !== id;
  page = id;
  if (!root) return;
  hideSay();
  if (moved && P.visible) startHop();          // 画面を変えたら、ぴょんと跳んで移動
  else if (!pos) settleHome();
  if (!P.visible) return;
  if (goOrder) { setTimeout(() => { if (page === 'order' && !guide && P.visible && !sheetOpenEl()) startGuide('order'); }, 1000); return; }
  // その画面に、その日はじめて来たときだけ知らせる
  const t = todayKey();
  const h = local.load(KEYS.mochiHint) || {};
  if (h.d !== t) { h.d = t; h.p = {}; }
  if (h.p[id] || !(id === 'order' || PAGE_STEPS[id])) return;
  setTimeout(() => {
    if (page !== id || guide || !P.visible || (act && act.full) || (sayEl && !sayEl.hidden)) return;
    h.p[id] = 1; local.save(KEYS.mochiHint, h);
    speak(L2('hint'));
  }, 900);
}

/** 全員分の表示（管理者の設定）が変わったとき */
export function mochiSettings() {
  if (!dragPreview) dragCfg = mochiDragSaved();
  const on = state.settings.mochi !== false;
  if (on === enabledGlobal) return;
  enabledGlobal = on;
  if (!on) hideMochi(false);
  else if (prefOn()) showMochi(false);
}

/** つまんだときの位置：{ x: 左右, y: 上下, k: 追いつく速さ }。全員共通（管理者の設定。サーバーの settings.mochiDrag） */
function normDrag(c) {
  c = c || {};
  const o = {};
  Object.keys(DRAG_DEF).forEach((k) => { const v = Number(c[k]); o[k] = Number.isFinite(v) && c[k] !== '' && c[k] != null ? clamp(Math.round(v), DRAG_RANGE[k][0], DRAG_RANGE[k][1]) : DRAG_DEF[k]; });
  return o;
}
let dragPreview = false;
/** 全員共通として保存されている値 */
export function mochiDragSaved() { return normDrag(state.settings.mochiDrag); }
export function mochiDragCfg() { return Object.assign({}, dragCfg); }
/** 管理者の設定画面で動かしている間だけ、この端末で試す（保存はしない）。null で保存されている値に戻す */
export function previewMochiDrag(c) {
  dragPreview = !!c;
  dragCfg = c ? normDrag(c) : mochiDragSaved();
  return Object.assign({}, dragCfg);
}
export function normMochiDrag(c) { return normDrag(c); }

/** 起動のとき（登録が済んで、最初の画面を出したあと） */
export function initMochi() {
  if (root) return;
  root = document.createElement('div');
  root.id = 'mochi'; root.className = 'mochi'; root.hidden = true;
  root.innerHTML = `<canvas width="${W}" height="${H}" aria-hidden="true"></canvas><button type="button" class="mochi-hit" aria-label="もっちー（タップで案内、ドラッグで移動）"></button>`;
  document.body.appendChild(root);
  cv = root.querySelector('canvas'); g = cv.getContext('2d'); hit = root.querySelector('.mochi-hit');
  sayEl = document.createElement('div');
  sayEl.className = 'mochi-say'; sayEl.hidden = true; sayEl.setAttribute('role', 'status');
  sayEl.innerHTML = '<button type="button" class="ms-x" aria-label="とじる" hidden>×</button><div class="ms-h" hidden></div><div class="ms-t"></div><div class="ms-a" hidden></div>'
    + '<div class="ms-p" hidden><button type="button" class="ms-room" hidden></button><button type="button" data-pg="-1" aria-label="前のページ">‹</button><span class="ms-n"></span><button type="button" data-pg="1" aria-label="次のページ">›</button></div>';
  document.body.appendChild(sayEl);
  // 「何について知りたい？」は、吹き出しを左右にはらってもページが変わる
  let sw = null, swallow = false;
  sayEl.addEventListener('pointerdown', (e) => { if (menu) sw = { x: e.clientX, y: e.clientY }; });
  sayEl.addEventListener('pointerup', (e) => {
    if (!sw || !menu) { sw = null; return; }
    const dx = e.clientX - sw.x, dy = e.clientY - sw.y; sw = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) { swallow = true; setTimeout(() => { swallow = false; }, 0); menuGo(dx < 0 ? 1 : -1); } // はらったあとの click は無視
  });
  sayEl.addEventListener('pointercancel', () => { sw = null; });
  sayEl.addEventListener('click', (e) => {
    if (swallow) return;
    if (e.target.closest('.ms-x')) { hideSay(); return; }
    const pg = e.target.closest('[data-pg]');
    if (pg) { menuGo(Number(pg.dataset.pg)); return; }
    if (e.target.closest('.ms-room')) { hideSay(); if (roomBtn) { try { roomBtn.run(); } catch (err) { /* へやが開けなくても案内は止めない */ } } return; }
    const b = e.target.closest('.ms-b');
    if (!b || !sayActions) return;
    const a = sayActions[Number(b.dataset.i)];
    if (!a) return;
    if (a.v === 'next') { if (guide) { guide.skip.add(guide.key); guide.key = null; guideTick(); } }
    else if (a.v === 'end') endGuide();
    else if (a.v === 'close') hideSay();
    else if (a.v === 'notice') nextNotice();
    else if (a.v === 'chat') { hideSay(); chatter(true); }
    else if (a.v.indexOf('g:') === 0) startGuide(a.v.slice(2));
  });
  hit.addEventListener('pointerdown', onDown);
  hit.addEventListener('pointermove', onMove);
  hit.addEventListener('pointerup', onUp);
  // 指が取られた（スクロールなど）ときは、その場に落とす
  hit.addEventListener('pointercancel', (e) => { if (drag && e.pointerId === drag.id) { if (drag.moved) onUp(e); else { drag = null; root.classList.remove('dragging'); } } });
  hit.addEventListener('click', (e) => { e.stopPropagation(); if (e.detail === 0) onTap(); }); // キーボードで押したとき
  shadowEl = document.createElement('div');
  shadowEl.className = 'mochi-shadow'; shadowEl.setAttribute('aria-hidden', 'true');
  document.body.appendChild(shadowEl);
  arrowEl = document.createElement('div');
  arrowEl.className = 'mochi-arrow'; arrowEl.hidden = true; arrowEl.setAttribute('aria-hidden', 'true');
  arrowEl.innerHTML = '<i><svg viewBox="0 0 34 40"><path d="M11 2.5h12v16.5h8.5L17 37.5 2.5 19H11z"/></svg></i>';
  document.body.appendChild(arrowEl);
  ['pointerdown', 'keydown'].forEach((ev) => document.addEventListener(ev, () => { lastInput = Date.now(); }, true));
  // 一覧をスクロールしている間は薄くする（下の文字を読みやすく）
  let scT = 0;
  document.addEventListener('scroll', () => { if (!root || root.hidden || drag) return; root.classList.add('fade'); clearTimeout(scT); scT = setTimeout(() => root.classList.remove('fade'), 700); }, true);
  window.addEventListener('resize', () => place());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { wake(); if (want) askNotice(); } });
  pos = local.load(KEYS.mochiPos) || null;
  local.remove(KEYS.mochiDrag); // 古い版の、端末ごとの値（もう使わない）
  dragCfg = mochiDragSaved();
  applyCachedLook();
  enabledGlobal = state.settings.mochi !== false;
  // しばらく操作がないとき、たまにひと言（案内中・ほかの動きの最中・裏に回しているときは話さない）
  setInterval(() => {
    if (!P.visible || guide || act || drag || tween || peek || emerge || document.hidden || root.classList.contains('dim') || (sayEl && !sayEl.hidden)) return;
    const n = Date.now();
    if (n - lastInput > 75000 && n - lastTalk > 120000) { lastTalk = n; chatter(Math.random() < 0.5); }
  }, 10000);
  startup();
}

/** 登録画面・メンテナンスの画面が閉じたとき（その日の最初なら登場してあいさつ） */
export function mochiGate() { if (root && !P.visible && !act) startup(); }
/** 登録画面・メンテナンスの画面が出ているとき：もっちーは出さない（顔を出していた途中でも、すぐ消す）。閉じたら mochiGate() で戻る */
export function mochiShut() {
  if (!root) return;
  act = null; hideMochi(false);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.restore(); // 次に出たとき、前の人の姿が一瞬見えないように
}

function startup() {
  if (!canShow() || !prefOn()) return;
  const t = todayKey();
  if (local.load(KEYS.mochiDay) !== t) {
    local.save(KEYS.mochiDay, t);
    setTimeout(() => {
      showMochi(true);
      setTimeout(() => {
        // その日のあいさつ → 日や曜日が決まっているおしゃべりがあれば、続けてひとつ。重要なお知らせがあるときは、そちらを先に
        const hello = () => {
          if (!P.visible || guide) return;
          const ctx = contextLines()[0], g0 = greeting(), text = g0[0] + ' ' + (ctx ? ctx[0] : L2('helloEnd')[0]), dated = chatPool(true);
          speak([text, g0[1]]);
          if (dated.length) setTimeout(() => { if (P.visible && !guide && !nt && !act && sayEl.hidden && !sheetOpenEl() && !paused) speak(pickOne(dated)); }, sayMs(text) + 700);
        };
        if (importantToday().length) ntAfter = hello; else hello();
        askNotice();
      }, 1250);
    }, 700);
  } else { showMochi(false); askNotice(); }
}
