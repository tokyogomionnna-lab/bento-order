/* room-link.js — カジノ ⇄ へや（へやの casino-link.js と組みになっている）
 *  ・読み込めたら、へやに知らせる（へやは、それまでカジノのとびらの画面で待っている）
 *  ・MochiCasino.enter()：とびらが開いたとき、あなたのもっちーが手前からぴょんと入ってくる
 *  ・backToRoom()：もどるを押したら、あなたのもっちーが手前へ出ていってから、へやにもどる
 *  ・MochiCasino.stop()：管理者がカジノを止めたとき。結果の出ていない分のコインを返して、そのあとの勝ち負けは数えない
 */
const inRoom = () => { try { return window.parent !== window && !!window.parent.MochiRoom; } catch (e) { return false; } };
function meAnim(cls, ms) {
  const cv = $('meCv'); cv.classList.remove('me-in', 'me-out'); void cv.offsetWidth; cv.classList.add(cls);
  return sleep(ms);
}
window.MochiCasino = {
  enter() { meAnim('me-in', 700).then(() => $('meCv').classList.remove('me-in')); },
  /** 返したコインの数を返す（管理者の端末は 0） */
  stop() {
    if (STOPPED) return 0;
    const n = WALLET_ADMIN ? 0 : HOLD;
    if (n) setCoins(coins + n);
    HOLD = 0; STOPPED = true;
    return n;
  }
};
let leaving = false;
/** へやにもどる（へやの中で開いているとき） */
async function backToRoom() {
  if (leaving) return;
  MochiWallet.flush();
  if (!inRoom()) { history.back(); return; }
  leaving = true;
  try { await meAnim('me-out', 380); window.parent.MochiRoom.backFromCasino(); }
  catch (e) { /* そのまま */ }
  finally { setTimeout(() => { leaving = false; }, 1500); }
}
/** 読み込めた（画面が1回描けてから）ことを、へやに知らせる */
requestAnimationFrame(() => requestAnimationFrame(() => { try { if (inRoom() && window.parent.MochiRoom.casinoReady) window.parent.MochiRoom.casinoReady(); } catch (e) { /* へやの外で開いている */ } }));
