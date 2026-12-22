/* roulette.js — もちルーレット */
/* =========================================================
 * もちルーレット（ヨーロピアン：0〜36。本物のカジノと同じ賭け方・配当）
 *   ストレート 35倍 / スプリット 17倍 / ストリート 11倍 / コーナー（フォー）8倍 / シックスライン 5倍
 *   ダズン・カラム 2倍 / 赤黒・偶奇・前半後半 1倍（配当は賭けたチップに上乗せ）。0が出ると外側の賭けは負け
 *   何か所にでも置ける。チップを置かない「むりょう」は★を1か所だけ置けて、当たると＋1
 * ========================================================= */
const RW = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const rcol = (n) => (n === 0 ? 'g' : REDS.has(n) ? 'r' : 'b');
const RATIO = { 1: 35, 2: 17, 3: 11, 4: 8, 6: 5 };
/* ---- ルーレットの物理（玉を「重さのある球」として計算する） ----
 *  単位：1 = 約3.6mm（外周の壁の半径 112.5 ≒ 40cm）。重力 g = 2725/s²。角度は上から見て反時計回りが＋。
 *  台の形は、中心からの距離 r と高さ y の「断面の線」（RPROF）で決める。玉はこの線と球としてぶつかる
 *  （坂・段・かべ・ポケットのふちもすべて同じ計算。見た目もこの線から描く）。
 *  ほかに、ダイヤ8こ（金属のでっぱり）と仕切り（フレット。回転盤といっしょに動く）にぶつかる。
 *  玉は重力・空気抵抗・ころがり摩擦をうけ、外周の壁に押しつけられて回る。速さが落ちて
 *  遠心力で壁にくっついていられなくなると、坂をらせんに落ちていく（本物と同じ）。
 *  先に最後まで計算して、1/120秒ごとの記録を返す。どの数字も同じ確率（1/37）で出る。
 */
