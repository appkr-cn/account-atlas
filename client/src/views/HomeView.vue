<script setup>
import { computed } from 'vue';
import { useAtlas } from '../stores/atlas.js';
import { ICON, KINDS } from '../core/constants.js';
import { lbl } from '../core/utils.js';
import { finalCat } from '../core/catalog.js';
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
// 首页只展示当前居中卡片独自绑定的网站与 App
const cur = computed(() => store.current);
const cardLabel = computed(() => cur.value?.label ? lbl(cur.value.label, store.ui.hideNames) : '当前卡片');
const list = computed(() => cur.value ? store.accountsOf(cur.value.id) : []);
// 按分类管理顺序给当前卡片的 App 分组
const groups = computed(() => {
  const cats = store.catNames;
  const map = new Map(cats.map(c => [c, []]));
  for (const a of list.value) {
    const c = finalCat(a, store.catMap, cats);
    if (map.has(c)) map.get(c).push(a);
  }
  return cats.map(c => [c, map.get(c)]).filter(([, arr]) => arr.length);
});
function openIdentity(id) { store.openSheet('identity', { id }); }
function openAccount(id) { store.openSheet('account', { id }); }
// 右侧「添加」：给当前居中的身份卡批量绑定应用；没有当前身份时先引导添加身份
function addAccount() {
  const curCard = store.current;
  if (curCard) { store.openSheet('pickApps', { presetId: curCard.id }); return; }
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
          <span>{{ cardLabel }} · 绑定的 App</span>
          <span class="block-count">{{ list.length }}</span>
        </h2>
        <button class="pill-btn" @click="addAccount" v-html="ICON.plus + '添加'"></button>
      </div>
      <div class="panel">
        <template v-for="[cat, group] in groups" :key="cat">
          <div class="home-cat-title">{{ cat }} <span>{{ group.length }}</span></div>
          <div class="grid">
            <AppTile v-for="a in group" :key="a.id" :account="a" @open="openAccount" />
          </div>
        </template>
        <div v-if="!list.length" class="grid-empty">{{ cur ? '这张卡还没有绑定 App，点右上角「添加」开始。' : '先添加一个身份，再给它绑定 App。' }}</div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.home-cat-title { margin: 22px 4px 12px; font-size: 13px; font-weight: 600; color: var(--secondary); letter-spacing: .01em; }
.home-cat-title:first-child { margin-top: 2px; }
.home-cat-title span { margin-left: 3px; font-size: 12px; font-weight: 500; color: var(--tertiary); }
</style>
