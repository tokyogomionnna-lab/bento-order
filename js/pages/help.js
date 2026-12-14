/**
 * pages/help.js — 使い方
 */
import { state, setMe, setAuth, isAdminDevice, uiPref } from '../store.js';
import { icon } from '../icons.js';
import { VERSION, RELEASE_DATE } from '../version.js';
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
  const admin = isAdminDevice();
  const nu = document.documentElement.classList.contains('ui-new');
  const slide = uiPref('orderMode', 'slide') !== 'normal';
  const order = slide
    ? `<ol>
        <li><b>お店を選ぶ</b>：お店のカードをタップします。灰色で「本日休業」のお店は選べません。</li>
        <li><b>お弁当を選ぶ</b>：メニューをタップします。揚げ物抜き・ご飯の変更ができるお弁当は、続けてオプションを選ぶ画面になります。</li>
        <li><b>確認して注文する</b>：内容を確かめて「注文する」を押します。</li>
      </ol>
      <p class="hint">${icon('chevronLeft', 'sm')} 戻るときは、上の「① お店 ② お弁当 ③ 確認」を押します。</p>
      <p class="hint">${icon('refresh', 'sm')} <b>前回と同じ</b>：お店の一覧の${nu ? '左上' : '上'}の「前回」を押すと、前回と同じお弁当の確認画面に進みます。</p>`
    : `<ol>
        <li><b>お店を選ぶ</b>：上のお店のタブをタップします。「休」と出ているお店は今日はお休みで選べません。</li>
        <li><b>お弁当を選ぶ</b>：メニューをタップし、必要なら揚げ物抜き・ご飯の変更を選びます。</li>
        <li><b>注文する</b>：下の「注文する」を押し、確認の画面で「確定する」を押します。</li>
      </ol>`;
  const summary = nu
    ? `<li><b>確認チェック</b>：お店に電話で注文したお弁当の行を押すと、チェックが付きます（もう一度押すと外れます）。チェックした後に個数が変わると、チェックが外れて「チェック後に○個→○個に変わりました」と出ます。</li>
        <li><b>注文した人を見る</b>：合計の行の 👥 を押すと、全部の行が裏返って注文した人の名前が出ます。もう一度押すと戻ります。名前が入りきらないときは「ほか○人」を押すと全員が出ます。</li>
        <li><b>取り消し</b>：名前を出して、名前の横の × で取り消します。取り消した記録はスプレッドシートに残ります。</li>`
    : `<li><b>確認チェック</b>：お店に電話で注文した人にチェックを付けます。</li>
        <li><b>取り消し</b>：名前の横の × で取り消します。取り消した記録はスプレッドシートに残ります。</li>`;
  el.innerHTML = `<div class="card help">
      <h3>${icon('bento')}注文のしかた</h3>
      ${order}
      <p class="hint">${icon('checkCircle', 'sm')} 「受け付けました」と<b>受付番号</b>が出たら完了です。注文画面には「受け付け済み」のカードが出ます。電波が悪いときは自動で送り直すので、「送信中」の間はそのままお待ちください（二重に注文されることはありません）。</p>
      <p class="hint">${icon('ban', 'sm')} <b>今日は注文しない</b>：押すと「注文なし」として登録され、まだ答えていない人と区別できます。</p>
      <p class="hint">${icon('x', 'sm')} <b>変更・取り消し</b>：1人1日1件までです。変えたいときは、受け付け済みカードの「取り消す」を押してから注文し直してください。締め切った日は取り消せません。</p>
      <p class="hint">${icon('users', 'sm')} <b>代理注文</b>：名前の行の「${admin ? '人を変える' : '代理で注文'}」を押して、注文する人を選びます。${admin ? '' : '登録した人（あなた）の名前も記録されます。'}</p>
    </div>
    <div class="card help">
      <h3>${icon('calendar')}明日以降の予約</h3>
      <ul>
        <li>${slide ? '下の「明日以降の予約はこちら」を押すと<b>予約モード</b>になります（名前の行に「予約モード」の札が出ます）。お店・お弁当・オプションを選ぶと、カレンダーで予約する日をまとめて選べます。' : '下の日付のボタンを押すと、カレンダーで明日以降の日をまとめて選べます。'}</li>
        <li>お店の休業日・職場の休みの日・締め切った日は選べません。日ごとに揚げ物抜き・ご飯の変更も選べます。</li>
        <li>${slide ? '予約をやめるときは「予約をやめる」か、名前の行の「やめる」を押します。予約しない日は「予約する日は不要」で「注文なし」にできます。' : '予約しない日は「不要」で「注文なし」にできます。'}</li>
        <li>今日お休みのお店を押すと、予約はここから、という案内が出ます。</li>
      </ul>
    </div>
    <div class="card help">
      <h3>${icon('megaphone')}お知らせ・王冠</h3>
      <ul>
        <li><b>お知らせ</b>：上の帯に1件ずつ切り替わって表示されます。タップすると一覧が開きます。</li>
        <li><b>王冠</b>：お店ごとに、先月1日から今日までによく注文されたお弁当の1〜3位（金・銀・銅）です。</li>
      </ul>
    </div>
    <div class="card help">
      <h3>${icon('clipboard')}発注一覧</h3>
      <ul>
        <li><b>日付の切り替え</b>：左右の矢印、画面を左右に払う、または日付を押してカレンダーで選べます。</li>
        <li><b>LINE用コピー</b>：お店の「コピー」ボタンで、LINE注文用の文章をコピーします。</li>
        ${summary}
        <li><b>電話注文を完了する</b>：その日の注文を締め切ります。締め切った日は、注文の追加・取り消しができなくなります。</li>
      </ul>
    </div>
    <div class="card help">
      <h3>${icon('wallet')}履歴</h3>
      <ul>
        <li><b>個人別</b>：カレンダーで注文した日と、月の合計（月払い・都度払いの内訳）を確認できます。右上の切り替えで、よく頼んだお弁当のランキングも見られます。</li>
        <li><b>店舗別</b>：お店ごとの注文をカレンダーかランキングで確認し、印刷ボタンでA4に印刷できます。</li>
        ${admin ? '<li><b>支払・請求</b>（管理者）：月ごとの集金・お店への支払いの記録です。</li>' : ''}
        <li>月は、上の矢印か、画面を左右に払って切り替えます。</li>
      </ul>
    </div>
    <div class="card help">
      <h3>${icon('qr')}共有・マイページ</h3>
      <ul>
        <li><b>共有</b>：このアプリのQRコードとURLです。ほかの人に教えるときに使います。</li>
        <li><b>マイページ</b>：右上の名前を押すと開きます。配色テーマを選べます（この端末だけ）。</li>
      </ul>
    </div>
    ${admin ? `<div class="card help">
      <h3>${icon('key')}管理者</h3>
      <ul>
        <li><b>まとめて取消</b>：発注一覧のゴミ箱ボタンで、取り消す人を選んでまとめて取り消せます${nu ? '（お店・お弁当ごとに名前が並ぶので、名前を押して選びます）' : ''}。</li>
        <li><b>締め切りの解除</b>：締め切った日の発注一覧の下の「締め切りを解除」で、もう一度注文・取り消しができるようにします。</li>
        <li><b>設定</b>：お知らせ（トップのお知らせ・定期のお知らせ・お店の休み）、情報修正（メンバー・お店・メニュー。えんぴつで修正、「＋追加」で追加）、システム（職場の休み・メンテナンス・LINEヘッダー・パスワード）、UI（注文画面の表示・カードやランキングの出方・全員の画面のデザイン・自分の色）。設定の左右に払うと、上のタブを移れます。</li>
      </ul>
    </div>` : ''}
    <div class="card help">
      <h3>${icon('alert')}困ったときは</h3>
      <ul>
        <li><b>アップデートのお知らせ</b>：「アプリが新しくなりました」と出たら、「最新の画面にする」を押してください。</li>
        <li><b>つながらない</b>：電波のよいところで、もう一度押してください。送った注文は自動で送り直します。</li>
      </ul>
    </div>
    <div class="card center">
      <p class="small muted">名前を間違えて登録した場合や、使う人が変わる場合はこちら</p>
      <button type="button" class="btn outline-danger" data-act="reset">${icon('logout')}この端末の利用者登録をリセット</button>
      <p class="small faint" style="margin-top:14px">お弁当注文 v${VERSION}（${RELEASE_DATE}）・データ版 ${state.v || '-'}</p>
    </div>`;
}
