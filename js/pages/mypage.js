/**
 * pages/mypage.js — マイページ（ヘッダーの名前を押すと開く）。この端末の配色テーマ、アプリの共有（QRコード・URL）。
 *   名前の横のアイコン：もっちーのへやを使える設置なら「家の中のもっちー」（押すとへやへ。mochiHost.js）。使えなければ人の形
 *   もっちーの表示は下のメニューの「もっちー」、つまんだときの位置は管理者の設定（全員共通）
 */
import { state, member, isAdminDevice } from '../store.js';
import { esc, shortName } from '../util.js';
import { icon } from '../icons.js';
import { toast, animate } from '../ui.js';
import { themeList, currentThemeId, setTheme, themeOf } from '../themes.js';
import { shareCardHtml, copyUrl } from './share.js';

let el = null;

export const myPage = {
  id: 'mypage',
  init(root) {
    el = root;
    el.addEventListener('click', (ev) => {
      if (ev.target.closest('[data-act="copyUrl"]')) { copyUrl(el); return; }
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
    // へやの入口のアイコンは、へやの部品（mochiHost.js）があとから読み込まれたら出す
    window.addEventListener('mochi:ready', () => { const av = el && el.querySelector('.my-av'); if (av) av.outerHTML = avatar(); });
  },
  show() { render(); },
  refresh() {}
};

/** 名前の横のアイコン。へやを使えるなら、押すとへやに入る「家の中のもっちー」 */
function avatar() {
  let H = null;
  try { H = window.MochiHost && window.MochiHost.available && window.MochiHost.available() ? window.MochiHost : null; } catch (e) { H = null; }
  if (H) return `<button type="button" class="my-av mh-house" data-mh="open" aria-label="もっちーのへやに入る">${H.houseIcon()}</button>`;
  return `<span class="my-av">${icon(isAdminDevice() ? 'key' : 'user')}</span>`;
}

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
      ${avatar()}
      <div><div class="my-nm">${esc(who)}</div><div class="small muted">この端末を使っている人</div></div>
    </div>
    <div class="card">
      <div class="card-title">${icon('sparkle')}配色テーマ<span class="theme-cur-wrap">いま：<b class="theme-cur">${esc(themeOf(cur).name)}</b></span></div>
      <p class="small muted" style="margin-top:0">タップするとすぐに変わります。この端末だけに覚えます。</p>
      <div class="theme-grid">${themeList().map((t) => swatch(t, t.id === cur)).join('')}</div>
    </div>
    ${shareCardHtml()}`;
}
