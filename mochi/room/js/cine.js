/* cine.js — 演出（取り出し口のアップなど） */
/* =========================================================
 * 8. 演出制御
 * ========================================================= */
function wait(ms, id) { return new Promise((res, rej) => { if (S.run !== id || S.skippedRun === id) { rej('skipped'); return; } const tm = setTimeout(() => (S.run !== id || S.skippedRun === id ? rej('skipped') : res()), ms); S.skip = () => { clearTimeout(tm); rej('skipped'); }; }); }
const flash = () => { const w = $('wf'); w.classList.remove('on'); void w.offsetWidth; w.classList.add('on'); };
const shake = (h) => { const c = $('cine'); c.classList.remove('shL', 'shH'); void c.offsetWidth; c.classList.add(h ? 'shH' : 'shL'); };
function cut(r, k, m) { $('cutK').textContent = k; $('cutM').textContent = m; $('cut').className = 'cut ' + r + ' on'; }
function resetCine() {
  $('machine').classList.remove('shake', 'jam', 'gold'); $('handle').classList.remove('spin', 'jamspin', 'glow'); $('balls').classList.remove('agi'); $('flap').classList.remove('open');
  $('cine').classList.remove('on', 'shL', 'shH', 'nega'); $('bd').className = 'bd'; $('bd').style.opacity = ''; $('cut').className = 'cut';
  $('pc').classList.remove('on'); $('pcLine').classList.remove('fl'); $('pcCv').classList.remove('rv'); $('pcTx').classList.remove('rv');
  $('hc').className = 'hc'; $('hc').innerHTML = ''; $('sres').classList.remove('on', 'pickup'); $('sbody').innerHTML = '';
  $('par').classList.remove('on', 'done'); $('pg').innerHTML = ''; $('parDup').textContent = ''; $('parSub').textContent = '';
  $('wf').classList.remove('on');
  S.resultReady = false; S.inNewPickup = false; S.newPickupTap = null;
  $('flap').classList.remove('rattle', 'rattle2'); $('balls').classList.remove('rain'); $('dot3').classList.remove('on');
  camera(false); CU.hide(); document.querySelectorAll('.mcap').forEach((e) => e.remove()); $('hc').style.clipPath = '';
}
liveMochi($('pcCv'), { sil: true });

/* camera() は「13. もっちーのへや」で定義 */

