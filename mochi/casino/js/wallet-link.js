/* wallet-link.js — カジノのコイン・その日の記録・あなたのもっちーの見た目を、財布（へやと同じもの）とそろえる
 *  ・coins は財布のコインと同じ数にしておく。setCoins() のたびに差を財布へ（pushCoins）
 *  ・DAY（1日の上限で増えた分 c・むりょうで勝った回数 free）は、財布の day.cap・day.free。日付が変わったら 0 から
 *  ・管理者の端末：コインは数えない（∞ と表示。中では大きな数で遊べるようにする）
 */
const WALLET_ADMIN = !!MochiWallet.who.admin;
const ADMIN_COINS = 99999;
let walletBusy = false;
function pullCoins() {
  walletBusy = true;
  try { setCoins(WALLET_ADMIN ? ADMIN_COINS : MochiWallet.coins()); } finally { walletBusy = false; }
}
function pushCoins() {
  if (walletBusy || WALLET_ADMIN) return;
  const d = coins - MochiWallet.coins();
  if (d && !MochiWallet.apply([{ t: 'coins', n: d }])) { pullCoins(); toast('ほかの端末で使った分に合わせて、もちコインを直したよ'); }
}
let dayKey = '';
function dayRefresh() {
  const d = MochiWallet.day();
  if (d.d !== dayKey) { dayKey = d.d; DAY.c = d.cap; DAY.free = d.free; }
}
function pushDay(k, v) { if (v) MochiWallet.apply([{ t: 'day', d: dayKey || MochiWallet.today(), k, v }]); }
function pullLook() { const l = MochiWallet.state().look; MY.color = l.color || 'white'; MY.acc = Object.assign({}, l.acc); }
