/**
 * pages/mypage.js — マイページ（ヘッダーの名前を押すと開く）。この端末の配色テーマを選ぶ。
 */
import { state, member, isAdminDevice } from '../store.js';
import { esc, shortName } from '../util.js';
import { icon } from '../icons.js';
import { toast, animate } from '../ui.js';
import { themeList, currentThemeId, setTheme, themeOf } from '../themes.js';

let el = null;

export const myPage = {
  id: 'mypage',
  init(root) {
    el = root;
    el.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-theme-id]');
      if (!b) return;
      const id = b.getAttribute('data-theme-id');
      if (id === currentThemeId()) return;
      setTheme(id);
      el.querySelectorAll('[data-theme-id]').forEach((x) => {
        const on = x.getAttribute('data-theme-id') === id;
        x.classList.toggle('on', on);
        x.setAttribute('aria-pressed', on);
      });
      const cur = el.querySelector('.theme-cur');
      if (cur) { cur.textContent = themeOf(id).name; animate(cur, 'pop'); }
      animate(b, 'pop');
      toast(`「${themeOf(id).name}」にしました`, 'ok');
    });
  },
  show() { render(); },
  refresh() {}
};

function swatch(t, on) {
  const c = t.c;
  return `<button type="button" class="theme-sw ${on ? 'on' : ''}" data-theme-id="${t.id}" aria-pressed="${on}">
    <span class="ts-prev" style="background:${c.bg};border-color:${c.line}">
      <span class="ts-hd" style="background:${c.hd}"></span>
      <span class="ts-row"><i style="background:${c.pr}"></i><i style="background:${c.ok}"></i><i style="background:${c.em}"></i></span>
      <span class="ts-card" style="background:${c.card};border-color:${c.line}"><b style="color:${c.em}">450円</b></span>
    </span>
    <span class="ts-nm">${on ? icon('check', 'sm') : ''}${esc(t.name)}</span></button>`;
}

function render() {
  const me = member(state.me);
  const who = isAdminDevice() ? '管理者' : me ? shortName(me.name) + ' さん' : '未登録';
  const cur = currentThemeId();
  el.innerHTML = `<div class="card my-head">
      <span class="my-av">${icon(isAdminDevice() ? 'key' : 'user')}</span>
      <div><div class="my-nm">${esc(who)}</div><div class="small muted">この端末を使っている人</div></div>
    </div>
    <div class="card">
      <div class="card-title">${icon('sparkle')}配色テーマ<span class="theme-cur-wrap">いま：<b class="theme-cur">${esc(themeOf(cur).name)}</b></span></div>
      <p class="small muted" style="margin-top:0">タップするとすぐに変わります。この端末だけに覚えます。</p>
      <div class="theme-grid">${themeList().map((t) => swatch(t, t.id === cur)).join('')}</div>
    </div>`;
}
