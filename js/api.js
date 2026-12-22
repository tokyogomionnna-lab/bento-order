/**
 * api.js — GAS（API）との通信
 *
 * 確実に届けるための決まりごと:
 *  ・書き込み（注文・取消など）は受付IDを付けて送る。届いたか分からないときは、同じ受付IDで自動再送する。
 *    サーバーは同じ受付IDを二重に処理しないので、何度送っても注文は1件だけになる。
 *  ・再送しても結果が分からないときは、受付IDで「受け付けられたか」を問い合わせる。
 *  ・送信中にアプリを閉じても、次に開いたときに問い合わせて結果を知らせる（pending）。
 */
import { API_URL, NET, KEYS } from './config.js';
import { state, applySnapshot, token, setAuth, isAdminDevice, local } from './store.js';
import { newRequestId, sleep } from './util.js';

export class ApiError extends Error {
  constructor(code, message, retry) {
    super(message);
    this.code = code;
    this.retry = !!retry;
  }
}

/** 1回分の通信。通信自体の失敗は retry:true の ApiError にする */
async function post(action, params, timeoutMs) {
  if (!/^https:\/\/script\.google\.com\//.test(API_URL)) {
    throw new ApiError('CONFIG', 'APIのURLが設定されていません（js/config.js）。', false);
  }
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => ctrl && ctrl.abort(), timeoutMs || NET.timeoutMs);
  let res;
  try {
    res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // 事前確認（CORSプリフライト）を発生させない送り方
      body: JSON.stringify({ action, params: params || {}, token: token() }),
      redirect: 'follow',
      cache: 'no-store',
      signal: ctrl ? ctrl.signal : undefined
    });
  } catch (e) {
    throw new ApiError('NETWORK', '通信できませんでした。', true);
  } finally {
    clearTimeout(timer);
  }
  let body;
  try {
    body = await res.json();
  } catch (e) {
    // Google側の混雑時は JSON ではないページが返ることがある
    throw new ApiError('NETWORK', 'サーバーが混み合っています。', true);
  }
  if (!body || typeof body !== 'object') throw new ApiError('NETWORK', '応答が正しくありません。', true);
  if (!body.ok) {
    if (body.code === 'AUTH') setAuth(null, isAdminDevice());
    throw new ApiError(body.code || 'SERVER', body.message || 'エラーが発生しました。', !!body.retry);
  }
  return body;
}

function backoff(attempt) {
  const base = [1200, 2500, 4000, 6000, 9000, 12000, 15000][Math.min(attempt, 6)];
  return base + Math.floor(Math.random() * 1200); // 全員が同じ瞬間に再送しないよう少しずらす
}

/* ---------- 送信中の記録（アプリを閉じても後で結果を確認できるように） ---------- */

function pendingList() { return local.load(KEYS.pending) || []; }
function pendingAdd(item) { const l = pendingList().filter((x) => x.rid !== item.rid); l.push(item); local.save(KEYS.pending, l); }
function pendingRemove(rid) { local.save(KEYS.pending, pendingList().filter((x) => x.rid !== rid)); }

/**
 * 書き込み。成功すれば data を返す（最新データは自動で反映）。
 * onProgress(attempt, err) … 再送のたびに呼ばれる（画面に「再送中」を出す用）
 * 失敗時は ApiError。結果が分からなかったときは code 'UNCERTAIN'。
 */
/**
 * サーバーと通信したら、そのたびに最新のデータを取り直す（断られたとき・確認だけの通信のあとも）。
 * 「変わったか」を聞くだけなので、変わっていなければ通信はごくわずか。画面はデータが変わったときだけ描き直す。
 * 待たずに裏で行う（お知らせはすぐ出し、閉じるころには最新になっている）。電波が無いときは何もしない。
 */
function refreshAfter() {
  const go = () => { sync().catch(() => {}); };
  // 定期確認がちょうど通信中なら、それが終わってからもう一度確認する（通信中の分は、この操作より前の状態かもしれないため）
  if (syncing) syncing.then(go, go); else go();
}

export async function write(action, params, opt) {
  try {
    return await writeOnce(action, params, opt);
  } catch (e) {
    refreshAfter();
    throw e;
  }
}

