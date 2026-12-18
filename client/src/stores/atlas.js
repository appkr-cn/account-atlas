import { defineStore } from 'pinia';
import { KEY, uid } from '../core/utils.js';
import { DISK } from '../core/api.js';
import { ALL_CATS, CAT_META, FALLBACK_CAT, KINDS } from '../core/constants.js';
import {
  finalCat, allPlatforms, migrateGlobalCats, migrateCats,
  clashAccount, myApps, rememberApp, forgetApp, demo,
  autoFix24, dupCount24, mergeDups24, bindsOf, bindIds, setBinds,
} from '../core/catalog.js';
import { syncPicStore } from '../core/backgrounds.js';
import { BackupCrypto, isEnvelope } from '../core/backup.js';

const strip = o => { const { updatedAt, ...r } = o; return JSON.stringify(r); };
const DEFAULT_CATS = [...ALL_CATS];
const cleanCats = d => {
  const list = Array.isArray(d?.cats) ? d.cats.filter(x => typeof x === 'string' && x.trim()).map(x => x.trim()) : [];
  if (!list.length) return [...DEFAULT_CATS];
  const uniq = [...new Set(list)];
  if (!uniq.includes(FALLBACK_CAT)) uniq.push(FALLBACK_CAT);
  // 兼容旧数据/异常数据：分类列表只剩「其他」、没有自定义颜色，也没有大量平台被明确迁移到「其他」时，
  // 视为旧版初始化把分类字段写丢导致的误回退，自动恢复默认分类；用户主动删到只剩「其他」则保留。
  const cm = d?.catMap && typeof d.catMap === 'object' ? d.catMap : {};
  const colors = d?.catColors && typeof d.catColors === 'object' ? d.catColors : {};
  const movedToOther = Object.values(cm).filter(v => v === FALLBACK_CAT).length;
  if (uniq.length === 1 && uniq[0] === FALLBACK_CAT && !Object.keys(colors).length && movedToOther < 50) return [...DEFAULT_CATS];
  return uniq;
};
const dataOnly = d => ({
  demo: false,
  identities: d.identities || [], accounts: d.accounts || [],
  catMap: d.catMap || {}, cats: cleanCats(d), catColors: d.catColors && typeof d.catColors === 'object' ? { ...d.catColors } : {},
  deleted: d.deleted || {},
  localAt: d.localAt || 0, savedAt: d.savedAt || 0,
});
let seen = new Map();
const remember = s => {
  seen = new Map();
  for (const k of ['identities', 'accounts']) for (const x of s[k] || []) seen.set(x.id, strip(x));
};
// 2.5：旧版顶层 demo:true 或 atlas.demoIds 列表 → 逐项 demo:true 标记
const LEGACY_DEMO_IDS = 'atlas.demoIds';
const adoptLegacyDemo = d => {
  if (!d) return false;
  let changed = 'demo' in d;
  try {
    const list = new Set(JSON.parse(localStorage.getItem(LEGACY_DEMO_IDS) || '[]'));
    for (const x of [...(d.identities || []), ...(d.accounts || [])]) if ((d.demo === true || list.has(x.id)) && x.demo !== true) { x.demo = true; changed = true; }
    if (list.size) localStorage.removeItem(LEGACY_DEMO_IDS);
  } catch {}
  delete d.demo;
  return changed;
};

const RESTORE = 'atlas.v1.restore';
export const RESTORE_TITLE = { demo: '恢复导入示例前的数据', import: '恢复导入备份前的数据', wipe: '恢复清空前的数据', restore: '撤回刚才的恢复' };
function readRestore() {
  try { const r = JSON.parse(localStorage.getItem(RESTORE)); return r && r.data && Array.isArray(r.data.identities) ? r : null; } catch { return null; }
}
const initialMask = () => {
  const m = localStorage.getItem('atlas.mask');
  if (m !== null) return m !== '0';
  const legacy = localStorage.getItem('atlas.privacy');
  return legacy === null ? true : legacy === '1';
};

