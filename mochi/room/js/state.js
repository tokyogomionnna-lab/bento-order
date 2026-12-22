/* state.js — 画面の状態 S（コイン・持ち物などは wallet-link.js で財布とそろえる） */
/* =========================================================
 * 2. 状態
 * ========================================================= */
const S = { coins: 50, sound: false, playing: false, owned: new Set(), look: { color: 'white', acc: {} }, mood: 'normal', run: 0, skip: null, skippedRun: 0, playStart: 0, resultReady: false, inNewPickup: false, newPickupTap: null, last: 'one', tab: 'color', buddyAct: null };
const $ = (id) => document.getElementById(id);
