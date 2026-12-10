/**
 * pages/admin.js — 設定（管理者）: お知らせ / 情報修正 / システム
 */
import { state, shop, menusOf, setAuth, isAdminDevice } from '../store.js';
import { write, read } from '../api.js';
import { esc, todayKey, WEEK, noticeLabel, noticeMatchesDate, fmtMD, shortName, yen } from '../util.js';
import { icon } from '../icons.js';
import { confirmBox, alertBox, withBusy, retryProgress, showError, toast } from '../ui.js';
import { ensureAdmin } from '../guard.js';

let el = null;
let tab = 'notice';
let lockTimer = null;
let holdingLock = false;
let announceDraft = null;   // 入力中のお知らせ（null のときは保存済みの値を表示）
let lineDraft = null;
let menuShopId = '';
const nf = blankNotice();
const mf = { id: '', name: '', hidden: false };
const sf = { id: '', name: '', phone: '', noFried: false, ppo: false, hidden: false, riceDays: [] };
const nmf = { id: '', name: '', price: '', riceBase: '' };

function blankNotice() { return { id: '', type: 'weekly', days: [], monthly: '', specific: '', start: '', end: '', shopId: '', text: '' }; }

export const adminPage = {
  id: 'admin',
  init(root) {
    el = root;
    el.addEventListener('click', onClick);
    el.addEventListener('input', onInput);
    el.addEventListener('change', onInput);
  },
  async show() {
    if (!await ensureAdmin()) return false;
    await switchTab(tab === 'notice' ? 'notice' : tab, true);
    return true;
  },
  hide() { releaseLock(); },
  refresh() { refreshLists(); },
  /** 画面を離れたとき（安全のため情報修正・システムは抜ける）。抜けた場合 true */
  autoLogout() {
    const wasEditing = tab === 'edit' || tab === 'system';
    releaseLock();
    if (wasEditing) tab = 'notice';
    return wasEditing;
  }
};

/* ---------- 情報修正の排他ロック ---------- */

async function acquireLock() {
  try {
    const d = await read('editLock', { mode: 'acquire' });
    if (!d.acquired) return false;
    holdingLock = true;
    clearInterval(lockTimer);
    lockTimer = setInterval(() => { read('editLock', { mode: 'acquire' }).catch(() => {}); }, 15000);
    return true;
  } catch (e) {
    await showError(e);
    return false;
  }
}

function releaseLock() {
  clearInterval(lockTimer);
  lockTimer = null;
  if (holdingLock) { holdingLock = false; read('editLock', { mode: 'release' }).catch(() => {}); }
}

async function switchTab(t, force) {
  if (t === tab && !force) return;
  if (t === 'edit' || t === 'system') {
    if (!await ensureAdmin()) return;
    if (!holdingLock) {
      const r = await withBusy('入室状況を確認中...', () => acquireLock());
      if (!r.data) { if (!r.err) await alertBox('現在、他の管理者が情報修正を行っています。しばらくしてからお試しください。', { icon: 'lock' }); tab = 'notice'; render(); return; }
    }
  } else releaseLock();
  tab = t;
  render();
}

/* ---------- 描画 ---------- */

function render() {
  if (!el || !state.snap) return;
  let h = `<div class="seg">
      <button type="button" class="${tab === 'notice' ? 'on' : ''}" data-act="tab" data-t="notice">${icon('megaphone', 'sm')}お知らせ</button>
      <button type="button" class="${tab === 'edit' ? 'on' : ''}" data-act="tab" data-t="edit">${icon('edit', 'sm')}情報修正</button>
      <button type="button" class="${tab === 'system' ? 'on' : ''}" data-act="tab" data-t="system">${icon('sliders', 'sm')}システム</button>
    </div>`;
  if (tab === 'notice') h += renderNoticeTab();
  else if (tab === 'edit') h += renderEditTab();
  else h += renderSystemTab();
  el.innerHTML = h;
  refreshLists();
}

