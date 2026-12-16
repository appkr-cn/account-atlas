// 操作演示（对齐上游 2.5）：聚光灯引导层直接盖在真实界面上，跟着用户操作自动推进。
// 运行在沙箱数据（一张「示例邮箱」）上：touring 期间不落盘、不同步，结束后恢复真实数据。
import { COLORS } from './constants.js';
import { uid } from './utils.js';

let realState = null, timer = 0, layer = null, k = 0, first = false, storeRef = null;

const $ = s => document.querySelector(s);
const STEPS = [
  {
    sel: () => document.querySelector('.view.active .block-head .pill-btn'),
    t: '点右侧的「添加」',
    b: '给当前选中的身份卡添加网站或 App，先点一下它试试。这是演示，不会保存。',
    done: s => s.sheet?.type === 'pickApps',
  },
  {
    sel: () => document.querySelector('.sheet.open .app'),
    t: '点一个 App 选上它',
    b: '从平台库挑一个常用网站或 App，可以多选，一次加进去。',
    done: s => !!document.querySelector('.sheet.open .app.picked'),
  },
  {
    sel: () => document.querySelector('#savePickApps'),
    t: '点「添加」保存',
    b: '就记在这个身份下面了。',
    done: s => s.accounts.length > 0,
  },
  {
    sel: null,
    t: '它已经连到关系图上了',
    b: '以后换手机号、注销邮箱前，来关系图看一眼牵连了哪些 App。演示数据会在结束时清掉。',
    done: () => false,
  },
];

function realHasReal() {
  return !!realState && [...(realState.identities || []), ...(realState.accounts || [])].some(x => x.demo !== true);
}

function paint() {
  if (!layer) return;
  const st = STEPS[k], el = st.sel && st.sel(), hole = layer.querySelector('.tour-hole'), tip = layer.querySelector('.tour-tip');
  const r = el && el.getBoundingClientRect(), ok = !!(r && r.width > 0 && r.height > 0);
  layer.classList.toggle('dim', !ok);
  if (ok) {
    const pad = 8;
    Object.assign(hole.style, {
      display: '', left: Math.max(0, r.left - pad) + 'px', top: Math.max(0, r.top - pad) + 'px',
      width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px',
    });
  } else hole.style.display = 'none';
  tip.classList.toggle('top', !ok || r.top + r.height / 2 > innerHeight / 2);
  const key = k + ':' + first;
  if (tip.dataset.k === key) return;
  tip.dataset.k = key;
  const last = k === STEPS.length - 1;
  const offer = last && first && !realHasReal() && !localStorage.getItem('atlas.sync');
  tip.innerHTML = `<div class="tour-h"><b>${st.t}</b><small>${k + 1} / ${STEPS.length}</small></div><p>${st.b}</p>
    <div class="tour-a">${last
      ? `${offer ? '<button data-tour="demo">载入示例看看</button>' : ''}<button class="tour-go" data-tour="done">完成</button>`
      : '<button data-tour="skip">跳过演示</button>'}</div>`;
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    tip.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.32,.72,0,1)' });
  }
}

function tick() {
  if (!realState || !storeRef) return;
  const s = storeRef;
  while (k < STEPS.length - 1 && STEPS[k].done(s)) {
    k++;
    if (k === STEPS.length - 1) { s.closeSheet(); s.setTab('graph'); }
  }
  if (k === 1 && s.sheet?.type !== 'pickApps') k = 0;
  if (k === 2 && s.sheet?.type !== 'pickApps') k = 1;
  if (k === 2 && !document.querySelector('.sheet.open .app.picked')) k = 1;
  paint();
}

export const Tour = {
  isOn: () => !!realState,
  start(store, firstRun = false) {
    if (realState) return;
    storeRef = store; first = !!firstRun; k = 0;
    store.closeSheet();
    realState = JSON.parse(JSON.stringify({
      identities: store.identities, accounts: store.accounts,
      deleted: store.deleted, catMap: store.catMap,
      kind: store.ui.kind, active: store.ui.active,
    }));
    store.touring = true;
    store.identities = [{ id: uid(), type: 'email', value: 'me@example.com', label: '示例邮箱', color: COLORS[0], notes: '', demo: true }];
    store.accounts = []; store.deleted = {}; store.ui.revealed = [];
    store.setTab('home'); store.setKind('email'); store.setActive(0);
    layer = document.createElement('div');
    layer.id = 'tourLayer';
    layer.innerHTML = '<div class="tour-hole"></div><div class="tour-tip"></div>';
    layer.addEventListener('click', e => {
      const b = e.target.closest('[data-tour]');
      if (b) Tour.finish(b.dataset.tour === 'demo');
    });
    document.body.appendChild(layer);
    tick();
    timer = setInterval(tick, 150);
  },
  finish(demoAfter = false) {
    if (!realState || !storeRef) return;
    const s = storeRef;
    clearInterval(timer); timer = 0;
    layer?.remove(); layer = null;
    s.closeSheet();
    const r = realState; realState = null; storeRef = null;
    s.identities = r.identities; s.accounts = r.accounts;
    s.deleted = r.deleted; s.catMap = r.catMap;
    s.touring = false;
    try { localStorage.setItem('atlas.tourDone', '1'); } catch {}
    s.setTab('home'); s.setKind(r.kind); s.setActive(r.active);
    if (demoAfter) s.loadDemo(); else s.save();
  },
};