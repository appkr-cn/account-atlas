<script setup>
// 关系图（本地尺寸 + 上游 2.9 交互）：单击卡片 / App 聚焦并把相连一方排到最上方、双击卡片只看它（zoom）、
// 聚焦 / zoom 下可打开详情、平滑过渡动画；App 节点也可聚焦。画布 SVG 尺寸用内联 style 指定。
import { computed, ref, reactive, onMounted, onBeforeUnmount, watch, nextTick } from 'vue';
import { useAtlas } from '../stores/atlas.js';
import { display, esc, zh, skin, idGlyph, favIcon, hd, lbl } from '../core/utils.js';
import { ICON, KINDS } from '../core/constants.js';
import { ic } from '../core/backgrounds.js';

const store = useAtlas();
const boxEl = ref(null);
const W = ref(Math.max(300, (typeof window !== 'undefined' ? window.innerWidth : 420) - 40));
const sel = ref(null);         // 聚焦的身份 id 或 'a:<accountId>'
const zoom = ref(false);       // 双击身份卡片后的单卡片视图
const labelsMode = ref(null);  // zoom 时只显示该类型的组标签
const displayY = ref({});      // 节点当前绘制位置（身份 id / a:<id> → y）
const displayGone = ref(new Set());
const leaving = ref(new Set());
let raf = 0, tap = null, pend = 0, resizeT = 0;
const hideTimers = new Map();

// —— 排版尺度（与 styles.css 中 .mcard / .mapp 尺寸保持一致）——
const CARD_HALF = 41, half = 45, GAP = 100, LBL = 38, STEP = 66, GROUP_OFF = 72, TOP_APP = 27, DBL = 320;

const measure = () => {
  const w = boxEl.value?.clientWidth;
  W.value = w && w > 100 ? w : Math.max(300, window.innerWidth - 40);
};

// —— 基础布局（与本地原版一致）——
const baseLayout = computed(() => {
  const TR = t => KINDS.indexOf(t);
  const ids = store.identities.filter(i => TR(i.type) >= 0).sort((p, q) => TR(p.type) - TR(q.type));
  const idx = id => ids.findIndex(i => i.id === id);
  const first = a => {
    const ks = (a.identityIds || []).map(idx).filter(k => k >= 0);
    return ks.length ? Math.min(...ks) : 1e3;
  };
  const apps = store.accounts.slice().sort((a, b) =>
    first(a) - first(b) || (b.identityIds?.length || 0) - (a.identityIds?.length || 0) || zh(a.name, b.name));
  const ay = {}; apps.forEach((a, k) => { ay[a.id] = k * STEP + TOP_APP; });
  const H0 = Math.max(apps.length * STEP, ids.length * GAP, 160);
  const pos = ids.map(i => {
    const ys = store.accountsOf(i.id).map(a => ay[a.id]).filter(v => v !== undefined);
    return { i, y: ys.length ? ys.reduce((s, v) => s + v, 0) / ys.length : H0 };
  });
  pos.sort((p, q) => TR(p.i.type) - TR(q.i.type) || p.y - q.y);
  const brk = new Set(pos.map((p, k) => k && p.i.type !== pos[k - 1].i.type ? k : -1).filter(k => k > 0));
  const minY = [];
  pos.forEach((p, k) => { minY[k] = k ? minY[k - 1] + GAP + (brk.has(k) ? LBL : 0) : half + LBL; });
  for (let k = 0; k < pos.length; k++) pos[k].y = Math.max(pos[k].y, minY[k]);
  const over = pos.length ? pos[pos.length - 1].y - (H0 - half) : 0;
  if (over > 0) for (let k = pos.length - 1; k >= 0; k--) {
    pos[k].y = Math.min(pos[k].y, k === pos.length - 1 ? H0 - half : pos[k + 1].y - GAP - (brk.has(k + 1) ? LBL : 0));
    pos[k].y = Math.max(pos[k].y, minY[k]);
  }
  const H = Math.max(H0, pos.length ? pos[pos.length - 1].y + half : 0);
  const L = Math.min(150, Math.round(W.value * .38));
  const R = L + Math.max(56, Math.round(W.value * .17));
  return { ids, apps, ay, pos, brk, H, L, R };
});

