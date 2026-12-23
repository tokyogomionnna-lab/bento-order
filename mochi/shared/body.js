/**
 * body.js — もっちーの「体・顔・色」の描き方（ここだけ）
 *
 *   使うところ：お弁当画面の案内のもっちー（js/mochi.js）・もっちーのへや・もちカジノ（draw.js）
 *   ここを直すと、3か所すべてのもっちーの見た目が同じように変わる。
 *
 * ★お弁当画面の起動時にも読み込まれるので、軽く保つこと
 *   ・装飾品（重い）はここに入れない（装飾品は draw.js の MochiAcc。お弁当画面へは look-image.js で作った絵を渡す）
 *   ・ぼかし影（shadowBlur）・フィルター・文字は使わない
 *
 * 書き方：<script> でも import でも読める（どちらでも window.MochiBody ができるだけ。ほかの名前は外に出さない）
 *
 *   MochiBody.COLORS            … 色・柄の一覧 { id: { name, r, base, light, shade, dark?, over?(ctx, t), desc } }
 *   MochiBody.create()          … 描く係を1つ作る（顔の絵とぬり用のキャンバスを1組持つ）
 *     .draw(ctx, p)             … ctx は「足もとが (0,0)・1＝体の大きさ・上がマイナス」にしてから呼ぶ
 *        p = { color:'white', cr, sr（向き＝cos,sin）, aL, aR（腕の上げ下げ）, aLx, aRx（腕を前へ）,
 *              dangle（つままれてぶらぶら 0〜1）, t（秒）, expr（表情）, blink（まばたき）,
 *              brow（false：はじめから付いている「まゆげ」を描かない＝ほかのまゆを着けているとき） }
 *   MochiBody.handPos(z, x, s, cr) … 手の先の位置（s：1＝右手・-1＝左手）。手に持つ装飾品の位置に使う
 *   MochiBody.SIL / OFF / TOP / SHOULDER / FOOTX … 体の形の数字
 *   MochiBody.lookKey(look)     … 着ている物の目印の文字（同じ着せかえなら同じ。お弁当画面の装飾品の絵を作り直すかどうかに使う）
 */
