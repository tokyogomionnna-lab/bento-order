/* rates.js — 提供割合 */
/* =========================================================
 * 11. 提供割合
 * ========================================================= */
function renderRates() {
  $('ratesB').innerHTML = `<div class="rate-box">${RORDER.map((r) => `<div class="rc"><span class="rr ${r}">${r}</span><b>${CFG.rates[r]}%</b></div>`).join('')}</div>
    <p class="note">・注文1回で10もちコイン。${CFG.cost1}コインで1回、${CFG.cost10}コインで10連。1日1回、シングルが無料。<br>・もう持っているものが出たら★が上がります（★2でキラキラ、★3で金のキラキラ）。★3のあとは${CFG.dupRefund}コインもどってきます。</p>`
    + RORDER.map((r) => { const l = poolOf(r), ev = CFG.rates[r] / l.length, each = ev.toFixed(ev < 0.1 ? 3 : 2); return `<div style="font-weight:900;font-size:13px;margin:12px 0 2px">${r}（${RNAME[r]}）合計 ${CFG.rates[r]}%</div>` + l.map((it) => `<div class="rrow"><span><b class="rr ${r}" style="margin-right:6px">${r}</b>${it.name}<small style="color:var(--sub)">（${SLOTNAME[it.slot]}）</small></span><span style="color:var(--sub)">${each}%</span></div>`).join(''); }).join('');
}