function refreshLists() {
  if (!el || !state.snap) return;
  const set = (id, html) => { const x = el.querySelector('#' + id); if (x) x.innerHTML = html; };
  if (tab === 'notice') {
    set('admNoticeList', noticeListHtml());
    const sel = el.querySelector('#nfShop');
    if (sel) sel.innerHTML = shopOptions(nf.shopId);
    if (announceDraft === null) { const ta = el.querySelector('#annText'); if (ta) ta.value = state.settings.announcement || ''; }
  } else if (tab === 'edit') {
    set('admMemberList', memberListHtml());
    set('admShopList', shopListHtml());
    set('admMenuShops', menuShopPills());
    set('admMenuList', menuListHtml());
  } else if (tab === 'system') {
    const r = el.querySelector('#sysRes'); if (r) r.checked = state.settings.reservation;
    const m = el.querySelector('#sysMaint'); if (m) m.checked = state.settings.maintenance;
    if (lineDraft === null) { const l = el.querySelector('#lineText'); if (l) l.value = state.settings.lineHeader || ''; }
  }
}

/* お知らせ */

function shopOptions(selected) {
  return `<option value="">（休み設定なし・お知らせのみ）</option>` + state.shops.map((s) =>
    `<option value="${esc(s.id)}" ${s.id === selected ? 'selected' : ''}>${esc(s.name)} を休みにする</option>`).join('');
}

function noticeListHtml() {
  if (!state.notices.length) return '<li><span class="faint">なし</span></li>';
  return state.notices.map((n) => {
    const s = n.shopId ? shop(n.shopId) : null;
    return `<li><div class="grow"><span class="tag-mini blue">${esc(noticeLabel(n))}</span>${n.shopId ? `<span class="tag-mini hol">${esc(s ? s.name : '削除された店')} 休</span>` : ''}
        <div style="font-weight:700;margin-top:3px" class="pre">${esc(n.text)}</div></div>
        <div class="acts"><button type="button" class="btn sm outline" data-act="nEdit" data-id="${esc(n.id)}">修正</button>
        <button type="button" class="btn sm outline-danger" data-act="nDel" data-id="${esc(n.id)}">削除</button></div></li>`;
  }).join('');
}