const RSTEP = Math.PI * 2 / 37;
const RG = { rimO: 124, rimI: 113, wall: 112.5, trackI: 100, lowI: 85, numO: 84, numI: 70, pockI: 56, coneT: 13, ball: 3.4, diaR: 93, fretTop: -4.4, floor: -6.4, numY0: -0.5, numY1: -4 };
/** 断面の線（外から中へ）。m は、その点から次の点までの面の性質 */
const RPROF = (() => {
  const M = {
    rim: { e: 0.35, mu: 0.05, rot: false }, wall: { e: 0.35, mu: 0.052, rot: false }, track: { e: 0.3, mu: 0.012, rot: false }, stator: { e: 0.42, mu: 0.012, rot: false },
    gap: { e: 0.4, mu: 0.03, rot: true }, num: { e: 0.4, mu: 0.03, rot: true }, pwall: { e: 0.4, mu: 0.03, rot: true }, floor: { e: 0.38, mu: 0.035, rot: true }, cone: { e: 0.4, mu: 0.03, rot: true },
  };
  const P = [[124, 14, 'rim'], [112.5, 14, 'wall'], [112.5, 10.34, 'track'], [100, 6.5, 'stator'], [85, 0, 'gap'], [84, RG.numY0, 'num'], [70, RG.numY1, 'pwall']];
  for (let r = 70; r > 56.01; r -= 2) { const q = (r - 63) / 7; P.push([r, RG.floor + q * q * 0.8, 'floor']); }
  P.push([56, -5.6, 'pwall'], [56, -3, 'cone'], [13, 6.9, 'cone'], [0, 7.6, null]);
  return P.map(([r, y, m]) => ({ r, y, m: m ? M[m] : null, name: m }));
})();
/** 上から見た面の高さ（かげを落とす所など） */
function rSurfY(r) {
  for (let i = 0; i < RPROF.length - 1; i++) {
    const a = RPROF[i], b = RPROF[i + 1];
    if (a.r === b.r) continue;
    if (r <= a.r && r >= b.r) return a.y + (b.y - a.y) * (a.r - r) / (a.r - b.r);
  }
  return 7.6;
}
/** ダイヤ：たて（中心へ向く）・よこ（回る向き）を交互に。カプセル形の金属 */
const RDIA = [...Array(8)].map((_, k) => {
  const a = k * Math.PI / 4, half = k % 2 ? 3.4 : 4, rad = 1.1, c = [Math.cos(a), Math.sin(a)], t = [-Math.sin(a), Math.cos(a)];
  const P = (u, w) => [c[0] * (RG.diaR + u) + t[0] * w, rSurfY(RG.diaR + u) + 0.2, c[1] * (RG.diaR + u) + t[1] * w];
  return k % 2 ? { a, rad, half, p1: P(0, -half), p2: P(0, half), vert: false } : { a, rad, half, p1: P(-half, 0), p2: P(half, 0), vert: true };
});
function rouletteSim(rand, ar0, wr0) {
  rand = rand || Math.random;
  const dt = 1 / 1920, g = 2725, R = RG.ball, RW0 = RG.wall - R;
  let ar = ar0 ?? rand() * Math.PI * 2, wr = wr0 ?? 0.6; const wrT = 2.2 + rand() * 0.7;   // 回転盤（ディーラーが回しなおす）
  // 玉：外周の壁にそわせて、時計回りに投げ入れる
  const a0 = rand() * Math.PI * 2, sp0 = 1380 + rand() * 260;
  const p = [Math.cos(a0) * RW0, rSurfY(RW0) + R + 0.5, Math.sin(a0) * RW0], v = [Math.sin(a0) * sp0, 0, -Math.cos(a0) * sp0];
  const out = []; let t = 0, th = a0, thPrev = a0, tLeave = 0, tRotor = 0, tLock = 0, still = 0, lock = null, pocket = -1;
  const hits = { dia: 0, fret: 0, bounce: 0 };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  /** ぶつかる・のる：n＝相手から玉へ向く向き、depth＝めりこみ、vs＝相手の速さ */
  const contact = (n, depth, vs, e, muR, kind) => {
    p[0] += n[0] * depth; p[1] += n[1] * depth; p[2] += n[2] * depth;
    const vr = [v[0] - vs[0], v[1] - vs[1], v[2] - vs[2]], vn = dot(vr, n);
    if (vn >= 0) return false;
    const vt = [vr[0] - n[0] * vn, vr[1] - n[1] * vn, vr[2] - n[2] * vn], vtl = Math.hypot(...vt);
    const bounce = -vn > 14, dvn = -vn * (bounce ? 1 + e : 1);
    if (bounce) { hits.bounce++; if (kind) hits[kind]++; }
    // はねる時は、すべる向きの速さの一部が回転にかわる（球なので最大 2/7）。のっている時は、ころがり摩擦
    const red = vtl > 0 ? Math.min(vtl * (bounce ? 2 / 7 : 1), (bounce ? 0.1 : muR) * dvn) / vtl : 0;
    const nv = bounce ? -vn * e : 0;
    for (let j = 0; j < 3; j++) v[j] = vs[j] + vt[j] * (1 - red) + n[j] * nv;
    return bounce;
  };
  const rotV = (x, z) => [-wr * z, 0, wr * x];
  for (let i = 0; i < 1920 * 22; i++) {
    t += dt; ar += wr * dt;
    if (t < 0.9) wr += (wrT - wr) * Math.min(1, dt * 5); else wr *= 1 - 0.012 * dt;
    if (lock) {                                                         // ポケットに入った：回転盤といっしょに
      const a = ar + lock.phi; p[0] = Math.cos(a) * lock.r; p[2] = Math.sin(a) * lock.r; p[1] = lock.y;
      if (t - tLock > 3.2) break;
    } else {
      // 重力と空気抵抗
      const sp = Math.hypot(...v); v[1] -= g * dt;
      for (let j = 0; j < 3; j++) { v[j] -= 4e-5 * sp * v[j] * dt; p[j] += v[j] * dt; }
      // 断面の線とぶつかる（近い線分すべて）
      for (let s = 0; s < RPROF.length - 1; s++) {
        const A = RPROF[s], B = RPROF[s + 1]; if (!A.m) continue;
        const r = Math.hypot(p[0], p[2]); if (Math.min(A.r, B.r) > r + R || Math.max(A.r, B.r) < r - R) continue;
        const sx = B.r - A.r, sy = B.y - A.y, L2 = sx * sx + sy * sy;
        const k = Math.max(0, Math.min(1, ((r - A.r) * sx + (p[1] - A.y) * sy) / L2));
        const cr = A.r + sx * k, cy = A.y + sy * k, dr = r - cr, dy = p[1] - cy, dl = Math.hypot(dr, dy);
        if (dl >= R || dl < 1e-6) continue;
        const ux = p[0] / r, uz = p[2] / r, n = [ux * dr / dl, dy / dl, uz * dr / dl];
        contact(n, R - dl, A.m.rot ? rotV(p[0], p[2]) : [0, 0, 0], A.m.e, A.m.mu, null);
      }
      let r = Math.hypot(p[0], p[2]);
      // ダイヤ（坂の上の金属）
      if (r > 86 && r < 100) for (const D of RDIA) {
        const ab = [D.p2[0] - D.p1[0], D.p2[1] - D.p1[1], D.p2[2] - D.p1[2]], ap = [p[0] - D.p1[0], p[1] - D.p1[1], p[2] - D.p1[2]];
        const s = Math.max(0, Math.min(1, dot(ap, ab) / dot(ab, ab))), q = [D.p1[0] + ab[0] * s, D.p1[1] + ab[1] * s, D.p1[2] + ab[2] * s];
        const df = [p[0] - q[0], p[1] - q[1], p[2] - q[2]], dl = Math.hypot(...df);
        if (dl < R + D.rad && dl > 1e-6) {
          contact(df.map((x) => x / dl), R + D.rad - dl, [0, 0, 0], 0.6, 0.02, 'dia');
          if (Math.hypot(...v) < 40) {                                   // ダイヤの先で止まらない（少しでもずれていれば、そちらへころがる）
            const ta = Math.atan2(p[2], p[0]); let w = ta - D.a; w -= Math.round(w / (Math.PI * 2)) * Math.PI * 2;
            const sg = w > 0.002 ? 1 : w < -0.002 ? -1 : rand() < 0.5 ? 1 : -1; v[0] -= Math.sin(ta) * sg * 260 * dt; v[2] += Math.cos(ta) * sg * 260 * dt;
          }
        }
      }
      // 仕切り（フレット）：玉に近い2まい。うすい金属の板として、面・上のふち・はしにぶつかる
      r = Math.hypot(p[0], p[2]);
      if (r < RG.numI + R && r > RG.pockI - R) {
        const rel = Math.atan2(p[2], p[0]) - ar, k0 = Math.floor((-rel) / RSTEP - 0.5);
        for (const k of [k0, k0 + 1]) {
          const fa = ar - (k + 0.5) * RSTEP, ca = Math.cos(fa), sa = Math.sin(fa);
          const uu = p[0] * ca + p[2] * sa, ww = -p[0] * sa + p[2] * ca;
          const cu = Math.max(RG.pockI + 0.3, Math.min(RG.numI - 0.2, uu)), cy = Math.max(RG.floor - 1, Math.min(RG.fretTop, p[1]));
          const du = uu - cu, dy = p[1] - cy, dl = Math.hypot(du, ww, dy), lim = R + 0.3;
          if (dl < lim && dl > 1e-6) {
            const n = [(du * ca - ww * sa) / dl, dy / dl, (du * sa + ww * ca) / dl];
            contact(n, lim - dl, rotV(cu * ca, cu * sa), 0.7, 0.03, 'fret');
            if (n[1] > 0.85) { const sg = ww > 0.02 ? 1 : ww < -0.02 ? -1 : rand() < 0.5 ? 1 : -1; v[0] -= sa * sg * 260 * dt; v[2] += ca * sg * 260 * dt; }   // 仕切りの上にのったら、どちらかへころがる
          }
        }
      }
      r = Math.hypot(p[0], p[2]);
      if (!tLeave && r < RW0 - 1.5) tLeave = t;
      if (!tRotor && r < RG.numO) tRotor = t;
      // 止まった？（ポケットの中で、回転盤に対してほとんど動かない）
      if (r > RG.pockI && r < RG.numI) {
        const vs = rotV(p[0], p[2]), rv = Math.hypot(v[0] - vs[0], v[1] - vs[1], v[2] - vs[2]);
        still = rv < 6 && p[1] - (rSurfY(r) + R) < 0.8 ? still + dt : 0;
        if (still > 0.25 || t > 20) {
          const phi = Math.atan2(p[2], p[0]) - ar;
          pocket = ((Math.round(-phi / RSTEP) % 37) + 37) % 37; tLock = t; lock = { phi, r, y: p[1] };
        }
      }
    }
    // 記録（1/120秒ごと。角度はつなげて記録）
    const a = Math.atan2(p[2], p[0]); let da = a - thPrev; da -= Math.round(da / (Math.PI * 2)) * Math.PI * 2; th += da; thPrev = a;
    if (i % 16 === 0) out.push([ar, Math.hypot(p[0], p[2]), th, p[1]]);
  }
  return { frames: out, pocket, num: RW[pocket], tLeave, tRotor, tLock, hits };
}

/* ---- 疑似3Dの回転盤（ななめ上から見るカメラ。面を奥から順にぬる） ----
 *  形は物理と同じ「断面の線」（RPROF）から作るので、見た目と玉の動きがずれない。
 *  動かない台（ボウル）は、カメラが止まっている間は1回だけ描いて使い回す（軽くするため）。
 */
