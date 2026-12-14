/**
 * themes.js — 配色テーマ（端末ごとに覚える）。マイページで選ぶ。
 * テーマの色は <html> の style に CSS変数として上書きする（style.css の色はすべてこの名前を使う）。
 */
import { KEYS } from './config.js';

const LIGHT = { faint: '#9aa3ae', warnWeak: '#fff3dc', dangerWeak: '#fdeaea', orangeWeak: '#fdf0e1', onOk: '#ffffff', hdrInk: '#ffffff' };
const DARK = { warnWeak: '#3a3020', dangerWeak: '#3e2224', orangeWeak: '#3a2a1c', onOk: '#0e1a12', dark: true };

/* c: bg 背景 / card 面 / soft 薄い面 / soft2 もう少し濃い面 / line 線 / line2 濃い線 / ink 文字 / sub 補足の文字 /
      pr 選択中・アクセント / pw その薄い色 / pd その濃い文字 / pl その線 / ok 決定 / ow 薄い緑 / od 濃い緑 / ol 緑の線 /
      em 強調（お金・未注文・休業）/ ei 濃い強調 / ew 薄い強調 / el 強調の線 / hd ヘッダー / hi ヘッダーの文字 /
      okBtn 「注文する」など大きな決定ボタンの色（省略時は ok。チェック済みなどの印は ok のまま）/ onOkBtn その文字の色
   並びは似た色どうし。はじめのテーマはミント×レモン（DEFAULT_THEME） */
export const DEFAULT_THEME = 'mint';
export const THEMES = [
  { id: 'mint', name: 'ミント×レモン', c: { bg: '#effaf6', card: '#ffffff', soft: '#f3fbf8', soft2: '#e0f3ec', line: '#d6efe6', line2: '#bfe4d6', ink: '#24413a', sub: '#62827a', pr: '#2bb39a', pw: '#dcf5ee', pd: '#16806c', pl: '#a6e3d4', ok: '#f2b01e', ow: '#fff4d6', od: '#8a6000', ol: '#f3d58a', onOk: '#3b2a00', em: '#ff6f4f', ei: '#d14f33', ew: '#ffe9e2', el: '#ffc4b5', hd: '#2bb39a', okBtn: '#f2bd4f', onOkBtn: '#3b2a00' } },
  { id: 'matcha', name: '抹茶', c: { bg: '#f2f5ec', card: '#ffffff', soft: '#f5f7f0', soft2: '#e6ecdc', line: '#e0e7d4', line2: '#cfd9be', ink: '#2b3324', sub: '#6c7561', pr: '#4e6e33', pw: '#e6eedb', pd: '#3a5524', pl: '#c4d4ad', ok: '#3f8f5e', ow: '#e0f0e6', od: '#2a6a43', ol: '#a8d1b6', em: '#c0532e', ei: '#9a3f20', ew: '#f8e4da', el: '#ecbfa9', hd: '#4e6e33' } },
  { id: 'ocean', name: 'オーシャン', c: { bg: '#eef7fb', card: '#ffffff', soft: '#f3f9fc', soft2: '#e0eff6', line: '#d5e9f1', line2: '#bedbe8', ink: '#12303d', sub: '#557684', pr: '#0f7fa8', pw: '#dff1f8', pd: '#0a5a78', pl: '#a8d6e8', ok: '#14a38b', ow: '#dcf3ee', od: '#0c7564', ol: '#9fdccf', em: '#e85d4a', ei: '#bf4331', ew: '#fde7e3', el: '#f5beb5', hd: '#0f7fa8' } },
  { id: 'standard', name: 'ブルー', c: { bg: '#f3f6fa', card: '#ffffff', soft: '#f5f7fa', soft2: '#e8ecf1', line: '#e2e7ee', line2: '#d9e1ee', ink: '#1f2633', sub: '#5f6773', pr: '#2f6bc9', pw: '#e7effb', pd: '#1f4f93', pl: '#c6d8f3', ok: '#2a9a5b', ow: '#e3f4ea', od: '#17663d', ol: '#9fd6b5', em: '#d6401f', ei: '#b2361a', ew: '#fdece6', el: '#f4c3b2', hd: '#2f6bc9' } },
  { id: 'navygold', name: 'ネイビー×ゴールド', c: { bg: '#eef1f6', card: '#ffffff', soft: '#f3f5f9', soft2: '#e3e8f2', line: '#dde2ec', line2: '#cdd4e2', ink: '#14213d', sub: '#5a6480', pr: '#14213d', pw: '#e3e8f2', pd: '#14213d', pl: '#b9c2d6', ok: '#1f7a5a', ow: '#dff0e8', od: '#145740', ol: '#a6d1bf', em: '#b8861d', ei: '#8c6512', ew: '#f8efdb', el: '#e8d39f', hd: '#14213d', hi: '#f3d37a' } },
  { id: 'natural', name: 'ナチュラル', c: { bg: '#f6f1e8', card: '#fffdf8', soft: '#f8f3ea', soft2: '#ece3d4', line: '#e8dfcf', line2: '#dccfb9', ink: '#3b3228', sub: '#7d705f', pr: '#6b5a45', pw: '#efe6d8', pd: '#4f4233', pl: '#d8c8b0', ok: '#5f8a4a', ow: '#e7f0de', od: '#3f6630', ol: '#b5cfa5', em: '#c4562f', ei: '#9f4122', ew: '#f8e6dc', el: '#ecc3ad', hd: '#6b5a45' } },
  { id: 'sakura', name: 'さくら', c: { bg: '#fdf3f5', card: '#ffffff', soft: '#fdf6f8', soft2: '#f7e6eb', line: '#f3dde3', line2: '#ebcbd4', ink: '#4a2f38', sub: '#8f6f7a', pr: '#e86a92', pw: '#fde3ea', pd: '#b8426a', pl: '#f5bccd', ok: '#4fae82', ow: '#e2f4ec', od: '#2f7d5a', ol: '#a8dbc3', em: '#e2445c', ei: '#b82e44', ew: '#fde4e8', el: '#f5b7c1', hd: '#e86a92' } },
  { id: 'carbon', name: 'カーボン', dark: true, c: { bg: '#1b1b1d', card: '#26272b', soft: '#2c2d32', soft2: '#34353b', line: '#35363b', line2: '#45464d', ink: '#f1f1f1', sub: '#a3a3a8', faint: '#7a7a80', pr: '#c6f36b', pw: '#33392a', pd: '#d9f99a', pl: '#56662f', ok: '#7fcf3a', ow: '#2a3820', od: '#b4ec7f', ol: '#4d6b2e', em: '#ff9f43', ei: '#ffbf80', ew: '#3a2c1e', el: '#6b4a26', hd: '#111113', hi: '#c6f36b', onPr: '#1b1b1d' } }
];