function renderNoticeTab() {
  const types = [['weekly', '毎週'], ['monthly', '毎月'], ['specific', '特定日'], ['period', '期間']];
  return `<div class="card"><div class="card-title">${icon('megaphone')}トップのお知らせ</div>
      <div class="form"><textarea id="annText" rows="3" data-f="announce">${esc(announceDraft !== null ? announceDraft : state.settings.announcement)}</textarea>
      <button type="button" class="btn primary" data-act="saveAnnounce">${icon('save')}更新する</button></div></div>
    <div class="card"><div class="card-title">${icon('calendar')}スケジュール（定期のお知らせ・店の休み）</div>
      <ul class="list admin-list" id="admNoticeList"></ul>
      <div class="form" style="background:#faf8f5;border-radius:12px;padding:12px">
        ${nf.id ? `<div class="editing-banner">${icon('edit', 'sm')}修正中です</div>` : ''}
        <div class="seg sm" style="margin:0">${types.map(([v, l]) => `<button type="button" class="${nf.type === v ? 'on' : ''}" data-act="nType" data-v="${v}">${l}</button>`).join('')}</div>
        ${nf.type === 'weekly' ? `<div class="wd-group">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<label><input type="checkbox" data-f="nDay" value="${d}" ${nf.days.includes(String(d)) ? 'checked' : ''}>${WEEK[d]}</label>`).join('')}</div>` : ''}
        ${nf.type === 'monthly' ? `<div class="field"><input type="text" data-f="nMonthly" value="${esc(nf.monthly)}" placeholder="例: 1, 15, -1"><div class="small muted">-1 で末日、-2 で末日の前日</div></div>` : ''}
        ${nf.type === 'specific' ? `<input type="date" data-f="nSpecific" value="${esc(nf.specific)}">` : ''}
        ${nf.type === 'period' ? `<div class="row"><input type="date" data-f="nStart" value="${esc(nf.start)}"><span>〜</span><input type="date" data-f="nEnd" value="${esc(nf.end)}"></div>` : ''}
        <div class="field"><label>店の休み設定（任意）</label><select id="nfShop" data-f="nShop">${shopOptions(nf.shopId)}</select>
          <div class="small muted">店を選ぶと、該当日はその店の注文が止まります</div></div>
        <textarea rows="2" data-f="nText" placeholder="メッセージ（店の休み設定があれば空欄でも自動で入ります）">${esc(nf.text)}</textarea>
        <div class="row"><button type="button" class="btn primary grow" data-act="nSave">${icon(nf.id ? 'save' : 'plus')}${nf.id ? '更新する' : '追加する'}</button>
          ${nf.id ? '<button type="button" class="btn ghost" data-act="nCancel">やめる</button>' : ''}</div>
      </div></div>`;
}

/* 情報修正 */

function memberListHtml() {
  return state.members.map((m) => `<li><span class="nm">${esc(m.name)}${m.hidden ? '<span class="tag-mini gray">非表示</span>' : ''}</span>
      <div class="acts"><button type="button" class="btn sm outline" data-act="mEdit" data-id="${esc(m.id)}">修正</button>
      <button type="button" class="btn sm outline-danger" data-act="mDel" data-id="${esc(m.id)}">削除</button></div></li>`).join('') || '<li class="faint">なし</li>';
}

function shopListHtml() {
  return state.shops.map((s) => `<li><span class="nm">${esc(s.name)} <span class="meta">${esc(s.phone)}</span><br>
      ${s.noFried ? '<span class="tag-mini fry">揚げ物抜きOK</span>' : ''}${s.ppo ? '<span class="tag-mini ppo">都度払い</span>' : ''}${s.riceDays.length ? `<span class="tag-mini rice">ご飯変更 ${s.riceDays.map((d) => WEEK[Number(d)]).join('・')}</span>` : ''}${s.hidden ? '<span class="tag-mini gray">非表示</span>' : ''}</span>
      <div class="acts"><button type="button" class="btn sm outline" data-act="sEdit" data-id="${esc(s.id)}">修正</button>
      <button type="button" class="btn sm outline-danger" data-act="sDel" data-id="${esc(s.id)}">削除</button></div></li>`).join('') || '<li class="faint">なし</li>';
}

function menuShopPills() {
  if (!menuShopId || !shop(menuShopId)) menuShopId = state.shops.length ? state.shops[0].id : '';
  return state.shops.map((s) => `<button type="button" class="pill ${s.id === menuShopId ? 'sel' : ''}" data-act="menuShop" data-id="${esc(s.id)}">${esc(s.name)}${s.hidden ? '（非）' : ''}</button>`).join('');
}

function menuListHtml() {
  if (!menuShopId) return '<li class="faint">先にお店を登録してください</li>';
  return menusOf(menuShopId).map((m) => `<li><span class="nm">${esc(m.name)} <span class="price">${yen(m.price)}</span>${m.riceBase ? `<span class="tag-mini rice">基本:${esc(m.riceBase)}</span>` : ''}</span>
      <div class="acts"><button type="button" class="btn sm outline" data-act="nmEdit" data-id="${esc(m.id)}">修正</button>
      <button type="button" class="btn sm outline-danger" data-act="nmDel" data-id="${esc(m.id)}">削除</button></div></li>`).join('') || '<li class="faint">メニューなし</li>';
}

function renderEditTab() {
  const s = shop(menuShopId);
  return `<div class="card"><div class="card-title">${icon('users')}メンバー</div>
      <ul class="list admin-list" id="admMemberList"></ul>
      <div class="form">${mf.id ? `<div class="editing-banner">${icon('edit', 'sm')}修正中です</div>` : ''}
        <input type="text" data-f="mName" value="${esc(mf.name)}" placeholder="名前（例: 山田 太郎）">
        <label class="toggle-row warm"><input type="checkbox" data-f="mHidden" ${mf.hidden ? 'checked' : ''}>${icon('eyeOff')}一時的に非表示（ゲスト等）</label>
        <div class="row"><button type="button" class="btn primary grow" data-act="mSave">${icon(mf.id ? 'save' : 'plus')}${mf.id ? '修正を保存' : '追加'}</button>${mf.id ? '<button type="button" class="btn ghost" data-act="mCancel">やめる</button>' : ''}</div>
      </div></div>
    <div class="card"><div class="card-title">${icon('store')}お店</div>
      <ul class="list admin-list" id="admShopList"></ul>
      <div class="form">${sf.id ? `<div class="editing-banner">${icon('edit', 'sm')}修正中です</div>` : ''}
        <input type="text" data-f="sName" value="${esc(sf.name)}" placeholder="店名">
        <input type="tel" data-f="sPhone" value="${esc(sf.phone)}" placeholder="電話番号">
        <label class="toggle-row"><input type="checkbox" data-f="sNoFried" ${sf.noFried ? 'checked' : ''}>${icon('noFry')}揚げ物抜きに対応</label>
        <label class="toggle-row"><input type="checkbox" data-f="sPpo" ${sf.ppo ? 'checked' : ''}>${icon('yen')}都度払い（月の集金から除外）</label>
        <label class="toggle-row warm"><input type="checkbox" data-f="sHidden" ${sf.hidden ? 'checked' : ''}>${icon('eyeOff')}一時的に非表示</label>
        <div class="field"><span class="lb">ご飯を変更できる曜日（任意）</span>
          <div class="wd-group">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<label><input type="checkbox" data-f="sRice" value="${d}" ${sf.riceDays.includes(String(d)) ? 'checked' : ''}>${WEEK[d]}</label>`).join('')}</div>
          <div class="small muted">選んだ曜日は、メニューの「基本のご飯」が設定されたお弁当で、白ご飯⇔炊き込みご飯の変更ができます。</div></div>
        <div class="row"><button type="button" class="btn primary grow" data-act="sSave">${icon(sf.id ? 'save' : 'plus')}${sf.id ? '修正を保存' : '追加'}</button>${sf.id ? '<button type="button" class="btn ghost" data-act="sCancel">やめる</button>' : ''}</div>
      </div></div>
    <div class="card"><div class="card-title">${icon('bento')}メニュー</div>
      <div class="scroll-x" id="admMenuShops"></div>
      <ul class="list admin-list" id="admMenuList"></ul>
      <div class="form">${nmf.id ? `<div class="editing-banner">${icon('edit', 'sm')}修正中です</div>` : ''}
        <input type="text" data-f="nmName" value="${esc(nmf.name)}" placeholder="弁当名">
        <input type="number" inputmode="numeric" min="0" step="1" data-f="nmPrice" value="${esc(nmf.price)}" placeholder="価格（円）">
        <div class="field"><label>基本のご飯（ご飯変更をする場合のみ）</label>
          <select data-f="nmRice"><option value="">設定しない</option><option value="白" ${nmf.riceBase === '白' ? 'selected' : ''}>白ご飯（変更すると炊き込み）</option><option value="炊き込み" ${nmf.riceBase === '炊き込み' ? 'selected' : ''}>炊き込み（変更すると白ご飯）</option></select>
          ${s && !s.riceDays.length ? '<div class="small muted">このお店はご飯変更の曜日が設定されていないため、この項目は使われません。</div>' : ''}</div>
        <div class="row"><button type="button" class="btn primary grow" data-act="nmSave" ${menuShopId ? '' : 'disabled'}>${icon(nmf.id ? 'save' : 'plus')}${nmf.id ? '修正を保存' : '追加'}</button>${nmf.id ? '<button type="button" class="btn ghost" data-act="nmCancel">やめる</button>' : ''}</div>
      </div></div>`;
}

