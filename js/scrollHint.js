/**
 * scrollHint.js — スクロールしないと見えない続きがあるとき、枠の下をうっすらぼかして下向きの矢印を跳ねさせる。
 *  ・一番下までスクロールすると消える。矢印をタップすると少し下へスクロールする
 *  ・案内は枠（スクロールする要素）の「中」には入れず、枠の親に重ねて置く。
 *    中に sticky で入れると、iPhone（Safari）はその位置までスクロールできる長さに含めてしまい、
 *    押すたびに下に空白が増えるため
 *  ・設定・使い方などの画面は、画面（.page）そのものが枠になる（body.pane）
 *  ・上にもスクロールできるときは、枠の上に上向きの矢印（押すと少し上へ）
 */
const BOXES = '.sl-scroll, .page-scroll, .sheet-body, .nb-list, body.pane main > .page';
const H = 54; // 案内の高さ（ぼかしの範囲）
const hints = new Set();

function makeHint(box, up) {
  const h = document.createElement('div');
  h.className = 'scroll-hint off' + (up ? ' up' : '');
  h.setAttribute('aria-hidden', 'true');
  h.innerHTML = `<span class="sh-arrow" role="button" aria-label="${up ? '上へ' : '下へ'}スクロール"><i></i><i></i></span>`;
  if (box.matches('.sheet-body, .nb-list')) h.classList.add('on-card');
  h.__box = box;
  h.addEventListener('click', (ev) => {
    if (!ev.target.closest('.sh-arrow')) return;
    const max = box.scrollHeight - box.clientHeight;
    const top = up ? Math.max(0, box.scrollTop - box.clientHeight * 0.7) : Math.min(max, box.scrollTop + box.clientHeight * 0.7); // 端を越えない
    box.scrollTo({ top, behavior: 'smooth' });
  });
  return h;
}

function update(box) {
  const h = box.__hint, u = box.__hintUp;
  if (!h) return;
  const p = h.parentNode;
  const visible = box.isConnected && box.matches(BOXES) && box.clientHeight > 60;
  const long = visible && box.scrollHeight - box.clientHeight > 8;
  const show = long && box.scrollTop + box.clientHeight < box.scrollHeight - 6;
  const showUp = long && box.scrollTop > 6;
  if (visible && p) {
    // 枠の下端（上向きは上端）に合わせて親の中に重ねる
    const b = box.getBoundingClientRect(), r = p.getBoundingClientRect();
    [h, u].forEach((x) => { if (!x) return; x.style.left = (b.left - r.left - p.clientLeft) + 'px'; x.style.width = b.width + 'px'; });
    h.style.top = (b.bottom - r.top - p.clientTop - H) + 'px';
    // 上の案内は、枠の上に固定されているもの（設定のタブなど）の下に出す
    let off = 0;
    for (const c of box.children) { if (getComputedStyle(c).position === 'sticky') off += c.offsetHeight; } // 重なって固定されるもの（タブの下のタブ）も足す
    // 中の方で固定される見出し（.sticky-in。注文画面の「まずはお店を選んでください」など）が上に貼り付いているときは、その下に出す
    box.querySelectorAll('.sticky-in').forEach((x) => { const xr = x.getBoundingClientRect(); if (xr.height && xr.top <= b.top + 2) off = Math.max(off, xr.bottom - b.top); });
    if (u) u.style.top = (b.top - r.top - p.clientTop + off) + 'px';
  }
  h.classList.toggle('off', !show);
  if (u) u.classList.toggle('off', !showUp);
}

function attach(box) {
  const p = box.parentElement;
  if (!p) return;
  let h = box.__hint;
  if (!h) { h = box.__hint = makeHint(box); hints.add(h); box.__hintUp = makeHint(box, true); hints.add(box.__hintUp); }
  if (h.parentNode !== p) {
    if (getComputedStyle(p).position === 'static') p.style.position = 'relative';
    p.appendChild(h);
    p.appendChild(box.__hintUp);
  }
  if (!box.__shBound) {
    box.__shBound = true;
    box.addEventListener('scroll', () => update(box), { passive: true });
    if (window.ResizeObserver) new ResizeObserver(() => update(box)).observe(box);
  }
  update(box);
}

function scan() {
  // 消えた枠の案内は片づけ、残っている枠は位置と表示を合わせ直す
  hints.forEach((h) => {
    if (!h.__box.isConnected) { h.remove(); hints.delete(h); return; }
    update(h.__box);
  });
  document.querySelectorAll(BOXES).forEach(attach);
}

let queued = false;
function queue() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; scan(); });
}

export function startScrollHints() {
  window.addEventListener('resize', queue);
  new MutationObserver(queue).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] });
  setTimeout(queue, 600);
  queue();
}
