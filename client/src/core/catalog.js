// 平台目录 / 分类映射 / 去重：纯函数，输入输出可预测，便于单测
import { PRESETS, CATS, ALL_CATS, FALLBACK_CAT, LEGACY_CAT, COLORS, LOGIN } from './constants.js';
import { cleanDomain, normName, isPreset, customIcon, localIcon, favSources, brand, uid, readList, DAY } from './utils.js';

// 共用同一域名的平台（如「微信公众号 / 微信小程序」都指向 mp.weixin.qq.com）
// 必须各自拥有独立 key，否则 allPlatforms 的 Map 会互相覆盖，平台数量对不上表格。
const DUP_DOMAINS = (() => {
  const seen = new Set(), dup = new Set();
  PRESETS.forEach(p => { if (seen.has(p[1])) dup.add(p[1]); else seen.add(p[1]); });
  return dup;
})();
const presetKey = p => DUP_DOMAINS.has(p[1]) ? `p:${p[1]}#${p[0]}` : `p:${p[1]}`;

export function platformKey(name, domain) {
  const n = String(name || '').trim().toLowerCase(), d = cleanDomain(domain);
  // 名称精确优先：共用域名时保证每个平台各自命中自己的条目
  const byName = PRESETS.find(p => n === p[0].toLowerCase());
  if (byName) return presetKey(byName);
  const p = PRESETS.find(p => d && (d === p[1] || d.endsWith('.' + p[1])));
  return p ? presetKey(p) : `n:${n}`;
}
const catListOf = cats => (Array.isArray(cats) && cats.length ? cats : ALL_CATS);
export function globalCat(a, catMap, cats = ALL_CATS) {
  if (!catMap) return null;
  const c = catMap[platformKey(a?.name, a?.domain)];
  return catListOf(cats).includes(c) ? c : null;
}
export function finalCat(a, catMap, cats = ALL_CATS) {
  const list = catListOf(cats);
  const g = globalCat(a, catMap, list); if (g) return g;
  if (a?.catLocked && list.includes(a?.category)) return a.category;
  const n = String(a?.name || '').toLowerCase(), d = cleanDomain(a?.domain);
  const p = PRESETS.find(p => n === p[0].toLowerCase() || (d && (d === p[1] || d.endsWith('.' + p[1]))));
  if (p) return list.includes(p[2]) ? p[2] : FALLBACK_CAT;
  if (list.includes(a?.category)) return a.category;
  const legacy = LEGACY_CAT[a?.category];
  return legacy && list.includes(legacy) ? legacy : FALLBACK_CAT;
}
// 重新按手动整理的 101 个平台展示：100 个预设平台 + 单独归在「网盘邮箱」的 Apple ID
const EXTRA_PLATFORMS = [
  { key: 'n:apple id', name: 'Apple ID', domain: 'apple.com', cat: '网盘邮箱' },
];
export function allPlatforms(state, cats = ALL_CATS) {
  const list = catListOf(cats);
  const map = new Map();
  const cm = state?.catMap || {};
  PRESETS.forEach(p => {
    const k = presetKey(p), raw = cm[k] && list.includes(cm[k]) ? cm[k] : p[2];
    const c = list.includes(raw) ? raw : FALLBACK_CAT;
    map.set(k, { key: k, name: p[0], domain: p[1], cat: c, count: 0, preset: true });
  });
  (state?.accounts || []).forEach(a => {
    const k = platformKey(a.name, a.domain), hit = map.get(k);
    if (hit) { hit.count++; return; }
    const p = PRESETS.find(x => presetKey(x) === k);
    const c = cm[k] || finalCat(a, cm, list);
    map.set(k, {
      key: k,
      name: p ? p[0] : a.name,
      domain: p ? p[1] : (a.domain || ''),
      icon: p ? undefined : a.icon,
      cat: list.includes(c) ? c : FALLBACK_CAT,
      count: 1,
      preset: !!p,
    });
  });
  EXTRA_PLATFORMS.forEach(p => {
    if (map.has(p.key)) return;
    const c = cm[p.key] || p.cat;
    map.set(p.key, { ...p, cat: list.includes(c) ? c : FALLBACK_CAT, count: 0, preset: false });
  });
  return [...map.values()];
}
export function migrateGlobalCats(state, cats = ALL_CATS) {
  const list = catListOf(cats);
  if (!state.catMap || typeof state.catMap !== 'object') state.catMap = {};
  let changed = false;
  (state.accounts || []).forEach(a => {
    const k = platformKey(a.name, a.domain);
    // 预设平台的 catLocked 只是「这一个站点」的分类覆盖，不能升级成全局分类，
    // 否则在网站页给某个站点换组会连带改掉同平台的所有账号。
    if (!a.catLocked || !list.includes(a.category) || k.startsWith('p:')) return;
    if (state.catMap[k] !== a.category) { state.catMap[k] = a.category; changed = true; }
  });
  return changed;
}
// 单个站点改分类时写入的数据补丁：与平台默认分类不同才加 catLocked，
// 这样预设平台也能单独归到别的组，且与「全局平台归类」互不干扰。
export function catPatch(name, domain, cat, catMap, cats = ALL_CATS) {
  const list = catListOf(cats);
  if (!list.includes(cat)) return { category: cat, catLocked: false };
  const base = finalCat({ name, domain, catLocked: false }, catMap, list);
  return cat === base ? { category: cat, catLocked: false } : { category: cat, catLocked: true };
}
export function migrateCats(list, catMap, cats = ALL_CATS) {
  let n = 0;
  const allowed = catListOf(cats);
  (list || []).forEach(a => { const c = finalCat(a, catMap, allowed); if (c && c !== a.category) { a.category = c; n++; } });
  return n;
}
// 同一邮箱/手机号下同名网站只保留一条（忽略大小写与空格）
export function clashAccount(name, identityIds, excludeId, accounts) {
  const n = normName(name);
  if (!n) return null;
  return (accounts || []).find(a => a.id !== excludeId && normName(a.name) === n &&
    (a.identityIds || []).some(id => (identityIds || []).includes(id))) || null;
}

