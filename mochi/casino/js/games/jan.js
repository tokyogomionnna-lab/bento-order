/* jan.js — じゃんけん */
/* ---- じゃんけん ---- */
GAME.jan = {
  setup() {
    $('felt').innerHTML = feltHtml(`<div class="spot" style="left:261px;top:61px"></div><div class="spot" style="left:261px;top:265px"></div>`);
    $('ctl').className = 'ctl'; $('ctl').style.bottom = '168px'; $('ctl').innerHTML = railHtml(); drawStack();
    $('hand').className = 'hand'; $('hand').innerHTML = [0, 1, 2].map((h) => `<button class="hc" data-h="${h}">${handSvg(h)}${NAMES[h]}</button>`).join('');
    G.aiko = false; G.paid = 0; react('happy'); dsay('いらっしゃいませ〜！ ボクがあいてだよ');
    const tok = G.tok; G.busy = true;
    (async () => { await sleep(600); if (!alive(tok)) return; await this.deal(); if (!alive(tok)) return; dsay('チップをおいて、カードを1まいえらんでね'); G.busy = false; })();
  },
  async deal() { DL.aR = 0.9; await sleep(160); $('felt').insertAdjacentHTML('beforeend', `<div class="tcard back in" id="cD" style="left:261px;top:61px"></div>`); await sleep(320); DL.aR = 0; },
  async pick(me) {
    if (G.busy) return; G.busy = true; const tok = G.tok;
    if (!G.aiko) { G.cfg.jan = { lv: 0, bet: G.bet }; payBet(); }
    $('ctl').classList.add('off');
    const b = $('hand').querySelector(`[data-h="${me}"]`); b.classList.add('go2'); $('hand').classList.add('lock');
    await sleep(300); if (!alive(tok)) return;
    $('felt').insertAdjacentHTML('beforeend', `<div class="tcard back inp" id="cP" style="left:261px;top:265px"></div>`);
    const mo = Math.floor(Math.random() * 3), res = (me - mo + 3) % 3;
    DL.bob = 1; dsay('いくよ〜… せーの！'); await sleep(900); DL.bob = 0; if (!alive(tok)) return;
    await Promise.all([flip($('cP'), `${handSvg(me)}${NAMES[me]}`), flip($('cD'), `${handSvg(mo)}${NAMES[mo]}`)]);
    await sleep(380); if (!alive(tok)) return;
    if (res === 0) {
      react('surprise', 1200); dsay('あいこ！ もういっかい！');
      $('resB').textContent = 'あいこ'; $('resE').textContent = ''; $('resS').textContent = ''; $('res').style.top = '330px'; $('res').className = 'res draw on';
      await sleep(1200); if (!alive(tok)) return; $('res').className = 'res';
      ['cP', 'cD'].forEach((k) => $(k).remove()); G.aiko = true;
      $('hand').className = 'hand'; $('hand').querySelectorAll('.hc').forEach((h) => h.classList.remove('go2'));
      await this.deal(); dsay('カードをえらんでね'); G.busy = false; return;
    }
    $(res === 2 ? 'cP' : 'cD').classList.add('win');
    finish(res === 2, { resTop: 330 });
  },
};
$('hand').addEventListener('click', (e) => { const b = e.target.closest('.hc'); if (b && G.id === 'jan') GAME.jan.pick(+b.dataset.h); });