/* システム */

function renderSystemTab() {
  return `<div class="card"><div class="card-title">${icon('calendar')}予約注文モード</div>
      <label class="toggle-row"><input type="checkbox" id="sysRes" data-f="sysRes" ${state.settings.reservation ? 'checked' : ''}>明日以降の予約注文を許可する</label>
      <p class="small muted" style="margin:6px 0 0">ONにすると注文画面に予約ボタンが表示されます。</p></div>
    <div class="card"><div class="card-title">${icon('tool')}メンテナンスモード</div>
      <label class="toggle-row warm"><input type="checkbox" id="sysMaint" data-f="sysMaint" ${state.settings.maintenance ? 'checked' : ''}>一般ユーザーの操作を止める</label></div>
    <div class="card"><div class="card-title">${icon('copy')}LINE注文用ヘッダー</div>
      <p class="small muted" style="margin:0 0 8px">LINE注文文の一番上に入る宛先です。</p>
      <div class="form"><textarea id="lineText" rows="4" data-f="line">${esc(lineDraft !== null ? lineDraft : state.settings.lineHeader)}</textarea>
      <button type="button" class="btn accent" data-act="saveLine">${icon('save')}更新する</button></div></div>
    <div class="card"><div class="card-title">${icon('key')}管理者パスワードの変更</div>
      <div class="form"><input type="password" inputmode="numeric" maxlength="8" id="pin1" placeholder="新しいパスワード（4〜8桁の数字）" autocomplete="new-password">
      <input type="password" inputmode="numeric" maxlength="8" id="pin2" placeholder="もう一度入力" autocomplete="new-password">
      <button type="button" class="btn outline" data-act="savePin">${icon('key')}変更する</button>
      <p class="small muted" style="margin:0">変更すると、他の管理者端末ではもう一度パスワードの入力が必要になります。</p></div></div>
    <div class="card"><div class="card-title">${icon('refresh')}画面の更新通知</div>
      <p class="small muted" style="margin:0 0 8px">アプリのファイルを新しくしたときに押すと、全員の画面に「新しい版があります」と表示して読み込み直してもらいます。</p>
      <button type="button" class="btn accent block" data-act="forceReload">${icon('refresh')}全ユーザーの画面を最新にする</button></div>`;
}

