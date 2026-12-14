/**
 * rankFx.js — 新しい形：ランキングの出し方（履歴のランキングと、設定の「ランキングの出方」の見本で共通）
 *
 *  - 順位の丸いバッジを、下の順位から1枚ずつ「叩きつける」ように置く（カードゲーム風）。
 *    置く間隔は「一定・だんだん遅く・だんだん速く」と「基本の間隔」で決める。
 *  - お弁当名などは、バッジが置かれてから「バッジ→お弁当」の時間だけ遅れて出る（上位ほどゆっくり大きく）。
 *  - 1位は2位まで出てから「1位の溜め」だけ待って出る。帯の背景が付き、左から右へ光が走る。
 *  - 光は、表示したあとも一定の間隔（SHINE_EVERY）で走り続ける（ランキングが画面にある間だけ）。
 *  設定は端末ごと（設定ページの「UI」タブ・管理者のみ）。
 */
import { KEYS } from './config.js';

export const RANK_DEFAULT = { pat: 'slow', gap: 60, lag: 300, hold: 500 };
export const RANK_PATTERNS = [['even', '一定'], ['slow', 'だんだん遅く'], ['fast', 'だんだん速く']];
const SHINE_EVERY = 4000; // 光が走る間隔（ミリ秒）
const SHINE_MS = 750;

export function rankSettings() {
  let v = null;
  try { v = JSON.parse(localStorage.getItem(KEYS.rankAnim) || 'null'); } catch (e) { v = null; }
  const r = Object.assign({}, RANK_DEFAULT, v || {});
  if (!RANK_PATTERNS.some(([k]) => k === r.pat)) r.pat = RANK_DEFAULT.pat;
  return r;
}
export function saveRankSettings(v) {
  try {
    if (v) localStorage.setItem(KEYS.rankAnim, JSON.stringify(v));
    else localStorage.removeItem(KEYS.rankAnim);
  } catch (e) { /* 保存できなくても今の画面では使う */ }
}

const reduced = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

/** 下から i 枚目を置く時刻。だんだん遅く＝間隔が 0.5倍→1.8倍、だんだん速く＝その逆 */
function dropTimes(n, gap, pat) {
  const t = [0];
  for (let i = 1; i < n; i++) {
    const f = n > 2 ? (i - 1) / (n - 2) : 0;
    const k = pat === 'even' ? 1 : pat === 'slow' ? 0.5 + f * 1.3 : 1.8 - f * 1.3;
    t.push(t[i - 1] + gap * k);
  }
  return t;
}

function anim(node, kf, o) { if (node && node.animate) return node.animate(kf, Object.assign({ fill: 'both' }, o)); return null; }

function showName(row, ms, kind) {
  const dur = kind === 'top1' ? 1000 : kind === 'top' ? 650 : 380;
  const kf = kind === 'top1' ? [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1.12)', offset: 0.6 }, { opacity: 1, transform: 'none' }]
    : kind === 'top' ? [{ opacity: 0, transform: 'translateX(-14px) scale(.9)' }, { opacity: 1, transform: 'none' }]
      : [{ opacity: 0, transform: 'translateX(-10px)' }, { opacity: 1, transform: 'none' }];
  const ease = kind === 'top1' ? 'cubic-bezier(.2,1.3,.4,1)' : 'cubic-bezier(.2,.8,.3,1)';
  row.querySelectorAll('.nm, .bar, .cnt').forEach((n) => anim(n, kf, { duration: dur, delay: ms, easing: ease }));
  anim(row.querySelector('.bar i'), [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 600, delay: ms + 150, easing: 'ease-out' });
  if (kind === 'top1') {
    anim(row, [{ backgroundColor: 'rgba(0,0,0,0)' }, { backgroundColor: getComputedStyle(row).backgroundColor }], { duration: 400, delay: ms, fill: 'backwards' });
    shine(row, ms + 450);
  }
}

/** 1位の帯を左から右へ光が走る */
function shine(row, delay) {
  const s = row.querySelector('.rk-shn');
  anim(s, [{ transform: 'translateX(-120%)' }, { transform: 'translateX(260%)' }], { duration: SHINE_MS, delay: delay || 0, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'none' });
}

/**
 * 再生する。戻り値は全部出終わるまでの時間（ミリ秒）。動きを減らす設定の端末では何もしない（0）
 * @param {HTMLElement} listEl .rk-list
 * @param {number} base 始めるまでの待ち（面が横に滑り終わるのを待つなど）
 */
export function playRank(listEl, base, opt) {
  if (!listEl || reduced()) return 0;
  const s = Object.assign(rankSettings(), opt || {});
  const rows = [...listEl.querySelectorAll('.rk-row')].reverse(); // 下の順位から
  const n = rows.length;
  if (!n) return 0;
  listEl.querySelectorAll('*').forEach((x) => { if (x.getAnimations) x.getAnimations().forEach((a) => a.cancel()); }); // 再生中にもう一度なら最初から
  const tt = dropTimes(n, s.gap, s.pat);
  rows.forEach((r, i) => anim(r.querySelector('.no'), [
    { transform: 'translateY(-60px) rotateX(75deg) scale(1.6)', opacity: 0 },
    { transform: 'translateY(0) rotateX(0deg) scale(.9)', opacity: 1, offset: 0.7 },
    { transform: 'scale(1.06)', offset: 0.85 },
    { transform: 'none', opacity: 1 }
  ], { duration: 420, delay: base + tt[i], easing: 'cubic-bezier(.5,0,.6,1)' }));
  let t = 0, end = 0;
  const firsts = [];
  rows.forEach((r, i) => {
    const rank = Number(r.dataset.rank);
    if (rank === 1) { firsts.push([r, i]); return; }
    const at = Math.max(tt[i] + s.lag, t);
    showName(r, base + at, rank <= 3 ? 'top' : 'low');
    t = at + (rank <= 3 ? 380 : 140);
    end = Math.max(end, at + (rank <= 3 ? 650 : 380) + 750);
  });
  if (firsts.length) {
    const last = firsts.reduce((m, [, i]) => Math.max(m, tt[i]), 0);
    const at = Math.max(t, last + s.lag) + s.hold;
    firsts.forEach(([r]) => showName(r, base + at, 'top1'));
    end = Math.max(end, at + 450 + SHINE_MS);
  }
  return base + Math.max(end, tt[n - 1] + 420);
}

/** 1位の光を一定の間隔で走らせ続ける（listEl が画面から外れたら止まる）。start は最初に走らせるまでの待ち */
export function keepShining(listEl, start) {
  if (!listEl || reduced() || listEl._shineT) return;
  const tick = () => {
    if (!listEl.isConnected) { clearTimeout(listEl._shineT); listEl._shineT = 0; return; }
    if (!document.hidden) listEl.querySelectorAll('.rk-row[data-rank="1"]').forEach((r) => shine(r, 0));
    listEl._shineT = setTimeout(tick, SHINE_EVERY);
  };
  listEl._shineT = setTimeout(tick, Math.max(0, start || 0) + SHINE_EVERY);
}
