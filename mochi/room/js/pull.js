/* pull.js — ガチャをまわす・結果 */
/* =========================================================
 * 9. ガチャをまわす・結果表示
 * ========================================================= */
function setCoins(v, bump) { S.coins = v; $('coins').textContent = S.admin ? '∞' : v; pushWallet(); if (bump) { const b = $('coinBtn'); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); } lockPull(S.playing); }
function lockPull(on) { $('pull1').disabled = on || (!S.admin && !dailyFree() && S.coins < CFG.cost1); $('pull10').disabled = on || (!S.admin && S.coins < CFG.cost10); updDaily(); }
async function start({ kind = 'one', demo = null, free = false, daily = false } = {}) {
  if (S.playing) return;
  const isTen = kind === 'ten' || demo === 'TEN' || demo === 'TEN_GOD';
  const cost = isTen ? CFG.cost10 : CFG.cost1;
  if (!free && !daily && !S.admin) { if (S.coins < cost) { toast(`もちコインがたりないよ（あと${cost - S.coins}コイン）`); return; } setCoins(S.coins - cost, true); }
  S.playing = true; S.last = isTen ? 'ten' : 'one'; S.run++; S.skippedRun = 0; S.playStart = performance.now(); S.resultReady = false; S.inNewPickup = false; S.newPickupTap = null; const id = S.run; lockPull(true); $('hint').style.opacity = '0';
  let items = [], tenList = null, skipped = false, plan = [];
  const fresh = new Set();
  S.lastTease = false;
  try {
    if (isTen) {
      tenList = ten(demo === 'TEN_GOD');
      items = tenList.map((e) => e.item);
      plan = planStars(items); plan.forEach((p, i) => { tenList[i].res = p; if (p.k === 'new') fresh.add(items[i].id); });
      await runTen(tenList, fresh, id);
    } else {
      const sc = single(demo);
      items = [sc.item];
      plan = planStars(items); if (plan[0].k === 'new') fresh.add(sc.item.id);
      await runSingle(sc, id);
    }
  } catch (e) {
    if (e === 'skipped') skipped = true;
    else if (e !== 'aborted') console.error(e);
  }
  const refund = applyStars(items, plan);
  if (refund && !free && !S.admin) setCoins(S.coins + refund, true);

  S.resultReady = true; S.inNewPickup = false; S.newPickupTap = null;
  $('machine').classList.remove('shake', 'jam', 'gold'); $('handle').classList.remove('spin', 'jamspin', 'glow'); $('balls').classList.remove('agi', 'rain');
  $('dot3').classList.remove('on'); $('cut').className = 'cut'; $('pc').classList.remove('on');
  $('hc').className = 'hc'; $('hc').innerHTML = '';
  $('sres').classList.remove('on', 'pickup'); $('sbody').innerHTML = '';

  if (isTen) {
    showTenResultInPlace(tenList, fresh, free ? 0 : refund, skipped);
  } else {
    showSingleResultInPlace(items[0], fresh, free ? 0 : refund, skipped);
  }

  const best = items.some((i) => i.r === 'UR') ? 'UR' : items.some((i) => i.r === 'SSR') ? 'SSR' : 'SR';
  if (best === 'SR' && !isTen && S.lastTease) setMood('sad', 'うう…ざんねん…つぎこそ！');      // 期待させてからのふつう＝がっかり
  else setMood(best === 'UR' ? 'sparkle' : 'happy', { UR: 'すごーい！！ピカピカ！', SSR: 'わぁ！すてきなの出た！', SR: 'やったね！にあうかな〜？' }[best]);
}

