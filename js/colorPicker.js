/**
 * colorPicker.js — 自分の色を選ぶ画面（色相・彩度・明度のバー ＋ HEX・RGB の入力）
 *
 *  openColorPicker({ title, value: '#rrggbb', onPick(hex) })
 *  - 開いたとき、3本のバーのつまみは今の色の位置から始まる。
 *  - バーを動かすと、HEX と RGB の数字がその場で変わる。HEX・RGB を入れると、バーがその位置に動く。
 *  - 「この色にする」で onPick。キャンセル・×・外側のタップでは何も変えない。
 */
import { openSheet } from './ui.js';
import { esc } from './util.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const hex2 = (n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
export function rgbToHex(r, g, b) { return '#' + hex2(r) + hex2(g) + hex2(b); }
export function hexToRgb(h) {
  const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(String(h || '').trim());
  if (!m) return null;
  let x = m[1];
  if (x.length === 3) x = x.split('').map((c) => c + c).join('');
  return { r: parseInt(x.slice(0, 2), 16), g: parseInt(x.slice(2, 4), 16), b: parseInt(x.slice(4, 6), 16) };
}
/** h: 0〜360, s・v: 0〜100 */
export function hsvToRgb(h, s, v) {
  s /= 100; v /= 100;
  const c = v * s, hh = (h % 360) / 60, x = c * (1 - Math.abs((hh % 2) - 1)), m = v - c;
  let r = 0, g = 0, b = 0;
  if (hh < 1) [r, g, b] = [c, x, 0];
  else if (hh < 2) [r, g, b] = [x, c, 0];
  else if (hh < 3) [r, g, b] = [0, c, x];
  else if (hh < 4) [r, g, b] = [0, x, c];
  else if (hh < 5) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return { r: Math.round((r + m) * 255), g: Math.round((g + m) * 255), b: Math.round((b + m) * 255) };
}
/** 色相が決まらない色（灰色・黒）は keepH をそのまま使う（つまみが勝手に飛ばないように） */
export function rgbToHsv(r, g, b, keepH) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = keepH || 0;
  if (d > 0) {
    if (mx === r) h = 60 * (((g - b) / d) % 6);
    else if (mx === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
    if (h < 0) h += 360;
  }
  return { h: Math.round(h), s: Math.round(mx ? d / mx * 100 : 0), v: Math.round(mx * 100) };
}

