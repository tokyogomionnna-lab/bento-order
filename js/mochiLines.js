/**
 * mochiLines.js — もっちーのせりふ（全員共通。設定 › もっちー › せりふ で管理者が変える）
 *
 *  ・サーバーの settings.mochiLines = [[ID, 場面, 文章, 動き, 種類, 値1, 値2], ...]。null なら、まだ何も変えていない＝下の初期のせりふ
 *  ・場面 chat（おしゃべり）は追加・修正・削除ができ、いつ言うか（毎週・毎月・特定日・期間。空ならいつでも）も決められる
 *  ・そのほか（決まった場面のせりふ）は、文章と動きだけ変えられる。言う条件は js/mochi.js
 *  ・使い方の案内（光る場所とセットの説明）は、ここではなく js/mochi.js の GUIDES・PAGE_STEPS
 *  ★LINE_DEFAULTS は gas/Master.gs の MOCHI_LINE_DEFAULTS と同じにする（test/server.test.js が見比べる）
 */
import { state } from './store.js';
import { noticeMatchesDate, todayKey } from './util.js';

export const LINE_DEFAULTS = [
  ['c01', 'chat', 'もちもち〜', 'shy'],
  ['c02', 'chat', '今日もおつかれさま', 'wave'],
  ['c03', 'chat', 'お弁当、なににしようかな', 'tilt'],
  ['c04', 'chat', 'ボクをドラッグすると、好きな場所に動かせるよ', 'point'],
  ['c05', 'chat', '下の「もっちー」ボタンで、ボクを呼んだり帰したりできるよ', 'point'],
  ['c06', 'chat', 'お水もちゃんと飲んでね', 'wave'],
  ['c07', 'chat', 'ふぁ〜…ちょっとねむいかも', 'sleep'],
  ['c08', 'chat', 'くるっ！', 'spin'],
  ['c09', 'chat', 'ぴょん！', 'jump'],
  ['c10', 'chat', '困ったときは、右上の「？」も見てみてね', 'point'],
  ['unordered', 'unordered', '今日のお弁当、まだ注文してないみたい。忘れないでね', 'tilt'],
  ['holiday', 'holiday', '明日は{祝日}でお休みだね', 'happy'],
  ['friday', 'friday', '今日は金曜日！ 今週もおつかれさま', 'guts'],
  ['lunch', 'lunch', 'お昼だね。お弁当、楽しみだね', 'jump'],
  ['hello1', 'hello1', 'おはよう！', 'wave'],
  ['hello2', 'hello2', 'こんにちは！', 'wave'],
  ['hello3', 'hello3', 'おつかれさま！', 'wave'],
  ['hello4', 'hello4', 'おつかれさま！ 今日もがんばったね', 'wave'],
  ['helloEnd', 'helloEnd', '今日もよろしくね', 'wave'],
  ['call1', 'call1', '呼んだ？', 'happy'],
  ['call2', 'call2', 'はーい！', 'happy'],
  ['call3', 'call3', 'もっちーだよ！', 'happy'],
  ['hint', 'hint', 'わからない事があったらボクをタップしてね', 'point']
];
/** 決まった場面の名前（設定画面に出す） */
export const SCENES = {
  hello1: 'あいさつ（10時まで）', hello2: 'あいさつ（10〜14時）', hello3: 'あいさつ（14〜17時）', hello4: 'あいさつ（17時から）',
  helloEnd: 'あいさつの続き', unordered: '今日の注文がまだのとき', holiday: '明日が祝日のとき', friday: '金曜日', lunch: 'お昼（11〜14時）',
  call1: '呼んだとき 1', call2: '呼んだとき 2', call3: '呼んだとき 3', hint: '画面を開いたとき'
};
/** 動き（js/mochi.js の POSES。happy はにっこりするだけ） */
export const POSE_NAMES = [['happy', 'にっこり'], ['wave', '手をふる'], ['jump', 'ジャンプ'], ['spin', 'くるっと回る'], ['tilt', '首をかしげる'],
  ['shy', 'もじもじ'], ['guts', 'ガッツポーズ'], ['point', '指さし'], ['sleep', 'うとうと']];
export const LINE_LEN = 80;

const obj = (r) => ({ id: r[0], scene: r[1], text: r[2], pose: r[3] || 'happy', type: r[4] || '', v1: r[5] || '', v2: r[6] || '' });
const rows = () => { const a = state.settings && state.settings.mochiLines; return Array.isArray(a) && a.length ? a : LINE_DEFAULTS; };

export const chatLines = () => rows().filter((r) => r[1] === 'chat').map(obj);
/** 今日言ってよいおしゃべり */
export const chatToday = () => chatLines().filter((l) => !l.type || noticeMatchesDate(l, todayKey()));
export const defaultLine = (id) => { const d = LINE_DEFAULTS.find((r) => r[0] === id); return d ? obj(d) : null; };
/** 決まった場面のせりふ（シートから消えていても、初期のせりふで補う） */
export const sceneLine = (id) => { const r = rows().find((x) => x[0] === id); return r ? obj(r) : defaultLine(id); };
export const sceneLines = () => Object.keys(SCENES).map(sceneLine);
