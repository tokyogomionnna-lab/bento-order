/* enter-leave.js — へやに入る・出る
 *  入る：お弁当アプリ（mochiHost.js）が、押した所から丸く広げてこのページを見せる → へやのとびらから、もっちーが出てくる
 *  出る：もっちーがへやのとびらに入る → お弁当アプリに「閉じて、注文画面へ」と伝える（丸くしぼんで、お弁当の画面にもどる）
 */
async function enterRoom() {
  S.busyNav = true;
  try {
    RW.focus = null; ROOM.classList.remove('focused', 'f-closet', 'f-book', 'f-gacha'); $('fpanel').classList.remove('on');
    RW.cur = baseT(); setWorld(RW.cur, 0);
    BD.x = DOOR.x; BD.y = DOOR.y; BD.s = depthS(DOOR.y); BD.lift = 0; bdPlace(); S.bdRot = 0; $('buddy').style.opacity = '0'; $('say').style.opacity = '0';
    document.querySelectorAll('#pgRoom .hdr [data-coin]').forEach(drawCoin);
    await sleep(420);
    $('rDoor').classList.add('open'); SFX.tap(); await sleep(260);
    await tween(160, (u) => { $('buddy').style.opacity = u; });
    $('say').style.opacity = ''; setMood('happy', 'ただいま〜！');
    await bdHopTo(HOME.x, HOME.y, 3, 1400, 1);
    $('buddy').style.opacity = '';
    $('rDoor').classList.remove('open');
    setTimeout(() => { if (!S.playing && !RW.focus) setMood('normal', 'さわってみてね！'); }, 1600);
  } finally { S.busyNav = false; }
}
async function leaveRoom() {
  if (S.busyNav || S.playing) return;
  if (RW.focus) await unfocus();
  S.busyNav = true;
  try {
    setMood('happy', 'またね〜！');
    $('rDoor').classList.add('open'); SFX.tap();
    await tween(260, (u) => { S.bdRot = -1.3 * easeO(u); });       // とびら（左のおく）の方を向く
    await bdHopTo(DOOR.x, DOOR.y, 3, 760);
    await tween(200, (u) => { $('buddy').style.opacity = 1 - u; });
    S.bdRot = 0;
    $('rDoor').classList.remove('open'); await sleep(200);
    MochiWallet.flush();                       // 送れなかった分は、この端末に控えて次に開いたときに送る（待たせない）
    MochiWallet.host.close({ to: 'order' });
  } finally { S.busyNav = false; }
}
