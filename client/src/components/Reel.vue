<script setup>
import { computed } from 'vue';
import { poster, favIcon, esc, hd, caps } from '../core/utils.js';
import { ICON } from '../core/constants.js';
import { useAtlas } from '../stores/atlas.js';

const props = defineProps({ account: { type: Object, required: true }, meta: { type: String, default: '' }, del: Boolean });
const emit = defineEmits(['open', 'delete']);
const store = useAtlas();
const inner = computed(() => {
  const a = props.account;
  const handle = a.handle ? `<em class="hd">${esc(hd(a.handle, store.ui.privacy || store.ui.hideNames))}</em>` : '';
  const cp = caps(a.identityIds || [], id => store.idById(id), store.ui.privacy, store.ui.hideNames) || '<span class="cap dim">未关联</span>';
  return `${poster([a], 1, 'blur')}${favIcon(a)}
    <span class="reel-main"><span class="reel-title">${esc(a.name)}${handle}</span><span class="caps">${cp}</span></span>
    ${props.meta ? `<span class="reel-meta">${esc(props.meta)}</span>` : ICON.chev}`;
});
</script>

<template>
  <div class="reel-wrap" :class="{ 'has-del': del }">
    <button class="reel" :data-account="account.id" v-html="inner" @click="emit('open', account.id)"></button>
    <button v-if="del" class="reel-del" :aria-label="`删除 ${account.name}`"
            v-html="ICON.trash" @click.stop="emit('delete', account.id)"></button>
  </div>
</template>
