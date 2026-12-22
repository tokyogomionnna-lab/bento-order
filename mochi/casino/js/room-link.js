/* room-link.js — カジノ ⇄ へや（へやの casino-link.js と組みになっている）
 *  ・読み込めたら、へやに知らせる（へやは、それまでカジノのとびらの画面で待っている）
 *  ・MochiCasino.enter()：とびらが開いたとき、あなたのもっちーが手前からぴょんと入ってくる
 *  ・askExit()：出口を押したら、行き先（へや・お弁当の画面）を選ぶ。もっちーがこっちを向いて、手前へ出ていく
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
    HOLD = 0; STOPPED = true; ExitAsk.close();
    return n;
  }
};
let leaving = false;
/** 出口（下の「出る」・左上の「もどる」）：へやとお弁当の画面のどちらへ行くか選ぶ */
async function askExit() {
  if (leaving || STOPPED || ExitAsk.isOpen()) return;
  MochiWallet.flush();
  if (!inRoom()) { history.back(); return; }
  $('hs').textContent = 'もう行くの？';
  const to = await ExitAsk.open(['room', 'order']);
  if (!to || STOPPED) { $('hs').textContent = 'どれにしようかな〜？'; return; }
  leaving = true;
  try {
    // こっちを向いて、あいさつしてから、手前へ出ていく
    $('hs').textContent = 'またね〜！';
    const t0 = performance.now();
    await new Promise((res) => { const step = () => { const u = Math.min(1, (performance.now() - t0) / 380); ME.face = 1 - Math.pow(1 - u, 2); if (u < 1) requestAnimationFrame(step); else res(); }; step(); });
    await sleep(420);
    await meAnim('me-out', 380);
    $('meCv').style.visibility = 'hidden';
    const R = window.parent.MochiRoom;
    if (to === 'order') R.leaveFromCasino(); else R.backFromCasino();
  } catch (e) { ME.face = 0; $('meCv').style.visibility = ''; }
  finally { setTimeout(() => { leaving = false; }, 1500); }
}
/** 読み込めた（画面が1回描けてから）ことを、へやに知らせる */
requestAnimationFrame(() => requestAnimationFrame(() => { try { if (inRoom() && window.parent.MochiRoom.casinoReady) window.parent.MochiRoom.casinoReady(); } catch (e) { /* へやの外で開いている */ } }));
