/**
 * pages/migrate.js — 設定 › システム「旧アプリからのデータ移行」（管理者）
 *
 *  1. 旧アプリのスプレッドシートのURLを貼る
 *  2. 「確認する」… 何も変えずに、移す内容（または旧アプリとの違い）の一覧を出す
 *  3. 「この内容で移行する」… 実行。新しい側が空なら初回の移行、データがあれば追加の移行（旧アプリを正として、そろえる）
 *  サーバー側：gas/MigrateApi.gs（中身は gas/Migrate.gs）。時間がかかるので自動で送り直さない（api.js の once）
 */
import { once } from '../api.js';
import { esc } from '../util.js';
import { icon } from '../icons.js';
import { confirmBox, alertBox, withBusy, showError, toast } from '../ui.js';
import { ensureAdmin } from '../guard.js';

const DEFAULT_FROM = '2026-12-01';
const mig = { url: '', from: DEFAULT_FROM, checked: null };   // checked：確認の結果 { kind, text, from, url }

export function migrateCardHtml() {
  const c = mig.checked;
  const same = c && c.url === mig.url.trim() && (c.kind === 'first' || c.from === mig.from);
  return `<div class="card mig-card"><div class="card-title">${icon('history')}旧アプリからのデータ移行</div>
    <p class="small muted" style="margin:0 0 8px">旧アプリ（GAS版）のスプレッドシートから、メンバー・お店・メニュー・注文・支払を移します。
      新しいアプリが空なら<b>初回の移行</b>、すでにデータがあれば<b>追加の移行</b>（旧アプリで入った注文・取消をそろえる。何回行っても同じ結果）になります。</p>
    <div class="form">
      <label class="small">旧アプリのスプレッドシートのURL（またはID）</label>
      <input type="url" id="migUrl" data-f="migUrl" placeholder="https://docs.google.com/spreadsheets/d/…/edit" value="${esc(mig.url)}" autocomplete="off">
      <label class="small">追加の移行で見比べる最初の日（この日より前の注文は変えません）</label>
      <input type="date" id="migFrom" data-f="migFrom" value="${esc(mig.from)}">
      <button type="button" class="btn outline" data-act="migCheck">${icon('eye')}確認する（まだ何も変えません）</button>
      ${c ? `<pre class="mig-out">${esc(c.text)}</pre>` : ''}
      ${same ? `<button type="button" class="btn danger" data-act="migRun">${icon('send')}この内容で移行する</button>` : ''}
      <p class="small muted" style="margin:0">移行の間（1〜2分）は、注文が混み合って受け付けにくくなります。みんなが注文しない時間に行ってください。</p>
    </div></div>`;
}

/** 入力（admin.js の onInput から） */
export function migrateInput(f, v) {
  if (f === 'migUrl') mig.url = v;
  else if (f === 'migFrom') mig.from = v;
  else return false;
  return true;
}

/** ボタン（admin.js から）。終わったら rerender() を呼ぶ */
export async function migrateAct(act, rerender) {
  const url = mig.url.trim();
  if (!url) { toast('旧アプリのスプレッドシートのURLを入れてください', 'error'); return; }
  if (!await ensureAdmin()) return;
  if (act === 'migCheck') {
    const r = await withBusy('旧アプリを読んでいます...（1分ほどかかることがあります）', () => once('migrate', { url, mode: 'check', from: mig.from }));
    if (r.err) { mig.checked = null; rerender(); await showError(r.err); return; }
    mig.checked = Object.assign({ url }, r.data);
    if (r.data.kind === 'diff') mig.from = r.data.from;
    rerender();
    return;
  }
  if (act === 'migRun') {
    const c = mig.checked; if (!c) return;
    const ok = await confirmBox(c.kind === 'first' ? '旧アプリのデータを、新しいアプリに移します。よろしいですか？' : `旧アプリを正として、${c.from} 以降の注文などをそろえます。よろしいですか？`);
    if (!ok) return;
    const r = await withBusy('移行しています...（そのままお待ちください）', () => once('migrate', { url, mode: 'run', from: c.from }));
    if (r.err) { await showError(r.err); return; }
    mig.checked = null; rerender();
    await alertBox(r.data.text, { title: '移行の結果' });
  }
}
