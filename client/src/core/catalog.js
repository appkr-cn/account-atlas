// 平台目录 / 分类映射 / 去重：纯函数，输入输出可预测，便于单测
import { PRESETS, CATS, FALLBACK_CAT, LEGACY_CAT, COLORS, LOGIN } from './constants.js';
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
export function globalCat(a, catMap) {
  if (!catMap) return null;
  const c = catMap[platformKey(a?.name, a?.domain)];
  return CATS.includes(c) ? c : null;
}
export function finalCat(a, catMap) {
  const g = globalCat(a, catMap); if (g) return g;
  if (a?.catLocked && CATS.includes(a?.category)) return a.category;
  const n = String(a?.name || '').toLowerCase(), d = cleanDomain(a?.domain);
  const p = PRESETS.find(p => n === p[0].toLowerCase() || (d && (d === p[1] || d.endsWith('.' + p[1]))));
  if (p) return p[2];
  return CATS.includes(a?.category) ? a.category : (LEGACY_CAT[a?.category] || FALLBACK_CAT);
}
export function allPlatforms(state) {
  const map = new Map();
  PRESETS.forEach(p => {
    const k = presetKey(p), c = (state?.catMap && state.catMap[k]) || p[2];
    map.set(k, { key: k, name: p[0], domain: p[1], cat: CATS.includes(c) ? c : FALLBACK_CAT, count: 0, preset: true });
  });
  (state?.accounts || []).forEach(a => {
    const k = platformKey(a.name, a.domain), hit = map.get(k);
    if (hit) { hit.count++; return; }
    const c = (state?.catMap && state.catMap[k]) || finalCat(a, state?.catMap);
    map.set(k, { key: k, name: a.name, domain: a.domain || '', icon: a.icon, cat: CATS.includes(c) ? c : FALLBACK_CAT, count: 1, preset: false });
  });
  return [...map.values()];
}
export function migrateGlobalCats(state) {
  if (!state.catMap || typeof state.catMap !== 'object') state.catMap = {};
  let changed = false;
  (state.accounts || []).forEach(a => {
    const k = platformKey(a.name, a.domain);
    // 预设平台的 catLocked 只是「这一个站点」的分类覆盖，不能升级成全局分类，
    // 否则在网站页给某个站点换组会连带改掉同平台的所有账号。
    if (!a.catLocked || !CATS.includes(a.category) || k.startsWith('p:')) return;
    if (state.catMap[k] !== a.category) { state.catMap[k] = a.category; changed = true; }
  });
  return changed;
}
// 单个站点改分类时写入的数据补丁：与平台默认分类不同才加 catLocked，
// 这样预设平台也能单独归到别的组，且与「全局平台归类」互不干扰。
export function catPatch(name, domain, cat, catMap) {
  if (!CATS.includes(cat)) return { category: cat, catLocked: false };
  const base = finalCat({ name, domain, catLocked: false }, catMap);
  return cat === base ? { category: cat, catLocked: false } : { category: cat, catLocked: true };
}
export function migrateCats(list, catMap) {
  let n = 0;
  (list || []).forEach(a => { const c = finalCat(a, catMap); if (c && c !== a.category) { a.category = c; n++; } });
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
    seenNames.add(k); out.push([t[0], t[1] || '', finalCat({ name: t[0], domain: t[1], category: t[2] }, state?.catMap) || FALLBACK_CAT, '', customIcon({ icon: t[4] }) || '']);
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

// 示例数据（仅在服务可用且本机没有任何数据时生成；带 demo 标记，永不回写磁盘）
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
    { id: uid(), type: 'login', provider: 'apple', value: 'me@icloud.com', label: '', color: LOGIN.apple.color, notes: '', via: ids[1].id });
  const [g, p1, q, o, p2, wx, ap] = ids.map(i => i.id), now = Date.now();
  const mk = (name, domain, category, identityIds, ago, notes = '') => ({
    id: uid(), name, domain, category: finalCat({ name, domain, category }, catMap), identityIds, notes,
    createdAt: now - ago * DAY - Math.random() * 3e6,
  });
  return {
    demo: true, identities: ids, catMap: {},
    accounts: [
      mk('GitHub', 'github.com', '开发', [o, p1], 0, '已开两步验证'), mk('Claude', 'claude.ai', 'AI', [g], 0),
      mk('Cloudflare', 'cloudflare.com', '开发', [o], 1), mk('ChatGPT', 'chatgpt.com', 'AI', [g], 1),
      mk('小红书', 'xiaohongshu.com', '社交', [p2, wx], 3), mk('美团', 'meituan.com', '出行', [wx], 5),
      mk('拼多多', 'pinduoduo.com', '购物', [wx], 7), mk('Binance', 'binance.com', '加密', [o, p1], 3, '已完成 KYC'),
      mk('淘宝', 'taobao.com', '购物', [q, p1], 9), mk('京东', 'jd.com', '购物', [q, p2], 12),
      mk('微信', 'weixin.qq.com', '社交', [p1], 30), mk('支付宝', 'alipay.com', '支付金融', [p1], 30),
      mk('哔哩哔哩', 'bilibili.com', '娱乐', [p2], 40), mk('Steam', 'steampowered.com', '游戏', [q], 60, '令牌在主力手机上'),
      mk('Apple ID', 'apple.com', '工具', [g, p1], 90), mk('Notion', 'notion.so', '工具', [g], 120),
      mk('网易云音乐', 'music.163.com', '娱乐', [p2], 150), mk('Spotify', 'spotify.com', '娱乐', [ap], 20),
    ],
  };
}
