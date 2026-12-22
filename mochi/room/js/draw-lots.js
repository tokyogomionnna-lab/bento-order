/* draw-lots.js — 抽選 */
/* =========================================================
 * 7. 抽選（基本青玉・稀に色変化・青玉内SSR/UR確率差）
 * ========================================================= */
function pick(r) { const p = poolOf(r); return p[Math.floor(Math.random() * p.length)]; }
function roll(table) { let x = Math.random() * 100; for (const r of RORDER) { if (!table[r]) continue; x -= table[r]; if (x < 0) return r; } return RORDER.filter((r) => table[r]).pop(); }
/** 取り出し口の光：中身そのものではなく「当たりやすさ」。青でもURのことも、金でもふつうのこともある */
function lightFor(r) {
  const x = Math.random();
  if (r === 'UR') return x < 0.25 ? 'UR' : x < 0.65 ? 'SSR' : x < 0.9 ? 'SR' : '';
  if (r === 'SSR') return x < 0.04 ? 'UR' : x < 0.36 ? 'SSR' : x < 0.78 ? 'SR' : '';
  return x < 0.003 ? 'UR' : x < 0.06 ? 'SSR' : x < 0.4 ? 'SR' : '';
}
function single(force) {
  const fixed = { SR: ['SR', 'SR'], SSR: ['SSR', 'SSR_BLUE'], SSR_GUAR: ['SSR', 'SSR_GUAR'], SR_TO_SSR: ['SSR', 'SR_TO_SSR'], UR: ['UR', 'UR'], UR_PUCHUN: ['UR', 'UR_PUCHUN'], SSR_TO_UR: ['UR', 'SSR_TO_UR'] }[force];
  if (fixed) return { item: pick(fixed[0]), mode: fixed[1] };
  const r = roll(CFG.rates), item = pick(r), x = Math.random();
  if (r === 'UR') return { item, mode: x < 0.20 ? 'UR_BLUE' : x < 0.50 ? 'UR_PUCHUN' : x < 0.78 ? 'SSR_TO_UR' : 'UR' };
  if (r === 'SSR') return { item, mode: x < 0.62 ? 'SSR_BLUE' : x < 0.84 ? 'SR_TO_SSR' : 'SSR_GUAR' };
  return { item, mode: 'SR' };
}
function ten(god) {
  const out = [];
  if (god) {
    ['SR', 'SR', 'SSR', 'SR', 'SSR', 'SR', 'UR', 'SR', 'SR', 'UR'].forEach((r, i) => {
      const ballColor = i === 4 ? 'SSR' : i === 9 ? 'UR' : 'SR';
      out.push({ item: pick(r), from: ballColor, to: r });
    });
    return out;
  }
  for (let i = 0; i < 10; i++) {
    const r = roll(CFG.rates);
    let ballColor = 'SR';
    if (r === 'SSR') {
      if (Math.random() < 0.15) ballColor = 'SSR';
    } else if (r === 'UR') {
      const u = Math.random();
      if (u < 0.18) ballColor = 'UR';
      else if (u < 0.45) ballColor = 'SSR';
    }
    out.push({ item: pick(r), from: ballColor, to: r });
  }
  return out;
}
