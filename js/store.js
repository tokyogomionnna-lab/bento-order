/**
 * store.js — アプリの状態（サーバーから受け取ったデータ・端末の利用者・管理者トークン）
 */
import { KEYS } from './config.js';
import { noticeMatchesDate, weekday, menuLabel } from './util.js';
import { currentDesign, setDesign } from './themes.js';

const listeners = new Set();

export const state = {
  snap: null,       // サーバーから受け取ったそのままの形（端末に保存する）
  v: 0,
  day: '',
  appVersion: '',
  settings: { announcement: '', lineHeader: '', reservation: true, maintenance: false },
  members: [], shops: [], menus: [], notices: [], payments: [],
  locked: new Set(),
  orders: [],
  me: null,         // メンバーID か 'ADMIN'
  auth: null,       // { token, expires }
  maintenanceBypass: false  // メンテナンス中でも管理者として操作を続ける（このタブを開いている間だけ）
};

/* ---------- 端末への保存 ---------- */

function loadJSON(key) {
  try { const s = localStorage.getItem(key); return s ? JSON.parse(s) : null; } catch (e) { return null; }
}
function saveJSON(key, v) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* 容量不足などは無視 */ }
}
export function removeKey(key) {
  try { localStorage.removeItem(key); } catch (e) { /* 無視 */ }
}
export const local = { load: loadJSON, save: saveJSON, remove: removeKey };

export function loadLocalState() {
  state.me = loadJSON(KEYS.me);
  const auth = loadJSON(KEYS.auth) || safeSession(KEYS.auth);
  state.auth = auth && auth.expires > Date.now() ? auth : null;
  const snap = loadJSON(KEYS.snapshot);
  if (snap && snap.v) applySnapshot(snap, { silent: true, force: true });
}

function safeSession(key) {
  try { const s = sessionStorage.getItem(key); return s ? JSON.parse(s) : null; } catch (e) { return null; }
}

export function setMe(me) {
  state.me = me;
  if (me) saveJSON(KEYS.me, me); else removeKey(KEYS.me);
  emit();
}

/** longTerm: 管理者として登録した端末は端末に保存、一時的な解除はタブを閉じるまで */
export function setAuth(auth, longTerm) {
  state.auth = auth;
  removeKey(KEYS.auth);
  try { sessionStorage.removeItem(KEYS.auth); } catch (e) { /* 無視 */ }
  if (auth) {
    if (longTerm) saveJSON(KEYS.auth, auth);
    else { try { sessionStorage.setItem(KEYS.auth, JSON.stringify(auth)); } catch (e) { /* 無視 */ } }
  }
  emit();
}

export function token() {
  return state.auth && state.auth.expires > Date.now() ? state.auth.token : '';
}
export function isAdmin() { return !!token(); }
export function isAdminDevice() { return state.me === 'ADMIN'; }

/* ---------- スナップショットの反映 ---------- */

/** サーバーのデータを反映。古い版（通信の順序が前後したもの）は無視する */
export function applySnapshot(snap, opt) {
  const o = opt || {};
  if (!snap || !snap.v) return false;
  if (!o.force && state.snap && snap.v < state.v && snap.day === state.day) return false;
  state.snap = snap;
  state.v = snap.v;
  state.day = snap.day;
  state.appVersion = snap.appVersion;
  state.settings = snap.settings;
  if (!Array.isArray(state.settings.officeHolidays)) state.settings.officeHolidays = [];
  // 画面のデザイン（今の形／新しい形）は管理者が全員分を決める。この端末にも覚えて、次に開いたときすぐその形で出す
  const dz = state.settings.design;
  if ((dz === 'new' || dz === 'classic') && dz !== currentDesign()) setDesign(dz);
  state.holidays = snap.holidays || {}; // 日本の祝日 { 'yyyy-MM-dd': '名前' }
  state.members = snap.members.map((m) => ({ id: m[0], name: m[1], hidden: m[2] }));
  state.shops = snap.shops.map((s) => ({
    id: s[0], name: s[1], phone: s[2], noFried: s[3], ppo: s[4], hidden: s[5],
    riceDays: String(s[6] || '').split(',').map((x) => x.trim()).filter((x) => x !== '')
  }));
  state.menus = snap.menus.map((m) => ({ id: m[0], shopId: m[1], name: m[2], price: m[3], riceBase: m[4] }));
  state.notices = snap.notices.slice();
  state.locked = new Set(snap.locked);
  state.orders = snap.orders.map((a) => {
    const options = a[8] ? String(a[8]).split(',') : [];
    return {
      id: a[0], receipt: a[1], date: a[2], memberId: a[3], name: a[4], shopId: a[5], shopName: a[6],
      menu: a[7], options, label: menuLabel(a[7], options), price: a[9], operator: a[10], confirmed: a[11],
      isNone: a[5] === '_NONE'
    };
  });
  state.payments = snap.payments.map((p) => ({ ym: p[0], type: p[1], targetId: p[2], paid: p[3] }));
  saveJSON(KEYS.snapshot, snap);
  if (!o.silent) emit();
  return true;
}

export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } }); }
export function notify() { emit(); }

/* ---------- 参照用 ---------- */

export const member = (id) => state.members.find((m) => m.id === id) || null;
export const shop = (id) => state.shops.find((s) => s.id === id) || null;
export const menu = (id) => state.menus.find((m) => m.id === id) || null;
export const menusOf = (shopId) => state.menus.filter((m) => m.shopId === shopId);
export const visibleShops = () => state.shops.filter((s) => !s.hidden);
export const isLocked = (k) => state.locked.has(k);
export const ordersOn = (k) => state.orders.filter((o) => o.date === k);
export const ordersOf = (memberId) => state.orders.filter((o) => o.memberId === memberId);
export const hasOrder = (memberId, k) => state.orders.some((o) => o.memberId === memberId && o.date === k);

export function memberName(id) {
  if (id === 'ADMIN') return '管理者';
  const m = member(id);
  return m ? m.name : '';
}

export function isShopHoliday(shopId, k) {
  if (!shopId || shopId === '_NONE') return false;
  return state.notices.some((n) => n.shopId === shopId && noticeMatchesDate(n, k));
}

/** その日・その弁当でご飯変更ができる場合、変更後のオプション名（白ご飯/炊き込み）を返す */
export function riceOption(shopObj, menuObj, k) {
  if (!shopObj || !menuObj || !shopObj.riceDays.includes(String(weekday(k)))) return '';
  if (menuObj.riceBase === '炊き込み') return '白ご飯';
  if (menuObj.riceBase === '白') return '炊き込み';
  return '';
}

export function paymentPaid(ym, type, targetId) {
  const p = state.payments.find((x) => x.ym === ym && x.type === type && x.targetId === targetId);
  return p ? p.paid : false;
}

/* ---------- 発注一覧の確認チェック（締め切りまで端末に保存） ---------- */

export function loadChecks(k) {
  return loadJSON(KEYS.checksPrefix + k) || {};
}
export function saveChecks(k, map) {
  saveJSON(KEYS.checksPrefix + k, map);
}
export function cleanOldChecks(todayK) {
  try {
    const del = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.indexOf(KEYS.checksPrefix) === 0 && key.substring(KEYS.checksPrefix.length) < todayK) del.push(key);
    }
    del.forEach(removeKey);
  } catch (e) { /* 無視 */ }
}

/* ---------- 表示の切り替え（端末ごと） ---------- */

export function uiPref(name, fallback) {
  const v = loadJSON(KEYS[name]);
  return v || fallback;
}
export function setUiPref(name, value) {
  saveJSON(KEYS[name], value);
  emit();
}
