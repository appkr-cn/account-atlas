<script setup>
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue';
import { useAtlas } from './stores/atlas.js';
import { runAction } from './core/actions.js';
import { display, esc } from './core/utils.js';
import { ICON } from './core/constants.js';
import HomeView from './views/HomeView.vue';
import SitesView from './views/SitesView.vue';
import GraphView from './views/GraphView.vue';
import SettingsView from './views/SettingsView.vue';
import SheetHost from './components/SheetHost.vue';
import Toast from './components/Toast.vue';

const store = useAtlas();
const TABS = ['home', 'sites', 'graph', 'settings'];
const titles = { home: '账号', sites: '网站与 App', graph: '关系图', settings: '设置' };
const tabIndex = computed(() => TABS.indexOf(store.ui.tab));
const title = computed(() => titles[store.ui.tab]);
const menuOpen = ref(false);
const showSpot = ref(false);
const q = ref('');
const fileEl = ref(null);
const glowColor = computed(() => store.current?.color || '#3a3a3c');

const spotResults = computed(() => {
  const v = q.value.trim().toLowerCase();
  if (!v) return [];
  const ids = store.identities.filter(i => (i.label || i.value || '').toLowerCase().includes(v) || String(i.value).toLowerCase().includes(v))
    .map(i => ({ kind: 'identity', id: i.id, label: i.label || display(i, store.ui.privacy), sub: i.type === 'phone' ? '手机号' : i.type === 'login' ? '登录账号' : '邮箱' }));
  const accs = store.accounts.filter(a => a.name.toLowerCase().includes(v) || (a.domain || '').includes(v))
    .map(a => ({ kind: 'account', id: a.id, label: a.name, sub: a.domain || a.category }));
  return [...ids, ...accs].slice(0, 24);
});

function act(a) { menuOpen.value = false; runAction(a, store, fileEl.value); }
function onFile(e) {
  const f = e.target.files?.[0];
  if (f) store.importData(f);
  e.target.value = '';
}
function add() {
  if (store.identities.length) store.openSheet('accountForm', {});
  else store.openSheet('identityForm', {});
}
function openSpot() { showSpot.value = true; q.value = ''; }
function openResult(r) { showSpot.value = false; store.openSheet(r.kind, { id: r.id }); }

// 点菜单与顶部按钮区之外任意处、或按 Esc，关闭「更多」下拉菜单
function onDocPointerDown(e) {
  if (!menuOpen.value) return;
  if (e.target.closest?.('.top-actions, #menu')) return;
  menuOpen.value = false;
}
function onDocKey(e) {
  if (e.key === 'Escape' && menuOpen.value) menuOpen.value = false;
}

onMounted(async () => {
  document.addEventListener('pointerdown', onDocPointerDown, true);
  document.addEventListener('keydown', onDocKey);
  store.setTheme(store.ui.theme);
  await store.boot();
});
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocPointerDown, true);
  document.removeEventListener('keydown', onDocKey);
});
watch(() => store.ui.tab, () => scrollTo(0, 0));
</script>

