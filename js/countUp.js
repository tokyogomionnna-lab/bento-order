/**
 * countUp.js — 大きな合計金額のカウントアップ（新しい形だけ）
 *
 *  - アプリを開いてから、その画面（key）で初めて表示したときだけ 0 → 金額 へ回す（はやい：0.6秒）。
 *    前半は下の桁をばらつかせて「ドゥルドゥル」と回し、止まる直前は少しゆっくり。
 *  - 同じ画面・同じ表示対象（ctx：日付・月・人など）のまま金額が変わったとき（取消など）は、
 *    前の金額 → 新しい金額 へ短く動かす。
 *  - 表示対象を変えたとき（日付を変えた・月を変えた）は動かさない。
 *  - 0円のとき・端末の「動きを減らす」がオンのときは動かさない。
 *  覚えておくのはメモリの中だけ（アプリを開き直すと、また初回になる）。
 */
const seen = new Set();
const last = new Map(); // key → { ctx, v }
const FIRST_MS = 600;
const CHANGE_MS = 400;

function reduced() {
  return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}
const fmt = (n) => Math.round(n).toLocaleString('ja-JP');

/**
 * @param {HTMLElement} node 金額の文字が入っている要素（中身は「3,250円」の形）
 * @param {string} key 画面の名前（'summary'・'history:personal' など）
 * @param {string} ctx 表示対象（日付・月・人など）。変わったら動かさない
 * @param {number} value 金額
 */
export function countTotal(node, key, ctx, value) {
  const prev = last.get(key);
  last.set(key, { ctx, v: value });
  const first = !seen.has(key);
  seen.add(key);
  if (!node || !document.documentElement.classList.contains('ui-new') || reduced()) return;
  if (first) {
    if (value > 0) run(node, 0, value, FIRST_MS, true);
  } else if (prev && prev.ctx === ctx && prev.v !== value) {
    run(node, prev.v, value, CHANGE_MS, false);
  }
}

function run(node, from, to, dur, jitter) {
  const unit = (node.textContent.match(/[^\d,\s-]+$/) || [''])[0]; // 末尾の「円」
  const final = fmt(to) + unit;
  // 回っている途中で幅が変わらないように、最後の金額の幅を先に取っておく
  node.style.display = 'inline-block';
  node.style.fontVariantNumeric = 'tabular-nums';
  node.style.minWidth = node.getBoundingClientRect().width + 'px';
  node.style.textAlign = 'right';
  if (node._cu) cancelAnimationFrame(node._cu);
  const digits = String(Math.round(Math.max(Math.abs(to), 1))).length;
  const j = Math.pow(10, Math.max(0, digits - 3));
  let t0 = null;
  const step = (ts) => {
    if (!node.isConnected) return;
    if (t0 === null) t0 = ts;
    const p = Math.min(1, (ts - t0) / dur);
    const e = 1 - Math.pow(1 - p, 4); // はじめ速く、止まる直前はゆっくり
    let v = from + (to - from) * e;
    if (jitter && p < 0.75) v = Math.min(to, v + Math.random() * j);
    node.textContent = p >= 1 ? final : fmt(v) + unit;
    if (p < 1) node._cu = requestAnimationFrame(step);
    else { node._cu = 0; node.style.minWidth = ''; }
  };
  node.textContent = fmt(from) + unit;
  node._cu = requestAnimationFrame(step);
}
