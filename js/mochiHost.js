/**
 * mochiHost.js — お弁当アプリと「もっちーのへや・もちカジノ」をつなぐ、ただ1つの窓口
 *
 * ★いちばん大事なきまり：お弁当の注文を、遅くしない・止めない
 *   ・このファイルは app.js から「あとから」読み込む（import() ）。ここで何が起きても、お弁当の画面は動き続ける
 *   ・へや・カジノの画面（web/mochi/）は、へやを開いたときだけ iframe で読み込み、閉じたら iframe ごと消す
 *     （見た目の名前・変数がお弁当の画面とぶつからない。閉じれば電池も使わない）
 *   ・もちコインなどは、お弁当とは別のサーバー（gas-mochi・別のスプレッドシート）に保存する（config.js の MOCHI_API_URL）
 *   ・注文の通信（api.js）には一切さわらない。注文の分のコインは、画面が持っている注文の一覧から、あとでそろえる
 *
 * へや・カジノから見える窓口：window.MochiHost
 *   who()                 → { id, name, admin }（この端末を使っている人。管理者の端末は id='ADMIN'。全員リセットをしたあとは、うしろに _r＋日時）
 *   api(action, params)   → もっちー用サーバーへの通信（memberId はここで付ける）
 *   close(opt)            → へやを閉じる（opt.to === 'order' なら注文画面へ）
 *   saveLook(rec)         → 着せかえの絵（look-image.js で作ったもの）を受け取って、案内のもっちーに着せる
 * お弁当の画面から使うもの：
 *   MochiHost.available() → へやを使えるか（使えないときは入口を出さない）
 *   MochiHost.houseIcon() → へやの入口のアイコン（もっちーの顔の家。マイページの名前の横・吹き出しの ‹ › の左）
 *   MochiHost.openRoom(el)→ へやを開く（el の位置から広がる）
 *   data-mh="open" の付いたボタン → 押すとへやを開く
 *
 * 案内のもっちーの着せかえ（へやで選んだ色と装飾品）
 *   ・へやで着がえると、へやが look-image.js で装飾品の「止まった絵」を作って saveLook() に渡す → この端末に控えて、もっちーに着せる
 *   ・ほかの端末で着がえていたとき：起動してしばらくしてから、サーバーの着せかえと控えを比べ、違えば
 *     見えない小さな iframe（mochi/shared/look-render.html）で絵を作り直す（お弁当の画面には重い描き方を読み込まない）
 */
import { MOCHI_API_URL, KEYS } from './config.js';
import { VERSION } from './version.js';
import { state, onChange, member, isAdminDevice, local } from './store.js';
import { monthStart, monthEnd, shortName } from './util.js';
import { mochiEnabled, mochiPause, setMochiRoomButton, setMochiLook, applyCachedLook, mochiUserId, LOOK_VER } from './mochi.js';

const TIMEOUT_MS = 20000;
let goPage = null;

/* ---------- この端末を使っている人 ---------- */
function who() {
  if (isAdminDevice()) return { id: mochiUserId(), name: '管理者', admin: true };
  const m = member(state.me);
  return m ? { id: mochiUserId(), name: shortName(m.name), admin: false } : null;
}
/** 管理者の設定（全員）：'on' 使える／'nocasino' カジノだけ止める／'off' へやごと止める（古いGASなら 'on'） */
export function roomMode() { const v = state.settings && state.settings.mochiRoom; return v === 'off' || v === 'nocasino' ? v : 'on'; }
export const roomInstalled = () => !!MOCHI_API_URL;
export function roomAvailable() { return !!MOCHI_API_URL && mochiEnabled() && roomMode() !== 'off' && !!who(); }

/* ---------- もっちー用サーバーへの通信（お弁当の api.js とは別） ---------- */
async function call(action, params) {
  const ctl = new AbortController();
  const tm = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(MOCHI_API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, params }), signal: ctl.signal, redirect: 'follow' });
    const out = await res.json();
    if (!out || !out.ok) throw Object.assign(new Error((out && out.message) || '通信できませんでした。'), { code: (out && out.code) || 'SERVER', retry: out ? !!out.retry : true });
    return out.data;
  } catch (e) {
    if (e && e.code) throw e;
    throw Object.assign(new Error('通信できませんでした。'), { code: 'NET', retry: true });
  } finally { clearTimeout(tm); }
}

