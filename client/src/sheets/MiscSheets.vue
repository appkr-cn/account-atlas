<script setup>
import { computed, reactive, ref } from 'vue';
import { useAtlas } from '../stores/atlas.js';
import { ICON } from '../core/constants.js';
import { display, idIcon, typeName, lbl } from '../core/utils.js';
import { Sync, syncStatus, syncLine } from '../core/sync.js';
import { BackupCrypto } from '../core/backup.js';
import { drawShare, shareableIdentities, saveShareImage } from '../core/share.js';
import SheetBar from '../components/SheetBar.vue';

const store = useAtlas();
const type = computed(() => store.sheet?.type);
const p = computed(() => store.sheet?.payload || {});
const ORDER_TYPES = ['phone', 'email', 'login'];
const ORDER_LABELS = { phone: '手机号', email: '邮箱', login: '登录账号' };
const typeRank = t => { const n = ORDER_TYPES.indexOf(t); return n < 0 ? ORDER_TYPES.length : n; };
const list = ref([...store.identities].sort((a, b) => typeRank(a.type) - typeRank(b.type)));
const orderSections = computed(() => ORDER_TYPES.map(kind => ({
  kind, label: ORDER_LABELS[kind],
  items: list.value.map((i, k) => ({ i, k })).filter(x => x.i.type === kind),
})).filter(g => g.items.length));

// ---------- 加密同步 ----------
const PROV = {
  gitee: {
    title: 'Gitee 私人令牌', ph: '32 位私人令牌', ok: t => /^[0-9a-f]{32}$/i.test(t),
    hint: '只需要勾选 gists 权限。<a href="https://gitee.com/profile/personal_access_tokens/new" target="_blank" rel="noopener">在 Gitee 创建一个</a>，国内网络不用代理也能同步。',
  },
  github: {
    title: 'GitHub 令牌', ph: 'ghp_… 或 github_pat_…', ok: t => /^(ghp_|github_pat_|gho_)\w{20,}/.test(t),
    hint: '只需要 gist 权限。<a href="https://github.com/settings/tokens/new?scopes=gist&description=%E8%B4%A6%E5%8F%B7%E6%98%9F%E5%9B%BE%E5%90%8C%E6%AD%A5" target="_blank" rel="noopener">在 GitHub 创建一个</a>，有效期选“无期限”最省心。国内网络可能需要代理。',
  },
};
const syncOn = computed(() => syncStatus.state !== 'off');
const provider = ref(syncStatus.provider || 'gitee');
const token = ref('');
const password = ref('');
const syncBusy = ref(false);
const provInfo = computed(() => PROV[provider.value]);

async function enableSync() {
  if (syncBusy.value) return;
  const tok = token.value.trim(), pw = password.value;
  if (!provInfo.value.ok(tok)) { store.showToast('令牌格式不对'); return; }
  if (pw.length < 8) { store.showToast('同步密码至少 8 位'); return; }
  syncBusy.value = true;
  try {
    const found = await Sync.enable(tok, pw, provider.value);
    store.closeSheet();
    store.showToast(found ? '已连接，数据已合并' : '同步已开启');
  } catch (e) {
    store.showToast(e.message || '连接失败');
  } finally {
    syncBusy.value = false;
  }
}
function syncNow() { Sync.now(); }
function syncOff() {
  Sync.disable();
  store.closeSheet();
  store.showToast('已在这台设备上关闭同步，连接信息已记住');
}
async function reconnectSync() {
  if (syncBusy.value) return;
  syncBusy.value = true;
  try {
    await Sync.reconnect();
    store.showToast('已重新连接并同步');
    if (syncStatus.state !== 'error') store.closeSheet();
  } catch (e) {
    store.showToast(e.message || '重新连接失败');
  } finally { syncBusy.value = false; }
}
function forgetSync() {
  Sync.forgetSaved();
  store.showToast('已忘记保存的同步连接');
}

// ---------- 导出备份 ----------
const expEnc = ref(true);
const expP1 = ref('');
const expP2 = ref('');
const expErr = ref('');
const expBusy = ref(false);
async function doExport() {
  if (expBusy.value) return;
  expErr.value = '';
  if (expEnc.value) {
    if (expP1.value.length < 4) { expErr.value = '密码至少 4 位'; return; }
    if (expP1.value !== expP2.value) { expErr.value = '两次输入的密码不一样'; return; }
  }
  expBusy.value = true;
  try {
    await store.exportBackup(expEnc.value ? expP1.value : '');
    store.closeSheet();
  } catch (e) { expErr.value = e.message || '导出失败'; }
  finally { expBusy.value = false; }
}