/* ---- 取り出し口のアップ（3D斜め視点SVG：静的背景キャッシュでチラつき防止） ---- */
const CU = (() => {
  const svg = $('closeSvg'), box = $('close');
  const CY = 0.42;
  const YAW = 0.52, PITCH = 0.2, F = 560;
  let W = 390, Hh = 700, K = 1, light = '', flapA = 0, flapA2 = 0, flapV = 0, rattle = 0, balls = [], lastT = 0;
  let builtKey = '', gLight = null, gBack = null, gMid = null, gFlap = null, gNear = null;
  const cy0 = Math.cos(YAW), sy0 = Math.sin(YAW), cp = Math.cos(PITCH), sp = Math.sin(PITCH);
  function P(X, Y, Z) {
    const x1 = X * cy0 - Z * sy0, z1 = X * sy0 + Z * cy0;
    const y2 = Y * cp + z1 * sp, z2 = -Y * sp + z1 * cp;
    const k = F / (F - z2);
    return [W / 2 + x1 * k * K, Hh * CY + y2 * k * K, k * K];
  }
  const D = (X, Y, Z) => { const x1 = X * cy0 - Z * sy0, z1 = X * sy0 + Z * cy0; return [x1, Y * cp + z1 * sp, -Y * sp + z1 * cp]; };
  const pts = (arr) => arr.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
  function rr(x0, y0, x1, y1, r, z, n) { const o = [], q = n || 6; const C = [[x1 - r, y0 + r, -Math.PI / 2], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, Math.PI / 2], [x0 + r, y0 + r, Math.PI]]; C.forEach(([cx, cy, a0]) => { for (let i = 0; i <= q; i++) { const a = a0 + (i / q) * Math.PI / 2; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, z]); } }); return o; }
  const proj = (arr) => arr.map(([x, y, z]) => P(x, y, z));
  const OPEN = { x0: -63, y0: -37, x1: 63, y1: 37, r: 15 }, DEPTH = 62;
  const LC = { SR: ['#cfe6ff', '#4d96ff'], SSR: ['#fff6c8', '#ffc531'], UR: ['#ffffff', '#ff8fc0'] };
  const TOPC = { SR: ['#b3dbff', '#4d96ff', '#2a68c4'], SSR: ['#fff4bd', '#f0c04f', '#b88200'], UR: ['#ffb8d0', '#fff0a8', '#99e4ff'] };
  const BAND = { SR: '#d9ecff', SSR: '#fff2c2', UR: '#ffffff' };
  const RIM = { '': '', SR: '#8cc4ff', SSR: '#ffd75e', UR: '#ff9fd0' };
  const nrm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  function orient(q) {
    const c = Math.cos(q.phi), s_ = Math.sin(q.phi);
    let p = D(0, -c, s_), f = D(0, s_, c);
    if (q.w) { p = nrm([lerp(p[0], 0, q.w), lerp(p[1], -1, q.w), lerp(p[2], 0, q.w)]); f = nrm([lerp(f[0], 0, q.w), lerp(f[1], 0, q.w), lerp(f[2], 1, q.w)]); }
    const d = f[0] * p[0] + f[1] * p[1] + f[2] * p[2]; f = nrm([f[0] - d * p[0], f[1] - d * p[1], f[2] - d * p[2]]);
    return [p, f];
  }
  function pushAng(q) { const front = q.Z + q.R; if (front < -5) return 0; const tipY = q.Y - q.R * 0.2; return Math.min(1.45, Math.max(0, Math.acos(Math.max(-1, Math.min(1, (tipY - (OPEN.y0 + 1)) / 66))) * Math.min(1, (front + 5) / 26) + (q.Z > 0 ? 0.25 : 0))); }
  function scrOf(q) { if (q.scr) return q.scr; const c = P(q.X, q.Y, q.Z); return [c[0], c[1], q.R * c[2]]; }
  function shadowSvg(q) {
    if (q.scr && q.shA == null) return '';
    const sy = q.Z <= 28 ? OPEN.y1 : 112, hgt = Math.max(0, sy - (q.Y + q.R)), a = (q.shA == null ? 1 : q.shA) * Math.max(0, 1 - hgt / 120) * (q.Z < 0 ? 0.6 : 0.85);
    if (a <= 0.02) return '';
    const rr_ = q.R * (0.85 - Math.min(0.3, hgt / 300)), o = []; for (let i = 0; i < 18; i++) { const an = i / 18 * Math.PI * 2; o.push(P(q.X + Math.cos(an) * rr_, sy, q.Z + Math.sin(an) * rr_)); }
    return `<polygon points="${pts(o)}" fill="rgba(10,25,20,${(0.45 * a).toFixed(3)})"/>`;
  }
  function ballSvg(q) {
    let [cx, cy, r] = scrOf(q), [p, f] = orient(q), topId = `cub_${q.r}_t`;
    const jx = q.vib ? (Math.random() - 0.5) * 6 : 0, jy = q.vib ? (Math.random() - 0.5) * 6 : 0;
    let g = `<g transform="translate(${(cx + jx).toFixed(1)},${(cy + jy).toFixed(1)})">`;
    g += `<circle r="${r.toFixed(1)}" fill="rgba(236,246,252,.82)"/>`;
    p = [-p[0], -p[1], -p[2]];                        // 色つきは下がわ
    const pl = Math.hypot(p[0], p[1]), b = r * Math.abs(p[2]);
    let seam = '';
    if (pl < 0.02) { if (p[2] > 0) g += `<circle r="${r.toFixed(1)}" fill="url(#${topId})"/>`; }
    else {
      const ang = Math.atan2(p[1], p[0]) * 180 / Math.PI, sw = p[2] > 0 ? 1 : 0;
      g += `<g transform="rotate(${ang.toFixed(2)})"><path d="M0,${(-r).toFixed(1)}A${r.toFixed(1)},${r.toFixed(1)} 0 0 1 0,${r.toFixed(1)}A${b.toFixed(1)},${r.toFixed(1)} 0 0 ${sw} 0,${(-r).toFixed(1)}Z" fill="url(#${topId})"/></g>`;
      seam = `<g transform="rotate(${ang.toFixed(2)})"><path d="M0,${r.toFixed(1)}A${b.toFixed(1)},${r.toFixed(1)} 0 0 ${sw} 0,${(-r).toFixed(1)}" fill="none" stroke="${BAND[q.r]}" stroke-width="${(r * 0.09).toFixed(1)}"/><path d="M0,${r.toFixed(1)}A${b.toFixed(1)},${r.toFixed(1)} 0 0 ${sw} 0,${(-r).toFixed(1)}" fill="none" stroke="rgba(110,135,128,.45)" stroke-width="${(r * 0.02).toFixed(1)}" transform="translate(${(sw ? 1 : -1) * r * 0.045},0)"/></g>`;
    }
    g += seam;
    if (f[2] > 0.04) {
      const e = cross(f, [-p[0], -p[1], -p[2]]), dn = [p[0], p[1]], rho = r * 0.25, px = f[0] * r * Math.sqrt(1 - 0.06), py = f[1] * r * Math.sqrt(1 - 0.06);
      g += `<g transform="matrix(${(e[0] * rho).toFixed(3)},${(e[1] * rho).toFixed(3)},${(dn[0] * rho).toFixed(3)},${(dn[1] * rho).toFixed(3)},${px.toFixed(1)},${py.toFixed(1)})" opacity="${Math.min(1, f[2] * 4).toFixed(2)}"><circle r="1" fill="#fff" stroke="${q.r === 'UR' ? '#ffb8d0' : BAND[q.r]}" stroke-width=".25"/><text y=".36" text-anchor="middle" font-size="1.08" font-weight="900" fill="#b8955a" font-family="sans-serif">も</text></g>`;
    }
    g += `<circle r="${r.toFixed(1)}" fill="url(#cub_shade)"/>`;
    g += `<ellipse cx="${(-r * 0.36).toFixed(1)}" cy="${(-r * 0.42).toFixed(1)}" rx="${(r * 0.22).toFixed(1)}" ry="${(r * 0.12).toFixed(1)}" transform="rotate(-35 ${(-r * 0.36).toFixed(1)} ${(-r * 0.42).toFixed(1)})" fill="#fff" opacity=".8"/>`;
    if (q.crack) {
      g += `<g style="filter:drop-shadow(0 0 7px #ffe680)">
        <path d="M0,${(-r * 0.86).toFixed(1)} L${(-r * 0.15).toFixed(1)},${(-r * 0.34).toFixed(1)} L${(r * 0.17).toFixed(1)},${(-r * 0.08).toFixed(1)} L${(-r * 0.11).toFixed(1)},${(r * 0.22).toFixed(1)} L${(r * 0.18).toFixed(1)},${(r * 0.56).toFixed(1)} L${(-r * 0.05).toFixed(1)},${(r * 0.88).toFixed(1)}" fill="none" stroke="#fff" stroke-width="${Math.max(2, r * 0.075).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M${(-r * 0.65).toFixed(1)},${(-r * 0.24).toFixed(1)} L${(-r * 0.22).toFixed(1)},${(-r * 0.14).toFixed(1)} L${(r * 0.17).toFixed(1)},${(-r * 0.08).toFixed(1)} L${(r * 0.62).toFixed(1)},${(-r * 0.32).toFixed(1)}" fill="none" stroke="#fff3b8" stroke-width="${Math.max(1.5, r * 0.05).toFixed(1)}" stroke-linecap="round"/>
      </g>`;
    }
    const dark = Math.max(0, Math.min(1, -q.Z / 45)) * 0.4;
    if (dark > 0.01) g += `<circle r="${r.toFixed(1)}" fill="#08130f" opacity="${dark.toFixed(2)}"/>`;
    if (RIM[light] && q.Z < 40) g += `<circle r="${(r * 0.97).toFixed(1)}" fill="none" stroke="${RIM[light]}" stroke-width="${(r * 0.06).toFixed(1)}" opacity="${(0.35 + 0.45 * (dark / 0.4)).toFixed(2)}"/>`;
    g += `<circle r="${r.toFixed(1)}" fill="none" stroke="rgba(90,115,108,.35)" stroke-width="${Math.max(1, r * 0.018).toFixed(1)}"/>`;
    return g + '</g>';
  }
  function buildStatic() {
    svg.setAttribute('viewBox', `0 0 ${W} ${Hh}`);
    let h = `<defs>
      <linearGradient id="cuBody" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".7" stop-color="#f2ede3"/><stop offset="1" stop-color="#e2dbcd"/></linearGradient>
      <linearGradient id="cuSide" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ddd5c6"/><stop offset="1" stop-color="#c9c0ae"/></linearGradient>
      <radialGradient id="cuFloor"><stop offset="0" stop-color="rgba(20,40,34,.35)"/><stop offset="1" stop-color="rgba(20,40,34,0)"/></radialGradient>
      <radialGradient id="cuLightSR"><stop offset="0" stop-color="${LC.SR[0]}"/><stop offset=".55" stop-color="${LC.SR[1]}" stop-opacity=".75"/><stop offset="1" stop-color="${LC.SR[1]}" stop-opacity="0"/></radialGradient>
      <radialGradient id="cuLightSSR"><stop offset="0" stop-color="${LC.SSR[0]}"/><stop offset=".55" stop-color="${LC.SSR[1]}" stop-opacity=".75"/><stop offset="1" stop-color="${LC.SSR[1]}" stop-opacity="0"/></radialGradient>
      <radialGradient id="cuLightUR"><stop offset="0" stop-color="${LC.UR[0]}"/><stop offset=".55" stop-color="${LC.UR[1]}" stop-opacity=".75"/><stop offset="1" stop-color="${LC.UR[1]}" stop-opacity="0"/></radialGradient>
      <linearGradient id="cuGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0bc"/><stop offset=".45" stop-color="#e9c366"/><stop offset="1" stop-color="#c0943c"/></linearGradient>
      <linearGradient id="cub_SR_t" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${TOPC.SR[0]}"/><stop offset=".55" stop-color="${TOPC.SR[1]}"/><stop offset="1" stop-color="${TOPC.SR[2]}"/></linearGradient>
      <linearGradient id="cub_SSR_t" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${TOPC.SSR[0]}"/><stop offset=".55" stop-color="${TOPC.SSR[1]}"/><stop offset="1" stop-color="${TOPC.SSR[2]}"/></linearGradient>
      <linearGradient id="cub_UR_t" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${TOPC.UR[0]}"/><stop offset=".55" stop-color="${TOPC.UR[1]}"/><stop offset="1" stop-color="${TOPC.UR[2]}"/></linearGradient>
      <radialGradient id="cub_shade" cx=".5" cy=".5" r=".5" fx=".32" fy=".28"><stop offset="0" stop-color="#fff" stop-opacity=".75"/><stop offset=".28" stop-color="#fff" stop-opacity=".12"/><stop offset=".62" stop-color="#0b1f1a" stop-opacity="0"/><stop offset=".9" stop-color="#0b1f1a" stop-opacity=".2"/><stop offset="1" stop-color="#0b1f1a" stop-opacity=".38"/></radialGradient>
      <radialGradient id="cuVig" cx="50%" cy="${CY * 100}%" r="75%"><stop offset=".35" stop-color="#0a1412" stop-opacity="0"/><stop offset="1" stop-color="#0a1412" stop-opacity=".6"/></radialGradient>
      <clipPath id="cuOpen"><polygon points="${pts(proj(rr(OPEN.x0, OPEN.y0, OPEN.x1, OPEN.y1, OPEN.r, 0)))}"/></clipPath>
    </defs>`;
    h += `<rect x="0" y="0" width="${W}" height="${Hh}" fill="#e8efec"/>`;
    h += `<polygon points="${pts(proj([[-2000, 112, -700], [2000, 112, -700], [2000, 112, 900], [-2000, 112, 900]]))}" fill="#dde6e2"/>`;
    let gl = ''; for (let x = -1000; x <= 1000; x += 100) { const a = P(x, 112, -700), b = P(x, 112, 900); gl += `M${a[0].toFixed(1)},${a[1].toFixed(1)}L${b[0].toFixed(1)},${b[1].toFixed(1)}`; }
    for (let z = -600; z <= 900; z += 100) { const a = P(-2000, 112, z), b = P(2000, 112, z); gl += `M${a[0].toFixed(1)},${a[1].toFixed(1)}L${b[0].toFixed(1)},${b[1].toFixed(1)}`; }
    h += `<path d="${gl}" stroke="rgba(120,150,140,.18)" stroke-width="1" fill="none"/>`;
    const fl = []; for (let i = 0; i < 36; i++) { const a = i / 36 * Math.PI * 2; fl.push(P(Math.cos(a) * 300, 112, -90 + Math.sin(a) * 170)); }
    h += `<polygon points="${pts(fl)}" fill="url(#cuFloor)"/>`;
    const BW = 230;
    const side = proj([[BW, -520, 0], [BW, -520, -300], [BW, 96, -300], [BW, 96, 0]]);
    if (side[1][0] > side[0][0]) h += `<polygon points="${pts(side)}" fill="url(#cuSide)"/>`;
    const sideL = proj([[-BW, -520, 0], [-BW, -520, -300], [-BW, 96, -300], [-BW, 96, 0]]);
    if (sideL[1][0] < sideL[0][0]) h += `<polygon points="${pts(sideL)}" fill="url(#cuSide)"/>`;
    h += `<polygon points="${pts(proj(rr(-BW, -560, BW, 96, 26, 0, 8)))}" fill="url(#cuBody)" stroke="#e0d9cc" stroke-width="1.5"/>`;
    h += `<polygon points="${pts(proj(rr(-150, -230, 150, -186, 22, 0)))}" fill="#2bb39a"/>`;
    [-190, 150].forEach((x) => { h += `<polygon points="${pts(proj([[x, 96, 6], [x + 40, 96, 6], [x + 40, 112, 6], [x, 112, 6]]))}" fill="#1f8f7b"/><polygon points="${pts(proj([[x, 96, -14], [x + 40, 96, -14], [x + 40, 96, 6], [x, 96, 6]]))}" fill="#2ba88f"/>`; });
    const ring = (rad, z) => { const o = []; for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; o.push(P(Math.cos(a) * rad, -128 + Math.sin(a) * rad, z)); } return o; };
    h += `<polygon points="${pts(ring(40, 0))}" fill="#f1ece2" stroke="url(#cuGold)" stroke-width="${(4 * K).toFixed(1)}"/><polygon points="${pts(ring(30, 0))}" fill="#2a6e60"/><polygon points="${pts(ring(26, 6))}" fill="url(#cuGold)"/>`;
    h += `<polygon points="${pts(proj([[-34, -136, 9], [34, -136, 9], [34, -120, 9], [-34, -120, 9]]))}" fill="#fffaf0" stroke="#c99f4a" stroke-width="1.5"/>`;
    h += `<polygon points="${pts(proj([[80, -150, 0], [104, -150, 0], [104, -112, 0], [80, -112, 0]]))}" fill="#eee7da" stroke="#d6ccb9"/><polygon points="${pts(proj([[89, -144, 0], [95, -144, 0], [95, -118, 0], [89, -118, 0]]))}" fill="#5a6b66"/>`;
    h += `<polygon points="${pts(proj(rr(-74, -48, 74, 48, 22, 0)))}" fill="#d6ccb9"/><polygon points="${pts(proj(rr(-70, -44, 70, 44, 19, 2)))}" fill="#e6dece"/>`;
    const o = OPEN, d = DEPTH;
    const back = proj(rr(o.x0, o.y0, o.x1, o.y1, o.r, -d));
    h += `<g clip-path="url(#cuOpen)"><rect x="0" y="0" width="${W}" height="${Hh}" fill="#16231f"/>`;
    h += `<polygon points="${pts(proj([[o.x0, o.y1, 0], [o.x1, o.y1, 0], [o.x1, o.y1, -d], [o.x0, o.y1, -d]]))}" fill="#2f4741"/>`;
    h += `<polygon points="${pts(proj([[o.x0, o.y0, 0], [o.x0, o.y1, 0], [o.x0, o.y1, -d], [o.x0, o.y0, -d]]))}" fill="#24382f"/>`;
    h += `<polygon points="${pts(back)}" fill="#1b2b27"/>`;
    h += `<g id="cuLightLayer"></g><g id="cuBallsBack"></g></g>`;
    h += `<polygon points="${pts(proj([[o.x0 + 2, o.y1, 0], [o.x1 - 2, o.y1, 0], [o.x1 - 2, o.y1, 26], [o.x0 + 2, o.y1, 26]]))}" fill="#3a5750"/>`;
    h += `<polygon points="${pts(proj([[o.x0 + 2, o.y1, 26], [o.x1 - 2, o.y1, 26], [o.x1 - 2, o.y1 + 11, 26], [o.x0 + 2, o.y1 + 11, 26]]))}" fill="#22352f"/>`;
    h += `<g id="cuBallsMid"></g><g id="cuFlapLayer"></g><g id="cuBallsNear"></g>`;
    h += `<rect x="0" y="0" width="${W}" height="${Hh}" fill="url(#cuVig)" pointer-events="none"/>`;
    svg.innerHTML = h;
    gLight = svg.querySelector('#cuLightLayer');
    gBack = svg.querySelector('#cuBallsBack');
    gMid = svg.querySelector('#cuBallsMid');
    gFlap = svg.querySelector('#cuFlapLayer');
    gNear = svg.querySelector('#cuBallsNear');
  }
  let ballN = 0;
  function draw(t) {
    const r = box.getBoundingClientRect();
    const nw = Math.max(1, Math.round(r.width)), nh = Math.max(1, Math.round(r.height));
    const key = nw + 'x' + nh;
    if (key !== builtKey || !gFlap) { W = nw; Hh = nh; K = Math.min(W / 300, Hh / 360); builtKey = key; buildStatic(); }
    const dt = Math.min(0.05, Math.max(0, t - (lastT || t))); lastT = t;
    let need = flapA; balls.forEach((q) => { if (!q.scr) need = Math.max(need, pushAng(q)); });
    if (flapA2 < need) { flapV = Math.max(0, (need - flapA2) / Math.max(dt, 0.016)) * 0.3; flapA2 = need; }
    else { flapV += (-flapA2 * 140 - flapV * 9) * dt; flapA2 += flapV * dt; if (flapA2 < 0) { flapA2 = 0; flapV = -flapV * 0.3; } }
    const fa = flapA2 + (rattle ? Math.sin(t * (rattle > 1 ? 70 : 45)) * 0.06 * rattle : 0);

    if (light && LC[light]) {
      const c = P(0, 4, -DEPTH * 0.6);
      const pulse = 0.96 + 0.08 * Math.sin(t * 7);
      const op = (0.82 + 0.18 * Math.sin(t * 7)).toFixed(2);
      gLight.innerHTML = `<ellipse cx="${c[0].toFixed(1)}" cy="${c[1].toFixed(1)}" rx="${(95 * c[2] * pulse).toFixed(1)}" ry="${(70 * c[2] * pulse).toFixed(1)}" fill="url(#cuLight${light})" opacity="${op}"/>`;
    } else if (gLight.innerHTML) {
      gLight.innerHTML = '';
    }

    const camZ = (q) => -q.Y * sp + (q.X * sy0 + q.Z * cy0) * cp;
    const bs = balls.slice().sort((p, q) => camZ(p) - camZ(q));
    let hb = '', hm = '', hn = '';
    for (const q of bs) {
      const s = shadowSvg(q) + ballSvg(q);
      if (!q.scr && q.Z < 0) hb += s;
      else if (!q.scr && q.Z < 30) hm += s;
      else hn += s;
    }
    gBack.innerHTML = hb;
    gMid.innerHTML = hm;
    gNear.innerHTML = hn;

    const L = 66, hy = OPEN.y0 + 1, hz = -5, fz = (a) => hz + Math.sin(a) * L, fy = (a) => hy + Math.cos(a) * L;
    const fp = proj([[-58, hy, hz], [58, hy, hz], [58, fy(fa), fz(fa)], [-58, fy(fa), fz(fa)]]);
    const e0 = P(-58, fy(fa), fz(fa)), e1 = P(58, fy(fa), fz(fa));
    let fh = `<polygon points="${pts(fp)}" fill="rgba(255,255,255,.1)" stroke="rgba(255,255,255,.5)" stroke-width="1.5"/>`;
    fh += `<line x1="${e0[0].toFixed(1)}" y1="${e0[1].toFixed(1)}" x2="${e1[0].toFixed(1)}" y2="${e1[1].toFixed(1)}" stroke="rgba(255,255,255,.7)" stroke-width="${(2 * K).toFixed(1)}" stroke-linecap="round"/>`;
    if (fa < 1.0) {
      const [p0, p1, , p3] = fp, tw = 120, th = 40;
      const m = [(p1[0] - p0[0]) / tw, (p1[1] - p0[1]) / tw, (p3[0] - p0[0]) / th, (p3[1] - p0[1]) / th, p0[0], p0[1]];
      fh += `<g transform="matrix(${m.map((v) => v.toFixed(4)).join(' ')})" opacity="${(1 - fa / 1.0).toFixed(2)}"><text x="60" y="25" text-anchor="middle" font-size="15" font-weight="900" fill="rgba(255,255,255,.42)" font-family="sans-serif">とりだしぐち</text></g>`;
    }
    gFlap.innerHTML = fh;
  }
  let raf = 0, on = false;
  const loop = (now) => { if (!on) return; draw(now / 1000); raf = requestAnimationFrame(loop); };
  return {
    CY, P, OPEN,
    isShown() { return on; },
    show(instant) {
      on = true; light = ''; flapA = 0; flapA2 = 0; flapV = 0; rattle = 0; balls = []; lastT = 0;
      box.style.transformOrigin = `50% ${CY * 100}%`;
      box.classList.toggle('instant', !!instant);
      box.classList.remove('on'); void box.offsetWidth; box.classList.add('on');
      draw(performance.now() / 1000);
      cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
    },
    hide() { on = false; balls = []; cancelAnimationFrame(raf); box.classList.remove('on', 'instant'); builtKey = ''; gLight = gBack = gMid = gFlap = gNear = null; svg.innerHTML = ''; },
    addBall(r, R, X) { const q = { id: 'cub' + (++ballN), r, R, X: X || 0, Y: -120, Z: -36, phi: 0, w: 0, scr: null, shA: null, crack: false, vib: false }; balls.push(q); return q; },
    removeBall(q) { balls = balls.filter((x) => x !== q); },
    clearBalls() { balls = []; if (gBack) gBack.innerHTML = ''; if (gMid) gMid.innerHTML = ''; if (gNear) gNear.innerHTML = ''; },
    fromApp(x, y) { const a = $('app').getBoundingClientRect(), b = box.getBoundingClientRect(); return [x - (b.left - a.left), y - (b.top - a.top)]; },
    scrOf, get K() { return K; },
    light(r) { light = r || ''; }, rattle(v) { rattle = v; }, flap(a) { flapA = a; },
    center() { const a = $('app').getBoundingClientRect(), b = box.getBoundingClientRect(), p = P(0, 0, 0); return [b.left - a.left + p[0], b.top - a.top + p[1]]; },
  };
})();

