/**
 * look-image.js — 着せかえの装飾品を「止まった絵」にする（お弁当画面の案内のもっちー用）
 *
 *  お弁当画面は軽く保ちたいので、装飾品の描き方（draw.js・重い）は読み込まない。
 *  そのかわり、へやで着がえたときに、つけている装飾品だけを透明な絵（PNG）にして渡す。
 *  お弁当画面（js/mochi.js）は、その絵を体の前後に重ねるだけ。体・顔・色は body.js で同じように描く。
 *
 *  MochiLookImage.make(look) → { key, color, url, meta }
 *    url  … 絵（data:image/png。装飾品がなければ ''）
 *    meta … { ppu, frame, groups, has, hand }
 *      絵は groups の順に横に並んだ「こま」。1こまは frame（体の座標）の範囲を ppu（1あたりの点の数）で描いたもの
 *      brow：まゆを着けているか（着けていれば、体の絵のほうの「まゆげ」は描かない）
 *      b ：体の後ろ（手に持つ物以外）       hb：手に持つ物の、体の後ろの部分
 *      f0：体の前（せなか・くび）          ff：顔の物（め・まゆ・ほっぺ・顔の前の物。向きに合わせて寄る）
 *      f1：体の前（あたま・あたまの上）     fh：手に持つ物（手の位置 hand から動かして重ねる）
 *  MochiLookImage.keyOf(look) … 着ている物が同じなら同じ文字（作り直すかどうかの目印）
 *
 *  先に ../shared/body.js と ../shared/draw.js を読み込んでおくこと。
 *  この絵の決まりを変えたら、VER を上げる（お弁当画面が古い絵を使わないように）。js/mochi.js の重ね方も合わせる
 */
const MochiLookImage = (() => {
  const VER = 2, PPU = 60, T = 0;
  const GROUPS = ['b', 'hb', 'f0', 'ff', 'f1', 'fh'];
  const FACE = ['face', 'brow', 'eye', 'cheek'];
  const isHand = (a) => a.slot === 'hand';
  const isFace = (a) => FACE.indexOf(a.slot) >= 0 || !!a.faceLike;
  const PICK = {
    b: (a) => !isHand(a), hb: isHand,
    f0: (a) => !isHand(a) && !isFace(a) && (a.slot === 'back' || a.slot === 'neck'),
    ff: (a) => !isHand(a) && isFace(a),
    f1: (a) => !isHand(a) && !isFace(a) && a.slot !== 'back' && a.slot !== 'neck',
    fh: isHand
  };
  const PHASE = { b: 'back', hb: 'back', f0: 'front', ff: 'front', f1: 'front', fh: 'front' };

  function idsOf(look) { return SLOTS.map((k) => look && look.acc && look.acc[k]).filter((id) => id && ACCS[id]); }
  function keyOf(look) { return 'v' + VER + '|' + ((look && look.color) || 'white') + '|' + idsOf(look).join(','); }

  function make(look) {
    const key = keyOf(look), color = (look && look.color) || 'white';
    const ids = idsOf(look);
    if (!ids.length) return { key, color, url: '', meta: null };
    const col = COLORS[color] || COLORS.white;
    const F = MochiAcc.FRAME, fw = F.x1 - F.x0, fh = F.y1 - F.y0;
    const tw = Math.ceil(fw * PPU), th = Math.ceil(fh * PPU);
    const cv = document.createElement('canvas'); cv.width = tw * GROUPS.length; cv.height = th;
    const c = cv.getContext('2d');
    const hand = MochiBody.handPos(0, 0, 1, 1);
    const view = { rot: 0, dark: !!col.dark, hand: { R: hand, L: MochiBody.handPos(0, 0, -1, 1) } };
    const has = [];
    GROUPS.forEach((g, i) => {
      const sel = ids.filter((id) => PICK[g](ACCS[id]));
      if (!sel.length) return;
      c.save();
      c.setTransform(PPU, 0, 0, PPU, i * tw - F.x0 * PPU, -F.y0 * PPU);
      c.beginPath(); c.rect(F.x0, F.y0, fw, fh); c.clip();
      MochiAcc.draw(c, sel, PHASE[g], T, view);
      c.restore();
      has.push(g);
    });
    let url = '';
    try { url = cv.toDataURL('image/png'); } catch (e) { url = ''; }
    return { key, color, url, meta: url ? { ppu: PPU, frame: { x0: F.x0, y0: F.y0, x1: F.x1, y1: F.y1 }, groups: GROUPS, has, hand, brow: ids.some((id) => ACCS[id].slot === 'brow') } : null };
  }
  return { make, keyOf, VER };
})();