// ---------- 加密备份导入 ----------
const impPw = ref('');
const impErr = ref('');
const impBusy = ref(false);
async function doImportOpen() {
  if (impBusy.value) return;
  impErr.value = '';
  if (!impPw.value) { impErr.value = '请输入备份密码'; return; }
  impBusy.value = true;
  try {
    const text = await BackupCrypto.open(p.value.env, impPw.value);
    let d;
    try { d = JSON.parse(text); } catch { throw new Error('备份内容损坏'); }
    store.closeSheet();
    store.offerImport(d);
  } catch (e) { impErr.value = e.message || '解密失败'; }
  finally { impBusy.value = false; }
}

// ---------- 分享我的星图 ----------
const shareIds = computed(() => shareableIdentities(store));
const shWithApps = shareIds.value;
const shHide = ref(true);
const shChosen = ref(new Set(shWithApps.map(i => i.id)));
const shPreview = ref('');
const shCanvas = ref(null);
const shBusy = ref(false);
let shSeq = 0;
async function redrawShare() {
  const chosen = shWithApps.filter(i => shChosen.value.has(i.id));
  const n = ++shSeq;
  try {
    const c = await drawShare(store, chosen, shHide.value);
    if (n !== shSeq) return;
    shCanvas.value = c;
    shPreview.value = c.toDataURL('image/png');
  } catch {}
}
function toggleShareId(id) {
  const s = new Set(shChosen.value);
  s.has(id) ? s.delete(id) : s.add(id);
  shChosen.value = s;
  redrawShare();
}
function toggleHide(v) { shHide.value = v; redrawShare(); }
async function shareGo() {
  if (shBusy.value) return;
  if (!shChosen.value.size) { store.showToast('选几个身份放进卡片里'); return; }
  if (!shCanvas.value) await redrawShare();
  if (!shCanvas.value) { store.showToast('图片还在生成，稍等一下'); return; }
  shBusy.value = true;
  try {
    const res = await saveShareImage(shCanvas.value);
    if (res === 'downloaded') store.showToast('图片已保存');
  } catch (e) { store.showToast(e.message || '图片没生成成功'); }
  finally { shBusy.value = false; }
}
if (type.value === 'share' && !shWithApps.length) {
  store.showToast('还没有关联了 App 的身份');
  store.closeSheet();
} else if (type.value === 'share') redrawShare();

function move(k, d) {
  const j = k + d;
  if (j < 0 || j >= list.value.length || list.value[k].type !== list.value[j].type) return;
  const arr = [...list.value];
  [arr[k], arr[j]] = [arr[j], arr[k]];
  list.value = arr;
}
function saveOrder() {
  store.snap();
  store.identities = list.value;
  store.save();
  store.closeSheet();
  store.undoToast('已更新卡片顺序');
}
</script>

