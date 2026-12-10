/**
 * pages/help.js — 使い方
 */
import { state, setMe, setAuth } from '../store.js';
import { icon } from '../icons.js';
import { confirmBox } from '../ui.js';

let el = null;
let onReset = null;

export const helpPage = {
  id: 'help',
  init(root, opts) {
    el = root;
    onReset = opts && opts.onReset;
    el.addEventListener('click', async (ev) => {
      const a = ev.target.closest('[data-act="reset"]');
      if (!a) return;
      if (!await confirmBox('この端末の利用者登録をリセットして、名前の選択画面に戻りますか？', { okLabel: 'リセットする', danger: true })) return;
      setAuth(null, true);
      setMe(null);
      if (onReset) onReset();
    });
  },
  show() { render(); },
  refresh() { render(); }
};

function render() {
  if (!el) return;
  el.innerHTML = `<div class="card help">
      <h3>${icon('bento')}注文のしかた</h3>
      <ol>
        <li><b>お店を選ぶ</b>：注文したいお店をタップします。</li>
        <li><b>お弁当を選ぶ</b>：メニューからお弁当をタップします。</li>
        <li><b>注文する</b>：赤い「注文する」ボタン → 内容を確認して「確定する」。</li>
      </ol>
      <p class="hint">${icon('checkCircle', 'sm')} 「受け付けました」と<b>受付番号</b>が表示されたら完了です。電波が悪いときは自動で送り直します。画面が「送信中」の間はそのままお待ちください。</p>
      <p class="hint">${icon('calendar', 'sm')} <b>予約</b>：「明日以降の注文を予約する」を開き、カレンダーで日付を続けてタップすると、まとめて予約できます。日付ごとに揚げ物抜き・ご飯の変更も選べます。</p>
      <p class="hint">${icon('users', 'sm')} <b>代理注文</b>：「他の人の注文を代理で行う」を開いて名前を選んでください。</p>
      <p class="hint">${icon('ban', 'sm')} <b>注文しない日</b>：「今日は注文しない（不要）」を押すと、注文状況に × が付き、未回答の人と区別できます。</p>
      <p class="hint">1人1日1件までです。変更したいときは「発注一覧」で一度取り消してから注文し直してください。</p>
    </div>
    <div class="card help">
      <h3>${icon('clipboard')}発注一覧</h3>
      <ul>
        <li><b>日付の切り替え</b>：上の日付ボタンからカレンダーで選べます。</li>
        <li><b>LINE用コピー</b>：お店の「コピー」ボタンで、LINE注文用の文章をコピーします。</li>
        <li><b>取り消し</b>：名前の横の × で取り消します。取り消した記録はスプレッドシートに残ります。</li>
        <li><b>電話注文を完了する</b>：チェックを保存して、その日の注文を締め切ります。</li>
      </ul>
    </div>
    <div class="card help">
      <h3>${icon('wallet')}履歴</h3>
      <ul>
        <li><b>個人別</b>：カレンダーで注文履歴と月の合計（月払い・都度払いの内訳）を確認できます。</li>
        <li><b>店舗別</b>：お店ごとの注文をカレンダーかリストで確認し、A4で印刷できます。</li>
      </ul>
    </div>
    <div class="card center">
      <p class="small muted">名前を間違えて登録した場合や、使う人が変わる場合はこちら</p>
      <button type="button" class="btn outline-danger" data-act="reset">${icon('logout')}この端末の利用者登録をリセット</button>
      <p class="small faint" style="margin-top:14px">データ版 ${state.v || '-'}</p>
    </div>`;
}