// 自定义平台（存 localStorage，不计入磁盘数据文件）
export function myApps(state) {
  const saved = readList('atlas.custom'), hidden = new Set(readList('atlas.custom.hidden').map(x => String(x).toLowerCase()));
  const out = [], seenNames = new Set();
  const add = t => {
    const k = String(t[0] || '').toLowerCase();
    if (!k || seenNames.has(k) || hidden.has(k) || isPreset(t[0])) return;
    seenNames.add(k); out.push([t[0], t[1] || '', finalCat({ name: t[0], domain: t[1], category: t[2] }, state?.catMap, state?.cats) || FALLBACK_CAT, '', customIcon({ icon: t[4] }) || '']);
  };
  saved.forEach(add);
  (state?.accounts || []).slice().reverse().forEach(a => add([a.name, a.domain, a.category, '', a.icon]));
  return out;
}
export function rememberApp(name, domain, cat, icon, unhide = true) {
  if (!name || isPreset(name)) return;
  const k = name.toLowerCase(), hidden = new Set(readList('atlas.custom.hidden'));
  if (hidden.has(k)) {
    if (!unhide) return;
    hidden.delete(k); localStorage.setItem('atlas.custom.hidden', JSON.stringify([...hidden]));
  }
  const saved = readList('atlas.custom').filter(t => String(t[0] || '').toLowerCase() !== k);
  saved.unshift(icon ? [name, domain || '', cat || '其他', '', icon] : [name, domain || '', cat || '其他']);
  try { localStorage.setItem('atlas.custom', JSON.stringify(saved.slice(0, 80))); }
  catch { localStorage.setItem('atlas.custom', JSON.stringify(saved.slice(0, 20))); }
}
export function forgetApp(name) {
  const k = String(name || '').toLowerCase(); if (!k) return;
  localStorage.setItem('atlas.custom', JSON.stringify(readList('atlas.custom').filter(t => String(t[0] || '').toLowerCase() !== k)));
  const hidden = new Set(readList('atlas.custom.hidden')); hidden.add(k);
  localStorage.setItem('atlas.custom.hidden', JSON.stringify([...hidden].slice(-300)));
}

