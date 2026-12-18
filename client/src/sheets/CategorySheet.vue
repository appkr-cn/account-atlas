<script setup>
import { computed, ref, nextTick } from 'vue';
import { useAtlas } from '../stores/atlas.js';
import { ALL_CATS, FALLBACK_CAT } from '../core/constants.js';
import { favIcon } from '../core/utils.js';

const store = useAtlas();
const q = ref('');
const picked = ref(null);
const editing = ref(false);
const adding = ref(false);
const newName = ref('');
const addInput = ref(null);

const platforms = computed(() => {
  const v = q.value.trim().toLowerCase();
  return store.platforms.filter(p => !v
    || p.name.toLowerCase().includes(v)
    || String(p.domain || '').toLowerCase().includes(v)
    || p.cat.toLowerCase().includes(v));
});

// 按当前分类列表分组，组内沿用平台库顺序
const groups = computed(() => {
  const cats = store.catNames;
  const map = new Map(cats.map(c => [c, []]));
  for (const p of platforms.value) {
    const c = map.has(p.cat) ? p.cat : FALLBACK_CAT;
    if (map.has(c)) map.get(c).push(p);
  }
  return cats.map(c => [c, map.get(c)]).filter(([, list]) => list.length);
});

const countOfCat = c => store.platforms.filter(p => p.cat === c).length;

function pick(p) { picked.value = p; }

function setCat(cat) {
  const p = picked.value;
  if (!p) return;
  picked.value = null;
  if (p.cat === cat) return;
  store.snap();
  store.setPlatformCat(p.key, cat);
  store.undoToast(`已把「${p.name}」归到「${cat}」`);
}

function toggleEdit() {
  editing.value = !editing.value;
  adding.value = false;
  newName.value = '';
  picked.value = null;
}
function openAdd() {
  adding.value = true;
  nextTick(() => addInput.value?.focus());
}
function addCat() {
  const r = store.addCategory(newName.value);
  if (!r || r.error) {
    const msg = { empty: '先输入分类名称', long: '分类名称最多 8 个字', dup: '这个分类已经存在' }[r?.error] || '新增失败';
    store.showToast(msg);
    return;
  }
  newName.value = '';
  adding.value = false;
  store.showToast(`已新增分类「${r.name}」`);
}
function delCat(c) {
  const r = store.delCategory(c);
  if (!r || r.error) {
    if (r?.error === 'fallback') store.showToast('「其他」是兜底分类，不能删除');
    return;
  }
  store.undoToast(r.moved ? `已删除「${c}」，${r.moved} 个平台移到「其他」` : `已删除「${c}」`);
}

function resetCats() {
  const sameCats = store.catNames.join('|') === ALL_CATS.join('|');
  if (!Object.keys(store.catMap || {}).length && !Object.keys(store.catColors || {}).length && sameCats) {
    store.showToast('当前已是默认分类');
    return;
  }
  store.snap();
  store.resetCatMap();
  store.undoToast('已恢复默认分类');
}
</script>

