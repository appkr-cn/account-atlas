<script setup>
import { computed } from 'vue';
import { favIcon, esc, hd } from '../core/utils.js';
import { ICON } from '../core/constants.js';
import { useAtlas } from '../stores/atlas.js';

const props = defineProps({ account: { type: Object, required: true }, del: Boolean });
const emit = defineEmits(['open', 'delete']);
const store = useAtlas();
const label = computed(() => props.account.handle ? hd(props.account.handle, store.ui.privacy || store.ui.hideNames) : props.account.name);
const inner = computed(() => favIcon(props.account) + `<span>${esc(label.value)}</span>`);
</script>

<template>
  <div class="app-wrap">
    <button class="app" :data-account="account.id" :title="`点开 ${account.name}`" v-html="inner" @click="emit('open', account.id)"></button>
    <button v-if="del" class="app-del" :data-del-account="account.id" :aria-label="`删除 ${account.name}`" :title="`删除 ${account.name}`"
            v-html="ICON.trash" @click.stop="emit('delete', account.id)"></button>
  </div>
</template>
