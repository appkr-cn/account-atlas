<script setup>
import { computed, watch } from 'vue';
import { useAtlas } from '../stores/atlas.js';
import { ICON } from '../core/constants.js';
import { poster, favIcon, esc, hd, display, cleanDomain, idIcon, skin, provOf, lbl } from '../core/utils.js';
import { LOGIN } from '../core/constants.js';
import { finalCat } from '../core/catalog.js';
import { ic } from '../core/backgrounds.js';
import WalletCard from '../components/WalletCard.vue';
import Reel from '../components/Reel.vue';

const store = useAtlas();
const type = computed(() => store.sheet?.type);
const id = computed(() => store.sheet?.payload?.id);
const identity = computed(() => type.value === 'identity' ? store.idById(id.value) : null);
const account = computed(() => type.value === 'account' ? store.accById(id.value) : null);
const accs = computed(() => identity.value ? store.accountsOf(identity.value.id) : []);
const bound = computed(() => identity.value ? store.boundTo(identity.value.id) : []);
const linked = computed(() => identity.value?.type === 'login' ? store.bindsOf(identity.value) : []);
const pinIds = computed(() => identity.value && Array.isArray(identity.value.pinnedApps) ? identity.value.pinnedApps : []);
const pinnedAccs = computed(() => pinIds.value.map(x => accs.value.find(a => a.id === x)).filter(Boolean));
const restAccs = computed(() => { const s = new Set(pinIds.value); return accs.value.filter(a => !s.has(a.id)); });
const topBound = computed(() => identity.value?.type === 'login' ? [] : bound.value);
const hasTop = computed(() => linked.value.length || topBound.value.length || pinnedAccs.value.length);
const linkName = l => l.label ? lbl(l.label, store.ui.hideNames) : (l.type === 'phone' ? '手机号' : '邮箱');
const linkMeta = l => `绑定${l.type === 'phone' ? '手机号' : '邮箱'} · ${display(l, store.ui.privacy)}`;
const linkIcon = l => l.type === 'phone' && l.esim === true ? 'eSIM' : (ICON[l.type] || ICON.phone);
const ids = computed(() => account.value ? (account.value.identityIds || []).map(x => store.idById(x)).filter(Boolean) : []);
const domain = computed(() => account.value ? cleanDomain(account.value.domain) : '');

// 每次打开身份详情都从「非编辑」开始，避免上一次的编辑态残留
watch(() => identity.value?.id, () => { store.ui.idEdit = false; }, { immediate: true });
const cineAccount = computed(() => {
  const a = account.value; if (!a) return '';
  return `${poster([a, a, a, a], 4, 'backdrop')}${favIcon(a, 'lg')}
    <h2>${esc(a.name)}</h2>${a.handle ? `<p class="acc-handle">${esc(hd(a.handle, store.ui.privacy || store.ui.hideNames))}</p>` : ''}
    <div class="caps"><span class="cap dim">${esc(finalCat(a, store.catMap, store.catNames))}</span>${domain.value ? `<span class="cap dim">${esc(domain.value)}</span>` : ''}</div>`;
});

function copy() {
  const v = identity.value?.value || '';
  if (v) store.copySecret(v, '账号');
}
function askDelIdentity() {
  store.openSheet('confirm', {
    title: '删除这个身份', text: '与它关联的网站会保留，但不再显示这个邮箱或手机号。', label: '删除',
    fn: () => store.delIdentity(id.value),
  });
}
function askDelAccount() {
  store.openSheet('confirm', {
    title: `删除 ${account.value?.name}`, text: '这条网站记录会被删除，可以在提示条里点「撤销」恢复。', label: '删除',
    fn: () => store.delAccount(id.value),
  });
}
// 身份详情里的网站记录：先确认再删
function askDelSite(siteId) {
  const a = store.accById(siteId);
  if (!a) return;
  store.openSheet('confirm', {
    title: `删除 ${a.name}`, text: '这条网站记录会被删除，可以在提示条里点「撤销」恢复。', label: '删除',
    fn: () => store.delAccount(siteId),
  });
}
function togglePin(siteId) {
  if (identity.value) store.togglePinApp(identity.value.id, siteId);
}
</script>