export function openColorPicker(opt) {
  const start = hexToRgb(opt.value) || { r: 0, g: 0, b: 0 };
  const startHex = rgbToHex(start.r, start.g, start.b);
  let hsv = rgbToHsv(start.r, start.g, start.b, 0);
  let rgb = { ...start };
  const html = `<div class="cp">
      <div class="cp-prev"><span class="cp-new" style="background:${startHex}"></span><span class="cp-old" style="background:${startHex}" title="元の色"><small>元の色</small></span></div>
      ${['h', 's', 'v'].map((k) => `<label class="cp-row"><span class="cp-lb">${{ h: '色相', s: '彩度', v: '明度' }[k]}</span>
        <input type="range" class="cp-rng" data-hsv="${k}" min="0" max="${k === 'h' ? 360 : 100}" step="1" value="${hsv[k]}" aria-label="${{ h: '色相', s: '彩度', v: '明度' }[k]}">
        <span class="cp-val" data-val="${k}">${hsv[k]}</span></label>`).join('')}
      <div class="cp-ins">
        <label class="cp-in hex"><span>HEX</span><input type="text" data-hex inputmode="text" autocapitalize="off" autocomplete="off" spellcheck="false" maxlength="7" value="${esc(startHex.toUpperCase())}"></label>
        ${['r', 'g', 'b'].map((k) => `<label class="cp-in"><span>${k.toUpperCase()}</span><input type="number" data-rgb="${k}" inputmode="numeric" min="0" max="255" step="1" value="${start[k]}"></label>`).join('')}
      </div>
      <p class="cp-err small" hidden></p>
    </div>`;
  const handle = openSheet({
    title: opt.title || '色を選ぶ',
    html,
    actions: [{ label: 'キャンセル', kind: 'ghost', value: false }, { label: 'この色にする', kind: 'primary', value: 'ok' }],
    onAction: (v) => {
      if (v === 'ok' && opt.onPick) opt.onPick(rgbToHex(rgb.r, rgb.g, rgb.b));
      return true;
    }
  });
  const root = handle.el;
  const q = (s) => root.querySelector(s);
  const err = q('.cp-err');
  const paint = (from) => {
    const hex = rgbToHex(rgb.r, rgb.g, rgb.b);
    q('.cp-new').style.background = hex;
    ['h', 's', 'v'].forEach((k) => {
      if (from !== 'hsv') q(`[data-hsv="${k}"]`).value = hsv[k];
      q(`[data-val="${k}"]`).textContent = hsv[k];
    });
    if (from !== 'hex') q('[data-hex]').value = hex.toUpperCase();
    if (from !== 'rgb') ['r', 'g', 'b'].forEach((k) => { q(`[data-rgb="${k}"]`).value = rgb[k]; });
    // バーの色：彩度は灰色→その色、明度は黒→その色
    const full = hsvToRgb(hsv.h, 100, 100), pure = rgbToHex(full.r, full.g, full.b);
    const atV = hsvToRgb(hsv.h, 0, hsv.v), grey = rgbToHex(atV.r, atV.g, atV.b);
    const atS = hsvToRgb(hsv.h, hsv.s, 100), bright = rgbToHex(atS.r, atS.g, atS.b);
    const vS = hsvToRgb(hsv.h, 100, hsv.v);
    q('[data-hsv="s"]').style.background = `linear-gradient(90deg, ${grey}, ${rgbToHex(vS.r, vS.g, vS.b)})`;
    q('[data-hsv="v"]').style.background = `linear-gradient(90deg, #000000, ${bright})`;
    q('[data-hsv="h"]').style.setProperty('--thumb', pure);
    err.hidden = true;
  };
  root.addEventListener('input', (ev) => {
    const t = ev.target;
    if (t.hasAttribute('data-hsv')) {
      hsv = { ...hsv, [t.getAttribute('data-hsv')]: Number(t.value) };
      rgb = hsvToRgb(hsv.h, hsv.s, hsv.v);
      paint('hsv');
    } else if (t.hasAttribute('data-hex')) {
      const c = hexToRgb(t.value);
      if (!c || t.value.replace('#', '').length !== 6) return; // 6けた入るまで待つ
      rgb = c; hsv = rgbToHsv(c.r, c.g, c.b, hsv.h);
      paint('hex');
    } else if (t.hasAttribute('data-rgb')) {
      const n = Number(t.value);
      if (t.value === '' || !Number.isFinite(n)) return;
      rgb = { ...rgb, [t.getAttribute('data-rgb')]: clamp(Math.round(n), 0, 255) };
      hsv = rgbToHsv(rgb.r, rgb.g, rgb.b, hsv.h);
      paint('rgb');
    }
  });
  // 入力欄から離れたとき、正しくない値は今の色に戻して知らせる
  root.addEventListener('change', (ev) => {
    const t = ev.target;
    if (t.hasAttribute('data-hex')) {
      const v = t.value.trim();
      const c = hexToRgb(v);
      if (!c) { err.textContent = 'HEX は #FF8800 のように、0〜9 と A〜F の6けたで入れてください。'; err.hidden = false; t.value = rgbToHex(rgb.r, rgb.g, rgb.b).toUpperCase(); return; }
      rgb = c; hsv = rgbToHsv(c.r, c.g, c.b, hsv.h); paint('');
    } else if (t.hasAttribute('data-rgb')) {
      const n = Number(t.value);
      const bad = t.value === '' || !Number.isFinite(n) || n < 0 || n > 255;
      paint('');
      if (bad) { err.textContent = 'R・G・B は 0〜255 の数字で入れてください。'; err.hidden = false; }
    }
  });
  paint('');
  return handle;
}
