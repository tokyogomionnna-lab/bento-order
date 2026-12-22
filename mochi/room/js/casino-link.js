/* casino-link.js — へや ⇄ もちカジノ
 *  ・カジノは ../casino/ の別ページ。行くときに読み込み、へやにもどったら消す（見えない所で電池を使わない）
 *  ・へやを左へスワイプ、または右はしの「あそびば」で行く。カジノの左上の「もどる」で、へやにもどる
 *    （カジノが MochiRoom.backFromCasino() を呼ぶ。カジノは読み込めたら MochiRoom.casinoReady() を呼ぶ）
 *  ・コインはへやと同じ財布（カジノはへやの MochiWallet をそのまま使う）
 *
 *  行くとき：もっちーがへやのとびらに入る → カジノのとびら（まるいもっちーが5つ波のように跳ねる「向かってるよ…」）。その間にカジノを見えない所で読み込む
 *            → しっかり読み込めてから、とびらが左右に開いて、カジノのもっちーが入ってくる
 *            （読み込めなかったら、とびらからもどってきて「うまく行けなかった」）
 *  もどるとき：カジノのもっちーが手前へ出ていく → とびらが閉まる（カジノはここで消す）→ とびらが消えて、へやのとびらからもっちーが出てくる
 */
const ARC_MIN_MS = 900;        // 読み込みが早くても、とびらの画面はこれだけ見せる（ぱっと切り替わらないように）
const ARC_MAX_MS = 15000;      // これだけ待っても読み込めなければ、あきらめてへやにもどる
let arcReady = null;           // カジノが「読み込めた」と言ってきたら呼ぶ
/* 管理者の設定（全員）：カジノを使えるか。止まっているときは「あそびば」を出さず、スワイプでも行けない */
let casinoOn = true;
function showCasinoDoor() { $('toArc').hidden = !casinoOn; }
const casinoWin = () => { const f = $('arcade').querySelector('iframe'); try { return f && f.contentWindow; } catch (e) { return null; } };

function arcLoadShow(text) {
  const el = $('arcLoad');
  el.classList.remove('open', 'done'); el.classList.add('shut'); el.hidden = false;
  void el.offsetWidth; el.classList.remove('shut');
  $('alTxt').textContent = text;
}
function arcLoadHide() { const el = $('arcLoad'); el.hidden = true; el.classList.remove('open', 'done', 'shut', 'back'); }

/** へやのとびらから、もっちーが出てきていつもの場所へ（へやに入ったときと同じ動き） */
async function buddyOutOfDoor(text) {
  BD.x = DOOR.x; BD.y = DOOR.y; BD.s = depthS(DOOR.y); BD.lift = 0; bdPlace(); S.bdRot = 0; $('buddy').style.opacity = '0'; $('say').style.opacity = '0';
  $('rDoor').classList.add('open'); SFX.tap(); await sleep(220);
  await tween(160, (u) => { $('buddy').style.opacity = u; });
  $('say').style.opacity = ''; setMood('happy', text);
  await bdHopTo(HOME.x, HOME.y, 3, 1300, 1);
  $('buddy').style.opacity = '';
  $('rDoor').classList.remove('open');
  setTimeout(() => { if (!S.playing && !RW.focus && !ROOM.classList.contains('arc')) setMood('normal', 'さわってみてね！'); }, 1600);
}

async function goArcade() {
  if (!casinoOn || S.busyNav || S.playing || RW.focus || ROOM.classList.contains('arc')) return;
  S.busyNav = true;
  try {
    // 先に、見えない所でカジノを読み込みはじめる（もっちーがとびらに入っている間にも進む）
    const box = $('arcade');
    const ready = new Promise((res) => { arcReady = res; });
    box.innerHTML = '<iframe title="もちカジノ" src="../casino/index.html"></iframe>';
    // もっちーが、へやのとびらに入る
    SFX.boing(); setMood('happy', 'カジノに行ってくるね！');
    $('rDoor').classList.add('open');
    await tween(260, (u) => { S.bdRot = -1.3 * easeO(u); });
    await bdHopTo(DOOR.x, DOOR.y, 3, 700);
    await tween(180, (u) => { $('buddy').style.opacity = 1 - u; $('say').style.opacity = String(1 - u); });
    S.bdRot = 0; $('rDoor').classList.remove('open');
    // カジノのとびら（読み込み中）
    arcLoadShow('もちカジノに向かってるよ…');
    const t0 = performance.now();
    const ok = await Promise.race([ready.then(() => true), sleep(ARC_MAX_MS).then(() => false)]);
    arcReady = null;
    if (!ok) {
      box.innerHTML = '';
      $('alTxt').textContent = 'うまく行けなかったよ…';
      await sleep(900); arcLoadHide();
      await buddyOutOfDoor('電波がよくないみたい。もう一度ためしてね');
      return;
    }
    const wait = ARC_MIN_MS - (performance.now() - t0);
    if (wait > 0) await sleep(wait);
    // とびらが開いて、カジノへ
    $('arcLoad').classList.add('done'); $('alTxt').textContent = 'ついた！';
    await sleep(260);
    ROOM.classList.add('arc');
    const cw = casinoWin(); try { if (cw && cw.MochiCasino) cw.MochiCasino.enter(); } catch (e) { /* 動きなしで入る */ }
    SFX.pop(); $('arcLoad').classList.add('open');
    await sleep(640);
    arcLoadHide(); ROOM.classList.add('arcdone');
  } finally { S.busyNav = false; }
}

