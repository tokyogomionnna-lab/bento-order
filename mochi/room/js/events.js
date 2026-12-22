/* events.js — ボタンなどのイベント */
/* =========================================================
 * 12. イベント登録
 * ========================================================= */
let toastT = 0; function toast(m) { const e = $('toast'); e.textContent = m; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 2100); }

// 画面タップでスキップ（10連NEW表示中はタップで次へ）
$('app').addEventListener('click', (e) => {
  if (!S.playing || S.resultReady) return;
  if (performance.now() - S.playStart < 280) return;
  if (S.newPickupTap) {
    if (e.target.closest('button')) return;
    S.newPickupTap();
    return;
  }
  if (S.inNewPickup) return;
  S.skippedRun = S.run;
  if (S.skip) S.skip();
});

$('srClose').addEventListener('click', () => { closeResult(); });
$('prClose').addEventListener('click', () => { closeResult(); });
$('testT').addEventListener('click', () => { const t = $('test'); t.classList.toggle('closed'); $('testT').textContent = '演出テスト（見本用）' + (t.classList.contains('closed') ? '▲' : '▼'); });
document.querySelectorAll('.tc').forEach((b) => b.addEventListener('click', () => { start({ demo: b.dataset.demo, free: true }); }));
$('buddyHit').addEventListener('click', () => {
  if (S.playing) return; S.buddyAct = { k: 'hop', t0: performance.now() };
  const lines = ['ぷにっ！', 'ボク、おしゃれしたいな', 'なにが出るかな？', 'キラキラほしい！', 'もちもちでしょ', '注文するとコインがもらえるよ'];
  setMood('happy', lines[Math.floor(Math.random() * lines.length)]); setTimeout(() => { if (!S.playing) setMood('normal'); }, 1400);
});
$('openRates').addEventListener('click', () => { renderRates(); $('mRates').classList.add('on'); });
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { $(b.dataset.close).classList.remove('on'); }));
document.querySelectorAll('.ml').forEach((l) => l.addEventListener('click', (e) => { if (e.target === l) l.classList.remove('on'); }));