const tween = (ms, f, id) => new Promise((res, rej) => {
  const t0 = performance.now();
  let raf = 0;
  const st = (n) => {
    if (id != null && (S.run !== id || S.skippedRun === id)) { rej('skipped'); return; }
    const u = Math.min(1, (n - t0) / ms);
    f(u);
    if (u < 1) raf = requestAnimationFrame(st); else res();
  };
  if (id != null) {
    const oldSkip = S.skip;
    S.skip = () => { cancelAnimationFrame(raf); if (oldSkip) oldSkip(); rej('skipped'); };
  }
  raf = requestAnimationFrame(st);
});
function placeCap(el, x, y, size, rot) { el.style.left = (x - size / 2) + 'px'; el.style.top = (y - size / 2) + 'px'; el.style.width = el.style.height = size + 'px'; const sv = el.firstElementChild; if (sv) sv.style.transform = rot ? `rotate(${rot}rad)` : ''; }

/* 1回用：奥落下→フタ押し→1バウンド→(昇格スロー)→2バウンド着地 */
async function rollSingleBall(q, id, end, endR, onAfterFirstBounce) {
  const R = q.R, gy = CU.OPEN.y1 - R, fy = 112 - R, z0 = -9 - R;
  const chk = () => { if (S.run !== id || S.skippedRun === id) throw 'skipped'; };

  q.Z = z0; q.phi = 0.25;
  await tween(260, (u) => {
    const k = Math.min(1, u / 0.65);
    q.Y = u < 0.65 ? lerp(-120, gy, k * k) : gy - Math.sin((u - 0.65) / 0.35 * Math.PI) * 7;
  }, id); chk();
  q.Y = gy; SFX.drop();

  const z1 = 30;
  await tween(420, (u) => {
    const e = Math.pow(u, 1.5);
    q.Z = lerp(z0, z1, e);
    q.phi = 0.25 + (q.Z - z0) / R;
  }, id); chk();

  const z2 = 66, ph0 = q.phi;
  await tween(220, (u) => {
    q.Z = lerp(z1, z2, u);
    q.Y = lerp(gy, fy, u * u);
    q.phi = ph0 + (q.Z - z1) / R;
  }, id); chk();
  SFX.drop();

  const s0 = CU.scrOf(q), [tx, ty] = CU.fromApp(end[0], end[1]);
  const ph1 = q.phi, phEnd = Math.ceil(ph1 / (Math.PI * 2) + 0.75) * Math.PI * 2;
  const arcH = 92 * CU.K;
  const setBouncePose = (u) => {
    const hop = Math.sin(u * Math.PI) * arcH;
    q.scr = [lerp(s0[0], tx, u), lerp(s0[1], ty, u) - hop, lerp(s0[2], endR, u)];
    q.phi = lerp(ph1, phEnd, u);
    q.w = Math.min(1, u * 1.15);
    q.shA = Math.max(0, 1 - u * 1.4);
  };
  q.scr = s0.slice(); q.shA = 1;

  if (onAfterFirstBounce) {
    await tween(640, (u) => {
      const slowU = 0.52 * (1 - Math.pow(1 - u, 1.8));
      setBouncePose(slowU);
    }, id); chk();
    await onAfterFirstBounce(q); chk();
    await tween(230, (u) => {
      const fallU = lerp(0.52, 1, u * u);
      setBouncePose(fallU);
    }, id); chk();
  } else {
    await tween(390, (u) => setBouncePose(u), id); chk();
  }
  q.scr = [tx, ty, endR]; q.phi = phEnd; q.w = 1; q.shA = 0;
}

