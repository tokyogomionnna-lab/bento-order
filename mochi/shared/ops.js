/**
 * ops.js — もちコイン・持ち物の「変え方」のきまり（画面とサーバーで同じものを使う）
 *
 *  ★このファイルは gas-mochi/Ops.gs とまったく同じ中身にしておく（test/mochi.test.js が同じかどうかを確かめる）
 *    直すときは両方を同じように直す（tools/sync-mochi-ops.js で web → gas-mochi へ写せる）
 *
 *  状態（1人ぶん）：
 *    coins  もちコイン（管理者は数えない）
 *    owned  持っている物 { id: ★の数(1〜3) }
 *    pulled 管理者だけ：ガチャで出したことがある物 { id: ★ }（NEW を出すため）
 *    look   着ている物 { color, acc: { slot: id } }
 *    day    その日の記録 { d: 'YYYY-MM-DD', gacha: 無料ガチャを使ったか, cap: カジノで上限のある難易度で増えた分, free: むりょうで勝った回数 }
 *    ext    そのほか（遊びごとの前回の難易度など。小さな値だけ）
 *
 *  変え方（ops の1つ1つ）：
 *    { t: 'coins', n }            コインを n 増やす（マイナスで減らす）。足りないときは全部取りやめ
 *    { t: 'star', id, n }         持ち物の★を n にする（はじめて手に入れたときは 1）
 *    { t: 'pull', id, n }         管理者：ガチャで出した記録の★を n にする
 *    { t: 'look', look }          着がえ
 *    { t: 'day', d, k, v }        その日の記録。k='gacha' は true にする、'cap'・'free' は v を足す（日付が変わっていたら 0 から）
 *    { t: 'ext', k, v }           そのほかの値を入れる（v が null なら消す）
 */
var MochiOps = (function () {
  var MAX_EXT = 40;

  function empty() { return { coins: 0, owned: {}, pulled: {}, look: { color: 'white', acc: {} }, day: { d: '', gacha: false, cap: 0, free: 0 }, ext: {} }; }

  /** 足りない項目をうめて、形をそろえる（古い形・こわれた値でも落ちない） */
  function normalize(s) {
    s = s && typeof s === 'object' ? s : {};
    var o = {
      coins: Math.max(0, Math.floor(Number(s.coins) || 0)),
      owned: obj(s.owned), pulled: obj(s.pulled),
      look: { color: typeof (s.look && s.look.color) === 'string' ? s.look.color : 'white', acc: obj(s.look && s.look.acc) },
      day: { d: String((s.day && s.day.d) || ''), gacha: !!(s.day && s.day.gacha), cap: Math.max(0, Number(s.day && s.day.cap) || 0), free: Math.max(0, Number(s.day && s.day.free) || 0) },
      ext: obj(s.ext)
    };
    Object.keys(o.owned).forEach(function (k) { o.owned[k] = clampStar(o.owned[k]); });
    Object.keys(o.pulled).forEach(function (k) { o.pulled[k] = clampStar(o.pulled[k]); });
    return o;
  }
  function obj(x) { var o = {}; if (x && typeof x === 'object' && !Array.isArray(x)) Object.keys(x).forEach(function (k) { o[k] = x[k]; }); return o; }
  function clampStar(n) { n = Math.floor(Number(n) || 1); return n < 1 ? 1 : n > 3 ? 3 : n; }
  function copy(s) { return JSON.parse(JSON.stringify(s)); }

  /**
   * 状態に変え方をまとめて当てる（全部できるか、全部やめるか）
   * @param {object} state  今の状態（変えない）
   * @param {Array} ops     変え方
   * @param {{ admin?: boolean, today?: string }} opt  admin：コインを数えない
   * @return {{ ok: boolean, state: object, code?: string }}
   */
  function apply(state, ops, opt) {
    opt = opt || {};
    var s = copy(normalize(state));
    if (!Array.isArray(ops)) return { ok: false, state: normalize(state), code: 'BAD' };
    for (var i = 0; i < ops.length; i++) {
      var op = ops[i] || {};
      switch (op.t) {
        case 'coins': {
          var n = Math.floor(Number(op.n) || 0);
          if (opt.admin) break;
          if (s.coins + n < 0) return { ok: false, state: normalize(state), code: 'COINS' };
          s.coins += n; break;
        }
        case 'star': if (typeof op.id === 'string' && op.id) s.owned[op.id] = clampStar(op.n); break;
        case 'pull': if (typeof op.id === 'string' && op.id) s.pulled[op.id] = clampStar(op.n); break;
        case 'look': if (op.look && typeof op.look === 'object') s.look = { color: typeof op.look.color === 'string' ? op.look.color : 'white', acc: obj(op.look.acc) }; break;
        case 'day': {
          var d = String(op.d || '');
          if (!d) break;
          if (s.day.d !== d) s.day = { d: d, gacha: false, cap: 0, free: 0 };
          if (op.k === 'gacha') s.day.gacha = true;
          else if (op.k === 'cap' || op.k === 'free') s.day[op.k] = Math.max(0, s.day[op.k] + (Number(op.v) || 0));
          break;
        }
        case 'ext': {
          if (typeof op.k !== 'string' || !op.k) break;
          if (op.v === null || op.v === undefined) delete s.ext[op.k];
          else if (Object.keys(s.ext).length < MAX_EXT || op.k in s.ext) s.ext[op.k] = op.v;
          break;
        }
        default: return { ok: false, state: normalize(state), code: 'BAD' };
      }
    }
    return { ok: true, state: s };
  }

  /** その日の記録（日付が変わっていたら 0 から） */
  function dayOf(state, today) { var s = normalize(state); return s.day.d === today ? s.day : { d: today, gacha: false, cap: 0, free: 0 }; }

  return { empty: empty, normalize: normalize, apply: apply, dayOf: dayOf };
})();
