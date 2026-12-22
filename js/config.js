/**
 * config.js — 設置ごとに変える値はここだけ
 */

// GAS をウェブアプリとしてデプロイしたときの URL（https://script.google.com/macros/s/.../exec）
export const API_URL = 'https://script.google.com/macros/s/AKfycbyraVKXDN51ZbSDrGa9G8Et63sEFxxA3wIdTtrj4BySiCRdZAUOyE_0QaSskIee76TN/exec';

// もっちーのへや・もちカジノ用のサーバー（お弁当の注文とは別の GAS。gas-mochi/ をデプロイした URL）
// 空のままなら、へや・カジノ・もちコインは出さない（お弁当の注文には一切関係しない）
export const MOCHI_API_URL = 'https://script.google.com/macros/s/AKfycbxUzV9nmQWwimG1741zWm1kB9uM9qxF43RBjM4X7ooDqQt-bKwntMq08Oi4MiPeqcn7/exec';

// 通信の設定
export const NET = {
  timeoutMs: 45000,       // 1回の通信の待ち時間
  retryTotalMs: 75000,    // 自動再送を続ける時間の合計
  pollMs: 45000           // 画面を開いている間、更新を確認する間隔
};

// localStorage のキー（形式を変えたら末尾の番号を上げる）
export const KEYS = {
  snapshot: 'bento2.snapshot.v1',
  me: 'bento2.me',
  auth: 'bento2.auth',
  appVersion: 'bento2.appVersion',
  pending: 'bento2.pending',
  checksPrefix: 'bento2.checks.',
  orderMode: 'bento2.ui.orderMode',   // 注文画面の表示：'slide'（横スライド式・標準）/ 'normal'（1画面）
  adminEditTab: 'bento2.ui.adminEditTab', // 情報修正で最後に開いたタブ
  adminUiTab: 'bento2.ui.adminUiTab',     // UI で最後に開いたタブ
  adminMochiTab: 'bento2.ui.adminMochiTab', // もっちーで最後に開いたタブ
  fadeAnim: 'bento2.ui.fadeAnim',     // カードのフェードアップの速さ（管理者のUIタブで調整）
  theme: 'bento2.ui.theme',           // 配色テーマ（端末ごと）
  design: 'bento2.ui.design',         // デザイン：'classic'（今の形）/ 'new'（新しい形・お試し）（端末ごと）
  customColors: 'bento2.ui.customColors', // 自分の色（3つまで）[{ pri, em, ok, bg, base }]（端末ごと）
  rankAnim: 'bento2.ui.rankAnim',          // 新しい形：ランキングの出方 { pat, gap, lag, hold }（端末ごと）
  mochiOn: 'bento2.mochi.on',             // もっちーを表示するか（端末ごと。下のメニューで呼ぶ／帰すと切り替わる）
  mochiPos: 'bento2.mochi.pos',           // もっちーの置き場所 { x, y }（画面に対する割合。ないときはおまかせ）
  mochiDay: 'bento2.mochi.day',           // その日はじめて登場した日（あいさつは1日1回）
  mochiHint: 'bento2.mochi.hint',          // 「わからない事があったら…」を出した画面 { d: 日付, p: { order: 1, ... } }（画面ごとに1日1回）
  mochiNotice: 'bento2.mochi.notice',      // もっちーが知らせた重要なお知らせ { d: 日付, r: { お知らせのID: 文章 } }（「わかった」を押した分。1日ごと）
  mochiDrag: 'bento2.mochi.drag',         // 古い版の「つまんだときの位置」（端末ごと）。v1.32.0 から全員共通の設定（管理者）になったので、起動時に消すだけ
  mochiRoom: 'bento2.mochi.room.',        // もっちーのへや：メンバーごとに { coins, sig }（コインの数・注文の分をそろえた印）
  mochiLook: 'bento2.mochi.look'          // 案内のもっちーの着せかえ { id, ver, src, color, url, meta }（へやで選んだ色と、装飾品の止まった絵）
};