/* 10連用：3D空間上で自然に落下・バウンド・散らばり */
function pourTenBalls(list, id) {
  return new Promise((res, rej) => {
    const R = 23, gy = CU.OPEN.y1 - R, fy = 112 - R, z0 = -9 - R;
    const YAW = 0.52, PITCH = 0.2, F = 560;
    const cy0 = Math.cos(YAW), sy0 = Math.sin(YAW), cp = Math.cos(PITCH), sp = Math.sin(PITCH);

    const lanes = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    for (let k = lanes.length - 1; k > 0; k--) {
      const j = Math.floor(Math.random() * (k + 1));
      [lanes[k], lanes[j]] = [lanes[j], lanes[k]];
    }

    const sims = list.map((e, i) => {
      const lane = lanes[i];
      const spread = ((lane % 5) - 2) * 0.44 + (Math.random() - 0.5) * 0.28;
      const depthTier = Math.floor(lane / 5);
      const vFwd = 125 + depthTier * 95 + (Math.random() - 0.5) * 35;
      const vLat = spread * 145;
      const outVx = vLat * cy0 + vFwd * sy0;
      const outVz = Math.max(68, -vLat * sy0 + vFwd * cy0);
      return {
        rarity: e.from,
        tStart: i * 0.115,
        phase: 0,
        q: null,
        startX: (lane % 3 - 1) * 16 + (Math.random() - 0.5) * 8,
        vx: 0, vy: 0, vz: 0,
        outVx, outVy: -14 - Math.random() * 24, outVz,
        quiet: i % 2 === 1,
        floorHits: 0,
      };
    });

    const t0 = performance.now();
    let last = t0, raf = 0;

    S.skip = () => {
      cancelAnimationFrame(raf);
      rej('skipped');
    };

    const step = (now) => {
      if (S.run !== id || S.skippedRun === id) { cancelAnimationFrame(raf); rej('skipped'); return; }
      const dt = Math.min(0.035, Math.max(0.004, (now - last) / 1000));
      last = now;
      const elapsed = (now - t0) / 1000;

      for (const b of sims) {
        if (elapsed < b.tStart) continue;
        if (b.phase === 0) {
          b.phase = 1;
          b.q = CU.addBall(b.rarity, R, b.startX);
          b.q.Y = -120; b.q.Z = z0; b.q.phi = Math.random() * 2.5;
          b.vy = 140;
        }
        const q = b.q;
        if (b.phase === 1) {
          b.vy += 1850 * dt;
          q.Y += b.vy * dt;
          if (q.Y >= gy) {
            q.Y = gy;
            if (!b.quiet) SFX.drop();
            b.phase = 2;
            b.vz = 115;
            b.vx = b.outVx * 0.18;
          }
        } else if (b.phase === 2) {
          b.vz += 320 * dt;
          const prevX = q.X, prevZ = q.Z;
          q.Z += b.vz * dt;
          q.X += b.vx * dt;
          q.X = clamp(q.X, -42, 42);
          q.phi += Math.hypot(q.X - prevX, q.Z - prevZ) / R;
          if (q.Z >= 30) {
            q.Z = 30;
            b.phase = 3;
            b.vx = b.outVx;
            b.vy = b.outVy;
            b.vz = b.outVz;
          }
        } else if (b.phase === 3) {
          const prevX = q.X, prevZ = q.Z;
          b.vy += 1020 * dt;
          q.X += b.vx * dt;
          q.Y += b.vy * dt;
          q.Z += b.vz * dt;
          if (q.Y >= fy) {
            q.Y = fy;
            if (b.vy > 48) {
              b.vy = -b.vy * 0.45;
              b.vx *= 0.85;
              b.vz *= 0.85;
              b.floorHits++;
              if (b.floorHits === 1 && !b.quiet) SFX.drop();
            } else {
              b.vy = 0;
              const damp = Math.exp(-3.4 * dt);
              b.vx *= damp;
              b.vz *= damp;
            }
          }
          const x1 = q.X * cy0 - q.Z * sy0;
          const z1 = q.X * sy0 + q.Z * cy0;
          const z2 = -q.Y * sp + z1 * cp;
          const k = F / (F - z2);
          const maxX1 = Math.max(40, (144 / k) - R * 0.85);
          if (Math.abs(x1) > maxX1) {
            const cx1 = x1 > 0 ? maxX1 : -maxX1;
            q.X = cx1 * cy0 + z1 * sy0;
            q.Z = -cx1 * sy0 + z1 * cy0;
            const vLatNow = b.vx * cy0 - b.vz * sy0;
            const vFwdNow = b.vx * sy0 + b.vz * cy0;
            const nvLat = -vLatNow * 0.4;
            b.vx = nvLat * cy0 + vFwdNow * sy0;
            b.vz = -nvLat * sy0 + vFwdNow * cy0;
          }
          if (q.Z > 215) { q.Z = 215; b.vz = -Math.abs(b.vz) * 0.3; }
          if (q.Z < 45 && q.Y >= fy - 5) { q.Z = 45; b.vz = Math.abs(b.vz) * 0.3; }
          q.phi += Math.hypot(q.X - prevX, q.Z - prevZ) / R;
        }
      }

      const minDist = R * 2.05;
      for (let i = 0; i < sims.length; i++) {
        const a = sims[i];
        if (a.phase !== 3 || a.q.Y < fy - 24) continue;
        for (let j = i + 1; j < sims.length; j++) {
          const b = sims[j];
          if (b.phase !== 3 || b.q.Y < fy - 24) continue;
          const dx = b.q.X - a.q.X, dz = b.q.Z - a.q.Z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.001 && dist < minDist) {
            const nx = dx / dist, nz = dz / dist;
            const push = (minDist - dist) * 0.42;
            a.q.X -= nx * push; a.q.Z -= nz * push;
            b.q.X += nx * push; b.q.Z += nz * push;
            a.vx -= nx * 22; a.vz -= nz * 22;
            b.vx += nx * 22; b.vz += nz * 22;
          }
        }
      }

      const allReady = elapsed > 1.55 && sims.every((b) => b.phase === 3 && b.q.Y >= fy - 1.5 && Math.hypot(b.vx, b.vz) < 22);
      if (allReady || elapsed >= 2.55) {
        res();
        return;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  });
}

/* シングル演出 */
/** 取り出し口アップのまま、もう一度まわすときの始まり（台は見えないので、音と取り出し口のゆれで） */
async function againIntro(id, jam) {
  $('cine').classList.add('on'); $('bd').className = 'bd vig';
  SFX.crank(); CU.rattle(1.1); await wait(520, id); CU.rattle(0);
  if (jam) { SFX.glitch(); shake(false); CU.rattle(1.8); $('dot3').textContent = 'ガタッ…！？'; $('dot3').classList.add('on'); await wait(560, id); CU.rattle(0); $('dot3').classList.remove('on'); }
  await wait(160, id);
}
/** 結果の画面だけを消して、取り出し口アップの画面にもどす（カメラは動かさない） */
function softAgainReset() {
  FX.clear();
  $('sres').classList.remove('on', 'pickup'); $('sbody').innerHTML = '';
  $('par').classList.remove('on', 'done'); $('pg').innerHTML = ''; $('parDup').textContent = ''; $('parSub').textContent = '';
  $('hc').className = 'hc'; $('hc').innerHTML = ''; $('hc').style.clipPath = '';
  $('pc').classList.remove('on'); $('pcLine').classList.remove('fl'); $('pcCv').classList.remove('rv'); $('pcTx').classList.remove('rv');
  $('cut').className = 'cut'; $('wf').classList.remove('on'); $('dot3').classList.remove('on'); $('flap').classList.remove('open', 'rattle', 'rattle2');
  $('cine').classList.remove('shL', 'shH', 'nega'); $('cine').classList.add('on'); $('bd').className = 'bd vig'; $('bd').style.opacity = '';
  document.querySelectorAll('.mcap').forEach((e) => e.remove());
  S.resultReady = false; S.inNewPickup = false; S.newPickupTap = null; S.playing = false;
  renderCloset(); renderZukan();
  CU.show(true);
}
async function runSingle(sc, id) {
  const { item, mode } = sc, M = $('machine'), H = $('handle'), B = $('balls'), C = $('cine'), BD = $('bd'), HC = $('hc');
  const isPuchun = mode === 'UR_PUCHUN';
  let r0 = 'SR';
  if (mode === 'SSR_GUAR' || mode === 'SSR_TO_UR') r0 = 'SSR';
  else if (mode === 'UR') r0 = 'UR';
  // 光は「当たりやすさ」。確定演出（金の玉・虹の玉）のときだけは、それに合わせる
  let glow = isPuchun ? '' : mode === 'SSR_GUAR' ? 'SSR' : mode === 'UR' ? 'UR' : lightFor(item.r);
  const hi = item.r !== 'SR';
  const chuteUp = glow === 'SR' && Math.random() < (hi ? 0.3 : 0.04);          // 青→金（ガセのこともある）
  const jam = !isPuchun && Math.random() < (item.r === 'UR' ? 0.45 : hi ? 0.25 : 0.06);   // ハンドルの予兆
  S.lastTease = jam || chuteUp || glow === 'SSR' || glow === 'UR';
  setMood('hype', 'まわすよー！');

  if (S.againRun) { await againIntro(id, jam); } else {
  SFX.crank(); M.classList.add('shake'); H.classList.add('spin'); B.classList.add('agi');
  await wait(520, id);
  M.classList.remove('shake'); B.classList.remove('agi');
  if (jam) {   // ガタッ…！（予兆。ふつうの物のこともある）
    M.classList.add('jam'); SFX.glitch(); shake(false); setMood('surprise', 'ガタッ…！？');
    await wait(560, id); M.classList.remove('jam');
  }

  C.classList.add('on'); BD.className = 'bd clear'; camera(true);
  setMood('hype', 'でてくるよ…');
  await wait(300, id); CU.show(); BD.className = 'bd vig';
  await wait(460, id); camera(false);
  }

  if (!isPuchun) {
    $('dot3').textContent = jam ? 'なにか来る…！？' : '・・・'; $('dot3').classList.add('on');
    const g0 = glow, cc = () => CU.center();
    CU.light(g0); CU.rattle(g0 === 'UR' ? 2 : g0 ? 1.4 : 0.8);
    if (mode === 'SSR_GUAR') {
      SFX.gold(); FX.burst('SSR', 45, ...cc()); shake(false);
      cut('SSR', 'スペシャルチャンス！', 'SSR 確定！');
      await wait(780, id);
      $('cut').className = 'cut';
    } else {
      if (g0 === 'UR') { SFX.openUR(); FX.burst('UR', 50, ...cc()); shake(true); }
      else if (g0 === 'SSR') { SFX.gold(); FX.burst('SSR', 26, ...cc()); shake(false); }
      else if (g0 === 'SR') SFX.openSR();
      await wait(chuteUp ? 520 : 540, id);
      if (chuteUp) { $('dot3').textContent = '…！？'; await wait(260, id); flash(); shake(true); SFX.gold(); CU.light('SSR'); CU.rattle(1.8); FX.burst('SSR', 40, ...cc()); await wait(540, id); }
    }
    $('dot3').classList.remove('on');
  } else {
    CU.rattle(0.7);
    await wait(240, id);
  }

  CU.rattle(0);
  const A = $('app').getBoundingClientRect(), ex = A.width / 2, ey = A.height * 0.54;
  const ball = CU.addBall(r0, 31, 0);

  let upgradeFn = null;
  if (mode === 'SR_TO_SSR') {
    upgradeFn = async (q) => {
      const D3 = $('dot3'); D3.textContent = 'ざんねん…？'; D3.classList.add('on');
      await wait(620, id); D3.textContent = '…！！'; S.lastTease = false;
      q.crack = true; q.vib = true;
      SFX.crack(); shake(false);
      await wait(380, id); D3.classList.remove('on');
      flash(); shake(true); SFX.gold();
      q.r = 'SSR'; q.crack = false; q.vib = false;
      CU.light('SSR');
      cut('SSR', 'カプセルにヒビ！', 'SSR 昇格！！');
      const [bx, by] = CU.scrOf(q);
      FX.burst('SSR', 65, bx, by);
      await wait(720, id);
      $('cut').className = 'cut';
    };
  } else if (mode === 'SSR_TO_UR') {
    upgradeFn = async (q) => {
      q.crack = true; q.vib = true;
      SFX.glitch(); C.classList.add('nega'); shake(true); await wait(210, id);
      C.classList.remove('nega'); await wait(95, id);
      C.classList.add('nega'); await wait(145, id);
      C.classList.remove('nega');
      flash(); shake(true); SFX.openUR();
      q.r = 'UR'; q.crack = false; q.vib = false;
      CU.light('UR');
      cut('UR', 'カプセルがにじ色に！', 'UR 大昇格！！！');
      const [bx, by] = CU.scrOf(q);
      FX.burst('UR', 105, bx, by);
      await wait(820, id);
      $('cut').className = 'cut';
    };
  }

  await rollSingleBall(ball, id, [ex, ey], 132 * 0.4, upgradeFn);

  if (isPuchun) {
    BD.className = 'bd black';
    SFX.puchun();
    $('pc').classList.add('on'); $('pcLine').classList.add('fl');
    await wait(520, id);
    $('pcCv').classList.add('rv');
    await wait(560, id);
    $('pcTx').classList.add('rv');
    await wait(780, id);
    flash(); shake(true); SFX.openUR();
    $('pc').classList.remove('on');
    CU.removeBall(ball);
    BD.className = 'bd aurora';
    FX.burst('UR', 110, A.width * 0.5, A.height * 0.48);
    FX.burst('UR', 55, A.width * 0.14, A.height * 0.72);
    FX.burst('UR', 55, A.width * 0.86, A.height * 0.72);
    return;
  }

  const r = item.r;
  HC.innerHTML = capsule(ball.r); placeCap(HC, ex, ey, 132, 0);
  HC.className = 'hc show';
  CU.removeBall(ball);
  CU.light('');
  void HC.offsetWidth;
  HC.classList.add('open');
  flash();
  if (r === 'UR') { SFX.openUR(); shake(true); FX.burst('UR', 110, ex, ey); }
  else if (r === 'SSR') { SFX.openSSR(); shake(false); FX.burst('SSR', 70, ex, ey); }
  else { SFX.openSR(); FX.burst('SR', 42, ex, ey); }
  await wait(360, id);
  HC.className = 'hc'; HC.innerHTML = '';
}

function buildTenCells(list, fresh) {
  const G = $('pg');
  G.innerHTML = '';
  const seen = new Set();
  return list.map((e, idx) => {
    const isNew = fresh.has(e.item.id) && !seen.has(e.item.id);
    seen.add(e.item.id);
    const d = document.createElement('div');
    d.className = 'mc';
    d.innerHTML = `
      <div class="mc-cap">${capsule(e.from, 56)}</div>
      <div class="mc-item r-${e.to}" data-idx="${idx}">
        ${isNew ? '<span class="mnw">NEW</span>' : e.res && e.res.k === 'up' ? `<span class="mnw mst">★${e.res.n}</span>` : e.res && e.res.k === 'coin' ? '<span class="mnw mco">＋1コイン</span>' : ''}
        <canvas></canvas>
        <div class="mrr ${e.to}" data-r="${e.to}"><i>${e.to}</i></div>
        <div class="mnm">${e.item.name}</div>
      </div>`;
    G.appendChild(d);
    const cv = d.querySelector('canvas');
    const look = withItem({ color: 'white', acc: {} }, e.item);
    const dpr = Math.min(2, devicePixelRatio || 1), cw = 50, ch = 48;
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const tall = MochiAcc.isTall(Object.values(look.acc || {}));
    const sc = Math.min(cw / 3.3, ch / (tall ? 3.1 : 2.4));
    drawMochi(ctx, cw / 2, ch - sc * 0.3, sc, { expr: 'happy', shadow: false, aR: e.item.slot === 'hand' ? 0.9 : 0 }, look, 1.3);
    const itemBox = d.querySelector('.mc-item');
    itemBox.addEventListener('click', () => { SFX.tap(); openDetail(e.item); });
    return { el: d, cap: d.querySelector('.mc-cap'), itemBox, entry: e, isNew };
  });
}

/* 10連での未所持（NEW）アイテム：並んだカプセルが割れたのと同時に、大きいカードを見せる。
   並んだマスの小さいカードは、NEWでないときと同じ。タップで大きいカードを閉じて、つぎへ */
async function showTenNewPickup(entry, id) {
  const BD = $('bd'), SRES = $('sres'), it = entry.item;
  S.inNewPickup = true;
  S.newPickupTap = null;
  try {
    if (it.r === 'UR') BD.className = 'bd aurora'; else if (it.r === 'SSR') BD.className = 'bd goldbg';
    $('srk').textContent = { UR: 'NEW・ウルトラレア！！', SSR: 'NEW・スペシャルスーパーレア！', SR: 'NEW・スーパーレア' }[it.r];
    $('srh').textContent = it.name;
    $('sbody').innerHTML = `<div class="scene">${card(it, true, '')}</div>`;
    bindCard($('sbody'));
    SRES.classList.add('on', 'pickup'); $('par').classList.add('pick');
    await wait(260, id);
    // タップでつぎへ
    await new Promise((res, rej) => {
      if (S.run !== id || S.skippedRun === id) { rej('skipped'); return; }
      S.newPickupTap = () => { S.newPickupTap = null; res(); };
      S.skip = () => { S.newPickupTap = null; rej('skipped'); };
    });
    SRES.classList.remove('on'); $('par').classList.remove('pick'); BD.className = 'bd';
    await wait(180, id);
  } finally {
    SRES.classList.remove('on', 'pickup');
    $('par').classList.remove('pick');
    $('sbody').innerHTML = '';
    BD.className = 'bd';
    S.inNewPickup = false;
    S.newPickupTap = null;
  }
}

/* 10連演出 */
async function runTen(list, fresh, id) {
  const M = $('machine'), H = $('handle'), B = $('balls'), C = $('cine'), BD = $('bd'), P = $('par'), T = $('parT');
  const top0 = list.some((e) => e.to === 'UR') ? 'UR' : list.some((e) => e.to === 'SSR') ? 'SSR' : 'SR';
  setMood('hype', '10連いくよーっ！');

  if (S.againRun) await againIntro(id, false);
  else {
  SFX.crank(); M.classList.add('shake'); H.classList.add('spin'); B.classList.add('agi');
  await wait(520, id); M.classList.remove('shake'); B.classList.remove('agi');

  C.classList.add('on'); BD.className = 'bd clear'; camera(true);
  await wait(300, id); CU.show(); BD.className = 'bd vig';
  await wait(460, id); camera(false);
  }
  const lt = lightFor(top0);
  CU.light(lt); CU.rattle(lt === 'UR' ? 2 : lt ? 1.4 : 0.8);
  if (lt) { FX.burst(lt, lt === 'UR' ? 50 : lt === 'SSR' ? 26 : 12, ...CU.center()); shake(lt === 'UR'); }
  if (lt === 'UR') SFX.openUR(); else if (lt === 'SSR') SFX.gold(); else SFX.openSR();
  await wait(560, id);
  CU.rattle(0);

  await pourTenBalls(list, id);
  if (S.run !== id || S.skippedRun === id) throw 'skipped';
  await wait(200, id);
  CU.light('');

  BD.className = 'bd';
  P.classList.add('on'); $('parSub').textContent = ''; T.textContent = '10連オープン！';
  const cells = buildTenCells(list, fresh);

  for (let i = 0; i < cells.length; i++) {
    cells[i].el.classList.add('land');
    SFX.pop(i);
    await wait(75, id);
  }
  await wait(280, id);

  const appRect = $('app').getBoundingClientRect();
  for (let i = 0; i < cells.length; i++) {
    const { el, cap, itemBox, entry, isNew } = cells[i];
    const rc = el.getBoundingClientRect();
    const cx = rc.left - appRect.left + rc.width / 2;
    const cy = rc.top - appRect.top + rc.height / 2;

    if (isNew) {
      // その場で開く（まん中に大きなカプセルは出さない）
      cap.classList.add('focus');
      await wait(280, id);
      cap.classList.remove('focus');
      cap.classList.add('open');
      itemBox.classList.add('show');
      setTimeout(() => cap.classList.add('gone'), 220);
      const r = entry.item.r;
      if (r === 'UR') { SFX.openUR(); shake(true); FX.burst('UR', 70, cx, cy); }
      else if (r === 'SSR') { SFX.openSSR(); shake(false); FX.burst('SSR', 45, cx, cy); }
      else { SFX.openSR(); FX.burst('SR', 26, cx, cy); }
      await showTenNewPickup(entry, id);
      await wait(200, id);
    } else {
      cap.classList.add('open');
      itemBox.classList.add('show');
      SFX.openSR();
      FX.burst('SR', 16, cx, cy);
      setTimeout(() => cap.classList.add('gone'), 220);
      await wait(420, id);
    }
  }
}
