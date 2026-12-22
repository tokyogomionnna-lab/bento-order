/* sim.js — もっちーレース：レースの計算・オッズ・コースの形（バランスの数字は KB にまとめてある） */
/* =========================================================
 * もっちーレース（競馬）
 *  レース：1/15秒ごとに全員を少しずつ走らせる（ウマ娘の解析で知られている形を参考に）
 *   ・コースを4つの段階（序盤 1/6・中盤 〜2/3・終盤 〜5/6・ラストスパート）に分け、段階ごとに目標の速さを決める
 *   ・速さを出すほどスタミナ（体力）がへる。終盤は残りの体力で出せるいちばん速いスパートを計算して仕掛ける
 *   ・脚質（逃げ・先行・差し・追込）で走り方がかわる。前がふさがる・外へ出す・並んだら根性でがんばる、もある
 *   ・出遅れ・かかる（体力をむだに使う）などの乱数で、強いもっちーが負けることもある
 *  オッズ：本物と同じパリミュチュエル方式（みんなが買った割合から決まる）
 *   ・観客はいないので、先にレースを200回走らせて「勝つ確率」を出し、それに人気のずれをまぜて仮の票にする
 *   ・払戻率は JRA と同じ（単勝・複勝80％、馬連・ワイド77.5％、馬単・3連複75％、3連単72.5％）
 *   ・2頭・3頭の組み合わせの票は、勝つ票の割合から「ハービルの式」で出す（実際の競馬の分析でも使われる形）
 * ========================================================= */
