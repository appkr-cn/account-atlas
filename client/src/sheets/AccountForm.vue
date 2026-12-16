<script setup>
import { computed, reactive, ref, watch } from 'vue';
import { useAtlas } from '../stores/atlas.js';
import { PRESETS, ICON } from '../core/constants.js';
import { cleanDomain, esc, favIcon, brand, makeIcon, customIcon, hd, idIcon, display, lbl } from '../core/utils.js';
import { finalCat, clashAccount } from '../core/catalog.js';
import { ic } from '../core/backgrounds.js';
import SheetBar from '../components/SheetBar.vue';

const store = useAtlas();
const payload = computed(() => store.sheet?.payload || {});
const existing = computed(() => payload.value.id ? store.accById(payload.value.id) : null);
const f = reactive({
  name: existing.value?.name || payload.value.presetName || '',
  handle: existing.value?.handle || '', domain: existing.value?.domain || '',
  category: existing.value ? finalCat(existing.value, store.catMap, store.catNames) : '其他',
  notes: existing.value?.notes || '', icon: customIcon(existing.value) || '',
  sel: [...(existing.value?.identityIds || (payload.value.presetId ? [payload.value.presetId] : []))],
});
const fileEl = ref(null);

const ALL = computed(() => [
  ...PRESETS.map(p => ({ name: p[0], domain: p[1], cat: p[2], icon: '' })),
  ...store.myApps.map(t => ({ name: t[0], domain: t[1], cat: t[2], icon: t[4] || '' })),
]);
const exact = computed(() => {
  const q = f.name.trim().toLowerCase();
  return q ? ALL.value.find(p => p.name.toLowerCase() === q) : null;
});
const suggestions = computed(() => {
  const q = f.name.trim().toLowerCase();
  if (!q || exact.value) return [];
  return ALL.value.filter(p => p.name.toLowerCase().includes(q) || p.domain.includes(q)).slice(0, 8);
});
const clash = computed(() => clashAccount(f.name, f.sel, existing.value?.id, store.accounts));
const heroIcon = computed(() => f.name || f.icon
  ? favIcon({ name: f.name || '?', domain: cleanDomain(f.domain), icon: f.icon }, 'lg')
  : `<span class="icon lg" style="background:rgba(255,255,255,.08);color:var(--tertiary)">${ICON.plus}</span>`);

watch(exact, p => {
  if (!p) return;
  if (!f.domain) f.domain = p.domain;
  f.category = finalCat({ name: p.name, domain: p.domain, category: p.cat }, store.catMap, store.catNames);
});
function applyPreset(p) {
  f.name = p.name; f.domain = p.domain;
  f.category = finalCat({ name: p.name, domain: p.domain, category: p.cat }, store.catMap, store.catNames);
  f.icon = p.icon || '';
}
function toggleId(id) {
  const k = f.sel.indexOf(id);
  k >= 0 ? f.sel.splice(k, 1) : f.sel.push(id);
}
async function onFile(e) {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  try { f.icon = await makeIcon(file); } catch { store.showToast('这张图片读不了，换一张试试'); }
}
function save() {
  const name = f.name.trim();
  if (!name) { store.showToast('填一下名称'); return; }
  const c = clashAccount(name, f.sel, existing.value?.id, store.accounts);
  if (c) {
    store.openSheet('account', { id: c.id });
    store.showToast(`已保留原有的 ${c.name}，没有重复添加`);
    return;
  }
  const data = {
    name, handle: f.handle.trim(), domain: cleanDomain(f.domain),
    category: f.category,
    identityIds: [...f.sel], notes: f.notes.trim(),
  };
  if (f.icon) data.icon = f.icon;
  const res = existing.value ? store.updAccount(existing.value.id, data) : store.addAccount(data);
  if (res.clash) { store.openSheet('account', { id: res.clash.id }); return; }
  store.showToast(existing.value ? '已保存' : `已添加 ${name}`);
  store.openSheet('account', { id: res.id });
}
</script>

<template>
  <SheetBar left="取消" :title="existing ? '编辑网站或 App' : '新网站或 App'" :right="existing ? '保存' : '添加'"
            right-id="saveAccount" @action="save" />
  <div class="sheet-body form">
    <div class="form-hero" :style="{ '--pc': f.name || f.icon ? brand({ name: f.name, domain: f.domain, icon: f.icon }) : 'transparent' }">
      <button class="hero-icon" @click="fileEl?.click()" v-html="heroIcon + `<i class='hero-edit'>${ICON.edit}</i>`"></button>
      <b>{{ f.name || '新网站或 App' }}</b>
    </div>
    <input ref="fileEl" type="file" accept="image/*" hidden @change="onFile">
    <div class="group">
      <div class="field"><label>名称</label><input id="aName" v-model="f.name" placeholder="GitHub、淘宝、微信…" autocomplete="off"></div>
      <div class="suggest" v-if="suggestions.length">
        <button v-for="p in suggestions" :key="p.name" @click="applyPreset(p)"
                v-html="favIcon({ name: p.name, domain: p.domain, icon: p.icon }) + esc(p.name)"></button>
      </div>
      <div class="field"><label>账号名</label><input id="aHandle" v-model="f.handle" placeholder="选填，用户名、昵称或 UID"></div>
      <div class="field"><label>网址</label><input id="aDomain" v-model="f.domain" inputmode="url" placeholder="选填，用来显示图标"></div>
    </div>
    <p class="hint dup" v-if="clash">这个邮箱或手机号下已经记录过 {{ clash.name }}，重复添加会保留原有的一条。</p>

    <div class="sec-title">用哪个邮箱或手机号注册、绑定的</div>
    <div class="group">
      <button v-for="i in store.identities" :key="i.id" class="check-cell" :class="{ on: f.sel.includes(i.id) }"
              :style="{ '--c': ic(i) }" @click="toggleId(i.id)">
        <span v-html="idIcon(i)"></span>
        <span class="cell-main"><span class="cell-title">{{ i.label ? lbl(i.label, store.ui.hideNames) : display(i, store.ui.privacy) }}</span>
          <span class="cell-sub">{{ i.type === 'phone' ? '手机号' : i.type === 'login' ? '登录账号' : '邮箱' }}{{ i.label ? ' · ' + display(i, store.ui.privacy) : '' }}</span></span>
        <span v-html="ICON.tick"></span>
      </button>
    </div>
    <p class="hint">可以多选，比如用邮箱注册、再绑定手机号；用微信、QQ 或 WhatsApp 登录的，选上面的登录账号。</p>

    <div class="sec-title">分类</div>
    <div class="group"><div class="field"><div class="cat-ro"><span>{{ f.category }}</span><small>已锁定</small></div></div></div>
    <p class="hint">分类由平台自动确定并已锁定，新增后不支持修改。</p>

    <div class="sec-title">备注</div>
    <div class="group"><div class="field stack"><textarea id="aNotes" v-model="f.notes" placeholder="是否开了两步验证、用户名、会员到期日"></textarea></div></div>
    <p class="hint">不要在这里填写密码。</p>
  </div>
</template>
