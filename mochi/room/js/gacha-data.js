/* gacha-data.js — ガチャの設定（値段・出る確率）と、アイテムの一覧 */
/* =========================================================
 * 1. ガチャ設定・アイテム一覧
 * ========================================================= */
const CFG = {
  cost1: 5, cost10: 50,
  rates: { SR: 95, SSR: 4.5, UR: 0.5 },
  dupRefund: 1,
};
const RORDER = ['SR', 'SSR', 'UR'];
const RNAME = { SR: 'スーパーレア', SSR: 'スペシャルスーパーレア', UR: 'ウルトラレア' };
const SLOTNAME = { color: 'いろ', head: 'あたま', aura: 'あたまの上', brow: 'まゆ', eye: 'め', cheek: 'ほっぺ', neck: 'くび', back: 'せなか', hand: 'て' };
const ITEMS = [];
Object.keys(COLORS).forEach((id) => { if (COLORS[id].r) ITEMS.push({ id, kind: 'color', slot: 'color', ...COLORS[id] }); });
Object.keys(ACCS).forEach((id) => ITEMS.push({ id, kind: 'acc', ...ACCS[id] }));
const byId = (id) => ITEMS.find((i) => i.id === id);
const poolOf = (r) => ITEMS.filter((i) => i.r === r);