const RCOL = { r: [214, 40, 58], b: [30, 26, 40], g: [24, 140, 88], wood: [122, 72, 32], woodD: [78, 44, 20], woodL: [150, 96, 48], gold: [222, 172, 72], chrome: [222, 226, 236], track: [96, 58, 28], stator: [74, 46, 27] };
const RLIGHT = (() => { const v = [-0.35, 1, -0.55], l = Math.hypot(...v); return v.map((x) => x / l); })();
const rgb = (c, k) => `rgb(${Math.min(255, c[0] * k) | 0},${Math.min(255, c[1] * k) | 0},${Math.min(255, c[2] * k) | 0})`;
/** カメラ：p＝見下ろす角度、F＝大きさ、(ox,oy)＝回転盤の中心が来る画面の位置 */
function rCam(p, F, ox, oy) { const cp = Math.cos(p), sp = Math.sin(p), D = 430; return { p, F, ox, oy, cp, sp, D, pos: [0, D * sp, -D * cp] }; }
function rProj(C, X, Y, Z) { const yc = Y * C.cp + Z * C.sp, zc = -Y * C.sp + Z * C.cp + C.D; return [C.ox + C.F * X / zc, C.oy - C.F * yc / zc, zc]; }
/** 回転盤ぜんぶが横はばにおさまる大きさと、たての真ん中 */
function rFit(p, W, cy, R0, Ys) {
  const C = rCam(p, 1, 0, 0); let mx = 0, y0 = 1e9, y1 = -1e9;
  for (let i = 0; i < 72; i++) { const a = i * Math.PI / 36; for (const Y of Ys) { const q = rProj(C, R0 * Math.cos(a), Y, R0 * Math.sin(a)); mx = Math.max(mx, Math.abs(q[0])); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); } }
  const F = W / 2 / mx; return { F, oy: cy - (y0 + y1) / 2 * F };
}
const RVIEW0 = { p: 0.94, F: 570, ox: 195, oy: 420 };
const RVIEW1 = (() => { const p = 1.17, f = rFit(p, 386, 400, RG.lowI + 0.5, [0]); return { p, F: f.F, ox: 195, oy: f.oy }; })();   // 数字の輪の外のふちが、画面のはばいっぱい

