/**
 * config.js — 設置ごとに変える値はここだけ
 */

// GAS をウェブアプリとしてデプロイしたときの URL（https://script.google.com/macros/s/.../exec）
export const API_URL = 'https://script.google.com/macros/s/AKfycbyraVKXDN51ZbSDrGa9G8Et63sEFxxA3wIdTtrj4BySiCRdZAUOyE_0QaSskIee76TN/exec';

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
  fadeAnim: 'bento2.ui.fadeAnim',     // カードのフェードアップの速さ（管理者のUIタブで調整）
  theme: 'bento2.ui.theme',           // 配色テーマ（端末ごと）
  design: 'bento2.ui.design',         // デザイン：'classic'（今の形）/ 'new'（新しい形・お試し）（端末ごと）
  customColors: 'bento2.ui.customColors', // 自分の色（3つまで）[{ pri, em, ok, bg, base }]（端末ごと）
  rankAnim: 'bento2.ui.rankAnim'           // 新しい形：ランキングの出方 { pat, gap, lag, hold }（端末ごと）
};