/* ---------- 自分の色（4色から、ほかの色を自動で作る） ---------- */
const hex2rgb = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h || '')); const n = m ? parseInt(m[1], 16) : 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const rgb2hex = (c) => '#' + c.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
/** a と b を t の割合で混ぜる（t=0 で a、t=1 で b） */
function mix(a, b, t) { const x = hex2rgb(a), y = hex2rgb(b); return rgb2hex(x.map((v, i) => v + (y[i] - v) * t)); }
function lum(h) { const c = hex2rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
/** その色の上に乗せる文字の色（明るい色なら濃い茶、暗い色なら白） */
const onColor = (h) => (lum(h) > 0.45 ? '#2b2416' : '#ffffff');
const isHex = (v) => /^#[0-9a-f]{6}$/i.test(String(v || ''));

/* 自分の色は3つまで（枠1〜3）。テーマ id は custom1〜custom3。
   保存の形：[{ pri, em, ok, bg, base }, null, …]（base＝もとにしたテーマの id）。
   1.21.0 の形（1つだけ・オブジェクト）は枠1として読む。テーマ id 'custom' も枠1として扱う */
export const CUSTOM_SLOTS = 3;
const okColors = (v) => v && ['pri', 'em', 'ok', 'bg'].every((k) => isHex(v[k]));
export function loadCustomSlots() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(KEYS.customColors) || 'null'); } catch (e) { /* なし */ }
  const arr = Array.isArray(raw) ? raw : [raw];
  return Array.from({ length: CUSTOM_SLOTS }, (_, i) => (okColors(arr[i]) ? arr[i] : null));
}
export function saveCustomSlot(i, v) {
  const all = loadCustomSlots();
  all[i] = { pri: v.pri, em: v.em, ok: v.ok, bg: v.bg, base: v.base || '' };
  try { localStorage.setItem(KEYS.customColors, JSON.stringify(all)); } catch (e) { /* 保存できなくても今は反映 */ }
}
/** テーマ id → 自分の色の枠（0〜2）。自分の色でなければ -1 */
export function customSlotOf(id) {
  if (id === 'custom') return 0;
  const m = /^custom([1-9])$/.exec(String(id || ''));
  return m && Number(m[1]) <= CUSTOM_SLOTS ? Number(m[1]) - 1 : -1;
}
/** そのテーマの4色（自分の色の見本・はじめの値に使う） */
export function fourColorsOf(id) {
  const c = themeOf(id).c;
  return { pri: c.pr, em: c.em, ok: c.okBtn || c.ok, bg: c.bg };
}
/** 4色（ヘッダー・メイン／強調色／決定ボタン／背景）からテーマを作る */
export function buildCustomTheme(v, slot = 0) {
  const { pri, em, ok, bg } = v;
  const dark = lum(bg) < 0.2;
  const W = '#ffffff', K = '#000000';
  const c = dark ? {
    bg, card: mix(bg, W, 0.07), soft: mix(bg, W, 0.1), soft2: mix(bg, W, 0.14), line: mix(bg, W, 0.15), line2: mix(bg, W, 0.24),
    ink: '#f1f1f1', sub: '#a7a7ad', faint: '#7c7c82',
    pr: pri, pw: mix(bg, pri, 0.22), pd: mix(pri, W, 0.35), pl: mix(bg, pri, 0.5),
    ok: '#6fcf7f', ow: mix(bg, '#6fcf7f', 0.2), od: '#a8e6b2', ol: mix(bg, '#6fcf7f', 0.5),
    em, ei: mix(em, W, 0.3), ew: mix(bg, em, 0.2), el: mix(bg, em, 0.5)
  } : {
    bg, card: '#ffffff', soft: mix(bg, W, 0.5), soft2: mix(bg, pri, 0.08), line: mix(bg, pri, 0.1), line2: mix(bg, pri, 0.2),
    ink: mix(pri, K, 0.78), sub: mix(mix(pri, K, 0.78), bg, 0.42),
    pr: pri, pw: mix(pri, W, 0.86), pd: mix(pri, K, 0.32), pl: mix(pri, W, 0.55),
    ok: '#2a9a5b', ow: '#e3f4ea', od: '#17663d', ol: '#9fd6b5',
    em, ei: mix(em, K, 0.2), ew: mix(em, W, 0.88), el: mix(em, W, 0.6)
  };
  Object.assign(c, { hd: pri, hi: onColor(pri), onPr: onColor(pri), okBtn: ok, onOkBtn: onColor(ok) });
  return { id: 'custom' + (slot + 1), name: '自分の色' + (slot + 1), dark, c };
}
/** マイページに並べるテーマ（自分の色は、作った枠だけ最後に足す） */
export function themeList() {
  return THEMES.concat(loadCustomSlots().map((v, i) => (v ? buildCustomTheme(v, i) : null)).filter(Boolean));
}