async function writeOnce(action, params, opt) {
  const o = opt || {};
  const p = Object.assign({}, params);
  if (!p.requestId) p.requestId = newRequestId();
  pendingAdd({ rid: p.requestId, action, label: o.label || '', at: Date.now() });

  const started = Date.now();
  let attempt = 0;
  let lastErr = null;
  while (true) {
    try {
      const body = await post(action, p);
      pendingRemove(p.requestId);
      if (body.snapshot) applySnapshot(body.snapshot);
      else sync().catch(() => {});
      return Object.assign({ requestId: p.requestId }, body.data);
    } catch (e) {
      lastErr = e;
      if (!e.retry) { pendingRemove(p.requestId); throw e; }
      if (Date.now() - started > NET.retryTotalMs) break;
      attempt++;
      if (o.onProgress) o.onProgress(attempt, e);
      await sleep(backoff(attempt - 1));
    }
  }

  // ここまで来たら「届いたか分からない」。受付IDで問い合わせる
  for (let i = 0; i < 3; i++) {
    try {
      const r = await post('checkRequest', { requestId: p.requestId }, 20000);
      pendingRemove(p.requestId);
      if (r.data.found) {
        sync().catch(() => {});
        return Object.assign({ requestId: p.requestId, recovered: true }, r.data.data);
      }
      throw new ApiError('NOT_DELIVERED', '混み合っていたため、受け付けられませんでした。お手数ですが、もう一度お試しください。', false);
    } catch (e) {
      if (e.code === 'NOT_DELIVERED') throw e;
      await sleep(3000);
    }
  }
  throw new ApiError('UNCERTAIN', '通信が不安定なため、受け付けられたか確認できませんでした。電波の良い所で「発注一覧」を開いて確認してください。（アプリを開き直すと自動で確認します）', false, lastErr);
}

/**
 * 1回だけ送る（自動で送り直さない）。時間のかかる管理者の操作（旧アプリからの移行）用。
 * 送り直すと同じ処理が重なるため、失敗したらそのまま知らせる。終わったら最新を取り直す。
 */
export async function once(action, params, timeoutMs) {
  try { return (await post(action, params, timeoutMs || 330000)).data; }
  finally { refreshAfter(); }
}

/** 読み取り（失敗しても数回だけ再試行）。sync 以外は終わったあとに最新を取り直す（opt.noSync で取り直さない） */
export async function read(action, params, opt) {
  let attempt = 0;
  try {
    while (true) {
      try {
        return (await post(action, params)).data;
      } catch (e) {
        if (!e.retry || attempt >= 2) throw e;
        await sleep(backoff(attempt++));
      }
    }
  } finally {
    if (action !== 'sync' && !(opt && opt.noSync)) refreshAfter();
  }
}

let syncing = null;
/** 最新データの確認。変わっていなければ通信量はごくわずか */
export function sync(force) {
  if (syncing && !force) return syncing;
  syncing = (async () => {
    try {
      const sentV = state.v;
      const d = await read('sync', force ? {} : { v: state.v, day: state.day });
      // 確認している間に、注文などの応答でもっと新しいデータを受け取っていたら、古い方で上書きしない
      if (d.changed && d.snapshot && state.v > sentV && d.snapshot.v < state.v && d.snapshot.day === state.day) return false;
      if (d.changed) applySnapshot(d.snapshot, { force: true });
      return d.changed;
    } finally {
      syncing = null;
    }
  })();
  return syncing;
}

/** 前回、結果が分からないまま閉じた送信があれば問い合わせる。結果の一覧を返す */
export async function resolvePending() {
  const list = pendingList().filter((x) => Date.now() - x.at < 6 * 3600 * 1000);
  local.save(KEYS.pending, list);
  const results = [];
  for (const item of list) {
    try {
      const r = await post('checkRequest', { requestId: item.rid }, 20000);
      pendingRemove(item.rid);
      results.push({ item, found: r.data.found, data: r.data.data });
      refreshAfter();
    } catch (e) {
      /* 次回また確認する */
    }
  }
  return results;
}

export async function login(pin, longTerm) {
  const d = await read('login', { pin, longTerm: !!longTerm });
  setAuth({ token: d.token, expires: d.expires }, !!longTerm);
  return true;
}
