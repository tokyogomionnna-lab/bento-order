/* game.js — もっちーレース：出馬表・馬券・レースの画面・写真判定・結果 */
/* ---- 画面 ---- */
GAME.race = {
  rno: 0,
  setup() {
    this.rno++; const rand = Math.random;
    this.R = kbMakeRace(rand); this.O = null; this.tk = []; this.sel = []; this.type = 'tan'; G.bet = Math.min(G.bet || 0, coins);
    this.R.F.forEach((h) => { h.spr = kbSprites(h); h.img = (() => { const c = document.createElement('canvas'); c.width = 40; c.height = 38; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(h.spr[0], 0, 0, 40, 38); return c.toDataURL(); })(); });
    $('game').insertAdjacentHTML('beforeend', `<div class="kb gx" id="kb"></div><div class="kbrace gx" id="kbRace"><canvas id="kbCv" width="195" height="358"></canvas><div class="kbhud" id="kbHud"></div></div><div class="kbres gx" id="kbRes"></div>`);
    this.render(); this.calcOdds(G.tok);
  },
  /** オッズ：先にレースを200回走らせて、勝つ確率を出す（少しずつ計算して、画面を止めない） */
  calcOdds(tok) {
    const N = 200, win = Array(8).fill(0), top3 = Array(8).fill(0), w3 = {}; let k = 0;
    const step = () => {
      if (!alive(tok)) return;
      for (let j = 0; j < 10 && k < N; j++, k++) {
        const o = kbSim(this.R, Math.random, false, 1 / 10).order; win[o[0]]++; top3[o[0]]++; top3[o[1]]++; top3[o[2]]++;
        for (const [a, b] of [[o[0], o[1]], [o[0], o[2]], [o[1], o[2]]]) { const key = Math.min(a, b) + '-' + Math.max(a, b); w3[key] = (w3[key] || 0) + 1; }
      }
      if (k < N) { const el = $('kbCalc'); if (el) el.textContent = `オッズを計算中… ${Math.round(k / N * 100)}%`; setTimeout(step, 0); return; }
      this.P = win.map((x) => (x + 0.5) / (N + 4)); const S = this.P.reduce((a, b) => a + b, 0); this.P = this.P.map((x) => x / S);
      const p3 = top3.map((x) => (x + 1.5) / (N + 4)); for (const key in w3) w3[key] /= N;
      this.P3 = p3; this.O = kbOdds(this.P, Math.random, { p3, w3 }); this.render();
    };
    setTimeout(step, 30);
  },
  bet() { return KB.BETS.find((b) => b[0] === this.type); },
  /** えらんだ組み合わせのオッズ（ない時は null） */
  oddsOf(type, s) {
    const O = this.O; if (!O) return null; const b = KB.BETS.find((x) => x[0] === type); if (s.length < b[2]) return null;
    if (type === 'tan') return O.tan[s[0]];
    if (type === 'fuku') return O.fuku(s[0]);
    if (type === 'wide') return O.wide(s[0], s[1]);
    return O[type](...s);
  },
  oddsTxt(o) { return o == null ? '—' : Array.isArray(o) ? `${o[0].toFixed(1)}〜${o[1].toFixed(1)}倍` : `${o.toFixed(1)}倍`; },
  selTxt(type, s) { const b = KB.BETS.find((x) => x[0] === type); return s.map((i) => `<i class="wk" style="--w:${KB.WAKU[i]};--t:${KB.WAKUT[i]}">${i + 1}</i>`).join(b[3] ? '→' : '・'); },
  total() { return this.tk.reduce((a, t) => a + t.amt, 0); },
  render() {
    const R = this.R, O = this.O, b = this.bet(), V0 = kbV0(R.D);
    const head = `<div class="kbh">${WALLET_ADMIN ? '<button class="kbpt" id="kbPT" data-kb="pt">写真判定テスト</button>' : ''}<b>第${this.rno}R ${R.title}</b><span>芝${R.D}m・${R.dir === 'R' ? '右回り' : '左回り'}・${R.weather}・馬場 ${R.ground}・8頭</span></div>`;
    const tabs = `<div class="kbtabs">${KB.BETS.map((x) => `<button data-kt="${x[0]}" class="${x[0] === this.type ? 'on' : ''}">${x[1]}</button>`).join('')}</div>
`;
    const rows = R.F.map((h, i) => {
      const m = KB.MOOD[h.mood], pos = this.sel.indexOf(i), mk = pos < 0 ? '' : b[3] ? `${pos + 1}着` : '◯';
      const gs = [['スピ', h.sp], ['スタ', h.stm], ['根性', h.gt], ['瞬発', h.ac], ['賢さ', h.wi], ['ゲート', h.gate]].map(([l, x]) => { const [g, c] = kbGrade(x); return `<i>${l}<b style="color:${c}">${g}</b></i>`; }).join('');
      return `<button class="kbrow ${pos >= 0 ? 'sel' : ''}" data-kh="${i}"><i class="wk big" style="--w:${KB.WAKU[i]};--t:${KB.WAKUT[i]}">${i + 1}</i><img src="${h.img}" alt="">
        <span class="nm"><b>${h.name}</b><small>${h.oonige ? '大逃げ' : KB.SJ[h.style]}　<em style="color:${m[3]}">${m[2]}${m[0]}</em>　距離${h.aptMark}${R.ground !== '良' ? `　馬場${h.wetMark}` : ''}</small><span class="st">${gs}</span></span><span class="od">${O ? `<b>${O.tan[i].toFixed(1)}</b><small>${O.pop[i]}番人気</small>` : '<small>…</small>'}</span><span class="mk">${mk}</span></button>`;
    }).join('');
    const o = this.oddsOf(this.type, this.sel), need = b[2] - this.sel.length;
    const selbar = !O ? `<div class="kbsel"><span id="kbCalc">オッズを計算中…</span></div>`
      : `<div class="kbsel"><span class="bt">${b[1]}</span>${need > 0 ? `<span class="hint">${b[3] ? `${this.sel.length + 1}着のもっちーを えらんでね` : `もっちーを あと${need}頭 えらんでね`}<small>${b[4]}</small></span>`
        : `<span class="cb">${this.selTxt(this.type, this.sel)}</span><span class="o">${this.oddsTxt(o)}</span><button class="kbbuy" data-kb="buy">${G.bet ? `${G.bet}まい かう` : '★むりょうで1まい'}</button>`}</div>`;
    const tks = this.tk.length ? this.tk.map((t, k) => `<span class="kbtk ${t.free ? 'free' : ''}">${KB.BETS.find((x) => x[0] === t.type)[1]} ${this.selTxt(t.type, t.sel)} <b>${t.free ? '★' : t.amt + 'まい'}</b><button data-kx="${k}">×</button></span>`).join('') : '<span class="none">まだ馬券がないよ。もっちーをえらんで「かう」</span>';
    const cs = CHIPS();
    $('kb').innerHTML = `${head}<div class="kbrows">${rows}</div>${tabs}${selbar}<div class="kbtks">${tks}</div>
      <div class="kbrail n${cs.length}">${cs.map((v) => `<button class="chip${v >= 100 ? ' hi' : ''}" style="--c:${chipColor(v)}" data-kc="${v}"><b>${v}</b></button>`).join('')}<button class="clr" data-kc="0">もどす</button><span class="amt">1まいあたり<b>${G.bet || '★'}</b></span></div>
      <div class="kbgo"><span>馬券 ${this.tk.length}まい・合計 <b>${this.total()}</b>まい</span><button class="mbtn go" data-kb="start" ${O && this.tk.length ? '' : 'disabled'}>レーススタート</button></div>`;
  },
  tapRow(i) {
    const b = this.bet(), k = this.sel.indexOf(i);
    if (k >= 0) this.sel.splice(k, 1); else if (this.sel.length < b[2]) this.sel.push(i); else if (b[2] === 1) this.sel = [i]; else { toast(`${b[1]}は${b[2]}頭までだよ`); return; }
    this.render();
  },
  buy() {
    const s = this.sel.slice(), b = this.bet(); if (s.length < b[2]) return;
    const sel = b[3] ? s : s.slice().sort((x, y) => x - y);
    if (!G.bet) {
      if (this.tk.some((t) => !t.free)) { toast('チップの馬券があるときは、むりょうは使えないよ'); return; }
      if (this.tk.some((t) => t.free)) { toast('むりょうの馬券は1まいだけだよ'); return; }
      this.tk.push({ type: this.type, sel, amt: 0, free: true });
    } else {
      if (this.tk.some((t) => t.free)) { toast('むりょうの馬券をけしてから買ってね'); return; }
      if (this.total() + G.bet > coins) { toast('コインがたりないよ'); return; }
      const same = this.tk.find((t) => t.type === this.type && t.sel.join() === sel.join());
      if (same) same.amt += G.bet; else this.tk.push({ type: this.type, sel, amt: G.bet });
    }
    this.sel = []; this.render();
  },
  /* ---- レース ---- */
  async start(tok) {
    if (!this.O || !this.tk.length) return;
    const paid = this.total(); if (paid > coins) { toast('コインがたりないよ'); return; }
    G.busy = true; if (paid) setCoins(coins - paid); HOLD = paid;
    this.S = kbSim(this.R, Math.random, true); this.pset = null;
    $('kb').classList.add('off'); $('kbRace').classList.add('on');
    await this.play(tok); if (!alive(tok)) return;
    this.result();
  },
  /** テスト用：写真判定になる接戦をさがして、ゴール前だけを見せる（コインは動かない） */
  async photoTest(tok) {
    if (G.busy) return; G.busy = true; const btn = $('kbPT'); if (btn) btn.textContent = '接戦をさがし中…';
    let best = null, bg = 1e9;
    for (let k = 0; k < 400 && alive(tok); k++) {
      const s = kbSim(this.R, Math.random, true), g = (s.fin[s.order[1]] - s.fin[s.order[0]]) * kbV0(this.R.D);
      if (g < bg) { bg = g; best = s; } if (g < 0.2) break;
      if (k % 6 === 5) await sleep(0);
    }
    if (!alive(tok)) return;
    this.S = best; this.pset = null; $('kb').classList.add('off'); $('kbRace').classList.add('on');
    await this.play(tok, { from: Math.max(0, best.fin[best.order[0]] - 4), test: true }); if (!alive(tok)) return;
    $('kbRace').classList.remove('on'); $('kb').classList.remove('off'); G.busy = false; this.render();
  },
  /** ゲートインの時刻（奇数番から。少しずつずらして、ゆっくり） */
  gateT(k) { const i = KB_GATE.indexOf(k); return -5.6 + i * 0.48 + (((k * 37) % 10) / 10 - 0.5) * 0.24; },
  /** 記録の時刻 t のときの位置（こまの間はなめらかにつなぐ）。t<0 はゲートイン中 */
  posAt(t) {
    const Fr = this.S.frames;
    if (t < 0) {
      return this.R.F.map((h, k) => {
        const te = this.gateT(k), wait = -10 - (k % 3) * 2.4 + Math.sin(t * 0.9 + k * 1.7) * 0.7;
        const u = Math.max(0, Math.min(1, (t - te) / 1.3)), e = u * u * (3 - 2 * u);
        const lw = k + Math.sin(t * 0.7 + k) * 0.25 * (1 - e);
        return [wait + (0 - wait) * e, lw, u > 0 && u < 1 ? 2 : 0.6, 0];
      });
    }
    const idx = Math.max(0, t * 15 - 1), i0 = Math.min(Fr.length - 2, Math.floor(idx)), u = Math.min(1, idx - i0), A = Fr[i0], B = Fr[i0 + 1];
    return A.map((a, k) => [a[0] + (B[k][0] - a[0]) * u, a[1] + (B[k][1] - a[1]) * u, a[2] + (B[k][2] - a[2]) * u, a[3]]);
  },
  play(tok, opt = {}) {
    const R = this.R, S = this.S, Fr = S.frames, D = R.D, V0 = kbV0(D), cv = $('kbCv'), c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
    const o = S.order, gap12 = (S.fin[o[1]] - S.fin[o[0]]) * V0, photo = gap12 < 0.45, oon = R.F.findIndex((h) => h.oonige);
    const hud = $('kbHud'); hud.innerHTML = `<div class="kbtop"><span id="kbRem"></span><span id="kbTime"></span></div><div class="kbcorner" id="kbCor"></div>
      <div class="kbflash" id="kbFlash"></div><div class="kblamp" id="kbLamp">写真判定</div><div class="kbphoto" id="kbPhoto"><i class="sh" id="kbSh"></i><img id="kbPImg" alt=""><div id="kbPTx"></div></div>
      <div class="kbwipe" id="kbWipe"><b>最後の直線へ！</b></div>
      <div class="kbbot"><div class="kbord" id="kbOrd"></div>${opt.test ? '' : '<div class="kbcam"><button data-cm="-1">◀</button><span id="kbCam">📷 全体カメラ</span><button data-cm="1">▶</button></div>'}<div class="kbtalk" id="kbTalk"></div><div class="kbbtns" id="kbBtns">${opt.test ? '' : '<button class="kbff" id="kbSkip">⏭ 最後の直線までスキップ</button>'}<button class="kbff" data-sp="2">▶▶ 2.0x</button><button class="kbff" data-sp="4">▶▶ 4.0x</button></div></div>`;
    let ff = 1;
    hud.querySelectorAll('[data-sp]').forEach((b) => { b.onclick = () => { const v = +b.dataset.sp; ff = ff === v ? 1 : v; hud.querySelectorAll('[data-sp]').forEach((x) => x.classList.toggle('on', +x.dataset.sp === ff)); }; });
    // ---- 追いかけカメラ：順位の番号をタップ、または ◀▶ で、見たいもっちーをえらぶ
    let stripOrd = [];
    const setFol = (k) => { st.fol = st.fol === k ? -1 : k; if ($('kbCam')) $('kbCam').innerHTML = st.fol < 0 ? '📷 全体カメラ' : `📷 ${nm(st.fol)}を追いかけ中 <b>✕</b>`; };
    if (!opt.test) {
      $('kbOrd').addEventListener('pointerdown', (e) => { const el = e.target.closest('[data-fk]'); if (el) setFol(+el.dataset.fk); });
      hud.querySelectorAll('[data-cm]').forEach((b) => { b.onclick = () => { const L = stripOrd; if (!L.length) return; const i = L.indexOf(st.fol); setFol(i < 0 ? (R.dir === 'R' ? L[0] : L[L.length - 1]) : L[(i + +b.dataset.cm + L.length) % L.length]); }; });
      $('kbCam').onclick = () => { if (st.fol >= 0) setFol(st.fol); };
    }
    // 最後の直線の入り口（のこり380m）の少し手前まで、とばす。ワイプで画面を切りかえる
    const frS = Fr.findIndex((f) => Math.max(...f.map((x) => x[0])) >= D - KB.NOSE - 440), tSkip = Math.max(0, (frS + 1) / 15 - 0.3);
    if ($('kbSkip')) $('kbSkip').onclick = () => {
      if (st.freeze || st.hold || st.t >= tSkip) return;
      $('kbSkip').disabled = true; st.hold = true;
      const w = $('kbWipe'); w.classList.remove('on'); void w.offsetWidth; w.classList.add('on');
      setTimeout(() => {
        if (!alive(tok)) return;
        st.t = tSkip; st.first = true; st.lock = false; st.spd = 2.4; st.corner = 4;
        ['g0', 'g4', 'g8', 'start', 'late', 'good', 'lead1', 'oo', 'muko', 'sp'].forEach((k) => { st.said[k] = 1; });
        talk('さあ、4コーナーをまわって…');
      }, 460);
      setTimeout(() => { st.hold = false; w.classList.remove('on'); }, 1000);
    };
    const mine = new Set(opt.test ? [] : this.tk.flatMap((t) => t.sel)); this.mine = mine;
    const nm = (i) => `<i class="wk" style="--w:${KB.WAKU[i]};--t:${KB.WAKUT[i]}">${i + 1}</i>${R.F[i].name}`, bd = (i) => `<i class="wk" style="--w:${KB.WAKU[i]};--t:${KB.WAKUT[i]}">${i + 1}</i>`;
    const talk = (s) => { $('kbTalk').innerHTML = s; };
    const st = { t: opt.from ?? -6.4, spd: 1, cam: -6, off: 0, K: 4, first: true, lock: false, lastLead: -1, leadT: 0, said: {}, corner: -1, kakSaid: {}, rank0: null, freeze: 0, photoDone: false, fol: -1 };
    talk(opt.test ? 'テスト：写真判定になる接戦の、ゴール前だけを見せます' : 'ファンファーレが鳴りました… ゲートインが始まります');
    // 写真3まい：ゴールの少し前 → 1着の頭がゴールの線に着いた瞬間 → 2着の頭が着いた瞬間
    const shots = () => [S.fin[o[0]] - 0.12, S.fin[o[0]], S.fin[o[1]]];
    const shutter = () => { $('kbSh').classList.remove('on'); void $('kbSh').offsetWidth; $('kbSh').classList.add('on'); };
    return new Promise((done) => {
      let prev = performance.now();
      const f = (now) => {
        if (!alive(tok)) return done();
        const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
        // ---- 写真判定：止めて、写真を3まい順に見せてから判定
        if (st.freeze) {
          st.freeze -= dt; const ft = st.freezeT - st.freeze, P = shots();
          const show = (k, label) => { if (st.pk === k) return; st.pk = k; $('kbPImg').src = this.photo(P[k], false); $('kbPTx').innerHTML = `<small>${label}</small>`; $('kbPhoto').classList.add('on'); shutter(); };
          if (ft > 0.9 && ft < 1.6) show(0, '1まい目　ゴールの手前');
          if (ft >= 1.6 && ft < 2.3) show(1, '2まい目　先頭がゴールの線に着いた瞬間');
          if (ft >= 2.3 && ft < 3.1) show(2, '3まい目　2番目がゴールの線に着いた瞬間');
          if (ft >= 3.1 && !st.judge) { st.judge = true; st.pk = 1; $('kbPImg').src = this.photo(P[1], false); $('kbPTx').innerHTML = '<b class="blink">判定中…</b>'; shutter(); }
          if (ft > 4.6 && !st.pRes) {
            st.pRes = true; $('kbPImg').src = this.photo(P[1], true);
            $('kbPTx').innerHTML = `<span>1着 ${nm(o[0])}</span><em>${this.margin(gap12)}</em><span>2着 ${nm(o[1])}</span>`; $('kbLamp').classList.remove('on');
            talk(`写真判定の結果… 1着は ${nm(o[0])}！ ${this.margin(gap12)}差でした`);
          }
          if (st.freeze <= 0) { $('kbPhoto').classList.remove('on'); st.freeze = 0; }
          requestAnimationFrame(f); return;
        }
        const pre = st.t < 0, pos = this.posAt(st.t);
        const ds = pos.map((p) => p[0]), dl = Math.max(...ds);
        const ord = pos.map((p, k) => k).sort((a, b) => { const fa = st.t >= S.fin[a] && S.fin[a], fb = st.t >= S.fin[b] && S.fin[b]; if (fa && fb) return S.fin[a] - S.fin[b]; if (fa) return -1; if (fb) return 1; return ds[b] - ds[a]; });
        const remL = Math.max(0, D - KB.NOSE - dl);
        // ---- 再生の速さ：ずっと同じ（接戦のゴール前だけスロー）
        let want = pre ? 1 : 2.4;
        if (photo && remL < 40 && st.t < S.fin[o[0]]) want = 0.45;
        want *= ff;
        st.spd += (want - st.spd) * Math.min(1, dt * (want < st.spd ? 3 : 2));
        let tNext = st.hold ? st.t : st.t + dt * st.spd;
        // 写真判定：1着の頭がゴールの線に着いた瞬間で止める
        if (photo && !st.photoDone && tNext >= S.fin[o[0]] && st.t <= S.fin[o[0]]) {
          tNext = S.fin[o[0]]; st.photoDone = true; st.freeze = st.freezeT = 6.6;
          $('kbFlash').classList.remove('on'); void $('kbFlash').offsetWidth; $('kbFlash').classList.add('on'); $('kbLamp').classList.add('on');
          talk(`${nm(o[0])}と${nm(o[1])}、ならんでゴールイン！ 写真判定です！`);
        }
        st.t = tNext;
        // ---- カメラ（中継のように）
        const avg = ds.reduce((a, x) => a + Math.min(x, D + 40), 0) / ds.length;
        let camT, KT;
        if (pre) { KT = 4; camT = -6; }
        else if (st.fol >= 0 && !st.lock && pos[st.fol][0] < D - 30) { KT = 4.6; camT = pos[st.fol][0] + 22 / KT; }   // 追いかけカメラ：少し前が見えるように
        else if ((st.fol >= 0 ? pos[st.fol][0] : dl) >= D - 30 || st.lock) {
          if (!st.lock) { st.lock = true; st.Klock = Math.max(3.6, Math.min(6, st.K)); }
          KT = st.Klock; camT = D - (138 - 97) / KT;                       // ゴール板の横のカメラ
        } else {
          const fin = remL < 420, lv = pos[ds.indexOf(dl)][2];
          // 最後の直線：先頭争い＋うしろから速い脚で来るもっちーも入れる（ごぼう抜きが見えるように）
          const near = pos.filter((p) => p[0] >= dl - (fin ? 12 : 45) || (fin && p[0] >= dl - 38 && p[2] > lv + 0.4)).map((p) => p[0]);
          const top3 = ds.slice().sort((a, b) => b - a).slice(0, 3), back = Math.min(...near, ...(fin ? top3 : []));
          const spread = Math.max(fin ? 8 : 14, dl - back);
          KT = Math.max(fin ? 2.6 : 2.2, Math.min(fin ? 7 : 6, (fin ? 116 : 130) / spread));
          camT = (dl + back) / 2 + (fin ? 16 : 20) / KT;
        }
        if (st.first) { st.first = false; st.K = KT; st.cam = camT; st.off = camT - avg; }
        const dts = pre ? dt : dt * st.spd;
        st.K += (KT - st.K) * (1 - Math.exp(-dts * (st.lock ? 2.5 : 1.3)));
        if (st.lock || pre) { st.cam += (camT - st.cam) * (1 - Math.exp(-dts * 3)); if (pre) st.off = st.cam - avg; }   // ゲートの前は、スタートの瞬間にカメラが飛ばないよう差を持ちこす
        else { st.off += ((camT - avg) - st.off) * (1 - Math.exp(-dts * 2.2)); st.cam = avg + st.off; }
        this.fol = st.fol; this.draw(c, pos, st.cam, st.K, st.t);
        // ---- 文字
        $('kbRem').textContent = pre ? `芝${D}m` : remL > 0 ? `のこり ${Math.ceil(remL / 10) * 10}m` : 'ゴール！';
        const tm = Math.max(0, st.t); $('kbTime').textContent = `${Math.floor(tm / 60)}:${(tm % 60).toFixed(1).padStart(4, '0')}`;
        { const its = ord.map((k) => `<span data-fk="${k}" class="kbo${mine.has(k) ? ' kbme' : ''}${st.fol === k ? ' kbfo' : ''}">${bd(k)}</span>`);   // 走っていく向きの側が先頭
          stripOrd = R.dir === 'R' ? ord.slice() : ord.slice().reverse();
          const html = R.dir === 'R' ? '<span class="kbhd">◀先頭</span>' + its.join('') : its.reverse().join('') + '<span class="kbhd r">先頭▶</span>';
          if (html !== st.ordHtml) { st.ordHtml = html; $('kbOrd').innerHTML = html; } }   // 順位が変わったときだけ書きかえる（タップしやすいように）
        const cr = pre ? 0 : kbCorner(D, dl), lp = kbLapPos(D, Math.min(dl, D));
        const lab = pre ? '' : remL <= 0 ? '' : cr ? `${cr}コーナー` : remL <= 380 ? '最後の直線' : lp >= 460 && lp < 880 ? '向こう正面' : '';
        $('kbCor').textContent = lab; $('kbCor').classList.toggle('on', !!lab);
        const say = (k, s) => { if (!st.said[k]) { st.said[k] = 1; talk(s); } };
        if (pre) {
          const inN = R.F.filter((h, k) => st.t >= this.gateT(k) + 1.3).length;
          if (st.t > -6.3) say('g0', `ゲートインが始まりました。まずは奇数番から… ${bd(0)}${bd(2)}${bd(4)}${bd(6)}`);
          if (inN >= 4) say('g4', `奇数番がおさまって、偶数番 ${bd(1)}${bd(3)}${bd(5)}${bd(7)} が入っていきます`);
          if (inN >= 8) say('g8', '最後のもっちーがおさまって… 態勢完了！');
        } else {
          say('start', 'スタートしました！');
          if (st.t > 1.0 && !opt.test) {
            const late = S.delay.map((x, k) => [x, k]).filter((x) => x[0] > 0.3).sort((a, b) => b[0] - a[0]);
            const good = S.delay.map((x, k) => [x, k]).filter((x) => x[0] < 0.03 && R.F[x[1]].gate >= 820).map((x) => x[1]);
            if (late.length) say('late', `${nm(late[0][1])}、出遅れた！`); else if (good.length) say('good', `${nm(good[0])}、好スタート！`);
          }
          if (st.t > 7 && !opt.test) say('lead1', `先頭は ${nm(ord[0])}、2番手に ${bd(ord[1])}、そのうしろ ${bd(ord[2])}${bd(ord[3])}。最後方は ${nm(ord[7])}`);
          if (oon >= 0 && ord[0] === oon && ds[oon] - ds[ord[1]] > 18 && remL > 500) say('oo', `${nm(oon)}、大逃げ！ 2番手まで ${Math.round((ds[oon] - ds[ord[1]]) / 2.4)}馬身！`);
          if (st.t > 9 && ord[0] !== st.lastLead && st.t - st.leadT > 5 && remL > 380 && remL > 0) { if (st.lastLead >= 0) talk(`${nm(ord[0])}が先頭にかわった！`); st.leadT = st.t; }
          if (st.lastLead === oon && oon >= 0 && ord[0] !== oon && remL < 500 && remL > 0) say('oocatch', `大逃げの ${bd(oon)}をつかまえた！ 先頭は ${nm(ord[0])}！`);
          st.lastLead = ord[0];
          if (cr && cr !== st.corner && st.t > 3) { if (cr >= 3) talk(`${cr}コーナー！ 先頭は ${nm(ord[0])}、${bd(ord[1])}がつづく`); st.corner = cr; }
          if (lp >= 460 && lp < 880 && st.t > 6 && remL > 380) say('muko', `向こう正面。先頭は ${nm(ord[0])}、${Math.round(dl - ds[ord[7]])}mほどの縦長`);
          pos.forEach((p, k) => { if (p[3] & 4 && !st.kakSaid[k]) { st.kakSaid[k] = 1; talk(`${nm(k)}、かかっている！`); } });
          if (remL < D / 3 && pos.some((p) => p[3] & 1) && remL > 380) say('sp', '各もっちー、仕掛けてきた！');
          if (remL <= 380 && remL > 0) { say('st', ord[0] === oon && ds[oon] - ds[ord[1]] > 8 ? `最後の直線！ ${nm(oon)}、逃げ切れるか！？` : `最後の直線！ 先頭は ${nm(ord[0])}！`); if (!st.rank0) st.rank0 = ord.slice(); }
          if (st.rank0 && remL < 300 && remL > 40) {
            const up = ord.findIndex((k, r) => r < 3 && st.rank0.indexOf(k) - r >= 3); if (up >= 0) say('up', `外から ${nm(ord[up])}がごぼう抜き！ 追い込んでくる！`);
            if (ds[ord[0]] - ds[ord[1]] > 2.6) say('nuke', `${nm(ord[0])}が抜け出した！`);
          }
          if (remL <= 200 && remL > 0) say('200', `のこり200！ ${nm(ord[0])}、${bd(ord[1])}、${bd(ord[2])}！`);
          if (remL < 380 && remL > 30 && !st.said.cp) { const cp = pos.findIndex((p) => p[3] & 8); const o2 = pos.findIndex((p, k) => k !== cp && p[3] & 8); if (cp >= 0 && o2 >= 0) say('cp', `${nm(cp)}と${nm(o2)}、ならんだ！`); }
          if (!photo && st.t >= S.fin[o[0]]) say('goal', `${nm(o[0])}、1着でゴールイン！`);
        }
        if ($('kbSkip') && !$('kbSkip').disabled && st.t >= tSkip) $('kbSkip').disabled = true;
        const tAll = opt.test ? S.fin[o[1]] + 2.2 : Math.max(...S.fin) + 1.2;
        if (st.t >= Math.min(tAll, (Fr.length - 2) / 15)) return setTimeout(done, 700);
        requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    });
  },
  margin(g) { const b = g / 2.4; return b < 0.06 ? 'ハナ' : b < 0.12 ? 'アタマ' : b < 0.25 ? 'クビ' : b < 0.6 ? '1/2馬身' : '3/4馬身'; },
  /** 写真判定の写真：ゴールの瞬間を、ゴール板のまわりだけ大きく切りとる */
  /** 写真にうつすもっちー：1着の頭がゴールに着いた瞬間、ゴールに近い4頭（1・2着は必ず）。段は内から順 */
  photoSet() {
    const S = this.S, D = this.R.D, pos = this.posAt(S.fin[S.order[0]]);
    const ks = pos.map((p, k) => k).sort((a, b) => Math.abs(pos[a][0] + KB.NOSE - D) - Math.abs(pos[b][0] + KB.NOSE - D));
    const set = [S.order[0], S.order[1], ...ks.filter((k) => k !== S.order[0] && k !== S.order[1])].slice(0, 4);
    return set.sort((a, b) => pos[a][1] - pos[b][1]);
  },
  photo(t, annot) {
    const R = this.R, D = R.D, pos = this.posAt(t), set = this.pset || (this.pset = this.photoSet()), cv = document.createElement('canvas'); cv.width = 195; cv.height = 132; const c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
    const K = 16, X = (d) => Math.round(120 + (d - D) * K);
    c.fillStyle = '#3e9a4a'; c.fillRect(0, 0, 195, 132);
    for (let y = 0; y < 132; y += 2) { c.fillStyle = y % 4 ? '#43a04f' : '#3a9146'; c.fillRect(0, y, 195, 1); }
    c.fillStyle = '#fff'; c.fillRect(0, 6, 195, 2);
    const near = set.map((k) => [pos[k], k]);
    const lanes = [...new Set(near.map(([p]) => Math.round(p[1])))].sort((a, b) => a - b);
    near.forEach(([p, k]) => {
      const row = near.findIndex((q) => q[1] === k), yb = 48 + row * 26, sp = (R.dir === 'R' ? R.F[k].spr.m : R.F[k].spr)[1], x = X(p[0] + KB.NOSE) - sp.nose * 2;
      c.fillStyle = 'rgba(0,40,10,.35)'; c.fillRect(x + 6, yb - 1, 38, 3);
      c.drawImage(sp, x, yb - 40, 52, 40);
      if (annot && k === this.S.order[0]) { c.strokeStyle = '#ffd45c'; c.lineWidth = 2; c.strokeRect(x + 1, yb - 41, 52, 42); }
    });
    c.fillStyle = 'rgba(255,255,255,.95)'; c.fillRect(X(D), 0, 1, 132);
    c.fillStyle = '#e8323c'; c.fillRect(X(D) - 1, 0, 3, 5);
    if (annot) { c.fillStyle = '#ffd45c'; const w = this.S.order[0], x = X(pos[w][0] + KB.NOSE); for (let i = 0; i < 4; i++) c.fillRect(x - i, 10 + i, 1 + i * 2, 1); }
    if (R.dir === 'R') { const f = document.createElement('canvas'); f.width = 195; f.height = 132; const fc = f.getContext('2d'); fc.setTransform(-1, 0, 0, 1, 195, 0); fc.drawImage(cv, 0, 0); return f.toDataURL(); }
    return cv.toDataURL();
  },
  /** 1こまを描く（低い解像度で描いて、ドットのまま大きく見せる）。K：1mあたりのドット数（カメラの寄り・引き） */
  draw(c, pos, cam, K, t) {
    const R = this.R, D = R.D, W = 195, X = (d, par = 1) => Math.round(97 + (d - cam) * K * par);
    c.fillStyle = '#10301f'; c.fillRect(0, 0, W, 358);
    // ---- ミニマップ（だ円のコース。左回りは反時計回り、右回りは左右反転して時計回り）
    c.fillStyle = '#0b2416'; c.fillRect(4, 3, 187, 44);
    const mp0 = (u) => { const r = KB.CR, cx0 = 97 - 210 * 0.24, cx1 = 97 + 210 * 0.24, sx = 0.27, sy = 0.135, cyM = 25;
      if (u >= 1280 || u < 60) { const k = ((u - 1280 + 1660) % 1660) / 440; return [cx0 + (cx1 - cx0) * k, cyM + r * sy]; }
      if (u < 460) { const a = Math.PI / 2 - (u - 60) / 400 * Math.PI; return [cx1 + Math.cos(a) * r * sx, cyM + Math.sin(a) * r * sy]; }
      if (u < 880) { const k = (u - 460) / 420; return [cx1 - (cx1 - cx0) * k, cyM - r * sy]; }
      const a = -Math.PI / 2 - (u - 880) / 400 * Math.PI; return [cx0 + Math.cos(a) * r * sx, cyM + Math.sin(a) * r * sy]; };
    const mir = R.dir === 'R', mp = mir ? (u) => { const [x, y] = mp0(u); return [194 - x, y]; } : mp0;
    // ポケット（引き込み線）：合流点から、コースの向きにまっすぐ後ろへのびる
    const PK = kbPocket(D), uj = kbLapPos(D, PK), pj = mp(uj), pj2 = mp((uj + 2) % KB.LAP), tl = Math.hypot(pj2[0] - pj[0], pj2[1] - pj[1]) / 2 || 1, tx = (pj2[0] - pj[0]) / 2 / tl, ty = (pj2[1] - pj[1]) / 2 / tl, msc = tl * 0.5;   // 図では短めに
    const mpd = (d) => { d = Math.max(0, Math.min(d, D)); if (d >= PK) return mp(kbLapPos(D, d)); return [pj[0] - tx * msc * (PK - d), pj[1] - ty * msc * (PK - d)]; };
    c.fillStyle = '#2b6a3a'; for (let u = 0; u < KB.LAP; u += 5) { const [x, y] = mp(u); c.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3); }
    if (PK) for (let d = 0; d < PK; d += 4) { const [x, y] = mpd(d); c.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3); }
    { const [x, y] = mp(0); c.fillStyle = '#fff'; c.fillRect(Math.round(x), Math.round(y) - 3, 1, 7); c.fillStyle = '#e8323c'; c.fillRect(Math.round(x) - 1, Math.round(y) - 5, 3, 2); }
    pos.map((p, k) => [p, k]).sort((a, b) => a[0][0] - b[0][0]).forEach(([p, k]) => { const [x, y] = mpd(p[0]); const me = this.mine && this.mine.has(k); c.fillStyle = me ? '#ffd45c' : '#1a1020'; c.fillRect(Math.round(x) - 2, Math.round(y) - 2, 6, 6); c.fillStyle = KB.WAKU[k]; c.fillRect(Math.round(x) - 1, Math.round(y) - 1, 4, 4); });
    // 自分の馬券のもっちー：コースの図にも金の▼
    if (this.mine) pos.forEach((p, k) => { if (!this.mine.has(k)) return; const [x, y] = mpd(p[0]), X0 = Math.round(x) - 2, Y0 = Math.round(y) - 8; c.fillStyle = '#3a2208'; c.fillRect(X0 - 1, Y0 - 1, 7, 5); c.fillStyle = '#ffd45c'; for (let q = 0; q < 3; q++) c.fillRect(X0 + q, Y0 + q, 5 - q * 2, 1); });
    // ---- 空・遠く
    const y0 = 50; c.fillStyle = '#8fd0f0'; c.fillRect(0, y0, W, 14); c.fillStyle = '#b7e3f6'; c.fillRect(0, y0 + 9, W, 3);
    c.fillStyle = '#5c9e5a'; for (let k = -2; k < 16; k++) { const x = ((k * 21 - cam * K * 0.12) % (21 * 15) + 21 * 15) % (21 * 15) - 20; c.fillRect(Math.round(x), y0 + 8, 17, 8); c.fillRect(Math.round(x) + 3, y0 + 5, 11, 3); }
    c.fillStyle = '#4c8a50'; c.fillRect(0, y0 + 16, W, 26);
    for (let k = -2; k < 30; k++) { const x = ((k * 9 - cam * K * 0.3) % (9 * 28) + 9 * 28) % (9 * 28) - 10; c.fillStyle = (k * 7) % 3 ? '#f2d33a' : '#f59ac0'; c.fillRect(Math.round(x), y0 + 36, 2, 1); c.fillStyle = '#3e7a42'; c.fillRect(Math.round(x) + 4, y0 + 24, 3, 2); }
    // 観客席は、ゴール前（ホームの直線の外側）にある。カメラはコースの外から内側を見ているので、
    // 向こう正面では内側の芝のずっと向こうに小さく見え、コーナーでは横へ流れ、最後の直線ではカメラ側（手前）にくる
    const camD = Math.max(-30, Math.min(cam, D + 30)), [wx, wy, hd] = kbWorld(D, camD), vx = Math.cos(hd + Math.PI / 2), vy = Math.sin(hd + Math.PI / 2), hx = Math.cos(hd), hy = Math.sin(hd);
    const camX = wx - vx * 25, camY = wy - vy * 25;                              // カメラはコースの25m外側
    const crowd = (x, y) => ['#e8323c', '#2f6fdc', '#f2d33a', '#fff', '#2ea84f', '#f59ac0'][(x * 7 + y * 13 + (Math.floor(t * 3) * ((x + y) % 5 === 0 ? 1 : 0))) % 6];
    for (let sx = 130; sx < 410; sx += 10) {
      const pr = (px) => { const dx = px - camX, dy = -KB.CR - 30 - camY, dep = dx * vx + dy * vy, lat = dx * hx + dy * hy; return dep > 40 ? [97 + lat / dep * 130, dep] : null; };
      const a = pr(sx), b = pr(sx + 10); if (!a || !b) continue;
      const xa = Math.round(Math.min(a[0], b[0])), xb = Math.round(Math.max(a[0], b[0])) + 1; if (xb < 0 || xa > W) continue;
      const h = Math.round(Math.max(3, Math.min(14, 3000 / a[1]))), yb0 = y0 + 16;
      c.fillStyle = '#8a8270'; c.fillRect(xa, yb0 - h - 1, xb - xa, 1); c.fillStyle = '#d8d2c4'; c.fillRect(xa, yb0 - h, xb - xa, h);
      for (let x = Math.max(0, xa); x < Math.min(W, xb); x += 2) for (let y = yb0 - h + 2; y < yb0 - 1; y += 2) { c.fillStyle = crowd(x, y); c.fillRect(x, y, 1, 1); }
      if (sx % 50 === 0) { c.fillStyle = '#6a6458'; c.fillRect(xa, yb0 - h, 1, h); }
    }
    // ---- 内ラチ（奥）
    const yF = y0 + 44; c.fillStyle = '#3e9a4a'; c.fillRect(0, yF, W, 112);
    const sw = 10; for (let k = Math.floor((cam - 200 / K) / sw) - 1; k < (cam + 200 / K) / sw + 1; k++) { if (k % 2) continue; const xa = X(k * sw), xb = X((k + 1) * sw); c.fillStyle = '#45a452'; c.fillRect(xa, yF + 4, xb - xa, 108); }
    c.fillStyle = '#fff'; c.fillRect(0, yF, W, 2);
    const step = K < 3 ? 4 : 2; for (let k = Math.floor((cam - 120 / K) / step); k < (cam + 120 / K) / step; k++) { const x = X(k * step); if (x >= -2 && x < W) c.fillRect(x, yF + 2, 1, 3); }
    // ハロン棒（内ラチに、のこり200mごと）
    for (let m = 200; m < D; m += 200) {
      const x = X(D - m); if (x < -20 || x > W + 20) continue;
      c.fillStyle = '#fff'; c.fillRect(x, yF - 16, 2, 21); c.fillStyle = m % 400 ? '#2f6fdc' : '#e8323c'; c.fillRect(x - 7, yF - 22, 16, 8); c.fillStyle = '#fff';
      String(m).split('').forEach((ch, k, arr) => { const g = KB_DIG[+ch], ox = x - 6 + (16 - arr.length * 4) / 2 + k * 4; for (let q = 0; q < 15; q++) if (g[q] === '1') { const px = ox + (q % 3); c.fillRect(mir ? 2 * x + 1 - px : px, yF - 21 + Math.floor(q / 3), 1, 1); } });
    }
    // ゴール板とゴールの線
    { const x = X(D); if (x > -24 && x < W + 24) { c.fillStyle = 'rgba(255,255,255,.85)'; c.fillRect(x, yF + 4, 1, 108); c.fillStyle = '#fff'; c.fillRect(x, yF - 30, 2, 34); c.fillStyle = '#e8323c'; c.fillRect(x - 9, yF - 36, 20, 10); c.fillStyle = '#fff'; c.fillRect(x - 7, yF - 34, 16, 6); c.fillStyle = '#e8323c'; c.fillRect(x - 5, yF - 33, 12, 4); } }
    // ゲート（スタートの前後だけ）
    const gx = X(0), gateOn = gx > -40 && gx < W + 40, open = t >= 0, yL = (l) => yF + 16 + Math.round(l * 11);
    const gateBack = () => { if (!gateOn) return; c.fillStyle = '#9a93a6'; c.fillRect(gx - 9, yF - 8, 18, 4); for (let l = 0; l < 8; l++) { const y = yL(l); c.fillStyle = '#b8b0c4'; c.fillRect(gx - 9, y - 19, 2, 20); c.fillStyle = '#d6d0de'; c.fillRect(gx - 9, y - 20, 18, 2); } };
    const gateFront = () => { if (!gateOn) return; for (let l = 0; l < 8; l++) { const y = yL(l); c.fillStyle = '#8a8296'; c.fillRect(gx + 7, y - 19, 2, 20); if (!open) { c.fillStyle = '#e8323c'; c.fillRect(gx + 9, y - 17, 2, 16); c.fillStyle = '#fff'; c.fillRect(gx + 9, y - 12, 2, 2); } else { c.fillStyle = '#e8323c'; const sw2 = Math.min(6, Math.floor(t * 30)); c.fillRect(gx + 9, y - 17, 1 + sw2, 2); c.fillRect(gx + 9, y - 3, 1 + sw2, 2); } } };
    gateBack();
    // ---- コーナー：画面を弓なりに曲げる（真ん中が手前、左右のはしが奥へ逃げる）
    const BEND = Math.min(14, (97 / K) * (97 / K) / (2 * KB.CR) * 9) * kbCurv(D, camD), bend = (x) => Math.round(BEND * ((x - 97) / 97) * ((x - 97) / 97)), yBot = yF + 135;
    if (BEND >= 0.5) {
      const tmp = this.bendCv || (this.bendCv = document.createElement('canvas')); tmp.width = W; tmp.height = yBot - y0; const tc = tmp.getContext('2d'); tc.clearRect(0, 0, W, yBot - y0); tc.drawImage(c.canvas, 0, y0, W, yBot - y0, 0, 0, W, yBot - y0);
      for (let x = 0; x < W; x++) { const b = bend(x); if (b > 0) c.drawImage(tmp, x, b, 1, yBot - y0 - b, x, y0, 1, yBot - y0 - b); }
    }
    // ---- もっちーたち（奥のレーンから）
    const off = [];
    pos.map((p, k) => k).sort((a, b) => pos[a][1] - pos[b][1]).forEach((k) => {
      const [d, lane, v, fl] = pos[k], xc = X(d + KB.NOSE) - 11, yb = yL(lane) - bend(xc + 11), spr = (mir ? R.F[k].spr.m : R.F[k].spr)[fl & 2 ? 2 : fl & 1 && v > 1 ? 1 : 0];
      if (xc < -6 || xc > W + 6) { off.push([k, xc < 0 ? -1 : 1, yb]); return; }
      const x = X(d + KB.NOSE) - spr.nose;   // 頭の先を、本当の位置（中心から1m前）にそろえる
      c.fillStyle = 'rgba(0,40,10,.32)'; c.fillRect(x + 4, yb, 18, 2); c.fillRect(x + 6, yb + 1, 14, 1);
      if (this.fol === k) { c.fillStyle = 'rgba(255,255,255,.75)'; c.fillRect(x + 2, yb + 1, 22, 1); c.fillRect(x + 4, yb + 2, 18, 1); c.fillRect(x + 1, yb, 1, 1); c.fillRect(x + 24, yb, 1, 1); }   // 追いかけ中のしるし
      const fast = fl & 1 && v > 1;
      if (fast) { c.fillStyle = 'rgba(255,255,255,.75)'; const ph = Math.floor(t * 14) % 3; c.fillRect(x - 5 - ph, yb - 12, 5, 1); c.fillRect(x - 8 + ph, yb - 7, 6, 1); c.fillRect(x - 4, yb - 3, 4, 1); c.fillStyle = 'rgba(214,196,150,.8)'; c.fillRect(x - 1 - ph * 2, yb - 1, 2, 2); c.fillRect(x - 6 - ph, yb, 2, 1); }
      else if (v > 3) { c.fillStyle = 'rgba(255,255,255,.4)'; c.fillRect(x - 3, yb - 8, 4, 1); }
      c.drawImage(spr, x, yb - 19);
      if (fl & 2) { c.fillStyle = '#7ad0ff'; c.fillRect(x + 24, yb - 16 + (Math.floor(t * 6) % 3), 1, 2); c.fillRect(x + 22, yb - 19, 1, 1); }
      if (fl & 4) { c.fillStyle = '#ff5a6e'; c.fillRect(x + 13, yb - 27, 1, 4); c.fillRect(x + 13, yb - 22, 1, 1); }
      if (t > 0.6 && this.mine && this.mine.has(k)) {   // 自分の馬券のもっちー：頭の上に金の▼
        const mx = x + 9, my = yb - 26 + (Math.floor(t * 3) % 2);
        c.fillStyle = '#3a2208'; c.fillRect(mx - 1, my - 1, 9, 6);
        c.fillStyle = '#ffd45c'; for (let q = 0; q < 4; q++) c.fillRect(mx + q, my + q, 7 - q * 2, 1);
        c.fillStyle = '#fff6c8'; c.fillRect(mx + 1, my, 2, 1);
      }
    });
    gateFront();
    // 画面の外のもっちー：はしに矢印と番号
    off.forEach(([k, s, yb], i) => {
      const x = s < 0 ? 1 : W - 12, y = Math.max(yF + 4 - bend(x), Math.min(yF + 100, yb - 10 - (i % 2) * 3));
      c.fillStyle = this.mine && this.mine.has(k) ? '#ffd45c' : '#1a1020'; c.fillRect(x, y, 11, 8); c.fillStyle = KB.WAKU[k]; c.fillRect(x + (s < 0 ? 5 : 1), y + 1, 5, 7);
      c.fillStyle = '#fff'; for (let q = 0; q < 3; q++) c.fillRect(s < 0 ? x + 1 + q : x + 9 - q, y + 4 - q, 1, 1 + q * 2);
      const g = KB_DIG[k + 1]; c.fillStyle = KB.WAKUT[k] === '#fff' ? '#fff' : '#2a1d45'; for (let q = 0; q < 15; q++) if (g[q] === '1') { const px = x + (s < 0 ? 6 : 3) + (q % 3); c.fillRect(mir ? 2 * x + 10 - px : px, y + 2 + Math.floor(q / 3), 1, 1); }
    });
    // ---- 外ラチ（手前）
    const yN = yF + 112;
    for (let x = 0; x < W; x++) { const b = bend(x); c.fillStyle = '#3e9a4a'; c.fillRect(x, yN - b, 1, 2); c.fillStyle = '#2f7a3a'; c.fillRect(x, yN + 2 - b, 1, yBot - yN - 2 + b); c.fillStyle = '#fff'; c.fillRect(x, yN - b, 1, 2); c.fillRect(x, yN + 6 - b, 1, 1); }
    c.fillStyle = '#fff'; const st2 = K < 3 ? 6 : 3; for (let k = Math.floor((cam - 120 / K) / st2) - 1; k < (cam + 120 / K) / st2 + 1; k++) { const x = X(k * st2); if (x >= -3 && x < W) c.fillRect(x, yN - bend(x), 2, 10); }
    c.fillStyle = '#1d5a2a'; for (let x = 0; x < W; x++) c.fillRect(x, yN + 22 - bend(x), 1, 1);
    // 手前の観客席（ゴール前の直線。カメラ側にあるので、外ラチの手前を速く流れる）
    for (let lap = 0; lap < 2; lap++) {
      const a = X(D - 250 - lap * KB.LAP, 1.35), b = X(D + 30 - lap * KB.LAP, 1.35); if (b < 0 || a > W) continue;
      for (let x = Math.max(0, a); x < Math.min(W, b); x++) {
        const bb = bend(x), top = yN + 12 - bb; c.fillStyle = '#6a6458'; c.fillRect(x, top, 1, 2); c.fillStyle = '#4a463e'; c.fillRect(x, top + 2, 1, yBot + 12 - top - 2);
        if (x % 2 === 0) for (let y = top + 4; y < yBot + 11; y += 3) { c.fillStyle = crowd(x - Math.round((cam * K * 1.35) % 2), y); c.fillRect(x, y, 2, 2); }
      }
    }
    // 右回り：コースの図より下（レースの画面）を左右反転。もっちーは左へ走る
    if (mir) { const tmp = this.flipCv || (this.flipCv = document.createElement('canvas')); tmp.width = W; tmp.height = 310; const tc = tmp.getContext('2d'); tc.clearRect(0, 0, W, 310); tc.drawImage(c.canvas, 0, 48, W, 310, 0, 0, W, 310); c.save(); c.setTransform(-1, 0, 0, 1, W, 0); c.drawImage(tmp, 0, 48); c.restore(); }
  },
  /* ---- 結果 ---- */
  result() {
    const R = this.R, S = this.S, O = this.O, o = S.order, W3 = o.slice(0, 3);
    const tm = (x) => `${Math.floor(x / 60)}:${(x % 60).toFixed(1).padStart(4, '0')}`;
    const mg = (k) => { if (!k) return ''; const g = (S.fin[o[k]] - S.fin[o[k - 1]]) * kbV0(R.D) / 2.4; return g < 0.06 ? 'ハナ' : g < 0.12 ? 'アタマ' : g < 0.25 ? 'クビ' : g < 0.6 ? '1/2' : g < 0.85 ? '3/4' : g < 1.1 ? '1' : g < 1.35 ? '1 1/4' : g < 1.6 ? '1 1/2' : g < 1.85 ? '1 3/4' : g < 2.25 ? '2' : g < 2.75 ? '2 1/2' : g < 3.25 ? '3' : g < 3.75 ? '3 1/2' : g < 4.5 ? '4' : g < 10 ? String(Math.round(g)) : '大差'; };
    const pay = {
      tan: [[[o[0]], O.tan[o[0]]]], fuku: W3.map((i) => [[i], O.fukuPay(i, W3)]), ren: [[[o[0], o[1]].sort((a, b) => a - b), O.ren(o[0], o[1])]],
      wide: [[o[0], o[1]], [o[0], o[2]], [o[1], o[2]]].map(([a, b]) => [[a, b].sort((x, y) => x - y), O.widePay(a, b, W3)]), tanshou: [[[o[0], o[1]], O.tanshou(o[0], o[1])]],
      trio: [[W3.slice().sort((a, b) => a - b), O.trio(...W3)]], tri: [[W3.slice(), O.tri(...W3)]],
    };
    let back = 0, freeWin = false;
    const hits = [];
    const tks = this.tk.map((t) => {
      const hit = pay[t.type].find((x) => x[0].join() === t.sel.join()), got = hit ? (t.free ? (freeOne() ? 1 : 0) : Math.floor(t.amt * hit[1] + 1e-9)) : 0;
      if (hit && t.free) freeWin = true; back += got; if (hit) hits.push({ t, odds: hit[1], got });
      return `<div class="kbt ${hit ? 'hit' : ''}"><span>${KB.BETS.find((x) => x[0] === t.type)[1]} ${this.selTxt(t.type, t.sel)}</span><span>${t.free ? '★むりょう' : t.amt + 'まい'}</span><b>${hit ? `的中！ ＋${got}` : 'はずれ'}</b></div>`;
    }).join('');
    const paid = this.total(); if (back) setCoins(coins + back); HOLD = 0;
    const net = back - paid;
    $('kbRes').innerHTML = `<div class="kbrh"><b>第${this.rno}R ${R.title} 結果</b><span>芝${R.D}m・${R.ground}</span></div>
      <table class="kbtab">${o.map((i, k) => `<tr class="${k < 3 ? 'p' + (k + 1) : ''}"><td class="ch">${k + 1}</td><td><i class="wk" style="--w:${KB.WAKU[i]};--t:${KB.WAKUT[i]}">${i + 1}</i></td><td class="n">${R.F[i].name}</td><td>${tm(S.fin[i])}</td><td>${mg(k)}</td><td class="pp">${O.pop[i]}人気</td></tr>`).join('')}</table>
      <div class="kbpay">${KB.BETS.map(([id, n]) => pay[id].map(([s, x], k) => `<div><span>${k ? '' : n}</span><span>${this.selTxt(id, s)}</span><b>${Math.round(x * 100).toLocaleString()}円</b></div>`).join('')).join('')}</div>
      <div class="kbmine"><b>あなたの馬券</b>${tks}<div class="sum">${paid ? `かけた ${paid}まい → もどり <b>${back}</b>まい（${net >= 0 ? '＋' : '−'}${Math.abs(net)}）` : freeWin ? (back ? `むりょう的中！ <b>＋${back}</b>まい（むりょう ${DAY.free}/${FREE_MAX}）` : 'むりょう的中！（むりょうの＋1は、きょうはおしまい）') : 'むりょうの馬券は、はずれ（コインはへらないよ）'}</div></div>`;
    $('kbRace').classList.remove('on'); $('kbRes').classList.add('on');
    $('after').classList.add('on', 'top'); G.busy = false;
    if (hits.length) this.celebrate(hits, back, paid, freeWin);
  },
  /** 的中！の演出：光の輪・紙ふぶき・当たった馬券・もどりのコインを数えあげる。配当が大きいほど派手に */
  celebrate(hits, back, paid, freeWin) {
    const ratio = paid ? back / paid : 0, tier = ratio >= 30 || back >= 300 ? 2 : ratio >= 8 || back >= 80 ? 1 : 0;
    const ttl = ['的中！', '高配当！！', '超高配当！！！'][tier];
    const cf = [...Array(tier === 2 ? 70 : tier ? 50 : 34)].map((_, i) => `<i style="left:${Math.random() * 100}%;--c:${['#ffd45c', '#ff5a6e', '#5ec8ff', '#7be07b', '#ffffff', '#c58cff'][i % 6]};--d:${(Math.random() * 1.2).toFixed(2)}s;--x:${Math.round(Math.random() * 120 - 60)}px;--r:${Math.round(Math.random() * 720)}deg"></i>`).join('');
    const list = hits.map(({ t, odds, got }) => `<div><span>${KB.BETS.find((x) => x[0] === t.type)[1]}</span><span>${this.selTxt(t.type, t.sel)}</span><b>${t.free ? '★' : Math.round(odds * 100).toLocaleString() + '円'}</b><em>＋${got}</em></div>`).join('');
    $('game').insertAdjacentHTML('beforeend', `<div class="kbhit gx t${tier}" id="kbHit"><div class="rays"></div><div class="cf">${cf}</div>
      <div class="kbhc"><b class="kbttl">${ttl}</b><div class="hl">${list}</div><div class="amt">＋<span id="kbHitN">0</span><small>まい</small></div><small class="cl">タップでとじる</small></div></div>`);
    rain(tier === 2 ? 40 : tier ? 28 : 16);
    const t0 = performance.now(), dur = 900 + tier * 500, n = $('kbHitN');
    const cnt = (now) => { if (!n.isConnected) return; const k = Math.min(1, (now - t0 - 500) / dur); n.textContent = Math.round(back * Math.max(0, 1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(cnt); };
    requestAnimationFrame(cnt);
    const close = () => { const el = $('kbHit'); if (el) { el.classList.add('out'); setTimeout(() => el.remove(), 350); } };
    $('kbHit').addEventListener('click', close); setTimeout(close, 4200 + tier * 1200);
  },
};
$('game').addEventListener('click', (e) => {
  if (G.id !== 'race') return; const K = GAME.race;
  const t = e.target.closest('[data-kt]'); if (t) { K.type = t.dataset.kt; K.sel = []; K.render(); return; }
  const r = e.target.closest('[data-kh]'); if (r) { K.tapRow(+r.dataset.kh); return; }
  const c = e.target.closest('[data-kc]');
  if (c) { const v = +c.dataset.kc; if (!v) G.bet = 0; else if (K.total() + G.bet + v > coins) { toast('コインがたりないよ'); return; } else G.bet += v; K.render(); return; }
  const x = e.target.closest('[data-kx]'); if (x) { K.tk.splice(+x.dataset.kx, 1); K.render(); return; }
  const b = e.target.closest('[data-kb]'); if (!b) return;
  if (b.dataset.kb === 'buy') K.buy();
  if (b.dataset.kb === 'start') K.start(G.tok);
  if (b.dataset.kb === 'pt') K.photoTest(G.tok);
});