/** へやを開いている間は、開いたときの人の分（途中で全員リセットされても、前の分の送り残しが新しい記録に混ざらない） */
let roomWho = null;
const hostWho = () => (wrap && roomWho ? roomWho : who());
/** へや・カジノから呼ばれる通信。だれの分かは、ここで付ける（へや・カジノは自分で決めない） */
async function hostApi(action, params) {
  const w = hostWho();
  if (!w) throw Object.assign(new Error('この端末を使う人が決まっていません。'), { code: 'NOUSER', retry: false });
  if (action === 'load' && w.id === (who() || {}).id) {                       // 開いたときは、注文の分のコインをそろえてから
    const d = await syncOrders(true).catch(() => null);
    if (d && d.state) return d;
  }
  const data = await call(action, Object.assign({}, params || {}, { memberId: w.id }));
  if (data && data.state) saveCache(w.id, { coins: data.state.coins });
  return data;
}

/* ---------- コインの数と「注文の分をそろえた印」（この端末の控え） ---------- */
const cacheKey = (id) => KEYS.mochiRoom + id;
function readCache(id) { return local.load(cacheKey(id)) || {}; }
function saveCache(id, patch) { local.save(cacheKey(id), Object.assign(readCache(id), patch)); }

/* ---------- 注文の分のコインをそろえる ----------
 * 画面が持っている注文（先月1日〜来月末、取り消されていないもの、「今日は注文しない」は除く）を送る。
 * サーバーは注文IDごとに1回だけコインを付け、前に付けた注文が無くなっていれば（取り消し）戻す。何回送っても同じ結果。
 * 中身が前回と同じなら送らない。 */
let syncing = null, syncTimer = 0;
function orderList() {
  if (!state.snap || !state.day || !state.me || isAdminDevice()) return null;
  // 全員リセットをしたときは、その日より前の日の注文にはコインを付けない
  const rs = state.settings.mochiReset, rd = rs ? `20${rs.slice(0, 2)}-${rs.slice(2, 4)}-${rs.slice(4, 6)}` : '', m0 = monthStart(state.day, -1);
  const from = rd > m0 ? rd : m0, to = monthEnd(state.day, 1);
  const orders = state.orders.filter((o) => o.memberId === state.me && !o.isNone && o.date >= from && o.date <= to).map((o) => ({ id: o.id, date: o.date })).sort((a, b) => (a.id < b.id ? -1 : 1));
  return { from, to, orders, sig: from + '|' + to + '|' + orders.map((o) => o.id).join(',') };
}
const isNow = (w) => (who() || {}).id === w.id;   // 返事が届いたとき、まだ同じ人か
export function syncOrders(force) {
  if (syncing) return syncing;
  const w = who(), L = orderList();
  if (!MOCHI_API_URL || !w || !L) return Promise.resolve(null);
  if (!force && readCache(w.id).sig === L.sig) return Promise.resolve(null);
  syncing = call('syncOrders', { memberId: w.id, from: L.from, to: L.to, orders: L.orders })
    .then((d) => { saveCache(w.id, { coins: d.state.coins, sig: L.sig }); if (isNow(w)) { if (d.gained > 0) plusBadge(d.gained); ensureLook(d.state.look); } return d; })
    .finally(() => { syncing = null; if (!isNow(w)) scheduleSync(); });
  return syncing;
}
function scheduleSync() { clearTimeout(syncTimer); syncTimer = setTimeout(() => { if (roomAvailable()) syncOrders(false).catch(() => {}); }, 2500); }

/** 「＋10」の小さな印（もっちーのボタンのあたりから、ふわっと上がって消える） */
function plusBadge(n) {
  if (document.hidden) return;
  const nav = document.querySelector('#bottomNav [data-mochi-btn]') || document.getElementById('bottomNav');
  const r = nav ? nav.getBoundingClientRect() : { left: innerWidth - 80, top: innerHeight - 70, width: 60 };
  const el = document.createElement('div');
  el.className = 'mh-plus'; el.innerHTML = `<i></i>＋${n}`;
  el.style.left = Math.round(r.left + r.width / 2) + 'px'; el.style.top = Math.round(r.top - 6) + 'px';
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1700);
}

