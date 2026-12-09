<script setup>
import { computed, ref } from 'vue';
import { useAtlas } from '../stores/atlas.js';
import { ICON } from '../core/constants.js';
import { display, idIcon, typeName } from '../core/utils.js';
import SheetBar from '../components/SheetBar.vue';

const store = useAtlas();
const type = computed(() => store.sheet?.type);
const p = computed(() => store.sheet?.payload || {});
const list = ref([...store.identities]);

function move(k, d) {
  const j = k + d;
  if (j < 0 || j >= list.value.length) return;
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
    <div class="alert"><h3>{{ p.title }}</h3><p>{{ p.text }}</p></div>
    <div class="alert-actions">
      <button class="destructive" id="cOk" @click="p.fn?.()">{{ p.label }}</button>
      <button @click="store.closeSheet()">取消</button>
    </div>
  </div>

  <!-- 卡片顺序 -->
  <template v-else-if="type === 'order'">
    <SheetBar left="取消" title="调整卡片顺序" right="完成" right-id="saveOrder" @action="saveOrder" />
    <div class="sheet-body">
      <p class="hint" style="margin:2px 4px 12px">用上下箭头调整首页卡片的排列顺序。</p>
      <div class="group">
        <div v-for="(i, k) in list" :key="i.id" class="cell">
          <span v-html="idIcon(i)"></span>
          <span class="cell-main"><span class="cell-title">{{ i.label || display(i, store.ui.privacy) }}</span>
            <span class="cell-sub">{{ typeName(i) }}</span></span>
          <button class="mini-btn" :disabled="k === 0" @click="move(k, -1)">↑</button>
          <button class="mini-btn" :disabled="k === list.length - 1" @click="move(k, 1)">↓</button>
        </div>
        <div v-if="!list.length" class="cell" style="color:var(--secondary)">还没有邮箱或手机号</div>
      </div>
    </div>
  </template>

  <!-- 加密同步（保留入口） -->
  <div v-else-if="type === 'sync'" class="sheet-body">
    <div class="sec-title">加密同步</div>
    <div class="group"><div class="cell"><span class="cell-main"><span class="cell-title">未开启</span>
      <span class="cell-sub">数据仅保存在这台设备；可用「导出备份 / 导入备份」在多设备间迁移。</span></span></div></div>
    <p class="hint" style="margin-top:14px">端到端加密同步的接入方式见产品技术方案「后续演进建议」。</p>
  </div>
</template>

<style scoped>
.mini-btn { width: 32px; height: 32px; border-radius: 10px; background: rgba(255,255,255,.08); color: var(--tint, #0a84ff); font-size: 16px; flex: none; }
.mini-btn:disabled { opacity: .3; }
</style>