<template>
  <div class="sheet-body" v-if="identity">
    <div class="cine idcine" :style="{ '--c': ic(identity), '--g': skin(ic(identity)) }">
      <div class="id-aura"></div><WalletCard :identity="identity" static />
    </div>
    <div class="actions">
      <button class="action" @click="copy" v-html="ICON.copy + '复制'"></button>
      <button class="action" @click="store.openSheet('identityForm', { id: identity.id })" v-html="ICON.edit + '编辑'"></button>
      <button class="action destructive" @click="askDelIdentity" v-html="ICON.trash + '删除'"></button>
    </div>
    <template v-if="identity.notes"><div class="sec-title">备注</div><div class="notes">{{ identity.notes }}</div></template>
    <div v-if="hasTop" class="phone-top">
      <div v-if="linked.length" class="bound-wrap">
        <button v-for="l in linked" :key="l.id" class="bound-link"
                :style="{ '--c': l.color || '#0a84ff', '--g': skin(l.color || '#0a84ff') }"
                @click="store.openSheet('identity', { id: l.id })">
          <span class="bound-ic" v-html="linkIcon(l)"></span>
          <span class="bound-main">
            <span class="bound-title">{{ linkName(l) }}</span>
            <span class="bound-sub">{{ linkMeta(l) }}</span>
          </span>
          <span class="bound-chev" v-html="ICON.chev"></span>
        </button>
      </div>
      <div v-if="topBound.length" class="group">
        <button v-for="b in topBound" :key="b.id" class="cell" @click="store.openSheet('identity', { id: b.id })">
          <span v-html="idIcon(b)"></span>
          <span class="cell-main"><span class="cell-title">{{ LOGIN[provOf(b)].name }} 绑定了这个号</span>
            <span class="cell-sub">{{ display(b, store.ui.privacy) }}</span></span>
          <span v-html="ICON.chev"></span>
        </button>
      </div>
      <div v-if="pinnedAccs.length" class="cat-list pinned-list" style="padding:0">
        <Reel v-for="a in pinnedAccs" :key="a.id" :account="a" :del="store.ui.idEdit" :pin="true" :pinned="true"
              @open="x => store.openSheet('account', { id: x })" @delete="askDelSite" @pin="togglePin" />
      </div>
      <div class="bound-divider" aria-hidden="true"></div>
    </div>
    <div class="sec-title-row">
      <span class="sec-title">{{ pinnedAccs.length ? `其他绑定的 ${restAccs.length} 个网站与 App` : `用它注册或绑定的 ${accs.length} 个网站与 App` }}</span>
      <button v-if="accs.length" class="edit-toggle" :class="{ on: store.ui.idEdit }" id="idEdit"
              @click="store.ui.idEdit = !store.ui.idEdit">{{ store.ui.idEdit ? '完成' : '编辑' }}</button>
    </div>
    <div class="cat-list" style="padding:0">
      <Reel v-for="a in restAccs" :key="a.id" :account="a" :del="store.ui.idEdit" :pin="true" :pinned="false"
            @open="x => store.openSheet('account', { id: x })" @delete="askDelSite" @pin="togglePin" />
      <button class="reel" style="color:var(--tint)" @click="store.openSheet('pickApps', { presetId: identity.id })">
        <span class="icon" style="background:rgba(255,255,255,.08);color:var(--tint)" v-html="ICON.plus"></span>
        <span class="reel-main"><span class="reel-title" style="font-weight:500">添加网站或 App</span></span>
      </button>
    </div>
  </div>

  <div class="sheet-body" v-else-if="account">
    <div class="cine" v-html="cineAccount"></div>
    <div class="actions">
      <a v-if="domain" class="action" :href="`https://${domain}`" target="_blank" rel="noopener" v-html="ICON.open + '打开网站'"></a>
      <button v-else class="action" disabled style="opacity:.35" v-html="ICON.open + '打开网站'"></button>
      <button class="action" @click="store.openSheet('accountForm', { id: account.id })" v-html="ICON.edit + '编辑'"></button>
      <button class="action destructive" @click="askDelAccount" v-html="ICON.trash + '删除'"></button>
    </div>
    <div class="sec-title">注册或绑定用的</div>
    <div class="group">
      <button v-for="i in ids" :key="i.id" class="cell" @click="store.openSheet('identity', { id: i.id })">
        <span v-html="idIcon(i)"></span>
        <span class="cell-main"><span class="cell-title">{{ display(i, store.ui.privacy) }}</span>
          <span v-if="i.label" class="cell-sub">{{ lbl(i.label, store.ui.hideNames) }}</span></span>
        <span v-html="ICON.chev"></span>
      </button>
      <div v-if="!ids.length" class="cell" style="color:var(--secondary)">还没有选择邮箱或手机号</div>
    </div>
    <template v-if="account.notes"><div class="sec-title">备注</div><div class="notes">{{ account.notes }}</div></template>
    <p class="hint" style="margin-top:16px">添加于 {{ new Date(account.createdAt || Date.now()).toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }) }}</p>
  </div>
</template>
