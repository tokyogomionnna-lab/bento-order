/**
 * movingIndicator.js — 選択中の印（楕円）を、押した方向へグイーンと伸ばしてから縮めて移動させる。
 *  ・下のメニュー：app.js の renderNav から movePill(nav, 'nav') を呼ぶ
 *  ・タブ（.seg）：画面が描き直されるたびに自動で探して付ける（前の選択位置から動かす）
 * 選択中は従来どおり button.on で表す。印は .mv-ind という1つの要素で、ボタンの後ろに敷く。
 */
const lastIdx = new Map(); // タブごとの前回の選択位置（描き直しても続きから動かすため）
const FAST = '.22s cubic-bezier(.3,.7,.4,1)';   // 進む側の端（先に伸びる）
const SLOW = '.38s cubic-bezier(.5,0,.2,1)';    // 後ろ側の端（あとから縮んで追いつく）

function reduced() { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }

function items(cont) { return [...cont.querySelectorAll(':scope > button')]; }
/** 選択中のボタン（タブは .on、名前・お店の札は .sel） */
const isOn = (b) => b.classList.contains('on') || b.classList.contains('sel');
/** 印を付ける入れ物：タブ（.seg）と、新しい形の履歴の名前・お店の札・カレンダー／ランキングの切り替え */
const CONTS = '.seg, .ui-new #page-history .scroll-x.tight, .ui-new #page-history .fsw';

function boxOf(cont, btn) {
  const t = btn.querySelector('.nv-ic') || btn;
  const r = t.getBoundingClientRect(), c = cont.getBoundingClientRect();
  if (!c.width || !r.width) return null;
  // 横にスクロールする入れ物（名前の札など）では、スクロールした分も足す
  const x0 = r.left - c.left - cont.clientLeft + cont.scrollLeft;
  return {
    l: x0,
    r: cont.clientWidth - (x0 + r.width),
    t: r.top - c.top - cont.clientTop,
    h: r.height
  };
}

function setBox(ind, b) {
  ind.style.left = b.l + 'px'; ind.style.right = b.r + 'px';
  ind.style.top = b.t + 'px'; ind.style.height = b.h + 'px';
}

/** 印を今の選択位置へ。from に前の位置（番号）があれば、そこから伸び縮みしながら動かす */
function place(cont, from) {
  const list = items(cont);
  const idx = list.findIndex(isOn);
  let ind = cont.querySelector(':scope > .mv-ind');
  if (!ind) { ind = document.createElement('span'); ind.className = 'mv-ind'; ind.setAttribute('aria-hidden', 'true'); cont.prepend(ind); }
  if (idx < 0) { ind.style.opacity = '0'; cont.__idx = idx; return true; }
  const to = boxOf(cont, list[idx]);
  if (!to) return false; // まだ表示されていない（幅0）。表示されたら ResizeObserver で置き直す
  cont.classList.add('mv-ready');
  const fromBox = from != null && from >= 0 && from !== idx && list[from] ? boxOf(cont, list[from]) : null;
  const wasHidden = ind.style.opacity === '0';
  ind.style.opacity = '1';
  if (!fromBox || reduced() || wasHidden) {
    ind.style.transition = 'none';
    setBox(ind, to);
  } else {
    ind.style.transition = 'none';
    setBox(ind, fromBox);
    void ind.offsetWidth; // 前の位置を確定させてから動かす
    const right = idx > from;
    ind.style.transition = right ? `right ${FAST}, left ${SLOW} .06s` : `left ${FAST}, right ${SLOW} .06s`;
    setBox(ind, to);
  }
  cont.__idx = idx;
  return true;
}

/** 大きさが変わったとき（画面の回転・最初は隠れていた画面が表示されたとき）は、動かさずに置き直す */
function watchSize(cont, key) {
  if (cont.__ro || !window.ResizeObserver) return;
  cont.__w = cont.clientWidth;
  cont.__ro = new ResizeObserver(() => {
    // 描き直しで画面から外れた古い入れ物は、もう見ない（外れたときの幅0の知らせで、前回の位置を上書きしてしまわないように）
    if (!cont.isConnected) { cont.__ro.disconnect(); return; }
    // 監視を始めた直後の1回目など、幅が変わっていないときは何もしない（動いている途中の印を止めないように）
    if (cont.clientWidth === cont.__w) return;
    cont.__w = cont.clientWidth;
    if (place(cont, null)) { cont.__done = true; lastIdx.set(key, cont.__idx); }
  });
  cont.__ro.observe(cont);
}

/** 下のメニュー用（選択中のクラスを付け替えたあとに呼ぶ） */
export function movePill(cont, key) {
  const prev = cont.__idx != null ? cont.__idx : lastIdx.get(key);
  if (place(cont, prev)) lastIdx.set(key, cont.__idx);
  watchSize(cont, key);
}

function segKey(seg) {
  if (seg.dataset.mvKey) return seg.dataset.mvKey; // 入れ物ごとに記録を分けたいとき（履歴の個人別・店舗別の切り替えなど）
  const holder = seg.closest('.page, .sheet');
  const b = seg.querySelector(':scope > button');
  return (holder ? holder.id || holder.className : '') + ':' + (b ? (b.getAttribute('data-act') || b.getAttribute('data-pref') || '') : '');
}

/** 画面の中のタブ（.seg）を探して、選択位置が変わったものだけ動かす */
function scan() {
  document.querySelectorAll(CONTS).forEach((seg) => {
    const idx = items(seg).findIndex(isOn);
    if (seg.__done && seg.__idx === idx) return;
    const key = segKey(seg);
    const from = seg.__done ? seg.__idx : lastIdx.get(key);
    if (place(seg, from)) { seg.__done = true; lastIdx.set(key, seg.__idx); }
    watchSize(seg, key);
  });
}

let queued = false;
function queueScan() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; scan(); });
}

export function startMovingIndicators() {
  new MutationObserver(queueScan).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('click', () => setTimeout(queueScan, 0), true);
  queueScan();
}