<template>
  <div class="glow" id="glow" :style="{ '--accent': glowColor }"></div>

  <header class="top" id="top">
    <div class="top-bar">
      <div class="top-title" id="topTitle">{{ title }}</div>
      <div class="top-actions">
        <button class="round theme-btn" aria-label="切换深浅色" @click="act('theme')">
          <svg class="sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/></svg>
          <svg class="moon" viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/></svg>
        </button>
        <button class="round" aria-label="搜索" @click="openSpot"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/></svg></button>
        <button class="round" aria-label="添加" @click="add"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button>
        <button class="round" aria-label="更多" @click="menuOpen = !menuOpen"><svg viewBox="0 0 24 24"><circle cx="6" cy="12" r="1.3" class="f"/><circle cx="12" cy="12" r="1.3" class="f"/><circle cx="18" cy="12" r="1.3" class="f"/></svg></button>
      </div>
    </div>
    <div class="menu" id="menu" :class="{ open: menuOpen }" role="menu">
      <button data-act="sync" @click="act('sync')"><span>加密同步<small>未开启</small></span><svg viewBox="0 0 24 24"><path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 9a4 4 0 0 1-.5 9H7Z"/></svg></button>
      <div class="menu-sep"></div>
      <button data-act="order" @click="act('order')"><span>调整卡片顺序</span><svg viewBox="0 0 24 24"><path d="M7 4v16M3.5 7.5 7 4l3.5 3.5M17 20V4M13.5 16.5 17 20l3.5-3.5"/></svg></button>
      <button data-act="settings" @click="act('settings')"><span>全局设置<small>网站分组、备份等</small></span><svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/><circle cx="9" cy="7" r="2.2"/><circle cx="15" cy="12" r="2.2"/><circle cx="8" cy="17" r="2.2"/></svg></button>
      <button data-act="privacy" @click="act('privacy')"><span>{{ store.ui.privacy ? '显示完整号码' : '隐藏号码' }}</span><svg viewBox="0 0 24 24"><path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6Z"/><circle cx="12" cy="12" r="2.5"/></svg></button>
      <button data-act="export" @click="act('export')"><span>导出备份</span><svg viewBox="0 0 24 24"><path d="M12 15V3M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg></button>
      <button data-act="import" @click="act('import')"><span>导入备份</span><svg viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg></button>
      <button data-act="demo" @click="act('demo')"><span>载入示例</span><svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h10"/></svg></button>
      <div class="menu-sep"></div>
      <button data-act="wipe" class="destructive" @click="act('wipe')"><span>清空全部数据</span><svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button>
    </div>
  </header>

  <main>
    <HomeView />
    <SitesView />
    <GraphView />
    <SettingsView />
  </main>

  <nav class="tabbar" id="tabbar">
    <span class="tab-thumb" id="tabThumb" :style="{ transform: `translateX(${tabIndex * 100}%)` }"></span>
    <button :class="{ active: store.ui.tab === 'home' }" data-tab="home" aria-label="卡包" @click="store.setTab('home')">
      <svg class="o" viewBox="0 0 24 24"><path d="M7 4.2h10M5 6.9h14"/><rect x="3" y="9.6" width="18" height="10.6" rx="2.8"/><path d="M3 13.4h18"/></svg>
      <svg class="f" viewBox="0 0 24 24"><path d="M7 4.2h10M5 6.9h14" opacity=".55"/><path class="fl" fill-rule="evenodd" d="M5.8 9.6h12.4a2.8 2.8 0 0 1 2.8 2.8v5a2.8 2.8 0 0 1-2.8 2.8H5.8A2.8 2.8 0 0 1 3 17.4v-5a2.8 2.8 0 0 1 2.8-2.8ZM3 12.6v1.6h18v-1.6Z"/></svg>
    </button>
    <button :class="{ active: store.ui.tab === 'sites' }" data-tab="sites" aria-label="全部 App" @click="store.setTab('sites')">
      <svg class="o" viewBox="0 0 24 24"><rect x="3.6" y="3.6" width="7.2" height="7.2" rx="2.2"/><rect x="13.2" y="3.6" width="7.2" height="7.2" rx="2.2"/><rect x="3.6" y="13.2" width="7.2" height="7.2" rx="2.2"/><rect x="13.2" y="13.2" width="7.2" height="7.2" rx="2.2"/></svg>
      <svg class="f" viewBox="0 0 24 24"><rect class="fl" x="3.2" y="3.2" width="8" height="8" rx="2.4"/><rect class="fl" x="12.8" y="3.2" width="8" height="8" rx="2.4"/><rect class="fl" x="3.2" y="12.8" width="8" height="8" rx="2.4"/><rect class="fl" x="12.8" y="12.8" width="8" height="8" rx="2.4"/></svg>
    </button>
    <button :class="{ active: store.ui.tab === 'graph' }" data-tab="graph" aria-label="关系图" @click="store.setTab('graph')">
      <svg class="o" viewBox="0 0 24 24"><path class="dot" d="M10.4 7.6 6.2 15.4M13.6 7.6l4.2 7.8M7.6 18.6h8.8"/><circle cx="12" cy="5" r="2.6"/><circle cx="4.8" cy="18.6" r="2.6"/><circle cx="19.2" cy="18.6" r="2.6"/></svg>
      <svg class="f" viewBox="0 0 24 24"><path class="dot" d="M10.4 7.6 6.2 15.4M13.6 7.6l4.2 7.8M7.6 18.6h8.8"/><circle class="fl" cx="12" cy="5" r="3.2"/><circle class="fl" cx="4.8" cy="18.6" r="3.2"/><circle class="fl" cx="19.2" cy="18.6" r="3.2"/></svg>
    </button>
    <button :class="{ active: store.ui.tab === 'settings' }" data-tab="settings" aria-label="设置" @click="store.setTab('settings')">
      <svg class="o" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/><circle cx="9" cy="7" r="2.2"/><circle cx="15" cy="12" r="2.2"/><circle cx="8" cy="17" r="2.2"/></svg>
      <svg class="f" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/><circle class="fl" cx="9" cy="7" r="3"/><circle class="fl" cx="15" cy="12" r="3"/><circle class="fl" cx="8" cy="17" r="3"/></svg>
    </button>
  </nav>

  <SheetHost />

  <div class="spot-layer" id="spotLayer" :class="{ show: showSpot }" @click.self="showSpot = false">
    <div class="spot">
      <div class="spot-field">
        <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/></svg>
        <input id="spotInput" v-model="q" placeholder="网站名、邮箱，或号码后四位" autocomplete="off" enterkeyhint="search">
        <button class="spot-cancel" @click="showSpot = false">取消</button>
      </div>
      <div class="spot-results" id="spotResults">
        <button v-for="r in spotResults" :key="r.kind + r.id" class="spot-row" @click="openResult(r)">
          <span class="spot-ic" v-html="r.kind === 'account' ? ICON.login : ICON.email"></span>
          <span class="spot-t"><b>{{ r.label }}</b><small>{{ r.sub }}</small></span>
        </button>
        <div v-if="q.trim() && !spotResults.length" class="grid-empty">没有找到匹配的结果</div>
      </div>
    </div>
  </div>

  <Toast />
  <input ref="fileEl" type="file" id="fileInput" accept="application/json" hidden @change="onFile">
</template>

<style scoped>
.spot-row { display: flex; align-items: center; gap: 12px; width: 100%; padding: 10px 4px; text-align: left; color: inherit; }
.spot-ic { width: 34px; height: 34px; border-radius: 10px; display: grid; place-items: center; background: rgba(255,255,255,.08); flex: none; }
.spot-ic svg { width: 18px; height: 18px; }
.spot-t { display: flex; flex-direction: column; min-width: 0; }
.spot-t b { font-size: 15px; }
.spot-t small { font-size: 12px; color: var(--secondary); }
</style>
