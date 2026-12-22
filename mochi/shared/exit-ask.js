/* exit-ask.js — 「どこへ行く？」（出口を押したときの選択肢。へやとカジノで同じ見た目・同じ書き方にするため、ここに1つだけ置く）
 *  ・ExitAsk.open(['casino', 'order']) → 選んだ行き先（'room' | 'casino' | 'order'）。やめたときは null
 *  ・ExitAsk.close()：外から閉じる（管理者がカジノを止めたときなど。やめたのと同じ）
 *  ・行き先を足すときは、PLACES に1行足す
 */
window.ExitAsk = (function () {
  var PLACES = {
    room: { name: 'もっちーのへやへ', icon: '<path d="M5 13h22v13.5a3.5 3.5 0 0 1-3.5 3.5h-15A3.5 3.5 0 0 1 5 26.5z" fill="#fff" stroke="#7d8aa0" stroke-width="1.5"/><path d="M2.6 14.6 16 3l13.4 11.6" fill="none" stroke="#e0764a" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M6.5 13.8 16 5.7l9.5 8.1z" fill="#fff"/><circle cx="11.3" cy="19.4" r="1.8" fill="#2a2a33"/><circle cx="20.7" cy="19.4" r="1.8" fill="#2a2a33"/><ellipse cx="8.1" cy="22.3" rx="2.07" ry="1.3" fill="#ffb3c4"/><ellipse cx="23.9" cy="22.3" rx="2.07" ry="1.3" fill="#ffb3c4"/><path d="M14.7 21.6q1.3 1.3 2.6 0" fill="none" stroke="#2a2a33" stroke-width="1.1" stroke-linecap="round"/>' },
    casino: { name: 'もちカジノへ', icon: '<rect x="3" y="5" width="26" height="22" rx="6" fill="#2a1745" stroke="#ffd45c" stroke-width="2"/><path d="M16 9.5l2.05 4.15 4.6.670-3.33 3.24.790 4.58L16 19.98l-4.11 2.16.790-4.58-3.33-3.24 4.6-.67z" fill="#ffd45c"/>' },
    order: { name: 'お弁当の画面へ', icon: '<rect x="3" y="8" width="26" height="18" rx="4" fill="#fff" stroke="#2bb597" stroke-width="2"/><path d="M16 8v18M16 17h13" stroke="#2bb597" stroke-width="2"/><circle cx="9.5" cy="17" r="3" fill="#e0764a"/><path d="M19.5 12.7h6M19.5 21.7h6" stroke="#8ed6c4" stroke-width="2" stroke-linecap="round"/>' }
  };
  var CSS = '.xask{position:fixed;inset:0;z-index:200;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(20,10,30,.55);animation:xaF .18s ease-out;font-family:system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif;font-size:16px;line-height:1.4;letter-spacing:0}.xask,.xask *{box-sizing:border-box}'
    + '.xask-c{width:100%;max-width:310px;padding:20px 18px 16px;border-radius:22px;background:#fffaf4;color:#4a342a;box-shadow:0 16px 40px rgba(0,0,0,.35);animation:xaC .24s cubic-bezier(.3,1.3,.5,1)}'
    + '.xask-c h3{margin:0 0 14px;text-align:center;font-size:18px;font-weight:900;letter-spacing:.04em}'
    + '.xask-c button{display:flex;align-items:center;width:100%;min-height:58px;margin:0 0 10px;padding:8px 14px;border:2px solid #f1d4bb;border-radius:16px;background:#fff;color:#4a342a;font-family:inherit;font-size:16px;font-weight:800;line-height:1.3;text-align:left;-webkit-tap-highlight-color:transparent}'
    + '.xask-c button:active{transform:scale(.97);background:#fff3e6}'
    + '.xask-c button svg{flex:none;width:36px;height:36px;margin-right:12px}'
    + '.xask-c button::after{content:"›";margin-left:auto;padding-left:8px;color:#d3a88a;font-size:22px;line-height:1}'
    + '.xask-c button.no{justify-content:center;min-height:44px;margin:2px 0 0;border-color:transparent;background:none;color:#8a7264;font-size:14px}'
    + '.xask-c button.no::after{content:none}'
    + '@keyframes xaF{from{opacity:0}}@keyframes xaC{from{transform:translateY(14px) scale(.94);opacity:0}}';
  var done = null, el = null;
  function finish(v) { if (!done) return; var f = done; done = null; if (el) { el.remove(); el = null; } f(v); }
  return {
    isOpen: function () { return !!done; },
    close: function () { finish(null); },
    open: function (list) {
      finish(null);
      if (!document.getElementById('xaskCss')) { var st = document.createElement('style'); st.id = 'xaskCss'; st.textContent = CSS; document.head.appendChild(st); }
      el = document.createElement('div'); el.className = 'xask'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'どこへ行く？');
      el.innerHTML = '<div class="xask-c"><h3>どこへ行く？</h3>' + list.map(function (k) { return '<button type="button" data-to="' + k + '"><svg viewBox="0 0 32 32" aria-hidden="true">' + PLACES[k].icon + '</svg>' + PLACES[k].name + '</button>'; }).join('') + '<button type="button" class="no" data-to="">やめる</button></div>';
      el.addEventListener('click', function (e) { e.stopPropagation(); var b = e.target.closest('[data-to]'); if (b) finish(b.getAttribute('data-to') || null); else if (e.target === el) finish(null); });
      document.body.appendChild(el);
      return new Promise(function (res) { done = res; });
    }
  };
})();
