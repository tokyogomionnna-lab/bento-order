/* sprites.js — もっちーレース：ドット絵 */
/** ドット絵のもっちー（足なし・すべって進む）。こま：0 ふつう／1 スパート（前のめり）／2 バテ（つぶれ気味） */
function kbSprites(h) {
  const K = KB.KIND[h.kind], wk = KB.CAP[h.no - 1], ol = h.kind === 'anko' ? '#2a1820' : '#6b5650', frames = [];
  for (let f = 0; f < 3; f++) {
    const cv = document.createElement('canvas'); cv.width = 26; cv.height = 20; const c = cv.getContext('2d');
    const P = (x, y, col) => { c.fillStyle = col; c.fillRect(x, y, 1, 1); };
    const rx = [10.5, 11.3, 10.2][f], ry = [7.6, 7.1, 8.0][f], cx = 12.5, cy = 19 - ry - 0.6;
    // スパートのときは上半分を前へずらして、前のめりに
    const lean = (y) => (f === 1 ? Math.max(0, Math.round((cy - y) / 4)) : 0);
    const inside = (x, y) => { const xx = x - lean(y); return ((xx + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1; };
    for (let y = 0; y < 20; y++) for (let x = 0; x < 26; x++) {
      if (!inside(x, y)) continue;
      const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
      P(x, y, edge ? ol : K.b);
    }
    const L = (x, y) => [x + lean(y), y], yy = Math.round(cy);
    // もちの下のかげ（ほんのり）
    for (let x = 4; x < 22; x++) { const y = 19 - 1; if (inside(x, y) && inside(x, y - 1) && !(!inside(x - 1, y) || !inside(x + 1, y))) P(x, y - 1, 'rgba(0,0,0,.08)'); }
    if (K.dots) for (const [x, y] of [[6, yy - 4], [11, yy - 5], [5, yy + 2], [16, yy + 4], [10, yy + 2], [19, yy - 2]]) if (inside(...L(x, y))) P(...L(x, y), K.dots);
    if (K.shine) { P(...L(7, yy - 4), '#fff3c8'); P(...L(8, yy - 5), '#fff3c8'); P(...L(9, yy - 5), '#fff3c8'); }
    if (K.nori) for (let y = yy - 7; y <= yy + 7; y++) for (const x of [10, 11]) if (inside(...L(x, y)) && inside(...L(x - 1, y)) && inside(...L(x + 1, y))) P(...L(x, y), '#2f3a2a');
    if (K.leaf) for (let x = 3; x <= 12; x++) { const y = yy + 5 + (x < 7 ? 0 : 1); if (inside(...L(x, y))) P(...L(x, y), '#5c9e5a'); }
    // 帽子（枠の色）＋つば
    const capHi = (() => { const v = parseInt(wk.slice(1), 16), m = (s) => Math.min(255, ((v >> s) & 255) + 90); return `rgb(${m(16)},${m(8)},${m(0)})`; })();
    const edge = (x, y) => !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
    for (let y = 0; y < 20; y++) for (let x = 0; x < 26; x++) {
      if (!inside(x, y) || edge(x, y)) continue;                      // ふちどりは残す（帽子が背景にとけない）
      const top = !inside(x, y - 4); if (top && x - lean(y) >= 9 && x - lean(y) <= 19 && y < cy - 2) P(x, y, edge(x, y - 1) || !inside(x, y - 2) ? capHi : wk);
    }
    { const y = Math.round(cy - ry + 3);
      for (let x = 19; x <= 23; x++) { const xx = x + lean(y); if (!inside(xx, y) || !edge(xx, y)) P(xx, y, wk); if (!inside(xx, y - 1)) P(xx, y - 1, ol); if (!inside(xx, y + 1)) P(xx, y + 1, ol); }
      P(24 + lean(y), y, ol); }
    // かお（右むき）
    const eye = K.eye || ol, ey = yy - 1;
    for (const ex of [16, 20]) { P(...L(ex, ey), eye); P(...L(ex, ey + 1), eye); }
    // まゆげ（2点ずつ。バテのときは、外がわが下がったハの字）
    for (const [x, y] of f === 2 ? [[16, ey - 2], [15, ey - 1], [20, ey - 2], [21, ey - 1]] : [[15, ey - 2], [16, ey - 2], [20, ey - 2], [21, ey - 2]]) P(...L(x, y), K.eye || '#46363a');
    P(...L(15, ey + 3), '#ff9fb8'); P(...L(21, ey + 3), '#ff9fb8');
    // ゼッケン
    c.fillStyle = '#fff'; c.fillRect(3 + lean(yy), yy - 2, 6, 8); c.fillStyle = ol;
    const g = KB_DIG[h.no]; for (let k = 0; k < 15; k++) if (g[k] === '1') c.fillRect(4 + lean(yy) + (k % 3), yy - 0 + Math.floor(k / 3), 1, 1);
    { const dd = c.getImageData(0, 0, 26, 20).data; let mx = 0; for (let y = 0; y < 20; y++) for (let x = 0; x < 26; x++) if (dd[(y * 26 + x) * 4 + 3] > 0 && x > mx) mx = x; cv.nose = mx + 1; }
    frames.push(cv);
    // 右回りの画面は左右を反転して描くので、ゼッケンの数字だけ先に反転しておく（反転したあと正しく読める）
    const cm = document.createElement('canvas'); cm.width = 26; cm.height = 20; const m = cm.getContext('2d'); m.drawImage(cv, 0, 0);
    m.fillStyle = '#fff'; m.fillRect(3 + lean(yy), yy - 2, 6, 8); m.fillStyle = ol;
    for (let k = 0; k < 15; k++) if (g[k] === '1') m.fillRect(7 + lean(yy) - (k % 3), yy - 0 + Math.floor(k / 3), 1, 1);
    cm.nose = cv.nose; (frames.m = frames.m || []).push(cm);
  }
  return frames;
}
const KB_GATE = [0, 2, 4, 6, 1, 3, 5, 7];   // ゲートに入る順（奇数番が先）
