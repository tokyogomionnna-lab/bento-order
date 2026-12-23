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

/* ---- ずかんの番号 ----
 * この並び順が、そのまま番号になる（1つ目が No.001）。一度付けた番号は変えない：
 *   ・新しい品は、必ずいちばん後ろに足す（途中に入れない・並べ替えない・消さない）
 *   ・足し忘れた品は、後ろの番号が自動で付く（番号が決まったことにはならないので、必ずここに書く） */
const ITEM_ORDER = [
  'sakura sora wakaba lemon yomogi kinako ramune budou tora ushi',
  'mike chocomint milk momo lavender mint kumori azuki mizutama border',
  'ichigo happa ribbon hachimaki megane bowtie beret headphone muffler mugiwara',
  'nekomimi mikan bansoukou suzu onigiri komari kiritto maro hoso okori',
  'geji shikaku guruguru goggle hearthoppe uzu hige gohan nakibokuro hairpin',
  'antenna chonmage knit katyusha cap ohana sakuranbo bandana ribbontie lei',
  'yodare fusen uchiwa softcream dango hata kinpaku yozora fubuki shinju',
  'pudding panda yuuyake heartgara crown halo majo hana usamimi hiyoko',
  'sunglass heartbrow starbrow monocle heartglass kirahoppe silkhat tsuno kumo shinjuneck',
  'koumori nijikasa niji ginga yumekawa hoseki wings king wand butterfly',
  'nijimayu starglass hoshiwa',
].join(' ').split(' ');
ITEMS.forEach((it) => { if (ITEM_ORDER.indexOf(it.id) < 0) ITEM_ORDER.push(it.id); });
ITEMS.forEach((it) => { it.no = ITEM_ORDER.indexOf(it.id) + 1; });
const noText = (it) => 'No.' + String(it.no).padStart(3, '0');
