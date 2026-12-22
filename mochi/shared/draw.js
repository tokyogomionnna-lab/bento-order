/**
 * draw.js — もっちーの装飾品・描き方（へや・カジノで共通）
 *  ・体・顔・色は body.js（MochiBody）。お弁当画面の案内のもっちーも同じ body.js で描く
 *  ・drawMochi(ctx, x, y, s, pose, look, t) … look = { color, acc: { slot: id } }
 *  ・COLORS（色・柄。中身は body.js）／ MochiAcc・ACCS（装飾品）
 *  ・ここを直すと、へやとカジノの両方に効く
 *  ・先に ../shared/body.js を読み込んでおくこと
 */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const { COLORS, SIL, OFF, SHOULDER, FOOTX, mix, star } = MochiBody;
const BODY = MochiBody.create();
const hx = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];


/* =========================================================
 * 装飾品（全26種）：もっちーと同じタッチ。アプリでも同じものを使う（MochiAcc）
 * ========================================================= */
/* =========================================================
 * もっちーの装飾品（もっちーと同じタッチ）
 *
 * ・お弁当アプリでもそのまま使えるように、これだけで動く（ほかの関数に頼らない）
 * ・座標：もっちーの足もとが (0,0)、上がマイナス。頭のてっぺん y=-1.73、体の横はば（半分）最大 1.2
 * ・どの装飾品も FRAME の中だけに描く（アプリの描画枠で切れないように）
 * ・1つの装飾品で何かエラーが起きても、もっちー本体やほかの装飾品の表示は止めない
 *   （その装飾品だけを描かずに飛ばす。キャンバスの状態も必ず元に戻す）
 * ・重い描き方（ぼかし影 shadowBlur・フィルター・文字）や、古い iPhone で動かない描き方（roundRect）は使わない
 *
 * 使い方：
 *   MochiAcc.draw(ctx, ['crown', 'wings'], 'back',  t, view)  … 体を描く前
 *   MochiAcc.draw(ctx, ['crown', 'wings'], 'front', t, view)  … 体を描いた後
 *   view = { rot, hand: { L:[x,y], R:[x,y] }, dark }
 *     rot    … 体が回っている角度（正面＝0）。くるっと回るとき、装飾品は体のまわりを回って、
 *              後ろへ回った物は体にかくれ、前に来た物は体の前に出る（cr, sr＝cos, sin でもよい）
 *     hand   … 手の位置（体の座標）。手に持つ物はここに描く
 *     dark   … 体の色が暗い（よぞら・ぎんが など）
 * ========================================================= */