export function currentThemeId() {
  try {
    const v = JSON.parse(localStorage.getItem(KEYS.theme) || 'null');
    if (THEMES.some((t) => t.id === v)) return v;
    const k = customSlotOf(v);
    if (k >= 0 && loadCustomSlots()[k]) return 'custom' + (k + 1);
  } catch (e) { /* はじめのテーマ */ }
  return DEFAULT_THEME; // まだ選んでいない・なくしたテーマを選んでいた端末は、はじめのテーマ
}

export function themeOf(id) {
  const k = customSlotOf(id);
  if (k >= 0) { const v = loadCustomSlots()[k]; if (v) return buildCustomTheme(v, k); }
  return THEMES.find((t) => t.id === id) || THEMES.find((t) => t.id === DEFAULT_THEME);
}

/** テーマを画面に反映する */
export function applyTheme(id) {
  const t = themeOf(id || currentThemeId());
  const c = Object.assign({}, t.dark ? DARK : LIGHT, t.c);
  const v = {
    '--bg': c.bg, '--card': c.card, '--soft': c.soft, '--soft2': c.soft2, '--line': c.line, '--line2': c.line2,
    '--ink': c.ink, '--sub': c.sub, '--faint': c.faint || LIGHT.faint, '--none': c.sub,
    '--primary': c.pr, '--primary-weak': c.pw, '--pri-deep': c.pd, '--pri-line': c.pl, '--accent': c.pr, '--accent-weak': c.pw,
    '--ok': c.ok, '--ok-weak': c.ow, '--ok-deep': c.od, '--ok-line': c.ol, '--on-ok': c.onOk,
    '--ok-btn': c.okBtn || c.ok, '--on-ok-btn': c.onOkBtn || c.onOk,
    '--em': c.em, '--em-ink': c.ei, '--em-weak': c.ew, '--em-line': c.el, '--price': c.em, '--shopname': c.ink,
    '--warn-weak': c.warnWeak, '--danger-weak': c.dangerWeak, '--orange-weak': c.orangeWeak,
    '--hdr-bg': c.hd, '--hdr-ink': c.hi || c.hdrInk, '--on-pri': c.onPr || '#ffffff', '--primary-ink': c.onPr || '#ffffff'
  };
  const r = document.documentElement;
  Object.keys(v).forEach((k) => r.style.setProperty(k, v[k]));
  r.dataset.theme = t.id;
  r.classList.toggle('theme-dark', !!t.dark);
  r.style.colorScheme = t.dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', c.hd);
}

export function setTheme(id) {
  try { localStorage.setItem(KEYS.theme, JSON.stringify(id)); } catch (e) { /* 保存できなくても今は反映 */ }
  applyTheme(id);
}

/* ---------- デザイン（今の形／新しい形）。管理者が設定 › UI で全員分を決める（サーバーの設定）。
   端末にも覚えておき、開いた直後からその形で出す。<html> に ui-new を付けるだけ ---------- */
export function currentDesign() {
  try { return JSON.parse(localStorage.getItem(KEYS.design) || 'null') === 'new' ? 'new' : 'classic'; } catch (e) { return 'classic'; }
}
export function applyDesign(d) {
  document.documentElement.classList.toggle('ui-new', (d || currentDesign()) === 'new');
}
export function setDesign(d) {
  try { localStorage.setItem(KEYS.design, JSON.stringify(d)); } catch (e) { /* 保存できなくても今は反映 */ }
  applyDesign(d);
}