function card(it, isNew, dupText) {
  const on = isWorn(it);
  return `<div class="holo r-${it.r}"><div class="sheen"></div>
    <span class="rmk ${it.r}" data-r="${it.r}"><i>${it.r}</i></span>
    <div class="meta"><span></span><span style="display:flex;gap:6px;align-items:center"><span class="slot">${noText(it)}</span><span class="slot">${SLOTNAME[it.slot]}</span>${isNew ? '<span class="newb">NEW</span>' : ''}</span></div>
    <div class="pv"><canvas data-prev="${it.id}"></canvas></div>
    <div class="nm">${it.name}</div>${starOf(it.id) ? `<div class="hstar">${'★'.repeat(starOf(it.id))}${'☆'.repeat(3 - starOf(it.id))}</div>` : ''}<p class="ds">${it.desc}</p>${dupText ? `<p class="dup">${dupText}</p>` : ''}
    <button class="eq ${on ? 'on' : ''}" data-eq="${it.id}">${on ? 'そうび中 ✓（もう一度でもどす）' : 'いますぐ着せる'}</button></div>`;
}
function bindCard(root) {
  root.querySelectorAll('[data-prev]').forEach((cv) => { const it = byId(cv.dataset.prev); liveMochi(cv, { look: () => withItem(S.look, it), pose: (t) => ({ expr: it.r === 'UR' || it.r === 'SSR' ? 'sparkle' : 'happy', aL: -0.1, aR: it.slot === 'hand' ? 0.9 : 0.1, sy: 1 + Math.sin(t * 2.4) * 0.02 }) }); });
  root.querySelectorAll('[data-eq]').forEach((b) => b.addEventListener('click', () => { equip(b.dataset.eq); const it = byId(b.dataset.eq), on = isWorn(it); b.classList.toggle('on', on); b.textContent = on ? 'そうび中 ✓（もう一度でもどす）' : 'いますぐ着せる'; }));
  root.querySelectorAll('.holo').forEach((el) => {
    const mv = (x, y) => { const r = el.getBoundingClientRect(), px = (x - r.left) / r.width, py = (y - r.top) / r.height; el.style.transform = `rotateX(${(0.5 - py) * 16}deg) rotateY(${(px - 0.5) * 18}deg)`; el.style.setProperty('--mx', px * 100 + '%'); el.style.setProperty('--my', py * 100 + '%'); };
    el.addEventListener('pointermove', (e) => mv(e.clientX, e.clientY)); el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });
}
function showSingleResultInPlace(it, fresh, refund, skipped) {
  const C = $('cine'), BD = $('bd');
  C.classList.add('on');
  if (skipped) {
    camera(false);
    if (!CU.isShown()) CU.show(true);
    CU.clearBalls();
    CU.light('');
    BD.className = 'bd vig';
  } else {
    CU.light('');
  }
  $('srk').textContent = it.r === 'SR' && S.lastTease ? 'ざんねん…スーパーレア' : { UR: 'ウルトラレア！！', SSR: 'スペシャルスーパーレア！', SR: 'スーパーレア' }[it.r];
  $('srh').textContent = it.name;
  const pr = (S.lastPlan || [])[0];
  $('sbody').innerHTML = `<div class="scene">${card(it, fresh.has(it.id), pr && pr.k === 'up' ? starText(pr.n) : refund ? `もう★3なので、${refund}コインもどってきたよ` : '')}</div>`;
  bindCard($('sbody'));
  $('srAgain').textContent = dailyFree() ? 'もう1回（無料）' : S.admin ? 'もう1回' : `もう1回（${CFG.cost1}コイン）`;
  $('sres').classList.add('on');
}
function showTenResultInPlace(list, fresh, refund, skipped) {
  const C = $('cine'), BD = $('bd'), P = $('par');
  C.classList.add('on');
  camera(false);
  CU.light('');
  BD.className = 'bd';
  P.classList.add('on');
  if (skipped || !$('pg').children.length) {
    const cells = buildTenCells(list, fresh);
    cells.forEach(({ el, cap, itemBox }) => {
      el.classList.add('land');
      cap.classList.add('gone');
      itemBox.classList.add('show');
    });
  } else {
    $('pg').querySelectorAll('.mc').forEach((el) => el.classList.add('land'));
    $('pg').querySelectorAll('.mc-cap').forEach((cap) => cap.classList.add('gone'));
    $('pg').querySelectorAll('.mc-item').forEach((box) => box.classList.add('show'));
  }
  const items = list.map((e) => e.item);
  const u = items.filter((i) => i.r === 'UR').length, s = items.filter((i) => i.r === 'SSR').length;
  $('parSub').textContent = '10連の結果（タップでくわしく）';
  $('parT').textContent = u ? `UR ${u}こ・SSR ${s}こ！` : s ? `SSR ${s}こ！` : 'おつかれさま！';
  const ups = list.filter((e) => e.res && e.res.k === 'up').length;
  $('parDup').textContent = [ups ? `★が上がったものが${ups}こ` : '', refund ? `★3のものが${refund}こ。${refund}コインもどってきたよ` : ''].filter(Boolean).join('／');
  $('prAgain').textContent = S.admin ? 'もう10連' : `もう10連（${CFG.cost10}コイン）`;
  P.classList.add('done');
}
function openDetail(it) { const m = $('detB'); m.innerHTML = card(it, false, ''); bindCard(m); $('mDetail').classList.add('on'); }
function closeResult() { renderCloset(); renderZukan(); resetCine(); S.playing = false; lockPull(false); $('hint').style.opacity = ''; FX.clear(); setTimeout(() => setMood('normal'), 1600); }
