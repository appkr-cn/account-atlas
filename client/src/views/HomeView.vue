<script setup>
import { computed } from 'vue';
import { useAtlas } from '../stores/atlas.js';
import { ICON, KINDS } from '../core/constants.js';
import { dayLabel } from '../core/utils.js';
import { finalCat } from '../core/catalog.js';
import AppTile from '../components/AppTile.vue';
import Reel from '../components/Reel.vue';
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
const timeline = computed(() => {
  const list = store.accounts.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 5);
  const groups = [];
  list.forEach(a => {
    const key = new Date(a.createdAt || Date.now()).toDateString();
    const g = groups.find(x => x.key === key);
    g ? g.items.push(a) : groups.push({ key, t: a.createdAt || Date.now(), items: [a] });
  });
  return groups.map(g => ({ ...g, label: dayLabel(g.t) }));
});

function openIdentity(id) { store.openSheet('identity', { id }); }
function openAccount(id) { store.openSheet('account', { id }); }
function addAccount() { store.openSheet('accountForm', { presetId: store.current?.id || '' }); }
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
        <button class="app add" @click="addAccount"><span class="icon" v-html="ICON.plus"></span><span>添加</span></button>
        <div v-if="!store.sortedAccounts.length" class="grid-empty">还没有网站，点「添加」开始。</div>
      </div></div>
    </div>

    <div class="block">
      <div class="block-head"><div><h2>最近添加</h2><p class="block-sub">按时间排列</p></div></div>
      <div class="timeline" id="timeline">
        <div v-for="g in timeline" :key="g.key" class="day">
          <div class="day-date" :class="{ today: g.label[2] }"><small>{{ g.label[0] }}</small><b>{{ g.label[1] }}</b></div>
          <div class="day-items">
            <Reel v-for="a in g.items" :key="a.id" :account="a" :meta="finalCat(a, store.catMap)" @open="openAccount" />
          </div>
        </div>
        <div v-if="!timeline.length" class="grid-empty">添加的网站会按时间出现在这里。</div>
      </div>
    </div>
  </section>
</template>
