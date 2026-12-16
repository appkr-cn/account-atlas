// 全局动作分发：顶部「...」菜单与设置页复用同一套逻辑
import { Tour } from './tour.js';

export function runAction(act, store, fileInput) {
  switch (act) {
    case 'settings': store.setTab('settings'); break;
    case 'order': store.openSheet('order'); break;
    case 'privacy':
      store.setPrivacy(!store.ui.privacy);
      store.showToast(store.ui.privacy ? '已开启默认隐藏账号' : '已关闭默认隐藏账号，卡面显示完整值');
      break;
    case 'hideNames':
      store.setHideNames(!store.ui.hideNames);
      store.showToast(store.ui.hideNames ? '已隐藏用户名和标签' : '已显示用户名和标签');
      break;
    case 'theme':
      store.setTheme(store.ui.theme === 'light' ? 'dark' : 'light');
      break;
    case 'export': store.openSheet('export'); break;
    case 'import': fileInput?.click(); break;
    case 'restore': store.restoreData(); break;
    case 'share': store.openSheet('share'); break;
    case 'tour': store.setTab('home'); Tour.start(store); break;
    case 'demo':
      store.openSheet('confirm', {
        title: '载入示例数据？', message: '会加入几个虚构的邮箱、手机号和 App，都带示例标记，「清除示例数据」只会删掉它们。', ok: '载入', danger: false,
        fn: () => { store.closeSheet(); store.loadDemo(); },
      });
      break;
    case 'demoClear':
      store.openSheet('confirm', {
        title: '清除示例数据', message: '只删除带示例标记的身份和网站，你自己的数据不受影响。', ok: '清除', danger: false,
        fn: () => { store.closeSheet(); store.clearDemo(); },
      });
      break;
    case 'wipe':
      store.openSheet('confirm', {
        title: '清空全部数据', message: '删除所有邮箱、手机号与网站记录，操作前会自动留下恢复点，也可以点提示条撤销。', ok: '清空', danger: true,
        fn: () => { store.closeSheet(); store.wipe(); },
      });
      break;
    case 'sync': store.openSheet('sync'); break;
    default: break;
  }
}