const RWHEEL = {
  /** 面を集める道具 */
  kit(C) {
    const polys = [];
    const add = (pts3, col, rule, opt = {}) => {
      const a = pts3[0], b = pts3[1], d = pts3[pts3.length - 1];
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
      let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const nl = Math.hypot(...n) || 1; n = n.map((x) => x / nl);
      let cx = 0, cy = 0, cz = 0; pts3.forEach((p) => { cx += p[0]; cy += p[1]; cz += p[2]; }); cx /= pts3.length; cy /= pts3.length; cz /= pts3.length;
      if (rule === 'up' && n[1] < 0) n = n.map((x) => -x);
      if (rule === 'in' && n[0] * -cx + n[2] * -cz < 0) n = n.map((x) => -x);
      if (rule === 'out' && n[0] * cx + n[2] * cz < 0) n = n.map((x) => -x);
      let vis = n[0] * (C.pos[0] - cx) + n[1] * (C.pos[1] - cy) + n[2] * (C.pos[2] - cz);
      if (rule === 'two') { if (vis < 0) n = n.map((x) => -x); vis = 1; }
      if (vis <= 0) return;
      const lam = Math.max(0, n[0] * RLIGHT[0] + n[1] * RLIGHT[1] + n[2] * RLIGHT[2]);
      polys.push({ pts: pts3.map((p) => rProj(C, p[0], p[1], p[2])), z: rProj(C, cx, cy, cz)[2] + (opt.dz || 0), fill: rgb(col, (opt.amb ?? 0.5) + (opt.dif ?? 0.62) * lam), stroke: opt.stroke, text: opt.text });
    };
    const P = (r, y, a) => [r * Math.cos(a), y, r * Math.sin(a)];
    /** 断面の1本の線分を、ぐるっと1周の帯にする */
    const band = (A, B, n, a0, colF, opt) => {
      const rule = (opt && opt.rule) || (A.r === B.r ? 'in' : 'up');
      for (let i = 0; i < n; i++) {
        const a = a0 + i * Math.PI * 2 / n, b = a + Math.PI * 2 / n, m = (a + b) / 2;
        add([P(A.r, A.y, a), P(A.r, A.y, m), P(A.r, A.y, b), P(B.r, B.y, b), P(B.r, B.y, m), P(B.r, B.y, a)], typeof colF === 'function' ? colF(i) : colF, rule, opt);
      }
    };
    return { polys, add, P, band };
  },
  flush(c, C, polys) {
    polys.sort((p, q) => q.z - p.z);
    for (const p of polys) {
      if (p.shadow) { c.beginPath(); c.ellipse(p.c[0], p.c[1], p.rx, p.rx * p.k, 0, 0, 7); c.fillStyle = `rgba(0,0,0,${p.a})`; c.fill(); continue; }
      if (p.sphere) { this.sphere(c, p); continue; }
      c.beginPath(); p.pts.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.closePath();
      c.fillStyle = p.fill; c.fill();
      if (p.stroke) { c.strokeStyle = p.stroke; c.lineWidth = 0.7; c.stroke(); } else { c.strokeStyle = p.fill; c.lineWidth = 0.6; c.stroke(); }   // すきまが見えないように
      if (p.text) this.num(c, C, p.text.n, p.text.a);
    }
  },
  /** 動かない台：かげ・ふち・玉のレール・坂・ダイヤ */
  drawStatic(c, C) {
    const s0 = rProj(C, 0, -16, 0), s1 = rProj(C, 140, -16, 0), s2 = rProj(C, 0, -16, 140);
    c.save(); c.translate(s0[0], s0[1] + 6); c.scale(1, Math.max(0.2, (s0[1] - s2[1]) / (s1[0] - s0[0])));
    c.beginPath(); c.arc(0, 0, s1[0] - s0[0], 0, 7); c.fillStyle = 'rgba(0,0,0,.42)'; c.fill(); c.restore();
    const K = this.kit(C), N = 56, pr = RPROF;
    K.band({ r: RG.rimO, y: -14 }, { r: RG.rimO, y: 14 }, N, 0, RCOL.woodD, { amb: 0.45, rule: 'out' });
    K.band(pr[0], pr[1], N, 0, (i) => (i % 2 ? RCOL.wood : [128, 76, 34]), { amb: 0.55 });
    K.band(pr[1], pr[2], N, 0, [138, 88, 44], { amb: 0.5 });
    K.band(pr[2], pr[3], N, 0, RCOL.track, { amb: 0.6 });
    K.band(pr[3], pr[4], N, 0, (i) => (i % 2 ? RCOL.stator : [80, 50, 30]), { amb: 0.55 });
    // ふちの金の線
    for (let i = 0; i < N; i++) { const a = i * Math.PI * 2 / N, b = a + Math.PI * 2 / N; K.add([K.P(113.6, 14.05, a), K.P(113.6, 14.05, b), K.P(112.5, 14.05, b), K.P(112.5, 14.05, a)], RCOL.gold, 'up', { amb: 0.75, dz: -0.2 }); }
    // ダイヤ（物理のカプセルと同じ大きさ）
    for (const D of RDIA) {
      const ca = Math.cos(D.a), sa = Math.sin(D.a), L = D.half + D.rad, Wd = D.rad * 1.2;
      const pt = (u, w, h) => { const r = RG.diaR + u; return [ca * r - sa * w, rSurfY(r) + h, sa * r + ca * w]; };
      const top = D.vert ? [pt(-D.half, 0, 1.3), pt(D.half, 0, 1.3)] : [pt(0, -D.half, 1.3), pt(0, D.half, 1.3)];
      const q = D.vert ? [pt(-L, 0, 0), pt(0, Wd, 0), pt(L, 0, 0), pt(0, -Wd, 0)] : [pt(-Wd, 0, 0), pt(0, L, 0), pt(Wd, 0, 0), pt(0, -L, 0)];
      const o = { amb: 0.55, dif: 0.75, dz: -0.6 };
      if (D.vert) { K.add([q[0], top[0], top[1], q[2], q[1]].reverse(), RCOL.chrome, 'up', o); K.add([q[0], top[0], top[1], q[2], q[3]], RCOL.chrome, 'up', o); }
      else { K.add([q[3], top[0], top[1], q[1], q[0]], RCOL.chrome, 'up', o); K.add([q[3], top[0], top[1], q[1], q[2]], RCOL.chrome, 'up', o); }
    }
    this.flush(c, C, K.polys);
  },
  /** 回転盤と玉 */
  drawRotor(c, C, ar, ball) {
    const K = this.kit(C), { add, P } = K, pr = RPROF, pc = (i) => RCOL[rcol(RW[i])];
    const iNum = pr.findIndex((q) => q.name === 'num'), iFl = pr.findIndex((q) => q.name === 'floor');
    K.band(pr[iNum - 1], pr[iNum], 37, ar - RSTEP / 2, RCOL.gold, { amb: 0.75 });
    const A = pr[iNum], B = pr[iNum + 1];
    for (let i = 0; i < 37; i++) {
      const a = ar - i * RSTEP - RSTEP / 2, b = a + RSTEP, m = a + RSTEP / 2;      // 本物と同じく、上から見て時計回りに 0・32・15…
      add([P(A.r, A.y, a), P(A.r, A.y, m), P(A.r, A.y, b), P(B.r, B.y, b), P(B.r, B.y, m), P(B.r, B.y, a)], pc(i), 'up', { amb: 0.62, stroke: 'rgba(240,200,110,.9)', text: { n: RW[i], a: m } });
      add([P(B.r, B.y, a), P(B.r, B.y, b), P(B.r, pr[iFl].y, b), P(B.r, pr[iFl].y, a)], RCOL.woodD, 'in', { amb: 0.5 });
      for (let s = iFl; s < pr.length && pr[s].name === 'floor'; s++) { const F0 = pr[s], F1 = pr[s + 1]; add([P(F0.r, F0.y, a), P(F0.r, F0.y, m), P(F0.r, F0.y, b), P(F1.r, F1.y, b), P(F1.r, F1.y, m), P(F1.r, F1.y, a)], pc(i).map((x) => x * 0.72), 'up', { amb: 0.6, dz: 2 }); }
      add([P(RG.pockI, -5.6, a), P(RG.pockI, -5.6, b), P(RG.pockI, -3, b), P(RG.pockI, -3, a)], RCOL.woodD, 'out', { amb: 0.5 });
      add([P(RG.numI - 0.2, RG.fretTop, b), P(RG.pockI + 0.3, RG.fretTop, b), P(RG.pockI + 0.3, RG.floor - 0.2, b), P(RG.numI - 0.2, RG.floor - 0.2, b)], RCOL.chrome, 'two', { amb: 0.6, dif: 0.6, dz: -0.3 });   // 仕切り
    }
    const iC = pr.findIndex((q) => q.name === 'cone' && q.r === RG.pockI && q.y === -3);
    K.band(pr[iC], pr[iC + 1], 32, ar, (i) => (i % 8 === 0 ? RCOL.gold : i % 2 ? RCOL.woodL : [140, 88, 42]), { amb: 0.55 });
    K.band(pr[iC + 1], pr[iC + 2], 16, ar, RCOL.gold, { amb: 0.7 });
    // まん中の飾り（タレット）
    K.band({ r: 5, y: 16 }, { r: 5, y: 7.4 }, 12, ar, RCOL.chrome, { amb: 0.55, dif: 0.6, rule: 'out' });
    K.band({ r: 5, y: 16 }, { r: 0.01, y: 17.5 }, 12, ar, RCOL.gold, { amb: 0.7 });
    for (let k = 0; k < 4; k++) {
      const a = ar + k * Math.PI / 2 + 0.2, w = 0.11;
      add([P(4, 15.6, a - w * 4), P(21, 13.6, a - w), P(21, 13.6, a + w), P(4, 15.6, a + w * 4)], RCOL.gold, 'up', { amb: 0.65, dz: -6 });
      const kp = P(22.5, 14.2, a), q = rProj(C, ...kp); K.polys.push({ sphere: true, c: q, rad: C.F * 2.6 / q[2], z: q[2] - 6.5, col: '#f6d27a' });
    }
    // 玉と、そのかげ
    if (ball) {
      const { ab, r, y } = ball, bq = rProj(C, ...P(r, y, ab)), sy = rSurfY(r), sq = rProj(C, ...P(r, sy + 0.2, ab));
      const h = Math.max(0, y - sy - RG.ball), rad = C.F * RG.ball / bq[2];
      K.polys.push({ shadow: true, c: sq, rx: rad * (1.1 - Math.min(0.5, h * 0.04)), k: C.sp, a: Math.max(0.06, 0.42 - h * 0.03), z: sq[2] - 1.2 });
      K.polys.push({ sphere: true, ball: true, c: bq, rad, z: bq[2] - 1.5 });
    }
    this.flush(c, C, K.polys);
  },
  /** 数字：盤の面にねかせて、いつも読める向きにする */
  num(c, C, n, a) {
    const rm = (RG.numO + RG.numI) / 2, y = (RPROF.find((q) => q.name === 'num').y + RG.numY1) / 2 + 0.05;
    const o = rProj(C, rm * Math.cos(a), y, rm * Math.sin(a));
    const t = rProj(C, rm * Math.cos(a + 0.01), y, rm * Math.sin(a + 0.01)), ro = rProj(C, (rm + 1) * Math.cos(a), y + (RG.numY0 - RG.numY1) / (RG.numO - RG.numI), (rm + 1) * Math.sin(a));
    let tx = -(t[0] - o[0]) / (rm * 0.01), ty = -(t[1] - o[1]) / (rm * 0.01), ux = ro[0] - o[0], uy = ro[1] - o[1];
    if (uy > 0) { tx = -tx; ty = -ty; ux = -ux; uy = -uy; }            // 文字の「上」は外がわ。画面で下向きのときは、ひっくり返して読めるように
    const k0 = c.getTransform();
    c.setTransform(k0.a * tx, k0.a * ty, -k0.a * ux, -k0.a * uy, k0.a * o[0] + k0.e, k0.a * o[1] + k0.f);
    c.font = '900 7.4px system-ui,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff';
    c.fillText(String(n), 0, 0.3);
    c.setTransform(k0);
  },
  sphere(c, p) {
    const [x, y] = p.c, r = p.rad, g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    if (p.ball) { g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, '#f3ece2'); g.addColorStop(1, '#bdb2a6'); }
    else { g.addColorStop(0, '#fff6d0'); g.addColorStop(0.6, p.col); g.addColorStop(1, '#9a6a1a'); }
    c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = g; c.fill();
    if (p.ball && r > 6.5) {                                           // ちびもっちーの顔（大きく見えるとき）
      c.fillStyle = '#6b5650'; c.beginPath(); c.arc(x - r * 0.3, y + r * 0.05, r * 0.1, 0, 7); c.arc(x + r * 0.3, y + r * 0.05, r * 0.1, 0, 7); c.fill();
      c.fillStyle = 'rgba(255,150,175,.7)'; c.beginPath(); c.ellipse(x - r * 0.5, y + r * 0.3, r * 0.14, r * 0.08, 0, 0, 7); c.ellipse(x + r * 0.5, y + r * 0.3, r * 0.14, r * 0.08, 0, 0, 7); c.fill();
    }
  },
};
/* ---- チップを置くテーブル（スマホ向けに縦長。本物と同じならび） ---- */
const RB = { EM: 14, DZ: 60, GX: 106, CW: 88, ZH: 38, RH: 35, CH2: 36 };
const RN = (c, r) => 3 * r + c + 1;
const RPAYT = [['ストレート', '数字1つ', 36], ['スプリット', 'となりの2つ（線の上）', 18], ['ストリート', '横の3つ（はしの線）', 12], ['トリオ', '0と2つ', 12], ['コーナー', '4つ（角）', 9], ['ファースト・フォー', '0・1・2・3', 9], ['シックスライン', '横2列の6つ（はしの角）', 6], ['ダズン', '1st12・2nd12・3rd12', 3], ['カラム（列）', '2 to 1（たて1列）', 3], ['赤・黒／偶数・奇数／1〜18・19〜36', '半分', 2]];
/** 賭け方の名前 */
function rBetName(b) {
  if (b.key && !b.key.startsWith('in:')) return b.key.startsWith('doz') ? 'ダズン' : b.key.startsWith('col') ? 'カラム（列）' : '';
  const n = b.nums.length;
  return n === 1 ? 'ストレート' : n === 2 ? 'スプリット' : n === 3 ? (b.nums.includes(0) ? 'トリオ' : 'ストリート') : n === 4 ? (b.nums.includes(0) ? 'ファースト・フォー' : 'コーナー') : 'シックスライン';
}

