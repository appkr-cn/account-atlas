<script setup>
import { computed, watch, onBeforeUnmount } from 'vue';
import { useAtlas } from '../stores/atlas.js';
import { ICON } from '../core/constants.js';
import DetailSheet from '../sheets/DetailSheet.vue';
import IdentityForm from '../sheets/IdentityForm.vue';
import AccountForm from '../sheets/AccountForm.vue';
import PickAppsSheet from '../sheets/PickAppsSheet.vue';
import MiscSheets from '../sheets/MiscSheets.vue';
import CategorySheet from '../sheets/CategorySheet.vue';

const store = useAtlas();
const MAP = {
  identity: DetailSheet, account: DetailSheet,
  identityForm: IdentityForm, accountForm: AccountForm,
  pickApps: PickAppsSheet, category: CategorySheet,
  confirm: MiscSheets, order: MiscSheets, sync: MiscSheets,
  export: MiscSheets, importPass: MiscSheets, share: MiscSheets,
};
const current = computed(() => store.sheet ? MAP[store.sheet.type] : null);
const closeX = computed(() => ['identity', 'account'].includes(store.sheet?.type));
const sheetKey = computed(() => store.sheet ? `${store.sheet.type}-${store.sheet.payload?.id || ''}` : '');

let lockY = null;
function lockScroll(on) {
  const b = document.body;
  if (on && lockY === null) {
    lockY = scrollY;
    Object.assign(b.style, { position: 'fixed', top: -lockY + 'px', left: '0', right: '0', overflow: 'hidden' });
  } else if (!on && lockY !== null) {
    Object.assign(b.style, { position: '', top: '', left: '', right: '', overflow: '' });
    scrollTo(0, lockY); lockY = null;
  }
}
watch(() => !!store.sheet, v => lockScroll(v));
onBeforeUnmount(() => lockScroll(false));
</script>

<template>
  <Teleport to="body">
    <div class="scrim" :class="{ show: !!store.sheet }" @click="store.closeSheet()"></div>
    <div class="sheet" :class="{ open: !!store.sheet }" role="dialog" aria-modal="true">
      <div class="grabber"></div>
      <div class="sheet-inner" id="sheetInner">
        <div v-if="closeX" class="sheet-bar float">
          <button class="x" aria-label="关闭" @click="store.closeSheet()" v-html="ICON.x"></button>
        </div>
        <component v-if="current" :is="current" :key="sheetKey" />
      </div>
    </div>
  </Teleport>
</template>
