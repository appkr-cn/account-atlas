<script setup>
import { computed, reactive } from 'vue';
import { useAtlas } from '../stores/atlas.js';
import { KINDS, COLORS, LOGIN, ICON } from '../core/constants.js';
import { skin, provOf, display, esc } from '../core/utils.js';
import SheetBar from '../components/SheetBar.vue';
import WalletCard from '../components/WalletCard.vue';

const store = useAtlas();
const pid = computed(() => store.sheet?.payload?.id);
const existing = computed(() => pid.value ? store.idById(pid.value) : null);
const startColor = existing.value?.color || (existing.value?.type === 'login' ? LOGIN.wechat.color : COLORS[store.identities.length % COLORS.length]);
const f = reactive({
  type: KINDS.includes(existing.value?.type) ? existing.value.type : (KINDS.includes(store.sheet?.payload?.presetType) ? store.sheet.payload.presetType : 'email'),
  value: existing.value?.value || '', label: existing.value?.label || '', notes: existing.value?.notes || '',
  color: startColor, esim: existing.value?.esim === true,
  provider: provOf(existing.value || {}), via: existing.value?.via || '',
});
let touched = !!existing.value && !(f.type === 'login' && f.color === LOGIN[f.provider].color);

const PH = { email: ['地址', 'name@example.com', 'email'], phone: ['号码', '+86 138 0000 0000', 'tel'] };
const ph = computed(() => f.type === 'login'
  ? [LOGIN[f.provider].field, LOGIN[f.provider].ph, f.provider === 'apple' ? 'email' : 'text']
  : PH[f.type]);
const palette = computed(() => {
  const p = f.type === 'login' ? [LOGIN.wechat.color, LOGIN.apple.color, ...COLORS] : [...COLORS];
  return p.includes(f.color) ? p : [f.color, ...p];
});
const viaOpts = computed(() => store.identities.filter(x => (x.type === 'email' || x.type === 'phone') && x.id !== pid.value));
const previewIdentity = computed(() => ({
  id: '_preview', type: f.type, value: f.value.trim() || ph.value[1].split(' 或')[0],
  label: f.label.trim(), color: f.color, notes: f.notes.trim(),
  ...(f.type === 'phone' && f.esim ? { esim: true } : {}),
  ...(f.type === 'login' ? { provider: f.provider, ...(f.via ? { via: f.via } : {}) } : {}),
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

function save() {
  const value = f.value.trim();
  const isMail = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
  const digits = v => v.replace(/\D/g, '').length >= 5;
  const ok = f.type === 'email' ? isMail(value)
    : f.type === 'phone' ? digits(value)
    : f.provider === 'wechat' ? value.length >= 1 : isMail(value) || digits(value);
  if (!ok) {
    store.showToast(f.type === 'email' ? '邮箱地址格式不对' : f.type === 'phone' ? '手机号至少要 5 位数字' : f.provider === 'wechat' ? '填一下微信号' : 'Apple ID 是邮箱或手机号');
    return;
  }
  if (store.identities.some(x => x.id !== pid.value && x.type === f.type && (f.type !== 'login' || provOf(x) === f.provider) && x.value.toLowerCase() === value.toLowerCase())) {
    store.showToast('这个身份已经添加过了'); return;
  }
  const data = { type: f.type, value, label: f.label.trim(), color: f.color, notes: f.notes.trim() };
  if (f.type === 'phone' && f.esim) data.esim = true;
  if (f.type === 'login') { data.provider = f.provider; if (f.via) data.via = f.via; }
  if (existing.value) {
    store.updIdentity(existing.value.id, data);
  } else {
    const id = store.addIdentity(data);
    // 新增后切到对应分类，并把卡包定位到刚添加的这张卡
    if (store.ui.kind !== data.type) store.setKind(data.type);
    const idx = store.kindDeck.findIndex(x => x.id === id);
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
    <div class="preview"><WalletCard :identity="previewIdentity" static /></div>
    <div class="seg-inline three" :style="{ '--k': KINDS.indexOf(f.type) }">
      <span class="thumb"></span>
      <button v-for="t in KINDS" :key="t" :class="{ on: f.type === t }" @click="repaintType(t)">
        {{ t === 'email' ? '邮箱' : t === 'phone' ? '手机号' : '登录' }}
      </button>
    </div>
    <div v-if="f.type === 'login'" class="prov-pills">
      <button :class="{ on: f.provider === 'wechat' }" @click="pickProvider('wechat')" v-html="ICON.wechat + '微信'"></button>
      <button :class="{ on: f.provider === 'apple' }" @click="pickProvider('apple')" v-html="ICON.apple + 'Apple'"></button>
    </div>
    <div class="group" style="margin-top:16px">
      <div class="field"><label>{{ ph[0] }}</label>
        <input v-model="f.value" :inputmode="ph[2]" :placeholder="ph[1]" autocapitalize="off" spellcheck="false"></div>
      <div class="field"><label>标签</label><input v-model="f.label" placeholder="主力、小号、工作…"></div>
    </div>
    <div v-if="f.type === 'phone'">
      <div class="group" style="margin-top:16px">
        <label class="field switch-row"><span>eSIM</span><input type="checkbox" class="switch" v-model="f.esim"></label>
      </div>
      <p class="hint">eSIM 没有实体卡，换手机时记得转移。</p>
    </div>
    <div v-if="f.type === 'login'">
      <div class="sec-title">绑定的手机号/邮箱</div>
      <div class="group">
        <button class="check-cell" :class="{ on: !f.via }" @click="f.via = ''">
          <i style="background:var(--tertiary)"></i><span class="cell-main"><span class="cell-title">不绑定</span></span>
          <span v-html="ICON.tick"></span>
        </button>
        <button v-for="x in viaOpts" :key="x.id" class="check-cell" :class="{ on: f.via === x.id }" :style="{ '--c': x.color }" @click="f.via = x.id">
          <i></i><span class="cell-main"><span class="cell-title">{{ x.label || display(x, store.ui.privacy) }}</span>
            <span class="cell-sub">{{ x.type === 'phone' ? '手机号' : '邮箱' }}{{ x.label ? ' · ' + display(x, store.ui.privacy) : '' }}</span></span>
          <span v-html="ICON.tick"></span>
        </button>
      </div>
      <p class="hint">很多 App 支持用它登录，记录在这里，换手机号时能看出受影响的网站。</p>
    </div>
    <div class="sec-title">卡面</div>
    <div class="group"><div class="colors">
      <button v-for="c in palette" :key="c" class="color" :class="{ active: c === f.color }"
              :style="{ '--c': c, '--g': skin(c) }" :aria-label="c" @click="pickColor(c)"><span></span></button>
    </div></div>
    <div class="sec-title">备注</div>
    <div class="group"><div class="field stack"><textarea v-model="f.notes" placeholder="运营商、是否实名、找回方式"></textarea></div></div>
    <p class="hint">不要在这里填写密码。</p>
  </div>
</template>
