/**
 * 左右フリックの共通処理（タッチのみ）。
 * 縦のスクロールや、横にスクロールできる箱の中では反応しない。
 *   onSwipe(el, { move(dx), end(dir) })  dir: -1 = 左へ払った（次へ） / 1 = 右へ払った（前へ） / 0 = 取りやめ
 */
function scrollsX(t, stop) {
  for (let n = t; n && n !== stop; n = n.parentElement) {
    if (n.scrollWidth > n.clientWidth + 2) {
      const ox = getComputedStyle(n).overflowX;
      if (ox === 'auto' || ox === 'scroll') return true;
    }
  }
  return false;
}

export function onSwipe(el, opt) {
  let x0 = 0, y0 = 0, t0 = 0, mode = '', dx = 0;
  el.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) { mode = 'no'; return; }
    const t = e.target;
    if (t.closest('input, textarea, select, .sheet-backdrop, [data-noswipe]') || scrollsX(t, el)) { mode = 'no'; return; }
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now(); mode = ''; dx = 0;
  }, { passive: true });
  el.addEventListener('touchmove', (e) => {
    if (mode === 'no' || e.touches.length !== 1) return;
    const mx = e.touches[0].clientX - x0, my = e.touches[0].clientY - y0;
    if (!mode) {
      if (Math.abs(mx) < 10 && Math.abs(my) < 10) return;
      mode = Math.abs(mx) > Math.abs(my) * 1.3 ? 'x' : 'no';
    }
    if (mode === 'x') { dx = mx; if (opt.move) opt.move(dx); }
  }, { passive: true });
  const fin = () => {
    if (mode !== 'x') { mode = ''; return; }
    mode = '';
    const fast = Date.now() - t0 < 300 && Math.abs(dx) > 30;
    const dir = (Math.abs(dx) > 60 || fast) ? (dx < 0 ? -1 : 1) : 0;
    opt.end(dir);
  };
  el.addEventListener('touchend', fin);
  el.addEventListener('touchcancel', () => { if (mode === 'x') { mode = ''; opt.end(0); } else mode = ''; });
}