async function goRoomFromArcade() {
  if (!ROOM.classList.contains('arc') || S.busyNav) return;
  S.busyNav = true;
  try {
    SFX.tap();
    pullWallet();
    // とびらが閉まって、カジノを消す
    const el = $('arcLoad');
    el.hidden = false; el.classList.add('shut', 'open', 'back'); void el.offsetWidth; el.classList.remove('shut');
    $('alTxt').textContent = '';
    el.classList.remove('open');
    await sleep(640);
    ROOM.classList.remove('arc', 'arcdone');
    $('arcade').innerHTML = '';
    // とびらが消えて、へやのとびらからもっちーが出てくる
    await tween(260, (u) => { el.style.opacity = String(1 - u); });
    el.style.opacity = ''; arcLoadHide();
    await buddyOutOfDoor('ただいま〜！');
  } finally { S.busyNav = false; }
}

window.MochiRoom = {
  backFromCasino: goRoomFromArcade,
  casinoReady() { if (arcReady) arcReady(); },
  /** 管理者が「カジノだけ止める」を切り替えた。カジノにいる（向かっている）なら true（窓口が案内を出して closeCasino を呼ぶ） */
  setCasino(on) {
    casinoOn = on !== false; showCasinoDoor();
    return !casinoOn && !!casinoWin();
  },
  /** カジノを閉じて、へやにもどる。返したコインの数を返す */
  closeCasino() {
    const n = stopCasino();
    (async () => { for (let i = 0; i < 200 && S.busyNav; i++) await sleep(100); await goRoomFromArcade(); })();
    return n;
  },
  /** へやごと止まる：ガチャの途中なら結果まで進めて（品物を受け取って）、カジノの分のコインを返して、財布を送る */
  async prepareClose() {
    if (S.playing && !S.resultReady) {
      S.skippedRun = S.run; if (S.skip) S.skip();
      for (let i = 0; i < 30 && !S.resultReady; i++) await sleep(50);
    }
    const n = stopCasino();
    MochiWallet.flush();
    return n;
  }
};
function stopCasino() {
  const cw = casinoWin(); let n = 0;
  try { if (cw && cw.MochiCasino) n = cw.MochiCasino.stop(); } catch (e) { /* 読み込みの途中 */ }
  if (n) pullWallet();
  return n;
}
try { const H = parent !== window && parent.MochiHost; if (H && H.casinoOn) casinoOn = H.casinoOn(); } catch (e) { /* へやだけで開いている */ }
showCasinoDoor();
$('toArc').addEventListener('click', (e) => { e.stopPropagation(); goArcade(); });
function swipeOn(el, fn) {
  let x0 = null, y0 = 0, t0 = 0;
  const down = (x, y) => { x0 = x; y0 = y; t0 = Date.now(); };
  const up = (x, y) => { if (x0 == null) return; const dx = x - x0, dy = y - y0; x0 = null; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5 && Date.now() - t0 < 700) fn(dx); };
  el.addEventListener('touchstart', (e) => { const p = e.touches[0]; down(p.clientX, p.clientY); }, { passive: true });
  el.addEventListener('touchend', (e) => { const p = e.changedTouches[0]; up(p.clientX, p.clientY); }, { passive: true });
  el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') down(e.clientX, e.clientY); });
  el.addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse') up(e.clientX, e.clientY); });
}
swipeOn($('stage'), (dx) => { if (dx < 0 && !$('fpanel').classList.contains('on')) goArcade(); });
