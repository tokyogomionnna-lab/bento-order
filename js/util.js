/**
 * util.js — 日付・文字列などの小さな関数（画面を持たない）
 */

export const WEEK = ['日', '月', '火', '水', '木', '金', '土'];

/** HTML に埋め込む文字列は必ずこれを通す */
export function esc(v) {
  return String(v === null || v === undefined ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const pad = (n) => String(n).padStart(2, '0');

export function dateKey(d) {
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

/** 端末の今日（日本時間前提） */
export function todayKey() {
  return dateKey(new Date());
}

export function parseKey(k) {
  const p = k.split('-').map(Number);
  return new Date(p[0], p[1] - 1, p[2]);
}

export function addDays(k, n) {
  const d = parseKey(k);
  return dateKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
}

/** 月をずらすときは必ず1日に固定する（31日などで月がずれる不具合を防ぐ） */
export function monthStart(k, offset) {
  const d = parseKey(k);
  return dateKey(new Date(d.getFullYear(), d.getMonth() + offset, 1));
}

export function monthEnd(k, offset) {
  const d = parseKey(k);
  return dateKey(new Date(d.getFullYear(), d.getMonth() + offset + 1, 0));
}

export function ymOf(k) { return k.substring(0, 7); }

export function weekday(k) { return parseKey(k).getDay(); }

/** 12/10(木) */
export function fmtMD(k) {
  const d = parseKey(k);
  return (d.getMonth() + 1) + '/' + d.getDate() + '(' + WEEK[d.getDay()] + ')';
}

/** 2026/12/10 (木) */
export function fmtFull(k) {
  return k.replace(/-/g, '/') + ' (' + WEEK[weekday(k)] + ')';
}

export function monthLabel(k) {
  return (parseKey(k).getMonth() + 1) + '月';
}

export function yen(n) {
  return Number(n || 0).toLocaleString('ja-JP') + '円';
}

/** 表示名（姓だけ。全角・半角スペースの前） */
export function shortName(name) {
  return String(name || '').split(/[\s　]+/)[0];
}

/** 受付ID（再送しても同じIDを使う） */
export function newRequestId() {
  if (window.crypto && crypto.randomUUID) return 'r' + crypto.randomUUID().replace(/-/g, '');
  return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 12);
}

/** 弁当名 + オプション（例: 唐揚げ弁当 (揚げ物抜き)） */
export function menuLabel(menu, options) {
  return menu + (options || []).map((o) => ' (' + o + ')').join('');
}

/* ---------- サーバーと同じ判定（画面での事前表示用。最終判定はサーバー） ---------- */

export function noticeMatchesDate(n, k) {
  const d = parseKey(k);
  const day = d.getDate();
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  if (n.type === 'weekly') return String(n.v1).split(',').map((s) => s.trim()).includes(String(d.getDay()));
  if (n.type === 'monthly') {
    return String(n.v1).split(',').map((s) => parseInt(s.trim(), 10)).filter((x) => !isNaN(x))
      .some((x) => (x > 0 && x === day) || (x < 0 && lastDay + x + 1 === day));
  }
  if (n.type === 'specific') return n.v1 === k;
  if (n.type === 'period') return k >= n.v1 && k <= n.v2;
  return false;
}

export function noticeLabel(n) {
  if (n.type === 'weekly') return '毎週 ' + String(n.v1).split(',').filter(Boolean).map((v) => WEEK[Number(v)]).join('・');
  if (n.type === 'monthly') return '毎月 ' + n.v1 + '日';
  if (n.type === 'specific') return n.v1.replace(/-/g, '/');
  return n.v1.replace(/-/g, '/') + '〜' + n.v2.replace(/-/g, '/');
}

export function debounce(fn, ms) {
  let t = null;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
