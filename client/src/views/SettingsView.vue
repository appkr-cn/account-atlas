<script setup>
import { ref } from 'vue';
import { useAtlas } from '../stores/atlas.js';
import { runAction } from '../core/actions.js';

const store = useAtlas();
const fileEl = ref(null);
const act = a => runAction(a, store, fileEl.value);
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
      <div class="cell" style="cursor:default">
        <span class="set-ic"><svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/></svg></span>
        <span class="cell-main"><span class="cell-title">网站分类</span><span class="cell-sub">分类已锁定，由平台自动确定</span></span>
        <span class="cell-detail">全部 {{ store.platforms.length }} 个平台</span>
      </div>
    </div>
    <p class="set-note">网站与 App 的分类按平台自动归类，不再支持手动移动或修改；新增网站会自动沿用所属平台的分类。</p>

    <div class="sec-title">显示与排序</div>
    <div class="group">
      <button class="cell" @click="act('order')">
        <span class="set-ic"><svg viewBox="0 0 24 24"><path d="M7 4v16M3.5 7.5 7 4l3.5 3.5M17 20V4M13.5 16.5 17 20l3.5-3.5"/></svg></span>
        <span class="cell-main"><span class="cell-title">调整卡片顺序</span><span class="cell-sub">首页邮箱与手机号卡片的排列</span></span>
        <svg class="chev" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg>
      </button>
      <button class="cell" @click="act('privacy')">
        <span class="set-ic"><svg viewBox="0 0 24 24"><path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6Z"/><circle cx="12" cy="12" r="2.5"/></svg></span>
        <span class="cell-main"><span class="cell-title">隐藏号码</span><span class="cell-sub">列表里只显示手机号后四位</span></span>
        <span class="cell-detail">{{ store.ui.privacy ? '已隐藏' : '已显示' }}</span>
      </button>
    </div>

    <div class="sec-title">数据管理</div>
    <div class="group">
      <button class="cell" data-act="export" @click="act('export')">
        <span class="set-ic"><svg viewBox="0 0 24 24"><path d="M12 15V3M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg></span>
        <span class="cell-main"><span class="cell-title">导出备份</span><span class="cell-sub">把全部数据保存为 JSON 文件</span></span>
        <svg class="chev" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg>
      </button>
      <button class="cell" @click="fileEl?.click()">
        <span class="set-ic"><svg viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg></span>
        <span class="cell-main"><span class="cell-title">导入备份</span><span class="cell-sub">从 JSON 文件恢复数据</span></span>
        <svg class="chev" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg>
      </button>
      <button class="cell" @click="act('demo')">
        <span class="set-ic"><svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h10"/></svg></span>
        <span class="cell-main"><span class="cell-title">载入示例</span><span class="cell-sub">用示例数据体验全部功能</span></span>
        <svg class="chev" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg>
      </button>
      <button class="cell destructive-cell" @click="act('wipe')">
        <span class="set-ic"><svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></span>
        <span class="cell-main"><span class="cell-title">清空全部数据</span><span class="cell-sub">删除本机所有邮箱、手机号与网站</span></span>
        <svg class="chev" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg>
      </button>
    </div>

    <div class="sec-title">其他</div>
    <div class="group">
      <button class="cell" @click="act('sync')">
        <span class="set-ic"><svg viewBox="0 0 24 24"><path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 9a4 4 0 0 1-.5 9H7Z"/></svg></span>
        <span class="cell-main"><span class="cell-title">加密同步</span><span class="cell-sub">在多个设备间同步数据</span></span>
        <span class="cell-detail">未开启</span>
      </button>
      <button class="cell" @click="act('download')">
        <span class="set-ic"><svg viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg></span>
        <span class="cell-main"><span class="cell-title">下载 App</span><span class="cell-sub">前往 GitHub Releases</span></span>
        <svg class="chev" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg>
      </button>
    </div>
    <p class="set-note">设置保存在这台设备上；导入或清空数据不会影响其他设备。</p>

    <input ref="fileEl" type="file" accept="application/json" hidden @change="onFile" />
  </section>
</template>