<template>
  <!-- 平台列表 / 编辑分类 -->
  <template v-if="!picked">
    <div class="sheet-bar">
      <button data-sheet-left @click="store.closeSheet()">关闭</button>
      <span class="t">{{ editing ? '编辑分类' : '分类管理' }}</span>
      <button id="catEdit" @click="toggleEdit">{{ editing ? '完成' : '编辑' }}</button>
    </div>
    <div class="sheet-body">
      <template v-if="editing">
        <div class="cat-edit-actions">
          <button class="cat-edit-add" @click="openAdd">＋ 新增分类</button>
          <button class="cat-edit-reset" id="resetCats" @click="resetCats">恢复默认</button>
        </div>
        <div class="cat-add-row" v-if="adding">
          <input ref="addInput" v-model="newName" maxlength="8" placeholder="输入分类名称，最多 8 个字" autocomplete="off" @keyup.enter="addCat" @keyup.esc="adding = false">
          <button class="cat-add-btn" @click="addCat">添加</button>
        </div>
        <p class="hint" style="margin:2px 4px 12px">新增的分类会同步出现在左侧导航和选择分类里；删除有平台的分类时，平台会自动移到「其他」。</p>
        <div class="group">
          <div v-for="c in store.catNames" :key="c" class="cell cat-edit-row" :data-edit-cat="c">
            <span class="cat-edit-ic" :style="{ '--cc': store.catMeta(c).c }" v-html="store.catMeta(c).i"></span>
            <span class="cell-main">
              <span class="cell-title">{{ c }}</span>
              <span class="cell-sub">{{ countOfCat(c) }} 个平台</span>
            </span>
            <button v-if="c !== '其他'" class="cat-del" @click="delCat(c)">删除</button>
            <span v-else class="cell-detail">默认</span>
          </div>
        </div>
      </template>
      <template v-else>
        <div class="grp-search">
          <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/></svg>
          <input v-model="q" placeholder="搜索平台名称、域名或分类" autocomplete="off">
        </div>
        <p class="hint" style="margin:2px 4px 12px">点一个平台，把它的全部账号换到其他分类；改完立即生效，新增网站也会沿用。</p>
        <template v-for="[cat, list] in groups" :key="cat">
          <div class="sec-title">{{ cat }} <span class="cat-count">{{ list.length }}</span></div>
          <div class="plat-grid">
            <button v-for="p in list" :key="p.key" class="plat-tile" :data-pk="p.key" @click="pick(p)">
              <span class="plat-ic" v-html="favIcon(p)"></span>
              <span class="plat-name">{{ p.name }}</span>
              <span v-if="p.count" class="plat-count">{{ p.count }} 个账号</span>
            </button>
          </div>
        </template>
        <div v-if="!platforms.length" class="grid-empty">{{ store.platforms.length ? '没有匹配的平台' : '还没有添加网站或 App' }}</div>
      </template>
    </div>
  </template>

  <!-- 选分类 -->
  <template v-else>
    <div class="sheet-bar">
      <button id="catBack" @click="picked = null">返回</button>
      <span class="t">选择分类</span>
      <button class="ghost" tabindex="-1" aria-hidden="true">返回</button>
    </div>
    <div class="sheet-body cat-pick-body">
      <div class="form-hero pick-hero" style="--pc:#0a84ff">
        <span v-html="favIcon(picked, 'lg')"></span>
        <b>{{ picked.name }}</b>
        <p>把「{{ picked.name }}」归类到</p>
      </div>
      <div class="cat-grid">
        <button v-for="c in store.catNames" :key="c" class="cat-tile" :class="{ on: c === picked.cat }"
                :style="{ '--cc': store.catMeta(c).c }" :data-cat="c" @click="setCat(c)">
          <span class="cat-ic" v-html="store.catMeta(c).i"></span>
          <span class="cat-name">{{ c }}</span>
        </button>
      </div>
    </div>
  </template>
</template>

<style scoped>
.cat-count { font-size: 12px; font-weight: 500; color: var(--tertiary); margin-left: 4px; }
.sec-title { margin: 18px 4px 8px; }
.plat-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px 8px; margin: 0 4px 4px; }
@media (min-width: 600px) { .plat-grid { grid-template-columns: repeat(5, minmax(0, 1fr)); } }
.plat-tile { display: flex; flex-direction: column; align-items: center; justify-content: flex-start; gap: 7px; min-width: 0; padding: 12px 4px 10px; border-radius: 14px; background: var(--fill); transition: transform .2s var(--bounce), background .2s; }
.plat-tile:active { transform: scale(.94); background: var(--fill-2); }
.plat-tile:hover { background: var(--fill-2); }
.plat-ic { width: 42px; height: 42px; flex: none; display: block; }
.plat-ic :deep(.icon) { width: 42px; height: 42px; border-radius: 12px; }
.plat-name { width: 100%; text-align: center; font-size: 12px; line-height: 1.25; color: var(--label); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.plat-count { font-size: 10.5px; line-height: 1.1; color: var(--tertiary); white-space: nowrap; }
.pick-hero p { font-size: 14px; color: var(--secondary); text-align: center; }
.sheet-bar .ghost { visibility: hidden; }
.cat-edit-actions { display: flex; gap: 10px; margin: 0 4px 12px; }
.cat-edit-actions button { flex: 1; height: 42px; border-radius: 13px; font-size: 14px; font-weight: 600; }
.cat-edit-add { background: var(--tint); color: #fff; }
.cat-edit-reset { background: var(--fill); color: var(--secondary); }
.cat-add-row { display: flex; gap: 8px; margin: 0 4px 12px; }
.cat-add-row input { flex: 1; min-width: 0; height: 42px; padding: 0 13px; border-radius: 12px; background: var(--fill); color: var(--label); font-size: 15px; outline: none; }
.cat-add-row input:focus { box-shadow: inset 0 0 0 1.5px var(--tint); }
.cat-add-btn { flex: none; height: 42px; padding: 0 18px; border-radius: 12px; background: var(--tint); color: #fff; font-size: 14px; font-weight: 600; }
.cat-edit-row { cursor: default; }
.cat-edit-ic { width: 34px; height: 34px; border-radius: 10px; display: grid; place-items: center; flex: none; color: #fff; background: color-mix(in srgb, var(--cc) 84%, #000); }
html[data-theme=light] .cat-edit-ic { background: var(--cc); }
.cat-edit-ic :deep(svg) { width: 18px; height: 18px; stroke-width: 1.9; }
.cat-del { flex: none; padding: 6px 12px; border-radius: 10px; background: color-mix(in srgb, var(--red) 14%, transparent); color: var(--red); font-size: 13px; font-weight: 600; }
</style>