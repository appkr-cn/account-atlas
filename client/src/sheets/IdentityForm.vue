<script setup>
import { computed, reactive, ref } from 'vue';
import { useAtlas } from '../stores/atlas.js';
import { KINDS, COLORS, LOGIN, LOGIN_PROVS, ICON } from '../core/constants.js';
import { skin, provOf, display, esc, uid, lbl } from '../core/utils.js';
import { bindIds, setBinds, idKey, normEmail, normPhone } from '../core/catalog.js';
import { picUrl, picId, makeBg } from '../core/backgrounds.js';
import SheetBar from '../components/SheetBar.vue';
import WalletCard from '../components/WalletCard.vue';

const store = useAtlas();
const pid = computed(() => store.sheet?.payload?.id);
const existing = computed(() => pid.value ? store.idById(pid.value) : null);
const startColor = existing.value?.color || (existing.value?.type === 'login' ? LOGIN[provOf(existing.value)].color : COLORS[store.identities.length % COLORS.length]);
const f = reactive({
  type: KINDS.includes(existing.value?.type) ? existing.value.type : (KINDS.includes(store.sheet?.payload?.presetType) ? store.sheet.payload.presetType : 'email'),
  value: existing.value?.value || '', label: existing.value?.label || '', notes: existing.value?.notes || '',
  color: startColor, esim: existing.value?.esim === true,
  apple: existing.value?.apple === true,
  provider: KINDS.includes(store.sheet?.payload?.presetType) ? LOGIN_PROVS[0] : (LOGIN_PROVS.includes(existing.value?.provider) ? existing.value.provider : 'wechat'),
  addNew: false, viaNew: '',
});
const binds = ref(existing.value ? bindIds(existing.value).filter(id => { const x = store.idById(id); return x && (x.type === 'email' || x.type === 'phone'); }) : []);
let touched = !!existing.value && !(f.type === 'login' && f.color === LOGIN[f.provider]?.color);

// 卡片背景：当前选中的自己的图片（data URL）或其他设备上的图片 id
const bgPic = ref(existing.value ? picUrl(existing.value.pic) : '');
let picKeep = existing.value?.pic && !bgPic.value ? existing.value.pic : '';
const bgFile = ref(null);

const PH = { email: ['地址', 'name@example.com', 'email'], phone: ['号码', '+86 138 0000 0000', 'tel'] };
const ph = computed(() => f.type === 'login' ? [LOGIN[f.provider].field, LOGIN[f.provider].ph, 'text'] : PH[f.type]);
const palette = computed(() => {
  const p = f.type === 'login'
    ? [LOGIN.wechat.color, LOGIN.qq.color, LOGIN.facebook.color, ...COLORS]
    : (f.apple ? ['#1d1d1f', ...COLORS] : [...COLORS]);
  return p.includes(f.color) ? p : [f.color, ...p];
});
const viaOpts = computed(() => store.identities.filter(x => (x.type === 'email' || x.type === 'phone') && x.id !== pid.value));
const previewIdentity = computed(() => ({
  id: '_preview', type: f.type, value: f.value.trim() || ph.value[1].split(' ')[0],
  label: f.label.trim(), color: f.color, notes: f.notes.trim(),
  _bg: bgPic.value || '',
  ...(f.type === 'phone' && f.esim ? { esim: true } : {}),
  ...(f.type !== 'login' && f.apple ? { apple: true } : {}),
  ...(f.type === 'login' ? { provider: f.provider, ...setBinds({}, binds.value) } : {}),
}));

function repaintType(t) {
  f.type = t;
  if (!touched) f.color = t === 'login' ? LOGIN[f.provider].color : (existing.value && existing.value.type !== 'login' ? existing.value.color : COLORS[store.identities.length % COLORS.length]);
}
function pickProvider(p) {
  f.provider = p;
  if (!touched) f.color = LOGIN[p].color;
}
function pickColor(c) { f.color = c; touched = true; }
function toggleApple(v) {
  f.apple = v;
  if (!touched) f.color = v ? '#1d1d1f' : (existing.value?.color || COLORS[store.identities.length % COLORS.length]);
}
function toggleBind(id) {
  const k = binds.value.indexOf(id);
  if (k >= 0) binds.value.splice(k, 1); else binds.value.push(id);
  f.addNew = false;
}
async function onBgFile(e) {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  try { bgPic.value = await makeBg(file); picKeep = ''; }
  catch { store.showToast('这张图片打不开'); }
}
function clearBg() { bgPic.value = ''; picKeep = ''; }