const hasData = computed(() => baseLayout.value.ids.length > 0 && baseLayout.value.apps.length > 0);
const summary = computed(() => {
  const n = store.accounts.length;
  const multi = store.accounts.filter(a => (a.identityIds || []).length > 1).length;
  return n ? `${store.identities.length} 个身份，${n} 个网站与 App` + (multi ? `，${multi} 个绑了不止一个` : '') : '';
});
const appSelId = computed(() => sel.value && String(sel.value).startsWith('a:') ? String(sel.value).slice(2) : null);

// —— 聚焦 / zoom 的目标位置 ——
function arrange(apps, linked, cy) {
  const on = apps.filter(a => linked.has(a.id)), off = apps.filter(a => !linked.has(a.id)), k = on.length, P = STEP;
  const s = Math.max(0, Math.min(apps.length - k, Math.round((cy - TOP_APP - (k * P - P) / 2) / P)));
  return [...off.slice(0, s), ...on, ...off.slice(s)];
}
const targets = computed(() => {
  const b = baseLayout.value;
  const y = new Map(), gone = new Set();
  b.pos.forEach(p => y.set(p.i.id, p.y));
  b.apps.forEach(a => y.set('a:' + a.id, b.ay[a.id]));
  const focusId = sel.value && !String(sel.value).startsWith('a:') ? String(sel.value) : null;
  const p0 = focusId ? b.pos.find(p => p.i.id === focusId) : null;
  if (!p0) return { y, gone, H: b.H, labels: null };
  const linked = new Set(store.accountsOf(p0.i.id).map(a => a.id));
  if (!zoom.value) {
    const ordered = arrange(b.apps, linked, p0.y);
    ordered.forEach((a, k) => y.set('a:' + a.id, k * STEP + TOP_APP));
    return { y, gone, H: b.H, labels: null };
  }
  b.pos.forEach(p => { if (p.i.id !== p0.i.id) gone.add(p.i.id); });
  y.set(p0.i.id, half + LBL);
  let k = 0;
  b.apps.forEach(a => {
    if (linked.has(a.id)) y.set('a:' + a.id, k++ * STEP + TOP_APP);
    else gone.add('a:' + a.id);
  });
  const H = Math.max(half + LBL + half, TOP_APP + Math.max(0, k - 1) * STEP + 27, 160);
  return { y, gone, H, labels: p0.i.type };
});

// 节点平滑动到目标位置；离开的节点先淡出再隐藏（与上游 2.9 一致的 380ms 缓动）
function applyTargets(anim = true) {
  const t = targets.value;
  const keys = [...t.y.keys()];
  const calm = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const nextGone = new Set(displayGone.value), nextLeaving = new Set(leaving.value);
  for (const k of keys) {
    if (nextLeaving.has(k)) { nextLeaving.delete(k); clearTimeout(hideTimers.get(k)); hideTimers.delete(k); }
    nextGone.delete(k);
  }
  for (const k of t.gone) {
    if (!displayGone.value.has(k)) {
      nextLeaving.add(k);
      if (!hideTimers.has(k)) hideTimers.set(k, setTimeout(() => {
        const s = new Set(displayGone.value); s.add(k); displayGone.value = s;
        const l = new Set(leaving.value); l.delete(k); leaving.value = l;
        hideTimers.delete(k);
      }, 320));
    }
  }
  displayGone.value = nextGone;
  leaving.value = nextLeaving;
  labelsMode.value = t.labels;
  cancelAnimationFrame(raf);
  const start = {};
  for (const k of keys) start[k] = displayY.value[k] ?? t.y.get(k);
  const setY = f => {
    const obj = { ...displayY.value };
    for (const k of keys) { const a = start[k], b = t.y.get(k); obj[k] = a + (b - a) * f; }
    displayY.value = obj;
  };
  if (!anim || calm) { setY(1); displayH.value = t.H; return; }
  const oldH = displayH.value;
  if (t.H > oldH) displayH.value = t.H;
  const t0 = performance.now(), D = 380, ease = x => 1 - Math.pow(1 - x, 4);
  const step = now => {
    const x = Math.min(1, (now - t0) / D);
    setY(ease(x));
    if (x < 1) raf = requestAnimationFrame(step);
    else { setY(1); displayH.value = t.H; }
  };
  raf = requestAnimationFrame(step);
}
const displayH = ref(160);
const mapHeight = computed(() => hasData.value ? displayH.value : 0);