GAME.roul = {
  hist: [],
  ar: 0, wr: 0.6, rest: null,
  setup() {
    $('felt').innerHTML = `<div class="print">MOCHI CASINO<small>ルーレット</small></div>`;
    this.bets = new Map(); this.undo = []; this.free = null; this.chip = this.chip ?? 1; this.play = null; this.last = null;
    $('objs').innerHTML = `<div class="rhist" id="rHist"></div>`;
    $('game').insertAdjacentHTML('beforeend', `<canvas class="rwheel gx" id="rwCv"></canvas><div class="rbadge gx" id="rBadge"></div><div class="rheart gx" id="rHeart"><i>♥</i>ドキドキ…</div><div class="rbet gx" id="rBet">${this.panelHtml()}</div>`);
    this.drawHist();
    $('ctl').className = 'ctl'; $('ctl').style.bottom = ''; $('ctl').innerHTML = this.ctlHtml(); this.upd();
    dsay('いらっしゃいませ〜。チップを置いて、スピン！');
    this.cvInit(); this.loop(G.tok);
  },
  ctlHtml() {
    return `<div class="rsum" id="rSum"></div>
      <div class="rrow"><button class="mbtn ghost rto" data-ru="open">チップを置く <b>▶</b></button><button class="mbtn go" data-ru="spin">スピン</button></div>
      <div class="rdots"><i class="on"></i><i></i><span>左にフリックでチップ置き場</span></div>`;
  },
  panelHtml() {
    const { EM, DZ, GX, CW, ZH, RH, CH2 } = RB;
    let s = `<div class="rzero" data-n="0" style="left:${GX}px;top:0;width:${CW * 3}px;height:${ZH}px"><b>0</b></div>`;
    for (let r = 0; r < 12; r++) for (let c = 0; c < 3; c++) { const n = RN(c, r); s += `<div class="rcell" data-n="${n}" style="left:${GX + c * CW}px;top:${ZH + r * RH}px;width:${CW}px;height:${RH}px"><b class="${rcol(n)}">${n}</b></div>`; }
    for (let c = 0; c < 3; c++) s += `<div class="rout" data-k="col${c + 1}" style="left:${GX + c * CW}px;top:${ZH + 12 * RH}px;width:${CW}px;height:${CH2}px"><span>2 to 1<small>×3</small></span></div>`;
    ['1st<br>12', '2nd<br>12', '3rd<br>12'].forEach((t, i) => { s += `<div class="rout" data-k="doz${i + 1}" style="left:${DZ}px;top:${ZH + i * 4 * RH}px;width:44px;height:${4 * RH}px"><span>${t}<small>×3</small></span></div>`; });
    [['low', '1<br>〜<br>18'], ['even', '偶数'], ['red', '<i class="dia r"></i>'], ['black', '<i class="dia b"></i>'], ['odd', '奇数'], ['high', '19<br>〜<br>36']].forEach(([k, t], i) => { s += `<div class="rout" data-k="${k}" style="left:${EM}px;top:${ZH + i * 2 * RH}px;width:44px;height:${2 * RH}px"><span>${t}<small>×2</small></span></div>`; });
    return `<div class="rbh"><b>チップを置く</b><button class="rpaybtn" data-ru="pay">倍率表</button></div><div class="rbsum" id="rbSum"></div>
      <div class="rbhint" id="rbHint"></div>
      <div class="rpay" id="rPay"><div class="rpayc"><b>ルーレットの倍率</b><p>当たると、かけたチップが何倍になって返ってくるか（本物のカジノと同じ）</p>
        <table>${RPAYT.map(([n, d, m]) => `<tr><th>${n}</th><td>${d}</td><td><b>×${m}</b></td><td>1まいで＋${m - 1}</td></tr>`).join('')}</table>
        <p class="z">0（みどり）が出ると、外がわ（赤黒・偶数奇数・1〜18/19〜36・1st12など・2 to 1）は負けになります。</p>
        <button class="mbtn" data-ru="pay">とじる</button></div></div>
      <div class="rbd" id="rBd">${s}<div class="rchips" id="rChips"></div></div>
      <div class="rbrail"><button class="rfree" data-rc="0">★<small>むりょう</small></button>${CHIPS().map((v) => `<button class="chip${v >= 100 ? ' hi' : ''}" style="--c:${chipColor(v)}" data-rc="${v}"><b>${v}</b></button>`).join('')}</div>
      <div class="rbbtns"><button data-ru="undo">↶ ひとつもどす</button><button data-ru="clear">ぜんぶもどす</button><button class="rback" data-ru="close"><b>◀</b> ルーレット</button></div>
      <div class="rdots"><i></i><i class="on"></i><span>右にフリックでルーレット</span></div>`;
  },
  total() { let t = 0; this.bets.forEach((b) => { t += b.amt; }); return t; },
  upd() {
    const t = this.total();
    const s = this.free ? `むりょう ★：<b>${this.free.label}</b>（当たると＋1）` : t ? `かけたチップ <b>${t}</b>まい（${this.bets.size}か所）` : 'まだチップを置いていないよ';
    let best = 0; if (t) for (let n = 0; n <= 36; n++) { let pay = 0; this.bets.forEach((b) => { if (b.nums.includes(n)) pay += b.amt * (b.ratio + 1); }); best = Math.max(best, pay - t); }
    const s2 = t ? `${s}　当たると最大 <b>＋${best}</b>` : s;
    $('rSum').innerHTML = s2; $('rbSum').innerHTML = `${s2}<span class="rbtot">のこり <b>${coins - t}</b></span>`;
    this.hint(this.last);
    document.querySelectorAll('#rBet [data-rc]').forEach((b) => b.classList.toggle('sel', +b.dataset.rc === this.chip));
    let h = '';
    this.bets.forEach((b) => { h += `<span class="rchip" style="left:${b.px}px;top:${b.py}px;--c:${chipColor(b.amt)}"><b>${b.amt}</b></span>`; });
    if (this.free) h += `<span class="rchip free" style="left:${this.free.px}px;top:${this.free.py}px">★</span>`;
    $('rChips').innerHTML = h;
    this.cover(this.last ? this.last.nums : [], 'hl');
  },
  /** 指を置いた所・最後に置いた所の、賭け方と倍率 */
  hint(b) {
    const el = $('rbHint'); if (!el) return;
    if (!b) { el.innerHTML = '数字・線・角・外がわ、どこでも置けるよ。指を置くと、当たりになる数字が光って、倍率が出るよ'; return; }
    if (!b.key) { b.key = 'in:' + b.nums.join('-'); b.ratio = RATIO[b.nums.length]; }
    const nm = rBetName(b), o = this.bets.get(b.key), m = b.ratio + 1;
    let s = `<b>${nm ? nm + '「' + b.label + '」' : '「' + b.label + '」'}</b>　当たると <em>×${m}</em>（1まいで＋${b.ratio}）`;
    if (this.free && this.free.key === b.key) s += '　むりょう★：当たると＋1';
    else if (o && o.amt) s += `　いま${o.amt}まい→<em>＋${o.amt * b.ratio}</em>`;
    el.innerHTML = s;
  },
  /** 当たりになる数字を、枠でかこんで教える */
  cover(nums, cls) {
    document.querySelectorAll(`#rBd .${cls}`).forEach((e) => e.classList.remove(cls));
    nums.forEach((n) => { const e = document.querySelector(`#rBd [data-n="${n}"]`); if (e) e.classList.add(cls); });
  },
  /** 指の場所から、賭け方を決める（数字の上・線の上・角・外の線） */
  hit(x, y, el) {
    const { GX, CW, ZH, RH } = RB, ex = 0.2, ey = 0.27;
    const o = el && el.closest('.rout'); if (o) return this.outside(o.dataset.k);
    if (x < GX - CW * ex || x > GX + 3 * CW + CW * ex || y > ZH + 12 * RH + RH * ey) return null;
    const mk = (nums, px, py) => { nums = [...new Set(nums)].sort((p, q) => p - q); return { nums, px, py, label: nums.join('・') }; };
    if (y < ZH - RH * ey) return mk([0], GX + 1.5 * CW, ZH / 2);
    const gx = (x - GX) / CW, gy = (y - ZH) / RH;
    const c = Math.max(0, Math.min(2, Math.floor(gx))), r = Math.max(0, Math.min(11, Math.floor(gy)));
    const fx = gx - c, fy = gy - r, T = fy < ey, B = fy > 1 - ey;
    const outer = (c === 0 && fx < ex) || (c === 2 && fx > 1 - ex), px0 = c === 0 && fx < ex ? GX : GX + 3 * CW;
    const row = (rr) => [RN(0, rr), RN(1, rr), RN(2, rr)];
    if (outer) {
      if (T && r === 0) return mk([0, 1, 2, 3], px0, ZH);
      if (T) { const m = mk([...row(r - 1), ...row(r)], px0, ZH + r * RH); m.label = `${m.nums[0]}〜${m.nums[5]}`; return m; }
      if (B && r < 11) { const m = mk([...row(r), ...row(r + 1)], px0, ZH + (r + 1) * RH); m.label = `${m.nums[0]}〜${m.nums[5]}`; return m; }
      const m = mk(row(r), px0, ZH + (r + 0.5) * RH); m.label = `${m.nums[0]}〜${m.nums[2]}`; return m;
    }
    const vL = fx < ex && c > 0, vR = fx > 1 - ex && c < 2;
    if (vL || vR) {
      const c1 = vL ? c - 1 : c, c2 = c1 + 1, px = GX + c2 * CW;
      if (T && r === 0) return mk([0, RN(c1, 0), RN(c2, 0)], px, ZH);
      if (T) return mk([RN(c1, r - 1), RN(c2, r - 1), RN(c1, r), RN(c2, r)], px, ZH + r * RH);
      if (B && r < 11) return mk([RN(c1, r), RN(c2, r), RN(c1, r + 1), RN(c2, r + 1)], px, ZH + (r + 1) * RH);
      return mk([RN(c1, r), RN(c2, r)], px, ZH + (r + 0.5) * RH);
    }
    const px = GX + (c + 0.5) * CW;
    if (T && r === 0) return mk([0, RN(c, 0)], px, ZH);
    if (T) return mk([RN(c, r - 1), RN(c, r)], px, ZH + r * RH);
    if (B && r < 11) return mk([RN(c, r), RN(c, r + 1)], px, ZH + (r + 1) * RH);
    return mk([RN(c, r)], px, ZH + (r + 0.5) * RH);
  },
  outside(k) {
    const R = (f) => [...Array(37).keys()].filter((n) => n > 0 && f(n));
    const T = {
      red: ['赤', R((n) => REDS.has(n)), 1], black: ['黒', R((n) => !REDS.has(n)), 1], even: ['偶数', R((n) => n % 2 === 0), 1], odd: ['奇数', R((n) => n % 2), 1],
      low: ['1〜18', R((n) => n <= 18), 1], high: ['19〜36', R((n) => n >= 19), 1],
      doz1: ['1〜12', R((n) => n <= 12), 2], doz2: ['13〜24', R((n) => n > 12 && n <= 24), 2], doz3: ['25〜36', R((n) => n > 24), 2],
      col1: ['左の列', R((n) => n % 3 === 1), 2], col2: ['まん中の列', R((n) => n % 3 === 2), 2], col3: ['右の列', R((n) => n % 3 === 0), 2],
    }[k];
    const el = document.querySelector(`#rBd .rout[data-k="${k}"]`);
    return { key: k, nums: T[1], ratio: T[2], label: T[0], px: el.offsetLeft + el.offsetWidth / 2, py: el.offsetTop + el.offsetHeight / 2 };
  },
  place(b) {
    if (this.play || G.busy) return;
    if (!b.key) { b.key = 'in:' + b.nums.join('-'); b.ratio = RATIO[b.nums.length]; }
    if (this.chip === 0) {
      if (this.total()) { toast('チップを置いているときは、むりょうの★は使えないよ'); return; }
      this.free = b; this.last = b; this.undo = []; dsay(`むりょうで「${b.label}」だね`); this.upd(); return;
    }
    if (this.total() + this.chip > coins) { toast('コインがたりないよ'); return; }
    this.free = null;
    const o = this.bets.get(b.key) || Object.assign(b, { amt: 0 }); o.amt += this.chip; this.bets.set(b.key, o); this.undo.push([b.key, this.chip]); this.last = o;
    const t = this.total();
    if (t >= 20) { react('surprise', 1300, true); dsay(`ぜんぶで${t}まい！？ おおきく でたね…！`); }
    else if (b.nums.length === 1) { react('surprise'); dsay(`「${b.label}」ひとつに！ ねらうね〜`); }
    else { react('happy'); dsay(`「${b.label}」に${o.amt}まい`); }
    this.upd();
  },
  doUndo() {
    if (this.free && !this.undo.length) this.free = null;
    else { const l = this.undo.pop(); if (l) { const b = this.bets.get(l[0]); b.amt -= l[1]; if (b.amt <= 0) this.bets.delete(l[0]); } }
    const l2 = this.undo[this.undo.length - 1]; this.last = this.free || (l2 ? this.bets.get(l2[0]) : null); this.upd();
  },
  doClear() { this.bets.clear(); this.undo = []; this.free = null; this.last = null; this.upd(); dsay('ぜんぶもどしたよ'); },
  open(on) { if (this.play) return; $('rBet').classList.toggle('on', on); $('rBet').style.transform = ''; },
  drawHist() { $('rHist').innerHTML = this.hist.length ? `<span>でた数字</span>${this.hist.slice(-8).reverse().map((n, i) => `<i class="${rcol(n)} ${i ? '' : 'new'}">${n}</i>`).join('')}` : ''; },
  /* ---- 描く ---- */
  cvInit() {
    const cv = $('rwCv'), d = Math.min(2, devicePixelRatio || 1) * SC; this.cvk = d;
    cv.width = Math.round(390 * d); cv.height = Math.round(760 * d); this.wc = cv.getContext('2d');
    this.st = document.createElement('canvas'); this.st.width = cv.width; this.st.height = cv.height; this.stKey = '';
    this.e = 0;
  },
  /** カメラ：ふだん ⇔ アップ（ルーレット全体を大きく、真上に近い角度から） */
  cam() {
    const e = this.e * this.e * (3 - 2 * this.e), L = (a, b) => a + (b - a) * e;
    return rCam(L(RVIEW0.p, RVIEW1.p), L(RVIEW0.F, RVIEW1.F), 195, L(RVIEW0.oy, RVIEW1.oy));
  },
  render() {
    const c = this.wc, k = this.cvk, C = this.cam(), e = this.e * this.e * (3 - 2 * this.e);
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, c.canvas.width, c.canvas.height); c.setTransform(k, 0, 0, k, 0, 0);
    if (e > 0) {                                                          // アップのときは、まわりを暗く
      const g = c.createRadialGradient(195, 400, 60, 195, 400, 520);
      g.addColorStop(0, `rgba(40,16,40,${0.86 * e})`); g.addColorStop(1, `rgba(4,2,10,${0.97 * e})`); c.fillStyle = g; c.fillRect(0, 0, 390, 760);
    }
    const key = [C.p, C.F, C.oy].map((x) => x.toFixed(3)).join();
    if (key !== this.stKey) {                                             // 動かない台は、カメラが動いたときだけ描きなおす
      const s = this.st.getContext('2d'); s.setTransform(1, 0, 0, 1, 0, 0); s.clearRect(0, 0, this.st.width, this.st.height); s.setTransform(k, 0, 0, k, 0, 0);
      RWHEEL.drawStatic(s, C); this.stKey = key;
    }
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(this.st, 0, 0); c.setTransform(k, 0, 0, k, 0, 0);
    const ball = this.play ? this.play.ball : this.rest ? { ab: this.ar + this.rest.phi, r: this.rest.r, y: this.rest.y } : null;
    RWHEEL.drawRotor(c, C, this.ar, ball);
  },
  loop(tok) {
    let prev = performance.now();
    const f = (now) => {
      if (!alive(tok) || G.id !== 'roul') return;
      const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
      if ($('game').classList.contains('on')) {
        if (this.play) this.step(dt);
        else { this.wr += (0.6 - this.wr) * Math.min(1, dt * 0.4); this.ar += this.wr * dt; }
        this.render();
      }
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  },
  /** 計算ずみの記録を再生する（こまの間はなめらかにつなぐ）。落ちはじめたらアップ、はねている間は少しスロー */
  step(dt) {
    const p = this.play, S = p.S, F = S.frames;
    const slow = p.st > S.tRotor - 0.15 && p.st < S.tLock + 0.15;
    p.spd += ((slow ? 0.55 : 1) - p.spd) * Math.min(1, dt * 2.5);
    p.st += dt * p.spd;
    const fi = Math.min(F.length - 1.001, p.st * 120), i0 = Math.floor(fi), u = fi - i0, A = F[i0], B = F[i0 + 1];
    const L = (j) => A[j] + (B[j] - A[j]) * u;
    this.wr = (B[0] - A[0]) * 120; this.ar = L(0);
    p.ball = { r: L(1), ab: L(2), y: L(3) };
    const want = p.st > S.tLeave + 0.1 && !p.out ? 1 : 0;
    this.e = Math.max(0, Math.min(1, this.e + (want ? 1 : -1) * dt / 0.8));
    $('rwCv').classList.toggle('cu', this.e > 0.01); $('rHeart').classList.toggle('on', this.e > 0.6 && !p.locked);
    if (!p.locked && p.st >= S.tLock) { p.locked = true; p.lockAt = performance.now(); this.onLock(); }
    if (p.locked && !p.out && performance.now() - p.lockAt > 1600) p.out = true;
    if (p.out && this.e <= 0 && !p.done) {
      p.done = true; $('rwCv').classList.remove('cu');
      this.rest = { phi: p.ball.ab - this.ar, r: p.ball.r, y: p.ball.y }; p.resolve();
    }
  },
  onLock() {
    const n = this.play.S.num, nm = n === 0 ? 'みどり' : REDS.has(n) ? 'あか' : 'くろ';
    $('rBadge').innerHTML = `<b class="${rcol(n)}">${n}</b><span>${nm}</span>`; $('rBadge').className = 'rbadge gx on';
  },
  async spin(tok) {
    if (this.play || G.busy) return;
    const total = this.total();
    if (!total && !this.free) { toast('チップか★を置いてね'); this.open(true); return; }
    if (total > coins) { toast('コインがたりないよ'); return; }
    G.busy = true; if (total) setCoins(coins - total); HOLD = total;
    $('ctl').classList.add('off'); this.open(false); this.rest = null;
    DL.aR = 0.9; dsay('まわすよ〜！'); react('happy', 900);
    const S = rouletteSim(Math.random, this.ar, this.wr);
    await new Promise((resolve) => { this.play = { S, st: 0, spd: 1, ball: null, resolve }; setTimeout(() => { DL.aR = 0; }, 500); setTimeout(() => { if (alive(tok) && this.play) dsay('ノー・モア・ベット！'); }, Math.max(600, (S.tLeave - 1.6) * 1000)); });
    if (!alive(tok)) return;
    const res = S.num; this.play = null; $('rBadge').className = 'rbadge gx'; $('rHeart').classList.remove('on');
    this.hist.push(res); this.drawHist();
    let pay = 0; this.bets.forEach((b) => { if (b.nums.includes(res)) pay += b.amt * (b.ratio + 1); });
    const freeWin = this.free && this.free.nums.includes(res);
    this.cover([res], 'win');
    const name = `${res} ${res === 0 ? 'みどり' : REDS.has(res) ? 'あか' : 'くろ'}`;
    let win, line, big;
    if (total) { const net = pay - total; win = net > 0; line = net > 0 ? `＋${net}コイン！` : net === 0 ? 'とんとん（±0）' : `−${-net}コイン`; big = net > 0 ? (net >= total * 5 ? 'BIG WIN' : 'WIN') : net === 0 ? 'PUSH' : 'LOSE'; if (pay) setCoins(coins + pay); HOLD = 0; }
    else { win = freeWin; const ok = win && freeOne(); line = win ? (ok ? `＋1コイン！（むりょう ${DAY.free}/${FREE_MAX}）` : 'むりょうの＋1は、きょうはおしまい') : 'コインはへらないよ'; big = win ? 'WIN' : 'LOSE'; if (ok) setCoins(coins + 1); }
    if (win) { rain(14); react('sad', 2200); dsay(`${name}！ あたっちゃった〜`); } else { react('happy', 2200); dsay(`${name}！ ざんねん〜`); }
    $('resB').textContent = big; $('resE').textContent = name; $('resS').textContent = line;
    $('res').style.top = '560px'; $('res').className = 'res sm on ' + (win ? 'win' : big === 'PUSH' ? 'draw' : 'lose');
    await sleep(700); $('after').classList.add('on'); G.busy = false;
  },
};
/* チップ置き場：指を置くと対象が光る（はなすと置く）。左右のフリックで、ルーレット ⇔ チップ置き場
 *  フリックは、ボタンやチップの上から始めてもよい（そのときはボタンは押されない） */
