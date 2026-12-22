/* closet-swipe.js — 着せかえのタブを左右にフリック */
/* ---- きせかえ：左右にフリックしてタブを移動 ---- */
function tabIntoView(smooth) {
  const t = $('tabs'), b = t && t.querySelector('.tab.on'); if (!b) return;
  const L = Math.max(0, b.offsetLeft - (t.clientWidth - b.offsetWidth) / 2);
  try { t.scrollTo({ left: L, behavior: smooth === false ? 'auto' : 'smooth' }); } catch (e) { t.scrollLeft = L; }
}
function goTab(dir) {
  const keys = TABS.map((t) => t[0]), j = keys.indexOf(S.tab) + dir;
  if (j < 0 || j >= keys.length) return;
  S.tab = keys[j]; SFX.tap(); renderCloset();
  const cg = $('cg'); cg.classList.remove('slideL', 'slideR'); void cg.offsetWidth; cg.classList.add(dir > 0 ? 'slideL' : 'slideR');
  tabIntoView();
}
$('tabs').addEventListener('click', () => setTimeout(tabIntoView, 0));
(() => {
  const el = $('rp-kise'); let x0 = null, y0 = 0, t0 = 0, onTabs = false;
  const down = (x, y, tg) => { x0 = x; y0 = y; t0 = Date.now(); onTabs = !!tg.closest('#tabs'); };
  const up = (x, y) => {
    if (x0 == null) return; const dx = x - x0, dy = y - y0; x0 = null;
    if (onTabs) return;                                   // タブの列そのものは、ふつうに横スクロール
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4 && Date.now() - t0 < 700) goTab(dx < 0 ? 1 : -1);
  };
  el.addEventListener('touchstart', (e) => { const p = e.touches[0]; down(p.clientX, p.clientY, e.target); }, { passive: true });
  el.addEventListener('touchend', (e) => { const p = e.changedTouches[0]; up(p.clientX, p.clientY); }, { passive: true });
  el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') down(e.clientX, e.clientY, e.target); });
  el.addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse') up(e.clientX, e.clientY); });
})();