const KB = {
  LAP: 1660, CR: 400 / Math.PI, RUNOUT: 60, POCKET: 100,
  SC: { nige: [1, 0.985, 0.971], senko: [0.978, 0.991, 0.987], sashi: [0.938, 0.998, 0.994], oikomi: [0.931, 1, 0.993] },
  AC: { nige: [1, 1, 0.996], senko: [0.985, 1, 0.996], sashi: [0.975, 1, 1], oikomi: [0.945, 1, 0.997] },
  HPC: { nige: 0.95, senko: 0.89, sashi: 1, oikomi: 0.995 },
  GAP: { nige: [0, 0], senko: [1.5, 5], sashi: [6, 12], oikomi: [12, 20] },
  SJ: { nige: '逃げ', senko: '先行', sashi: '差し', oikomi: '追込' },
  WAKU: ['#ffffff', '#2a2a2e', '#e8323c', '#2f6fdc', '#f2d33a', '#2ea84f', '#f08a24', '#f59ac0'],
  WAKUT: ['#2a1d45', '#fff', '#fff', '#fff', '#2a1d45', '#fff', '#fff', '#2a1d45'],
  MOOD: [['絶好調', 1.04, '↑', '#ff5a6e', 1.005], ['好調', 1.02, '↗', '#ff9a3c', 1.0025], ['ふつう', 1, '→', '#7a6a90', 1], ['不調', 0.98, '↘', '#4a8ad8', 0.9975], ['絶不調', 0.96, '↓', '#3a5aa8', 0.995]],   // 5つ目：その日の走りの速さ
  KIND: {
    shiro: { b: '#fffaf2', fam: 'white' }, isobe: { b: '#fffaf2', nori: 1, fam: 'white' }, kashiwa: { b: '#fffaf2', leaf: 1, fam: 'white' },
    sakura: { b: '#ffb3cc', leaf: 1, fam: 'pink' }, ichigo: { b: '#f2707e', dots: '#ffe9a8', fam: 'red' },
    yomogi: { b: '#5fbf8a', fam: 'green' }, zunda: { b: '#c6e04a', fam: 'green' }, kinako: { b: '#e2bd7c', fam: 'tan' }, warabi: { b: '#c49a62', fam: 'tan' },
    goma: { b: '#9a95a3', dots: '#2e2a36', fam: 'gray' }, anko: { b: '#6b4656', eye: '#fff', fam: 'dark' }, mitarashi: { b: '#ec9233', shine: 1, fam: 'orange' },
    kibi: { b: '#f6da3c', fam: 'yellow' }, imo: { b: '#b48ae0', fam: 'purple' }, ramune: { b: '#8ccff2', fam: 'blue' },
  },
  NAMES: [['シラタマキング', 'shiro'], ['ダイフクオー', 'shiro'], ['モチモチスター', 'shiro'], ['イチゴミルク', 'ichigo'], ['ヨモギノカゼ', 'yomogi'], ['クサモチジェット', 'yomogi'], ['キナコクイーン', 'kinako'],
    ['ゴマシオボーイ', 'goma'], ['ズンダサンデー', 'zunda'], ['ミタラシダッシュ', 'mitarashi'], ['サクラモチヒメ', 'sakura'], ['アンコロフジ', 'anko'], ['オハギノヒカリ', 'anko'], ['カシワエース', 'kashiwa'],
    ['イソベマックス', 'isobe'], ['ワラビノユメ', 'warabi'], ['ムラサキイモノユメ', 'imo'], ['キビダンゴタロウ', 'kibi'], ['ノリマキセンプー', 'isobe'], ['ゴマダンゴウイン', 'goma'],
    ['ラムネスプラッシュ', 'ramune'], ['ソーダモチエース', 'ramune'], ['ベニイモクイーン', 'imo']],
  /** 帽子の色（枠の色。緑は芝にとけないよう明るく） */
  CAP: ['#ffffff', '#2a2a2e', '#e8323c', '#2f6fdc', '#f2d33a', '#16c75f', '#f08a24', '#f59ac0'],
  TITLES: ['もちもち特別', 'だいふくステークス', 'きなこカップ', 'さくらもち賞', 'しらたま記念', 'あんこオープン', 'ずんだハンデキャップ', 'みたらしスプリント', 'もちつきダービー（G1）', 'かがみもち杯（G1）'],
  BETS: [['tan', '単勝', 1, false, '1着を当てる'], ['fuku', '複勝', 1, false, '3着までに入る1頭'], ['ren', '馬連', 2, false, '1着・2着の2頭（順番はどちらでも）'], ['wide', 'ワイド', 2, false, '3着までに入る2頭'],
    ['tanshou', '馬単', 2, true, '1着→2着を順番どおり'], ['trio', '3連複', 3, false, '1〜3着の3頭（順番はどちらでも）'], ['tri', '3連単', 3, true, '1着→2着→3着を順番どおり']],
  NOSE: 1.0, HV: [0.92, 0.85], KIRE: { nige: 0.15, senko: 0.3, sashi: 0.38, oikomi: 0.4 },
  BUNCH: [1000, 380, 0.08, 0.005, 1, 1.3],   // 残り1000〜380m・追い上げの上限・1mあたり・前の速さ・追い上げで使う体力
  WETW: { 良: 0, 稍重: 0.5, 重: 1, 不良: 1.4 }, WETA: [0.006, 0.002, -0.003, -0.009],
  RATE: { tan: 0.8, fuku: 0.8, ren: 0.775, wide: 0.775, tanshou: 0.75, trio: 0.75, tri: 0.725 },
};
const kbN = (rand) => { let u = 0, v = 0; while (!u) u = rand(); while (!v) v = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const kbV0 = (D) => 17.0 - (D - 1600) / 1000 * 0.9;
/* コースの形（1周1660m。右回り・左回りは見た目だけ左右反転）。u＝ゴールからの位置（進む向き）
 *  0〜60 ゴールのあとの直線 → 60〜460 1・2コーナー → 460〜880 向こう正面 → 880〜1280 3・4コーナー → 1280〜1660 最後の直線（380m）
 *  ゲートは必ず直線に置く。スタートがコーナーの中や入口にかかる距離は、本物と同じく「ポケット」（まっすぐな引き込み線）から100m走ってコースに合流する */
function kbLapPos(D, d) { const rem = D - d; return ((KB.LAP - (rem % KB.LAP)) % KB.LAP + KB.LAP) % KB.LAP; }
const kbInCorner = (u) => (u >= 60 && u < 460) || (u >= 880 && u < 1280);
const kbAhead = (u) => (u < 60 ? 60 - u : u >= 460 && u < 880 ? 880 - u : u >= 1280 ? 1660 - u + 60 : 0);   // スタートから最初のコーナーまでの直線
function kbPocket(D) { const u = kbLapPos(D, 0); return kbInCorner(u) || kbAhead(u) < KB.POCKET ? KB.POCKET : 0; }
/** コースのどこか：0＝直線、1〜4＝コーナー */
function kbCorner(D, d) { if (d < kbPocket(D)) return 0; const u = kbLapPos(D, Math.max(0, Math.min(d, D))); return u >= 60 && u < 460 ? (u < 260 ? 1 : 2) : u >= 880 && u < 1280 ? (u < 1080 ? 3 : 4) : 0; }
const kbGrade = (x) => (x >= 950 ? ['S', '#d4a017'] : x >= 850 ? ['A', '#e8323c'] : x >= 750 ? ['B', '#f08a24'] : x >= 650 ? ['C', '#2ea84f'] : x >= 550 ? ['D', '#2f6fdc'] : x >= 450 ? ['E', '#7a6a90'] : ['F', '#9a90a8']);

/** 出走するもっちーたち（毎回ちがう） */
function kbMakeRace(rand) {
  const D = [1200, 1600, 2000, 2400][Math.floor(rand() * 4)];
  // 馬場：JRAの芝（2007〜2023年）とほぼ同じ割合。良80%・稍重13%・重5%・不良2%
  const gr = rand(), ground = gr < 0.8 ? '良' : gr < 0.93 ? '稍重' : gr < 0.98 ? '重' : '不良';
  const wr = rand(), weather = ground === '良' ? (wr < 0.75 ? '晴' : '曇') : ground === '稍重' ? (wr < 0.55 ? '曇' : '雨') : ground === '重' ? (wr < 0.25 ? '曇' : '雨') : '雨';
  const pool = KB.NAMES.slice(); const F = [];
  for (let i = 0; i < 8; i++) {
    const okp = pool.filter(([, kd]) => !F.some((x) => KB.KIND[x.kind].fam === KB.KIND[kd].fam));      // 似た色はいっしょに走らない
    const [name, kind] = okp[Math.floor(rand() * okp.length)]; pool.splice(pool.findIndex((x) => x[0] === name), 1);
    const sr = rand(), style = sr < 0.16 ? 'nige' : sr < 0.5 ? 'senko' : sr < 0.82 ? 'sashi' : 'oikomi';
    const q = kbN(rand), base = 650 + q * 55, st = () => base + kbN(rand) * 80;
    const bias = { nige: [40, 0, -20, 60, 0], senko: [10, 10, 10, 0, 30], sashi: [0, 10, 40, 30, 0], oikomi: [20, 20, 10, 80, -30] }[style];
    const bd = [1200, 1600, 2000, 2400][Math.floor(rand() * 4)];
    const cl = (x) => Math.round(Math.max(260, Math.min(1100, x)));
    const mr = rand(), mood = mr < 0.1 ? 0 : mr < 0.35 ? 1 : mr < 0.7 ? 2 : mr < 0.9 ? 3 : 4;
    const h = { no: i + 1, name, kind, style, sp: cl(st() + bias[0]), stm: cl(st() + bias[1] + (bd - 1600) / 8), gt: cl(st() + bias[2]), ac: cl(st() + bias[3]), wi: cl(st() + bias[4]), gate: cl(640 + kbN(rand) * 160 + (style === 'nige' ? 60 : 0)), bd, mood, oonige: style === 'nige' && rand() < 0.3 };
    const df = Math.abs(D - bd) / 400; h.aptMark = ['◎', '○', '△', '×'][df]; h.apt = [1.05, 0.95, 0.8, 0.6][df];
    const wa = rand(); h.wet = wa < 0.15 ? 0 : wa < 0.55 ? 1 : wa < 0.85 ? 2 : 3; h.wetMark = ['◎', '○', '△', '×'][h.wet];   // 重い馬場の得意・苦手
    F.push(h);
  }
  const title = KB.TITLES[Math.floor(rand() * KB.TITLES.length)];
  return { D, weather, ground, F, title, dir: rand() < 0.7 ? 'R' : 'L' };   // 本物の競馬に近く、右回りが7割
}

/** レースを1回走らせる。rec＝true なら、再生用に毎こまの位置を記録する */
function kbSim(race, rand, rec, dtx) {
  const { D, F } = race, V0 = kbV0(D), dt = dtx || 1 / 15, n = F.length;
  // 馬場の重さ：良0・稍重0.5・重1・不良1.4。重いほど体力を使い、遅くなり、レースが荒れやすい
  const W = KB.WETW[race.ground] || 0, gmod = 1 + 0.02 * W;
  const R = F.map((h, i) => {
    const m = KB.MOOD[h.mood][1], spPen = 50 * W * (1.3 - Math.min(1100, h.ac * m) / 1000 * 0.6), SP = h.sp * m - spPen, ST = h.stm * m, GT = h.gt * m, AC = h.ac * m, WI = h.wi * m;
    const kakP = Math.pow(6.5 / Math.log10(0.1 * WI + 1), 2) / 100;
    const kak = rand() < kakP ? { s: D * (1 / 6 + rand() * 0.3), dur: 3 + rand() * 6, on: false, t0: 0, done: false } : null;
    return { i, h, SP, ST, GT, AC, WI, d: 0, v: 3, lane: i, laneT: i, hp: 0.8 * KB.HPC[h.style] * ST + D, delay: rand() < Math.max(0.005, 0.17 - h.gate * 0.00017) ? 0.4 + rand() * 0.6 : rand() * (0.35 - Math.min(1, h.gate / 1000) * 0.32),
      gBoost: (h.gate - 600) / 400 * 12,
      spurt: 0, spT: 0, wob: 0, wobT: 0, kak, fin: 0, flags: 0, gutsMod: 1 + 200 / Math.sqrt(600 * GT),
      perf: (1 + kbN(rand) * 0.011 * (1 + 0.8 * W)) * KB.MOOD[h.mood][4] * (1 + W * KB.WETA[h.wet]),   // その日の走り（運）と、馬場の得意・苦手
      spd: Math.sqrt(500 * SP) * h.apt * 0.002, acc: 0.0006 * Math.sqrt(500 * AC), sc: KB.SC[h.style], ac: KB.AC[h.style], gap: KB.GAP[h.style], nige: h.style === 'nige', cmp: Math.pow(200 * GT, 0.708) * 0.0001, kire: (AC - 600) / 400 * KB.KIRE[h.style] };
  });
  const out = rec ? [] : null; let t = 0, done = 0, tEnd = 0;
  const cons = (r, v) => { const x = v - V0 + 12; return 20 * x * x / 144 * 0.83 * r.gutsMod * gmod; };
  const free = (r, l) => { for (let k = 0; k < n; k++) { const o = R[k]; if (o !== r && Math.abs(o.d - r.d) <= 2.4 && Math.abs(o.lane - l) <= 0.95) return false; } return true; };
  const D6 = D / 6, D23 = D * 2 / 3, D56 = D * 5 / 6, gScale = (D / 2000 + 0.5) / 1.5;
  // 展開：逃げたいもっちーが多いとハイペース（前がバテて差しが届く）、少ないとスロー（前が残る）
  const nN = F.filter((h) => h.style === 'nige').length + F.filter((h) => h.oonige).length * 0.5;
  const pace = kbN(rand) * 0.009 + 0.006 * (nN - 1.2);
  const NOSE = KB.NOSE, Dn = D - NOSE;
  while (t < 400) {
    t += dt;
    let lead = 0, packLead = 0; for (let k = 0; k < n; k++) { if (R[k].d > lead) lead = R[k].d; if (!R[k].h.oonige && R[k].d > packLead) packLead = R[k].d; }
    for (let k = 0; k < n; k++) {
      const r = R[k]; r.flags = 0;
      if (t < r.delay) continue;
      if (r.fin) { r.v = Math.max(8, r.v - 2 * dt); r.d += r.v * dt; continue; }
      const p = r.d < D6 ? 0 : r.d < D23 ? 1 : r.d < D56 ? 2 : 3, pc = p < 2 ? p : 2;
      let tv = p < 2 ? V0 * r.sc[p] : V0 * r.sc[2] + r.spd;
      // 賢さ：2秒ごとに目標の速さが少しゆれる
      if (t >= r.wobT) { const hi = (r.WI / 5500) * Math.log10(r.WI * 0.1); r.wob = (hi - 0.65 * rand()) / 100; r.wobT = t + 2; }
      tv += V0 * r.wob;
      // 位置取り（序盤〜中盤）
      let kakK = 1;
      if (p <= 1) {
        tv *= 1 + pace * (r.nige || r.h.style === 'senko' ? 1 : 0.6);
        if (r.h.oonige) { tv *= 1.02; kakK = 1.55; r.flags |= 32; }       // 大逃げ：ひとりでどんどん行く（体力も多く使う）
        else if (r.d < D * 0.6) {
          const gap = packLead - r.d;                                     // 群れは大逃げを追いかけない
          if (r.nige) { if (gap > 0.5 && gap < 12) tv *= 1.04; }
          else if (gap < r.gap[0]) tv *= 0.915; else if (gap > r.gap[1] * gScale) tv *= 1.04;
        }
      }
      // かかる：むだに飛ばして、体力をよけいに使う
      if (r.kak && !r.kak.done) {
        if (!r.kak.on && r.d >= r.kak.s && p === 1) { r.kak.on = true; r.kak.t0 = t; }
        if (r.kak.on) { if (t - r.kak.t0 > r.kak.dur) { r.kak.on = false; r.kak.done = true; } else { tv = Math.max(tv, V0) * 1.03; kakK = 1.6; r.flags |= 4; } }
      }
      // ラストスパート：残りの体力で、いちばん速く走れる速さを計算する
      if (p >= 2 && !r.spurt && t >= r.spT) {
        r.spT = t + 1;
        const L = Math.max(0, Dn - r.d - 60), vMax = (V0 * r.sc[2] + 0.01 * V0) * 1.05 + r.spd + r.kire;
        if (r.hp >= cons(r, vMax) * L / vMax) r.spurt = vMax;
        else for (let v = vMax - 0.1; v > tv; v -= 0.1) { if (r.hp >= cons(r, v) * L / v && (rand() < 0.15 + 0.0005 * r.WI || v - 0.1 <= tv)) { r.spurt = v; break; } }
      }
      // 3〜4コーナー：後ろのもっちーが追い上げて、馬群がひとかたまりになる（大逃げも詰められる）
      if (!r.spurt && Dn - r.d < KB.BUNCH[0] && Dn - r.d > KB.BUNCH[1]) { const gap = lead - r.d; if (gap > 4) { tv *= 1 + Math.min(KB.BUNCH[2], (gap - 4) * KB.BUNCH[3]); kakK *= KB.BUNCH[5]; } else if (gap < 1.5) tv *= KB.BUNCH[4]; }   // 追い上げは脚を使う
      if (r.spurt) { if (r.spurt > tv) tv = r.spurt; r.flags |= 1; }
      if (r.hp <= 0) { tv = 0.85 * V0 + Math.sqrt(200 * r.GT) * 0.001; r.flags |= 2; }
      tv *= r.perf;
      // 前がふさがる・外へ出す・内へよる
      let fo = null, fg = 9;
      for (let q = 0; q < n; q++) { const o = R[q]; if (o === r || o.fin) continue; const g = o.d - r.d; if (g > 0 && g < 2.6 && g < fg && Math.abs(o.lane - r.lane) < 0.9) { fo = o; fg = g; } }
      if (fo) {
        const cap = fo.v * (0.988 + 0.012 * fg / 2.6); if (cap < tv) tv = cap; r.flags |= 16;
        if ((p >= 1 || r.spurt) && r.laneT <= r.lane + 0.01 && r.lane < 8 && free(r, r.lane + 1)) r.laneT = Math.min(8, Math.round(r.lane) + 1);
      } else if (r.lane > 0.05 && r.laneT >= r.lane - 0.01 && !(r.spurt && p === 3) && free(r, Math.max(0, r.lane - 1))) r.laneT = Math.max(0, Math.round(r.lane) - 1);
      const ls = r.laneT > r.lane ? (r.spurt ? 1.1 : 0.6) : 0.25, dl = r.laneT - r.lane; r.lane += dl > ls * dt ? ls * dt : dl < -ls * dt ? -ls * dt : dl;
      // 追い比べ：最後の直線で並んだら、根性でのびる
      if (p === 3 && D - r.d < 420) for (let q = 0; q < n; q++) { const o = R[q]; if (o !== r && !o.fin && Math.abs(o.d - r.d) < 1.8 && Math.abs(o.lane - r.lane) < 1.6) { tv += r.cmp; r.flags |= 8; break; } }
      // 加速・減速
      let a = r.acc * r.ac[pc]; if (r.v < 0.85 * V0 && t < 8) a += 24 + r.gBoost;
      const dec = r.hp <= 0 ? 1.2 : p === 0 ? 1.2 : p === 1 ? 0.8 : 1.0;
      r.v = r.v < tv ? Math.min(tv, r.v + a * dt) : Math.max(tv, r.v - dec * dt);
      r.hp -= cons(r, r.v) / (p >= 2 ? 1 : r.gutsMod) * kakK * dt;
      // コーナーは外を回るほど遠い
      const c = kbCorner(D, r.d) ? KB.CR / (KB.CR + r.lane * 1.1) : 1, d0 = r.d;   // 1レーン外で、およそ1.1m外を回る
      r.d += r.v * dt * c;
      if (r.d >= Dn) { r.fin = t - dt * (r.d - Dn) / (r.d - d0); done++; }
    }
    if (rec) out.push(R.map((r) => [r.d, r.lane, r.v, r.flags]));
    if (done === n) { if (!tEnd) tEnd = t; if (!rec || t - tEnd > 3) break; }
  }
  const order = R.slice().sort((a, b) => a.fin - b.fin).map((r) => r.i);
  return { fin: R.map((r) => r.fin), order, frames: out, delay: R.map((r) => r.delay), kak: R.map((r) => !!(r.kak && r.kak.done)) };
}

/** 背景用のコースの形（上から見た図。左回り。ホームの直線が手前、向こう正面が奥）
 *  u：周回の位置（0＝ゴール）。かえすのは [x, y, 進む向き] */
function kbWorld0(u) {
  const R = KB.CR;
  if (u >= 1280) return [u - 1280, -R, 0];                 // 最後の直線（ゴールは x＝380）
  if (u < 60) return [380 + u, -R, 0];
  if (u < 460) { const a = -Math.PI / 2 + (u - 60) / 400 * Math.PI; return [440 + R * Math.cos(a), R * Math.sin(a), a + Math.PI / 2]; }
  if (u < 880) return [440 - (u - 460) / 420 * 440, R, Math.PI];
  const a = Math.PI / 2 + (u - 880) / 400 * Math.PI; return [R * Math.cos(a), R * Math.sin(a), a + Math.PI / 2];
}
/** レースの d の場所（ポケットの中は、合流点からまっすぐ後ろ） */
function kbWorld(D, d) { const P = kbPocket(D); if (d >= P) return kbWorld0(kbLapPos(D, d)); const [x, y, h] = kbWorld0(kbLapPos(D, P)); return [x - Math.cos(h) * (P - d), y - Math.sin(h) * (P - d), h]; }
/** コーナーの曲がりぐあい（0〜1）。コーナーの入口と出口、ポケットからの合流で、なめらかに変わる */
function kbCurv(D, d) { const ss = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }, u = kbLapPos(D, d), f = (a) => ss((u - a) / 70) * ss((a + 400 - u) / 70), P = kbPocket(D);
  return (u >= 60 && u < 460 ? f(60) : u >= 880 && u < 1280 ? f(880) : 0) * (P ? ss((d - P) / 70) : 1); }