(function (root) {
  'use strict';
  if (root.MochiBody) return;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  /* ---------------- 体の形 ---------------- */
  const flat = (Y, at, k) => (Y < at ? at + (Y - at) * k : Y);
  const shapeF = (x, y, z) => { const k = 1 + Math.max(0, -y) * 0.07; return [x * 1.2 * k, flat(y * 0.95, -0.45, 0.55), z * 1.08 * k]; };
  const OFF = 0.78, TOP = 0.95 + OFF;
  const SIL = []; for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2; const v = shapeF(Math.cos(a), Math.sin(a), 0); SIL.push([v[0], -(v[1] + OFF)]); }
  const SHOULDER = shapeF(1, -0.05, 0)[0] * 0.9, FOOTX = shapeF(1, -0.8, 0)[0] * 0.42;

  /* ---------------- 色の道具 ---------------- */
  const hx = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mix = (a, b, t) => { const A = hx(a), B = hx(b); return '#' + A.map((v, i) => Math.round(lerp(v, B[i], t)).toString(16).padStart(2, '0')).join(''); };
  function star(c, x, y, r, n) { c.beginPath(); for (let i = 0; i < (n || 5) * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / (n || 5), rr = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); }

  /* =========================================================
   * 色・柄（すべて静止画・ワンポイント＆わかりやすい柄）
   * ========================================================= */
  const plain = (base) => ({ base, light: mix(base, '#ffffff', 0.75), shade: mix(base, '#7d8aa6', 0.32) });
  const COLORS = {
    white:   { name: 'しろ（もと）', r: '', ...plain('#f6f7fb'), light: '#ffffff', shade: '#d6dce6', desc: 'いつものもっちー。' },
    sakura:  { name: 'さくら', r: 'SR', ...plain('#ffd3df'), desc: 'ほんのりピンクのもっちー。' },
    sora:    { name: 'そら', r: 'SR', ...plain('#cfe6ff'), desc: '晴れた空のような水色。' },
    wakaba:  { name: 'わかば', r: 'SR', ...plain('#d3f1c4'), desc: '春の若葉みたいな、やさしい緑。' },
    lemon:   { name: 'レモン', r: 'SR', ...plain('#fff0a6'), desc: 'すっきり明るいレモン色。' },
    yomogi:  { name: 'よもぎ', r: 'SR', ...plain('#93c06e'), desc: 'よもぎもちの、こい緑。' },
    kinako:  { name: 'きなこ', r: 'SR', ...plain('#e3bd74'), desc: 'きなこをまぶした、香ばしい色。',
      over: (c) => {
        const g = c.createRadialGradient(0, -1.75, 0.05, 0, -1.6, 0.9);
        g.addColorStop(0, 'rgba(168,108,34,.36)'); g.addColorStop(1, 'rgba(168,108,34,0)');
        c.fillStyle = g; c.fillRect(-1.5, -2.0, 3, 1.2);
        c.fillStyle = 'rgba(130,78,24,.55)';
        [[-0.58, -1.32, 0.04], [-0.46, -1.42, 0.028], [0.56, -1.36, 0.036]].forEach(([x, y, r]) => {
          c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
        });
      } },
    ramune:  { name: 'ラムネ', r: 'SR', ...plain('#74cff3'), desc: 'しゅわっと冷たいラムネ色。あわワンポイント。',
      over: (c) => {
        c.strokeStyle = 'rgba(255,255,255,.88)'; c.fillStyle = 'rgba(255,255,255,.32)'; c.lineWidth = 0.032;
        [[0.58, -1.34, 0.11], [0.74, -1.16, 0.065], [0.46, -1.50, 0.045]].forEach(([x, y, r]) => {
          c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.stroke();
        });
      } },
    budou:   { name: 'ぶどう', r: 'SR', ...plain('#b996f0'), desc: 'あまずっぱい、ぶどうの紫。' },
    tora:    { name: 'とらがら', r: 'SR', ...plain('#ffbc57'), desc: 'しましまがかわいい、トラ柄もっちー。',
      over: (c) => {
        c.fillStyle = '#5a361a';
        [[-0.22, -1.72, -0.14], [0, -1.76, 0], [0.22, -1.72, 0.14]].forEach(([x, y, rot]) => {
          c.save(); c.translate(x, y); c.rotate(rot);
          c.beginPath(); c.moveTo(-0.075, -0.12); c.quadraticCurveTo(0, 0.34, 0.075, -0.12); c.closePath(); c.fill();
          c.restore();
        });
        [-1, 1].forEach((s) => {
          [[-1.12, 0.15], [-0.76, 0.06]].forEach(([y, rot]) => {
            c.save(); c.translate(s * 1.25, y); c.rotate(s * rot);
            c.beginPath(); c.moveTo(0, -0.09); c.quadraticCurveTo(-s * 0.48, 0, 0, 0.09); c.closePath(); c.fill();
            c.restore();
          });
        });
      } },
    ushi:    { name: 'うしがら', r: 'SR', base: '#fcfbf7', light: '#ffffff', shade: '#dde2e8', desc: 'おおきなブチ模様の、うし柄もっちー。',
      over: (c) => {
        c.fillStyle = '#383436';
        c.beginPath(); c.ellipse(-0.78, -1.42, 0.42, 0.28, -0.4, 0, 7); c.fill();
        c.beginPath(); c.ellipse(0.92, -0.92, 0.36, 0.30, 0.35, 0, 7); c.fill();
        c.beginPath(); c.ellipse(-0.88, -0.34, 0.34, 0.22, 0.2, 0, 7); c.fill();
        c.beginPath(); c.ellipse(0.42, -1.66, 0.24, 0.16, 0.25, 0, 7); c.fill();
      } },
    mike:    { name: 'みけねこ', r: 'SR', base: '#fdfbf7', light: '#ffffff', shade: '#dfe2e8', desc: 'ちゃいろと黒のブチがかわいい三毛猫柄。',
      over: (c) => {
        c.fillStyle = '#e5924c';
        c.beginPath(); c.ellipse(-0.76, -1.46, 0.44, 0.28, -0.38, 0, 7); c.fill();
        c.beginPath(); c.ellipse(0.95, -0.52, 0.32, 0.24, 0.25, 0, 7); c.fill();
        c.fillStyle = '#473c38';
        c.beginPath(); c.ellipse(0.74, -1.48, 0.38, 0.25, 0.42, 0, 7); c.fill();
        c.beginPath(); c.ellipse(-0.96, -0.56, 0.26, 0.20, -0.2, 0, 7); c.fill();
      } },
    chocomint: { name: 'チョコミント', r: 'SR', ...plain('#9eead8'), desc: 'ミント色に、とろ〜りチョコのワンポイント。',
      over: (c) => {
        c.fillStyle = '#5c3828';
        c.beginPath(); c.moveTo(-1.3, -1.9); c.lineTo(1.3, -1.9); c.lineTo(1.3, -1.46);
        c.bezierCurveTo(0.85, -1.32, 0.62, -1.56, 0.34, -1.44);
        c.bezierCurveTo(0.12, -1.34, -0.08, -1.54, -0.34, -1.42);
        c.bezierCurveTo(-0.66, -1.28, -0.92, -1.56, -1.3, -1.44);
        c.closePath(); c.fill();
        [[0.66, -1.16, 0.045], [0.80, -1.04, 0.032]].forEach(([x, y, r]) => {
          c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
        });
      } },
    kinpaku: { name: 'きんぱく', r: 'SSR', base: '#f2cd6a', light: '#fff4cf', shade: '#c08c25', desc: '金箔がキラッと映える、おめでたい金色。',
      over: (c) => {
        c.fillStyle = '#fff5bd';
        c.save(); c.translate(0.58, -1.36); c.rotate(0.32); c.fillRect(-0.11, -0.075, 0.22, 0.15); c.restore();
        c.fillStyle = '#ffe588';
        c.save(); c.translate(0.76, -1.18); c.rotate(-0.4); c.fillRect(-0.07, -0.055, 0.14, 0.11); c.restore();
        c.fillStyle = 'rgba(255,255,255,.9)'; star(c, 0.48, -1.46, 0.085, 4); c.fill();
      } },
    yozora:  { name: 'よぞら', r: 'SSR', base: '#34428a', light: '#6677c8', shade: '#1a2252', dark: true, desc: '三日月と星がワンポイントの夜空色。',
      over: (c) => {
        c.save(); c.translate(0.62, -1.32); c.rotate(-0.25);
        c.fillStyle = '#ffe999';
        c.beginPath(); c.arc(0, 0, 0.15, 0.35, Math.PI * 2 - 0.35);
        c.arc(0.07, -0.02, 0.125, Math.PI * 2 - 0.55, 0.55, true); c.closePath(); c.fill();
        c.restore();
        c.fillStyle = '#fff8d6';
        star(c, 0.36, -1.46, 0.065, 4); c.fill();
        star(c, 0.80, -1.10, 0.045, 4); c.fill();
      } },
    fubuki:  { name: 'さくらふぶき', r: 'SSR', ...plain('#ffc3d4'), desc: '桜の花がワンポイントの、はなやかなピンク。',
      over: (c) => {
        c.save(); c.translate(0.60, -1.32); c.rotate(0.2);
        c.fillStyle = '#ff86ad';
        for (let k = 0; k < 5; k++) {
          const a = k * (Math.PI * 2 / 5) - Math.PI / 2;
          c.beginPath(); c.ellipse(Math.cos(a) * 0.095, Math.sin(a) * 0.095, 0.085, 0.055, a, 0, 7); c.fill();
        }
        c.fillStyle = '#fff0b3'; c.beginPath(); c.arc(0, 0, 0.042, 0, 7); c.fill();
        c.restore();
        c.save(); c.translate(0.84, -1.08); c.rotate(0.7);
        c.fillStyle = 'rgba(255,134,173,.85)'; c.beginPath(); c.ellipse(0, 0, 0.065, 0.036, 0, 0, 7); c.fill();
        c.restore();
      } },
    shinju:  { name: 'しんじゅ', r: 'SSR', base: '#f5f2fa', light: '#ffffff', shade: '#cfc7dc', desc: 'やさしい光沢をまとった、真珠のつや。',
      over: (c) => {
        const g = c.createLinearGradient(-1.1, -1.7, 1.1, 0.1);
        g.addColorStop(0, 'rgba(255,185,220,.30)'); g.addColorStop(0.5, 'rgba(180,240,232,.26)'); g.addColorStop(1, 'rgba(195,185,255,.30)');
        c.fillStyle = g; c.fillRect(-2, -2.2, 4, 2.5);
        c.fillStyle = 'rgba(255,255,255,.92)';
        c.beginPath(); c.ellipse(-0.46, -1.38, 0.18, 0.085, -0.45, 0, 7); c.fill();
        star(c, -0.62, -1.24, 0.055, 4); c.fill();
      } },
    pudding: { name: 'プリン', r: 'SSR', ...plain('#ffe484'), desc: 'てっぺんにカラメルがとろ〜り、プリンもっちー。',
      over: (c) => {
        const g = c.createLinearGradient(0, -1.85, 0, -1.28);
        g.addColorStop(0, '#783b14'); g.addColorStop(1, '#a6571f');
        c.fillStyle = g;
        c.beginPath(); c.moveTo(-1.3, -1.9); c.lineTo(1.3, -1.9); c.lineTo(1.3, -1.42);
        c.bezierCurveTo(0.86, -1.26, 0.56, -1.52, 0.24, -1.38);
        c.bezierCurveTo(0.0, -1.28, -0.22, -1.50, -0.52, -1.36);
        c.bezierCurveTo(-0.82, -1.24, -1.04, -1.50, -1.3, -1.40);
        c.closePath(); c.fill();
        c.fillStyle = 'rgba(255,240,200,.42)';
        c.beginPath(); c.ellipse(-0.34, -1.58, 0.22, 0.065, -0.25, 0, 7); c.fill();
      } },
    panda:   { name: 'パンダ', r: 'SSR', base: '#fcfcfd', light: '#ffffff', shade: '#dce1ea', desc: 'たれ目のブチが愛らしいパンダ柄。',
      over: (c) => {
        c.fillStyle = '#5a5f6b';
        c.beginPath(); c.ellipse(-0.24, -1.02, 0.135, 0.11, -0.32, 0, 7); c.fill();
        c.beginPath(); c.ellipse(0.24, -1.02, 0.135, 0.11, 0.32, 0, 7); c.fill();
        c.fillStyle = '#3b3e47';
        c.beginPath(); c.ellipse(-1.12, -0.58, 0.34, 0.30, 0.25, 0, 7); c.fill();
        c.beginPath(); c.ellipse(1.12, -0.58, 0.34, 0.30, -0.25, 0, 7); c.fill();
      } },
    niji:    { name: 'にじいろ', r: 'UR', base: '#ffffff', light: '#ffffff', shade: '#e2e2ee', desc: 'やさしいパステルなないろのもっちー。',
      over: (c) => {
        const g = c.createLinearGradient(-1.2, -1.7, 1.2, -0.1);
        g.addColorStop(0, 'rgba(255,155,190,.82)'); g.addColorStop(0.25, 'rgba(255,214,140,.82)');
        g.addColorStop(0.5, 'rgba(165,236,185,.82)'); g.addColorStop(0.75, 'rgba(145,212,255,.82)');
        g.addColorStop(1, 'rgba(202,168,255,.82)');
        c.fillStyle = g; c.fillRect(-2, -2.2, 4, 2.5);
        c.fillStyle = 'rgba(255,255,255,.85)';
        c.beginPath(); c.ellipse(-0.42, -1.40, 0.22, 0.09, -0.35, 0, 7); c.fill();
      } },
    ginga:   { name: 'ぎんが', r: 'UR', base: '#2b1c5c', light: '#5a3fa8', shade: '#120a30', dark: true, desc: '小さな惑星がワンポイントの銀河色。',
      over: (c) => {
        const n = c.createRadialGradient(0.45, -1.25, 0.05, 0.45, -1.25, 0.85);
        n.addColorStop(0, 'rgba(255,140,210,.45)'); n.addColorStop(0.55, 'rgba(110,160,255,.25)'); n.addColorStop(1, 'rgba(90,140,255,0)');
        c.fillStyle = n; c.fillRect(-2, -2.2, 4, 2.5);
        c.save(); c.translate(0.60, -1.32); c.rotate(-0.35);
        c.fillStyle = '#ffd994'; c.beginPath(); c.arc(0, 0, 0.11, 0, 7); c.fill();
        c.strokeStyle = '#a8e6ff'; c.lineWidth = 0.032;
        c.beginPath(); c.ellipse(0, 0, 0.22, 0.06, 0, 0, 7); c.stroke();
        c.restore();
        c.fillStyle = '#ffffff';
        star(c, 0.34, -1.48, 0.055, 4); c.fill();
        star(c, 0.84, -1.12, 0.04, 4); c.fill();
      } },
    yumekawa: { name: 'ゆめかわ', r: 'UR', base: '#ffeef7', light: '#ffffff', shade: '#e0d5f5', desc: 'ゆめ色グラデに星がきらめくパステルカラー。',
      over: (c) => {
        const g = c.createLinearGradient(-1.1, -1.75, 1.1, 0.0);
        g.addColorStop(0, 'rgba(255,180,218,.68)'); g.addColorStop(0.52, 'rgba(214,190,255,.65)'); g.addColorStop(1, 'rgba(168,228,255,.68)');
        c.fillStyle = g; c.fillRect(-2, -2.2, 4, 2.5);
        c.fillStyle = '#fff9d6';
        star(c, 0.62, -1.34, 0.10, 4); c.fill();
        c.fillStyle = '#ffffff';
        star(c, 0.44, -1.46, 0.05, 4); c.fill();
      } },
    /* ---- 追加の色・柄（12種） ---- */
    milk:     { name: 'ミルク', r: 'SR', ...plain('#fff1d6'), desc: 'あまくてやさしい、ミルク色。' },
    momo:     { name: 'もも', r: 'SR', ...plain('#ffd3bd'), desc: 'みずみずしい、もも色のもっちー。' },
    lavender: { name: 'ラベンダー', r: 'SR', ...plain('#ddd0ff'), desc: 'ふんわりいい香りの、ラベンダー色。' },
    mint:     { name: 'ミント', r: 'SR', ...plain('#c2f0e2'), desc: 'すーっとさわやか、ミント色。' },
    kumori:   { name: 'くもり', r: 'SR', ...plain('#dde2ea'), desc: 'しずかなくもり空の、グレー。' },
    azuki:    { name: 'あずき', r: 'SR', ...plain('#cf9a9c'), desc: 'こしあんみたいな、あずき色。' },
    mizutama: { name: 'みずたま', r: 'SR', ...plain('#cfe5ff'), desc: '白い水玉もようの、ぽっぷなもっちー。',
      over: (c) => {
        c.fillStyle = 'rgba(255,255,255,.92)';
        [[-0.95, -1.12, 0.1], [0.98, -1.18, 0.09], [-0.3, -1.6, 0.08], [0.42, -1.6, 0.07], [-0.72, -0.42, 0.1], [0.78, -0.4, 0.1], [0, -0.26, 0.09], [-1.1, -0.75, 0.07], [1.12, -0.78, 0.07], [-0.38, -0.16, 0.06], [0.4, -0.14, 0.06]].forEach(([x, y, r]) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); });
      } },
    border:   { name: 'ボーダー', r: 'SR', base: '#fbfcff', light: '#ffffff', shade: '#d8dee9', desc: 'マリンな気分の、しましまボーダー。',
      over: (c) => {
        c.fillStyle = 'rgba(92,134,210,.78)';
        [-0.5, -0.3, -0.1].forEach((y) => { c.beginPath(); c.moveTo(-1.6, y - 0.05); c.quadraticCurveTo(0, y + 0.03, 1.6, y - 0.05); c.lineTo(1.6, y + 0.04); c.quadraticCurveTo(0, y + 0.12, -1.6, y + 0.04); c.closePath(); c.fill(); });
        c.beginPath(); c.moveTo(-1.6, -1.6); c.quadraticCurveTo(0, -1.52, 1.6, -1.6); c.lineTo(1.6, -1.51); c.quadraticCurveTo(0, -1.43, -1.6, -1.51); c.closePath(); c.fill();
      } },
    ichigo:   { name: 'いちご', r: 'SR', ...plain('#ff94a6'), desc: 'つぶつぶとヘタがかわいい、いちごのもっちー。',
      over: (c) => {
        c.fillStyle = 'rgba(255,240,170,.95)';
        [[-0.85, -1.05], [-0.95, -0.6], [-0.6, -0.3], [-0.2, -0.22], [0.25, -0.24], [0.62, -0.32], [0.95, -0.62], [0.88, -1.08], [-1.05, -0.85], [1.06, -0.86], [-0.45, -1.48], [0.5, -1.45]].forEach(([x, y]) => { c.beginPath(); c.ellipse(x, y, 0.028, 0.042, x * 0.4, 0, 7); c.fill(); });
        c.fillStyle = '#6cbf54';
        for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.55; c.save(); c.translate(0, -1.74); c.rotate(a + Math.PI / 2); c.beginPath(); c.moveTo(-0.09, 0); c.quadraticCurveTo(0, 0.36, 0.09, 0); c.closePath(); c.fill(); c.restore(); }
      } },
    yuuyake:  { name: 'ゆうやけ', r: 'SSR', base: '#ffc79a', light: '#fff3e0', shade: '#d9a0c0', desc: 'オレンジからむらさきへ。ゆうやけ空のグラデーション。',
      over: (c) => {
        const g = c.createLinearGradient(0, -1.75, 0, 0);
        g.addColorStop(0, 'rgba(255,214,120,.55)'); g.addColorStop(0.5, 'rgba(255,150,140,.5)'); g.addColorStop(1, 'rgba(170,130,220,.6)');
        c.fillStyle = g; c.fillRect(-2, -2, 4, 2.2);
        c.fillStyle = 'rgba(255,250,220,.85)'; c.beginPath(); c.arc(0.78, -1.22, 0.11, 0, 7); c.fill();
      } },
    heartgara: { name: 'ハートがら', r: 'SSR', ...plain('#fff0f6'), desc: 'すきがいっぱい、ハートもようのもっちー。',
      over: (c) => {
        const H = (x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(x, y + r * 0.9); c.bezierCurveTo(x - r * 1.25, y + r * 0.05, x - r * 0.95, y - r * 0.95, x, y - r * 0.38); c.bezierCurveTo(x + r * 0.95, y - r * 0.95, x + r * 1.25, y + r * 0.05, x, y + r * 0.9); c.closePath(); c.fill(); };
        [[-0.95, -1.12, 0.1, '#ff8fb0'], [0.98, -1.16, 0.09, '#ffb3c8'], [-0.36, -1.6, 0.075, '#ffb3c8'], [0.4, -1.58, 0.08, '#ff8fb0'], [-0.75, -0.42, 0.1, '#ffb3c8'], [0.78, -0.4, 0.1, '#ff8fb0'], [0, -0.24, 0.085, '#ff8fb0'], [-1.08, -0.72, 0.07, '#ff8fb0'], [1.1, -0.75, 0.07, '#ffb3c8']].forEach((a) => H(...a));
      } },
    hoseki:   { name: 'ほうせき', r: 'UR', base: '#bfe8ff', light: '#ffffff', shade: '#9fb8f0', desc: 'カットされた宝石みたいに、角度でかがやく。',
      over: (c, t) => {
        const tt = Number.isFinite(t) ? t : 0;
        c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 0.022;
        [[[-1.1, -0.4], [-0.6, -1.1], [0, -1.7]], [[1.1, -0.4], [0.6, -1.1], [0, -1.7]], [[-1.2, -0.9], [-0.7, -0.15]], [[1.2, -0.9], [0.7, -0.15]], [[-0.6, -1.1], [-0.95, -0.8]], [[0.6, -1.1], [0.95, -0.8]]].forEach((pts) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); });
        const g = c.createLinearGradient(-1.2, -1.7, 1.2, 0); const u = (tt * 0.35) % 1;
        g.addColorStop(Math.max(0, u - 0.15), 'rgba(255,255,255,0)'); g.addColorStop(u, 'rgba(255,255,255,.45)'); g.addColorStop(Math.min(1, u + 0.15), 'rgba(255,255,255,0)');
        c.fillStyle = g; c.fillRect(-2, -2, 4, 2.2);
        [[0.62, -1.38, 0.09, 0], [-0.82, -0.7, 0.07, 2], [0.9, -0.5, 0.06, 4]].forEach(([x, y, r, ph]) => { const a = Math.max(0, Math.sin(tt * 2.4 + ph)); c.fillStyle = `rgba(255,255,255,${0.3 + 0.7 * a})`; star(c, x, y, r * (0.6 + 0.4 * a), 4); c.fill(); });
        c.fillStyle = 'rgba(255,190,240,.28)'; c.beginPath(); c.moveTo(-1.1, -0.4); c.lineTo(-0.6, -1.1); c.lineTo(-0.95, -0.8); c.closePath(); c.fill();
        c.fillStyle = 'rgba(190,255,235,.28)'; c.beginPath(); c.moveTo(1.1, -0.4); c.lineTo(0.6, -1.1); c.lineTo(0.95, -0.8); c.closePath(); c.fill();
      } },
  };

  /* ---------------- 腕と手 ---------------- */
  /** 腕のかたまり（だ円）の中心と角度。z：上げ下げ（右手は＋で上がる）、x：前へ出す（マイナスで前） */
  function armOf(s, z, x, cr) {
    const up = clamp(s * z / 2.6, 0, 1);
    const ang = -(s * 0.35 + z * (1 - 0.18 * up)) * (cr < 0 ? -1 : 1) + s * Math.max(0, -(x || 0)) * 2.0;
    const px = s * SHOULDER * (0.93 + 0.13 * up) * cr, py = -(OFF - 0.1 + 0.08 * up), d = 0.17 + 0.03 * up;
    return { s, ang, d, x: px - Math.sin(ang) * d, y: py + Math.cos(ang) * d, px, py };
  }
  function handPos(z, x, s, cr) {
    const a = armOf(s, z || 0, x || 0, cr == null ? 1 : cr);
    return [a.px - Math.sin(a.ang) * (a.d + 0.15), a.py + Math.cos(a.ang) * (a.d + 0.15)];
  }

  /* ---------------- 描く係 ---------------- */
  const FW = 720, FH = 512;
  function create() {
    const face = document.createElement('canvas'); face.width = FW; face.height = FH;
    const fc = face.getContext('2d');
    // ぬり用のキャンバスは、描く先の大きさごとに持っておく（大きいもっちーと一覧の小さな絵を交互に描いても、作り直さない）
    const layers = new Map();
    function layerFor(w, h) {
      const k = w + 'x' + h;
      let L = layers.get(k);
      if (!L) {
        if (layers.size >= 4) layers.delete(layers.keys().next().value);
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        L = { cv, g: cv.getContext('2d') }; layers.set(k, L);
      }
      return L;
    }
    let faceKey = '';

    /** はじめから付いている「まゆげ」（どのもっちーにも。ほかのまゆを着けているときは描かない）。体の座標で描く。sad：かなしい顔では、ハの字にかたむける */
    function drawBrows(g, sad, dark) {
      const kx = FW / 1.5, ky = FH / 1.06;
      g.save(); g.translate(FW / 2, FH / 2); g.scale(kx, ky); g.translate(0, OFF + 0.2);
      [-1, 1].forEach((s) => {
        g.save(); g.translate(s * 0.225, -1.21); g.rotate(s * (sad ? 0.42 : 0.14));
        g.beginPath(); g.moveTo(-0.12, 0.02); g.quadraticCurveTo(-0.12, -0.055, -0.02, -0.055); g.quadraticCurveTo(0.11, -0.055, 0.125, 0.01); g.quadraticCurveTo(0.12, 0.05, 0.02, 0.045); g.quadraticCurveTo(-0.12, 0.06, -0.12, 0.02); g.closePath();
        g.fillStyle = dark ? '#f3ecfb' : '#46363a'; g.fill();
        if (!dark) { g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.ellipse(-0.03, -0.025, 0.04, 0.012, 0, 0, Math.PI * 2); g.fill(); }
        g.restore();
      });
      g.restore();
    }
    /** 顔（表情ごとに描いて、同じなら描き直さない） */
    function drawFace(expr, blink, INK, brow) {
      const key = expr + '|' + blink + '|' + INK + '|' + brow;
      if (key === faceKey) return;
      faceKey = key;
      const g = fc; g.clearRect(0, 0, FW, FH);
      const cx = FW / 2, cy = 236, dx = 104, ink = INK;
      g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = ink; g.fillStyle = ink; g.lineWidth = 11;
      const cheek = (a) => { g.fillStyle = `rgba(255,135,160,${a})`; [-1, 1].forEach((s) => { g.beginPath(); g.ellipse(cx + s * 172, cy + 74, 46, 27, 0, 0, Math.PI * 2); g.fill(); }); g.fillStyle = ink; };
      const eye = (x, y, rw, rh, star) => {
        g.fillStyle = ink; g.beginPath(); g.ellipse(x, y, rw, rh, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#fff';
        if (star) { starAt(x - rw * 0.25, y - rh * 0.25, rw * 0.55); g.beginPath(); g.arc(x + rw * 0.35, y + rh * 0.4, rw * 0.15, 0, 7); g.fill(); }
        else { g.beginPath(); g.arc(x - rw * 0.3, y - rh * 0.36, rw * 0.38, 0, 7); g.fill(); g.beginPath(); g.arc(x + rw * 0.3, y + rh * 0.34, rw * 0.15, 0, 7); g.fill(); }
        g.fillStyle = ink;
      };
      const starAt = (x, y, r) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.42 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); };
      const arcEye = (x, y, up) => { g.beginPath(); if (up) g.arc(x, y + 16, 28, Math.PI * 1.15, Math.PI * 1.85); else g.arc(x, y - 12, 27, Math.PI * 0.15, Math.PI * 0.85); g.stroke(); };
      const smile = (w, y0) => { g.beginPath(); g.arc(cx, cy + (y0 || 48), w || 22, Math.PI * 0.18, Math.PI * 0.82); g.stroke(); };
      const catMouth = () => { g.lineWidth = 9; g.beginPath(); g.arc(cx - 15, cy + 58, 15, Math.PI * 0.1, Math.PI * 0.9); g.stroke(); g.beginPath(); g.arc(cx + 15, cy + 58, 15, Math.PI * 0.1, Math.PI * 0.9); g.stroke(); g.lineWidth = 11; };
      const openMouth = (w, h) => { g.fillStyle = '#5b2733'; g.beginPath(); g.moveTo(cx - w, cy + 52); g.quadraticCurveTo(cx, cy + 52 + h * 2, cx + w, cy + 52); g.closePath(); g.fill(); g.fillStyle = '#ff8fa3'; g.beginPath(); g.ellipse(cx, cy + 52 + h * 0.9, w * 0.55, h * 0.4, 0, 0, 7); g.fill(); g.fillStyle = ink; };
      const oMouth = (r) => { g.fillStyle = '#5b2733'; g.beginPath(); g.ellipse(cx, cy + 66, r, r * 1.25, 0, 0, 7); g.fill(); g.fillStyle = ink; };
      const closed = () => { arcEye(cx - dx, cy, false); arcEye(cx + dx, cy, false); };
      const xEyes = () => { g.lineWidth = 12; g.beginPath(); g.moveTo(cx - dx - 26, cy - 22); g.lineTo(cx - dx + 18, cy); g.lineTo(cx - dx - 26, cy + 22); g.stroke();
        g.beginPath(); g.moveTo(cx + dx + 26, cy - 22); g.lineTo(cx + dx - 18, cy); g.lineTo(cx + dx + 26, cy + 22); g.stroke(); g.lineWidth = 11; };
      if (brow) drawBrows(g, expr === 'sad', INK !== '#2a2a33');
      switch (expr) {
        case 'happy': cheek(0.6); arcEye(cx - dx, cy, true); arcEye(cx + dx, cy, true); openMouth(32, 26); break;
        case 'surprise': cheek(0.4); if (blink) closed(); else { eye(cx - dx, cy - 4, 34, 46); eye(cx + dx, cy - 4, 34, 46); } oMouth(15); break;
        case 'sad': cheek(0.35);
          if (!brow) { g.lineWidth = 8; g.beginPath(); g.moveTo(cx - dx - 34, cy - 58); g.lineTo(cx - dx + 22, cy - 72); g.moveTo(cx + dx + 34, cy - 58); g.lineTo(cx + dx - 22, cy - 72); g.stroke(); g.lineWidth = 11; }
          if (blink) closed(); else { eye(cx - dx, cy + 4, 26, 30); eye(cx + dx, cy + 4, 26, 30); }
          g.beginPath(); g.arc(cx, cy + 92, 22, Math.PI * 1.2, Math.PI * 1.8); g.stroke();
          g.fillStyle = '#8fd0ff'; g.beginPath(); g.moveTo(cx + dx + 28, cy + 20); g.quadraticCurveTo(cx + dx + 44, cy + 52, cx + dx + 30, cy + 60); g.quadraticCurveTo(cx + dx + 14, cy + 52, cx + dx + 28, cy + 20); g.fill(); g.fillStyle = ink; break;
        case 'wink': cheek(0.55); if (blink) closed(); else eye(cx - dx, cy, 28, 36); arcEye(cx + dx, cy, true); smile(24); break;
        case 'shy': cheek(0.85); g.strokeStyle = 'rgba(230,90,120,.7)'; g.lineWidth = 6; [-1, 1].forEach((s) => { for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(cx + s * 172 - 24 + i * 18, cy + 86); g.lineTo(cx + s * 172 - 12 + i * 18, cy + 62); g.stroke(); } }); g.strokeStyle = ink; g.lineWidth = 11;
          g.beginPath(); g.moveTo(cx - dx - 24, cy - 20); g.lineTo(cx - dx + 16, cy); g.lineTo(cx - dx - 24, cy + 20); g.stroke();
          g.beginPath(); g.moveTo(cx + dx + 24, cy - 20); g.lineTo(cx + dx - 16, cy); g.lineTo(cx + dx + 24, cy + 20); g.stroke();
          g.lineWidth = 8; g.beginPath(); g.moveTo(cx - 22, cy + 62); g.quadraticCurveTo(cx - 11, cy + 52, cx, cy + 62); g.quadraticCurveTo(cx + 11, cy + 72, cx + 22, cy + 62); g.stroke(); g.lineWidth = 11; break;
        case 'sparkle': cheek(0.6); if (blink) closed(); else { eye(cx - dx, cy, 32, 40, true); eye(cx + dx, cy, 32, 40, true); } openMouth(26, 20); break;
        case 'sleep': cheek(0.45); closed(); g.fillStyle = '#5b2733'; g.beginPath(); g.ellipse(cx, cy + 62, 8, 9, 0, 0, 7); g.fill(); g.fillStyle = ink; break;
        // つままれ中：><の目・波の口・汗
        case 'wawa': cheek(0.5); xEyes();
          g.lineWidth = 8; g.beginPath(); g.moveTo(cx - 26, cy + 64); for (let i = 0; i <= 4; i++) g.lineTo(cx - 26 + i * 13, cy + 64 + (i % 2 ? -9 : 0)); g.stroke(); g.lineWidth = 11;
          g.fillStyle = '#8fd0ff'; g.beginPath(); g.moveTo(cx + dx + 70, cy - 70); g.quadraticCurveTo(cx + dx + 92, cy - 30, cx + dx + 74, cy - 18); g.quadraticCurveTo(cx + dx + 52, cy - 30, cx + dx + 70, cy - 70); g.fill(); g.fillStyle = ink; break;
        // 落とされて「ぐへっ」：><の目・開いた口から舌
        case 'guhe': cheek(0.6); xEyes();
          g.fillStyle = '#5b2733'; g.beginPath(); g.ellipse(cx, cy + 62, 34, 15, 0, 0, 7); g.fill();
          g.fillStyle = '#ff8fa3'; g.beginPath(); g.ellipse(cx + 12, cy + 72, 13, 11, 0.3, 0, 7); g.fill(); g.fillStyle = ink; break;
        default: cheek(0.5); if (blink) closed(); else { eye(cx - dx, cy, 28, 36); eye(cx + dx, cy, 28, 36); } catMouth();
      }
    }

    const path = (c, sh) => { c.beginPath(); if (sh.poly) { sh.poly.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); } else { const [x, y, rx, ry, rot] = sh.e; c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); } };

    /** 体・手・足をひとつのかたまりとして描く（縁取りは外側だけ。色と陰は別のキャンバスでまとめて塗るので、手足の付け根に境目が出ない） */
    function draw(ctx, p) {
      const col = COLORS[p.color] || COLORS.white;
      const cr = p.cr == null ? 1 : p.cr, sr = p.sr || 0, t = p.t || 0, dg = p.dangle || 0;
      const shapes = [];
      const ell = (x, y, rx, ry, rot) => shapes.push({ e: [x, y, rx, ry, rot || 0] });
      // 足：つままれているときは、ほんの少し下がってぶらぶら（体に深くめりこませたまま＝付け根を見せない）
      [-1, 1].forEach((s) => {
        const sw = Math.sin(t * 9 + s * 2) * dg;
        ell(s * FOOTX * cr * (1 - 0.1 * dg) + sw * 0.05, -0.11 + 0.07 * dg, 0.3, 0.15 + 0.01 * dg, sw * 0.25);
      });
      shapes.push({ poly: SIL });
      const arms = [armOf(-1, p.aL || 0, p.aLx || 0, cr), armOf(1, p.aR || 0, p.aRx || 0, cr)];
      arms.forEach((a) => ell(a.x, a.y, 0.175, 0.2, a.ang));
      // 輪郭（外側だけが見える）
      ctx.strokeStyle = col.dark ? 'rgba(20,20,50,.55)' : 'rgba(150,165,190,.6)'; ctx.lineWidth = 0.06; ctx.lineJoin = 'round';
      shapes.forEach((sh) => { path(ctx, sh); ctx.stroke(); });
      // 色と陰
      const cv = ctx.canvas, L = layerFor(cv.width, cv.height), layer = L.cv, lg = L.g;
      lg.setTransform(1, 0, 0, 1, 0, 0); lg.clearRect(0, 0, layer.width, layer.height);
      lg.setTransform(ctx.getTransform());
      const grad = lg.createRadialGradient(-0.38, -(OFF + 0.5), 0.05, 0, -OFF * 0.9, 1.9);
      grad.addColorStop(0, col.light); grad.addColorStop(0.5, mix(col.light, col.base, 0.6)); grad.addColorStop(0.78, col.base); grad.addColorStop(1, col.shade);
      lg.globalCompositeOperation = 'source-over'; lg.fillStyle = grad;
      shapes.forEach((sh) => { path(lg, sh); lg.fill(); });
      lg.globalCompositeOperation = 'source-atop';
      if (col.over) { lg.save(); try { col.over(lg, t); } catch (e) { /* 柄が描けなくても体は出す */ } lg.restore(); lg.globalCompositeOperation = 'source-atop'; }
      const shd = lg.createLinearGradient(0, 0.1, 0, -0.55); shd.addColorStop(0, 'rgba(120,130,160,.32)'); shd.addColorStop(0.3, 'rgba(120,130,160,.2)'); shd.addColorStop(1, 'rgba(120,130,160,0)');
      lg.fillStyle = shd; lg.fillRect(-2, -0.6, 4, 1.2);
      lg.globalCompositeOperation = 'source-over';
      // 体の前に上げた手は、うすい線で手の形を見せる（こちらを向いているときだけ。うしろ向きでは手は体の向こう側）
      if (cr > 0.2) { lg.save(); path(lg, { poly: SIL }); lg.clip();
      arms.forEach((a) => { if (a.s * a.ang < 0.9) return; lg.strokeStyle = col.dark ? 'rgba(20,20,50,.35)' : 'rgba(150,165,190,.35)'; lg.lineWidth = 0.03; lg.beginPath(); lg.ellipse(a.x, a.y, 0.175, 0.2, a.ang, 0, Math.PI * 2); lg.stroke(); });
      lg.restore(); }
      drawFace(p.expr || 'normal', !!p.blink, col.dark ? '#fbf8ff' : '#2a2a33', p.brow !== false);
      if (cr > 0.05) { lg.globalAlpha = clamp(cr * 2.5, 0, 1); const fw = 1.5 * (0.6 + 0.4 * cr); lg.drawImage(face, sr * 0.62 - fw / 2, -(OFF + 0.2) - 0.53, fw, 1.06); lg.globalAlpha = 1; }
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(layer, 0, 0); ctx.restore();
    }
    return { draw, face: drawFace };
  }

  /** 着ている物の目印（色と、場所ごとの装飾品。並び順に左右されない） */
  function lookKey(look) {
    const acc = (look && look.acc) || {};
    return ((look && look.color) || 'white') + '|' + Object.keys(acc).filter((k) => acc[k]).sort().map((k) => k + ':' + acc[k]).join(',');
  }

  root.MochiBody = { COLORS, create, lookKey, handPos, mix, star, SIL, OFF, TOP, SHOULDER, FOOTX };
})(typeof window !== 'undefined' ? window : globalThis);
