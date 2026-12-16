// 端到端加密同步：本地 AES-GCM 加密后存进 Gitee / GitHub 私密 Gist（参考上游原版实现）
import { reactive } from 'vue';
import { autoFix24, bindIds, setBinds } from './catalog.js';

const CONF = 'atlas.sync';
const SAVED = 'atlas.sync.saved';   // 2.9 网页版移植：关闭同步后记住连接信息（不含明文密码，一键重连用）
const FILE = 'atlas.enc.json';
const DESC = '账号星图 · 加密数据（只有同步密码能解开）';
const enc = new TextEncoder(), dec = new TextDecoder();

const b64 = buf => {
  const u = new Uint8Array(buf); let s = '';
  for (let k = 0; k < u.length; k += 0x8000) s += String.fromCharCode(...u.subarray(k, k + 0x8000));
  return btoa(s);
};
const unb64 = s => Uint8Array.from(atob(String(s).trim()), c => c.charCodeAt(0));

const HOSTS = {
  gitee: { base: 'https://gitee.com/api/v5', name: 'Gitee' },
  github: { base: 'https://api.github.com', name: 'GitHub' },
};

function loadConf() {
  try { return JSON.parse(localStorage.getItem(CONF)); } catch { return null; }
}

let conf = loadConf();
let key = null, store = null, timer = 0, busy = false, again = false;

export const syncStatus = reactive({
  state: conf ? 'idle' : 'off',   // off | idle | syncing | error
  at: conf?.at || 0,
  err: '',
  provider: conf?.provider || 'gitee',
  saved: false,                   // 是否保存着已关闭的同步连接
  savedProvider: '',
});

const subtle = () => (typeof crypto !== 'undefined' && crypto.subtle) || null;

async function derive(pass, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'],
  );
}
async function seal(obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj)));
  return JSON.stringify({ v: 1, salt: conf.salt, iv: b64(iv), ct: b64(ct), at: Date.now() });
}
async function open(text, k = key) {
  const box = JSON.parse(text);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, k, unb64(box.ct));
  return JSON.parse(dec.decode(pt));
}