/* ---------- へやを開く・閉じる ---------- */
let wrap = null, origin = null, closing = false;
function originOf(el) {
  const r = el && el.getBoundingClientRect ? el.getBoundingClientRect() : null;
  return r && r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: innerWidth / 2, y: innerHeight * 0.6 };
}
function radius(o) { return Math.hypot(Math.max(o.x, innerWidth - o.x), Math.max(o.y, innerHeight - o.y)) + 20; }
function circle(o, r) { return `circle(${Math.round(r)}px at ${Math.round(o.x)}px ${Math.round(o.y)}px)`; }

export function openRoom(fromEl) {
  if (wrap || !roomAvailable()) return;
  origin = originOf(fromEl);
  roomWho = who();
  wrap = document.createElement('div');
  wrap.className = 'mh-room';
  wrap.innerHTML = `<div class="mh-wait"><i></i><span>へやに入っています…</span></div><iframe title="もっちーのへや" src="mochi/room/index.html?v=${encodeURIComponent(VERSION)}" allow="autoplay"></iframe>`;
  document.body.appendChild(wrap);
  document.documentElement.classList.add('mh-open');
  mochiPause(true);
  const ifr = wrap.querySelector('iframe');
  ifr.addEventListener('load', () => { if (wrap) wrap.classList.add('ready'); }, { once: true });
  try { history.pushState({ mochiRoom: 1 }, ''); } catch (e) { /* 戻るボタンで閉じられないだけ */ }
  try { wrap.animate([{ clipPath: circle(origin, 0) }, { clipPath: circle(origin, radius(origin)) }], { duration: 460, easing: 'cubic-bezier(.55,0,.8,.5)' }); } catch (e) { /* 動きなしで開く */ }
}

/** へやを閉じる。opt.to === 'order' なら注文画面へ。opt.fromHistory は「戻る」ボタンから */
export function closeRoom(opt) {
  if (!wrap || closing) return;
  opt = opt || {};
  closing = true;
  const el = wrap, o = origin || originOf(null);
  if (!opt.fromHistory && history.state && history.state.mochiRoom) { try { history.back(); } catch (e) { /* そのまま */ } }
  if (opt.to === 'order' && goPage) { try { goPage('order'); } catch (e) { /* そのまま */ } }
  const done = () => {
    el.remove(); wrap = null; closing = false;
    document.documentElement.classList.remove('mh-open');
    mochiPause(false);
    applyCachedLook();
  };
  try { const an = el.animate([{ clipPath: circle(o, radius(o)) }, { clipPath: circle(o, 0) }], { duration: 380, easing: 'cubic-bezier(.2,.6,.4,1)', fill: 'forwards' }); an.onfinish = done; }
  catch (e) { done(); }
}
window.addEventListener('popstate', () => { if (wrap) closeRoom({ fromHistory: true }); });

/* ---------- 管理者が、へや・カジノを止めた／再開した ----------
 * 画面の定期確認（45秒ごと）で新しい設定が届いたら動く。
 *  ・へやごと止まった：へやにいる人には案内を出して、注文画面にもどす
 *  ・カジノだけ止まった：カジノにいる人には案内を出して、へやにもどす
 * 結果の出ていない賭けのコインは返す。ガチャの途中なら結果まで進めて受け取る。止まっている間の注文の分のコインは、再開したときにそろう */
