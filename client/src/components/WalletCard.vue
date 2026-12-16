<script setup>
import { computed } from 'vue';
import { poster, esc, idGlyph, isESim, carrier, display, favIcon, skin, provOf, lbl } from '../core/utils.js';
import { ICON, CHIP, ESIM, LOGIN } from '../core/constants.js';
import { bgSrc, ic } from '../core/backgrounds.js';
import { useAtlas } from '../stores/atlas.js';

const props = defineProps({ identity: { type: Object, required: true }, static: Boolean, preview: Boolean });
const emit = defineEmits(['open']);
const store = useAtlas();
const i = computed(() => props.identity);
const accs = computed(() => store.accountsOf(i.value.id));
const sim = computed(() => i.value.type === 'phone');
const lg = computed(() => i.value.type === 'login');
const via = computed(() => {
  if (!lg.value) return null;
  const b = store.bindsOf(i.value);
  if (b.length) return b[0];
  if (!i.value.via) return null;
  const v = store.idById(i.value.via);
  return v && (v.type === 'email' || v.type === 'phone') ? v : null;
});
const boundCount = computed(() => lg.value ? store.bindsOf(i.value).length : 0);
const car = computed(() => sim.value ? carrier(i.value.value) : '');
const hidden = computed(() => store.ui.privacy && !store.isRevealed(i.value.id) && !props.preview);
const bg = computed(() => bgSrc(i.value));
const color = computed(() => ic(i.value));
const kind = computed(() => {
  const hn = store.ui.hideNames;
  if (lg.value) {
    return `${idGlyph(i.value)}${esc(LOGIN[provOf(i.value)].name)}${i.value.label ? `<small class="wc-lbl">${esc(lbl(i.value.label, hn))}</small>` : ''}`;
  }
  const label = i.value.label ? lbl(i.value.label, hn) : (sim.value ? '手机号' : '邮箱');
  return `${sim.value ? (isESim(i.value) ? ESIM : CHIP) : ICON.email}${esc(label)}${i.value.apple === true ? `<span class="wc-apple" aria-label="Apple ID">${ICON.apple}</span>` : ''}`;
});
const note = computed(() => {
  const hn = store.ui.hideNames;
  if (lg.value) {
    if (via.value) {
      const name = lbl(via.value.label || (via.value.type === 'phone' ? '手机号' : '邮箱'), hn);
      return `绑定 ${name}${boundCount.value > 1 ? ` 等 ${boundCount.value} 个` : ''}`;
    }
    return i.value.notes || LOGIN[provOf(i.value)].name;
  }
  const base = sim.value
    ? [car.value && !(i.value.notes || '').includes(car.value.slice(2)) ? car.value : '', i.value.notes].filter(Boolean).join(' · ') || '手机号'
    : i.value.notes || '邮箱';
  return base;
});
const stack = computed(() => accs.value.slice(0, 4).map(a => favIcon(a)).join(''));
const eye = computed(() => {
  if (props.static || !store.ui.privacy) return '';
  const rev = store.isRevealed(i.value.id);
  return `<span class="wc-eye" role="button" tabindex="0" data-eye="${esc(i.value.id)}" aria-label="${rev ? '隐藏' : '显示'}">${rev ? ICON.eyeOff : ICON.eye}</span>`;
});
const inner = computed(() => `
  ${bg.value ? `<img class="wc-bg" src="${esc(bg.value)}" alt="" decoding="async">` : poster(accs.value.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)), 9)}
  <span class="sheen"></span>
  <span class="wc-top"><span class="wc-kind">${kind.value}</span><span class="wc-count"><b>${accs.value.length}</b><small>个网站与 App</small></span></span>
  <span class="wc-value"><span class="wc-v">${esc(display(i.value, hidden.value))}</span>${eye.value}</span>
  <span class="wc-foot"><span class="wc-note">${esc(note.value)}</span><span class="stack">${accs.value.length > 4 ? `<span class="more">+${accs.value.length - 4}</span>` : ''}${stack.value}</span></span>`);
function onClick(e) {
  const eyeEl = e.target.closest?.('.wc-eye');
  if (eyeEl) {
    e.stopPropagation();
    e.preventDefault();
    store.toggleReveal(i.value.id);
    return;
  }
  if (!props.static) emit('open', i.value.id);
}
</script>

<template>
  <button class="wcard" :class="[{ sim: identity.type === 'phone', login: identity.type === 'login', 'has-bg': !!bg }, identity.type === 'login' ? 'lg-' + provOf(identity) : '']"
          :data-static="static ? '' : undefined"
          :style="{ '--c': color, '--g': skin(color) }"
          v-html="inner" @click="onClick"></button>
</template>