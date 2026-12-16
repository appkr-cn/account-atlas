<script setup>
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue';
import { useAtlas } from './stores/atlas.js';
import { runAction } from './core/actions.js';
import { Sync } from './core/sync.js';
import { display, esc } from './core/utils.js';
import { ICON } from './core/constants.js';
import { ic } from './core/backgrounds.js';
import HomeView from './views/HomeView.vue';
import GraphView from './views/GraphView.vue';
import SettingsView from './views/SettingsView.vue';
import SheetHost from './components/SheetHost.vue';
import Toast from './components/Toast.vue';

const store = useAtlas();
const TABS = ['home', 'graph', 'settings'];
if (!TABS.includes(store.ui.tab)) store.ui.tab = 'home';
const titles = { home: '账号', graph: '关系图', settings: '设置' };
const tabIndex = computed(() => TABS.indexOf(store.ui.tab));
const title = computed(() => titles[store.ui.tab]);
const showSpot = ref(false);
const q = ref('');
const glowColor = computed(() => store.current ? ic(store.current) : '#3a3a3c');

const spotResults = computed(() => {
  const v = q.value.trim().toLowerCase();
  if (!v) return [];
  const ids = store.identities.filter(i => (i.label || i.value || '').toLowerCase().includes(v) || String(i.value).toLowerCase().includes(v))
    .map(i => ({ kind: 'identity', id: i.id, label: i.label || display(i, store.ui.privacy), sub: i.type === 'phone' ? '手机号' : i.type === 'login' ? '登录账号' : '邮箱' }));
  const accs = store.accounts.filter(a => a.name.toLowerCase().includes(v) || (a.domain || '').includes(v))
    .map(a => ({ kind: 'account', id: a.id, label: a.name, sub: a.domain || a.category }));
  return [...ids, ...accs].slice(0, 24);
});

function act(a) { runAction(a, store); }
function openSpot() { showSpot.value = true; q.value = ''; }
function openResult(r) { showSpot.value = false; store.openSheet(r.kind, { id: r.id }); }

function onVisibility() {
  if (document.hidden) store.clearRevealed();
}

onMounted(async () => {
  document.addEventListener('visibilitychange', onVisibility);
  store.setTheme(store.ui.theme);
  await store.boot();
  Sync.init(store);
  // 2.4：启动时发现重复身份，询问一次是否合并
  if (store.pendingDup) {
    setTimeout(() => {
      if (!store.pendingDup || store.sheet) return;
      store.openSheet('confirm', {
        title: '合并重复的身份',
        message: `发现 ${store.pendingDup} 个重复的身份，合并后关系图更清晰，数据不会丢。`,
        ok: '合并', cancel: '暂不', danger: false,
        fn: () => store.mergeDuplicates(),
        onCancel: () => store.skipMerge24(),
      });
    }, 1200);
  }
});
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onVisibility);
});
watch(() => store.ui.tab, () => scrollTo(0, 0));
// 本机数据每次落盘后，稍等片刻自动同步
watch(() => store.localAt, () => Sync.schedule());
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
      </div>
    </div>
  </header>

  <main>
    <HomeView />
    <GraphView />
    <SettingsView />
  </main>

  <nav class="tabbar" id="tabbar">
    <span class="tab-thumb" id="tabThumb" :style="{ transform: `translateX(${tabIndex * 100}%)` }"></span>
    <button :class="{ active: store.ui.tab === 'home' }" data-tab="home" aria-label="卡包" @click="store.setTab('home')">
      <svg class="o" viewBox="0 0 24 24"><path d="M7 4.2h10M5 6.9h14"/><rect x="3" y="9.6" width="18" height="10.6" rx="2.8"/><path d="M3 13.4h18"/></svg>
      <svg class="f" viewBox="0 0 24 24"><path d="M7 4.2h10M5 6.9h14" opacity=".55"/><path class="fl" fill-rule="evenodd" d="M5.8 9.6h12.4a2.8 2.8 0 0 1 2.8 2.8v5a2.8 2.8 0 0 1-2.8 2.8H5.8A2.8 2.8 0 0 1 3 17.4v-5a2.8 2.8 0 0 1 2.8-2.8ZM3 12.6v1.6h18v-1.6Z"/></svg>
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
</template>

<style scoped>
.spot-row { display: flex; align-items: center; gap: 12px; width: 100%; padding: 10px 4px; text-align: left; color: inherit; }
.spot-ic { width: 34px; height: 34px; border-radius: 10px; display: grid; place-items: center; background: rgba(255,255,255,.08); flex: none; }
.spot-ic svg { width: 18px; height: 18px; }
.spot-t { display: flex; flex-direction: column; min-width: 0; }
.spot-t b { font-size: 15px; }
.spot-t small { font-size: 12px; color: var(--secondary); }
</style>
