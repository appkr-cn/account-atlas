<script setup>
import { computed, watch, ref, onMounted, onBeforeUnmount } from 'vue';
import { useAtlas } from '../stores/atlas.js';
import { CATS, CAT_META } from '../core/constants.js';
import { finalCat } from '../core/catalog.js';
import AppTile from '../components/AppTile.vue';

const store = useAtlas();
// 编辑态放在 store 里，详情面板也据此决定是否显示删除
const editing = computed({
  get: () => store.ui.siteEdit,
  set: v => { store.ui.siteEdit = v; },
});
const countOf = c => store.accounts.filter(a => finalCat(a, store.catMap) === c).length;
// 左侧固定展示分类表里的全部分类（含 0 个网站的空分类）；数据里若有表外分类（如「其他」）追加在末尾
const extraCats = computed(() => {
  const known = new Set(CATS);
  const extra = [];
  store.accounts.forEach(a => {
    const c = finalCat(a, store.catMap);
    if (c && !known.has(c) && !extra.includes(c)) extra.push(c);
  });
  return extra;
});
const navCats = computed(() => [...CATS, ...extraCats.value]);
// 选中的分类若不在导航里，自动回落到「全部」
const active = computed(() => (store.ui.cat !== '全部' && !navCats.value.includes(store.ui.cat) ? '全部' : store.ui.cat));
const usedCats = computed(() => navCats.value.filter(c => countOf(c) > 0));
const groups = computed(() => (active.value === '全部' ? usedCats.value : [active.value])
  .map(c => ({
    cat: c,
    meta: CAT_META[c] || CAT_META['其他'],
    list: store.accounts.filter(a => finalCat(a, store.catMap) === c)
      .sort((a, b) => String(a.name).localeCompare(String(b.name), 'zh-CN')),
  })));
const total = computed(() => store.accounts.length);

// 「全部」视图下：整页滚动时同步高亮左侧当前分类（目录随滚动高亮）
const rootEl = ref(null);
const viewingCat = ref('');
let ticking = false;
function onScroll() {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => {
    ticking = false;
    if (active.value !== '全部' || store.ui.tab !== 'sites') { viewingCat.value = ''; return; }
    const root = rootEl.value;
    if (!root) return;
    // 判定线 = 顶栏高度 + 导航顶偏移；取最后一个越过判定线的分类
    const line = 52 + 16 + 24;
    let cur = '';
    root.querySelectorAll('.cat-sec').forEach(el => {
      if (el.getBoundingClientRect().top <= line) cur = el.dataset.cat || '';
    });
    viewingCat.value = cur;
  });
}
watch(active, () => { viewingCat.value = ''; });
onMounted(() => { window.addEventListener('scroll', onScroll, { passive: true }); onScroll(); });

function openAccount(id) {
  // 编辑模式下直接进表单，平时先看详情
  store.openSheet(editing.value ? 'accountForm' : 'account', { id });
}
function askDelete(id) {
  const a = store.accById(id);
  if (!a) return;
  store.openSheet('confirm', {
    title: `删除 ${a.name}`, text: '这条网站记录会被删除，可以在提示条里点「撤销」恢复。', label: '删除',
    fn: () => store.delAccount(id),
  });
}

// 离开本页自动退出编辑，避免删除按钮在别的页面误显示
watch(() => store.ui.tab, t => { if (t !== 'sites') store.ui.siteEdit = false; });
onBeforeUnmount(() => { store.ui.siteEdit = false; window.removeEventListener('scroll', onScroll); });
</script>

<template>
  <section ref="rootEl" class="view sites-view" :class="{ active: store.ui.tab === 'sites' }" data-view="sites">
    <div class="hello"><h1 class="large">网站与 App</h1>
      <p class="summary">{{ total ? `共 ${total} 个，分布在 ${usedCats.length} 个分类` : '' }}</p></div>

    <div class="sites-layout">
      <aside class="cat-side" id="filters">
        <button :class="{ active: active === '全部' }" @click="store.setCat('全部')">
          <span class="side-ic" style="--cc:#8e8e93"><svg viewBox="0 0 24 24"><rect x="3.6" y="3.6" width="7.2" height="7.2" rx="2.2"/><rect x="13.2" y="3.6" width="7.2" height="7.2" rx="2.2"/><rect x="3.6" y="13.2" width="7.2" height="7.2" rx="2.2"/><rect x="13.2" y="13.2" width="7.2" height="7.2" rx="2.2"/></svg></span>
          <span class="side-name">全部</span><small>{{ total }}</small>
        </button>
        <button v-for="c in navCats" :key="c" :class="{ active: active === c, viewing: active === '全部' && viewingCat === c, zero: !countOf(c) }" @click="store.setCat(c)">
          <span class="side-ic" :style="{ '--cc': (CAT_META[c] || CAT_META['其他']).c }"><span v-html="(CAT_META[c] || CAT_META['其他']).i"></span></span>
          <span class="side-name">{{ c }}</span><small>{{ countOf(c) }}</small>
        </button>
      </aside>

      <div class="sites-main">
        <div class="cat-bar" v-if="total">
          <span class="cat-bar-tip">{{ editing ? '点卡片直接编辑；右上角垃圾桶可删除' : '按分类整理，分类由平台自动确定；点「编辑」后可删除' }}</span>
          <button class="edit-toggle" :class="{ on: editing }" id="siteEdit" @click="editing = !editing">{{ editing ? '完成' : '编辑' }}</button>
        </div>

        <div id="siteList">
          <template v-if="total">
            <section v-for="g in groups" :key="g.cat" class="cat-sec" :data-cat="g.cat">
              <div class="cat-head">
                <span class="cat-badge" :style="{ '--cc': g.meta.c }" v-html="g.meta.i"></span>
                <h2>{{ g.cat }}</h2>
                <small>{{ g.list.length }}</small>
              </div>
              <div class="site-grid" v-if="g.list.length">
                <AppTile v-for="a in g.list" :key="a.id" :account="a" :del="editing"
                         @open="openAccount" @delete="askDelete" />
              </div>
              <p v-else class="cat-none">这个分类下还没有网站</p>
            </section>
          </template>
          <div v-else class="empty">
            <h3>还没有网站</h3><p>记下一个网站或 App，选上它用的是哪个邮箱、哪个手机号。</p>
            <button class="btn-filled" @click="store.openSheet('accountForm', {})">添加网站或 App</button>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
