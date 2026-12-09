import { defineStore } from 'pinia';
import { KEY, uid, esc, cleanDomain } from '../core/utils.js';
import { DISK } from '../core/api.js';
import { ALL_CATS, KINDS } from '../core/constants.js';
import {
  platformKey, finalCat, allPlatforms, migrateGlobalCats, migrateCats,
  clashAccount, myApps, rememberApp, forgetApp, demo,
} from '../core/catalog.js';

const strip = o => { const { updatedAt, ...r } = o; return JSON.stringify(r); };
const dataOnly = d => ({
  demo: !!d.demo,
  identities: d.identities || [], accounts: d.accounts || [],
  catMap: d.catMap || {}, deleted: d.deleted || {},
  localAt: d.localAt || 0, savedAt: d.savedAt || 0,
});
let seen = new Map();
const remember = s => {
  seen = new Map();
  for (const k of ['identities', 'accounts']) for (const x of s[k] || []) seen.set(x.id, strip(x));
};

export const useAtlas = defineStore('atlas', {
  state: () => ({
    // ---- 持久化数据（与 atlas-data.json 契约一致）----
    demo: false,
    identities: [], accounts: [], catMap: {}, deleted: {}, localAt: 0, savedAt: 0,
    // ---- 界面状态（不落盘）----
    ui: {
      tab: 'home', cat: '全部',
      // 「网站与 App」页的编辑态：只有开启后才能删除；分类已锁死，不提供改分类入口
      siteEdit: false,
      // 「身份详情」页的编辑态：控制该身份下网站列表的删除按钮
      idEdit: false,
      privacy: localStorage.getItem('atlas.privacy') === '1',
      kind: KINDS.includes(localStorage.getItem('atlas.kind')) ? localStorage.getItem('atlas.kind') : 'email',
      active: 0,
      theme: localStorage.getItem('atlas.theme') === 'light' ? 'light' : 'dark',
    },
    sheet: null,          // { type, payload }
    toast: null,          // { msg, action:{label,fn}, long, ms, id }
    svc: { running: false },
    lanIp: '',
    ready: false,
    undoStack: [],
  }),

  getters: {
    idById: s => id => s.identities.find(i => i.id === id),
    accById: s => id => s.accounts.find(a => a.id === id),
    accountsOf: s => id => s.accounts.filter(a => (a.identityIds || []).includes(id)).sort((a, b) => String(a.name).localeCompare(String(b.name), 'zh-CN')),
    platforms: s => allPlatforms({ accounts: s.accounts, catMap: s.catMap }),
    sortedAccounts: s => s.accounts.slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'zh-CN')),
    kindDeck: s => s.identities.filter(i => i.type === s.ui.kind),
    current: s => s.identities.filter(i => i.type === s.ui.kind)[s.ui.active] || null,
    // 实际出现过的分类，按分类表顺序排列；「其他」仅在有未归类账号时才出现
    siteCats: s => {
      const have = new Set(s.accounts.map(a => finalCat(a, s.catMap)));
      return ALL_CATS.filter(c => have.has(c));
    },
    myApps() { return myApps({ accounts: this.accounts, catMap: this.catMap }); },
  },

  actions: {
    snapshot() {
      return JSON.parse(JSON.stringify(dataOnly(this.$state)));
    },

    // ---------- 启动与合并 ----------
    async boot() {
      let local = null;
      try { local = JSON.parse(localStorage.getItem(KEY)); } catch {}
      const disk = await DISK.load();
      let loaded = false;
      if (disk) {
        const localAt = local?.localAt || 0, diskAt = disk.localAt || disk.savedAt || 0;
        if (!local?.demo && localAt > diskAt && (local.identities?.length || local.accounts?.length)) {
          this.$patch(dataOnly(local)); DISK.save(this.snapshot()); // 浏览器较新：写回磁盘
        } else {
          this.$patch(dataOnly(disk));                              // 磁盘较新：以磁盘为准
          try { localStorage.setItem(KEY, JSON.stringify(dataOnly(disk))); } catch {}
        }
        loaded = true;
      } else if (local && (local.identities?.length || local.accounts?.length)) {
        this.$patch(dataOnly(local)); DISK.save(this.snapshot());
        loaded = true;
      }
      if (!loaded || (!this.identities.length && !this.accounts.length)) {
        if (DISK.ok) {
          this.$patch(demo(this.catMap)); this.save();
          setTimeout(() => this.showToast('这是示例数据', { label: '清空', fn: () => this.wipe() }), 1400);
        } else {
          this.identities = []; this.accounts = []; this.demo = false;
        }
      }
      const migrated = migrateGlobalCats(this.$state) || migrateCats(this.accounts, this.catMap);
      if (migrated) { try { localStorage.setItem(KEY, JSON.stringify(this.snapshot())); } catch {} DISK.save(this.snapshot()); }
      if (!this.identities.some(i => i.type === this.ui.kind)) {
        const t = this.identities.find(i => KINDS.includes(i.type));
        if (t) this.ui.kind = t.type;
      }
      remember(this.$state);
      this.ready = true;
    },

    // 数据重连时的合并（与 boot 同规则）
    async reconcileWithDisk() {
      const disk = await DISK.load();
      if (!disk) return;
      const localAt = this.localAt || 0, diskAt = disk.localAt || disk.savedAt || 0;
      if (!this.demo && localAt > diskAt && (this.identities.length || this.accounts.length)) DISK.save(this.snapshot());
      else {
        this.$patch(dataOnly(disk));
        try { localStorage.setItem(KEY, JSON.stringify(dataOnly(disk))); } catch {}
        const migrated = migrateGlobalCats(this.$state) || migrateCats(this.accounts, this.catMap);
        if (migrated) DISK.save(this.snapshot());
      }
      remember(this.$state);
    },

    // ---------- 持久化 ----------
    save() {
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
    setTab(tab) { this.ui.tab = tab; },
    setCat(c) { this.ui.cat = c; },
    setKind(k) {
      this.ui.kind = k; localStorage.setItem('atlas.kind', k);
      this.ui.active = 0;
    },
    setActive(n) { this.ui.active = n; },
    setPrivacy(v) {
      this.ui.privacy = v;
      localStorage.setItem('atlas.privacy', v ? '1' : '0');
    },
    setTheme(t) {
      this.ui.theme = t;
      localStorage.setItem('atlas.theme', t);
      document.documentElement.dataset.theme = t;
      const meta = document.querySelector('meta[name="theme-color"]');
      const bar = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
      if (meta) meta.content = t === 'light' ? '#f2f2f7' : '#000000';
      if (bar) bar.content = t === 'light' ? 'default' : 'black-translucent';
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
      Object.assign(i, data); this.save();
    },
    delIdentity(id) {
      this.snap();
      this.identities = this.identities.filter(i => i.id !== id);
      this.accounts.forEach(a => { a.identityIds = (a.identityIds || []).filter(x => x !== id); });
      this.save();
      this.closeSheet();
      this.undoToast('已删除这个身份');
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
      this.save();
      this.closeSheet();
      this.undoToast(`已删除 ${a.name}`);
    },

    // 分类已锁死：不再提供单站改分类 / 全局平台改分类的入口。
    // 历史数据里的 catMap / catLocked 仍由 finalCat() 读取，保证既有分类不跳变。

    // ---------- 数据管理 ----------
    exportData() {
      const text = JSON.stringify({
        app: 'atlas', version: 2, exportedAt: new Date().toISOString(),
        identities: this.identities, accounts: this.accounts, catMap: this.catMap || {},
      }, null, 2);
      const blob = new Blob([text], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `账号备份-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
      this.showToast('备份已导出');
    },
    importData(file) {
      const r = new FileReader();
      r.onload = () => {
        try {
          const d = JSON.parse(r.result);
          if (!Array.isArray(d.identities) || !Array.isArray(d.accounts)) throw 0;
          this.snap();
          this.$patch({ ...dataOnly(d), demo: false });
          migrateGlobalCats(this.$state);
          migrateCats(this.accounts, this.catMap);
          remember(this.$state);
          this.save();
          this.ui.active = 0;
          this.undoToast(`已导入 ${d.identities.length} 个身份和 ${d.accounts.length} 个网站`);
        } catch { this.showToast('这不是 Atlas 的备份文件'); }
      };
      r.readAsText(file);
    },
    wipe() {
      this.snap();
      this.$patch({ demo: false, identities: [], accounts: [], catMap: {}, deleted: {}, localAt: 0, savedAt: 0 });
      remember(this.$state);
      this.save();
      this.undoToast('已清空全部数据');
    },
    loadDemo() {
      this.snap();
      this.$patch(demo({}));
      remember(this.$state);
      this.save();
      this.undoToast('已载入示例数据');
    },
  },
});
