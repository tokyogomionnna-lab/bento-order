/**
 * fadeUp.js — お店・お弁当のカードを1枚ずつフェードアップで出す。
 * 速さは端末ごとに調整できる（設定ページの「UI」タブ・管理者のみ）。CSS変数 --fu-dur / --fu-gap / --fu-wait で反映する。
 */
import { KEYS } from './config.js';

export const FADE_DEFAULT = { dur: 900, gap: 40, wait: 200 }; // 動く時間・1枚ずつの間隔・横に滑り終わるまでの待ち（ミリ秒）

export function fadeSettings() {
  let v = null;
  try { v = JSON.parse(localStorage.getItem(KEYS.fadeAnim) || 'null'); } catch (e) { v = null; }
  return Object.assign({}, FADE_DEFAULT, v || {});
}

export function applyFadeVars() {
  const f = fadeSettings();
  const r = document.documentElement.style;
  r.setProperty('--fu-dur', f.dur + 'ms');
  r.setProperty('--fu-gap', f.gap + 'ms');
  r.setProperty('--fu-wait', f.wait + 'ms');
}

/** 保存して、すぐ反映する（画面は描き直さない＝スライダーを動かしている途中でも止まらない） */
export function saveFadeSettings(v) {
  try {
    if (v) localStorage.setItem(KEYS.fadeAnim, JSON.stringify(v));
    else localStorage.removeItem(KEYS.fadeAnim);
  } catch (e) { /* 保存できなくても今の画面には反映する */ }
  applyFadeVars();
}

/** grid の子要素（style="--i:番号" 付き）を順に出す。late=true なら横に滑り終わるのを待ってから */
export function fadeUpList(grid, late) {
  if (!grid) return;
  const cls = late ? 'fade-up-late' : 'fade-up-list';
  grid.classList.remove('fade-up-late', 'fade-up-list');
  void grid.offsetWidth;
  grid.classList.add(cls);
  const f = fadeSettings();
  // 全部出終わったら外す（独立した層を残さない）
  setTimeout(() => grid.classList.remove(cls), (late ? f.wait : 0) + grid.children.length * f.gap + f.dur + 80);
}
