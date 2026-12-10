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
  checksPrefix: 'bento2.checks.'
};