const threads = computed(() => {
  const b = baseLayout.value, out = [];
  const appId = appSelId.value;
  const mx = (b.L + b.R) / 2;
  for (const p of b.pos) {
    if (displayGone.value.has(p.i.id)) continue;
    const y1 = displayY.value[p.i.id] ?? p.y;
    for (const a of store.accountsOf(p.i.id)) {
      if (displayGone.value.has('a:' + a.id)) continue;
      const y2 = displayY.value['a:' + a.id] ?? b.ay[a.id] ?? 0;
      out.push({
        key: p.i.id + '-' + a.id, i: p.i.id, a: a.id, c: ic(p.i),
        d: `M${b.L} ${y1.toFixed(1)}C${mx} ${y1.toFixed(1)} ${mx} ${y2.toFixed(1)} ${b.R - 6} ${y2.toFixed(1)}`,
        on: appId ? appId === a.id : sel.value === p.i.id,
        gone: leaving.value.has(p.i.id) || leaving.value.has('a:' + a.id),
      });
    }
  }
  return out;
});

const groups = computed(() => {
  const b = baseLayout.value;
  const iconOf = t => t === 'phone' ? ICON.phone : t === 'login' ? ICON.login : ICON.email;
  const nameOf = t => t === 'phone' ? '手机号' : t === 'login' ? '登录' : '邮箱';
  if (labelsMode.value) {
    const t = labelsMode.value;
    return [{ key: 'gz', icon: iconOf(t), label: nameOf(t), top: 0, gone: false }];
  }
  return b.pos.map((p, k) => ({ p, k })).filter(({ p, k }) => k === 0 || b.brk.has(k)).map(({ p, k }) => ({
    key: 'g' + k,
    icon: iconOf(p.i.type), label: nameOf(p.i.type),
    top: (displayY.value[p.i.id] ?? p.y) - GROUP_OFF,
    gone: leaving.value.has(p.i.id),
  }));
});

const cards = computed(() => {
  const b = baseLayout.value, appId = appSelId.value;
  const appAcc = appId ? store.accById(appId) : null;
  const hn = store.ui.hideNames;
  return b.pos.filter(p => !displayGone.value.has(p.i.id)).map(p => {
    const y = displayY.value[p.i.id] ?? p.y;
    const mask = store.ui.privacy && !store.isRevealed(p.i.id);
    let tag = '';
    if (p.i.type === 'login') {
      const bs = store.bindsOf(p.i);
      if (bs.length) tag = `绑定 ${lbl(bs[0].label || (bs[0].type === 'phone' ? '手机号' : '邮箱'), hn)}`;
    }
    return {
      i: p.i,
      count: store.accountsOf(p.i.id).length,
      glyph: idGlyph(p.i),
      main: p.i.label ? lbl(p.i.label, hn) : display(p.i, mask),
      sub: p.i.label ? display(p.i, mask) : '',
      apple: p.i.apple === true,
      tag,
      on: sel.value === p.i.id,
      lit: !!(appAcc && (appAcc.identityIds || []).includes(p.i.id)),
      gone: leaving.value.has(p.i.id),
      style: { top: (y - CARD_HALF) + 'px', width: b.L + 'px', '--c': ic(p.i), '--g': skin(ic(p.i)) },
    };
  });
});

