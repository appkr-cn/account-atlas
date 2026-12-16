<script setup>
// 主页身份卡片轮播：完整复刻原版 coverflow（scroll 驱动 3D 层次）+ 桌面鼠标交互。
// 交互：拖动卡片 / 点非当前卡片先居中 / 左右箭头 / 圆点 / ← → 方向键 / 触控板或 Shift+滚轮原生横滑。
import { computed, ref, onMounted, onBeforeUnmount, watch, nextTick } from 'vue';
import { useAtlas } from '../stores/atlas.js';
import WalletCard from './WalletCard.vue';
import { ICON } from '../core/constants.js';

const emit = defineEmits(['open']);
const store = useAtlas();
const deck = computed(() => store.kindDeck);
// 已有任意身份时，卡包末尾常驻一张加号幽灵卡（与真实卡同尺寸、同轮播规范）
const hasGhost = computed(() => store.identities.length > 0);
const total = computed(() => deck.value.length + (hasGhost.value ? 1 : 0));
const active = computed(() => Math.max(0, Math.min(store.ui.active, Math.max(0, total.value - 1))));
const ghostWord = computed(() => ({ email: '邮箱', phone: '手机号', login: '登录' }[store.ui.kind] || '身份'));
const walletEl = ref(null);
function addIdentity() {
  // 有身份时按当前分类预设表单类型；空态没有分类上下文，走表单默认
  store.openSheet('identityForm', hasGhost.value ? { presetType: store.ui.kind } : {});
}

const ARROW_L = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>';
const ARROW_R = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>';
const calm = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

let geo = null, raf = 0, settleT = 0, ro = null;
let drag = null, suppressClick = false;

const cardEls = () => [...(walletEl.value?.querySelectorAll('.wcard') || [])];

// 让第 k 张卡片水平居中所需的 scrollLeft
function cardX(c) {
  const w = walletEl.value;
  return c.offsetLeft - w.offsetLeft - (w.clientWidth - c.offsetWidth) / 2;
}
function centerCard(k, behavior) {
  const w = walletEl.value; if (!w) return;
  const c = cardEls()[k]; if (!c) return;
  w.scrollTo({ left: Math.max(0, cardX(c)), behavior: behavior || (calm() ? 'auto' : 'smooth') });
}
function measure() {
  const w = walletEl.value;
  if (!w || store.ui.tab !== 'home') return (geo = null);
  geo = cardEls().map(c => ({ c, sheen: c.querySelector('.sheen'), x: cardX(c), wd: c.offsetWidth || 1, t: '', o: '', s: '' }));
}
// 越靠中间的卡片越大越亮，两侧卡片旋转、缩小、变暗 —— 卡片因此明显分离
function coverflow() {
  raf = 0;
  const w = walletEl.value;
  if (!w || store.ui.tab !== 'home') return;
  if (!geo) { measure(); if (!geo) return; }
  const x = w.scrollLeft;
  let best = 0, bestD = Infinity;
  geo.forEach((g, k) => {
    const d = (g.x - x) / g.wd;
    const ad = Math.min(1.6, Math.abs(d));
    const t = `perspective(1100px) rotateY(${(Math.max(-1.6, Math.min(1.6, d)) * -16).toFixed(3)}deg) scale(${(1 - ad * .12).toFixed(4)})`;
    const o = (1 - ad * .35).toFixed(4);
    const s = `translateX(${(-60 + d * -120).toFixed(2)}%)`;
    if (t !== g.t) g.c.style.transform = g.t = t;
    if (o !== g.o) g.c.style.opacity = g.o = o;
    if (g.sheen && s !== g.s) g.sheen.style.transform = g.s = s;
    if (Math.abs(d) < bestD) { bestD = Math.abs(d); best = k; }
  });
  if (total.value && best !== store.ui.active) store.setActive(best);
}
function onScroll() {
  const w = walletEl.value; if (!w) return;
  w.classList.add('moving');
  clearTimeout(settleT);
  settleT = setTimeout(() => w.classList.remove('moving'), 160);
  if (!raf) raf = requestAnimationFrame(coverflow);
}
function goTo(k) {
  if (!total.value) return;
  const n = Math.max(0, Math.min(total.value - 1, k));
  store.setActive(n);
  centerCard(n);
}
function go(d) { goTo(active.value + d); }