const MochiAcc = (() => {
  const FRAME = { x0: -1.65, x1: 1.65, y0: -2.45, y1: 0.15 };

  /* ---- 体の形（もっちー本体と同じ式） ---- */
  const OFF = 0.78;
  const flat = (Y, at, k) => (Y < at ? at + (Y - at) * k : Y);
  const shapeF = (x, y) => { const k = 1 + Math.max(0, -y) * 0.07; return [x * 1.2 * k, flat(y * 0.95, -0.45, 0.55)]; };
  const SIL = []; for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2; const v = shapeF(Math.cos(a), Math.sin(a)); SIL.push([v[0], -(v[1] + OFF)]); }
  /** その高さでの体の横はば（半分） */
  const WT = []; for (let i = 0; i <= 40; i++) { const y = -1.73 + i * 0.045; let w = 0; for (let j = 0; j < 72; j++) { const [a, b] = SIL[j], [c, d] = SIL[(j + 1) % 72]; if ((b - y) * (d - y) <= 0 && b !== d) w = Math.max(w, Math.abs(a + (c - a) * (y - b) / (d - b))); } WT.push(w); }
  const bodyW = (y) => { const f = Math.max(0, Math.min(40, (y + 1.73) / 0.045)), i = Math.floor(f), u = f - i; return WT[i] + ((WT[Math.min(40, i + 1)] || WT[i]) - WT[i]) * u; };

  /* ---- 色 ---- */
  const hx = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mixC = (a, b, t) => { const A = hx(a), B = hx(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const rgba = (h, a) => { const [r, g, b] = hx(h); return `rgba(${r},${g},${b},${a})`; };
  const INK = '#3c3552';                      // 影と線のもとの色（もっちーの線と同じ、青みのある色）
  const tint = (c, k) => mixC(c, '#ffffff', k);
  const deep = (c, k) => mixC(c, INK, k);

  /* ---- 描き方の道具 ---- */
  /** 今のパスを、もっちーと同じ向き（左上から光）のグラデーションで塗って、やわらかい線でふちどる */
  function soft(c, base, x0, y0, x1, y1, o) {
    o = o || {};
    const g = c.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, tint(base, o.hi == null ? 0.5 : o.hi)); g.addColorStop(0.45, base); g.addColorStop(1, deep(base, o.lo == null ? 0.22 : o.lo));
    c.fillStyle = g; c.fill();
    if (o.line !== false) edge(c, base, o.lw);
  }
  function edge(c, base, lw) { c.strokeStyle = rgba(deep(base, 0.5), 0.6); c.lineWidth = lw || 0.042; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(); }
  /** つや */
  function shine(c, x, y, rx, ry, rot, a) { c.fillStyle = `rgba(255,255,255,${a == null ? 0.7 : a})`; c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2); c.fill(); }
  function ell(c, x, y, rx, ry, rot) { c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2); }
  function rrect(c, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r); c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath(); }
  function starP(c, x, y, r, n, inner) { const m = n || 5, k = inner || 0.45; c.beginPath(); for (let i = 0; i < m * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / m, rr = i % 2 ? r * k : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); }
  /** まるい星（もっちーに合わせて、角を丸く） */
  function puffyStar(c, x, y, r) { c.beginPath(); for (let i = 0; i < 5; i++) { const a0 = -Math.PI / 2 + i * Math.PI * 2 / 5, a1 = a0 + Math.PI / 5, a2 = a0 + Math.PI * 2 / 5; const px = x + Math.cos(a0) * r, py = y + Math.sin(a0) * r; if (!i) c.moveTo(px, py); c.quadraticCurveTo(x + Math.cos(a1) * r * 0.42, y + Math.sin(a1) * r * 0.42, x + Math.cos(a2) * r, y + Math.sin(a2) * r); } c.closePath(); }
  /** 体の上にだけ落ちる、うすい影（装飾品が体に乗っているように見せる） */
  function shadeOnBody(c, x, y, rx, ry, a) {
    c.save();
    c.beginPath(); SIL.forEach(([p, q], i) => (i ? c.lineTo(p, q) : c.moveTo(p, q))); c.closePath(); c.clip();
    c.translate(x, y); c.scale(1, ry / rx);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, rx); g.addColorStop(0, `rgba(105,115,150,${a == null ? 0.28 : a})`); g.addColorStop(1, 'rgba(105,115,150,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, rx, 0, Math.PI * 2); c.fill();
    c.restore();
  }
  /** 体に巻きつく帯（はちまき・マフラー・首輪）。体のカーブに合わせ、はしは体の後ろへ回りこむ */
  function bandPath(c, y, h, sag, over) {
    const yt = y - h / 2, yb = y + h / 2, wt = bodyW(yt) + (over || 0.02), wb = bodyW(yb) + (over || 0.02);
    c.beginPath(); c.moveTo(-wt, yt); c.quadraticCurveTo(0, yt + sag * 2, wt, yt);
    c.quadraticCurveTo(wt + h * 0.35, y, wb, yb); c.quadraticCurveTo(0, yb + sag * 2, -wb, yb);
    c.quadraticCurveTo(-wb - h * 0.35, y, -wt, yt); c.closePath();
    return Math.max(wt, wb);
  }
  function bandFill(c, base, w, y, h) {
    const g = c.createLinearGradient(-w, 0, w, 0);
    g.addColorStop(0, deep(base, 0.32)); g.addColorStop(0.22, base); g.addColorStop(0.42, tint(base, 0.3)); g.addColorStop(0.7, base); g.addColorStop(1, deep(base, 0.36));
    c.fillStyle = g; c.fill();
    const v = c.createLinearGradient(0, y - h / 2, 0, y + h / 2); v.addColorStop(0, 'rgba(255,255,255,.28)'); v.addColorStop(0.5, 'rgba(255,255,255,0)'); v.addColorStop(1, rgba(INK, 0.12));
    c.fillStyle = v; c.fill();
    edge(c, base);
  }
  /** 小さなきらめき（白い十字の星） */
  function glint(c, x, y, t, k, s) { const a = Math.max(0, Math.sin(t * 2.4 + k * 2.1)); if (a < 0.1) return; c.save(); c.translate(x, y); c.rotate(t * 0.8); c.fillStyle = `rgba(255,255,255,${a})`; starP(c, 0, 0, (s || 0.085) * a, 4, 0.32); c.fill(); c.restore(); }
  /** 音符（文字を使わずに形で描く） */
  function note(c, x, y, s, col) { c.fillStyle = col; c.strokeStyle = col; ell(c, x, y, 0.07 * s, 0.052 * s, -0.4); c.fill(); c.lineWidth = 0.028 * s; c.lineCap = 'round'; c.beginPath(); c.moveTo(x + 0.06 * s, y - 0.01 * s); c.lineTo(x + 0.06 * s, y - 0.24 * s); c.quadraticCurveTo(x + 0.15 * s, y - 0.2 * s, x + 0.16 * s, y - 0.12 * s); c.stroke(); }


  /* =========================================================
   * 回ったときの置き場所（L）
   *   体が回る角度 φ（正面＝0）に合わせて、装飾品の各パーツを「体のまわりの決まった場所」に置く。
   *   前に来たパーツは体の前に、後ろへ回ったパーツは体の後ろに描く（体にかくれる）。
   *   前後が入れかわるところは、少しのあいだ重ねて描いて、パッと切りかわらないようにする。
   * ========================================================= */
  function makeL(c, v, phase) {
    const phi = v.rot, cr = Math.cos(phi), sr = Math.sin(phi);
    /** 前後のどちらに描くか・こさ（band：重ねて描く幅） */
    const layerAlpha = (depth, band) => {
      if (phase === 'back') return depth < band ? 1 : 0;
      if (band <= 0) return depth >= 0 ? 1 : 0;
      return clamp01((depth + band) / (2 * band));
    };
    const L = {
      phase, phi, cr, sr,
      /** 体の前に描く（回っても形が変わらない物：帽子・帯など） */
      top(fn) { if (phase !== 'front') return; c.save(); fn(); c.restore(); },
      /**
       * 体のまわりの場所に置くパーツ
       *   theta：正面から右回りの角度 / r：体の軸からのきょり / y：高さ
       *   o.beta：パーツの横向きの方向（ふつうは体の表面にそった向き）
       *   o.round：丸い物（向きで形が変わらない）/ o.top：いつも体の前（頭より上の物）
       *   fn(c)：その場所を原点にして描く
       */
      at(theta, r, y, o, fn) {
        o = o || {};
        const a = theta + phi, X = r * Math.sin(a), depth = r * Math.cos(a) + (o.dz || 0);
        let alpha;
        if (o.top) { if (phase !== 'front') return; alpha = 1; }
        else alpha = layerAlpha(depth, o.band == null ? 0.12 : o.band);
        if (alpha <= 0.01) return;
        let sx = 1;
        if (!o.round) {
          const beta = o.beta == null ? theta + Math.PI / 2 : o.beta;
          const s0 = Math.abs(Math.sin(beta)) || 1;
          sx = Math.max(-1.25, Math.min(1.25, Math.sin(beta + phi) / s0));
          if (o.minW && Math.abs(sx) < o.minW) sx = (sx < 0 ? -1 : 1) * o.minW;
        }
        c.save(); c.globalAlpha *= alpha; c.translate(X, y); c.scale(sx, 1); fn(c, sx); c.restore();
      },
      /** 手に持つ物（右手：side=1） */
      hand(side, fn) {
        const depth = Math.cos(side * 1.1 + phi), alpha = layerAlpha(depth, 0.25);
        if (alpha <= 0.01) return;
        c.save(); c.globalAlpha *= alpha; fn(c); c.restore();
      },
      /** 体に落ちる影（体の前の面に見えているときだけ） */
      shade(theta, r, x0, y, rx, ry, a) {
        if (phase !== 'front') return;
        const vis = r ? Math.cos(theta + phi) : 1; if (vis <= 0.05) return;
        shadeOnBody(c, r * Math.sin(theta + phi) + x0 * (r ? vis : 1), y, rx * (r ? 0.5 + 0.5 * vis : 1), ry, (a == null ? 0.28 : a) * Math.min(1, vis * 2));
      },
      /** 体に巻いた帯の上の点（角度 theta）：画面のx・見えている度合い */
      ring(theta, R) { const a = theta + phi; return { x: R * Math.sin(a), vis: Math.cos(a) }; },
    };
    return L;
  }
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const TAU = Math.PI * 2;

  /* =========================================================
   * 装飾品。名前・レアリティ・場所・説明は今までと同じ
   *   slot：back＝せなか / head＝あたま / aura＝あたまの上 / brow＝まゆ / eye＝め / cheek＝ほっぺ / neck＝くび / hand＝て
   *   tall：頭より高く出る（表示の枠を上に広くとる）
   *   draw(c, t, v, L)：L を使って、回っても自然な場所に描く
   *   （まゆ・め・ほっぺの物は、顔の絵と同じ動きをするように、まとめて動かす）
   * ========================================================= */
  const A = {};

  /* ---------- SR ---------- */
  A.happa = { name: 'はっぱ', r: 'SR', slot: 'head', desc: '頭にちょこんと、はっぱ。',
    draw(c, t, v, L) {
      L.shade(0, 0, 0.05 * L.cr, -1.68, 0.16, 0.05);
      L.at(0, 0, -1.68, { top: true, beta: Math.PI / 2, minW: 0.12 }, () => {
        c.translate(0.04, 0); c.rotate(Math.sin(t * 2) * 0.08);
        c.beginPath(); c.moveTo(0, 0.03); c.quadraticCurveTo(-0.005, -0.08, 0.07, -0.14); c.strokeStyle = '#5c9b45'; c.lineWidth = 0.055; c.lineCap = 'round'; c.stroke();
        c.translate(0.2, -0.17); c.rotate(-0.3); c.scale(0.92, 0.92);
        c.beginPath(); c.moveTo(-0.2, 0); c.bezierCurveTo(-0.12, -0.15, 0.13, -0.15, 0.22, 0); c.bezierCurveTo(0.13, 0.14, -0.12, 0.14, -0.2, 0); c.closePath();
        soft(c, '#82cf68', -0.2, -0.13, 0.2, 0.13);
        c.beginPath(); c.moveTo(-0.15, 0.005); c.quadraticCurveTo(0.03, -0.012, 0.17, 0.005); c.strokeStyle = 'rgba(70,130,55,.45)'; c.lineWidth = 0.022; c.stroke();
        shine(c, -0.05, -0.055, 0.07, 0.024, -0.15, 0.55);
      });
    } };

  A.ribbon = { name: 'リボン', r: 'SR', slot: 'head', desc: '横にちょうちょ結びのリボン。',
    draw(c, t, v, L) {
      const th = -0.95, R = 0.775;
      L.shade(th, R, 0.03, -1.41, 0.26, 0.09);
      L.at(th, R, -1.46, { beta: th * 0.75 + Math.PI / 2 }, () => {
        c.rotate(-0.42 + Math.sin(t * 1.6) * 0.03);
        const P = '#ff9cbd';
        [-1, 1].forEach((s) => { c.beginPath(); c.moveTo(s * 0.02, 0.02); c.quadraticCurveTo(s * 0.1, 0.14, s * 0.13, 0.22); c.lineTo(s * 0.04, 0.2); c.quadraticCurveTo(s * 0.03, 0.1, 0, 0.03); c.closePath(); soft(c, mixC(P, '#ff7aa3', 0.4), -0.1, 0, 0.1, 0.22); });
        [-1, 1].forEach((s) => {
          c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(s * 0.08, -0.22, s * 0.36, -0.22, s * 0.34, -0.03); c.bezierCurveTo(s * 0.33, 0.13, s * 0.1, 0.1, 0, 0); c.closePath();
          soft(c, P, s > 0 ? 0 : -0.34, -0.2, s > 0 ? 0.34 : 0, 0.1);
          c.beginPath(); c.moveTo(s * 0.06, -0.03); c.quadraticCurveTo(s * 0.18, -0.07, s * 0.26, -0.04); c.strokeStyle = 'rgba(200,70,110,.3)'; c.lineWidth = 0.02; c.stroke();
        });
        ell(c, 0, -0.01, 0.065, 0.075); soft(c, '#ff7aa3', -0.06, -0.08, 0.06, 0.06);
        shine(c, -0.18, -0.1, 0.05, 0.02, -0.5, 0.6);
      });
    } };

  A.hachimaki = { name: 'はちまき', r: 'SR', slot: 'head', desc: 'きりっと気合いの、はちまき。',
    draw(c, t, v, L) {
      const y = -1.27, h = 0.18, wm = bodyW(y), kth = 1.5, kr = wm + 0.01;
      // むすび目となびく布（体のまわりを回る。後ろへ回ると体にかくれる）
      const knot = () => L.at(kth, kr, y, { beta: kth, band: 0.05 }, () => {
        [0.55, -0.05].forEach((a, i) => { c.save(); c.rotate(a + Math.sin(t * 4 + i * 1.3) * 0.12);
          c.beginPath(); c.moveTo(0, -0.05); c.quadraticCurveTo(0.16, -0.08, 0.3, -0.03); c.quadraticCurveTo(0.33, 0.02, 0.29, 0.05); c.quadraticCurveTo(0.15, 0.03, 0, 0.05); c.closePath();
          soft(c, '#f7f8fb', 0, -0.06, 0.3, 0.06, { lo: 0.18 }); c.restore(); });
        ell(c, 0, 0, 0.07, 0.085); soft(c, '#f7f8fb', -0.07, -0.08, 0.07, 0.08, { lo: 0.2 });
      });
      if (L.phase === 'back') { knot(); return; }
      L.shade(0, 0, 0, y + 0.12, 1.0, 0.06, 0.2);
      const kd = kr * Math.cos(kth + L.phi);
      if (kd < 0.05) knot();                       // 帯より後ろ（横〜後ろ）のときは帯の前に描かない
      L.top(() => {
        const w = bandPath(c, y, h, 0.09); bandFill(c, '#f7f8fb', w, y, h);
        c.beginPath(); c.moveTo(-wm + 0.03, y); c.quadraticCurveTo(0, y + 0.18, wm - 0.03, y); c.strokeStyle = '#5b9be6'; c.lineWidth = 0.035; c.stroke();
      });
      if (kd >= 0.05) knot();
    } };

  A.megane = { name: 'まるメガネ', r: 'SR', slot: 'eye', desc: 'ちょっと物知りに見える、まるメガネ。',
    draw(c, t, v) {
      const F = v.dark ? '#e8d9c9' : '#6e5448';
      [-1, 1].forEach((s) => { c.beginPath(); c.moveTo(s * 0.35, -1.04); c.quadraticCurveTo(s * 0.44, -1.06, s * 0.5, -1.04); c.strokeStyle = rgba(F, 0.55); c.lineWidth = 0.032; c.lineCap = 'round'; c.stroke(); });
      [-1, 1].forEach((s) => {
        ell(c, s * 0.215, -1.02, 0.14, 0.135);
        const g = c.createLinearGradient(s * 0.215 - 0.14, -1.15, s * 0.215 + 0.14, -0.89); g.addColorStop(0, 'rgba(235,245,255,.42)'); g.addColorStop(1, 'rgba(190,215,240,.16)');
        c.fillStyle = g; c.fill(); c.strokeStyle = F; c.lineWidth = 0.038; c.stroke();
        c.beginPath(); c.arc(s * 0.215, -1.02, 0.1, Math.PI * 1.1, Math.PI * 1.45); c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 0.022; c.stroke();
      });
      c.beginPath(); c.moveTo(-0.075, -1.03); c.quadraticCurveTo(0, -1.08, 0.075, -1.03); c.strokeStyle = F; c.lineWidth = 0.035; c.stroke();
    } };

  A.bowtie = { name: 'ちょうネクタイ', r: 'SR', slot: 'neck', faceLike: true, desc: 'おめかしの、赤いちょうネクタイ。',
    draw(c) {
      shadeOnBody(c, 0, -0.5, 0.3, 0.07);
      c.translate(0, -0.6); const R = '#ee5a5f';
      [-1, 1].forEach((s) => {
        c.beginPath(); c.moveTo(0, -0.02); c.bezierCurveTo(s * 0.08, -0.15, s * 0.27, -0.17, s * 0.28, -0.02); c.bezierCurveTo(s * 0.29, 0.13, s * 0.08, 0.13, 0, 0.02); c.closePath();
        soft(c, R, s > 0 ? 0 : -0.28, -0.15, s > 0 ? 0.28 : 0, 0.13);
        c.beginPath(); c.moveTo(s * 0.07, -0.04); c.quadraticCurveTo(s * 0.15, -0.02, s * 0.2, -0.07); c.moveTo(s * 0.07, 0.04); c.quadraticCurveTo(s * 0.15, 0.03, s * 0.2, 0.07); c.strokeStyle = 'rgba(150,35,45,.32)'; c.lineWidth = 0.018; c.stroke();
      });
      ell(c, 0, 0, 0.06, 0.07); soft(c, '#d94650', -0.06, -0.07, 0.06, 0.07);
      shine(c, -0.17, -0.08, 0.05, 0.02, -0.3, 0.55);
    } };

  A.beret = { name: 'ベレー帽', r: 'SR', slot: 'head', desc: '芸術家きどりのベレー帽。',
    draw(c, t, v, L) {
      // かたむき・柄の位置は、回るとそのまま体といっしょに回る（横から見ると傾きが前後になる）
      const k = L.cr;
      L.shade(0, 0, -0.06 * k, -1.46, 0.62, 0.1);
      L.top(() => {
        c.translate(-0.08 * k, -1.58); c.rotate(-0.18 * k); const R = '#e66b6b';
        c.beginPath(); c.moveTo(-0.7, 0.04); c.bezierCurveTo(-0.72, -0.2, -0.32, -0.3, 0.05 * k, -0.29); c.bezierCurveTo(0.45, -0.28, 0.76, -0.16, 0.7, 0.04); c.bezierCurveTo(0.5, 0.15, -0.5, 0.15, -0.7, 0.04); c.closePath();
        soft(c, R, -0.6, -0.3, 0.5, 0.15);
        c.beginPath(); c.moveTo(-0.6, 0.06); c.quadraticCurveTo(0, 0.16, 0.6, 0.06); c.strokeStyle = rgba(deep(R, 0.35), 0.5); c.lineWidth = 0.04; c.stroke();
        c.beginPath(); c.moveTo(0.03 * k, -0.28); c.quadraticCurveTo(0.05 * k, -0.36, 0.1 * k + 0.02 * L.sr, -0.38); c.strokeStyle = deep(R, 0.25); c.lineWidth = 0.055; c.lineCap = 'round'; c.stroke();
        shine(c, -0.3, -0.16, 0.16, 0.045, -0.15, 0.45);
      });
    } };

  A.headphone = { name: 'ヘッドホン', r: 'SR', slot: 'head', desc: 'ノリノリで音楽を聞く、ヘッドホン。',
    draw(c, t, v, L) {
      const b = Math.sin(t * 6) * 0.012, G = '#737a8c', O = '#ff8c66', TH = 1.45, RR = 1.06;
      const cup = (s) => L.at(s * TH, RR, -1.02 + b, { beta: s * TH * 0.35 + Math.PI / 2, band: 0.1 }, () => {
        rrect(c, -0.16, -0.25, 0.32, 0.5, 0.15); soft(c, O, -0.16, -0.25, 0.16, 0.25);
        rrect(c, s > 0 ? -0.2 : 0.04, -0.17, 0.16, 0.34, 0.08); soft(c, '#5d6374', -0.1, -0.17, 0.1, 0.17, { lw: 0.03 });
        shine(c, -0.05, -0.15, 0.05, 0.025, -0.4, 0.6);
        if (s > 0) { for (let i = 0; i < 2; i++) { const u = (t * 0.55 + i * 0.5) % 1; c.save(); c.globalAlpha *= Math.sin(u * Math.PI); note(c, 0.16 + Math.sin(u * 6 + i) * 0.05, -0.3 - u * 0.4, 0.9, i ? '#7d8ab0' : '#8e7cc8'); c.restore(); } }
      });
      // 後ろにある耳あて → バンド → 前にある耳あて
      if (L.phase === 'back') { cup(-1); cup(1); return; }
      const xL = RR * Math.sin(-TH + L.phi), xR = RR * Math.sin(TH + L.phi);
      const dL = Math.cos(-TH + L.phi), dR = Math.cos(TH + L.phi);
      L.top(() => {
        const band = () => { c.beginPath(); c.moveTo(xL * 0.98, -1.1); c.bezierCurveTo(xL, -2.02, xR, -2.02, xR * 0.98, -1.1); };
        band(); c.strokeStyle = rgba(deep(G, 0.45), 0.7); c.lineWidth = 0.13; c.lineCap = 'round'; c.stroke();
        band(); c.strokeStyle = G; c.lineWidth = 0.09; c.stroke();
        c.beginPath(); c.moveTo(lerpN(xL, xR, 0.16), -1.66); c.bezierCurveTo(lerpN(xL, xR, 0.3), -1.82, lerpN(xL, xR, 0.5), -1.83, lerpN(xL, xR, 0.65), -1.78); c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = 0.025; c.stroke();
      });
      (dL < dR ? [-1, 1] : [1, -1]).forEach(cup);
    } };

  A.muffler = { name: 'マフラー', r: 'SR', slot: 'neck', desc: 'ぬくぬくのしましまマフラー。',
    draw(c, t, v, L) {
      const y = -0.52, h = 0.24, R = '#e85a5e';
      // たれた先（体の前の右よりについていて、回ると後ろへ）
      const tail = () => L.at(0.38, 1.18, y + 0.1, { band: 0.1 }, () => {
        c.rotate(0.12 + Math.sin(t * 2) * 0.05);
        rrect(c, -0.13, 0, 0.26, 0.44, 0.06); c.save(); c.clip();
        const g = c.createLinearGradient(-0.13, 0, 0.13, 0); g.addColorStop(0, tint(R, 0.15)); g.addColorStop(1, deep(R, 0.2)); c.fillStyle = g; c.fillRect(-0.2, -0.1, 0.4, 0.6);
        c.fillStyle = 'rgba(255,255,255,.88)'; c.fillRect(-0.2, 0.12, 0.4, 0.07); c.fillRect(-0.2, 0.27, 0.4, 0.07); c.restore();
        rrect(c, -0.13, 0, 0.26, 0.44, 0.06); edge(c, R);
        c.strokeStyle = deep(R, 0.15); c.lineWidth = 0.025; c.lineCap = 'round'; for (let k = -0.09; k <= 0.1; k += 0.06) { c.beginPath(); c.moveTo(k, 0.44); c.lineTo(k, 0.5); c.stroke(); }
      });
      if (L.phase === 'back') { tail(); return; }
      L.shade(0, 0, 0, y + 0.16, 1.1, 0.08, 0.2);
      L.top(() => {
        const w = bandPath(c, y, h, 0.09, 0.03);
        c.save(); c.clip(); bandFill(c, R, w, y, h);
        // しま（体といっしょに回る）
        const RB = bodyW(y) + 0.03;
        c.fillStyle = 'rgba(255,255,255,.88)';
        for (let k = 0; k < 18; k++) {
          const p0 = L.ring(k * TAU / 18, RB), p1 = L.ring(k * TAU / 18 + 0.1, RB);
          if (p0.vis <= 0 || p1.vis <= 0) continue;
          c.beginPath(); c.moveTo(p0.x, y - 0.2); c.lineTo(p1.x, y - 0.2); c.lineTo(p1.x + 0.03, y + 0.3); c.lineTo(p0.x + 0.03, y + 0.3); c.closePath(); c.fill();
        }
        c.restore();
        bandPath(c, y, h, 0.09, 0.03); edge(c, R);
      });
      tail();
    } };

  A.mugiwara = { name: 'むぎわら帽子', r: 'SR', slot: 'head', tall: true, desc: '夏のおでかけ、むぎわら帽子。',
    draw(c, t, v, L) {
      const S = '#f1d283';
      L.shade(0, 0, 0, -1.44, 1.0, 0.13, 0.3);
      L.top(() => {
        ell(c, 0, -1.55, 1.12, 0.22); soft(c, S, -1, -1.75, 1, -1.35);
        c.save(); ell(c, 0, -1.55, 1.08, 0.2); c.clip(); c.strokeStyle = 'rgba(180,140,60,.22)'; c.lineWidth = 0.018;
        [0.55, 0.85].forEach((k) => { c.beginPath(); c.ellipse(0, -1.55, 1.12 * k, 0.22 * k, 0, 0, Math.PI * 2); c.stroke(); }); c.restore();
        c.beginPath(); c.moveTo(-0.58, -1.58); c.bezierCurveTo(-0.6, -2.04, 0.6, -2.04, 0.58, -1.58); c.quadraticCurveTo(0, -1.5, -0.58, -1.58); c.closePath();
        soft(c, tint(S, 0.08), -0.5, -2.0, 0.5, -1.55);
        c.beginPath(); c.moveTo(-0.585, -1.63); c.quadraticCurveTo(0, -1.55, 0.585, -1.63); c.lineTo(0.59, -1.73); c.quadraticCurveTo(0, -1.65, -0.59, -1.73); c.closePath(); soft(c, '#e8555c', -0.5, -1.73, 0.5, -1.6, { lw: 0.03 });
        shine(c, -0.25, -1.86, 0.15, 0.045, -0.2, 0.45);
      });
    } };

  A.nekomimi = { name: 'ねこみみ', r: 'SR', slot: 'head', desc: 'ぴくぴく動く、ねこのみみ。',
    draw(c, t, v, L) {
      const B = '#8e7266', TH = 0.92, RR = 0.7;
      [-1, 1].forEach((s) => {
        L.shade(s * TH, RR, 0, -1.5, 0.2, 0.06);
        L.at(s * TH, RR, -1.52, { beta: s * TH * 0.5 + Math.PI / 2 }, (cc, sx) => {
          c.rotate(s * (0.33 + (Math.sin(t * 3 + s) > 0.96 ? 0.15 : 0)));
          c.beginPath(); c.moveTo(-0.24, 0.08); c.quadraticCurveTo(-0.16, -0.3, -0.02, -0.42); c.quadraticCurveTo(0.03, -0.45, 0.06, -0.4); c.quadraticCurveTo(0.18, -0.26, 0.24, 0.08); c.quadraticCurveTo(0, 0.14, -0.24, 0.08); c.closePath();
          soft(c, B, -0.24, -0.42, 0.24, 0.1);
          c.beginPath(); c.moveTo(-0.12, 0.04); c.quadraticCurveTo(-0.08, -0.2, 0.01, -0.28); c.quadraticCurveTo(0.1, -0.18, 0.12, 0.04); c.quadraticCurveTo(0, 0.08, -0.12, 0.04); c.closePath();
          if (sx > 0) soft(c, '#ffc2d0', -0.12, -0.28, 0.12, 0.06, { line: false }); else { c.fillStyle = 'rgba(80,60,55,.18)'; c.fill(); }
        });
      });
    } };

  A.mikan = { name: 'みかん', r: 'SR', slot: 'head', tall: true, desc: '頭の上にちょこんと乗る、ツヤツヤみかん。',
    draw(c, t, v, L) {
      L.shade(0, 0, 0, -1.69, 0.3, 0.06, 0.32);
      L.top(() => {
        c.translate(0, -1.9);
        ell(c, 0, 0, 0.28, 0.225); soft(c, '#ff9a2e', -0.25, -0.2, 0.25, 0.22);
        c.fillStyle = 'rgba(200,95,10,.22)';
        [[0.1, 0.06], [-0.05, 0.1], [0.16, -0.03], [-0.15, 0.03], [0.02, 0.15]].forEach(([x, y]) => { const ax = Math.asin(Math.max(-1, Math.min(1, x / 0.28))), a = ax + L.phi; if (Math.cos(a) <= 0) return; c.beginPath(); c.arc(0.28 * Math.sin(a), y, 0.012, 0, TAU); c.fill(); });
        shine(c, -0.1, -0.08, 0.08, 0.04, -0.45, 0.7);
        ell(c, 0, -0.2, 0.06, 0.028); c.fillStyle = '#4f8f3a'; c.fill();
      });
      L.at(0, 0, -1.9, { top: true, beta: Math.PI / 2, minW: 0.12 }, () => {
        c.translate(0.13, -0.25); c.rotate(-0.4); c.beginPath(); c.moveTo(-0.13, 0); c.quadraticCurveTo(0, -0.08, 0.14, 0); c.quadraticCurveTo(0, 0.08, -0.13, 0); c.closePath(); soft(c, '#6fc455', -0.13, -0.06, 0.13, 0.06, { lw: 0.028 });
      });
    } };

  A.mayuge = { name: 'まゆげ', r: 'SR', slot: 'brow', desc: 'りりしくて愛嬌たっぷりな、まるい太まゆげ。',
    draw(c, t, v) {
      const B = v.dark ? '#f3ecfb' : '#46363a';
      [-1, 1].forEach((s) => {
        c.save(); c.translate(s * 0.225, -1.21); c.rotate(s * 0.14);
        c.beginPath(); c.moveTo(-0.12, 0.02); c.quadraticCurveTo(-0.12, -0.055, -0.02, -0.055); c.quadraticCurveTo(0.11, -0.055, 0.125, 0.01); c.quadraticCurveTo(0.12, 0.05, 0.02, 0.045); c.quadraticCurveTo(-0.12, 0.06, -0.12, 0.02); c.closePath();
        c.fillStyle = B; c.fill();
        shine(c, -0.03, -0.025, 0.04, 0.012, 0, v.dark ? 0 : 0.25);
        c.restore();
      });
    } };

  A.bansoukou = { name: 'ばんそうこう', r: 'SR', slot: 'cheek', desc: 'ほっぺにぺたり、やんちゃなワンポイント。',
    draw(c) {
      c.translate(0.47, -0.8); c.rotate(-0.42);
      rrect(c, -0.16, -0.06, 0.32, 0.12, 0.06); soft(c, '#f2cdaa', -0.16, -0.06, 0.16, 0.06, { lw: 0.025 });
      rrect(c, -0.06, -0.045, 0.12, 0.09, 0.025); c.fillStyle = '#fff4e8'; c.fill();
      c.fillStyle = 'rgba(170,120,80,.4)'; [[-0.11, -0.015], [-0.11, 0.018], [0.11, -0.015], [0.11, 0.018]].forEach(([x, y]) => { c.beginPath(); c.arc(x, y, 0.011, 0, TAU); c.fill(); });
      shine(c, -0.08, -0.03, 0.04, 0.012, 0, 0.5);
    } };

  A.suzu = { name: 'すずのくびわ', r: 'SR', slot: 'neck', desc: '赤いひもに金の鈴がついた、かわいい首輪。',
    draw(c, t, v, L) {
      const y = -0.6, h = 0.08;
      const bell = () => L.at(0, 1.14, -0.41, { round: true, band: 0.15 }, () => {
        ell(c, 0, 0, 0.12, 0.115); soft(c, '#f2c34a', -0.11, -0.11, 0.11, 0.11);
        c.beginPath(); c.moveTo(-0.1, 0.005); c.quadraticCurveTo(0, 0.03, 0.1, 0.005); c.strokeStyle = 'rgba(150,100,20,.55)'; c.lineWidth = 0.02; c.stroke();
        ell(c, 0, 0.05, 0.024, 0.022); c.fillStyle = '#7a5410'; c.fill();
        c.beginPath(); c.moveTo(0, 0.06); c.lineTo(0, 0.1); c.strokeStyle = '#7a5410'; c.lineWidth = 0.016; c.stroke();
        shine(c, -0.045, -0.05, 0.04, 0.022, -0.5, 0.75);
      });
      if (L.phase === 'back') { bell(); return; }
      L.shade(0, 1.14, 0, -0.39, 0.22, 0.07);
      L.top(() => { const w = bandPath(c, y, h, 0.09); bandFill(c, '#e45358', w, y, h); });
      bell();
    } };

  A.onigiri = { name: 'おにぎり', r: 'SR', slot: 'hand', desc: 'ふっくら三角、のりつきの塩おにぎり。',
    draw(c, t, v, L) {
      L.hand(1, () => {
        const [hx0, hy0] = v.hand.R;
        c.translate(hx0 + 0.02 * L.cr, hy0 - 0.1); c.rotate(0.16 * L.cr); c.scale(0.55 + 0.45 * Math.abs(L.cr), 1);
        c.beginPath(); c.moveTo(0, -0.25); c.quadraticCurveTo(0.06, -0.25, 0.1, -0.18); c.quadraticCurveTo(0.24, 0.02, 0.25, 0.12); c.quadraticCurveTo(0.26, 0.22, 0.12, 0.22); c.lineTo(-0.12, 0.22); c.quadraticCurveTo(-0.26, 0.22, -0.25, 0.12); c.quadraticCurveTo(-0.24, 0.02, -0.1, -0.18); c.quadraticCurveTo(-0.06, -0.25, 0, -0.25); c.closePath();
        soft(c, '#fbfbf7', -0.24, -0.25, 0.24, 0.22, { lo: 0.16 });
        rrect(c, -0.12, 0.02, 0.24, 0.21, 0.03); soft(c, '#2f3a34', -0.12, 0.02, 0.12, 0.23, { hi: 0.18, lw: 0.025 });
        shine(c, -0.08, -0.1, 0.05, 0.022, -0.8, 0.8);
      });
    } };

  /* ---------- SSR ---------- */
  /** 王冠の宝石・玉（王冠のまわりに並んでいて、回るといっしょに回る） */
  function crownJewels(c, L, R, y, list, rr) {
    list.map((j) => ({ j, a: j[0] + L.phi })).filter((o) => Math.cos(o.a) > 0.05).sort((p, q) => Math.cos(p.a) - Math.cos(q.a)).forEach(({ j, a }) => {
      const k = Math.cos(a), x = R * Math.sin(a), yy = y + (j[1] || 0);
      c.save(); c.globalAlpha *= Math.min(1, k * 3); ell(c, x, yy, rr * (0.35 + 0.65 * k), rr * 1.1); soft(c, j[2], x - rr, yy - rr, x + rr, yy + rr, { lw: 0.022 }); shine(c, x - rr * 0.3 * k, yy - rr * 0.45, rr * 0.32 * k, rr * 0.22, 0, 0.8); c.restore();
    });
  }
  A.crown = { name: 'おうかん', r: 'SSR', slot: 'head', tall: true, desc: '宝石が光る、金の王冠。',
    draw(c, t, v, L) {
      L.shade(0, 0, 0, -1.66, 0.45, 0.06, 0.3);
      L.top(() => {
        c.translate(0, -1.69); const G = '#f2c84f';
        c.beginPath(); c.moveTo(-0.42, 0.05); c.lineTo(-0.46, -0.27); c.quadraticCurveTo(-0.34, -0.14, -0.22, -0.13); c.lineTo(0, -0.33); c.lineTo(0.22, -0.13); c.quadraticCurveTo(0.34, -0.14, 0.46, -0.27); c.lineTo(0.42, 0.05); c.quadraticCurveTo(0, 0.1, -0.42, 0.05); c.closePath();
        soft(c, G, -0.4, -0.33, 0.4, 0.08);
        c.beginPath(); c.moveTo(-0.42, -0.03); c.quadraticCurveTo(0, 0.02, 0.42, -0.03); c.strokeStyle = rgba(deep(G, 0.3), 0.45); c.lineWidth = 0.025; c.stroke();
        [[-0.46, -0.28], [0, -0.35], [0.46, -0.28]].forEach(([x, y]) => { ell(c, x, y, 0.055, 0.055); soft(c, '#fff3c2', x - 0.05, y - 0.05, x + 0.05, y + 0.05, { lw: 0.025 }); });
        crownJewels(c, L, 0.42, -0.03, [[-0.55, 0, '#ef5a62'], [0, -0.02, '#4d92f0'], [0.55, 0, '#2fb89c'], [Math.PI - 0.55, 0, '#b06ab3'], [Math.PI, -0.02, '#ef5a62'], [Math.PI + 0.55, 0, '#4d92f0']], 0.055);
        shine(c, -0.25, -0.2, 0.07, 0.02, -0.7, 0.55);
        glint(c, 0.27, -0.24, t, 0);
      });
    } };

  A.halo = { name: 'てんしのわ', r: 'SSR', slot: 'aura', tall: true, desc: 'ふわふわ浮かぶ、光の輪。',
    draw(c, t, v, L) {
      L.top(() => {
        const y = -2.06 + Math.sin(t * 2.2) * 0.04;
        ell(c, 0, y, 0.52, 0.13); c.strokeStyle = 'rgba(255,215,90,.22)'; c.lineWidth = 0.2; c.stroke();
        ell(c, 0, y, 0.52, 0.13); c.strokeStyle = 'rgba(255,215,90,.35)'; c.lineWidth = 0.13; c.stroke();
        ell(c, 0, y, 0.52, 0.13); const g = c.createLinearGradient(-0.5, y - 0.1, 0.5, y + 0.1); g.addColorStop(0, '#fff3b0'); g.addColorStop(0.5, '#ffd54f'); g.addColorStop(1, '#eab43a'); c.strokeStyle = g; c.lineWidth = 0.075; c.stroke();
        c.beginPath(); c.ellipse(0, y, 0.52, 0.13, 0, Math.PI * 1.05, Math.PI * 1.6); c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 0.025; c.stroke();
      });
    } };

  A.majo = { name: 'まほうつかいの帽子', r: 'SSR', slot: 'head', tall: true, desc: '星がきらめく、とんがり帽子。',
    draw(c, t, v, L) {
      const V = '#6a51c9', k = L.cr;                 // k：先の折れ曲がる向き（回ると前後になる）
      L.shade(0, 0, 0, -1.45, 0.9, 0.12, 0.3);
      L.top(() => {
        ell(c, 0, -1.53, 0.98, 0.2); soft(c, mixC(V, '#5b3fb8', 0.5), -0.9, -1.72, 0.9, -1.33);
        const tipX = 0.18 * k, tipX2 = 0.4 * k;
        c.beginPath(); c.moveTo(-0.54, -1.57); c.bezierCurveTo(-0.46, -1.95, -0.2 + 0.1 * (1 - Math.abs(k)), -2.22, tipX, -2.3);
        c.quadraticCurveTo(0.36 * k, -2.33 - 0.04 * (1 - Math.abs(k)), tipX2, -2.22); c.quadraticCurveTo(0.2 * k, -2.2, 0.12 * k + 0.04 * (1 - Math.abs(k)), -2.08);
        c.bezierCurveTo(0.3, -1.88, 0.5, -1.72, 0.54, -1.57); c.quadraticCurveTo(0, -1.48, -0.54, -1.57); c.closePath();
        soft(c, V, -0.5, -2.3, 0.5, -1.5);
        c.beginPath(); c.moveTo(-0.53, -1.64); c.quadraticCurveTo(0, -1.56, 0.53, -1.64); c.lineTo(0.5, -1.76); c.quadraticCurveTo(0, -1.68, -0.5, -1.76); c.closePath(); soft(c, '#ffd75a', -0.5, -1.76, 0.5, -1.62, { lw: 0.028 });
        // 帽子の星（帽子のまわりについていて、いっしょに回る）
        [[-0.55, -1.94, 0.3, 0.065], [0.35, -2.05, 0.18, 0.045], [0.7, -1.86, 0.36, 0.04], [Math.PI - 0.4, -1.95, 0.3, 0.055], [Math.PI + 0.6, -1.88, 0.36, 0.045]].forEach(([th, y, R, r], i) => {
          const a = th + L.phi, vis = Math.cos(a); if (vis <= 0.05) return;
          c.fillStyle = `rgba(255,232,130,${(0.6 + 0.4 * Math.sin(t * 3 + i * 2)) * Math.min(1, vis * 3)})`; puffyStar(c, R * Math.sin(a), y, r * (0.5 + 0.5 * vis)); c.fill();
        });
        puffyStar(c, tipX2 + 0.01 * k, -2.27, 0.085); soft(c, '#ffd75a', tipX2 - 0.08, -2.35, tipX2 + 0.08, -2.19, { lw: 0.025 });
        shine(c, -0.3, -1.78, 0.04, 0.1, 0.5, 0.35);
      });
    } };

  A.hana = { name: '花かんむり', r: 'SSR', slot: 'head', desc: 'いろんな花をあんだ、花かんむり。',
    draw(c, t, v, L) {
      const cols = ['#ff9cbd', '#ffd75a', '#ffffff', '#bb9af0', '#86d4f2'], RX = 0.82, Y = -1.56, RY = 0.1, N = 10;
      const flower = (i, th) => {
        const a = th + L.phi, d = Math.cos(a), x = RX * Math.sin(a), y = Y + RY * d;
        const alpha = L.phase === 'back' ? (d < 0.1 ? 1 : 0) : clamp01((d + 0.1) / 0.2); if (alpha <= 0.01) return;
        c.save(); c.globalAlpha *= alpha; c.translate(x, y); c.scale(0.45 + 0.55 * Math.abs(d), 1); c.rotate(t * 0.3 + i);
        c.beginPath(); c.ellipse(0.11, 0.06, 0.08, 0.035, 0.6, 0, TAU); soft(c, '#7cc46a', 0.04, 0.02, 0.18, 0.1, { lw: 0.02 });
        for (let k = 0; k < 5; k++) { c.beginPath(); c.ellipse(Math.cos(k * 1.256) * 0.06, Math.sin(k * 1.256) * 0.06, 0.058, 0.044, k * 1.256, 0, TAU); soft(c, cols[i % cols.length], -0.1, -0.1, 0.1, 0.1, { lw: 0.018, lo: 0.15 }); }
        ell(c, 0, 0, 0.036, 0.036); c.fillStyle = '#ffb233'; c.fill();
        c.restore();
      };
      // つる（後ろ半分は体の後ろ、前半分は体の前）
      c.beginPath(); if (L.phase === 'back') c.ellipse(0, Y, RX, RY, 0, Math.PI, TAU); else c.ellipse(0, Y, RX, RY, 0, 0, Math.PI);
      c.strokeStyle = '#6fb35e'; c.lineWidth = 0.04; c.stroke();
      if (L.phase === 'front') L.shade(0, 0, 0, -1.5, 0.85, 0.08, 0.2);
      const fl = []; for (let i = 0; i < N; i++) fl.push([i, i * TAU / N + 0.31]);
      fl.sort((p, q) => Math.cos(p[1] + L.phi) - Math.cos(q[1] + L.phi)).forEach(([i, th]) => flower(i, th));
    } };

  /** なめらかな筒の形（中心の線にそって、太さを変えながら描く）：うさみみ用 */
  function tube(c, segs, wf, n) {
    const N = n || 32, S = segs.length, P = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N, k = Math.min(S - 1, Math.floor(u * S)), t = u * S - k, [p0, p1, p2, p3] = segs[k], m = 1 - t;
      const x = m * m * m * p0[0] + 3 * m * m * t * p1[0] + 3 * m * t * t * p2[0] + t * t * t * p3[0];
      const y = m * m * m * p0[1] + 3 * m * m * t * p1[1] + 3 * m * t * t * p2[1] + t * t * t * p3[1];
      const dx = 3 * m * m * (p1[0] - p0[0]) + 6 * m * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0]);
      const dy = 3 * m * m * (p1[1] - p0[1]) + 6 * m * t * (p2[1] - p1[1]) + 3 * t * t * (p3[1] - p2[1]);
      const l = Math.hypot(dx, dy) || 1; P.push([x, y, -dy / l, dx / l, wf(u)]);
    }
    c.beginPath();
    P.forEach(([x, y, nx, ny, w], i) => (i ? c.lineTo(x + nx * w, y + ny * w) : c.moveTo(x + nx * w, y + ny * w)));
    const E = P[N], an = Math.atan2(E[3], E[2]); c.arc(E[0], E[1], E[4], an, an - Math.PI, true);
    for (let i = N; i >= 0; i--) { const [x, y, nx, ny, w] = P[i]; c.lineTo(x - nx * w, y - ny * w); }
    c.closePath();
  }
  A.usamimi = { name: 'うさみみ', r: 'SSR', slot: 'head', tall: true, desc: 'ふわふわで大きな、白いうさみみ。',
    draw(c, t, v, L) {
      const W = '#fbfbfd', P = '#ffbcd0', RR = 0.68;
      // 両耳とも立てる。大きく、全体がふっくら丸い形（根もとは細く、先は大きく丸い）
      const earPath = (k) => { c.beginPath(); c.moveTo(-0.1 * k, 0.05);
        c.bezierCurveTo(-0.27 * k, -0.2 * k, -0.29 * k, -0.6 * k, -0.15 * k, -0.79 * k);
        c.bezierCurveTo(-0.07 * k, -0.9 * k, 0.07 * k, -0.9 * k, 0.15 * k, -0.79 * k);
        c.bezierCurveTo(0.29 * k, -0.6 * k, 0.27 * k, -0.2 * k, 0.1 * k, 0.05);
        c.quadraticCurveTo(0, 0.09, -0.1 * k, 0.05); c.closePath(); };
      [-1, 1].forEach((s) => {
        const th = s * 0.6;
        L.shade(th, RR, 0, -1.55, 0.22, 0.07);
        L.at(th, RR, -1.55, { beta: th * 0.5 + Math.PI / 2 }, (cc, sx) => {
          c.rotate(s * 0.22);
          earPath(1); soft(c, W, -0.24, -0.88, 0.24, 0.05, { lo: 0.17 });
          if (sx > 0) { c.save(); c.translate(0, -0.06); earPath(0.66); c.restore(); soft(c, P, -0.15, -0.66, 0.15, 0, { line: false, hi: 0.35 }); }
          shine(c, -s * 0.09, -0.66, 0.045, 0.1, -s * 0.15, 0.6);
        });
      });
    } };

  A.hiyoko = { name: 'ひよこ', r: 'SSR', slot: 'head', tall: true, desc: '頭の上にちょこんと座る、まんまるひよこ。',
    draw(c, t, v, L) {
      L.shade(0, 0, 0, -1.69, 0.28, 0.06, 0.3);
      L.top(() => {
        c.translate(0, -1.88); const Y = '#ffe066', k = L.cr, sr = L.sr;
        const wing = (s) => { const a = s * 1.35 + L.phi, d = Math.cos(a); ell(c, 0.21 * Math.sin(a), 0.05, 0.075 * (0.4 + 0.6 * Math.abs(Math.sin(a))), 0.05, s * 0.5 * Math.sin(a)); soft(c, mixC(Y, '#f5c23a', 0.5), -0.3, 0, 0.3, 0.1, { lw: 0.022 }); return d; };
        const back = [-1, 1].filter((s) => Math.cos(s * 1.35 + L.phi) < 0); back.forEach(wing);
        ell(c, 0, 0, 0.24, 0.205); soft(c, Y, -0.22, -0.2, 0.22, 0.2);
        [-1, 1].filter((s) => back.indexOf(s) < 0).forEach(wing);
        c.beginPath(); c.moveTo(-0.02, -0.19); c.quadraticCurveTo(-0.07, -0.29, 0.01, -0.26); c.quadraticCurveTo(0.07, -0.29, 0.04, -0.19); c.strokeStyle = '#e8b52a'; c.lineWidth = 0.028; c.lineCap = 'round'; c.stroke();
        // 顔（ひよこの体の前についていて、いっしょに回る）
        if (k > 0.05) {
          c.save(); c.globalAlpha *= clamp01(k * 2.5); c.translate(0.13 * sr, 0); c.scale(0.55 + 0.45 * k, 1);
          c.fillStyle = '#2f2c38'; [-0.08, 0.08].forEach((x) => { c.beginPath(); c.arc(x, -0.03, 0.027, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(x - 0.008, -0.04, 0.009, 0, TAU); c.fill(); c.fillStyle = '#2f2c38'; });
          c.fillStyle = 'rgba(255,140,160,.55)'; [-0.14, 0.14].forEach((x) => { ell(c, x, 0.03, 0.035, 0.02); c.fill(); });
          c.beginPath(); c.moveTo(-0.045, 0.015); c.quadraticCurveTo(0, 0.005, 0.045, 0.015); c.quadraticCurveTo(0.01, 0.08, 0, 0.08); c.quadraticCurveTo(-0.01, 0.08, -0.045, 0.015); c.closePath(); c.fillStyle = '#ff9a3a'; c.fill();
          c.restore();
        }
        shine(c, -0.1, -0.12, 0.06, 0.025, -0.4, 0.6);
      });
    } };

  A.sunglass = { name: 'サングラス', r: 'SSR', slot: 'eye', desc: 'ツヤ入りのまるみサングラスでクールに。',
    draw(c) {
      const G = '#dcae45';
      [-1, 1].forEach((s) => { c.beginPath(); c.moveTo(s * 0.39, -1.05); c.quadraticCurveTo(s * 0.47, -1.07, s * 0.53, -1.05); c.strokeStyle = rgba(G, 0.6); c.lineWidth = 0.032; c.lineCap = 'round'; c.stroke(); });
      c.beginPath(); c.moveTo(-0.08, -1.04); c.quadraticCurveTo(0, -1.09, 0.08, -1.04); c.strokeStyle = G; c.lineWidth = 0.035; c.stroke();
      [-1, 1].forEach((s) => {
        c.save(); c.translate(s * 0.235, -1.02);
        ell(c, 0, 0, 0.165, 0.128);
        const g = c.createLinearGradient(0, -0.13, 0, 0.13); g.addColorStop(0, '#2b2f3d'); g.addColorStop(0.7, '#3d4660'); g.addColorStop(1, '#5a6788');
        c.fillStyle = g; c.fill(); c.strokeStyle = G; c.lineWidth = 0.032; c.stroke();
        c.beginPath(); c.moveTo(-0.09, -0.035); c.lineTo(-0.025, -0.08); c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 0.026; c.lineCap = 'round'; c.stroke();
        c.beginPath(); c.moveTo(-0.03, 0.02); c.lineTo(0.0, 0.0); c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 0.018; c.stroke();
        c.restore();
      });
    } };

  /* ---------- UR ---------- */
  A.wings = { name: 'てんしのはね', r: 'UR', slot: 'back', desc: 'ぱたぱた動く、まっ白なつばさ。',
    draw(c, t, v, L) {
      const f = Math.sin(t * 5) * 0.2;
      // せなかの左右についていて、回ると体のまわりを回る（前に来た羽は体の前に）
      [-1, 1].forEach((s) => {
        L.at(s * 2.39, 0.95, -1.02, { beta: s * (Math.PI / 2 + 0.3), band: 0.2 }, () => {
          c.translate(0.05, 0); c.rotate(-0.18 + f);
          c.beginPath(); c.moveTo(0, 0.02);
          c.bezierCurveTo(0.12, -0.42, 0.6, -0.62, 0.9, -0.46);
          c.quadraticCurveTo(0.99, -0.36, 0.86, -0.26);
          c.quadraticCurveTo(0.9, -0.12, 0.72, -0.1);
          c.quadraticCurveTo(0.7, 0.04, 0.52, 0.02);
          c.quadraticCurveTo(0.44, 0.16, 0.26, 0.12);
          c.quadraticCurveTo(0.12, 0.16, 0, 0.12); c.closePath();
          soft(c, '#f4f8ff', 0.1, -0.55, 0.8, 0.12, { hi: 0.6, lo: 0.14, lw: 0.035 });
          c.beginPath(); c.moveTo(0.22, -0.12); c.quadraticCurveTo(0.5, -0.26, 0.78, -0.3); c.moveTo(0.2, 0.0); c.quadraticCurveTo(0.42, -0.06, 0.62, -0.08);
          c.strokeStyle = 'rgba(150,170,210,.45)'; c.lineWidth = 0.022; c.lineCap = 'round'; c.stroke();
          shine(c, 0.42, -0.4, 0.16, 0.04, -0.25, 0.7);
        });
      });
      if (L.phase === 'front') for (let i = 0; i < 4; i++) { const a = t * 1.5 + i * 1.6; c.fillStyle = `rgba(255,255,255,${0.5 + 0.5 * Math.sin(t * 4 + i)})`; starP(c, Math.cos(a) * 1.42, -1.0 + Math.sin(a * 1.3) * 0.58, 0.055, 4, 0.35); c.fill(); }
    } };

  A.king = { name: 'おうさまセット', r: 'UR', slot: 'head', tall: true, desc: '大きな王冠と、すそが白いマント。',
    draw(c, t, v, L) {
      // マント（せなかがわ。回ると前に来る）
      L.at(Math.PI, 0.55, 0, { beta: Math.PI * 1.5, minW: 0.45, band: 0.03, dz: -0.25 }, () => {
        const w = Math.sin(t * 2) * 0.04, R = '#d0404f';
        c.beginPath(); c.moveTo(-0.85, -0.95); c.quadraticCurveTo(-1.45 - w, -0.3, -1.38 - w, 0.04); c.lineTo(1.38 + w, 0.04); c.quadraticCurveTo(1.45 + w, -0.3, 0.85, -0.95); c.closePath();
        soft(c, R, -1.2, -0.95, 1.2, 0.1, { hi: 0.25, lo: 0.35 });
        rrect(c, -1.42 - w, -0.05, 2.84 + 2 * w, 0.15, 0.07); soft(c, '#fbfbfd', -1.4, -0.05, 1.4, 0.1, { lo: 0.15, lw: 0.028 });
        c.fillStyle = '#34323c'; for (let x = -1.25; x <= 1.25; x += 0.25) { ell(c, x, 0.025, 0.02, 0.034); c.fill(); }
      });
      L.shade(0, 0, 0, -1.6, 0.55, 0.07, 0.3);
      L.top(() => {
        c.translate(0, -1.63); c.scale(1.25, 1.25); const G = '#ffcf3f';
        c.beginPath(); c.moveTo(-0.46, 0.06); c.lineTo(-0.5, -0.34); c.quadraticCurveTo(-0.36, -0.17, -0.25, -0.16); c.lineTo(0, -0.44); c.lineTo(0.25, -0.16); c.quadraticCurveTo(0.36, -0.17, 0.5, -0.34); c.lineTo(0.46, 0.06); c.quadraticCurveTo(0, 0.11, -0.46, 0.06); c.closePath();
        soft(c, G, -0.45, -0.44, 0.45, 0.08, { lw: 0.032 });
        rrect(c, -0.47, -0.05, 0.94, 0.11, 0.05); soft(c, '#fbfbfd', -0.47, -0.05, 0.47, 0.06, { lo: 0.15, lw: 0.024 });
        c.fillStyle = '#34323c';
        for (let k = 0; k < 10; k++) { const a = k * TAU / 10 + 0.1 + L.phi, d = Math.cos(a); if (d <= 0.08) continue; ell(c, 0.45 * Math.sin(a), 0.005, 0.015 * (0.4 + 0.6 * d), 0.024); c.fill(); }
        crownJewels(c, L, 0.48, -0.35, [[-1.3, 0, '#ef5a62'], [1.3, 0, '#4d92f0'], [Math.PI - 1.3, 0, '#2fb89c'], [Math.PI + 1.3, 0, '#b06ab3']], 0.05);
        crownJewels(c, L, 0.26, -0.13, [[-0.55, 0, '#2fb89c'], [0.55, 0, '#b06ab3'], [Math.PI - 0.55, 0, '#ef5a62'], [Math.PI + 0.55, 0, '#4d92f0']], 0.05);
        puffyStar(c, 0, -0.5, 0.085); soft(c, '#ff6f7c', -0.08, -0.58, 0.08, -0.42, { lw: 0.022 });
        shine(c, -0.25, -0.26, 0.06, 0.02, -0.7, 0.55);
        glint(c, -0.2, -0.3, t, 1); glint(c, 0.32, -0.2, t, 2);
      });
    } };

  A.wand = { name: 'ほしのステッキ', r: 'UR', slot: 'hand', tall: true, desc: 'ふると星がこぼれる、ひみつのステッキ。',
    draw(c, t, v, L) {
      L.hand(1, () => {
        const [hx0, hy0] = v.hand.R;
        c.translate(hx0, hy0); c.rotate((-0.09 + Math.sin(t * 2.5) * 0.12) * L.cr);
        c.beginPath(); c.moveTo(0, 0.08); c.lineTo(0, -0.56); c.strokeStyle = rgba(deep('#ff9cbd', 0.4), 0.7); c.lineWidth = 0.085; c.lineCap = 'round'; c.stroke();
        c.beginPath(); c.moveTo(0, 0.08); c.lineTo(0, -0.56); c.strokeStyle = '#ff9cbd'; c.lineWidth = 0.055; c.stroke();
        c.beginPath(); c.moveTo(-0.012, 0.04); c.lineTo(-0.012, -0.5); c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 0.016; c.stroke();
        const gl = c.createRadialGradient(0, -0.7, 0, 0, -0.7, 0.27); gl.addColorStop(0, 'rgba(255,230,120,.6)'); gl.addColorStop(1, 'rgba(255,230,120,0)'); c.fillStyle = gl; c.beginPath(); c.arc(0, -0.7, 0.27, 0, TAU); c.fill();
        c.save(); c.translate(0, -0.7); c.scale(0.35 + 0.65 * Math.abs(L.cr), 1);
        puffyStar(c, 0, 0, 0.19); soft(c, '#ffd54f', -0.17, -0.18, 0.17, 0.17, { lw: 0.03 });
        shine(c, -0.05, -0.06, 0.035, 0.022, -0.4, 0.85);
        c.restore();
        for (let i = 0; i < 6; i++) { const u = (t * 0.8 + i / 6) % 1; c.fillStyle = `hsla(${i * 60},100%,78%,${1 - u})`; starP(c, -0.12 - u * 0.22 + Math.sin(i) * 0.06, -0.62 + u * 0.6, 0.05 * (1 - u * 0.5), 4, 0.35); c.fill(); }
      });
    } };

  A.butterfly = { name: 'ちょうちょの羽', r: 'UR', slot: 'back', desc: 'パステル色に透き通る、大きなちょうちょの羽。',
    draw(c, t, v, L) {
      [-1, 1].forEach((s) => {
        L.at(s * 2.64, 0.55, 0, { beta: s * (Math.PI / 2 + 0.25), band: 0.2 }, () => {
          c.translate(-0.27, 0); c.scale(0.88, 1); c.translate(0.08, 0);
          const g1 = c.createRadialGradient(0.9, -1.25, 0.06, 0.9, -1.1, 0.85); g1.addColorStop(0, '#fff2f8'); g1.addColorStop(0.55, '#ffb8d8'); g1.addColorStop(1, '#a6daff');
          const wing = (draw) => { draw(); c.fillStyle = g1; c.save(); c.globalAlpha *= 0.92; c.fill(); c.restore(); c.strokeStyle = 'rgba(140,115,175,.5)'; c.lineWidth = 0.032; c.lineJoin = 'round'; c.stroke(); };
          wing(() => { c.beginPath(); c.moveTo(0.65, -1.05); c.bezierCurveTo(1.3, -1.85, 1.86, -1.38, 1.52, -0.84); c.quadraticCurveTo(1.15, -0.68, 0.65, -0.88); c.closePath(); });
          wing(() => { c.beginPath(); c.moveTo(0.65, -0.88); c.bezierCurveTo(1.32, -0.82, 1.5, -0.35, 1.06, -0.24); c.quadraticCurveTo(0.76, -0.32, 0.65, -0.74); c.closePath(); });
          shine(c, 1.25, -1.17, 0.11, 0.1, 0, 0.75); shine(c, 1.06, -0.52, 0.07, 0.065, 0, 0.7);
          shine(c, 1.0, -1.38, 0.12, 0.035, -0.6, 0.4);
        });
      });
    } };

  /* =========================================================
   * 追加の装飾品（47種）
   *   まゆ（brow）・め（eye）・ほっぺ（cheek）は顔の物：顔の絵と同じ動きをする（エンジンでまとめて動かす）
   *   顔の目安：目 (±0.215, -1.02) / まゆ (±0.225, -1.21) / ほっぺ (±0.47, -0.8)
   * ========================================================= */
  const inkOf = (v) => (v.dark ? '#f3ecfb' : '#46363a');
  const clampN = (x, a, b) => Math.max(a, Math.min(b, x));
  function heartP(c, x, y, r) {
    c.beginPath(); c.moveTo(x, y + r * 0.9);
    c.bezierCurveTo(x - r * 1.25, y + r * 0.05, x - r * 0.95, y - r * 0.95, x, y - r * 0.38);
    c.bezierCurveTo(x + r * 0.95, y - r * 0.95, x + r * 1.25, y + r * 0.05, x, y + r * 0.9); c.closePath();
  }
  function spiral(c, x, y, r, turns) { c.beginPath(); const n = 60; for (let i = 0; i <= n; i++) { const u = i / n, a = u * turns * TAU, rr = r * u; const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr; i ? c.lineTo(px, py) : c.moveTo(px, py); } }
  function twinkle(c, x, y, r, a, col) { if (a <= 0.02) return; c.fillStyle = col || `rgba(255,255,255,${a})`; c.save(); c.globalAlpha *= a; starP(c, x, y, r, 4, 0.34); c.fill(); c.restore(); }
  /** まゆの形（左右）を描く。fn(s) の中で、まゆ1本ぶんを原点に描く */
  function brows(c, x, y, rot, fn) { [-1, 1].forEach((s) => { c.save(); c.translate(s * x, y); c.rotate(s * rot); if (s < 0) c.scale(-1, 1); fn(s); c.restore(); }); }

  /* ---------- まゆ ---------- */
  A.komari = { name: 'こまりまゆ', r: 'SR', slot: 'brow', desc: 'ちょっぴりこまった顔になる、ハの字まゆ。',
    draw(c, t, v) {
      const B = inkOf(v);
      brows(c, 0.225, -1.215, 0.34, () => {
        c.beginPath(); c.moveTo(-0.1, 0.012); c.quadraticCurveTo(0, -0.035, 0.1, 0.0);
        c.strokeStyle = B; c.lineWidth = 0.036; c.lineCap = 'round'; c.stroke();
      });
    } };
  A.kiritto = { name: 'きりっとまゆ', r: 'SR', slot: 'brow', desc: 'やる気まんまん、きりっと太いまゆ。',
    draw(c, t, v) {
      const B = inkOf(v);
      brows(c, 0.225, -1.205, -0.3, () => {
        c.beginPath(); c.moveTo(-0.12, 0.035); c.quadraticCurveTo(-0.02, -0.035, 0.125, -0.03); c.quadraticCurveTo(0.14, 0.0, 0.115, 0.02); c.quadraticCurveTo(0.0, 0.02, -0.11, 0.07); c.quadraticCurveTo(-0.14, 0.06, -0.12, 0.035); c.closePath();
        c.fillStyle = B; c.fill();
      });
    } };
  A.maro = { name: 'まろまゆ', r: 'SR', slot: 'brow', desc: 'おでこの上に、まあるい点のおまろまゆ。',
    draw(c, t, v) {
      const B = v.dark ? '#f3ecfb' : '#5a4640';
      [-1, 1].forEach((s) => { ell(c, s * 0.19, -1.3, 0.07, 0.045, s * 0.12); c.fillStyle = B; c.fill(); shine(c, s * 0.19 - 0.02, -1.315, 0.025, 0.01, 0, v.dark ? 0 : 0.3); });
    } };
  A.hoso = { name: 'ほそまゆ', r: 'SR', slot: 'brow', desc: 'すっと細い、おすましアーチまゆ。',
    draw(c, t, v) {
      const B = inkOf(v);
      brows(c, 0.23, -1.235, 0.05, () => {
        c.beginPath(); c.moveTo(-0.12, 0.025); c.quadraticCurveTo(-0.01, -0.07, 0.12, 0.015);
        c.strokeStyle = B; c.lineWidth = 0.02; c.lineCap = 'round'; c.stroke();
      });
    } };
  A.okori = { name: 'おこりまゆ', r: 'SR', slot: 'brow', desc: 'ぷんぷん！ でもぜんぜんこわくない。',
    draw(c, t, v) {
      const B = inkOf(v);
      brows(c, 0.205, -1.19, -0.5, () => {
        c.beginPath(); c.moveTo(-0.115, 0.03); c.lineTo(0.11, -0.035); c.quadraticCurveTo(0.14, -0.005, 0.105, 0.022); c.lineTo(-0.1, 0.07); c.quadraticCurveTo(-0.135, 0.06, -0.115, 0.03); c.closePath();
        c.fillStyle = B; c.fill();
      });
    } };
  A.geji = { name: 'げじまゆ', r: 'SR', slot: 'brow', desc: 'もさもさ元気な、太いげじげじまゆ。',
    draw(c, t, v) {
      const B = inkOf(v);
      brows(c, 0.225, -1.215, 0.08, () => {
        c.strokeStyle = B; c.lineCap = 'round';
        c.beginPath(); c.moveTo(-0.11, 0.01); c.quadraticCurveTo(0, -0.035, 0.11, 0.0); c.lineWidth = 0.05; c.stroke();
        c.lineWidth = 0.022;
        for (let i = 0; i < 7; i++) { const x = -0.11 + i * 0.037, y = -0.012 * Math.sin((i / 6) * Math.PI) * 2; c.beginPath(); c.moveTo(x - 0.012, y + 0.035); c.lineTo(x + 0.018, y - 0.042); c.stroke(); }
      });
    } };
  A.heartbrow = { name: 'ハートまゆ', r: 'SSR', slot: 'brow', desc: 'まゆげがハートに。すきがあふれちゃう。',
    draw(c, t, v) {
      const k = 1 + Math.sin(t * 3) * 0.05;
      [-1, 1].forEach((s) => {
        c.save(); c.translate(s * 0.22, -1.245); c.scale(k, k); c.rotate(s * 0.12);
        heartP(c, 0, 0, 0.075); soft(c, '#ff7a9c', -0.08, -0.07, 0.08, 0.07, { lw: 0.022 });
        shine(c, -0.03, -0.03, 0.022, 0.012, -0.5, 0.7);
        c.restore();
      });
    } };
  A.starbrow = { name: 'ほしまゆ', r: 'SSR', slot: 'brow', desc: 'きらっと光る、お星さまのまゆ。',
    draw(c, t, v) {
      [-1, 1].forEach((s) => {
        c.save(); c.translate(s * 0.22, -1.25); c.rotate(s * 0.15 + Math.sin(t * 2 + s) * 0.05);
        puffyStar(c, 0, 0, 0.085); soft(c, '#ffcf40', -0.08, -0.08, 0.08, 0.08, { lw: 0.022 });
        shine(c, -0.022, -0.03, 0.02, 0.012, -0.4, 0.8);
        c.restore();
      });
    } };
  A.nijimayu = { name: 'にじまゆ', r: 'UR', slot: 'brow', desc: 'にじ色にかがやく、ゆめのまゆげ。',
    draw(c, t, v) {
      const COLS = ['#ff7a8a', '#ffb347', '#ffe066', '#7ed98b', '#6cb8ff', '#b48cff'];
      brows(c, 0.225, -1.225, 0.06, () => {
        COLS.forEach((col, i) => { const o = (i - 2.5) * 0.011; c.beginPath(); c.moveTo(-0.115, 0.025 + o); c.quadraticCurveTo(0, -0.05 + o, 0.115, 0.012 + o); c.strokeStyle = col; c.lineWidth = 0.014; c.lineCap = 'round'; c.stroke(); });
        c.beginPath(); c.moveTo(-0.08, -0.01); c.quadraticCurveTo(0, -0.05, 0.06, -0.03); c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 0.01; c.stroke();
      });
      for (let i = 0; i < 3; i++) { const a = Math.max(0, Math.sin(t * 2.6 + i * 2.1)); twinkle(c, [-0.4, 0.42, 0.05][i], [-1.32, -1.3, -1.4][i], 0.05 * (0.6 + 0.4 * a), a, '#fff7c2'); }
    } };

  /* ---------- め ---------- */
  function temples(c, F, x0, x1, y) { [-1, 1].forEach((s) => { c.beginPath(); c.moveTo(s * x0, y); c.quadraticCurveTo(s * (x0 + x1) / 2, y - 0.02, s * x1, y); c.strokeStyle = rgba(F, 0.55); c.lineWidth = 0.032; c.lineCap = 'round'; c.stroke(); }); }
  function lensFill(c, x0, y0, x1, y1, a0, a1, col) { const g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, `rgba(${col || '235,245,255'},${a0})`); g.addColorStop(1, `rgba(${col || '190,215,240'},${a1})`); c.fillStyle = g; c.fill(); }
  A.shikaku = { name: 'しかくメガネ', r: 'SR', slot: 'eye', desc: 'できる感じの、しかくいメガネ。',
    draw(c, t, v) {
      const F = v.dark ? '#d9def0' : '#3d4a6b';
      temples(c, F, 0.37, 0.52, -1.04);
      [-1, 1].forEach((s) => {
        rrect(c, s * 0.215 - 0.15, -1.13, 0.3, 0.2, 0.05); lensFill(c, s * 0.215 - 0.15, -1.13, s * 0.215 + 0.15, -0.93, 0.4, 0.15);
        c.strokeStyle = F; c.lineWidth = 0.036; c.stroke();
        c.beginPath(); c.moveTo(s * 0.215 - 0.1, -1.09); c.lineTo(s * 0.215 - 0.04, -1.09); c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 0.02; c.stroke();
      });
      c.beginPath(); c.moveTo(-0.065, -1.05); c.quadraticCurveTo(0, -1.09, 0.065, -1.05); c.strokeStyle = F; c.lineWidth = 0.034; c.stroke();
    } };
  A.guruguru = { name: 'ぐるぐるメガネ', r: 'SR', slot: 'eye', desc: 'なにも見えない？ ぐるぐるの、びんぞこメガネ。',
    draw(c, t, v) {
      const F = '#33303a';
      temples(c, F, 0.37, 0.52, -1.03);
      [-1, 1].forEach((s) => {
        const x = s * 0.215;
        ell(c, x, -1.02, 0.155, 0.15); c.fillStyle = 'rgba(250,252,255,.94)'; c.fill();
        c.save(); ell(c, x, -1.02, 0.15, 0.145); c.clip(); c.translate(x, -1.02); c.rotate(-t * 1.2 * s); spiral(c, 0, 0, 0.13, 2.6); c.strokeStyle = '#6a86c9'; c.lineWidth = 0.02; c.lineCap = 'round'; c.stroke(); c.restore();
        ell(c, x, -1.02, 0.155, 0.15); c.strokeStyle = F; c.lineWidth = 0.042; c.stroke();
        c.beginPath(); c.arc(x, -1.02, 0.11, Math.PI * 1.1, Math.PI * 1.4); c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 0.022; c.stroke();
      });
      c.beginPath(); c.moveTo(-0.06, -1.03); c.quadraticCurveTo(0, -1.07, 0.06, -1.03); c.strokeStyle = F; c.lineWidth = 0.036; c.stroke();
    } };
  A.goggle = { name: 'ゴーグル', r: 'SR', slot: 'eye', desc: 'どこまでも走れそうな、元気なゴーグル。',
    draw(c, t, v) {
      const y = -1.03, W = bodyW(y) + 0.015, BAND = '#5d6f99', FR = '#f29a3a';
      c.beginPath(); c.moveTo(-W, y - 0.045); c.quadraticCurveTo(0, y - 0.09, W, y - 0.045); c.lineTo(W - 0.005, y + 0.045); c.quadraticCurveTo(0, y, -W + 0.005, y + 0.045); c.closePath(); soft(c, BAND, 0, y - 0.07, 0, y + 0.05, { lw: 0.022 });
      [-1, 1].forEach((s) => {
        const x = s * 0.23;
        c.beginPath(); c.ellipse(x, y, 0.185, 0.16, 0, 0, TAU); c.ellipse(x, y, 0.13, 0.11, 0, TAU, 0, true); soft(c, FR, x - 0.18, y - 0.16, x + 0.18, y + 0.16, { lw: 0.022 });
        ell(c, x, y, 0.13, 0.11); lensFill(c, x - 0.13, y - 0.11, x + 0.13, y + 0.11, 0.32, 0.12, '170,215,240');
        shine(c, x - 0.05, y - 0.05, 0.045, 0.022, -0.5, 0.85);
      });
      rrect(c, -0.06, y - 0.03, 0.12, 0.06, 0.02); soft(c, FR, -0.06, y - 0.03, 0.06, y + 0.03, { lw: 0.018 });
    } };
  A.monocle = { name: 'モノクル', r: 'SSR', slot: 'eye', desc: 'しんしのたしなみ。金ぶちの片めがね。',
    draw(c, t, v) {
      const G = '#e0ae3c', x = 0.215, y = -1.02, sw = Math.sin(t * 1.6) * 0.03;
      c.beginPath(); c.moveTo(x + 0.11, y + 0.1); c.bezierCurveTo(x + 0.2, y + 0.3, x + 0.42 + sw, y + 0.28, x + 0.5 + sw, y + 0.5);
      c.strokeStyle = rgba(deep(G, 0.3), 0.9); c.lineWidth = 0.016; c.setLineDash([0.025, 0.018]); c.stroke(); c.setLineDash([]);
      ell(c, x, y, 0.155, 0.15); lensFill(c, x - 0.15, y - 0.15, x + 0.15, y + 0.15, 0.45, 0.12, '235,245,255');
      ell(c, x, y, 0.155, 0.15); const g = c.createLinearGradient(x - 0.15, y - 0.15, x + 0.15, y + 0.15); g.addColorStop(0, '#fff0b8'); g.addColorStop(0.5, G); g.addColorStop(1, '#a87818'); c.strokeStyle = g; c.lineWidth = 0.04; c.stroke();
      c.beginPath(); c.arc(x, y, 0.11, Math.PI * 1.1, Math.PI * 1.45); c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 0.022; c.stroke();
      twinkle(c, x + 0.12, y - 0.12, 0.045, Math.max(0, Math.sin(t * 2.2)), '#fffbe0');
    } };
  A.heartglass = { name: 'ハートサングラス', r: 'SSR', slot: 'eye', desc: 'ハートのレンズで、ごきげんサマー。',
    draw(c, t, v) {
      const F = '#ff5d8f';
      temples(c, F, 0.38, 0.53, -1.05);
      [-1, 1].forEach((s) => {
        const x = s * 0.22;
        heartP(c, x, -1.01, 0.17); lensFill(c, x - 0.17, -1.15, x + 0.17, -0.86, 0.7, 0.55, '235,80,130');
        heartP(c, x, -1.01, 0.17); c.strokeStyle = F; c.lineWidth = 0.034; c.lineJoin = 'round'; c.stroke();
        shine(c, x - 0.06, -1.06, 0.04, 0.02, -0.6, 0.75);
      });
      c.beginPath(); c.moveTo(-0.07, -1.06); c.quadraticCurveTo(0, -1.1, 0.07, -1.06); c.strokeStyle = F; c.lineWidth = 0.032; c.stroke();
    } };
  A.starglass = { name: 'ほしのメガネ', r: 'UR', slot: 'eye', desc: 'お星さまのメガネ。のぞくと世界がきらきら。',
    draw(c, t, v) {
      const F = '#ffc93c';
      temples(c, '#d99a1e', 0.4, 0.54, -1.03);
      [-1, 1].forEach((s) => {
        const x = s * 0.225;
        c.save(); c.translate(x, -1.02); c.rotate(s * 0.08);
        const gl = c.createRadialGradient(0, 0, 0.05, 0, 0, 0.3); gl.addColorStop(0, 'rgba(255,236,150,.35)'); gl.addColorStop(1, 'rgba(255,236,150,0)'); c.fillStyle = gl; c.beginPath(); c.arc(0, 0, 0.3, 0, TAU); c.fill();
        puffyStar(c, 0, 0.01, 0.2); const g = c.createLinearGradient(-0.2, -0.2, 0.2, 0.2); g.addColorStop(0, 'rgba(255,210,240,.55)'); g.addColorStop(0.5, 'rgba(200,225,255,.45)'); g.addColorStop(1, 'rgba(255,240,170,.55)'); c.fillStyle = g; c.fill();
        puffyStar(c, 0, 0.01, 0.2); c.strokeStyle = F; c.lineWidth = 0.038; c.lineJoin = 'round'; c.stroke();
        shine(c, -0.06, -0.06, 0.045, 0.02, -0.5, 0.8);
        c.restore();
      });
      c.beginPath(); c.moveTo(-0.06, -1.04); c.quadraticCurveTo(0, -1.08, 0.06, -1.04); c.strokeStyle = F; c.lineWidth = 0.034; c.stroke();
      for (let i = 0; i < 4; i++) { const a = Math.max(0, Math.sin(t * 2.8 + i * 1.7)); twinkle(c, [-0.5, 0.52, -0.18, 0.3][i], [-1.2, -1.24, -0.8, -0.78][i], 0.055 * (0.5 + 0.5 * a), a, `hsla(${i * 80 + 20},100%,85%,1)`); }
    } };

  /* ---------- ほっぺ ---------- */
  A.hearthoppe = { name: 'ハートほっぺ', r: 'SR', slot: 'cheek', desc: 'ほっぺにぺたっと、ハートのシール。',
    draw(c) {
      [-1, 1].forEach((s) => { c.save(); c.translate(s * 0.37, -0.875); c.rotate(s * 0.2); heartP(c, 0, 0, 0.07); soft(c, '#ff8fb0', -0.08, -0.07, 0.08, 0.07, { lw: 0.018 }); shine(c, -0.028, -0.025, 0.02, 0.01, -0.5, 0.7); c.restore(); });
    } };
  A.uzu = { name: 'うずまきほっぺ', r: 'SR', slot: 'cheek', desc: 'ぐるぐる赤いほっぺ。むかしの絵本みたい。',
    draw(c) {
      [-1, 1].forEach((s) => { c.save(); c.translate(s * 0.37, -0.87); c.scale(s, 1); ell(c, 0, 0, 0.1, 0.075); c.fillStyle = 'rgba(255,130,140,.3)'; c.fill(); spiral(c, 0, 0, 0.08, 2.2); c.strokeStyle = '#ec6a78'; c.lineWidth = 0.018; c.lineCap = 'round'; c.stroke(); c.restore(); });
    } };
  A.hige = { name: 'ねこひげ', r: 'SR', slot: 'cheek', desc: 'ぴんとのびた、ねこのおひげ。',
    draw(c, t, v) {
      const B = v.dark ? 'rgba(243,236,251,.8)' : 'rgba(70,54,58,.72)', w = Math.sin(t * 3) * 0.012;
      [-1, 1].forEach((s) => {
        [[-0.1, -0.05], [0, 0], [0.1, 0.06]].forEach(([dy, k], i) => {
          c.beginPath(); c.moveTo(s * 0.42, -0.87 + dy * 0.35); c.quadraticCurveTo(s * 0.58, -0.89 + dy * 0.7 + w, s * 0.74, -0.89 + dy + k * 0.4 + w);
          c.strokeStyle = B; c.lineWidth = 0.02; c.lineCap = 'round'; c.stroke();
        });
      });
    } };
  A.gohan = { name: 'ごはんつぶ', r: 'SR', slot: 'cheek', desc: 'あれ？ くちもとに、ごはんつぶ。',
    draw(c) {
      c.save(); c.translate(0.13, -0.81); c.rotate(0.6);
      ell(c, 0, 0, 0.048, 0.03); soft(c, '#fffdf6', -0.05, -0.03, 0.05, 0.03, { lw: 0.014, lo: 0.12 });
      shine(c, -0.015, -0.01, 0.018, 0.007, 0, 0.9);
      c.restore();
    } };
  A.nakibokuro = { name: 'なきぼくろ', r: 'SR', slot: 'cheek', desc: '目の下に、ちょっぴり大人なほくろ。',
    draw(c, t, v) { ell(c, 0.3, -0.955, 0.018, 0.017); c.fillStyle = v.dark ? '#f3ecfb' : '#4a3a3e'; c.fill(); } };
  A.kirahoppe = { name: 'きらきらほっぺ', r: 'SSR', slot: 'cheek', desc: 'ラメが光る、ときめきのほっぺ。',
    draw(c, t) {
      [-1, 1].forEach((s) => {
        const x = s * 0.37, y = -0.87;
        const g = c.createRadialGradient(x, y, 0, x, y, 0.13); g.addColorStop(0, 'rgba(255,140,175,.55)'); g.addColorStop(1, 'rgba(255,140,175,0)'); c.fillStyle = g; ell(c, x, y, 0.14, 0.1); c.fill();
        for (let i = 0; i < 3; i++) { const a = Math.max(0, Math.sin(t * 3 + i * 2.1 + s)); twinkle(c, x + [-0.06, 0.05, 0.0][i] * s, y + [-0.02, 0.03, -0.05][i], 0.035 * (0.5 + 0.5 * a), 0.4 + 0.6 * a, '#ffffff'); }
      });
    } };

  /* ---------- あたま ---------- */
  A.hairpin = { name: 'ヘアピン', r: 'SR', slot: 'head', desc: 'カラフルなヘアピンを、ぱちっと2本。',
    draw(c, t, v, L) {
      const y = -1.45, R = bodyW(y) * 0.98;
      L.at(-0.82, R, y, { minW: 0.3, band: 0.1 }, () => {
        [['#ffd24a', -0.75], ['#ff8fb0', -0.25]].forEach(([col, rot]) => {
          c.save(); c.rotate(rot); rrect(c, -0.17, -0.032, 0.34, 0.064, 0.032); soft(c, col, 0, -0.04, 0, 0.04, { lw: 0.018 });
          c.beginPath(); c.moveTo(-0.12, 0); c.lineTo(0.1, 0); c.strokeStyle = 'rgba(255,255,255,.65)'; c.lineWidth = 0.012; c.stroke(); c.restore();
        });
      });
    } };
  A.antenna = { name: 'アンテナ', r: 'SR', slot: 'head', tall: true, desc: 'ぴよんぴよん。なにかを受信中？',
    draw(c, t, v, L) {
      [-1, 1].forEach((s) => {
        const x0 = s * 0.22, y0 = -1.7, sw = Math.sin(t * 3 + s) * 0.06;
        L.shade(0, 0, x0, -1.68, 0.07, 0.025);
        L.at(0, 0, 0, { top: true, round: true }, () => {
          const bx = s * 0.4 + sw, by = -2.17;
          c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(s * 0.26, -2.0, bx, by + 0.06); c.strokeStyle = '#6b5a7a'; c.lineWidth = 0.032; c.lineCap = 'round'; c.stroke();
          ell(c, bx, by, 0.085, 0.085); soft(c, '#ffd24a', bx - 0.08, by - 0.08, bx + 0.08, by + 0.08, { lw: 0.022 });
          shine(c, bx - 0.025, by - 0.03, 0.025, 0.014, -0.5, 0.8);
        });
      });
    } };
  A.chonmage = { name: 'ちょんまげ', r: 'SR', slot: 'head', tall: true, desc: 'おさむらいさん気分の、ちょんまげ。',
    draw(c, t, v, L) {
      const K = '#3a3540';
      L.shade(0, 0, 0, -1.69, 0.18, 0.05, 0.3);
      L.top(() => {
        ell(c, 0, -1.725, 0.11, 0.04); soft(c, K, -0.11, -1.765, 0.11, -1.685, { lw: 0.02 });
        c.translate(0, -1.74); c.scale(1.3, 1.3); c.translate(0, 1.74);
        c.beginPath(); c.moveTo(-0.05, -1.74); c.lineTo(-0.045, -1.9); c.quadraticCurveTo(-0.12, -2.0, -0.04, -2.04); c.quadraticCurveTo(0.03, -2.06, 0.07, -2.0); c.quadraticCurveTo(0.1, -1.95, 0.045, -1.9); c.lineTo(0.05, -1.74); c.closePath();
        soft(c, K, -0.1, -2.05, 0.1, -1.74, { lw: 0.022 });
        rrect(c, -0.058, -1.86, 0.116, 0.035, 0.012); c.fillStyle = '#f7f4ee'; c.fill();
        shine(c, -0.02, -1.98, 0.02, 0.035, 0.3, 0.35);
      });
    } };
  A.knit = { name: 'ニットぼう', r: 'SR', slot: 'head', tall: true, desc: 'ぽんぽんつきの、ぬくぬくニットぼう。',
    draw(c, t, v, L) {
      const C = '#7fb0e8', y = -1.3, w = bodyW(y) + 0.04;
      L.shade(0, 0, 0, -1.22, 0.9, 0.08, 0.25);
      L.top(() => {
        c.beginPath(); c.moveTo(-w + 0.02, y - 0.05); c.bezierCurveTo(-w + 0.05, -1.98, w - 0.05, -1.98, w - 0.02, y - 0.05); c.closePath();
        soft(c, C, -0.6, -1.9, 0.6, -1.3);
        c.save(); c.clip(); c.strokeStyle = 'rgba(60,90,150,.18)'; c.lineWidth = 0.022;
        for (let k = -4; k <= 4; k++) { c.beginPath(); c.moveTo(k * 0.2, -1.3); c.quadraticCurveTo(k * 0.12, -1.7, k * 0.04, -1.95); c.stroke(); }
        c.restore();
        c.beginPath(); c.moveTo(-w, y - 0.09); c.quadraticCurveTo(0, y - 0.19, w, y - 0.09); c.lineTo(w + 0.005, y + 0.06); c.quadraticCurveTo(0, y - 0.03, -w - 0.005, y + 0.06); c.closePath();
        soft(c, tint(C, 0.15), 0, y - 0.15, 0, y + 0.06, { lw: 0.03 });
        c.save(); c.clip(); c.strokeStyle = 'rgba(60,90,150,.22)'; c.lineWidth = 0.02; for (let k = -10; k <= 10; k++) { c.beginPath(); c.moveTo(k * 0.11, y - 0.2); c.lineTo(k * 0.11, y + 0.1); c.stroke(); } c.restore();
        const py = -1.93 + Math.sin(t * 2.5) * 0.015;
        c.beginPath(); for (let i = 0; i < 9; i++) { const a0 = i / 9 * TAU, a1 = (i + 0.5) / 9 * TAU, a2 = (i + 1) / 9 * TAU; if (!i) c.moveTo(Math.cos(a0) * 0.13, py + Math.sin(a0) * 0.13); c.quadraticCurveTo(Math.cos(a1) * 0.17, py + Math.sin(a1) * 0.17, Math.cos(a2) * 0.13, py + Math.sin(a2) * 0.13); } c.closePath();
        soft(c, '#fbfbfd', -0.14, py - 0.14, 0.14, py + 0.14, { lo: 0.18, lw: 0.024 });
      });
    } };
  A.katyusha = { name: 'カチューシャ', r: 'SR', slot: 'head', desc: 'ちいさなリボンつきの、ピンクのカチューシャ。',
    draw(c, t, v, L) {
      const P = '#ff8fb0', y = -1.3, w = bodyW(y) - 0.02;
      L.top(() => {
        c.beginPath(); c.moveTo(-w, y); c.quadraticCurveTo(0, -2.02, w, y);
        c.strokeStyle = rgba(deep(P, 0.45), 0.6); c.lineWidth = 0.1; c.lineCap = 'round'; c.stroke();
        c.strokeStyle = P; c.lineWidth = 0.07; c.stroke();
        c.beginPath(); c.moveTo(-w * 0.8, y - 0.16); c.quadraticCurveTo(-0.2, -1.7, 0.1, -1.69); c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 0.018; c.stroke();
        c.save(); c.translate(-0.5, -1.56); c.rotate(-0.55);
        [-1, 1].forEach((s) => { c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(s * 0.06, -0.1, s * 0.18, -0.1, s * 0.18, 0); c.bezierCurveTo(s * 0.18, 0.1, s * 0.06, 0.1, 0, 0); c.closePath(); soft(c, '#ff6f99', s > 0 ? 0 : -0.18, -0.1, s > 0 ? 0.18 : 0, 0.1, { lw: 0.02 }); });
        ell(c, 0, 0, 0.04, 0.045); soft(c, '#ff5d8f', -0.04, -0.045, 0.04, 0.045, { lw: 0.016 });
        c.restore();
      });
    } };
  A.cap = { name: 'キャップ', r: 'SR', slot: 'head', desc: 'おでかけにぴったり、青いキャップ。',
    draw(c, t, v, L) {
      const C = '#4a8fe0', y = -1.42, w = bodyW(y) + 0.03;
      L.shade(0, 0, 0.05, -1.33, 0.75, 0.07, 0.3);
      L.top(() => {
        c.beginPath(); c.moveTo(-w, y); c.bezierCurveTo(-w + 0.04, -1.98, w - 0.04, -1.98, w, y); c.quadraticCurveTo(0, y - 0.06, -w, y); c.closePath();
        soft(c, C, -0.6, -1.88, 0.6, -1.42);
        c.beginPath(); c.moveTo(0, -1.85); c.quadraticCurveTo(0.03, -1.6, 0.02, -1.45); c.strokeStyle = 'rgba(30,60,120,.3)'; c.lineWidth = 0.018; c.stroke();
        ell(c, 0, -1.855, 0.045, 0.028); soft(c, '#fbfbfd', -0.045, -1.885, 0.045, -1.83, { lw: 0.014 });
        c.beginPath(); c.moveTo(-0.55, y - 0.02); c.quadraticCurveTo(0.15, y - 0.12, 0.95, y + 0.02); c.quadraticCurveTo(1.0, y + 0.08, 0.92, y + 0.1); c.quadraticCurveTo(0.2, y + 0.08, -0.5, y + 0.06); c.closePath();
        soft(c, deep(C, 0.08), 0, y - 0.1, 0, y + 0.1, { lw: 0.026 });
        shine(c, -0.3, -1.72, 0.13, 0.04, -0.35, 0.4);
      });
    } };
  A.ohana = { name: 'おはな', r: 'SR', slot: 'head', desc: '頭のよこに、白いお花をひとつ。',
    draw(c, t, v, L) {
      const y = -1.5, R = bodyW(y) * 0.96;
      L.at(0.78, R, y, { minW: 0.35, band: 0.1 }, () => {
        c.rotate(Math.sin(t * 1.8) * 0.06);
        for (let i = 0; i < 8; i++) { c.save(); c.rotate(i / 8 * TAU); ell(c, 0, -0.1, 0.05, 0.085); soft(c, '#ffffff', -0.05, -0.18, 0.05, -0.02, { lo: 0.1, lw: 0.016 }); c.restore(); }
        ell(c, 0, 0, 0.06, 0.06); soft(c, '#ffcf40', -0.06, -0.06, 0.06, 0.06, { lw: 0.016 });
        shine(c, -0.02, -0.022, 0.02, 0.012, -0.4, 0.7);
      });
    } };
  A.sakuranbo = { name: 'さくらんぼ', r: 'SR', slot: 'head', desc: 'ゆらゆらゆれる、さくらんぼのかみかざり。',
    draw(c, t, v, L) {
      const y = -1.52, R = bodyW(y) * 0.97;
      L.at(-0.75, R, y, { minW: 0.4, band: 0.1 }, () => {
        const sw = Math.sin(t * 2.2) * 0.08;
        c.beginPath(); c.moveTo(0.02, -0.12); c.quadraticCurveTo(-0.08 + sw * 0.3, 0.0, -0.13 + sw, 0.14); c.moveTo(0.02, -0.12); c.quadraticCurveTo(0.08 + sw * 0.3, 0.0, 0.09 + sw, 0.18);
        c.strokeStyle = '#5c9b45'; c.lineWidth = 0.022; c.lineCap = 'round'; c.stroke();
        c.save(); c.translate(0.06, -0.15); c.rotate(-0.5); c.beginPath(); c.moveTo(-0.08, 0); c.quadraticCurveTo(0, -0.06, 0.09, 0); c.quadraticCurveTo(0, 0.06, -0.08, 0); c.closePath(); soft(c, '#6fc455', -0.08, -0.05, 0.08, 0.05, { lw: 0.016 }); c.restore();
        [[-0.13 + sw, 0.22], [0.09 + sw, 0.26]].forEach(([x, yy]) => { ell(c, x, yy, 0.085, 0.08); soft(c, '#e8384f', x - 0.08, yy - 0.08, x + 0.08, yy + 0.08, { lw: 0.02 }); shine(c, x - 0.03, yy - 0.03, 0.025, 0.015, -0.5, 0.8); });
      });
    } };
  A.silkhat = { name: 'シルクハット', r: 'SSR', slot: 'head', tall: true, desc: 'マジックでも始まりそうな、黒いシルクハット。',
    draw(c, t, v, L) {
      const K = '#2f2c38';
      L.shade(0, 0, 0, -1.6, 0.6, 0.07, 0.35);
      L.top(() => {
        ell(c, 0, -1.62, 0.66, 0.11); soft(c, K, -0.6, -1.72, 0.6, -1.52, { hi: 0.25 });
        c.beginPath(); c.moveTo(-0.38, -1.64); c.lineTo(-0.42, -2.26); c.quadraticCurveTo(0, -2.33, 0.42, -2.26); c.lineTo(0.38, -1.64); c.quadraticCurveTo(0, -1.58, -0.38, -1.64); c.closePath();
        soft(c, K, -0.42, -2.2, 0.42, -1.65, { hi: 0.28 });
        ell(c, 0, -2.26, 0.42, 0.06); c.fillStyle = tint(K, 0.15); c.fill(); edge(c, K, 0.026);
        c.beginPath(); c.moveTo(-0.385, -1.66); c.quadraticCurveTo(0, -1.6, 0.385, -1.66); c.lineTo(0.395, -1.8); c.quadraticCurveTo(0, -1.74, -0.395, -1.8); c.closePath(); soft(c, '#e2475a', 0, -1.8, 0, -1.62, { lw: 0.02 });
        c.beginPath(); c.moveTo(-0.27, -2.18); c.lineTo(-0.25, -1.86); c.strokeStyle = 'rgba(255,255,255,.28)'; c.lineWidth = 0.05; c.lineCap = 'round'; c.stroke();
      });
    } };
  A.tsuno = { name: 'おにのツノ', r: 'SSR', slot: 'head', desc: 'ちょこんと2本、こわくないおにのツノ。',
    draw(c, t, v, L) {
      [-1, 1].forEach((s) => {
        const y = -1.6, R = bodyW(y) * 0.92;
        L.shade(s * 0.55, R, 0, y + 0.02, 0.1, 0.035);
        L.at(s * 0.55, R, y, { minW: 0.4, beta: s * 0.3 + Math.PI / 2 }, () => {
          c.rotate(s * 0.35);
          c.beginPath(); c.moveTo(-0.1, 0.04); c.quadraticCurveTo(-0.08, -0.18, s * 0.03, -0.31); c.quadraticCurveTo(0.08, -0.16, 0.1, 0.04); c.quadraticCurveTo(0, 0.08, -0.1, 0.04); c.closePath();
          soft(c, '#ffd86a', -0.1, -0.3, 0.1, 0.05, { lw: 0.022 });
          c.save(); c.clip(); c.strokeStyle = 'rgba(190,120,30,.45)'; c.lineWidth = 0.03; [-0.04, -0.13].forEach((yy) => { c.beginPath(); c.moveTo(-0.12, yy + 0.02); c.quadraticCurveTo(0, yy - 0.02, 0.12, yy + 0.02); c.stroke(); }); c.restore();
          shine(c, -0.035, -0.1, 0.018, 0.05, 0.2, 0.6);
        });
      });
    } };

  /* ---------- あたまの上 ---------- */
  A.kumo = { name: 'あめふりくも', r: 'SSR', slot: 'aura', tall: true, desc: 'いつもついてくる、ちいさな雨ぐも。',
    draw(c, t, v, L) {
      L.top(() => {
        const y = -2.14 + Math.sin(t * 1.8) * 0.035, x = Math.sin(t * 0.9) * 0.05;
        for (let i = 0; i < 4; i++) { const u = (t * 0.9 + i / 4) % 1, dx = x + (-0.18 + i * 0.12); c.fillStyle = `rgba(120,175,235,${0.8 * (1 - u)})`; c.beginPath(); c.ellipse(dx, y + 0.12 + u * 0.3, 0.018, 0.032, 0, 0, TAU); c.fill(); }
        c.beginPath(); c.moveTo(x - 0.34, y + 0.08); c.quadraticCurveTo(x - 0.44, y - 0.02, x - 0.3, y - 0.07); c.quadraticCurveTo(x - 0.24, y - 0.22, x - 0.06, y - 0.17); c.quadraticCurveTo(x + 0.06, y - 0.29, x + 0.22, y - 0.16); c.quadraticCurveTo(x + 0.42, y - 0.14, x + 0.36, y + 0.02); c.quadraticCurveTo(x + 0.4, y + 0.1, x + 0.3, y + 0.1); c.lineTo(x - 0.3, y + 0.1); c.closePath();
        soft(c, '#f3f6fb', x - 0.3, y - 0.25, x + 0.3, y + 0.1, { lo: 0.14, lw: 0.026 });
        [-1, 1].forEach((s) => { c.beginPath(); c.arc(x + s * 0.09, y - 0.03, 0.025, 0.15 * Math.PI, 0.85 * Math.PI); c.strokeStyle = '#6a7690'; c.lineWidth = 0.016; c.lineCap = 'round'; c.stroke(); });
      });
    } };
  A.hoshiwa = { name: 'ほしのわ', r: 'UR', slot: 'aura', tall: true, desc: '頭の上をくるくるまわる、にじ色の星たち。',
    draw(c, t, v, L) {
      L.top(() => {
        const y = -2.02, R = 0.62, n = 6, list = [];
        for (let i = 0; i < n; i++) { const a = t * 1.1 + i / n * TAU; list.push({ a, d: Math.sin(a), i }); }
        ell(c, 0, y, R, 0.13); c.strokeStyle = 'rgba(255,240,200,.35)'; c.lineWidth = 0.02; c.stroke();
        list.sort((p, q) => p.d - q.d).forEach(({ a, d, i }) => {
          const x = Math.cos(a) * R, yy = y + d * 0.13, k = 0.7 + 0.3 * d, r = 0.085 * k;
          const g = c.createRadialGradient(x, yy, 0, x, yy, r * 2.2); g.addColorStop(0, `hsla(${i * 60},100%,80%,${0.5 * k})`); g.addColorStop(1, `hsla(${i * 60},100%,80%,0)`); c.fillStyle = g; c.beginPath(); c.arc(x, yy, r * 2.2, 0, TAU); c.fill();
          c.save(); c.globalAlpha *= 0.55 + 0.45 * k; puffyStar(c, x, yy, r); soft(c, ['#ff8a9a', '#ffb860', '#ffe36a', '#7ee08f', '#74bcff', '#c69bff'][i], x - r, yy - r, x + r, yy + r, { lw: 0.018 }); c.restore();
        });
      });
    } };

  /* ---------- くび ---------- */
  A.bandana = { name: 'バンダナ', r: 'SR', slot: 'neck', desc: 'くびにきゅっと、水玉のバンダナ。',
    draw(c, t, v, L) {
      const y = -0.62, h = 0.09, R = '#e8505b';
      L.shade(0, 0, 0, -0.38, 0.4, 0.1, 0.22);
      L.top(() => {
        const w = bandPath(c, y, h, 0.09); bandFill(c, R, w, y, h);
        c.beginPath(); c.moveTo(-0.46, y + 0.02); c.quadraticCurveTo(0, y + 0.1, 0.46, y + 0.02); c.quadraticCurveTo(0.2, y + 0.22, 0.02, y + 0.44); c.quadraticCurveTo(-0.02, y + 0.47, -0.05, y + 0.43); c.quadraticCurveTo(-0.22, y + 0.22, -0.46, y + 0.02); c.closePath();
        c.save(); soft(c, R, -0.4, y, 0.4, y + 0.45); c.clip();
        c.fillStyle = 'rgba(255,255,255,.9)'; [[-0.25, y + 0.1], [0.05, y + 0.12], [0.3, y + 0.09], [-0.1, y + 0.24], [0.15, y + 0.27], [0.0, y + 0.38]].forEach(([x, yy]) => { c.beginPath(); c.arc(x, yy, 0.03, 0, TAU); c.fill(); });
        c.restore();
      });
    } };
  A.ribbontie = { name: 'リボンタイ', r: 'SR', slot: 'neck', faceLike: true, desc: 'ふんわり結んだ、青いリボンタイ。',
    draw(c, t) {
      shadeOnBody(c, 0, -0.48, 0.3, 0.08);
      c.translate(0, -0.6); const B = '#5b8de0';
      [-1, 1].forEach((s) => { c.save(); c.rotate(s * (0.18 + Math.sin(t * 2) * 0.03)); c.beginPath(); c.moveTo(s * 0.02, 0.02); c.lineTo(s * 0.07, 0.3); c.lineTo(s * 0.02, 0.27); c.lineTo(s * -0.02, 0.31); c.lineTo(s * -0.03, 0.04); c.closePath(); soft(c, deep(B, 0.05), -0.05, 0, 0.05, 0.3, { lw: 0.02 }); c.restore(); });
      [-1, 1].forEach((s) => { c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(s * 0.05, -0.13, s * 0.25, -0.15, s * 0.24, -0.01); c.bezierCurveTo(s * 0.24, 0.11, s * 0.06, 0.09, 0, 0); c.closePath(); soft(c, B, s > 0 ? 0 : -0.24, -0.13, s > 0 ? 0.24 : 0, 0.1, { lw: 0.024 }); });
      ell(c, 0, 0, 0.055, 0.06); soft(c, deep(B, 0.1), -0.055, -0.06, 0.055, 0.06, { lw: 0.018 });
      shine(c, -0.15, -0.06, 0.045, 0.018, -0.3, 0.55);
    } };
  A.lei = { name: 'レイ', r: 'SR', slot: 'neck', desc: 'アロハ！ お花をつないだ首かざり。',
    draw(c, t, v, L) {
      const y = -0.62, RB = bodyW(y) - 0.1, COL = ['#ff8fb0', '#ffd24a', '#ffffff', '#ff9d5c'];
      if (L.phase === 'front') L.shade(0, 0, 0, y + 0.3, 0.8, 0.08, 0.16);
      const list = []; for (let i = 0; i < 14; i++) { const p = L.ring(i / 14 * TAU, RB); list.push({ p, i }); }
      list.filter((o) => (L.phase === 'front' ? o.p.vis >= 0 : o.p.vis < 0)).sort((a, b) => a.p.vis - b.p.vis).forEach(({ p, i }) => {
        const yy = y + 0.3 * Math.pow(Math.max(0, p.vis), 2) + 0.015 * Math.sin(i * 1.7), k = 0.55 + 0.45 * Math.abs(p.vis);
        c.save(); c.translate(p.x, yy); c.scale(k, 1); c.rotate(i);
        for (let j = 0; j < 5; j++) { c.save(); c.rotate(j / 5 * TAU); ell(c, 0, -0.065, 0.048, 0.065); soft(c, COL[i % 4], -0.048, -0.13, 0.048, 0, { lw: 0.014, lo: 0.15 }); c.restore(); }
        ell(c, 0, 0, 0.03, 0.03); c.fillStyle = '#ffe28a'; c.fill();
        c.restore();
      });
    } };
  A.yodare = { name: 'よだれかけ', r: 'SR', slot: 'neck', desc: 'たべこぼしても安心、ハートのよだれかけ。',
    draw(c, t, v, L) {
      L.shade(0, 0, 0, -0.24, 0.5, 0.08, 0.2);
      L.top(() => {
        const y = -0.64;
        c.beginPath(); c.moveTo(-0.48, y); c.quadraticCurveTo(0, y + 0.1, 0.48, y); c.bezierCurveTo(0.56, y + 0.32, 0.3, y + 0.5, 0, y + 0.5); c.bezierCurveTo(-0.3, y + 0.5, -0.56, y + 0.32, -0.48, y); c.closePath();
        soft(c, '#fffdf8', -0.4, y, 0.4, y + 0.5, { lo: 0.1, lw: 0.024 });
        c.beginPath(); c.moveTo(-0.44, y + 0.03); c.quadraticCurveTo(0, y + 0.12, 0.44, y + 0.03); c.bezierCurveTo(0.5, y + 0.3, 0.28, y + 0.45, 0, y + 0.45); c.bezierCurveTo(-0.28, y + 0.45, -0.5, y + 0.3, -0.44, y + 0.03); c.strokeStyle = '#ff9cb8'; c.lineWidth = 0.022; c.setLineDash([0.035, 0.02]); c.stroke(); c.setLineDash([]);
        heartP(c, 0, y + 0.26, 0.08); soft(c, '#ff8fb0', -0.08, y + 0.18, 0.08, y + 0.34, { lw: 0.016 });
      });
    } };
  A.shinjuneck = { name: 'しんじゅのネックレス', r: 'SSR', slot: 'neck', desc: 'つやつや真珠に、さくら色の貝がら。',
    draw(c, t, v, L) {
      const y = -0.64, RB = bodyW(y) - 0.07;
      if (L.phase === 'front') L.shade(0, 0, 0, y + 0.2, 0.8, 0.06, 0.16);
      const list = []; for (let i = 0; i < 28; i++) { const p = L.ring(i / 28 * TAU + 0.11, RB); list.push(p); }
      list.filter((p) => (L.phase === 'front' ? p.vis >= 0 : p.vis < 0)).sort((a, b) => a.vis - b.vis).forEach((p) => {
        const yy = y + 0.16 * Math.pow(Math.max(0, p.vis), 2), r = 0.056 * (0.8 + 0.2 * Math.abs(p.vis));
        ell(c, p.x, yy, r, r); const g = c.createRadialGradient(p.x - r * 0.4, yy - r * 0.4, 0, p.x, yy, r); g.addColorStop(0, '#ffffff'); g.addColorStop(0.6, '#f4eef6'); g.addColorStop(1, '#cfc4d8'); c.fillStyle = g; c.fill();
        c.strokeStyle = 'rgba(150,130,170,.35)'; c.lineWidth = 0.008; c.stroke();
      });
      if (L.phase !== 'front') return;
      L.at(0, RB, y + 0.3, { round: true }, () => {
        c.beginPath(); c.moveTo(0, 0.1); c.bezierCurveTo(-0.2, 0.0, -0.15, -0.14, 0, -0.12); c.bezierCurveTo(0.15, -0.14, 0.2, 0.0, 0, 0.1); c.closePath();
        soft(c, '#ffc2d4', -0.15, -0.12, 0.15, 0.1, { lw: 0.018 });
        c.strokeStyle = 'rgba(200,110,140,.5)'; c.lineWidth = 0.012; [-0.07, 0, 0.07].forEach((x) => { c.beginPath(); c.moveTo(0, 0.08); c.lineTo(x * 1.4, -0.1); c.stroke(); });
        shine(c, -0.05, -0.06, 0.03, 0.015, -0.4, 0.8);
      });
    } };

  /* ---------- せなか ---------- */
  A.koumori = { name: 'こうもりのはね', r: 'SSR', slot: 'back', desc: 'ハロウィンの夜にぴったり、こうもりの羽。',
    draw(c, t, v, L) {
      const f = Math.sin(t * 4) * 0.16, P = '#5b4a7a';
      [-1, 1].forEach((s) => {
        L.at(s * 2.39, 0.95, -1.05, { beta: s * (Math.PI / 2 + 0.3), band: 0.2 }, () => {
          c.translate(0.05, 0); c.rotate(-0.2 + f);
          c.beginPath(); c.moveTo(0, 0.05); c.quadraticCurveTo(0.2, -0.42, 0.62, -0.56); c.quadraticCurveTo(0.8, -0.58, 0.9, -0.44);
          c.quadraticCurveTo(0.82, -0.28, 0.86, -0.12); c.quadraticCurveTo(0.72, -0.2, 0.6, -0.04); c.quadraticCurveTo(0.48, -0.14, 0.34, 0.04); c.quadraticCurveTo(0.2, -0.04, 0, 0.12); c.closePath();
          soft(c, P, 0.1, -0.55, 0.8, 0.1, { hi: 0.35, lw: 0.03 });
          c.beginPath(); c.moveTo(0.05, 0.05); c.lineTo(0.88, -0.44); c.moveTo(0.1, 0.06); c.lineTo(0.62, -0.06); c.moveTo(0.08, 0.08); c.lineTo(0.84, -0.14); c.strokeStyle = 'rgba(30,20,50,.35)'; c.lineWidth = 0.02; c.lineCap = 'round'; c.stroke();
          shine(c, 0.45, -0.4, 0.12, 0.03, -0.35, 0.35);
        });
      });
    } };

  /* ---------- て ---------- */
  A.fusen = { name: 'ふうせん', r: 'SR', slot: 'hand', tall: true, desc: 'ふわふわ浮かぶ、赤いふうせん。',
    draw(c, t, v, L) {
      L.hand(1, () => {
        const [hx0, hy0] = v.hand.R, sw = Math.sin(t * 1.6) * 0.06;
        const bx = clampN(hx0 - 0.08 + sw, 0.6, 1.32), by = clampN(hy0 - 1.25, -2.12, -1.4);
        c.beginPath(); c.moveTo(hx0, hy0 - 0.05); c.bezierCurveTo(hx0 + 0.08, hy0 - 0.4, bx - 0.1, by + 0.6, bx, by + 0.31); c.strokeStyle = 'rgba(110,100,120,.75)'; c.lineWidth = 0.014; c.stroke();
        c.beginPath(); c.moveTo(bx, by + 0.26); c.lineTo(bx - 0.04, by + 0.32); c.lineTo(bx + 0.04, by + 0.32); c.closePath(); c.fillStyle = '#d94660'; c.fill();
        ell(c, bx, by, 0.24, 0.28); soft(c, '#ff6f8a', bx - 0.22, by - 0.26, bx + 0.22, by + 0.26, { lw: 0.026 });
        shine(c, bx - 0.09, by - 0.12, 0.06, 0.035, -0.6, 0.75);
      });
    } };
  A.uchiwa = { name: 'うちわ', r: 'SR', slot: 'hand', desc: 'ぱたぱた、夏のすずしいうちわ。',
    draw(c, t, v, L) {
      L.hand(1, () => {
        const [hx0, hy0] = v.hand.R;
        c.translate(hx0, hy0); c.rotate((-0.15 + Math.sin(t * 5) * 0.12) * L.cr);
        rrect(c, -0.022, -0.2, 0.044, 0.3, 0.02); soft(c, '#d6b27a', -0.02, -0.2, 0.02, 0.1, { lw: 0.016 });
        ell(c, 0, -0.42, 0.24, 0.23); soft(c, '#eaf5ff', -0.22, -0.64, 0.22, -0.2, { lo: 0.12, lw: 0.026 });
        c.save(); ell(c, 0, -0.42, 0.22, 0.21); c.clip();
        c.strokeStyle = '#6cb8ff'; c.lineWidth = 0.028; c.lineCap = 'round';
        [-0.32, -0.24].forEach((yy) => { c.beginPath(); for (let k = -3; k <= 3; k++) { const x = k * 0.08; c.quadraticCurveTo(x - 0.04, yy - 0.04, x, yy); } c.stroke(); });
        ell(c, 0.02, -0.5, 0.07, 0.045, 0.2); c.fillStyle = '#ff7a5c'; c.fill();
        c.beginPath(); c.moveTo(0.08, -0.5); c.lineTo(0.13, -0.54); c.lineTo(0.13, -0.46); c.closePath(); c.fill();
        c.restore();
        ell(c, 0, -0.42, 0.24, 0.23); c.strokeStyle = '#ffffff'; c.lineWidth = 0.02; c.globalAlpha *= 0.6; c.stroke();
      });
    } };
  A.softcream = { name: 'ソフトクリーム', r: 'SR', slot: 'hand', desc: 'ぐるぐるミルクの、ソフトクリーム。',
    draw(c, t, v, L) {
      L.hand(1, () => {
        const [hx0, hy0] = v.hand.R;
        c.translate(hx0 - 0.02, hy0 - 0.06); c.rotate(-0.08 * L.cr);
        c.beginPath(); c.moveTo(-0.13, -0.22); c.lineTo(0.13, -0.22); c.lineTo(0.01, 0.12); c.quadraticCurveTo(0, 0.14, -0.01, 0.12); c.closePath();
        soft(c, '#e8b46a', -0.13, -0.22, 0.13, 0.1, { lw: 0.02 });
        c.save(); c.clip(); c.strokeStyle = 'rgba(160,100,40,.45)'; c.lineWidth = 0.014; for (let k = -3; k <= 3; k++) { c.beginPath(); c.moveTo(k * 0.07 - 0.1, -0.24); c.lineTo(k * 0.07 + 0.1, 0.12); c.moveTo(k * 0.07 + 0.1, -0.24); c.lineTo(k * 0.07 - 0.1, 0.12); c.stroke(); } c.restore();
        const CR = '#fff8ec';
        [[0, -0.27, 0.17, 0.07], [0, -0.37, 0.13, 0.065], [0, -0.46, 0.09, 0.055]].forEach(([x, y, rx, ry]) => { ell(c, x, y, rx, ry); soft(c, CR, -rx, y - ry, rx, y + ry, { lo: 0.12, lw: 0.02 }); });
        c.beginPath(); c.moveTo(-0.04, -0.5); c.quadraticCurveTo(0.02, -0.6, 0.05, -0.62); c.quadraticCurveTo(0.04, -0.53, 0.06, -0.49); c.closePath(); soft(c, CR, -0.04, -0.62, 0.06, -0.49, { lo: 0.12, lw: 0.018 });
        shine(c, -0.07, -0.39, 0.04, 0.016, -0.3, 0.8);
      });
    } };
  A.dango = { name: 'おだんご', r: 'SR', slot: 'hand', desc: 'ピンク・白・みどりの三色だんご。',
    draw(c, t, v, L) {
      L.hand(1, () => {
        const [hx0, hy0] = v.hand.R;
        c.translate(hx0, hy0); c.rotate((0.12 + Math.sin(t * 2) * 0.05) * L.cr);
        c.beginPath(); c.moveTo(0, 0.1); c.lineTo(0, -0.78); c.strokeStyle = '#d8b57e'; c.lineWidth = 0.03; c.lineCap = 'round'; c.stroke();
        [['#9fd27f', -0.24], ['#fbfbf7', -0.44], ['#ffb2c6', -0.64]].forEach(([col, y]) => { ell(c, 0, y, 0.11, 0.1); soft(c, col, -0.1, y - 0.1, 0.1, y + 0.1, { lo: 0.14, lw: 0.02 }); shine(c, -0.035, y - 0.04, 0.03, 0.017, -0.5, 0.75); });
      });
    } };
  A.hata = { name: 'はた', r: 'SR', slot: 'hand', desc: 'フレー！ 星のついた、おうえんの旗。',
    draw(c, t, v, L) {
      L.hand(1, () => {
        const [hx0, hy0] = v.hand.R;
        c.translate(hx0, hy0); c.rotate(-0.06 * L.cr);
        c.beginPath(); c.moveTo(0, 0.1); c.lineTo(0, -0.92); c.strokeStyle = '#b08a5a'; c.lineWidth = 0.032; c.lineCap = 'round'; c.stroke();
        ell(c, 0, -0.94, 0.035, 0.035); c.fillStyle = '#ffd24a'; c.fill();
        const w = (k) => Math.sin(t * 4 - k * 4) * 0.03;
        c.beginPath(); c.moveTo(0, -0.9); c.quadraticCurveTo(-0.14, -0.86 + w(0.5), -0.32, -0.78 + w(1)); c.quadraticCurveTo(-0.14, -0.7 + w(0.5), 0, -0.6); c.closePath();
        soft(c, '#ff7a6b', -0.32, -0.9, 0, -0.6, { lw: 0.022 });
        puffyStar(c, -0.11, -0.76 + w(0.4), 0.055); c.fillStyle = '#fff3b0'; c.fill();
      });
    } };
  A.nijikasa = { name: 'にじのかさ', r: 'SSR', slot: 'hand', tall: true, desc: '雨の日もたのしくなる、にじ色のかさ。',
    draw(c, t, v, L) {
      L.hand(1, () => {
        const [hx0, hy0] = v.hand.R, COLS = ['#ff8a9a', '#ffb860', '#ffe36a', '#7ee08f', '#74bcff', '#c69bff'];
        const cx = clampN(hx0 - 0.42, 0.55, 0.95), cy = clampN(hy0 - 1.3, -1.95, -1.55), R = 0.66, H = 0.42;
        c.beginPath(); c.moveTo(hx0, hy0 + 0.02); c.lineTo(cx, cy); c.strokeStyle = '#8a7a8e'; c.lineWidth = 0.028; c.lineCap = 'round'; c.stroke();
        c.beginPath(); c.moveTo(hx0, hy0 + 0.02); c.quadraticCurveTo(hx0 + 0.02, hy0 + 0.14, hx0 + 0.1, hy0 + 0.1); c.stroke();
        c.save(); c.translate(cx, cy); c.rotate(-0.12 + Math.sin(t * 1.5) * 0.04);
        for (let i = 0; i < 6; i++) {
          const a0 = Math.PI + i * Math.PI / 6, a1 = a0 + Math.PI / 6;
          c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a0) * R, Math.sin(a0) * H); c.ellipse(0, 0, R, H, 0, a0, a1); c.closePath();
          soft(c, COLS[i], -R, -H, R, 0, { line: false, hi: 0.3 });
        }
        c.beginPath(); c.moveTo(-R, 0); for (let i = 0; i < 6; i++) { const x0 = -R + i * R / 3; c.quadraticCurveTo(x0 + R / 6, -0.07, x0 + R / 3, 0); } c.ellipse(0, 0, R, H, 0, 0, Math.PI, true); c.closePath(); edge(c, '#9a8aa8', 0.026);
        ell(c, 0, -H - 0.03, 0.03, 0.04); c.fillStyle = '#8a7a8e'; c.fill();
        shine(c, -0.28, -0.28, 0.12, 0.035, -0.5, 0.45);
        c.restore();
      });
    } };

  /* ---------- ★のキラキラ（★2：白いキラキラ、★3：金のキラキラ） ---------- */
  const SPOT = {
    color: [[-1.2, -1.2], [1.2, -0.85], [-0.2, -1.84], [-0.95, -0.25], [1.0, -0.3]],
    head: [[-0.6, -1.78], [0.62, -1.72], [0.05, -1.84]], aura: [[-0.6, -1.95], [0.62, -1.9], [0.0, -2.12]],
    face: [[-0.62, -1.18], [0.64, -1.0], [0.32, -1.32]], brow: [[-0.6, -1.3], [0.62, -1.28], [0, -1.42]], eye: [[-0.62, -1.1], [0.64, -0.98], [0.35, -1.24]], cheek: [[-0.66, -0.82], [0.68, -0.8], [0.5, -0.66]],
    neck: [[-0.92, -0.45], [0.95, -0.42], [0.05, -0.26]], back: [[-1.36, -1.2], [1.36, -1.1], [-1.3, -0.5]],
  };
  function starFx(c, t, stars, view) {
    if (!c || !stars) return;
    const v = view || {}, tt = Number.isFinite(t) ? t : 0;
    Object.keys(stars).forEach((slot, k) => {
      const lv = stars[slot]; if (!(lv >= 2)) return;
      c.save();
      try {
        let pts = SPOT[slot];
        if (slot === 'hand') { const h = (v.hand && v.hand.R && Number.isFinite(v.hand.R[0])) ? v.hand.R : [1.15, -0.52]; pts = [[h[0] - 0.1, h[1] - 0.55], [h[0] + 0.12, h[1] - 0.2], [h[0] - 0.22, h[1] - 0.35]].map(([x, y]) => [Math.min(1.36, x), y]); }
        if (!pts) { c.restore(); return; }
        const gold = lv >= 3, n = gold ? pts.length + 1 : pts.length;
        for (let i = 0; i < n; i++) {
          const [ax, ay] = pts[i % pts.length], ph = tt * 2.3 + i * 2.1 + k * 0.9, a = Math.max(0, Math.sin(ph));
          if (a < 0.06) continue;
          const x = Math.max(-1.4, Math.min(1.4, ax + Math.cos(i * 2.4 + k) * 0.06)), y = Math.max(-2.2, ay + Math.sin(i * 1.7 + k) * 0.05), r = (gold ? 0.11 : 0.085) * (0.6 + 0.4 * a);
          c.save(); c.translate(x, y); c.rotate(tt * 0.9 + i);
          if (gold) { const g = c.createRadialGradient(0, 0, 0, 0, 0, r * 1.8); g.addColorStop(0, `rgba(255,220,110,${0.5 * a})`); g.addColorStop(1, 'rgba(255,220,110,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, r * 1.8, 0, TAU); c.fill(); }
          starP(c, 0, 0, r, 4, 0.34);
          c.fillStyle = gold ? `rgba(255,206,70,${a})` : `rgba(255,255,255,${a})`; c.fill();
          c.strokeStyle = gold ? `rgba(200,140,20,${0.5 * a})` : `rgba(130,160,220,${0.55 * a})`; c.lineWidth = 0.018; c.stroke();
          c.restore();
        }
      } catch (e) { /* キラキラが描けなくても本体は止めない */ }
      c.restore();
    });
  }

  /* ---------- 描く ---------- */
  const warned = new Set();
  const FACE_SLOTS = ['face', 'brow', 'eye', 'cheek'];
  /**
   * ids：装飾品のIDの配列（知らないIDや空は無視）
   * phase：'back'＝体の前に描く / 'front'＝体の後に描く
   */
  function draw(c, ids, phase, t, view) {
    if (!c || !ids) return;
    const tt = Number.isFinite(t) ? t : 0;
    const v = Object.assign({ cr: 1, sr: 0, rot: null, hand: null, dark: false }, view || {});
    if (!Number.isFinite(v.cr)) v.cr = 1; if (!Number.isFinite(v.sr)) v.sr = 0;
    if (!Number.isFinite(v.rot)) v.rot = Math.atan2(v.sr, v.cr);
    v.cr = Math.cos(v.rot); v.sr = Math.sin(v.rot);
    if (!v.hand || !v.hand.R || !Number.isFinite(v.hand.R[0]) || !Number.isFinite(v.hand.R[1])) v.hand = { L: [-1.15, -0.52], R: [1.15, -0.52] };
    const list = []; (Array.isArray(ids) ? ids : [ids]).forEach((id) => { const a = A[id]; if (a && list.indexOf(a) < 0) list.push(a); });
    const L = makeL(c, v, phase);
    // せなかの物（大きな羽など）は、もっちーが少し向きを変えても表示枠からはみ出さないよう、正面向きのまま描く（うしろを向いているときを除く）
    const vb = Object.assign({}, v, { rot: 0 }); vb.cr = Math.cos(vb.rot); vb.sr = Math.sin(vb.rot);
    const LB = makeL(c, vb, phase);
    // うしろを向いている（体の向きが横より後ろ）ときは、せなかの物もほかと同じく体の向きのまま描く（こちら側＝体の前に見える）
    const away = v.cr < 0;
    const one = (a) => {
      c.save();
      try {
        if (FACE_SLOTS.indexOf(a.slot) >= 0 || a.faceLike) {
          // 顔の物：顔の絵と同じ動き（横を向くと寄って細くなり、うしろを向くと消える）
          const alpha = clamp01(v.cr * 2.5);
          if (phase === 'front' && alpha > 0.01) { c.translate(v.sr * 0.62, 0); c.scale(0.6 + 0.4 * v.cr, 1); c.globalAlpha *= alpha; a.draw(c, tt, v, L); }
        } else if (a.slot === 'back') { if (away) a.draw(c, tt, v, L); else a.draw(c, tt, vb, LB); }
        else a.draw(c, tt, v, L);
      } catch (e) {
        if (!warned.has(a.name)) { warned.add(a.name); try { console.warn('[もっちー装飾品] 描けなかったので飛ばしました:', a.name, e); } catch (_) {} }
      }
      c.restore();
    };
    // 重なり方をいつも同じに：せなか → くび → ほっぺ → め → まゆ → あたま → あたまの上 → て（face は前の形の保存データ用）
    ['back', 'neck', 'face', 'cheek', 'eye', 'brow', 'head', 'aura', 'hand'].forEach((slot) => list.forEach((a) => { if (a.slot === slot) one(a); }));
  }
  /** 頭より高く出る装飾品をつけているか（表示の枠を上に広くとるのに使う） */
  const isTall = (ids) => (ids || []).some((id) => A[id] && A[id].tall);
  const lerpN = (a, b, u) => a + (b - a) * u;

  return { ACCS: A, draw, starFx, isTall, FRAME, SIL, bodyW, _h: { soft, tube, shine, shadeOnBody, mixC } };
})();

