/**
 * pages/mochiDrag.js — 設定 › もっちー › つまむ位置「もっちーをつまんだときの位置（全員）」（管理者）
 *
 *  もっちーをつまんで動かすとき、指からどれだけずらして表示するか（指で隠れないように）。全員共通。
 *  ・つまみ・−／＋（押しっぱなしで続けて変わる）で動かしている間は、この端末のもっちーで試せる（まだ保存しない）
 *  ・「保存する」で全員の分になる（サーバーの設定「もっちーのつまみ位置」＝ "左右,上下,速さ"。空なら初期値）
 *  ・設定画面を離れると、試していた値は保存されている値に戻る
 *  もっちー側の決まり（初期値・範囲・使い方）は js/mochi.js（DRAG_DEF・DRAG_RANGE・previewMochiDrag）
 */
import { icon } from '../icons.js';
import { DRAG_DEF, DRAG_RANGE, mochiDragSaved, previewMochiDrag, normMochiDrag } from '../mochi.js';

const LBL = { x: '左右', y: '上下', k: '追いつく速さ' };
const STEP = { x: 5, y: 5, k: 1 };
const LESS = { x: '左へ', y: '上へ', k: 'ゆっくり' }, MORE = { x: '右へ', y: '下へ', k: 'はやく' };
let draft = null;   // 動かしている途中の値（null なら保存されている値のまま）

const cur = () => draft || mochiDragSaved();
const same = (a, b) => a.x === b.x && a.y === b.y && a.k === b.k;
function text(k, v) {
  if (k === 'k') return String(v);
  if (v === 0) return '0px';
  return (k === 'x' ? (v < 0 ? '左へ ' : '右へ ') : (v < 0 ? '上へ ' : '下へ ')) + Math.abs(v) + 'px';
}
const defText = () => `${text('x', DRAG_DEF.x).replace(' ', '')}・${text('y', DRAG_DEF.y).replace(' ', '')}・速さ${DRAG_DEF.k}`;

export function mochiDragCardHtml() {
  const c = cur(), changed = !same(c, mochiDragSaved());
  return `<div class="card md-card"><div class="card-title">${icon('mochi')}もっちーをつまんだときの位置（全員）</div>
      <p class="small muted" style="margin-top:0">もっちーをつまんで動かすとき、指からどれだけずらして表示するか（指で隠れないように）。全員の画面に効きます。動かしている間は、この端末のもっちーで試せます。</p>
      ${['x', 'y', 'k'].map((k) => `<div class="md-row" data-k="${k}">
        <div class="md-top"><span>${LBL[k]}</span><b>${text(k, c[k])}</b></div>
        <div class="md-ctl"><button type="button" class="md-pm" data-k="${k}" data-d="${-STEP[k]}" aria-label="${LBL[k]}：${LESS[k]}">−</button>
          <input type="range" data-drag="${k}" min="${DRAG_RANGE[k][0]}" max="${DRAG_RANGE[k][1]}" step="1" value="${c[k]}" aria-label="${LBL[k]}">
          <button type="button" class="md-pm" data-k="${k}" data-d="${STEP[k]}" aria-label="${LBL[k]}：${MORE[k]}">＋</button></div>
      </div>`).join('')}
      <div class="row" style="margin-top:10px;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn sm outline" data-act="mdReset">${icon('refresh', 'sm')}初期値に戻す（${defText()}）</button>
        <button type="button" class="btn sm primary" data-act="mdSave" ${changed ? '' : 'disabled'}>${icon('check', 'sm')}保存する</button>
      </div>
    </div>`;
}

/** 値を変えて、画面の数字とつまみ・保存ボタンだけを直す（カード全体は描き直さない＝つまみを動かし続けられる） */
function setVal(root, k, v) {
  const c = Object.assign({}, cur()); c[k] = v;
  draft = normMochiDrag(c);
  previewMochiDrag(draft);
  const row = root.querySelector(`.md-row[data-k="${k}"]`);
  if (row) { row.querySelector('b').textContent = text(k, draft[k]); const r = row.querySelector('input'); if (Number(r.value) !== draft[k]) r.value = draft[k]; }
  const sv = root.querySelector('[data-act="mdSave"]');
  if (sv) sv.disabled = same(draft, mochiDragSaved());
}

/** admin.js の init から1回：つまみ・−／＋ の操作 */
export function bindMochiDrag(root) {
  root.addEventListener('input', (ev) => { const r = ev.target.closest('input[data-drag]'); if (r) setVal(root, r.dataset.drag, Number(r.value)); });
  let t1 = 0, t2 = 0;
  const stop = () => { clearTimeout(t1); clearInterval(t2); };
  root.addEventListener('pointerdown', (ev) => {
    const b = ev.target.closest('.md-pm'); if (!b) return;
    ev.preventDefault(); stop();
    const k = b.dataset.k, d = Number(b.dataset.d), step = () => setVal(root, k, cur()[k] + d);
    step();
    t1 = setTimeout(() => { t2 = setInterval(step, 90); }, 420);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((e) => root.addEventListener(e, stop, true));
  root.addEventListener('click', (ev) => { const b = ev.target.closest('.md-pm'); if (b && ev.detail === 0) setVal(root, b.dataset.k, cur()[b.dataset.k] + Number(b.dataset.d)); }); // キーボードで押したとき
}

/** 初期値に戻す（まだ保存しない） */
export function resetMochiDrag(root) { ['x', 'y', 'k'].forEach((k) => setVal(root, k, DRAG_DEF[k])); }
/** 保存する値（サーバーへ送る文字。初期値なら空） */
export function mochiDragValue() { const c = cur(); return same(c, DRAG_DEF) ? '' : `${c.x},${c.y},${c.k}`; }
/** 保存できた・設定画面を離れた：試していた値を捨てて、保存されている値に戻す */
export function endMochiDrag() { draft = null; previewMochiDrag(null); }
