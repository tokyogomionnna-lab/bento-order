/* machine.js — ガチャマシンの中の玉・カプセル */
/* =========================================================
 * 5. ガチャマシンの中の玉・カプセル
 * ========================================================= */
(function balls() {
  const pal = [['#ffb3c7', '#fff'], ['#8fc6ff', '#fff'], ['#ffd46b', '#fffaf0'], ['#8fe0c8', '#fff'], ['#c9b2ff', '#fff']];
  const xy = [[66, 152], [90, 156], [116, 156], [142, 154], [162, 146], [54, 134], [78, 134], [104, 136], [130, 136], [156, 132], [172, 122], [68, 114], [94, 114], [120, 115], [146, 113], [110, 94]];
  $('balls').innerHTML = xy.map(([x, y], i) => { const [a, b] = pal[i % pal.length]; return `<g transform="translate(${x},${y}) rotate(${(i * 37) % 360})"><circle r="14" fill="${b}" stroke="rgba(40,80,70,.22)"/><path d="M-14 0A14 14 0 0 1 14 0Z" fill="${a}"/><line x1="-14" x2="14" stroke="rgba(255,255,255,.85)" stroke-width="1.6"/><circle cx="-4" cy="-5" r="3" fill="rgba(255,255,255,.6)"/></g>`; }).join('');
})();
let capN = 0;
function capsule(r, size) {
  const u = 'cp' + (++capN);
  const top = { SR: ['#b3dbff', '#4d96ff', '#2a68c4'], SSR: ['#fff4bd', '#f0c04f', '#b88200'], UR: ['#ffb8d0', '#fff0a8', '#99e4ff'] }[r];
  const glow = { SR: 'rgba(77,150,255,.5)', SSR: 'rgba(240,190,60,.75)', UR: 'rgba(255,140,190,.85)' }[r];
  const band = { SR: '#d9ecff', SSR: '#fff2c2', UR: '#ffffff' }[r];
  return `<svg width="${size || '100%'}" height="${size || '100%'}" viewBox="0 0 120 120" style="overflow:visible;filter:drop-shadow(0 10px 22px ${glow})">
    <defs><linearGradient id="${u}t" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${top[0]}"/><stop offset=".55" stop-color="${top[1]}"/><stop offset="1" stop-color="${top[2]}"/></linearGradient>
    <linearGradient id="${u}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(255,255,255,.92)"/><stop offset="1" stop-color="rgba(222,236,246,.72)"/></linearGradient></defs>
    <g class="cb"><path d="M12 60A48 48 0 0 0 108 60Z" fill="url(#${u}t)" stroke="rgba(255,255,255,.8)" stroke-width="2"/><path d="M22 76C30 92 46 100 62 100" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="5" stroke-linecap="round"/><path d="M12 60L108 60" stroke="${band}" stroke-width="5"/></g>
    <g class="ct"><path d="M12 60A48 48 0 0 1 108 60Z" fill="url(#${u}b)" stroke="rgba(170,190,200,.7)" stroke-width="2"/><path d="M22 58C24 40 40 26 60 24" fill="none" stroke="rgba(190,215,230,.45)" stroke-width="3" stroke-linecap="round"/>
      <path d="M26 44C32 28 48 20 66 22" fill="none" stroke="rgba(255,255,255,.65)" stroke-width="6" stroke-linecap="round"/>
      <circle cx="60" cy="60" r="12" fill="#ffffff" stroke="${band === '#ffffff' ? '#ffb8d0' : band}" stroke-width="3"/><text x="60" y="64.5" text-anchor="middle" font-size="13" font-weight="900" fill="#b8955a">も</text></g>
    <g class="ck"><path d="M60 15L53 34L67 45L55 60L69 78L58 103" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" style="filter:drop-shadow(0 0 8px #ffe680)"/><path d="M26 44L45 48L55 60L78 52L96 42" fill="none" stroke="#fff3b8" stroke-width="2.5" stroke-linecap="round"/></g>
  </svg>`;
}
