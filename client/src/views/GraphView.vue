<script setup>
// 关系图：完整复刻原版布局与交互（身份卡片 / 网站节点 / 连线 / 点击聚焦 / 入场动画）
// 注意：全局样式里有 svg{width:22px;height:22px}（图标用），因此画布 SVG 必须用内联 style 指定尺寸，
// 否则会被压成 22×22 而"看不见"。旧版正是用 style="width:Wpx;height:Hpx" 规避的。
import { computed, ref, onMounted, onBeforeUnmount, watch, nextTick } from 'vue';
import { useAtlas } from '../stores/atlas.js';
import { display, esc, zh, skin, idGlyph, favIcon, hd } from '../core/utils.js';
import { ICON, KINDS } from '../core/constants.js';

const store = useAtlas();
const boxEl = ref(null);
const W = ref(Math.max(300, (typeof window !== 'undefined' ? window.innerWidth : 420) - 40));
const sel = ref(null); // 当前聚焦的身份 id

// —— 排版尺度（与 styles.css 中 .mcard / .mapp 尺寸保持一致）——
// CARD_H=82 → 半高 41；卡片顶 = 中心 y - CARD_HALF。
// half 是布局约束用的半高（含 4px 安全余量），GAP 保证相邻卡片不相交；
// STEP 是网站节点中心间距（节点高 54，留出 12px 呼吸位）；
// LBL 为类型分组标签占位，GROUP_OFF 让标签与卡片之间留出约 14px。
const CARD_HALF = 41, half = 45, GAP = 100, LBL = 38, STEP = 66, GROUP_OFF = 72;

const measure = () => {
  const w = boxEl.value?.clientWidth;
  W.value = w && w > 100 ? w : Math.max(300, window.innerWidth - 40);
};

// —— 布局：与原版 Graph.layout() 等价（按类型排序、按关联位置取平均、最小间距、溢出回压）——
const layout = computed(() => {
  const TR = t => KINDS.indexOf(t);
  const ids = store.identities.filter(i => TR(i.type) >= 0).sort((p, q) => TR(p.type) - TR(q.type));
  const idx = id => ids.findIndex(i => i.id === id);
  const first = a => {
    const ks = (a.identityIds || []).map(idx).filter(k => k >= 0);
    return ks.length ? Math.min(...ks) : 1e3;
  };
  const apps = store.accounts.slice().sort((a, b) =>
    first(a) - first(b) || (b.identityIds?.length || 0) - (a.identityIds?.length || 0) || zh(a.name, b.name));
  const ay = {}; apps.forEach((a, k) => { ay[a.id] = k * STEP + 27; });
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
  const mx = (L + R) / 2;
  const paths = [];
  for (const p of pos) for (const a of store.accountsOf(p.i.id)) {
    const y2 = ay[a.id] ?? 0;
    paths.push({
      i: p.i.id, a: a.id, c: p.i.color,
      d: `M${L} ${p.y.toFixed(1)}C${mx} ${p.y.toFixed(1)} ${mx} ${y2.toFixed(1)} ${R - 6} ${y2.toFixed(1)}`,
    });
  }
  return { ids, apps, ay, pos, brk, H, L, R, paths };
});

const hasData = computed(() => layout.value.ids.length > 0 && layout.value.apps.length > 0);
const summary = computed(() => {
  const n = store.accounts.length;
  const multi = store.accounts.filter(a => (a.identityIds || []).length > 1).length;
  return n ? `${store.identities.length} 个身份，${n} 个网站与 App` + (multi ? `，${multi} 个绑了不止一个` : '') : '';
});
const linked = computed(() => new Set(sel.value ? store.accountsOf(sel.value).map(a => a.id) : []));

const groups = computed(() => layout.value.pos
  .map((p, k) => ({ p, k }))
  .filter(({ p, k }) => k === 0 || layout.value.brk.has(k))
  .map(({ p }) => ({
    y: p.y,
    icon: p.i.type === 'phone' ? ICON.phone : p.i.type === 'login' ? ICON.login : ICON.email,
    label: p.i.type === 'phone' ? '手机号' : p.i.type === 'login' ? '登录' : '邮箱',
    top: (p.y - GROUP_OFF) + 'px',
  })));

const cards = computed(() => layout.value.pos.map(p => ({
  i: p.i,
  count: store.accountsOf(p.i.id).length,
  glyph: idGlyph(p.i),
  main: p.i.label || display(p.i, store.ui.privacy),
  sub: p.i.label ? display(p.i, store.ui.privacy) : '',
  style: { top: (p.y - CARD_HALF) + 'px', width: layout.value.L + 'px', '--c': p.i.color, '--g': skin(p.i.color) },
})));