/* ---------- 入力 ---------- */

function onInput(ev) {
  const t = ev.target;
  const f = t.getAttribute('data-f');
  if (!f) return;
  const v = t.type === 'checkbox' ? t.checked : t.value;
  switch (f) {
    case 'announce': announceDraft = t.value; break;
    case 'line': lineDraft = t.value; break;
    case 'nDay': nf.days = Array.from(el.querySelectorAll('[data-f="nDay"]:checked')).map((x) => x.value); break;
    case 'nMonthly': nf.monthly = v; break;
    case 'nSpecific': nf.specific = v; break;
    case 'nStart': nf.start = v; break;
    case 'nEnd': nf.end = v; break;
    case 'nShop':
      nf.shopId = v;
      if (v && !nf.text.trim()) { nf.text = `本日は「${shop(v).name}」はお休みです。`; const ta = el.querySelector('[data-f="nText"]'); if (ta) ta.value = nf.text; }
      break;
    case 'nText': nf.text = v; break;
    case 'mName': mf.name = v; break;
    case 'mHidden': mf.hidden = v; break;
    case 'sName': sf.name = v; break;
    case 'sPhone': sf.phone = v; break;
    case 'sNoFried': sf.noFried = v; break;
    case 'sPpo': sf.ppo = v; break;
    case 'sHidden': sf.hidden = v; break;
    case 'sRice': sf.riceDays = Array.from(el.querySelectorAll('[data-f="sRice"]:checked')).map((x) => x.value); break;
    case 'nmName': nmf.name = v; break;
    case 'nmPrice': nmf.price = v; break;
    case 'nmRice': nmf.riceBase = v; break;
    case 'sysRes': if (ev.type === 'change') setSetting('reservation', t); break;
    case 'sysMaint': if (ev.type === 'change') setSetting('maintenance', t); break;
    default: break;
  }
}

/* ---------- 保存 ---------- */

async function run(text, action, params, okMsg) {
  if (!await ensureAdmin()) return null;
  const r = await withBusy(text, () => write(action, params, { label: '設定', onProgress: retryProgress }));
  if (r.err) { await showError(r.err); return null; }
  toast(okMsg || r.data.message, 'ok');
  return r.data;
}

