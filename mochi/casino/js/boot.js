/* boot.js — カジノの始まり（いちばん最後に読み込む） */
pullCoins(); dayRefresh(); pullLook();
const offWallet = MochiWallet.on((s, why) => {
  if (why === 'load' || why === 'reject') { pullCoins(); dayKey = ''; dayRefresh(); pullLook(); if (why === 'reject') toast('ほかの端末で使った分に合わせて、もちコインを直したよ'); }
});
window.addEventListener('pagehide', () => { try { offWallet(); } catch (e) { /* もう閉じている */ } });