const appNodes = computed(() => layout.value.apps.map(a => ({
  a,
  loose: !(a.identityIds || []).length,
  icon: favIcon(a),
  handleHtml: a.handle ? `<em class="hd">${esc(hd(a.handle, store.ui.privacy))}</em>` : '',
  dots: (a.identityIds || []).length > 1
    ? (a.identityIds || []).map(id => store.idById(id)).filter(Boolean).map(i => `<i style="--c:${i.color}"></i>`).join('')
    : '',
  style: { top: (layout.value.ay[a.id] - 27) + 'px', left: layout.value.R + 'px' },
})));

function onCard(i) {
  if (sel.value === i.id) { sel.value = null; store.openSheet('identity', { id: i.id }); }
  else sel.value = i.id;
}
function onApp(a) { sel.value = null; store.openSheet('account', { id: a.id }); }
function onBox(e) { if (sel.value && !e.target.closest('.mcard,.mapp')) sel.value = null; }

// 连线入场动画（尊重系统"减少动态效果"）
async function draw() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  await nextTick();
  const ps = boxEl.value?.querySelectorAll('.threads path') || [];
  ps.forEach((p, k) => {
    const len = Math.ceil(p.getTotalLength()) + 2;
    p.animate([
      { strokeDasharray: `${len}px ${len}px`, strokeDashoffset: `${len}px` },
      { strokeDasharray: `${len}px ${len}px`, strokeDashoffset: '0px' },
    ], { duration: 700, delay: 60 + Math.min(k, 20) * 18, easing: 'cubic-bezier(.32,.72,0,1)', fill: 'backwards' });
  });
}
const onResize = () => measure();

onMounted(() => {
  measure();
  window.addEventListener('resize', onResize);
  if (store.ui.tab === 'graph') nextTick(draw);
});
onBeforeUnmount(() => window.removeEventListener('resize', onResize));
watch(() => store.ui.tab, t => {
  if (t === 'graph') { measure(); nextTick(draw); }
  else sel.value = null;
});
watch(() => [store.identities.length, store.accounts.length], () => {
  if (store.ui.tab === 'graph') nextTick(draw);
});
</script>

<template>
  <section class="view" :class="{ active: store.ui.tab === 'graph' }" data-view="graph">
    <div class="hello"><h1 class="large">关系图</h1>
      <p class="summary" id="graphSummary">{{ summary }}</p></div>

    <div class="map" id="mapBox" ref="boxEl" :class="{ focus: !!sel }" :style="{ height: layout.H + 'px' }" @click="onBox">
      <svg v-if="hasData" class="threads" :viewBox="`0 0 ${W} ${layout.H}`"
           :style="{ width: W + 'px', height: layout.H + 'px' }" aria-hidden="true">
        <path v-for="p in layout.paths" :key="p.i + '-' + p.a" :data-i="p.i" :data-a="p.a"
              :style="{ '--c': p.c }" :d="p.d" :class="{ on: sel === p.i }" />
      </svg>

      <template v-if="hasData">
        <span v-for="(g, k) in groups" :key="'g' + k" class="mgroup"
              :style="{ top: g.top, width: layout.L + 'px' }" v-html="g.icon + g.label"></span>

        <button v-for="c in cards" :key="c.i.id" class="mcard" :class="{ on: sel === c.i.id }"
                :data-map-identity="c.i.id" :style="c.style" @click.stop="onCard(c.i)">
          <span class="mk"><span v-html="c.glyph"></span><b>{{ c.count }}</b></span>
          <span class="mtxt">
            <span class="mv">{{ c.main }}</span>
            <span v-if="c.sub" class="ms">{{ c.sub }}</span>
          </span>
        </button>

        <button v-for="n in appNodes" :key="n.a.id" class="mapp"
                :class="{ loose: n.loose, on: linked.has(n.a.id) }" :data-account="n.a.id"
                :style="n.style" @click.stop="onApp(n.a)">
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

    <p class="map-tip">点身份卡片可聚焦它的连线，再点一次打开详情；点网站直接打开详情。</p>
  </section>
</template>

<style scoped>
/* 画布尺寸全部走内联 style，避免被全局 svg{22px} 覆盖；此处仅做细调 */
.map .threads { display: block; }
.mcard b { font-weight: 700; }
.mapp .mn { color: inherit; }
</style>