const appNodes = computed(() => {
  const b = baseLayout.value, appId = appSelId.value;
  const hn = store.ui.hideNames;
  const focusId = sel.value && !String(sel.value).startsWith('a:') ? String(sel.value) : null;
  const linked = new Set(focusId ? store.accountsOf(focusId).map(a => a.id) : []);
  return b.apps.filter(a => !displayGone.value.has('a:' + a.id)).map(a => {
    const y = displayY.value['a:' + a.id] ?? b.ay[a.id];
    return {
      a,
      loose: !(a.identityIds || []).length,
      icon: favIcon(a),
      handleHtml: a.handle ? `<em class="hd">${esc(hd(a.handle, store.ui.privacy || hn))}</em>` : '',
      dots: (a.identityIds || []).length > 1
        ? (a.identityIds || []).map(id => store.idById(id)).filter(Boolean).map(i => `<i style="--c:${ic(i)}"></i>`).join('')
        : '',
      on: appId === a.id,
      lit: linked.has(a.id),
      gone: leaving.value.has('a:' + a.id),
      style: { top: (y - 27) + 'px', left: b.R + 'px' },
    };
  });
});

function onCard(id) {
  const now = performance.now();
  const dbl = tap?.id === id && now - tap.t < DBL;
  tap = dbl ? null : { id, t: now };
  clearTimeout(pend);
  if (zoom.value) {
    if (dbl) { zoom.value = false; }
    else pend = setTimeout(() => { if (zoom.value && sel.value === id) store.openSheet('identity', { id }); }, DBL);
    return;
  }
  if (dbl) { sel.value = id; zoom.value = true; }
  else sel.value = sel.value === id ? null : id;
}
function onApp(id) {
  tap = null; clearTimeout(pend);
  if (zoom.value || sel.value === 'a:' + id) store.openSheet('account', { id });
  else sel.value = 'a:' + id;
}
function onBox(e) {
  if (e.target.closest?.('.mcard,.mapp,.mback')) return;
  tap = null; clearTimeout(pend);
  if (zoom.value) zoom.value = false;
  else if (sel.value) sel.value = null;
}
function onBack() { tap = null; clearTimeout(pend); zoom.value = false; }

// 连线入场动画（尊重系统"减少动态效果"）
async function draw() {
  if (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  await nextTick();
  const ps = boxEl.value?.querySelectorAll('.threads path') || [];
  ps.forEach((p, k) => {
    if (p.classList.contains('gone')) return;
    const len = Math.ceil(p.getTotalLength()) + 2;
    p.animate([
      { strokeDasharray: `${len}px ${len}px`, strokeDashoffset: `${len}px` },
      { strokeDasharray: `${len}px ${len}px`, strokeDashoffset: '0px' },
    ], { duration: 700, delay: 60 + Math.min(k, 20) * 18, easing: 'cubic-bezier(.32,.72,0,1)', fill: 'backwards' });
  });
}

const onResize = () => { clearTimeout(resizeT); resizeT = setTimeout(() => { measure(); applyTargets(false); }, 100); };

onMounted(() => {
  measure();
  applyTargets(false);
  window.addEventListener('resize', onResize);
  if (store.ui.tab === 'graph') nextTick(draw);
});
onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize);
  cancelAnimationFrame(raf); clearTimeout(pend); clearTimeout(resizeT);
  hideTimers.forEach(t => clearTimeout(t));
});

watch([() => sel.value, () => zoom.value], () => applyTargets(true));
watch(() => baseLayout.value, b => {
  if (sel.value?.startsWith('a:')) {
    if (!store.accounts.some(a => a.id === appSelId.value)) sel.value = null;
  } else if (sel.value && !b.pos.some(p => p.i.id === sel.value)) sel.value = null;
  if (!sel.value) zoom.value = false;
  nextTick(() => { applyTargets(true); if (store.ui.tab === 'graph') draw(); });
});
watch(() => store.ui.tab, t => {
  if (t === 'graph') { measure(); nextTick(() => { applyTargets(true); draw(); }); }
  else { sel.value = null; zoom.value = false; tap = null; clearTimeout(pend); }
});
watch(zoom, v => {
  if (!v) return;
  nextTick(() => {
    const r = boxEl.value?.getBoundingClientRect();
    if (r && r.top < 60) scrollBy({ top: r.top - 90, behavior: 'smooth' });
  });
});
</script>

