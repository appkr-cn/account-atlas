import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import './styles.css';
import { installFavFallback } from './core/utils.js';

installFavFallback();
createApp(App).use(createPinia()).mount('#app');

// 只在生产构建里注册离线壳：开发时若留着旧 Service Worker，
// 它会拦下 index.html 返回旧壳，导致刷新后整页空白。
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  if (import.meta.env.PROD) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  } else if (navigator.serviceWorker.getRegistrations) {
    // 开发环境主动注销历史遗留的 Service Worker 并清掉它的缓存
    navigator.serviceWorker.getRegistrations()
      .then(rs => Promise.all(rs.map(r => r.unregister())))
      .then(() => (window.caches ? caches.keys().then(ks => Promise.all(ks.map(k => caches.delete(k)))) : null))
      .catch(() => {});
  }
}
