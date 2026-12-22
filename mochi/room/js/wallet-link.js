/* wallet-link.js — へやの状態 S と、財布（../shared/wallet.js）をそろえる
 *
 *  ・pullWallet()：財布の中身を S に入れて、画面を描き直す（開いたとき・サーバーの数に合わせ直したとき）
 *  ・pushWallet()：S と財布の差を「変え方」にして財布へ渡す（コインの増減・★・着がえ・無料ガチャ）
 *    コインを使う所（ガチャ）・もらう所（★3のあとのダブり）・着がえ では、S を変えたあとにこれを呼ぶ
 *  ・管理者の端末：コインは無限（数えない）。持ち物はぜんぶ。ガチャで出した物は pulled に記録（NEW のため）
 *  ・shareLook()：着せかえを、お弁当画面の案内のもっちーにも渡す（装飾品は look-image.js で止まった絵にして）
 */
let walletSyncing = false;
function pullWallet(why) {
  const w = MochiWallet.state(), d = MochiWallet.day();
  walletSyncing = true;
  try {
    S.admin = !!MochiWallet.who.admin;
    $('test').hidden = !S.admin;                       // ガチャの演出テストは管理者の端末だけ
    S.coins = S.admin ? 0 : w.coins;
    S.owned = new Set(Object.keys(w.owned)); S.stars = Object.assign({}, w.owned);
    S.pulled = new Set(Object.keys(w.pulled)); S.starsA = Object.assign({}, w.pulled);
    S.look = { color: w.look.color || 'white', acc: Object.assign({}, w.look.acc) };
    S.freeUsed = d.gacha ? today() : '';
    setCoins(S.coins);
    if (typeof lockPull === 'function' && !S.playing) lockPull(false);
    if (typeof renderCloset === 'function') renderCloset();
    if (typeof RW !== 'undefined' && RW.focus === 'book') renderZukan();
  } finally { walletSyncing = false; }
  if (why === 'reject') toast('ほかの端末で使った分に合わせて、もちコインを直したよ');
}
function pushWallet() {
  if (walletSyncing || typeof MochiWallet === 'undefined') return;
  const w = MochiWallet.state(), ops = [];
  if (!S.admin && S.coins !== w.coins) ops.push({ t: 'coins', n: S.coins - w.coins });
  const rec = S.admin ? S.pulled : S.owned, st = S.admin ? S.starsA : S.stars, cur = S.admin ? w.pulled : w.owned;
  rec.forEach((id) => { const n = st[id] || 1; if (cur[id] !== n) ops.push({ t: S.admin ? 'pull' : 'star', id, n }); });
  if (S.look.color !== w.look.color || JSON.stringify(sortKeys(S.look.acc)) !== JSON.stringify(sortKeys(w.look.acc))) ops.push({ t: 'look', look: { color: S.look.color, acc: Object.assign({}, S.look.acc) } });
  if (S.freeUsed === today() && !MochiWallet.day().gacha) ops.push({ t: 'day', d: today(), k: 'gacha' });
  if (!ops.length) return;
  if (!MochiWallet.apply(ops)) pullWallet('reject');
  if (ops.some((o) => o.t === 'look')) shareLook();
}
/** 着せかえを、お弁当画面の案内のもっちーに渡す（少し待ってから。続けて着がえても作るのは最後の1回） */
let lookTimer = 0;
function shareLook() {
  clearTimeout(lookTimer);
  lookTimer = setTimeout(() => {
    try {
      const H = parent !== window && parent.MochiHost; if (!H || !H.saveLook) return;
      const lk = { color: S.look.color, acc: Object.assign({}, S.look.acc) }, src = MochiBody.lookKey(lk);
      if (H.lookSrc && H.lookSrc() === src) return;               // もう同じ着せかえを渡してある
      const rec = MochiLookImage.make(lk); rec.src = src; H.saveLook(rec);
    } catch (e) { /* 渡せなくても、へやはそのまま */ }
  }, 400);
}
function sortKeys(o) { const r = {}; Object.keys(o || {}).sort().forEach((k) => { r[k] = o[k]; }); return r; }