<template>
  <section class="view" :class="{ active: store.ui.tab === 'graph' }" data-view="graph">
    <div class="hello"><h1 class="large">关系图</h1>
      <p class="summary" id="graphSummary">{{ summary }}</p></div>

    <div class="map" id="mapBox" ref="boxEl" :class="{ focus: !!sel, zoom }" :style="{ height: mapHeight + 'px' }" @click="onBox">
      <svg v-if="hasData" class="threads" :viewBox="`0 0 ${W} ${mapHeight}`"
           :style="{ width: W + 'px', height: mapHeight + 'px' }" aria-hidden="true">
        <path v-for="p in threads" :key="p.key" :data-i="p.i" :data-a="p.a"
              :style="{ '--c': p.c }" :d="p.d" :class="{ on: p.on, gone: p.gone }" />
      </svg>

      <template v-if="hasData">
        <span v-for="g in groups" :key="g.key" class="mgroup" :class="{ gone: g.gone }"
              :style="{ top: g.top + 'px', width: baseLayout.L + 'px' }" v-html="g.icon + g.label"></span>

        <button class="mback" :class="{ show: zoom }" aria-label="返回完整关系图" @click.stop="onBack">
          <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>关闭
        </button>

        <button v-for="c in cards" :key="c.i.id" class="mcard"
                :class="{ on: c.on, lit: c.lit, gone: c.gone, sim: c.i.type === 'phone' }"
                :data-map-identity="c.i.id" :style="c.style" @click.stop="onCard(c.i.id)">
          <span class="mk">
            <span class="mk-l" v-html="c.glyph"></span><b>{{ c.count }}</b>
            <em v-if="c.apple" class="apple-tag" aria-label="Apple ID" v-html="ICON.apple"></em>
            <em v-if="c.tag" class="mtag">{{ c.tag }}</em>
          </span>
          <span class="mtxt">
            <span class="mv">{{ c.main }}</span>
            <span v-if="c.sub" class="ms">{{ c.sub }}</span>
          </span>
        </button>

        <button v-for="n in appNodes" :key="n.a.id" class="mapp"
                :class="{ loose: n.loose, on: n.on, lit: n.lit, gone: n.gone }" :data-account="n.a.id"
                :style="n.style" @click.stop="onApp(n.a.id)">
          <span v-html="n.icon"></span>
          <span class="mn">{{ n.a.name }}<span v-html="n.handleHtml"></span></span>
          <span v-if="n.dots" class="mdots" v-html="n.dots"></span>
        </button>
      </template>

      <div v-else class="empty">
        <h3>还没有可以连线的</h3>
        <p>添加一个邮箱或手机号，再给它记几个网站，这里就会连起来。</p>
        <button class="btn-filled" @click="store.openSheet(store.identities.length ? 'accountForm' : 'identityForm', {})">
          {{ store.identities.length ? '添加网站或 App' : '添加邮箱或手机号' }}
        </button>
      </div>
    </div>

    <p class="map-tip">点卡片或 App 聚焦相连的一方；双击卡片只看它，再双击返回；聚焦后点身份卡片或已选中的 App 打开详情。</p>
  </section>
</template>

<style scoped>
.map .threads { display: block; }
.mcard b { font-weight: 700; }
.mk { gap: 5px; justify-content: flex-start; }
.mk .apple-tag { display: inline-flex; align-items: center; margin-left: 0; padding: 1px 5px; border-radius: 6px; background: rgba(255,255,255,.22); }
.mk .apple-tag :deep(svg) { width: 11px; height: 11px; }
.mk .mtag { font-style: normal; font-size: 9.5px; font-weight: 600; line-height: 1.2; padding: 1px 4px; border-radius: 4px; background: rgba(255,255,255,.22); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.mapp .mn { color: inherit; }
</style>