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

function openIdentity(id) { store.openSheet('identity', { id }); }
function openAccount(id) { store.openSheet('account', { id }); }
// 右侧「添加」：给当前选中的身份卡批量绑定应用；没有当前身份时先引导添加身份
function addAccount() {
  const cur = store.current;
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
        <div><h2>全部网站与 App</h2><p class="block-sub">共 {{ store.sortedAccounts.length }} 个，点开即可编辑</p></div>
        <button class="pill-btn" @click="addAccount" v-html="ICON.plus + '添加'"></button>
      </div>
      <div class="panel"><div class="grid" id="grid">
        <AppTile v-for="a in store.sortedAccounts" :key="a.id" :account="a" @open="openAccount" />
        <div v-if="!store.sortedAccounts.length" class="grid-empty">还没有网站，点右上角「添加」开始。</div>
      </div></div>
    </div>
  </section>
</template>