const ACCS = MochiAcc.ACCS;
const SLOTS = ['back', 'head', 'aura', 'brow', 'eye', 'cheek', 'neck', 'hand'];
function handPos(pose, s, cr) { return MochiBody.handPos(s > 0 ? pose.aR : pose.aL, 0, s, cr == null ? 1 : cr); }

/* =========================================================
 * もっちー描画
 * ========================================================= */
function drawMochi(ctx, x, y, s, pose, look, t) {
  const p = Object.assign({ sx: 1, sy: 1, tilt: 0, aL: 0, aR: 0, expr: 'normal', blink: false, shadow: true }, pose);
  const col = COLORS[look.color] || COLORS.white;
  const accIds = SLOTS.map((k) => look.acc && look.acc[k]).filter((id) => id && ACCS[id]);
  const cr = Math.cos(p.rotY || 0), sr = Math.sin(p.rotY || 0);
  const view = { rot: p.rotY || 0, dark: !!col.dark, hand: { R: handPos(p, 1, cr), L: handPos(p, -1, cr) } };
  ctx.save();
  ctx.translate(x, y);
  if (p.shadow) { ctx.fillStyle = 'rgba(90,60,30,.16)'; ctx.beginPath(); ctx.ellipse(0, 0, 1.05 * s, 0.2 * s, 0, 0, 7); ctx.fill(); }
  ctx.rotate(p.tilt); ctx.scale(s * p.sx * (1 - 0.07 * Math.abs(sr)), s * p.sy);
  MochiAcc.draw(ctx, accIds, 'back', t, view);
  BODY.draw(ctx, { color: look.color, cr, sr, aL: p.aL, aR: p.aR, t, expr: p.expr, blink: p.blink });
  MochiAcc.draw(ctx, accIds, 'front', t, view);
  if (typeof lookStars === 'function') MochiAcc.starFx(ctx, t, lookStars(look), view);
  ctx.restore();
}
