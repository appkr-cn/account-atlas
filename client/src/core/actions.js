// 全局动作分发：顶部「...」菜单与设置页复用同一套逻辑
export function runAction(act, store, fileInput) {
  switch (act) {
    case 'settings': store.setTab('settings'); break;
    case 'order': store.openSheet('order'); break;
    case 'privacy':
      store.setPrivacy(!store.ui.privacy);
      store.showToast(store.ui.privacy ? '号码已隐藏' : '号码已完整显示');
      break;
    case 'theme':
      store.setTheme(store.ui.theme === 'light' ? 'dark' : 'light');
      break;
    case 'export': store.exportData(); break;
    case 'import': fileInput?.click(); break;
    case 'demo':
      store.openSheet('confirm', {
        title: '载入示例数据', text: '会用一组示例身份和网站替换当前数据，之后可以随时撤销。', label: '载入示例',
        fn: () => { store.loadDemo(); store.closeSheet(); },
      });
      break;
    case 'wipe':
      store.openSheet('confirm', {
        title: '清空全部数据', text: '删除这台设备上的所有邮箱、手机号与网站记录，操作可以撤销。', label: '清空',
        fn: () => { store.wipe(); store.closeSheet(); },
      });
      break;
    case 'sync': store.openSheet('sync'); break;
    case 'download': store.showToast('请在 GitHub Releases 搜索「账号星图」下载桌面版'); break;
    default: break;
  }
}
