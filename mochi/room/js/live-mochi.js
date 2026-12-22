/* live-mochi.js — 動くもっちーのキャンバス */
/* =========================================================
 * 4. ライブもっちーキャンバス管理
 * ========================================================= */
const LIVE = new Set();
function fitCanvas(cv) { const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); const w = Math.max(1, Math.round(r.width * d)), h = Math.max(1, Math.round(r.height * d)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } return { w: r.width, h: r.height, d }; }
function paintMochi(cv, opt, t) {
  const { w, h, d } = fitCanvas(cv); if (!w || !h) return;
  paintOn(cv.getContext('2d'), w, h, d, opt, t);
}
function paintOn(c, w, h, d, opt, t) {
  c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h);
  const look = opt.look ? opt.look() : S.look;
  const tall = MochiAcc.isTall(Object.values(look.acc || {}));
  const s = Math.min(w / 3.3, h / (tall ? 3.1 : 2.4));
  const pose = opt.pose ? opt.pose(t) : { expr: 'happy' };
  if (opt.sil) { drawSilhouette(c, w / 2, h - s * 0.3, s, t); return; }
  drawMochi(c, w / 2, h - s * 0.3, s, pose, look, t);
}
function liveMochi(cv, opt) { const o = Object.assign({ cv }, opt); LIVE.add(o); return o; }
/* ---- 一覧の小さな絵（クローゼット・ずかん）：止まった絵なので、同じ絵は1回だけ描いて使い回す ----
 *  まだ描いていない絵は、1フレームに少しずつ（約6ms まで）描く。持ち物が多くても、パネルを開くときに画面が固まらない
 *  （上から順に描くので、見えている所から出てくる） */
const THUMB = new Map(), THUMB_MAX = 400, thumbQ = [];
let thumbRun = false;
function stillMochi(cv, look, pose) {
  thumbQ.push({ cv, look, pose });
  if (!thumbRun) { thumbRun = true; requestAnimationFrame(thumbStep); }
}
function thumbStep() {
  const t0 = performance.now();
  let made = 0;
  while (thumbQ.length) {
    const j = thumbQ[0];
    if (!j.cv.isConnected) { thumbQ.shift(); continue; }
    const { w, h, d } = fitCanvas(j.cv);
    if (!w || !h) { thumbQ.shift(); continue; }
    const key = j.cv.width + 'x' + j.cv.height + '|' + JSON.stringify(j.look) + '|' + JSON.stringify(j.pose || {});
    let src = THUMB.get(key);
    if (!src) {
      if (made && performance.now() - t0 > 6) break;      // このフレームはここまで（続きは次のフレーム）
      src = document.createElement('canvas'); src.width = j.cv.width; src.height = j.cv.height;
      paintOn(src.getContext('2d'), w, h, d, { look: () => j.look, pose: () => Object.assign({ expr: 'happy', shadow: false }, j.pose || {}) }, 1.3);
      if (THUMB.size >= THUMB_MAX) THUMB.delete(THUMB.keys().next().value);
      THUMB.set(key, src); made++;
    }
    const c = j.cv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, j.cv.width, j.cv.height); c.drawImage(src, 0, 0);
    thumbQ.shift();
  }
  if (thumbQ.length) requestAnimationFrame(thumbStep); else thumbRun = false;
}
function drawSilhouette(c, x, y, s, t) {
  c.save(); c.translate(x, y); c.scale(s, s);
  c.beginPath(); SIL.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b))); c.closePath();
  c.fillStyle = '#0c110f'; c.fill(); c.strokeStyle = 'rgba(255,170,205,.5)'; c.lineWidth = 0.03; c.stroke();
  [-1, 1].forEach((k) => { c.save(); c.shadowColor = '#ffd0e0'; c.shadowBlur = 18; c.fillStyle = '#fff0f5'; c.beginPath(); c.ellipse(k * 0.22, -1.02, 0.07, 0.09, 0, 0, 7); c.fill(); c.restore();
    c.fillStyle = `rgba(255,255,255,${0.6 + 0.4 * Math.sin(t * 4)})`; star(c, k * 0.22, -1.02, 0.15, 4); c.fill(); });
  c.restore();
}
function loop(now) {
  const t = now / 1000;
  LIVE.forEach((o) => { if (!o.cv.isConnected) { LIVE.delete(o); return; } if ((o.cv.offsetParent === null || o.cv.closest('.room.arcdone .stage, .room:not(.arc) .arcade, .arcade.playing .arcfloor')) && !o.always) return; paintMochi(o.cv, o, t); });
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

function drawCoin(cv) { const { w, h, d } = fitCanvas(cv); if (w < 4 || h < 4) return; const c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h); const r = Math.min(w, h) / 2 - 1; const g = c.createRadialGradient(w / 2 - r * 0.3, h / 2 - r * 0.35, r * 0.1, w / 2, h / 2, r); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#ebe2cf'); c.fillStyle = g; c.beginPath(); c.arc(w / 2, h / 2, r, 0, 7); c.fill(); c.strokeStyle = '#d9c79f'; c.lineWidth = 1.5; c.stroke(); c.fillStyle = '#b8955a'; c.font = `900 ${Math.round(r * 1.05)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('も', w / 2, h / 2 + 1); }
document.querySelectorAll('[data-coin]').forEach(drawCoin);

const buddyCv = $('buddyCv');
liveMochi(buddyCv, { pose: (t) => {
  const m = S.mood, a = S.buddyAct, u = a ? (performance.now() - a.t0) / 1000 : 9;
  const excited = S.playing;
  const hop = a && a.k === 'hop' && u < 0.5 ? Math.sin(u / 0.5 * Math.PI) : 0;
  const wave = excited ? Math.sin(t * 10) : 0;
  const ex = { normal: 'normal', happy: 'happy', hype: 'surprise', sparkle: 'sparkle', sad: 'sad' }[m] || 'normal';
  return { expr: ex, blink: m === 'normal' && (t % 4.1) < 0.12, aL: excited ? -1.6 - wave * 0.4 : -0.05 - hop * 1.2, aR: excited ? 1.6 + wave * 0.4 : 0.05 + hop * 1.2,
    sy: 1 + (excited ? Math.abs(Math.sin(t * 10)) * 0.07 : Math.sin(t * 2) * 0.02) + hop * 0.1, sx: 1 - hop * 0.06, tilt: excited ? Math.sin(t * 5) * 0.05 : 0, rotY: S.bdRot || 0 };
} });
function setMood(m, text) { S.mood = m; if (text) $('say').textContent = text; }