/** 勝つ確率から、仮の観客の票とオッズを作る */
function kbOdds(p, rand, mc) {
  const n = p.length; let s = p.map((x) => Math.pow(x, 0.85) * Math.exp(kbN(rand) * 0.18)); let S = s.reduce((a, b) => a + b, 0); s = s.map((x) => Math.max(0.012, x / S)); S = s.reduce((a, b) => a + b, 0); s = s.map((x) => x / S);
  const fl = (x) => Math.max(1, Math.floor(x * 10 + 1e-9) / 10);
  // 2着・3着は、人気馬ほど「勝つほどには」強く出ない（実際の競馬のデータで知られる補正：2着は0.81乗、3着は0.65乗）
  const s2 = s.map((x) => Math.pow(x, KB.HV[0])), s3 = s.map((x) => Math.pow(x, KB.HV[1]));
  const P2 = (i, j) => s[i] * s2[j] / (s2.reduce((a, x) => a + x, 0) - s2[i]);
  const P3 = (i, j, k) => P2(i, j) * s3[k] / (s3.reduce((a, x) => a + x, 0) - s3[i] - s3[j]);
  const top3 = Array(n).fill(0), pair3 = {};
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
    if (i === j || j === k || i === k) continue; const q = P3(i, j, k);
    top3[i] += q; top3[j] += q; top3[k] += q;
    for (const [a, b] of [[i, j], [i, k], [j, k]]) { const key = Math.min(a, b) + '-' + Math.max(a, b); pair3[key] = (pair3[key] || 0) + q; }
  }
  // 3着以内に入る確率は、先に走らせたレースの回数から直接（なければ式から）
  const p3 = mc ? mc.p3 : top3.map((x) => x / 3 * 3);
  let q = p3.map((x) => Math.pow(x, 0.95) * Math.exp(kbN(rand) * 0.12)); const Q = q.reduce((a, b) => a + b, 0); q = q.map((x) => 0.92 * x / Q + 0.08 / n);   // 複勝は、みんな広めに買う
  const w = {}; for (const k in pair3) w[k] = pair3[k] / 3;
  if (mc) for (const k in w) w[k] = 0.5 * w[k] + 0.5 * (mc.w3[k] || 0) / 3;
  for (const k in w) w[k] = 0.92 * w[k] + 0.08 / 28;
  const pk = (a, b) => Math.min(a, b) + '-' + Math.max(a, b), mn = (x, cnt) => Math.max(x, 0.06 / cnt);
  for (const k in w) w[k] = mn(w[k], 28);
  const O = {
    s, q, w,
    tan: s.map((x) => fl(KB.RATE.tan / x)),
    ren: (i, j) => fl(KB.RATE.ren / mn(P2(i, j) + P2(j, i), 28)),
    tanshou: (i, j) => fl(KB.RATE.tanshou / mn(P2(i, j), 56)),
    trio: (i, j, k) => fl(KB.RATE.trio / mn(P3(i, j, k) + P3(i, k, j) + P3(j, i, k) + P3(j, k, i) + P3(k, i, j) + P3(k, j, i), 56)),
    tri: (i, j, k) => fl(KB.RATE.tri / mn(P3(i, j, k), 336)),
    /** 複勝：3頭で分けるので、いっしょに入った馬で配当がかわる */
    fukuPay: (i, W) => fl(1 + (KB.RATE.fuku - W.reduce((a, x) => a + q[x], 0)) / (3 * q[i])),
    widePay: (i, j, W) => { const ps = [pk(W[0], W[1]), pk(W[0], W[2]), pk(W[1], W[2])]; return fl(1 + (KB.RATE.wide - ps.reduce((a, x) => a + w[x], 0)) / (3 * w[pk(i, j)])); },
  };
  O.fuku = (i) => { const o = [...Array(n).keys()].filter((x) => x !== i).sort((a, b) => q[b] - q[a]); return [O.fukuPay(i, [i, o[0], o[1]]), O.fukuPay(i, [i, o[n - 2], o[n - 3]])]; };
  O.wide = (i, j) => { const o = [...Array(n).keys()].filter((x) => x !== i && x !== j).sort((a, b) => (w[pk(i, b)] + w[pk(j, b)]) - (w[pk(i, a)] + w[pk(j, a)])); return [O.widePay(i, j, [i, j, o[0]]), O.widePay(i, j, [i, j, o[o.length - 1]])]; };
  O.pop = s.map((x, i) => i).sort((a, b) => s[b] - s[a]).reduce((m, i, r) => ((m[i] = r + 1), m), {});
  return O;
}

/* ---- ドット絵のもっちー（スーファミ風）：20×19 のこまを4まい ---- */
const KB_DIG = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001010010010', '111101111101111', '111101111001111'];
