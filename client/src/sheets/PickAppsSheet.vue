<script setup>
import { computed, ref } from 'vue';
import { useAtlas } from '../stores/atlas.js';
import { PRESETS, FALLBACK_CAT } from '../core/constants.js';
import { favIcon, esc, cleanDomain, normName } from '../core/utils.js';
import { finalCat } from '../core/catalog.js';
import SheetBar from '../components/SheetBar.vue';

const store = useAtlas();
const payload = computed(() => store.sheet?.payload || {});
const targetId = computed(() => payload.value.presetId || store.current?.id || '');
const q = ref('');
const chosen = ref(new Set());
const addedNames = computed(() => {
  const id = targetId.value;
  if (!id) return new Set();
  return new Set(store.accounts.filter(a => (a.identityIds || []).includes(id)).map(a => normName(a.name)));
});
const isAdded = p => addedNames.value.has(normName(p.name));
const ALL = computed(() => [
  ...PRESETS.map(p => ({ name: p[0], domain: p[1], cat: p[2] })),
  ...store.myApps.map(t => ({ name: t[0], domain: t[1], cat: t[2], icon: t[4] || '' })),
]);
const catOf = p => finalCat({ name: p.name, domain: p.domain, category: p.cat }, store.catMap, store.catNames);
const list = computed(() => {
  const v = q.value.trim().toLowerCase();
  return ALL.value.filter(p => !v || p.name.toLowerCase().includes(v) || p.domain.includes(v));
});
const groups = computed(() => {
  const cats = store.catNames;
  const map = new Map(cats.map(c => [c, []]));
  for (const p of list.value) {
    const c = catOf(p);
    const k = map.has(c) ? c : FALLBACK_CAT;
    if (map.has(k)) map.get(k).push(p);
  }
  return cats.map(c => [c, map.get(c)]).filter(([, arr]) => arr.length);
});
function toggle(p) {
  if (isAdded(p)) return;
  const name = p.name;
  const s = new Set(chosen.value);
  s.has(name) ? s.delete(name) : s.add(name);
  chosen.value = s;
}
function add() {
  if (!chosen.value.size) { store.showToast('先选几个网站'); return; }
  store.snap();
  let n = 0;
  ALL.value.filter(p => chosen.value.has(p.name)).forEach(p => {
    const res = store.addAccount({
      name: p.name, domain: cleanDomain(p.domain),
      category: finalCat({ name: p.name, domain: p.domain, category: p.cat }, store.catMap, store.catNames),
      identityIds: targetId.value ? [targetId.value] : [], handle: '', notes: '', ...(p.icon ? { icon: p.icon } : {}),
    });
    if (!res.clash) n++;
  });
  store.closeSheet();
  if (n) store.undoToast(`已添加 ${n} 个网站或 App`);
  else store.showToast('这些网站都已经记录过了');
}
</script>

<template>
  <SheetBar left="取消" title="从平台库添加" :right="`添加 ${chosen.size} 个`" right-id="savePickApps" @action="add" />
  <div class="sheet-body">
    <p class="hint" style="margin:2px 4px 12px">点选常用平台，一次性添加到当前邮箱或手机号；同名网站不会重复添加。</p>
    <div class="grp-search">
      <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/></svg>
      <input v-model="q" placeholder="搜索平台名称或域名" autocomplete="off">
    </div>
    <template v-for="[cat, group] in groups" :key="cat">
      <div class="sec-title">{{ cat }} <span class="pick-count">{{ group.length }}</span></div>
      <div class="site-grid">
        <div v-for="p in group" :key="p.name" class="app-wrap" :class="{ picked: chosen.has(p.name) }">
          <span v-if="isAdded(p)" class="added-dot" aria-label="已添加"></span>
          <button class="app" :class="{ picked: chosen.has(p.name) }" @click="toggle(p)"
                  v-html="favIcon(p) + `<span>${esc(p.name)}</span>`"></button>
          <span v-if="chosen.has(p.name)" class="pick-dot" aria-hidden="true"></span>
        </div>
      </div>
    </template>
    <div v-if="!list.length" class="grid-empty">没有匹配的平台，也可以直接手动添加。</div>
  </div>
</template>

<style scoped>
.sec-title { margin: 18px 4px 8px; }
.pick-count { font-size: 12px; font-weight: 500; color: var(--tertiary); margin-left: 4px; }
.site-grid { gap: 10px 8px; }
.site-grid .app-wrap { position: relative; padding: 12px 4px 10px; border-radius: 14px; background: var(--fill); transition: background .2s, transform .2s var(--bounce); }
.app-wrap .added-dot, .app-wrap .pick-dot { position: absolute; top: 6px; right: 6px; z-index: 1; width: 8px; height: 8px; border-radius: 50%; background: var(--tint, #0a84ff); pointer-events: none; }
.site-grid .app-wrap:active { transform: scale(.96); }
.site-grid .app { gap: 7px; }
.site-grid .app .icon { width: 42px; height: 42px; border-radius: 12px; }
.site-grid .app span { width: 100%; max-width: 100%; font-size: 12px; line-height: 1.25; color: var(--label); }
.site-grid .app .fav.letter { font-size: 16px; }
.site-grid .app-wrap.picked { box-shadow: inset 0 0 0 2px var(--tint, #0a84ff); }
</style>