// ---------- 2.4 身份模型：一个邮箱 / 手机号只有一张卡；Apple ID 作为标记；微信 / QQ 可绑定多个邮箱或手机 ----------
export const bindIds = i => {
  const out = [];
  if (i?.via) out.push(i.via);
  for (const x of Array.isArray(i?.vias) ? i.vias : []) if (x && !out.includes(x)) out.push(x);
  return out;
};
export function setBinds(i, ids) {
  const u = [...new Set((ids || []).filter(x => x && x !== i.id))];
  if (u.length) i.via = u[0]; else delete i.via;
  if (u.length > 1) i.vias = u; else delete i.vias;
  return i;
}
export function bindsOf(i, identities) {
  if (i?.type !== 'login') return [];
  return bindIds(i).map(id => (identities || []).find(v => v.id === id))
    .filter(v => v && (v.type === 'email' || v.type === 'phone') && v.id !== i.id);
}
export const viaOf = (i, identities) => bindsOf(i, identities)[0] || null;
export const boundTo = (identities, id) => (identities || []).filter(i => i.type === 'login' && bindsOf(i, identities).some(v => v.id === id));

export const normEmail = v => String(v || '').trim().toLowerCase();
export const normPhone = v => {
  let d = String(v || '').replace(/\D/g, '');
  if (d.startsWith('0086')) d = d.slice(4); else if (d.startsWith('86') && d.length === 13) d = d.slice(2);
  return d;
};
const digitsy = v => /^[\d\s()+.-]+$/.test(String(v || ''));
export function idKey(i) {
  const v = String(i?.value || '').trim(); if (!v) return null;
  if (i.type === 'email') return 'e:' + normEmail(v);
  if (i.type === 'phone') { const d = normPhone(v); return d ? 'p:' + d : null; }
  if (i.type === 'login' && i.provider !== 'apple') {
    if (i.provider === 'qq') return 'q:' + (v.includes('@') ? normEmail(v) : v.replace(/\D/g, ''));
    if (i.provider === 'facebook') return 'f:' + (v.includes('@') ? normEmail(v) : digitsy(v) ? normPhone(v) : v.toLowerCase());
    return 'w:' + v.toLowerCase();
  }
  return null;
}
// 静默无损迁移：Apple login 卡转成邮箱 / 手机号并标 apple:true；QQ 登录值是已有邮箱时自动绑定
export function autoFix24(d) {
  if (!d || !Array.isArray(d.identities)) return false;
  let changed = false;
  for (const i of d.identities) {
    if (i.type === 'login' && i.provider === 'apple') {
      i.type = String(i.value || '').includes('@') ? 'email' : 'phone';
      delete i.provider; i.apple = true; changed = true;
    }
  }
  for (const i of d.identities) {
    if (i.type === 'login' && i.provider === 'qq' && !i.via && !(i.vias || []).length && String(i.value || '').includes('@')) {
      const m = d.identities.find(x => x.type === 'email' && normEmail(x.value) === normEmail(i.value));
      if (m) { i.via = m.id; changed = true; }
    }
  }
  return changed;
}
export function dupGroups24(d) {
  const by = new Map();
  for (const i of (d?.identities || [])) { const k = idKey(i); if (!k) continue; if (!by.has(k)) by.set(k, []); by.get(k).push(i); }
  return [...by.values()].filter(g => g.length > 1);
}
export const dupCount24 = d => dupGroups24(d).reduce((s, g) => s + g.length - 1, 0);
export function mergeDups24(d) {
  const to = new Map();
  for (const [keep, ...rest] of dupGroups24(d)) for (const o of rest) {
    to.set(o.id, keep.id);
    if (!keep.label && o.label) keep.label = o.label;
    if (o.notes && !(keep.notes || '').includes(o.notes)) keep.notes = keep.notes ? keep.notes + '\n' + o.notes : o.notes;
    if (o.apple === true) keep.apple = true;
    if (o.esim === true && keep.type === 'phone') keep.esim = true;
    { const kb = bindIds(keep), ob = bindIds(o).filter(x => x !== keep.id && !kb.includes(x)); if (ob.length) setBinds(keep, [...kb, ...ob]); }
    if (keep.demo === true && o.demo !== true) delete keep.demo;
    for (const [k, v] of Object.entries(o)) if (!(k in keep) && k !== 'demo') keep[k] = v;
  }
  if (!to.size) return 0;
  d.identities = d.identities.filter(i => !to.has(i.id));
  for (const i of d.identities) { const b = bindIds(i); if (b.some(x => to.has(x))) setBinds(i, b.map(x => to.get(x) || x)); }
  for (const a of d.accounts || []) {
    const out = [];
    for (const x of a.identityIds || []) { const y = to.get(x) || x; if (!out.includes(y)) out.push(y); }
    a.identityIds = out;
  }
  return to.size;
}