async function setSetting(key, checkbox) {
  // 押された直後の状態が「変更したい値」。保存に成功するまでは元の表示に戻しておく
  const target = checkbox.checked;
  checkbox.checked = !target;
  if (key === 'maintenance' && target) {
    if (!await confirmBox('メンテナンスモードにすると、一般の利用者は操作できなくなります。よろしいですか？', { okLabel: 'メンテナンスにする', danger: true })) return;
    state.maintenanceBypass = true; // 自分は操作を続けられるように
  }
  const d = await run('保存中...', 'setSetting', { key, value: target });
  if (d) checkbox.checked = target;
}

function noticeConflicts(notice) {
  const t = todayKey();
  return state.orders.filter((o) => o.date >= t && o.shopId === notice.shopId && noticeMatchesDate(notice, o.date));
}

async function saveNotice() {
  const values = { type: nf.type, shopId: nf.shopId, text: nf.text.trim() };
  if (nf.type === 'weekly') values.v1 = nf.days.join(',');
  if (nf.type === 'monthly') values.v1 = nf.monthly;
  if (nf.type === 'specific') values.v1 = nf.specific;
  if (nf.type === 'period') { values.v1 = nf.start; values.v2 = nf.end; }
  const d = await run('保存中...', 'notice', { op: nf.id ? 'update' : 'add', id: nf.id, values });
  if (!d) return;
  const saved = state.notices.find((n) => n.id === d.id);
  Object.assign(nf, blankNotice());
  render();
  if (saved && saved.shopId) {
    const conflicts = noticeConflicts(saved);
    if (conflicts.length) {
      const s = shop(saved.shopId);
      const lines = conflicts.slice(0, 8).map((o) => `・${fmtMD(o.date)} ${shortName(o.name)}さん（${o.label}）`).join('\n') + (conflicts.length > 8 ? `\n…ほか${conflicts.length - 8}件` : '');
      const ok = await confirmBox(`休業日になった日に「${s ? s.name : ''}」の予約が ${conflicts.length}件 入っています。\n\n${lines}\n\nこれらの予約を今すぐまとめて取り消しますか？\n（キャンセルを選ぶと予約はそのまま残ります）`, { title: '既存の予約があります', okLabel: 'まとめて取り消す', danger: true });
      if (ok) await run('取消中...', 'cancelBulk', { orderIds: conflicts.map((o) => o.id), reason: 'holiday' });
    }
  }
}

async function masterSave(entity, form, values, reset) {
  const d = await run('保存中...', 'master', { entity, op: form.id ? 'update' : 'add', id: form.id, values });
  if (d) { reset(); render(); }
}

async function masterDelete(entity, id, name) {
  const extra = entity === 'shop' ? '\n（このお店のメニューは表示されなくなります。過去の注文記録は残ります）' : entity === 'member' ? '\n（過去の注文記録は残ります）' : '';
  if (!await confirmBox(`「${name}」を削除しますか？${extra}`, { okLabel: '削除する', danger: true })) return;
  const d = await run('削除中...', 'master', { entity, op: 'delete', id });
  if (d) render();
}

async function savePin() {
  const p1 = el.querySelector('#pin1').value.trim(), p2 = el.querySelector('#pin2').value.trim();
  if (!/^\d{4,8}$/.test(p1)) { alertBox('パスワードは4〜8桁の数字にしてください。'); return; }
  if (p1 !== p2) { alertBox('2回の入力が一致しません。'); return; }
  if (!await ensureAdmin()) return;
  const r = await withBusy('変更中...', () => read('changePin', { newPin: p1, longTerm: true }));
  if (r.err) { await showError(r.err); return; }
  setAuth(r.data.auth, isAdminDevice());
  el.querySelector('#pin1').value = ''; el.querySelector('#pin2').value = '';
  toast(r.data.message, 'ok');
}

/* ---------- クリック ---------- */