<template>
  <!-- 确认弹层 -->
  <div v-if="type === 'confirm'" class="sheet-body">
    <div class="alert"><h3>{{ p.title }}</h3><p>{{ p.message || p.text }}</p></div>
    <div class="alert-actions">
      <button id="cOk" :class="{ destructive: p.danger !== false, primary: p.danger === false }" @click="p.fn?.()">{{ p.ok || p.label || '确定' }}</button>
      <button @click="p.onCancel ? p.onCancel() : store.closeSheet()">{{ p.cancel || '取消' }}</button>
    </div>
  </div>

  <!-- 卡片顺序 -->
  <template v-else-if="type === 'order'">
    <SheetBar left="取消" title="调整卡片顺序" right="完成" right-id="saveOrder" @action="saveOrder" />
    <div class="sheet-body">
      <p class="hint" style="margin:2px 4px 12px">按卡片类型分组，用上下箭头调整首页卡片的排列顺序。</p>
      <template v-for="g in orderSections" :key="g.kind">
        <div class="sec-title" style="margin:16px 4px 8px">{{ g.label }} <span style="margin-left:2px">{{ g.items.length }}</span></div>
        <div class="group">
          <div v-for="(entry, pos) in g.items" :key="entry.i.id" class="cell">
            <span v-html="idIcon(entry.i)"></span>
            <span class="cell-main"><span class="cell-title">{{ lbl(entry.i.label || display(entry.i, store.ui.privacy), store.ui.hideNames && entry.i.label) }}</span>
              <span class="cell-sub">{{ typeName(entry.i) }}</span></span>
            <button class="mini-btn" :disabled="pos === 0" @click="move(entry.k, -1)">↑</button>
            <button class="mini-btn" :disabled="pos === g.items.length - 1" @click="move(entry.k, 1)">↓</button>
          </div>
        </div>
      </template>
      <div v-if="!list.length" class="group"><div class="cell" style="color:var(--secondary)">还没有邮箱或手机号</div></div>
    </div>
  </template>

  <!-- 导出备份（可加密） -->
  <template v-else-if="type === 'export'">
    <SheetBar left="取消" title="导出备份" :right="expBusy ? '导出中…' : '导出'" right-id="expGo" @action="doExport" />
    <div class="sheet-body form">
      <div class="group">
        <label class="field switch-row chk-row">
          <span>设置密码加密</span>
          <input type="checkbox" class="switch" v-model="expEnc">
        </label>
      </div>
      <p class="hint">打开后会要求设置一个密码，导出的备份文件是加密的，别的应用打不开；导入时也需要输入这个密码。</p>
      <template v-if="expEnc">
        <div class="sec-title">备份密码</div>
        <div class="group">
          <div class="field"><label>密码（至少 4 位）</label><input id="expP1" v-model="expP1" type="password" autocomplete="new-password" placeholder="用来加密备份的密码"></div>
          <div class="field"><label>再输一次</label><input id="expP2" v-model="expP2" type="password" autocomplete="new-password" placeholder="再输一次同样的密码"></div>
        </div>
        <p class="hint">密码不会保存，也没法找回；忘记了这个备份就打不开。</p>
      </template>
      <p v-if="expErr" class="hint err">{{ expErr }}</p>
    </div>
  </template>

  <!-- 加密备份导入：输入密码 -->
  <template v-else-if="type === 'importPass'">
    <SheetBar left="取消" title="加密备份" :right="impBusy ? '解密中…' : '导入'" right-id="impGo" @action="doImportOpen" />
    <div class="sheet-body form">
      <div class="form-hero" style="--pc:#0a84ff">
        <span class="icon lg" style="background:rgba(10,132,255,.18);color:#0a84ff"><svg viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg></span>
        <b>这个备份是加密的</b>
        <p>输入导出时设置的密码即可打开</p>
      </div>
      <div class="group" style="margin-top:16px">
        <div class="field"><label>备份密码</label><input id="impPw" v-model="impPw" type="password" autocomplete="off" placeholder="导出备份时设置的密码" @keyup.enter="doImportOpen"></div>
      </div>
      <p v-if="impErr" class="hint err">{{ impErr }}</p>
    </div>
  </template>

  <!-- 分享我的星图 -->
  <template v-else-if="type === 'share'">
    <SheetBar left="取消" title="分享我的星图" :right="shBusy ? '生成中…' : '分享'" right-id="shareGo" @action="shareGo" />
    <div class="sheet-body form">
      <div class="share-prev"><img v-if="shPreview" :src="shPreview" alt="星图卡片预览"><div v-else class="share-loading">正在生成预览…</div></div>
      <div class="group" style="margin-top:16px">
        <label class="field switch-row chk-row"><span>隐藏所有账号</span><input type="checkbox" class="switch" :checked="shHide" @change="toggleHide($event.target.checked)"></label>
      </div>
      <p class="hint">打开时卡片上只有身份的种类和数量，不出现任何邮箱、手机号、QQ 号或微信号。</p>
      <div class="sec-title">包含哪些身份</div>
      <div class="group">
        <button v-for="i in shWithApps" :key="i.id" class="check-cell" :class="{ on: shChosen.has(i.id) }" @click="toggleShareId(i.id)">
          <i></i><span class="cell-main"><span class="cell-title">{{ lbl(i.label || typeName(i), store.ui.hideNames && i.label) }}</span>
            <span class="cell-sub">{{ typeName(i) }} · {{ store.accountsOf(i.id).length }} 个 App</span></span>
          <span v-html="ICON.tick"></span>
        </button>
      </div>
    </div>
  </template>

  <!-- 加密同步 -->
  <template v-else-if="type === 'sync'">
    <template v-if="!syncOn">
      <SheetBar left="关闭" title="加密同步" :right="syncBusy ? '连接中…' : '开启'" right-id="saveSync" @action="enableSync" />
      <div class="sheet-body form">
        <template v-if="syncStatus.saved">
          <div class="form-hero sync-hero" style="--pc:#0a84ff">
            <span class="icon lg sync-ic"><svg viewBox="0 0 24 24"><path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 9a4 4 0 0 1-.5 9H7Z"/></svg></span>
            <b>已保存的连接</b>
            <p>上次关闭同步时记住了 {{ syncStatus.savedProvider === 'github' ? 'GitHub' : 'Gitee' }} 连接，可一键重新连接</p>
          </div>
          <div class="group" style="margin-top:16px">
            <button class="cell" id="syncReconnect" :disabled="syncBusy" @click="reconnectSync"><span class="cell-main"><span class="cell-title tint">一键重新连接并同步</span><span class="cell-sub">不用重新填令牌和同步密码</span></span><span v-html="ICON.chev"></span></button>
            <button class="cell" id="syncForget" @click="forgetSync"><span class="cell-main"><span class="cell-title destructive-text">忘记保存的连接</span><span class="cell-sub">彻底删除本机记住的连接信息</span></span><span v-html="ICON.chev"></span></button>
          </div>
          <div class="sec-title">或连接其他账号</div>
        </template>
        <template v-else>
          <div class="form-hero sync-hero" style="--pc:#0a84ff">
            <span class="icon lg sync-ic"><svg viewBox="0 0 24 24"><path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 9a4 4 0 0 1-.5 9H7Z"/></svg></span>
            <b>在你的所有设备上同步</b>
            <p>端到端加密，只有你的同步密码能解开</p>
          </div>
        </template>
        <div class="sec-title">存放在哪里</div>
        <div class="seg prov-seg">
          <button :class="{ on: provider === 'gitee' }" @click="provider = 'gitee'">Gitee · 国内直连</button>
          <button :class="{ on: provider === 'github' }" @click="provider = 'github'">GitHub</button>
        </div>
        <div class="sec-title">{{ provInfo.title }}</div>
        <div class="group"><div class="field"><input id="sTok" v-model="token" type="password" :placeholder="provInfo.ph" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"></div></div>
        <p class="hint" v-html="provInfo.hint"></p>
        <div class="sec-title">同步密码</div>
        <div class="group"><div class="field"><input id="sPw" v-model="password" type="password" placeholder="至少 8 位，所有设备填同一个" autocomplete="new-password"></div></div>
        <p class="hint">同步密码不会上传，也没法找回。忘了它，云端数据就打不开了，本机数据不受影响。</p>
        <p class="hint">网页版受浏览器跨域限制，支持 Gitee / GitHub 私密 Gist；同一套加密格式也兼容上游网页版。</p>
      </div>
    </template>
    <template v-else>
      <SheetBar left="关闭" title="加密同步" right="立即同步" right-id="syncNow" @action="syncNow" />
      <div class="sheet-body form">
        <div class="form-hero sync-hero" style="--pc:#0a84ff">
          <span class="icon lg sync-ic"><svg viewBox="0 0 24 24"><path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 9a4 4 0 0 1-.5 9H7Z"/></svg></span>
          <b>加密同步已开启</b>
          <p class="sync-state" :class="syncStatus.state">{{ syncLine() }}</p>
        </div>
        <div class="group">
          <button class="cell" @click="syncNow"><span class="cell-main"><span class="cell-title tint">立即同步</span></span></button>
        </div>
        <p class="hint">数据在这台设备上用你的同步密码加密，再存进你 {{ syncStatus.provider === 'gitee' ? 'Gitee' : 'GitHub' }} 账号里的一个私密代码片段。平台和任何人都只能看到乱码。在另一台设备上打开“同步”，选同一个平台，填同一个令牌和同步密码，就会自动合并。</p>
        <div class="group">
          <button class="cell" @click="syncOff"><span class="cell-main"><span class="cell-title destructive-text">在这台设备上关闭同步</span></span></button>
        </div>
        <p class="hint">关闭只影响这台设备，云端的加密数据和本机数据都会保留；连接信息会记住，之后可以一键重新连接。</p>
      </div>
    </template>
  </template>
</template>

<style scoped>
.mini-btn { width: 32px; height: 32px; border-radius: 10px; background: rgba(255,255,255,.08); color: var(--tint, #0a84ff); font-size: 16px; flex: none; }
.mini-btn:disabled { opacity: .3; }
.share-loading { width: min(320px, 100%); min-height: 200px; border-radius: 24px; display: grid; place-items: center; background: rgba(127,127,127,.1); color: var(--secondary); font-size: 14px; }
</style>