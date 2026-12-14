/**
 * reel.js — スロットのリールのように、変わった文字だけを縦に入れ替える（日付・月の表示）。
 * 変わる文字以外は一切動かない作り：
 *  ・いつも同じ形（1文字ずつの枠）で描く（reelHtml）。描き直しても見た目は1ピクセルも変わらない
 *  ・数字はすべて同じ幅（tabular-nums）。月・日の数字は2桁の枠に右寄せ（1桁のときは数字1つ分の空白）
 *  ・動き終わってもそのままの形（読み上げ用の文字は aria-label、幅を決める文字は CSS で出すので文字が重ならない）
 *   reelSwap(el, oldSegs, newSegs, dir)  dir: 1 = 次へ（古い文字が上へ・新しい文字が下から）/ -1 = 前へ（その逆）
 */
const DUR = 360; // ふつうの速さ（弾まずに止まる）
const FS = ' '; // 数字1つ分の空白

function reduced() { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** 数字の区切りは2桁の枠にそろえる */
export function pad2(n) { const s = String(n); return s.length >= 2 ? s : FS.repeat(2 - s.length) + s; }

function cellHtml(ch) { return `<span class="rl-c"><span class="rl-sz" data-c="${esc(ch)}"></span><span class="rl-t">${esc(ch)}</span></span>`; }

/** いつもの形で描く（segs を区切りごとに1文字ずつの枠に） */
export function reelHtml(segs) {
  return `<span class="reel" aria-label="${esc(segs.join('').replace(/ /g, ''))}"><span aria-hidden="true" class="rl-in">${segs.map((t) => `<span class="rl-g">${[...t].map(cellHtml).join('')}</span>`).join('')}</span></span>`;
}

function roll(c, to, dir) {
  c.querySelectorAll('.rl-out').forEach((x) => x.remove());
  const old = c.querySelector('.rl-t');
  const nw = document.createElement('span');
  nw.className = 'rl-t';
  nw.textContent = to;
  c.querySelector('.rl-sz').setAttribute('data-c', to);
  c.appendChild(nw);
  const s = dir < 0 ? 1 : -1; // 前へ：下へ消える（+）／次へ：上へ消える（-）
  if (old) {
    old.classList.add('rl-out');
    const a = old.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${s * 100}%)` }], { duration: DUR * 0.7, easing: 'ease-in', fill: 'forwards' });
    a.onfinish = () => old.remove();
    a.oncancel = () => old.remove();
  }
  nw.animate([{ transform: `translateY(${-s * 100}%)` }, { transform: 'translateY(0)' }], { duration: DUR, easing: 'ease-out' });
}

/** el の中のリールを oldSegs の形にしてから、変わった文字だけ newSegs へ入れ替える */
export function reelSwap(el, oldSegs, newSegs, dir) {
  if (!el) return;
  const can = oldSegs && oldSegs.length === newSegs.length && oldSegs.every((t, i) => [...t].length === [...newSegs[i]].length);
  if (!can || reduced() || !el.animate) { el.innerHTML = reelHtml(newSegs); return; }
  el.innerHTML = reelHtml(oldSegs);
  el.querySelector('.reel').setAttribute('aria-label', newSegs.join('').replace(/ /g, ''));
  const groups = el.querySelectorAll('.rl-g');
  newSegs.forEach((t, i) => {
    const o = [...oldSegs[i]], n = [...t];
    const cells = groups[i].querySelectorAll(':scope > .rl-c');
    n.forEach((ch, j) => { if (o[j] !== ch) roll(cells[j], ch, dir); });
  });
}