// —— 桌面鼠标拖拽（触屏交给原生 overflow-x / scroll-snap，保持惯性）——
function onPointerDown(e) {
  if (e.pointerType === 'touch' || e.button !== 0 || total.value < 2) return;
  const w = walletEl.value; if (!w) return;
  drag = { x: e.clientX, y: e.clientY, left: w.scrollLeft, moved: false };
}
function onPointerMove(e) {
  const w = walletEl.value;
  if (!w || !drag || e.pointerType === 'touch') return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.moved) {
    if (Math.hypot(dx, dy) < 5) return;
    if (Math.abs(dy) > Math.abs(dx) * 1.2) { drag = null; return; } // 垂直手势 → 放行页面滚动
    drag.moved = true;
    w.classList.add('dragging');
  }
  w.scrollLeft = drag.left - dx;
  e.preventDefault();
}
function onPointerUp(e) {
  const w = walletEl.value;
  if (!w || !drag) return;
  const moved = drag.moved;
  drag = null;
  w.classList.remove('dragging');
  if (!moved) return;
  suppressClick = true;
  if (!geo) measure();
  let best = 0, bd = Infinity;
  (geo || []).forEach((g, k) => { const d = Math.abs(g.x - w.scrollLeft); if (d < bd) { bd = d; best = k; } });
  centerCard(best);
  setTimeout(() => { suppressClick = false; }, 350);
}
// 拖拽结束后的 click 不能误开详情；点非当前卡片则先居中（再点一次才打开）
function onClickCapture(e) {
  const w = walletEl.value; if (!w) return;
  const card = e.target.closest?.('.wcard');
  if (!card) return;
  if (e.target.closest?.('.wc-eye')) return; // 眼睛按钮交给卡片自己处理，不触发居中/打开
  if (suppressClick) { e.stopPropagation(); e.preventDefault(); return; }
  if (card.classList.contains('ghost')) return; // 加号卡：直接触发自身点击，不走「先居中再点开」
  const k = cardEls().indexOf(card);
  if (k >= 0 && k !== active.value) {
    e.stopPropagation(); e.preventDefault();
    goTo(k);
  }
}
function onKey(e) {
  if (store.ui.tab !== 'home' || total.value < 2) return;
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
  if (document.querySelector('.sheet.open, #spotLayer.show')) return;
  if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
}
function sync() {
  geo = null;
  if (active.value !== store.ui.active) store.setActive(active.value);
  measure();
  centerCard(active.value, 'auto');
  coverflow();
}
const onResize = () => { geo = null; if (!raf) raf = requestAnimationFrame(coverflow); };

watch(() => store.ui.kind, () => { nextTick(sync); });
watch(() => deck.value.length, () => nextTick(sync));
watch(() => store.ui.tab, t => { if (t === 'home') nextTick(sync); });

onMounted(() => {
  nextTick(sync);
  window.addEventListener('pointermove', onPointerMove, { passive: false });
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  document.addEventListener('keydown', onKey);
  window.addEventListener('resize', onResize);
  if (window.ResizeObserver && walletEl.value) {
    ro = new ResizeObserver(onResize);
    ro.observe(walletEl.value);
  }
});
onBeforeUnmount(() => {
  clearTimeout(settleT);
  if (raf) cancelAnimationFrame(raf);
  ro?.disconnect();
  window.removeEventListener('pointermove', onPointerMove);
  window.removeEventListener('pointerup', onPointerUp);
  window.removeEventListener('pointercancel', onPointerUp);
  document.removeEventListener('keydown', onKey);
  window.removeEventListener('resize', onResize);
});
</script>

<template>
  <div class="wallet" id="wallet" ref="walletEl" @scroll.passive="onScroll"
       @pointerdown="onPointerDown" @click.capture="onClickCapture"
       title="拖动卡片、点击箭头或使用 ← → 方向键切换">
    <WalletCard v-for="i in deck" :key="i.id" :identity="i" @open="id => emit('open', id)" />
    <button v-if="hasGhost" type="button" class="wcard ghost" :class="{ sim: store.ui.kind === 'phone' }"
            :aria-label="`添加${ghostWord}`" @click="addIdentity">
      <div v-html="ICON.plus + '添加' + ghostWord"></div>
    </button>
    <button v-else type="button" class="wcard ghost first" aria-label="添加身份" @click="addIdentity">
      <span v-html="ICON.plus"></span>
    </button>
  </div>

  <div class="deck-nav">
    <button type="button" class="nav-btn prev" :disabled="active <= 0"
            aria-label="上一张卡片" @click="go(-1)" v-html="ARROW_L"></button>
    <div class="dots" id="dots">
      <button v-for="k in total" :key="k" type="button" class="dot"
              :class="{ on: k - 1 === active }"
              :aria-label="k - 1 < deck.length ? `第 ${k} 张卡片` : '添加身份'"
              :aria-current="k - 1 === active ? 'true' : undefined" @click="goTo(k - 1)"></button>
    </div>
    <button type="button" class="nav-btn next" :disabled="active >= total - 1"
            aria-label="下一张卡片" @click="go(1)" v-html="ARROW_R"></button>
  </div>
  <p class="deck-hint" v-if="total > 1">拖动卡片 · 点箭头或圆点 · ← → 方向键切换（Shift + 滚轮可横向滚动）</p>
</template>