const NOTICE_MS = 2800;
let stopping = false, lastAvail = null;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function roomApi() { try { const f = wrap && wrap.querySelector('iframe'); return (f && f.contentWindow && f.contentWindow.MochiRoom) || null; } catch (e) { return null; } }
function notice(title, text) {
  const el = document.createElement('div');
  el.className = 'mh-notice'; el.setAttribute('role', 'alert');
  el.innerHTML = `<div class="mh-nbox">${HOUSE_SVG}<b></b><p></p></div>`;
  el.querySelector('b').textContent = title; el.querySelector('p').textContent = text;
  if (wrap) wrap.appendChild(el);
  return el;
}
const refundText = (n) => (n ? `かけていた${n}コインは返したよ。` : '');
function watchMode() {
  const av = roomAvailable();
  if (av !== lastAvail) { lastAvail = av; window.dispatchEvent(new CustomEvent('mochi:ready')); }   // 入口のアイコンを出す／消す
  if (!wrap || closing || stopping) return;
  if (!av) { stopRoom(); return; }
  if (roomWho && !isNow(roomWho)) { stopRoom('もっちーのへやが 新しくなったよ', 'コインと持ち物は、みんなはじめからになったよ。注文画面にもどるね。'); return; }
  const R = roomApi();
  if (R && R.setCasino && R.setCasino(roomMode() === 'on')) stopCasino(R);
}
async function stopRoom(title, text) {
  stopping = true;
  const el = notice(title || 'もっちーのへやは お休みになったよ', text || '注文画面にもどるね。コインと持ち物は、そのまま残っているよ。');
  const t0 = Date.now(), R = roomApi();
  try { const n = R && R.prepareClose ? await Promise.race([R.prepareClose(), wait(2500)]) : 0; if (n && !title) el.querySelector('p').textContent = refundText(n) + '注文画面にもどるね。'; } catch (e) { /* 閉じるほうを優先 */ }
  await wait(Math.max(0, NOTICE_MS - (Date.now() - t0)));
  stopping = false;
  closeRoom({ to: 'order' });
}
function stopCasino(R) {
  let n = 0; const el = notice('もちカジノは お休みになったよ', '');
  try { n = R.closeCasino(); } catch (e) { /* 次の確認でもう一度 */ }
  el.querySelector('p').textContent = refundText(n) + 'へやにもどるね。';
  setTimeout(() => el.remove(), NOTICE_MS);
}

/* ---------- へやの入口のアイコン（家がまるごともっちーの顔。小さくしても分かるように、顔を大きく） ---------- */
const HOUSE_SVG = '<svg viewBox="0 0 32 32" aria-hidden="true" class="mh-house-ic">'
  + '<path d="M5 13h22v13.5a3.5 3.5 0 0 1-3.5 3.5h-15A3.5 3.5 0 0 1 5 26.5z" fill="#fff" stroke="#7d8aa0" stroke-width="1.5"/>'
  + '<path d="M2.6 14.6 16 3l13.4 11.6" fill="none" stroke="#e0764a" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>'
  + '<path d="M6.5 13.8 16 5.7l9.5 8.1z" fill="#fff"/>'
  + '<circle cx="11.3" cy="19.4" r="1.8" fill="#2a2a33"/><circle cx="20.7" cy="19.4" r="1.8" fill="#2a2a33"/>'
  + '<ellipse cx="8.1" cy="22.3" rx="2.07" ry="1.3" fill="#ffb3c4"/><ellipse cx="23.9" cy="22.3" rx="2.07" ry="1.3" fill="#ffb3c4"/>'
  + '<path d="M14.7 21.6q1.3 1.3 2.6 0" fill="none" stroke="#2a2a33" stroke-width="1.1" stroke-linecap="round"/>'
  + '</svg>';
function houseIcon() { return HOUSE_SVG; }