// 示例数据（仅在服务可用且本机没有任何数据时生成；每项带 demo 标记，可单独清除）
export function demo(catMap = {}) {
  const ids = [
    { id: uid(), type: 'email', value: 'me@gmail.com', label: '主力邮箱', color: COLORS[0], notes: '' },
    { id: uid(), type: 'phone', value: '+86 138 0000 1234', label: '主力手机号', color: COLORS[1], notes: '移动，已实名' },
    { id: uid(), type: 'email', value: 'shopping.fun@qq.com', label: '购物小号', color: COLORS[3], notes: '' },
    { id: uid(), type: 'email', value: 'dev@outlook.com', label: '开发专用', color: COLORS[4], notes: '' },
    { id: uid(), type: 'phone', value: '+86 170 0000 5678', label: '副卡', color: COLORS[2], notes: '', esim: true },
  ];
  ids.push(
    { id: uid(), type: 'login', provider: 'wechat', value: 'atlas_demo', label: '', color: LOGIN.wechat.color, notes: '', via: ids[1].id },
    { id: uid(), type: 'login', provider: 'qq', value: '10001000', label: '', color: LOGIN.qq.color, notes: '', via: ids[1].id },
    { id: uid(), type: 'email', value: 'me@icloud.com', label: '', color: LOGIN.apple.color, notes: '', apple: true });
  ids.forEach(i => { i.demo = true; });
  const [g, p1, q, o, p2, wx, qq, ap] = ids.map(i => i.id), now = Date.now();
  const mk = (name, domain, category, identityIds, ago, notes = '') => ({
    id: uid(), name, domain, category: finalCat({ name, domain, category }, catMap), identityIds, notes, demo: true,
    createdAt: now - ago * DAY - Math.random() * 3e6,
  });
  return {
    identities: ids, catMap: {},
    accounts: [
      mk('GitHub', 'github.com', '开发', [o, p1], 0, '已开两步验证'), mk('Claude', 'claude.ai', 'AI', [g], 0),
      mk('Cloudflare', 'cloudflare.com', '开发', [o], 1), mk('ChatGPT', 'chatgpt.com', 'AI', [g], 1),
      mk('小红书', 'xiaohongshu.com', '社交', [p2, wx], 3), mk('美团', 'meituan.com', '出行', [wx], 5),
      mk('拼多多', 'pinduoduo.com', '购物', [wx], 7), mk('Binance', 'binance.com', '加密', [o, p1], 3, '已完成 KYC'),
      mk('淘宝', 'taobao.com', '购物', [q, p1], 9), mk('京东', 'jd.com', '购物', [q, p2], 12),
      mk('微信', 'weixin.qq.com', '社交', [p1, qq], 30), mk('支付宝', 'alipay.com', '支付金融', [p1], 30),
      mk('哔哩哔哩', 'bilibili.com', '娱乐', [p2], 40), mk('Steam', 'steampowered.com', '游戏', [q], 60, '令牌在主力手机上'),
      mk('Apple ID', 'apple.com', '工具', [g, p1, ap], 90), mk('Notion', 'notion.so', '工具', [g], 120),
      mk('网易云音乐', 'music.163.com', '娱乐', [p2], 150), mk('Spotify', 'spotify.com', '娱乐', [ap], 20),
    ],
  };
}
