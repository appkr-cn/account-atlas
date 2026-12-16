<script setup>
import { computed, ref } from 'vue';
import { useAtlas } from '../stores/atlas.js';
import { runAction } from '../core/actions.js';
import { syncShort } from '../core/sync.js';

const store = useAtlas();
const fileEl = ref(null);
const act = a => runAction(a, store, fileEl.value);
function clearDemoData() {
  if (!store.hasDemo) { store.showToast('当前没有示例数据'); return; }
  act('demoClear');
}
const syncText = computed(() => syncShort());
function onFile(e) {
  const f = e.target.files?.[0];
  if (f) store.importData(f);
  e.target.value = '';
}
</script>

<template>
  <section class="view settings-view" :class="{ active: store.ui.tab === 'settings' }" data-view="settings">
    <div class="hello"><h1 class="large">设置</h1><p class="summary">全局设置 · 影响所有邮箱、手机号和网站</p></div>

    <div class="sec-title">网站与分类</div>
    <div class="group">
      <button class="cell" data-act="categories" @click="store.openSheet('category')">
        <span class="set-ic"><svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/></svg></span>
        <span class="cell-main"><span class="cell-title">网站分类</span><span class="cell-sub">按平台调整分类，改后网站分组立即更新</span></span>
        <span class="cell-detail">{{ store.platforms.length ? `共 ${store.platforms.length} 个平台` : '暂无网站' }}</span>
        <svg class="chev" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg>
      </button>
    </div>
    <p class="set-note">网站与 App 默认按平台自动归类；点上方「网站分类」可为某个平台指定分类，改动会同步到该平台的全部账号，新增网站也会沿用。</p>

    <div class="sec-title">显示与排序</div>
    <div class="group">
      <button class="cell" @click="act('order')">
        <span class="set-ic"><svg viewBox="0 0 24 24"><path d="M7 4v16M3.5 7.5 7 4l3.5 3.5M17 20V4M13.5 16.5 17 20l3.5-3.5"/></svg></span>
        <span class="cell-main"><span class="cell-title">调整卡片顺序</span><span class="cell-sub">首页邮箱与手机号卡片的排列</span></span>
        <svg class="chev" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg>
      </button>
      <button class="cell" @click="act('privacy')">
        <span class="set-ic"><svg viewBox="0 0 24 24"><path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6Z"/><circle cx="12" cy="12" r="2.5"/></svg></span>
        <span class="cell-main"><span class="cell-title">默认隐藏账号</span><span class="cell-sub">卡面只显示部分号码，可点卡上的眼睛临时显示</span></span>
        <span class="cell-detail">{{ store.ui.privacy ? '已开启' : '已关闭' }}</span>
      </button>
      <button class="cell" @click="act('hideNames')">
        <span class="set-ic"><svg viewBox="0 0 24 24"><path d="M4 20a8 8 0 0 1 16 0M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z"/><path d="M4 4l16 16"/></svg></span>
        <span class="cell-main"><span class="cell-title">隐藏用户名</span><span class="cell-sub">标签和网站上的用户名显示为「首字•••」</span></span>
        <span class="cell-detail">{{ store.ui.hideNames ? '已开启' : '已关闭' }}</span>
      </button>
    </div>

    <div class="sec-title">数据管理</div>
    <div class="group">
      <button class="cell" data-act="export" @click="act('export')">
        <span class="set-ic"><svg viewBox="0 0 24 24"><path d="M12 15V3M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg></span>
        <span class="cell-main"><span class="cell-title">导出备份</span><span class="cell-sub">可设置密码加密后保存为 JSON 文件</span></span>
        <svg class="chev" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg>
      </button>
      <button class="cell" @click="fileEl?.click()">
        <span class="set-ic"><svg viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg></span>
        <span class="cell-main"><span class="cell-title">导入备份</span><span class="cell-sub">支持明文或加密的备份文件</span></span>
        <svg class="chev" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg>
      </button>
      <button v-if="store.restore" class="cell" @click="act('restore')">
        <span class="set-ic"><svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v5h5"/></svg></span>
        <span class="cell-main"><span class="cell-title">{{ store.restore.why === 'demo' ? '恢复导入示例前的数据' : store.restore.why === 'import' ? '恢复导入备份前的数据' : store.restore.why === 'wipe' ? '恢复清空前的数据' : '撤回刚才的恢复' }}</span><span class="cell-sub">恢复点保存于 {{ new Date(store.restore.at).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) }}</span></span>
        <svg class="chev" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg>
      </button>
      <button class="cell" @click="act('demo')">
        <span class="set-ic"><svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h10"/></svg></span>
        <span class="cell-main"><span class="cell-title">载入示例</span><span class="cell-sub">加入一组带示例标记的虚构数据</span></span>
        <svg class="chev" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg>
      </button>
      <button class="cell" @click="clearDemoData">
        <span class="set-ic"><svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h10"/></svg></span>
        <span class="cell-main"><span class="cell-title">清除示例数据</span><span class="cell-sub">只删除带示例标记的条目，不动你自己的数据</span></span>
        <svg class="chev" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg>
      </button>
      <button class="cell destructive-cell" @click="act('wipe')">
        <span class="set-ic"><svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></span>
        <span class="cell-main"><span class="cell-title">清空全部数据</span><span class="cell-sub">删除本机所有邮箱、手机号与网站</span></span>
        <svg class="chev" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg>
      </button>
    </div>

    <div class="sec-title">分享与引导</div>
    <div class="group">
      <button class="cell" @click="act('share')">
        <span class="set-ic"><svg viewBox="0 0 24 24"><path d="M12 3v13M8 7l4-4 4 4"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg></span>
        <span class="cell-main"><span class="cell-title">分享我的星图</span><span class="cell-sub">生成一张汇总图片，可隐藏账号值</span></span>
        <svg class="chev" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg>
      </button>
      <button class="cell" @click="act('tour')">
        <span class="set-ic"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M10 8.5 16 12l-6 3.5v-7Z"/></svg></span>
        <span class="cell-main"><span class="cell-title">操作演示</span><span class="cell-sub">用聚光灯走一遍添加网站或 App 的流程</span></span>
        <svg class="chev" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg>
      </button>
    </div>

    <div class="sec-title">其他</div>
    <div class="group">
      <button class="cell" @click="act('sync')">
        <span class="set-ic"><svg viewBox="0 0 24 24"><path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 9a4 4 0 0 1-.5 9H7Z"/></svg></span>
        <span class="cell-main"><span class="cell-title">加密同步</span><span class="cell-sub">在多个设备间同步数据</span></span>
        <span class="cell-detail">{{ syncText }}</span>
      </button>
    </div>
    <p class="set-note">设置保存在这台设备上；导入或清空数据不会影响其他设备。</p>

    <input ref="fileEl" type="file" accept="application/json" hidden @change="onFile" />
  </section>
</template>
