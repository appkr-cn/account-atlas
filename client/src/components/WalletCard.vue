<script setup>
import { computed } from 'vue';
import { poster, esc, idGlyph, isESim, carrier, display, favIcon, skin, provOf } from '../core/utils.js';
import { ICON, CHIP, ESIM, LOGIN } from '../core/constants.js';
import { useAtlas } from '../stores/atlas.js';

const props = defineProps({ identity: { type: Object, required: true }, static: Boolean });
const emit = defineEmits(['open']);
const store = useAtlas();
const i = computed(() => props.identity);
const accs = computed(() => store.accountsOf(i.value.id));
const sim = computed(() => i.value.type === 'phone');
const lg = computed(() => i.value.type === 'login');
const via = computed(() => {
  if (!lg.value || !i.value.via) return null;
  const v = store.idById(i.value.via);
  return v && (v.type === 'email' || v.type === 'phone') ? v : null;
});
const car = computed(() => sim.value ? carrier(i.value.value) : '');
const kind = computed(() => lg.value
  ? `${idGlyph(i.value)}${esc(LOGIN[provOf(i.value)].name)}${i.value.label ? `<small class="wc-lbl">${esc(i.value.label)}</small>` : ''}`
  : `${sim.value ? (isESim(i.value) ? ESIM : CHIP) : ICON.email}${esc(i.value.label || (sim.value ? '手机号' : '邮箱'))}`);
const note = computed(() => lg.value
  ? (via.value ? `绑定 ${via.value.label || display(via.value, store.ui.privacy)}` : i.value.notes || LOGIN[provOf(i.value)].name)
  : sim.value
    ? [car.value && !(i.value.notes || '').includes(car.value.slice(2)) ? car.value : '', i.value.notes].filter(Boolean).join(' · ') || '手机号'
    : i.value.notes || '邮箱');
const stack = computed(() => accs.value.slice(0, 4).map(a => favIcon(a)).join(''));
const inner = computed(() => `
  ${poster(accs.value.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)), 9)}
  <span class="sheen"></span>
  <span class="wc-top"><span class="wc-kind">${kind.value}</span><span class="wc-count"><b>${accs.value.length}</b><small>个网站与 App</small></span></span>
  <span class="wc-value">${esc(display(i.value, store.ui.privacy))}</span>
  <span class="wc-foot"><span class="wc-note">${esc(note.value)}</span><span class="stack">${accs.value.length > 4 ? `<span class="more">+${accs.value.length - 4}</span>` : ''}${stack.value}</span></span>`);
</script>

<template>
  <button class="wcard" :class="{ sim: identity.type === 'phone', login: identity.type === 'login' }"
          :data-static="static ? '' : undefined"
          :style="{ '--c': identity.color, '--g': skin(identity.color) }"
          v-html="inner" @click="static ? null : emit('open', identity.id)"></button>
</template>