async function save() {
  const value = f.value.trim();
  const isMail = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
  const digits = v => v.replace(/\D/g, '').length >= 5;
  const ok = f.type === 'email' ? isMail(value)
    : f.type === 'phone' ? digits(value)
    : f.provider === 'wechat' ? value.length >= 1
    : f.provider === 'qq' ? /^\d{5,12}$/.test(value.replace(/\s/g, '')) || isMail(value)
    : value.length >= 1 && (!value.includes('@') || isMail(value));
  if (!ok) {
    store.showToast(f.type === 'email' ? '邮箱地址格式不对'
      : f.type === 'phone' ? '手机号至少要 5 位数字'
      : f.provider === 'wechat' ? '填一下微信号'
      : f.provider === 'qq' ? 'QQ 号是 5 到 12 位数字，或填 QQ 邮箱'
      : '填一下 WhatsApp 号、邮箱或手机号');
    return;
  }
  // 同一邮箱 / 手机号 / 微信 / QQ 只能有一张卡
  const key = idKey({ type: f.type, provider: f.provider, value });
  if (key && store.identities.some(x => x.id !== pid.value && idKey(x) === key)) {
    store.showToast('这个身份已经添加过了'); return;
  }
  // 新的绑定号码：可选
  const bindList = [...binds.value];
  let newVia = null;
  if (f.type === 'login' && f.addNew && f.viaNew.trim()) {
    const v = f.viaNew.trim();
    const t = isMail(v) ? 'email' : (digits(v) ? 'phone' : '');
    if (!t) { store.showToast('新的绑定号码要填邮箱或手机号'); return; }
    const k2 = idKey({ type: t, value: v });
    const hit = store.identities.find(x => idKey(x) === k2);
    if (hit) bindList.push(hit.id);
    else {
      newVia = { id: uid(), type: t, value: v, label: '', color: COLORS[store.identities.length % COLORS.length], notes: '' };
      bindList.push(newVia.id);
    }
  }
  // QQ 邮箱与已有邮箱自动绑定
  if (f.type === 'login' && f.provider === 'qq' && value.includes('@')) {
    const hit = store.identities.find(x => x.id !== pid.value && x.type === 'email' && normEmail(x.value) === normEmail(value));
    if (hit && !bindList.includes(hit.id)) bindList.push(hit.id);
  }

  const data = { type: f.type, value, label: f.label.trim(), color: f.color, notes: f.notes.trim() };
  if (f.type === 'email' && f.apple) data.apple = true;
  if (f.type === 'phone' && f.esim) data.esim = true;
  if (f.type === 'login') {
    data.provider = f.provider;
    Object.assign(data, setBinds({}, bindList));
  }
  // 卡片背景
  if (bgPic.value) {
    try {
      const id = await picId(bgPic.value);
      data.pic = id;
      if (!picUrl(id)) localStorage.setItem('atlas.pic.' + id, bgPic.value);
    } catch { store.showToast('图片太大，存不下，换一张小一点的'); return; }
  } else if (picKeep) data.pic = picKeep;

  const id = existing.value?.id;
  if (newVia) store.identities.push(newVia);
  if (existing.value) store.updIdentity(id, data);
  else {
    const nid = uid();
    store.identities.push({ id: nid, ...data, ...(f.type === 'login' ? setBinds({ id: nid }, bindList) : {}) });
    store.save();
    if (store.ui.kind !== data.type) store.setKind(data.type);
    const idx = store.kindDeck.findIndex(x => x.id === nid);
    if (idx >= 0) store.setActive(idx);
  }
  store.closeSheet();
  store.showToast(existing.value ? '已保存' : '已添加身份');
}
</script>