/* ---------- 案内のもっちーの着せかえ ---------- */
/** へや（または見えない絵を作る係）から：rec = MochiLookImage.make(look) に src を足したもの */
function saveLook(rec) {
  const w = hostWho(); if (!w || !rec) return;
  const r = { id: w.id, ver: LOOK_VER, src: String(rec.src || ''), color: rec.color || 'white', url: rec.url || '', meta: rec.meta || null };
  try { local.save(KEYS.mochiLook, r); } catch (e) { /* 控えられなくても、今の画面では着せる */ }
  setMochiLook(r);
}
/** サーバーの着せかえ（look）と、この端末の控えが違えば作り直す */
let lookFrame = null, lookWant = null;
function ensureLook(lk) {
  const w = who(); if (!w || !lk || !window.MochiBody) return;
  const src = window.MochiBody.lookKey(lk);
  const rec = local.load(KEYS.mochiLook);
  if (rec && rec.id === w.id && rec.ver === LOOK_VER && rec.src === src) return;
  const hasAcc = Object.keys(lk.acc || {}).some((k) => lk.acc[k]);
  if (!hasAcc) { saveLook({ src, color: lk.color, url: '', meta: null }); return; }   // 色だけなら絵はいらない
  if (wrap) return;                              // へやを開いている間は、へやが絵を作って渡す
  lookWant = lk;
  if (lookFrame) return;                         // 作っている途中なら、終わってから lookWant の分を作る
  lookFrame = document.createElement('iframe');
  lookFrame.className = 'mh-look'; lookFrame.setAttribute('aria-hidden', 'true'); lookFrame.tabIndex = -1;
  lookFrame.src = `mochi/shared/look-render.html?v=${encodeURIComponent(VERSION)}`;
  const end = () => {
    if (!lookFrame) return;
    lookFrame.remove(); lookFrame = null;
    if (lookWant) { const next = lookWant; lookWant = null; ensureLook(next); }   // 待っている分があれば続けて
  };
  setTimeout(end, 15000);                      // 何かで止まっても、15秒で片づける
  lookFrame.addEventListener('load', () => setTimeout(end, 50), { once: true });
  document.body.appendChild(lookFrame);
}
/** 今この端末に控えてある着せかえの目印（へやが、渡し直すかどうかを決めるのに使う） */
function lookSrc() { const w = hostWho(), r = local.load(KEYS.mochiLook); return w && r && r.id === w.id && r.ver === LOOK_VER ? r.src : ''; }
/** 見えない絵を作る係（look-render.html）が、作る着せかえを聞きに来る */
function lookToRender() { const lk = lookWant; lookWant = null; return lk; }
/** 起動してしばらくしたら1回：ほかの端末で着がえていないか（お弁当の画面が落ち着いてから。失敗しても何もしない） */
function checkLookLater() {
  setTimeout(() => { if (roomAvailable() && !document.hidden && !wrap) loadLook(); }, 6000);
}
function loadLook() {
  const w = who(); if (!w) return;
  call('load', { memberId: w.id }).then((d) => { if (d && d.state && isNow(w)) { saveCache(w.id, { coins: d.state.coins }); ensureLook(d.state.look); } }).catch(() => {});
}
/** この端末を使う人が変わった・全員リセットされた：前の見た目をすぐ外して、その人の着せかえを取りに行く（待っている間は、控えがあればそれ、なければ白） */
let lastUser = null;
function watchUser() {
  const id = (who() || {}).id || '';
  if (id === lastUser) return;
  const first = lastUser === null; lastUser = id;
  dropOldCaches();
  if (first) return;
  lookWant = null; if (lookFrame) { lookFrame.remove(); lookFrame = null; }      // 前の人の絵を作っている途中なら、やめる
  applyCachedLook();
  if (id && roomAvailable() && !wrap) loadLook();
}
/** 全員リセットをしたあと、前の記録の控え（コインの数・送り残し）をこの端末から消す */
function dropOldCaches() {
  const rs = state.settings && state.settings.mochiReset; if (!rs) return;
  try { Object.keys(localStorage).forEach((k) => { if ((k.indexOf('mochi.v1.') === 0 || k.indexOf(KEYS.mochiRoom) === 0) && k.indexOf('_r' + rs) < 0) localStorage.removeItem(k); }); } catch (e) { /* 消せなくても使わないだけ */ }
}

/* ---------- はじめに1回 ---------- */
export function initMochiHost(opt) {
  goPage = (opt && opt.go) || null;
  window.MochiHost = { who: hostWho, api: hostApi, close: closeRoom, openRoom, available: roomAvailable, casinoOn: () => roomMode() === 'on', houseIcon, saveLook, lookSrc, lookToRender, version: VERSION };
  if (!MOCHI_API_URL) return;
  setMochiRoomButton({ html: HOUSE_SVG, label: 'もっちーのへやに入る', when: roomAvailable, run: () => openRoom(document.querySelector('#mochi canvas')) });
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-mh="open"]'); if (b) openRoom(b); });
  onChange(watchUser);                          // 先に、だれの分かをそろえる
  onChange(scheduleSync);
  onChange(watchMode);
  watchUser();
  scheduleSync();
  applyCachedLook();
  checkLookLater();
  window.dispatchEvent(new CustomEvent('mochi:ready'));
}