function onClick(ev) {
  const a = ev.target.closest('[data-act]');
  if (!a || a.disabled) return;
  const act = a.getAttribute('data-act');
  const id = a.getAttribute('data-id');
  switch (act) {
    case 'tab': switchTab(a.getAttribute('data-t')); break;
    case 'saveAnnounce': {
      const text = el.querySelector('#annText').value;
      run('更新中...', 'setSetting', { key: 'announcement', value: text }).then((d) => { if (d) announceDraft = null; });
      break;
    }
    case 'saveLine': {
      const text = el.querySelector('#lineText').value;
      run('更新中...', 'setSetting', { key: 'lineHeader', value: text }).then((d) => { if (d) lineDraft = null; });
      break;
    }
    case 'savePin': savePin(); break;
    case 'forceReload':
      confirmBox('全ユーザーの画面に更新を通知し、読み込み直してもらいます。よろしいですか？').then((ok) => {
        if (ok) run('通知中...', 'forceReload', {});
      });
      break;
    case 'nType': nf.type = a.getAttribute('data-v'); render(); break;
    case 'nSave': saveNotice(); break;
    case 'nCancel': Object.assign(nf, blankNotice()); render(); break;
    case 'nEdit': {
      const n = state.notices.find((x) => x.id === id);
      if (!n) break;
      Object.assign(nf, blankNotice(), { id: n.id, type: n.type, shopId: n.shopId, text: n.text });
      if (n.type === 'weekly') nf.days = String(n.v1).split(',').filter(Boolean);
      if (n.type === 'monthly') nf.monthly = n.v1;
      if (n.type === 'specific') nf.specific = n.v1;
      if (n.type === 'period') { nf.start = n.v1; nf.end = n.v2; }
      render();
      break;
    }
    case 'nDel':
      confirmBox('このスケジュールを削除しますか？', { okLabel: '削除する', danger: true }).then((ok) => {
        if (ok) run('削除中...', 'notice', { op: 'delete', id }).then((d) => { if (d) render(); });
      });
      break;
    case 'mSave': masterSave('member', mf, { name: mf.name, hidden: mf.hidden }, () => Object.assign(mf, { id: '', name: '', hidden: false })); break;
    case 'mCancel': Object.assign(mf, { id: '', name: '', hidden: false }); render(); break;
    case 'mEdit': { const m = state.members.find((x) => x.id === id); if (m) { Object.assign(mf, { id: m.id, name: m.name, hidden: m.hidden }); render(); } break; }
    case 'mDel': { const m = state.members.find((x) => x.id === id); if (m) masterDelete('member', id, m.name); break; }
    case 'sSave': masterSave('shop', sf, { name: sf.name, phone: sf.phone, noFried: sf.noFried, payPerOrder: sf.ppo, hidden: sf.hidden, riceDays: sf.riceDays }, () => Object.assign(sf, { id: '', name: '', phone: '', noFried: false, ppo: false, hidden: false, riceDays: [] })); break;
    case 'sCancel': Object.assign(sf, { id: '', name: '', phone: '', noFried: false, ppo: false, hidden: false, riceDays: [] }); render(); break;
    case 'sEdit': { const s = shop(id); if (s) { Object.assign(sf, { id: s.id, name: s.name, phone: s.phone, noFried: s.noFried, ppo: s.ppo, hidden: s.hidden, riceDays: s.riceDays.slice() }); render(); } break; }
    case 'sDel': { const s = shop(id); if (s) masterDelete('shop', id, s.name); break; }
    case 'menuShop': menuShopId = id; Object.assign(nmf, { id: '', name: '', price: '', riceBase: '' }); render(); break;
    case 'nmSave': masterSave('menu', nmf, { shopId: menuShopId, name: nmf.name, price: Number(nmf.price), riceBase: nmf.riceBase }, () => Object.assign(nmf, { id: '', name: '', price: '', riceBase: '' })); break;
    case 'nmCancel': Object.assign(nmf, { id: '', name: '', price: '', riceBase: '' }); render(); break;
    case 'nmEdit': { const m = state.menus.find((x) => x.id === id); if (m) { menuShopId = m.shopId; Object.assign(nmf, { id: m.id, name: m.name, price: String(m.price), riceBase: m.riceBase }); render(); } break; }
    case 'nmDel': { const m = state.menus.find((x) => x.id === id); if (m) masterDelete('menu', id, m.name); break; }
    default: break;
  }
}

