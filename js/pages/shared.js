/**
 * pages/shared.js — 複数の画面で使う表示部品
 */
import { esc, WEEK, parseKey, todayKey, monthStart } from '../util.js';
import { icon } from '../icons.js';

/** オプションの小さな札（揚げ物抜き・白ご飯・炊き込み） */
export function optTags(options) {
  return (options || []).map((o) => {
    if (o === '揚げ物抜き') return `<span class="opt fry">${icon('noFry', 'sm')}揚抜</span>`;
    if (o === '白ご飯') return `<span class="opt rice">${icon('rice', 'sm')}白ご飯</span>`;
    if (o === '炊き込み') return `<span class="opt rice">${icon('rice', 'sm')}炊き込み</span>`;
    return `<span class="opt">${esc(o)}</span>`;
  }).join('');
}

/**
 * 月のカレンダー。cell(k) が { cls, html, act } を返す（act があれば押せるボタンになる）
 */
export function calendarHtml(monthKey, cell) {
  const d0 = parseKey(monthKey);
  const y = d0.getFullYear(), mo = d0.getMonth();
  const first = new Date(y, mo, 1).getDay();
  const last = new Date(y, mo + 1, 0).getDate();
  const t = todayKey();
  let h = '<div class="cal">' + WEEK.map((w, i) => `<div class="h ${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}">${w}</div>`).join('');
  for (let i = 0; i < first; i++) h += '<div class="c blank"></div>';
  for (let d = 1; d <= last; d++) {
    const k = `${y}-${String(mo + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const c = cell(k) || {};
    const cls = 'c ' + (c.cls || '') + (k === t ? ' today' : '') + (c.act ? ' btn-cell' : '');
    if (c.act) h += `<button type="button" class="${cls}" ${c.act}><span class="d">${d}</span>${c.html || ''}</button>`;
    else h += `<div class="${cls}"><span class="d">${d}</span>${c.html || ''}</div>`;
  }
  return h + '</div>';
}

/** 前月・今月・翌月の切り替え（idx: 0,1,2） */
export function monthSeg(act, idx) {
  const t = todayKey();
  return `<div class="seg sm">${[0, 1, 2].map((i) => {
    const m = parseKey(monthStart(t, i - 1)).getMonth() + 1;
    return `<button type="button" class="${i === idx ? 'on' : ''}" data-act="${act}" data-i="${i}">${i === 0 ? icon('chevronLeft', 'sm') : ''}${m}月${i === 2 ? icon('chevronRight', 'sm') : ''}</button>`;
  }).join('')}</div>`;
}

export function monthKeyOfIdx(idx) {
  return monthStart(todayKey(), idx - 1);
}