(() => {
  let d = null, noClick = 0;
  const loc = (e) => { const r = $('rBd').getBoundingClientRect(); return [(e.clientX - r.left) / SC, (e.clientY - r.top) / SC]; };
  const isSwipe = (dx, dy) => Math.abs(dx) > 16 * SC && Math.abs(dx) > Math.abs(dy) * 1.2;
  $('game').addEventListener('pointerdown', (e) => {
    if (G.id !== 'roul' || !e.isPrimary) return; const R = GAME.roul; if (R.play || G.busy) { d = null; return; }
    const pan = e.target.closest('#rBet');
    if (!pan) { if (e.target.closest('#back,.after')) return; d = { main: true, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, sw: false }; return; }
    d = { main: false, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, sw: false, b: null, btn: !!e.target.closest('button') };
    if (!d.btn && e.target.closest('#rBd')) { const [x, y] = loc(e); d.b = R.hit(x, y, e.target); R.cover(d.b ? d.b.nums : [], 'pv'); if (d.b) R.hint(d.b); }
  });
  $('game').addEventListener('pointermove', (e) => {
    if (!d || G.id !== 'roul' || !e.isPrimary) return; const R = GAME.roul; d.lx = e.clientX; d.ly = e.clientY;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.sw && isSwipe(dx, dy)) { d.sw = true; d.b = null; R.cover([], 'pv'); R.hint(R.last); }
    if (d.main) return;
    if (d.sw) { $('rBet').style.transition = 'none'; $('rBet').style.transform = `translateX(${Math.max(0, dx / SC)}px)`; return; }
    if (d.btn) return;
    if (d.b !== null || e.target.closest('#rBd')) { const el = document.elementFromPoint(e.clientX, e.clientY); const [x, y] = loc(e); d.b = el && el.closest('#rBd') ? R.hit(x, y, el) : null; R.cover(d.b ? d.b.nums : [], 'pv'); R.hint(d.b || R.last); }
  });
  const up = (e) => {
    if (!d || G.id !== 'roul' || !e.isPrimary) { if (e.isPrimary) d = null; return; } const R = GAME.roul;
    const x = e.type === 'pointercancel' ? d.lx : e.clientX, y = e.type === 'pointercancel' ? d.ly : e.clientY, dx = x - d.x, dy = y - d.y;
    if (d.sw || isSwipe(dx, dy)) noClick = performance.now();
    if (d.main) { if (dx < -45 * SC && Math.abs(dx) > Math.abs(dy)) R.open(true); d = null; return; }
    $('rBet').style.transition = '';
    if (d.sw) R.open(!(dx > 60 * SC));
    else if (d.b && e.type === 'pointerup') R.place(d.b);
    R.cover([], 'pv'); d = null;
  };
  $('game').addEventListener('pointerup', up); $('game').addEventListener('pointercancel', up);
  $('game').addEventListener('click', (e) => {
    if (G.id !== 'roul') return; const R = GAME.roul;
    if (performance.now() - noClick < 450) { if (e.target.closest('#rBet,.ctl')) { e.stopPropagation(); e.preventDefault(); } return; }   // フリックのあとの「押した」は無視
    const c = e.target.closest('#rBet [data-rc]'); if (c) { R.chip = +c.dataset.rc; R.upd(); return; }
    const u = e.target.closest('[data-ru]'); if (!u) return;
    const k = u.dataset.ru;
    if (k === 'open') R.open(true); if (k === 'close') R.open(false);
    if (k === 'undo') R.doUndo(); if (k === 'clear') R.doClear();
    if (k === 'pay') $('rPay').classList.toggle('on');
    if (k === 'spin') R.spin(G.tok);
  }, true);
})();
