<script setup>
import { ref, watch, onBeforeUnmount } from 'vue';
import { useAtlas } from '../stores/atlas.js';

const store = useAtlas();
const show = ref(false), long = ref(false), msg = ref(''), action = ref(null);
let timer = 0;

watch(() => store.toast?.id, () => {
  const t = store.toast;
  if (!t) return;
  msg.value = t.msg; long.value = t.long; action.value = t.action;
  show.value = true;
  clearTimeout(timer);
  timer = setTimeout(() => { show.value = false; }, t.ms);
});
function run() {
  const f = action.value?.fn;
  show.value = false;
  if (f) f();
}
onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <div class="toast" :class="{ show, long }">
    <img class="ti" :src="'./icon.png'" alt="">
    <span class="tx"><span class="tn">账号星图</span><span class="tt">{{ msg }}</span></span>
    <button v-if="action" @click="run">{{ action.label }}</button>
  </div>
</template>
