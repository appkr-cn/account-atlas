<script setup>
import { computed } from 'vue';
import { useAtlas } from '../stores/atlas.js';
import { ICON, KINDS } from '../core/constants.js';
import AppTile from '../components/AppTile.vue';
import WalletDeck from '../components/WalletDeck.vue';

const store = useAtlas();
const kinds = KINDS;
const kindNames = { email: [ICON.email, '邮箱'], phone: [ICON.phone, '手机号'], login: [ICON.login, '登录'] };
const kindIndex = computed(() => KINDS.indexOf(store.ui.kind));
const countOf = t => store.identities.filter(i => i.type === t).length;
const summary = computed(() => {
  const e = countOf('email'), p = countOf('phone'), l = countOf('login'), a = store.accounts.length;
  return (store.identities.length || a)
    ? `${e} 个邮箱、${p} 个手机号${l ? `、${l} 个登录账号` : ''}，关联着 ${a} 个网站与 App`
    : '先添加一个邮箱或手机号';
});
// 默认与点击标题时展示当前导航类型下所有身份卡绑定的网站；切换到具体卡片时只展示这张卡绑定的网站
const kindLabel = computed(() => ({ email: '邮箱', phone: '手机号', login: '登录' }[store.ui.kind] || '身份'));
const hasKind = computed(() => store.identities.some(i => i.type === store.ui.kind));
const kindIds = computed(() => new Set(store.identities.filter(i => i.type === store.ui.kind).map(i => i.id)));
const focus = computed(() => {
  const id = store.ui.homeFilter;
  if (!id) return null;
  const i = store.idById(id);
  return i && i.type === store.ui.kind ? i : null;
});
const list = computed(() => {
  if (focus.value) return store.accountsOf(focus.value.id);
  if (!hasKind.value) return store.sortedAccounts;
  const ids = kindIds.value;
  return store.sortedAccounts.filter(a => (a.identityIds || []).some(x => ids.has(x)));
});
function showAll() { store.ui.homeFilter = null; }

function openIdentity(id) { store.openSheet('identity', { id }); }
function openAccount(id) { store.openSheet('account', { id }); }
// 右侧「添加」：给当前选中的身份卡批量绑定应用；没有当前身份时先引导添加身份
function addAccount() {
  const cur = focus.value || store.current;
  if (cur) { store.openSheet('pickApps', { presetId: cur.id }); return; }
  store.showToast('先添加一个身份');
  store.openSheet('identityForm', {});
}
</script>

<template>
  <section class="view" :class="{ active: store.ui.tab === 'home' }" data-view="home">
    <div class="hello"><h1 class="large">账号</h1><p class="summary">{{ summary }}</p></div>

    <div class="kind-seg" v-if="store.identities.length" :style="{ '--k': kindIndex }">
      <span class="thumb"></span>
      <button v-for="t in kinds" :key="t" :data-kind="t" :class="{ on: store.ui.kind === t }"
              v-html="kindNames[t][0] + kindNames[t][1] + `<b>${countOf(t)}</b>`"
              @click="store.setKind(t)"></button>
    </div>

    <WalletDeck @open="openIdentity" />

    <div class="block">
      <div class="block-head">
        <h2>
          <button type="button" class="block-title-btn" :title="focus ? `点击查看全部${kindLabel}账号绑定的网站与 App` : undefined" @click="showAll">全部网站与 App</button>
          <span class="block-count">{{ list.length }}</span>
        </h2>
        <button class="pill-btn" @click="addAccount" v-html="ICON.plus + '添加'"></button>
      </div>
      <div class="panel"><div class="grid" id="grid">
        <AppTile v-for="a in list" :key="a.id" :account="a" @open="openAccount" />
        <div v-if="!list.length" class="grid-empty">{{ focus ? '这张卡还没有绑定网站或 App，点右上角「添加」开始。' : (hasKind ? `${kindLabel}账号还没有绑定网站或 App，点右上角「添加」开始。` : '还没有网站，点右上角「添加」开始。') }}</div>
      </div></div>
    </div>
  </section>
</template>
