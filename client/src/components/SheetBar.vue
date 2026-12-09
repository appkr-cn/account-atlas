<script setup>
import { useAtlas } from '../stores/atlas.js';
defineProps({ left: { type: String, default: '取消' }, title: String, right: String, rightId: String });
const emit = defineEmits(['action']);
const store = useAtlas();
</script>

<template>
  <div class="sheet-bar">
    <button data-sheet-left @click="store.closeSheet()">{{ left }}</button>
    <span class="t">{{ title }}</span>
    <button :id="rightId" @click="emit('action')">{{ right }}</button>
  </div>
</template>