<template>
  <SheetBar left="取消" :title="existing ? '编辑身份' : '新身份'" :right="existing ? '保存' : '添加'"
            right-id="saveIdentity" @action="save" />
  <div class="sheet-body form">
    <div class="preview"><WalletCard :identity="previewIdentity" static preview /></div>
    <div class="seg-inline three" :style="{ '--k': KINDS.indexOf(f.type) }">
      <span class="thumb"></span>
      <button v-for="t in KINDS" :key="t" :class="{ on: f.type === t }" @click="repaintType(t)">
        {{ t === 'email' ? '邮箱' : t === 'phone' ? '手机号' : '社交账号' }}
      </button>
    </div>
    <div v-if="f.type === 'login'" class="prov-pills">
      <button v-for="p in LOGIN_PROVS" :key="p" :data-p="p" :class="{ on: f.provider === p }" @click="pickProvider(p)" v-html="`${ICON[p]}${LOGIN[p].short}`"></button>
    </div>
    <div class="group" style="margin-top:16px">
      <div class="field"><label>{{ ph[0] }}</label>
        <input v-model="f.value" :inputmode="ph[2]" :placeholder="ph[1]" autocapitalize="off" spellcheck="false"></div>
      <div class="field"><label>标签</label><input v-model="f.label" placeholder="主力、小号、工作…"></div>
    </div>
    <div v-if="f.type !== 'login'">
      <div class="group" style="margin-top:16px">
        <div class="switch-merged">
          <label class="switch-row">
            <span v-html="ICON.apple + '也是 Apple ID'"></span>
            <input type="checkbox" class="switch" :checked="f.apple" @change="toggleApple($event.target.checked)">
          </label>
          <label v-if="f.type === 'phone'" class="switch-row">
            <span>eSIM</span>
            <input type="checkbox" class="switch" v-model="f.esim">
          </label>
        </div>
      </div>
      <p class="hint">{{ f.type === 'phone' ? 'Apple ID 用于邮箱或手机号，eSIM 没有实体卡。' : 'Apple ID 就是某个邮箱或手机号，打开这个开关就行，不用单独建卡。' }}</p>
    </div>
    <div v-if="f.type === 'login'">
      <div class="sec-title">绑定的手机号/邮箱（可多选）</div>
      <div class="group">
        <button class="check-cell" :class="{ on: !binds.length && !f.addNew }" @click="f.addNew = false; binds = []">
          <i style="background:var(--tertiary)"></i><span class="cell-main"><span class="cell-title">不绑定</span></span>
          <span v-html="ICON.tick"></span>
        </button>
        <button v-for="x in viaOpts" :key="x.id" class="check-cell" :class="{ on: binds.includes(x.id) }" :style="{ '--c': x.color }" @click="toggleBind(x.id)">
          <i></i><span class="cell-main"><span class="cell-title">{{ lbl(x.label || display(x, store.ui.privacy), store.ui.hideNames && x.label) }}</span>
            <span class="cell-sub">{{ x.type === 'phone' ? '手机号' : '邮箱' }}{{ x.label ? ' · ' + display(x, store.ui.privacy) : '' }}</span></span>
          <span v-html="ICON.tick"></span>
        </button>
        <button class="check-cell" :class="{ on: f.addNew }" @click="f.addNew = !f.addNew">
          <i style="background:var(--tint)"></i><span class="cell-main"><span class="cell-title">新的手机号或邮箱</span><span class="cell-sub">上面没有时再填</span></span>
          <span v-html="ICON.tick"></span>
        </button>
      </div>
      <div v-if="f.addNew" class="group" style="margin-top:8px">
        <div class="field"><label>号码</label><input v-model="f.viaNew" placeholder="手机号或邮箱" autocapitalize="off" spellcheck="false"></div>
      </div>
      <p class="hint">从已有的卡里选，不用再填一遍。QQ 同时绑了手机号和 QQ 邮箱，就两个都选上。</p>
    </div>
    <div class="sec-title">卡面</div>
    <div class="group"><div class="colors">
      <button v-for="c in palette" :key="c" class="color" :class="{ active: c === f.color }"
              :style="{ '--c': c, '--g': skin(c) }" :aria-label="c" @click="pickColor(c)"><span></span></button>
    </div></div>
    <div class="sec-title">卡片背景</div>
    <div class="group"><div class="bgpicks" id="bgPicks">
      <button class="bgpick" :class="{ active: !bgPic && !picKeep }" @click="clearBg"><span>无</span></button>
      <button v-if="picKeep" class="bgpick active" @click="bgPic = ''"><span>其他设备上的图片</span></button>
      <button v-if="bgPic" class="bgpick active" id="bgMyPic" :style="{ backgroundImage: `url('${bgPic}')` }" aria-label="我的图片"></button>
      <label class="bgpick add" aria-label="从相册选择">
        <span v-html="ICON.plus + `<span>${bgPic ? '换一张' : '自己的图片'}</span>`"></span>
        <input ref="bgFile" type="file" accept="image/*" hidden @change="onBgFile">
      </label>
    </div></div>
    <p class="hint">自己选的图片只保存在这个浏览器里，网页版不同步图片；卡片上会按图片自动取主题色。</p>
    <div class="sec-title">备注</div>
    <div class="group"><div class="field stack"><textarea v-model="f.notes" placeholder="运营商、是否实名、找回方式"></textarea></div></div>
    <p class="hint">不要在这里填写密码。</p>
  </div>
</template>