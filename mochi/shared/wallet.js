/**
 * wallet.js — もちコイン・持ち物・着ている物・その日の記録（へやとカジノで共通。1つの画面に1つ）
 *
 *  使い方（へや・カジノの画面から）
 *    MochiWallet.ready             … 最初の読み込みが終わると解決する Promise（控えがあれば、すぐ使える）
 *    MochiWallet.who               … { id, name, admin }
 *    MochiWallet.coins()           … もちコイン（管理者は Infinity）
 *    MochiWallet.state()           … 状態のコピー（Ops.js の形）
 *    MochiWallet.today()           … 今日（日本時間）'YYYY-MM-DD'
 *    MochiWallet.day()             … 今日の記録 { gacha, cap, free }
 *    MochiWallet.apply(ops)        … 変え方をすぐ画面に当てて、まとめてサーバーへ送る。コインが足りなければ false
 *    MochiWallet.on(fn)            … 状態が変わったら fn(state, why) を呼ぶ（why：'load' 'apply' 'server' 'reject'）
 *    MochiWallet.flush()           … 送っていない分をすぐ送る（閉じる前など）
 *
 *  しくみ
 *    ・画面ではすぐに増やす・減らす（待たせない）。サーバーへは 1.2秒ごとにまとめて送る（受付IDつき。同じものは2回当たらない）
 *    ・送れなかった分はこの端末に控え、次に開いたときに送る
 *    ・ほかの端末で先にコインを使っていて足りなかったときは、サーバーの数に合わせ直す（why='reject'）
 *    ・通信はすべて MochiHost.api（お弁当アプリの mochiHost.js）を通す。だれの分かは向こうが決める
 */
var MochiWallet = (function () {
  // カジノ（へやの中の iframe）からは、へやの財布をそのまま使う（同じものを2つ持たない）
  try { if (window.parent !== window && window.parent.MochiWallet) return window.parent.MochiWallet; } catch (e) { /* 別のサイトの中なら自分で持つ */ }
  var host = findHost();
  var who = host.who() || { id: 'GUEST', name: 'ゲスト', admin: false };
  var KEY = 'mochi.v1.' + who.id + '.';
  var listeners = [];
  var base = load('state') || MochiOps.empty();   // サーバーで確かめた状態
  var queue = load('queue') || [];                 // まだ送っていない変え方 [{ reqId, ops }]
  var view = rebuild();                            // 画面に見せる状態（base ＋ queue）
  var timer = 0, sending = null;

  function findHost() {
    var w = window;
    for (var i = 0; i < 4; i++) { try { if (w.MochiHost) return w.MochiHost; } catch (e) { break; } if (w === w.parent) break; w = w.parent; }
    return window.MochiDevHost || { who: function () { return null; }, api: function () { return Promise.reject(new Error('へやの外では使えません')); }, close: function () { history.back(); } };
  }
  function load(k) { try { return JSON.parse(localStorage.getItem(KEY + k) || 'null'); } catch (e) { return null; } }
  function save(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) { /* 控えられないだけ */ } }
  function rebuild() {
    var s = MochiOps.normalize(base);
    queue.forEach(function (q) { var r = MochiOps.apply(s, q.ops, { admin: who.admin }); if (r.ok) s = r.state; });
    return s;
  }
  function emit(why) { listeners.forEach(function (fn) { try { fn(copy(), why); } catch (e) { /* 1つの失敗でほかを止めない */ } }); }
  function copy() { return JSON.parse(JSON.stringify(view)); }
  function newId() { return 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
  function today() { var t = new Date(Date.now() + 9 * 3600 * 1000); return t.toISOString().slice(0, 10); }

  function setBase(s, why) { base = MochiOps.normalize(s); save('state', base); view = rebuild(); emit(why); }

  function apply(ops) {
    var r = MochiOps.apply(view, ops, { admin: who.admin });
    if (!r.ok) return false;
    queue.push({ reqId: newId(), ops: ops }); save('queue', queue);
    view = r.state; emit('apply');
    clearTimeout(timer); timer = setTimeout(flush, 1200);
    return true;
  }

  /** 送っていない分を、古いものから1つずつ送る */
  function flush() {
    clearTimeout(timer);
    if (sending) return sending;
    if (!queue.length) return Promise.resolve();
    // まだ一度も送っていない分は、1つにまとめて送る（通信の回数を減らす）。
    // 一度送った分（届いたか分からない）は、同じ受付IDのまま中身を変えずに送り直す（2回当たらない）
    var q = queue[0];
    if (!q.tried) { while (queue.length > 1 && !queue[1].tried) { q.ops = q.ops.concat(queue[1].ops); queue.splice(1, 1); } }
    q.tried = true; save('queue', queue);
    sending = host.api('apply', { reqId: q.reqId, ops: q.ops }).then(function (d) {
      queue.shift(); save('queue', queue);
      setBase(d.state, d.rejected ? 'reject' : 'server');
    }, function (e) {
      if (e && e.retry === false) { queue.shift(); save('queue', queue); view = rebuild(); emit('reject'); }   // 受け付けられない内容：捨てる
      else { clearTimeout(timer); timer = setTimeout(flush, 15000); }                                          // 通信できない：あとでもう一度
    }).then(function () { sending = null; if (queue.length) { clearTimeout(timer); timer = setTimeout(flush, 300); } });
    return sending;
  }

  var ready = host.api('load', {}).then(function (d) { if (d && d.state) setBase(d.state, 'load'); if (queue.length) flush(); }, function () { emit('load'); });

  document.addEventListener('visibilitychange', function () { if (document.hidden) flush(); });
  window.addEventListener('pagehide', function () { flush(); });

  return {
    ready: ready,
    who: who,
    host: host,
    coins: function () { return who.admin ? Infinity : view.coins; },
    state: copy,
    today: today,
    day: function () { return MochiOps.dayOf(view, today()); },
    apply: apply,
    flush: flush,
    on: function (fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (x) { return x !== fn; }); }; },
    pending: function () { return queue.length; }
  };
})();
