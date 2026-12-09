<script setup>
import { computed, onMounted, onBeforeUnmount } from 'vue';
import { DISK } from '../core/api.js';
import { useAtlas } from '../stores/atlas.js';

// 纯状态牌：服务由项目目录的 `npm run dev`（开发）或 `npm run preview`（生产）启动，
// 网页不再提供启停开关。构建产物里 import.meta.env.PROD 为 true，据此显示当前模式。
const store = useAtlas();
let timer = 0;

const PROD = import.meta.env.PROD;
const MODE = PROD ? '生产' : '开发';
const CMD = PROD ? 'npm run preview' : 'npm run dev';

async function ping() {
  const s = await DISK.status();
  store.svc.running = !!s?.running;
  if (s?.lanIp) store.lanIp = s.lanIp;
}

const label = computed(() => store.svc.running ? `Vue 3 ${MODE}服务运行中` : `等待 ${CMD} 启动`);

onMounted(() => { ping(); timer = setInterval(ping, 4000); });
onBeforeUnmount(() => clearInterval(timer));
</script>

<template>
  <div class="svc-toggle" :class="{ on: store.svc.running, err: !store.svc.running }"
       :title="`在项目 vue-app 目录执行 ${CMD} 启动；本页不再提供启停开关`">
    <span class="svc-dot"></span><span class="svc-label">{{ label }}</span>
  </div>
</template>
