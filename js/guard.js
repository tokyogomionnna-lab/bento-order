/**
 * guard.js — 管理者の確認（必要なときだけPINを聞く）
 */
import { isAdmin, isAdminDevice } from './store.js';
import { login } from './api.js';
import { promptPin, showBusy, hideBusy, alertBox } from './ui.js';

/**
 * 管理者として操作できる状態にする。できたら true。
 * 管理者として登録した端末はトークンを長期保存しているので、通常はPINを聞かない。
 */
export async function ensureAdmin(message) {
  if (isAdmin()) return true;
  const pin = await promptPin(message || '管理者パスワードを入力してください');
  if (pin === null) return false;
  showBusy('確認中...');
  let err = null;
  try {
    await login(pin, isAdminDevice());
  } catch (e) {
    err = e;
  }
  hideBusy(); // 処理中表示を消してからメッセージを出す（重なると操作できなくなるため）
  if (err) {
    await alertBox(err.message || 'パスワードを確認できませんでした。', { title: 'できませんでした', icon: 'alert', iconKind: 'warn' });
    return false;
  }
  return true;
}
