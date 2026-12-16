<script setup>
import { computed, ref } from 'vue';
import { useAtlas } from '../stores/atlas.js';
import { PRESETS, ICON } from '../core/constants.js';
import { favIcon, esc, cleanDomain } from '../core/utils.js';
import { finalCat } from '../core/catalog.js';
import SheetBar from '../components/SheetBar.vue';

const store = useAtlas();
const payload = computed(() => store.sheet?.payload || {});
const targetId = computed(() => payload.value.presetId || store.current?.id || '');
const q = ref('');
const chosen = ref(new Set());
const ALL = computed(() => [
  ...PRESETS.map(p => ({ name: p[0], domain: p[1], cat: p[2] })),
  ...store.myApps.map(t => ({ name: t[0], domain: t[1], cat: t[2], icon: t[4] || '' })),
]);
const list = computed(() => {
  const v = q.value.trim().toLowerCase();
  return ALL.value.filter(p => !v || p.name.toLowerCase().includes(v) || p.domain.includes(v));
});
function toggle(name) {
  const s = new Set(chosen.value);
  s.has(name) ? s.delete(name) : s.add(name);
  chosen.value = s;
}
function add() {
  if (!chosen.value.size) { store.showToast('先选几个网站'); return; }
  store.snap();
  let n = 0;
  list.value.filter(p => chosen.value.has(p.name)).forEach(p => {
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
    <div class="site-grid" style="margin-top:14px">
      <div v-for="p in list" :key="p.name" class="app-wrap">
        <button class="app" :class="{ picked: chosen.has(p.name) }" @click="toggle(p.name)"
                v-html="favIcon(p) + `<span>${esc(p.name)}</span>`"></button>
        <span v-if="chosen.has(p.name)" class="app-del" style="background:var(--tint);color:#fff" v-html="ICON.check"></span>
      </div>
      <div v-if="!list.length" class="grid-empty">没有匹配的平台，也可以直接手动添加。</div>
    </div>
  </div>
</template>

<style scoped>
.app.picked { outline: 2px solid var(--tint, #0a84ff); outline-offset: 2px; border-radius: 16px; }
</style>