export const useAtlas = defineStore('atlas', {
  state: () => ({
    // ---- 持久化数据（与 atlas-data.json 契约一致；示例数据以逐项 demo:true 标记）----
    demo: false,
    identities: [], accounts: [], catMap: {}, cats: [...DEFAULT_CATS], catColors: {}, deleted: {}, localAt: 0, savedAt: 0,
    // ---- 界面状态（不落盘）----
    ui: {
      tab: 'home', cat: '全部',
      homeFilter: null,
      idEdit: false,
      // 2.5 二级隐私：privacy = 默认隐藏账号值（mask）；hideNames = 隐藏用户名与标签；revealed = 当前临时显示的身份 id
      privacy: initialMask(),
      hideNames: localStorage.getItem('atlas.hideNames') === '1',
      revealed: [],
      kind: KINDS.includes(localStorage.getItem('atlas.kind')) ? localStorage.getItem('atlas.kind') : 'email',
      active: 0,
      theme: localStorage.getItem('atlas.theme') === 'light' ? 'light' : 'dark',
    },
    sheet: null,          // { type, payload }
    toast: null,          // { msg, action:{label,fn}, long, ms, id }
    ready: false,
    undoStack: [],
    restore: null,        // { why, at } 恢复点摘要（数据本体在 localStorage）
    pendingDup: 0,        // 2.4 启动时发现的重复身份数量，待询问是否合并
    touring: false,       // 操作演示沙箱态：不写盘、不触发同步
  }),

  getters: {
    idById: s => id => s.identities.find(i => i.id === id),
    accById: s => id => s.accounts.find(a => a.id === id),
    accountsOf: s => id => s.accounts.filter(a => (a.identityIds || []).includes(id)).sort((a, b) => String(a.name).localeCompare(String(b.name), 'zh-CN')),
    catNames: s => cleanCats(s),
    catMeta: s => c => {
      const col = (s.catColors || {})[c];
      return { c: col || CAT_META[c]?.c || '#8e8e93', i: CAT_META[c]?.i || CAT_META[FALLBACK_CAT].i };
    },
    platforms: s => allPlatforms({ accounts: s.accounts, catMap: s.catMap, cats: cleanCats(s) }, cleanCats(s)),
    sortedAccounts: s => s.accounts.slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'zh-CN')),
    kindDeck: s => s.identities.filter(i => i.type === s.ui.kind),
    current: s => s.identities.filter(i => i.type === s.ui.kind)[s.ui.active] || null,
    siteCats: s => {
      const cats = cleanCats(s);
      const have = new Set(s.accounts.map(a => finalCat(a, s.catMap, cats)));
      return cats.filter(c => have.has(c));
    },
    myApps() { return myApps({ accounts: this.accounts, catMap: this.catMap, cats: cleanCats(this.$state) }); },
    hasDemo: s => [...s.identities, ...s.accounts].some(x => x.demo === true),
    hasReal: s => [...s.identities, ...s.accounts].some(x => x.demo !== true),
    demoIdSet: s => new Set([...s.identities, ...s.accounts].filter(x => x.demo === true).map(x => x.id)),
    bindsOf: s => i => bindsOf(i, s.identities),
    boundTo: s => id => s.identities.filter(i => i.type === 'login' && bindsOf(i, s.identities).some(v => v.id === id)),
    isRevealed: s => id => s.ui.revealed.includes(id),
  },

  actions: {
    snapshot() {
      return JSON.parse(JSON.stringify(dataOnly(this.$state)));
    },

    // ---------- 启动与合并 ----------
    async boot() {
      let local = null;
      try { local = JSON.parse(localStorage.getItem(KEY)); } catch {}
      adoptLegacyDemo(local);
      const disk = await DISK.load();
      if (disk) adoptLegacyDemo(disk);
      let loaded = false;
      if (disk) {
        const localAt = local?.localAt || 0, diskAt = disk.localAt || disk.savedAt || 0;
        if (local && localAt > diskAt && (local.identities?.length || local.accounts?.length)) {
          this.$patch(dataOnly(local)); DISK.save(this.snapshot());
        } else {
          this.$patch(dataOnly(disk));
          try { localStorage.setItem(KEY, JSON.stringify(this.snapshot())); } catch {}
        }
        loaded = true;
      } else if (local && (local.identities?.length || local.accounts?.length)) {
        this.$patch(dataOnly(local)); DISK.save(this.snapshot());
        loaded = true;
      }
      if (!loaded || (!this.identities.length && !this.accounts.length)) {
        if (DISK.ok) {
          const d = demo(this.catMap);
          this.identities = d.identities; this.accounts = d.accounts; this.demo = false;
          this.save();
          setTimeout(() => this.showToast('这是示例数据', { label: '清除示例', fn: () => this.clearDemo() }), 1400);
        } else {
          this.identities = []; this.accounts = []; this.demo = false;
        }
      }
      // 先把载入的数据记为基线，后续迁移保存时只给真正变化的条目打新时间戳
      remember(this.$state);
      // 2.4 身份模型迁移：Apple login 卡 → 邮箱 / 手机号 + apple:true；保留一份迁移前数据
      if (this.identities.some(i => i.type === 'login' && i.provider === 'apple') || dupCount24(this.$state)) {
        if (!localStorage.getItem('atlas.v1.pre24')) {
          try { localStorage.setItem('atlas.v1.pre24', JSON.stringify(this.snapshot())); } catch {}
        }
      }
      if (autoFix24(this.$state)) this.save();
      const migrated = migrateGlobalCats(this.$state, cleanCats(this.$state)) || migrateCats(this.accounts, this.catMap, cleanCats(this.$state));
      if (migrated) { try { localStorage.setItem(KEY, JSON.stringify(this.snapshot())); } catch {} DISK.save(this.snapshot()); }
      if (!this.identities.some(i => i.type === this.ui.kind)) {
        const t = this.identities.find(i => KINDS.includes(i.type));
        if (t) this.ui.kind = t.type;
      }
      this.refreshRestore();
      this.pendingDup = (this.hasReal && localStorage.getItem('atlas.merge24') !== 'no') ? dupCount24(this.$state) : 0;
      remember(this.$state);
      this.ready = true;
      syncPicStore(this.identities);
    },

    async reconcileWithDisk() {
      const disk = await DISK.load();
      if (!disk) return;
      adoptLegacyDemo(disk);
      const localAt = this.localAt || 0, diskAt = disk.localAt || disk.savedAt || 0;
      if (localAt > diskAt && (this.identities.length || this.accounts.length)) DISK.save(this.snapshot());
      else {
        this.$patch(dataOnly(disk));
        try { localStorage.setItem(KEY, JSON.stringify(this.snapshot())); } catch {}
        autoFix24(this.$state);
        const migrated = migrateGlobalCats(this.$state, cleanCats(this.$state)) || migrateCats(this.accounts, this.catMap, cleanCats(this.$state));
        if (migrated) DISK.save(this.snapshot());
      }
      remember(this.$state);
    },

    // ---------- 持久化 ----------
    save() {
      if (this.touring) return;
      const now = Date.now();
      this.deleted = this.deleted || {};
      this.localAt = now;
      const live = new Set();
      for (const k of ['identities', 'accounts']) for (const x of this[k]) {
        live.add(x.id);
        if (seen.get(x.id) !== strip(x) || !x.updatedAt) x.updatedAt = now;
        delete this.deleted[x.id];
      }
      for (const id of seen.keys()) if (!live.has(id)) this.deleted[id] = now;
      // 卡片背景图只把本机图片落进 localStorage，并在保存时清理不再引用的旧图
      syncPicStore(this.identities);
      remember(this.$state);
      try { localStorage.setItem(KEY, JSON.stringify(this.snapshot())); } catch {}
      DISK.save(this.snapshot());
    },
    snap() {
      this.undoStack.push(this.snapshot());
      if (this.undoStack.length > 20) this.undoStack.shift();
    },
    undo() {
      const prev = this.undoStack.pop();
      if (!prev) return false;
      this.$patch(dataOnly(prev));
      remember(this.$state);
      this.save();
      return true;
    },

    // ---------- UI 基础 ----------
    showToast(msg, action = null, opt = {}) {
      this.toast = { msg, action, long: !!opt.long, ms: opt.ms || (action ? 4500 : 2200), id: Date.now() + Math.random() };
    },
    undoToast(msg) { this.showToast(msg, { label: '撤销', fn: () => this.undo() }); },
    openSheet(type, payload = {}) { this.sheet = { type, payload }; },
    closeSheet() { this.sheet = null; },
    setTab(tab) {
      this.ui.tab = tab;
      if (tab === 'home') this.ui.homeFilter = null;
    },
    setCat(c) { this.ui.cat = c; },
    setKind(k) {
      this.ui.kind = k; localStorage.setItem('atlas.kind', k);
      this.ui.active = 0;
      this.ui.homeFilter = null;
    },
    setActive(n) {
      this.ui.active = n;
      const cur = this.identities.filter(i => i.type === this.ui.kind)[n];
      this.ui.homeFilter = cur ? cur.id : null;
    },
    // 默认隐藏账号（mask）
    setPrivacy(v) {
      this.ui.privacy = v;
      localStorage.setItem('atlas.mask', v ? '1' : '0');
      localStorage.setItem('atlas.privacy', v ? '1' : '0');
      if (!v) this.ui.revealed = [];
    },
    setMask(v) { this.setPrivacy(v); },
    setHideNames(v) {
      this.ui.hideNames = v;
      localStorage.setItem('atlas.hideNames', v ? '1' : '0');
    },
    toggleReveal(id) {
      const k = this.ui.revealed.indexOf(id);
      if (k >= 0) this.ui.revealed.splice(k, 1); else this.ui.revealed.push(id);
    },
    clearRevealed() { if (this.ui.revealed.length) this.ui.revealed = []; },
    setTheme(t) {
      this.ui.theme = t;
      localStorage.setItem('atlas.theme', t);
      document.documentElement.dataset.theme = t;
      const meta = document.querySelector('meta[name="theme-color"]');
      const bar = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
      if (meta) meta.content = t === 'light' ? '#f2f2f7' : '#000000';
      if (bar) bar.content = t === 'light' ? 'default' : 'black-translucent';
    },

    // 复制敏感内容：60 秒后自动清空剪贴板
    async copySecret(text, label = '内容') {
      try {
        await navigator.clipboard.writeText(String(text));
        this.showToast(`已复制${label} · 60 秒后自动清除剪贴板`);
        setTimeout(() => { navigator.clipboard.writeText('').catch(() => {}); }, 60000);
        return true;
      } catch {
        this.showToast('复制失败，请手动选择文本');
        return false;
      }
    },

    // ---------- 身份 ----------
    addIdentity(data) {
      const id = uid();
      this.identities.push({ id, ...data });
      this.save();
      return id;
    },
    updIdentity(id, data) {
      const i = this.idById(id); if (!i) return;
      Object.assign(i, data);
      for (const k of ['esim', 'apple', 'provider', 'pic', 'bg', 'via', 'vias']) if (!(k in data)) delete i[k];
      delete i.demo; // 编辑过的示例卡归用户所有
      this.save();
    },
    delIdentity(id) {
      this.snap();
      this.identities = this.identities.filter(i => i.id !== id);
      if (this.ui.homeFilter === id) this.ui.homeFilter = null;
      this.accounts.forEach(a => { a.identityIds = (a.identityIds || []).filter(x => x !== id); });
      this.identities.forEach(i => {
        if (i.type !== 'login') return;
        const b = bindIds(i);
        if (b.includes(id)) setBinds(i, b.filter(x => x !== id));
      });
      this.save();
      this.closeSheet();
      this.undoToast('已删除这个身份');
    },
    togglePinApp(identityId, accountId) {
      const i = this.idById(identityId); if (!i) return;
      const list = Array.isArray(i.pinnedApps) ? i.pinnedApps : [];
      i.pinnedApps = list.includes(accountId) ? list.filter(x => x !== accountId) : [...list, accountId];
      if (!i.pinnedApps.length) delete i.pinnedApps;
      this.save();
    },

    // ---------- 网站 / App ----------
    addAccount(data) {
      const clash = clashAccount(data.name, data.identityIds, null, this.accounts);
      if (clash) return { clash };
      const id = uid();
      rememberApp(data.name, data.domain, data.category, data.icon);
      const rec = { id, createdAt: Date.now(), ...data };
      if (!rec.catLocked) delete rec.catLocked;
      this.accounts.push(rec);
      this.save();
      return { id };
    },
    updAccount(id, data) {
      const a = this.accById(id); if (!a) return { error: 1 };
      const clash = clashAccount(data.name, data.identityIds, id, this.accounts);
      if (clash) return { clash };
      rememberApp(data.name, data.domain, data.category, data.icon, a.name.toLowerCase() !== String(data.name).toLowerCase());
      Object.assign(a, data);
      if (!data.icon) delete a.icon;
      if (!a.catLocked) delete a.catLocked;
      this.save();
      return { id };
    },
    delAccount(id) {
      const a = this.accById(id); if (!a) return;
      this.snap();
      forgetApp(a.name);
      this.accounts = this.accounts.filter(x => x.id !== id);
      this.identities.forEach(i => {
        if (!Array.isArray(i.pinnedApps) || !i.pinnedApps.includes(id)) return;
        i.pinnedApps = i.pinnedApps.filter(x => x !== id);
        if (!i.pinnedApps.length) delete i.pinnedApps;
      });
      this.save();
      this.closeSheet();
      this.undoToast(`已删除 ${a.name}`);
    },

    // ---------- 恢复点（载入示例 / 导入 / 清空 / 恢复 之前保存）----------
    refreshRestore() {
      const r = readRestore();
      this.restore = r ? { why: r.why, at: r.at } : null;
    },
    saveRestorePoint(why) {
      if (this.touring || (!this.identities.length && !this.accounts.length)) return true;
      try {
        localStorage.setItem(RESTORE, JSON.stringify({
          why, at: Date.now(),
          data: dataOnly({ identities: this.identities, accounts: this.accounts, catMap: this.catMap, cats: this.cats, catColors: this.catColors }),
        }));
        this.refreshRestore();
        return true;
      } catch { return false; }
    },
    restoreData() {
      const r = readRestore(); if (!r) return;
      const keep = dataOnly({ identities: this.identities, accounts: this.accounts, catMap: this.catMap, cats: this.cats, catColors: this.catColors });
      this.snap();
      this.$patch(dataOnly(r.data));
      autoFix24(this.$state);
      try {
        localStorage.setItem(RESTORE, JSON.stringify({ why: 'restore', at: Date.now(), data: keep }));
      } catch {}
      this.refreshRestore();
      remember(this.$state);
      this.save();
      if (!this.identities.some(i => i.type === this.ui.kind)) { const t = this.identities.find(i => KINDS.includes(i.type)); if (t) this.ui.kind = t.type; }
      this.undoToast(`已恢复 ${this.identities.length} 个身份和 ${this.accounts.length} 个网站`);
    },

    // ---------- 重复身份合并（2.4）----------
    mergeDuplicates() {
      this.snap();
      const k = mergeDups24(this.$state);
      localStorage.setItem('atlas.merge24', 'yes');
      this.pendingDup = 0;
      remember(this.$state);
      this.save();
      if (!this.identities.some(i => i.type === this.ui.kind)) { const t = this.identities.find(i => KINDS.includes(i.type)); if (t) this.ui.kind = t.type; }
      this.closeSheet();
      this.undoToast(`已合并 ${k} 个重复的身份`);
    },
    skipMerge24() {
      localStorage.setItem('atlas.merge24', 'no');
      this.pendingDup = 0;
      this.closeSheet();
    },

    // ---------- 数据管理 ----------
    downloadText(text, name, mime = 'application/json') {
      const blob = new Blob([text], { type: mime });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    },
    async exportBackup(password = '') {
      const text = JSON.stringify({
        app: 'atlas', version: 2, exportedAt: new Date().toISOString(),
        identities: this.identities, accounts: this.accounts, catMap: this.catMap || {},
        cats: cleanCats(this.$state), catColors: this.catColors || {},
      }, null, 2);
      const date = new Date().toISOString().slice(0, 10);
      if (password) {
        const sealed = await BackupCrypto.seal(text, password);
        this.downloadText(sealed, `账号备份-${date}-加密.json`);
        this.showToast('已导出加密备份');
      } else {
        this.downloadText(text, `账号备份-${date}.json`);
        this.showToast('备份已导出（未加密）');
      }
    },
    // 旧接口保留：明文导出
    exportData() { return this.exportBackup(''); },
    async importData(file) {
      let text;
      try { text = await file.text(); } catch { this.showToast('读取文件失败'); return; }
      let d;
      try { d = JSON.parse(text); } catch { this.showToast('这不是 Atlas 的备份文件'); return; }
      if (isEnvelope(d)) { this.openSheet('importPass', { env: d }); return; }
      this.offerImport(d);
    },
    offerImport(d) {
      if (!d || !Array.isArray(d.identities) || !Array.isArray(d.accounts)) { this.showToast('这不是 Atlas 的备份文件'); return; }
      if (this.identities.length || this.accounts.length) {
        this.openSheet('confirm', {
          title: '导入备份？',
          message: `将用备份里的 ${d.identities.length} 个身份和 ${d.accounts.length} 个网站覆盖当前数据，导入前会自动保存一份恢复点。`,
          ok: '导入',
          fn: () => this.applyImport(d),
        });
      } else this.applyImport(d);
    },
    applyImport(d) {
      this.saveRestorePoint('import');
      this.snap();
      const catMap = d.catMap && typeof d.catMap === 'object' ? d.catMap : this.catMap;
      this.$patch({
        demo: false,
        identities: JSON.parse(JSON.stringify(d.identities)),
        accounts: JSON.parse(JSON.stringify(d.accounts)),
        catMap: JSON.parse(JSON.stringify(catMap)),
        cats: cleanCats(d),
        catColors: d.catColors && typeof d.catColors === 'object' ? JSON.parse(JSON.stringify(d.catColors)) : {},
        deleted: {}, localAt: 0, savedAt: 0,
      });
      autoFix24(this.$state);
      migrateGlobalCats(this.$state, cleanCats(this.$state));
      migrateCats(this.accounts, this.catMap, cleanCats(this.$state));
      remember(this.$state);
      this.save();
      this.ui.active = 0;
      if (!this.identities.some(i => i.type === this.ui.kind)) { const t = this.identities.find(i => KINDS.includes(i.type)); if (t) this.ui.kind = t.type; }
      this.closeSheet();
      this.undoToast(`已导入 ${this.identities.length} 个身份和 ${this.accounts.length} 个网站`);
    },
    wipe() {
      this.saveRestorePoint('wipe');
      this.snap();
      this.ui.revealed = [];
      this.$patch({ demo: false, identities: [], accounts: [], catMap: {}, cats: [...DEFAULT_CATS], catColors: {}, deleted: {}, localAt: 0, savedAt: 0 });
      remember(this.$state);
      this.save();
      this.undoToast('已清空全部数据');
    },
    loadDemo() {
      if (this.hasReal) { this.showToast('已有自己的数据，不能载入示例'); return; }
      if (localStorage.getItem('atlas.sync')) { this.showToast('开着同步时不能载入示例'); return; }
      this.saveRestorePoint('demo');
      this.snap();
      const d = demo(this.catMap), have = new Set([...this.identities, ...this.accounts].map(x => x.id));
      this.identities.push(...d.identities.filter(x => !have.has(x.id)).map(x => ({ ...x, demo: true })));
      this.accounts.push(...d.accounts.filter(x => !have.has(x.id)).map(x => ({ ...x, demo: true })));
      remember(this.$state);
      this.save();
      this.setKind('email');
      this.undoToast('已载入示例，可在右上角「更多」里清除示例数据');
    },
    clearDemo() {
      const d = this.demoIdSet;
      if (!d.size) return;
      this.snap();
      this.identities = this.identities.filter(i => !d.has(i.id))
        .map(i => bindIds(i).some(x => d.has(x)) ? setBinds(i, bindIds(i).filter(x => !d.has(x))) : i);
      this.accounts = this.accounts.filter(a => !d.has(a.id))
        .map(a => (a.identityIds || []).some(x => d.has(x)) ? { ...a, identityIds: a.identityIds.filter(x => !d.has(x)) } : a);
      remember(this.$state);
      this.save();
      if (!this.identities.some(i => i.type === this.ui.kind)) {
        const t = this.identities.find(i => KINDS.includes(i.type));
        this.ui.kind = t ? t.type : this.ui.kind;
        this.ui.active = 0;
      }
      this.undoToast('已清除示例数据');
    },

    // ---------- 网站分类（全局平台分类映射 + 可增删分类）----------
    setPlatformCat(key, cat) {
      if (!key || !cleanCats(this.$state).includes(cat)) return;
      this.catMap = { ...this.catMap, [key]: cat };
      this.save();
    },
    addCategory(raw) {
      const name = String(raw || '').trim();
      if (!name) return { error: 'empty' };
      if (name.length > 8) return { error: 'long' };
      if (cleanCats(this.$state).includes(name)) return { error: 'dup' };
      this.snap();
      const palette = ['#ff453a', '#ff9f0a', '#30d158', '#0a84ff', '#bf5af2', '#64d2ff', '#ff375f', '#5e5ce6', '#00c7be', '#ffd60a', '#40cbe0', '#8e8e93'];
      const used = new Set(Object.values(this.catColors || {}));
      const color = palette.find(c => !used.has(c)) || palette[(cleanCats(this.$state).length) % palette.length];
      this.cats = [...cleanCats(this.$state), name];
      this.catColors = { ...(this.catColors || {}), [name]: color };
      this.save();
      return { ok: true, name };
    },
    delCategory(name) {
      if (!name || name === FALLBACK_CAT) return { error: 'fallback' };
      if (!cleanCats(this.$state).includes(name)) return { error: 'missing' };
      this.snap();
      const plats = allPlatforms({ accounts: this.accounts, catMap: this.catMap }, cleanCats(this.$state));
      const moved = plats.filter(p => p.cat === name).length;
      const nextMap = { ...this.catMap };
      plats.forEach(p => { if (p.cat === name) nextMap[p.key] = FALLBACK_CAT; });
      this.catMap = nextMap;
      this.cats = cleanCats(this.$state).filter(c => c !== name);
      if (this.catColors) { const cc = { ...this.catColors }; delete cc[name]; this.catColors = cc; }
      if (this.ui.cat === name) this.ui.cat = '全部';
      this.save();
      return { ok: true, moved };
    },
    resetCatMap() {
      this.catMap = {};
      this.cats = [...DEFAULT_CATS];
      this.catColors = {};
      this.save();
    },

    // 加密同步合并后的整体写入（保留条目的 updatedAt / 墓碑，不再重新打时间戳）
    applySync(d) {
      if (this.touring) return;
      this.demo = false;
      this.identities = d.identities || [];
      this.accounts = d.accounts || [];
      this.deleted = d.deleted || {};
      this.catMap = d.catMap || {};
      this.cats = cleanCats(d);
      this.catColors = d.catColors && typeof d.catColors === 'object' ? { ...d.catColors } : {};
      autoFix24(this.$state);
      this.localAt = Date.now();
      syncPicStore(this.identities);
      remember(this.$state);
      try { localStorage.setItem(KEY, JSON.stringify(this.snapshot())); } catch {}
      DISK.save(this.snapshot());
    },
  },
});