async function gh(path, opt = {}, token = conf?.token, prov = conf?.provider || 'github') {
  const h = HOSTS[prov];
  let url = h.base + path;
  const init = { method: opt.method || 'GET', cache: 'no-store', headers: {} };
  if (prov === 'gitee') {
    if (init.method === 'GET') url += (url.includes('?') ? '&' : '?') + 'access_token=' + encodeURIComponent(token);
    else { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify({ access_token: token, ...JSON.parse(opt.body || '{}') }); }
  } else {
    init.headers = { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', ...(opt.body ? { 'Content-Type': 'application/json' } : {}) };
    if (opt.body) init.body = opt.body;
  }
  let r;
  try { r = await fetch(url, init); }
  catch { throw new Error(navigator.onLine === false ? '没有网络，联网后会自动同步' : `连不上 ${h.name}` + (prov === 'github' ? '，国内网络建议改用 Gitee' : '')); }
  if (r.status === 401) throw new Error('令牌无效或已过期');
  if (r.status === 403 || r.status === 404) throw new Error(prov === 'gitee' ? '令牌没有 gists 权限' : '令牌没有 gist 权限');
  if (!r.ok) throw new Error(h.name + ' 返回 ' + r.status);
  if (r.status === 204) return null;
  const text = await r.text();
  return text ? JSON.parse(text) : null;
}

async function readGist(id, token = conf?.token, prov = conf?.provider) {
  const g = await gh('/gists/' + id, {}, token, prov);
  const f = g?.files && g.files[FILE];
  if (!f) return null;
  return f.truncated || f.content == null ? (await fetch(f.raw_url)).text() : f.content;
}

// 合并两台设备的数据：条目按 id 取 updatedAt 较新者，删除用墓碑时间取最大，分类映射按较新保存的一侧裁决冲突
export function mergeStates(a, b) {
  const del = { ...(a.deleted || {}) };
  for (const [id, t] of Object.entries(b.deleted || {})) del[id] = Math.max(del[id] || 0, t);
  const newerState = (a.localAt || 0) >= (b.localAt || 0) ? a : b;
  const catsSrc = (Array.isArray(newerState.cats) && newerState.cats.length) ? newerState
    : (Array.isArray(a.cats) && a.cats.length ? a : b);
  const out = {
    identities: [], accounts: [], deleted: del, catMap: {},
    cats: Array.isArray(catsSrc.cats) ? [...catsSrc.cats] : [],
    catColors: catsSrc.catColors && typeof catsSrc.catColors === 'object' ? { ...catsSrc.catColors } : {},
  };
  for (const k of ['identities', 'accounts']) {
    const map = new Map();
    for (const x of [...(a[k] || []), ...(b[k] || [])]) {
      if (!x || !x.id) continue;
      const cur = map.get(x.id);
      if (!cur || (x.updatedAt || 0) > (cur.updatedAt || 0)) map.set(x.id, JSON.parse(JSON.stringify(x)));
    }
    out[k] = [...map.values()].filter(x => !(del[x.id] >= (x.updatedAt || 0)));
  }
  for (const id of Object.keys(del)) if (out.identities.some(x => x.id === id) || out.accounts.some(x => x.id === id)) delete del[id];
  // 丢掉指向已不存在身份的关联
  const ids = new Set(out.identities.map(i => i.id));
  out.accounts.forEach(x => { x.identityIds = (x.identityIds || []).filter(i => ids.has(i)); });
  // 分类映射：两边键合并，冲突键跟随 localAt 较新的一侧
  const am = a.catMap || {}, bm = b.catMap || {};
  const newer = (a.localAt || 0) >= (b.localAt || 0) ? am : bm;
  for (const k of new Set([...Object.keys(am), ...Object.keys(bm)])) {
    out.catMap[k] = (k in am && k in bm && am[k] !== bm[k]) ? newer[k] : (k in am ? am[k] : bm[k]);
  }
  autoFix24(out);
  return out;
}

const same = (a, b) => JSON.stringify([a.identities || [], a.accounts || [], a.deleted || {}, a.catMap || {}, a.cats || [], a.catColors || {}])
  === JSON.stringify([b.identities || [], b.accounts || [], b.deleted || {}, b.catMap || {}, b.cats || [], b.catColors || {}]);

function localPayload() {
  if (!store) return { identities: [], accounts: [], deleted: {}, catMap: {} };
  const d = store.snapshot();
  // 示例数据不上传：只剥离带 demo:true 的示例条目及其绑定关系，真实数据照常同步
  const ids = new Set((d.identities || []).filter(i => !i.demo).map(i => i.id));
  const identities = (d.identities || []).filter(i => i.demo !== true).map(i => {
    if (i.type !== 'login') return i;
    const b = bindIds(i);
    if (b.some(x => !ids.has(x))) { const c = { ...i }; setBinds(c, b.filter(x => ids.has(x))); return c; }
    return i;
  });
  const accounts = (d.accounts || []).filter(a => a.demo !== true).map(a => {
    const list = (a.identityIds || []).filter(x => ids.has(x));
    return list.length === (a.identityIds || []).length ? a : { ...a, identityIds: list };
  });
  const deleted = {};
  for (const [id, t] of Object.entries(d.deleted || {})) {
    // 示例条目的删除不算真实墓碑
    if ((d.identities || []).some(i => i.id === id && i.demo === true) || (d.accounts || []).some(a => a.id === id && a.demo === true)) continue;
    deleted[id] = t;
  }
  return { identities, accounts, deleted, catMap: d.catMap || {}, cats: d.cats || [], catColors: d.catColors || {}, localAt: d.localAt || 0, savedAt: d.savedAt || 0 };
}

async function run() {
  if (!conf || !key || !store) return;
  if (!subtle()) { syncStatus.state = 'error'; syncStatus.err = '当前地址不是 HTTPS 或 localhost，浏览器不提供加密能力'; return; }
  if (busy) { again = true; return; }
  busy = true;
  syncStatus.state = 'syncing'; syncStatus.err = ''; syncStatus.provider = conf.provider;
  try {
    const text = conf.gistId ? await readGist(conf.gistId) : null;
    const remote = text ? await open(text) : { identities: [], accounts: [], deleted: {}, catMap: {} };
    const local = localPayload();
    const merged = mergeStates(local, remote);
    if (!same(merged, local)) store.applySync(merged);
    if (!text || !same(merged, remote)) {
      await gh('/gists/' + conf.gistId, { method: 'PATCH', body: JSON.stringify({ description: DESC, files: { [FILE]: { content: await seal(merged) } } }) });
    }
    syncStatus.state = 'idle'; syncStatus.err = ''; syncStatus.at = conf.at = Date.now();
    localStorage.setItem(CONF, JSON.stringify(conf));
  } catch (e) {
    syncStatus.state = 'error';
    syncStatus.err = navigator.onLine === false ? '没有网络，联网后会自动同步' : (e.message || '同步失败');
  }
  busy = false;
  if (again) { again = false; run(); }
}

async function enable(token, pass, prov = 'gitee') {
  if (!subtle()) throw new Error('当前地址不是 HTTPS 或 localhost，浏览器不提供加密能力');
  token = token.trim();
  const gists = await gh('/gists?per_page=100', {}, token, prov);
  const g = Array.isArray(gists) ? gists.find(x => x.files && x.files[FILE]) : null;
  let remote = null, salt;
  if (g) {
    const text = await readGist(g.id, token, prov);
    const box = JSON.parse(text);
    salt = box.salt;
    const k = await derive(pass, unb64(salt));
    try { remote = await open(text, k); } catch { throw new Error('同步密码不对（和第一次设置的不一样）'); }
    key = k;
  } else {
    salt = b64(crypto.getRandomValues(new Uint8Array(16)));
    key = await derive(pass, unb64(salt));
  }
  conf = { provider: prov, token, salt, key: b64(await crypto.subtle.exportKey('raw', key)), gistId: g ? g.id : null, at: 0 };
  syncStatus.provider = prov; syncStatus.state = 'idle'; syncStatus.err = '';
  localStorage.setItem(CONF, JSON.stringify(conf));
  localStorage.removeItem(SAVED); syncStatus.saved = false; syncStatus.savedProvider = '';
  if (!g) {
    const payload = localPayload();
    const made = await gh('/gists', { method: 'POST', body: JSON.stringify({ description: DESC, public: false, files: { [FILE]: { content: await seal(payload) } } }) }, token, prov);
    conf.gistId = made.id;
    localStorage.setItem(CONF, JSON.stringify(conf));
  }
  await run();
  return !!g;
}

function init(s) {
  store = s;
  const saved = loadSaved();
  syncStatus.saved = !!saved;
  syncStatus.savedProvider = saved?.provider || '';
  document.addEventListener('visibilitychange', () => { if (!document.hidden) run(); });
  addEventListener('online', run);
  if (!conf) { syncStatus.state = 'off'; return; }
  syncStatus.state = 'idle'; syncStatus.provider = conf.provider; syncStatus.at = conf.at || 0;
  if (!subtle()) { syncStatus.state = 'error'; syncStatus.err = '当前地址不是 HTTPS 或 localhost，浏览器不提供加密能力'; return; }
  try {
    crypto.subtle.importKey('raw', unb64(conf.key), 'AES-GCM', true, ['encrypt', 'decrypt'])
      .then(k => { key = k; run(); })
      .catch(() => { syncStatus.state = 'error'; syncStatus.err = '本机的同步信息损坏，请重新开启'; });
  } catch {
    syncStatus.state = 'error'; syncStatus.err = '本机的同步信息损坏，请重新开启';
  }
}

function schedule() {
  if (!conf || !key) return;
  clearTimeout(timer);
  timer = setTimeout(run, 1200);
}

async function importConfKey(c) {
  key = await crypto.subtle.importKey('raw', unb64(c.key), 'AES-GCM', true, ['encrypt', 'decrypt']);
}

function loadSaved() {
  try { const x = JSON.parse(localStorage.getItem(SAVED)); return x && x.key && x.salt ? x : null; } catch { return null; }
}

async function reconnect() {
  const saved = loadSaved();
  if (!saved) throw new Error('本机没有保存的同步连接');
  if (!subtle()) throw new Error('当前地址不是 HTTPS 或 localhost，浏览器不提供加密能力');
  conf = { ...saved };
  localStorage.setItem(CONF, JSON.stringify(conf));
  localStorage.removeItem(SAVED); syncStatus.saved = false; syncStatus.savedProvider = '';
  syncStatus.state = 'idle'; syncStatus.provider = conf.provider; syncStatus.at = conf.at || 0; syncStatus.err = '';
  try { await importConfKey(conf); } catch { syncStatus.state = 'error'; syncStatus.err = '本机的同步信息损坏，请重新开启'; throw new Error(syncStatus.err); }
  await run();
}

function forgetSaved() {
  localStorage.removeItem(SAVED);
  syncStatus.saved = false; syncStatus.savedProvider = '';
}

function disable() {
  // 2.9：关闭同步时记住连接信息，之后可一键重连或彻底忘记（不保存同步密码明文）
  if (conf) {
    try { localStorage.setItem(SAVED, JSON.stringify(conf)); syncStatus.saved = true; syncStatus.savedProvider = conf.provider || 'gitee'; } catch {}
  }
  conf = null; key = null;
  localStorage.removeItem(CONF);
  clearTimeout(timer);
  syncStatus.state = 'off'; syncStatus.at = 0; syncStatus.err = '';
}

const ago = t => {
  if (!t) return '';
  const s = (Date.now() - t) / 1e3;
  return s < 60 ? '刚刚' : s < 3600 ? Math.floor(s / 60) + ' 分钟前' : s < 86400 ? Math.floor(s / 3600) + ' 小时前' : new Date(t).toLocaleDateString('zh-CN');
};

export function syncLine() {
  const st = syncStatus;
  if (st.state === 'off') return '未开启';
  if (st.state === 'syncing') return '正在同步…';
  if (st.state === 'error') return st.err || '同步失败';
  return '已同步' + (st.at ? ' · ' + ago(st.at) : '');
}

export function syncShort() {
  const st = syncStatus;
  if (st.state === 'off') return st.saved ? '已保存连接，可重连' : '未开启';
  if (st.state === 'syncing') return '正在同步…';
  if (st.state === 'error') return '同步出错';
  return '已同步' + (st.at ? ' · ' + ago(st.at) : '');
}

export const Sync = { init, schedule, now: run, enable, disable, reconnect, forgetSaved, status: syncStatus };