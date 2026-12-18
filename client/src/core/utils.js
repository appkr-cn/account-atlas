// 纯函数工具层（无 DOM 状态、无 Vue 依赖），与原版 app.js 行为等价
import { SKINS, LOGIN, ICON, CHIP, ESIM, PRESETS, CATS, LEGACY_CAT } from './constants.js';

export const DAY = 864e5;
export const KEY = 'atlas.v1';
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export const esc = (s = '') => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const zh = (a, b) => String(a).localeCompare(String(b), 'zh-CN');
export const cleanDomain = d => String(d || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#]/)[0];
export const normName = n => String(n || '').trim().toLowerCase().replace(/\s+/g, '');

export const provOf = i => (i?.provider && LOGIN[i.provider] && i.provider !== 'apple') ? i.provider : 'wechat';
export const typeName = i => i.type === 'login' ? LOGIN[provOf(i)].name : i.type === 'phone' ? '手机号' : '邮箱';
// 2.5 二级隐私：隐藏用户名时，标签显示首字 + •••
export const lbl = (s, hideNames) => hideNames ? [...String(s || '')].slice(0, 1).join('') + '•••' : String(s || '');
export const skin = c => `linear-gradient(145deg, ${SKINS[c] ? SKINS[c][1] : `color-mix(in srgb, ${c} 70%, #fff) 0%, ${c} 50%, color-mix(in srgb, ${c} 70%, #000) 100%`})`;
export const idGlyph = i => i.type === 'login' ? ICON[provOf(i)] : ICON[i.type] || ICON.login;
export const isESim = i => i.type === 'phone' && i.esim === true;
export const idIcon = (i, size = '') => `<span class="icon ${size}${isESim(i) ? ' esim-ic' : ''}" style="--c:${i.color}">${isESim(i) ? 'eSIM' : idGlyph(i)}</span>`;
export const isPreset = n => PRESETS.some(p => p[0].toLowerCase() === String(n).toLowerCase());

export const customIcon = a => typeof a?.icon === 'string' && a.icon.length < 400000 && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(a.icon) ? a.icon : null;
// 预设平台库之外的本地真实图标（按域名匹配；如 Apple ID 使用的 apple.com）
const EXTRA_ICON_DOMAINS = new Set([
  'apple.com', 'baidu.com', 'booking.com', 'canva.com', 'cmbchina.com', 'dropbox.com',
  'figma.com', 'microsoft.com', 'nintendo.com', 'openrouter.ai', 'perplexity.ai',
  'playstation.com', 'poe.com', 'slack.com', 'twitch.tv', 'vercel.com', 'vip.com',
  'visa.com', 'xbox.com', 'zoom.us',
]);
export const localIcon = a => {
  const d = cleanDomain(a.domain), n = String(a.name || '').trim().toLowerCase();
  if (n === '微信小程序') return 'icons/wechat-miniprogram.png';
  const p = PRESETS.find(p => p[0].toLowerCase() === n)
    || (d && PRESETS.find(p => d === p[1]))
    || (d && PRESETS.filter(p => d.endsWith('.' + p[1])).sort((x, y) => y[1].length - x[1].length)[0]);
  if (p) return `icons/${p[1]}.png`;
  if (d && EXTRA_ICON_DOMAINS.has(d)) return `icons/${d}.png`;
  if (n === 'apple id') return 'icons/apple.com.png';
  return null;
};
export const favSources = d => { d = cleanDomain(d); return d ? [`https://favicon.im/${d}?larger=true`, `https://${d}/apple-touch-icon.png`, `https://${d}/favicon.ico`] : []; };
export function brand(a) {
  const d = cleanDomain(a.domain), n = String(a.name || '').toLowerCase();
  const p = PRESETS.find(p => p[0].toLowerCase() === n)
    || (d && PRESETS.find(p => d === p[1]))
    || (d && PRESETS.filter(p => d.endsWith('.' + p[1])).sort((x, y) => y[1].length - x[1].length)[0]);
  if (p) return p[3];
  let h = 0; for (const ch of (d || n || '?')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `hsl(${h % 360} 62% 48%)`;
}

// 图标 HTML：本地 icons/ → 远程 favicon 三级降级 → 首字母
export function favIcon(a, size = '') {
  const loc = customIcon(a) || localIcon(a);
  if (loc) return `<span class="icon fav full ${size}"><img alt="" loading="lazy" decoding="async" width="64" height="64" src="${loc}"></span>`;
  const src = favSources(a.domain), letter = esc(String(a.name || '?').trim().slice(0, 1).toUpperCase());
  const b = brand(a), style = `style="--lc1:color-mix(in srgb,${b} 78%,#fff);--lc2:${b}"`;
  if (!src.length) return `<span class="icon fav letter ${size}" ${style}>${letter}</span>`;
  return `<span class="icon fav ${size}" ${style}><img alt="" loading="lazy" decoding="async" width="64" height="64" src="${src[0]}" data-rest='${JSON.stringify(src.slice(1))}' data-letter="${letter}" onerror="AtlasFav(this)"></span>`;
}

// 与原版一致的全局 favicon 回退处理（供 innerHTML 中的 onerror 调用）
export function installFavFallback() {
  window.AtlasFav = img => {
    const rest = JSON.parse(img.dataset.rest || '[]');
    if (rest.length) { img.dataset.rest = JSON.stringify(rest.slice(1)); img.src = rest[0]; return; }
    const box = img.parentElement; if (!box) return;
    box.classList.add('letter'); box.textContent = img.dataset.letter;
  };
  document.addEventListener('load', e => {
    const im = e.target;
    if (im.tagName === 'IMG' && im.dataset.rest !== undefined && im.naturalWidth && im.naturalWidth < 12) window.AtlasFav(im);
  }, true);
}

export function poster(accs, n, cls = 'poster') {
  const tiles = [];
  for (let k = 0; k < n; k++) {
    const a = accs[k % Math.max(1, accs.length)];
    if (!a) { tiles.push('<b style="--pc:transparent"></b>'); continue; }
    const src = customIcon(a) || localIcon(a) || favSources(a.domain)[0];
    tiles.push(`<b style="--pc:${brand(a)};position:relative">${src && k < accs.length ? `<img alt="" decoding="async" width="64" height="64" src="${src}" onerror="this.remove()" style="position:absolute;inset:18%;width:64%;height:64%;object-fit:contain">` : ''}</b>`);
  }
  return `<div class="${cls}" aria-hidden="true">${tiles.join('')}</div>`;
}

export function carrier(v) {
  const d = String(v).replace(/\D/g, '').replace(/^0086|^86(?=1\d{10}$)/, '');
  if (!/^1\d{10}$/.test(d)) { const m = String(v).trim().match(/^\+(\d{1,3})/); return m && m[1] !== '86' ? `+${m[1]}` : ''; }
  const p3 = d.slice(0, 3), p4 = d.slice(0, 4);
  if (/^(13[4-9]|147|148|15[0-27-9]|172|178|18[2-478]|195|197|198)$/.test(p3) && p4 !== '1349') return '中国移动';
  if (/^(13[0-2]|145|146|15[56]|16[67]|17[156]|18[56]|196)$/.test(p3)) return '中国联通';
  if (/^(133|1349|149|153|17[347]|18[019]|19[0139])$/.test(p3) || p4 === '1349') return '中国电信';
  if (p3 === '192') return '中国广电';
  return '';
}
export const maskValue = (i, v) => {
  v = String(v ?? i?.value ?? '');
  if (i?.type === 'email' || (i?.type === 'login' && v.includes('@'))) { const [u, d = ''] = v.split('@'); return u.slice(0, 2) + '•••' + (d ? '@' + d : ''); }
  if (i?.type === 'login' && provOf(i) === 'wechat') return [...v].slice(0, 2).join('') + '•••';
  if (i?.type === 'login' && provOf(i) === 'qq' && /^\d+$/.test(v)) return v.slice(0, 3) + '•••' + v.slice(-2);
  if (i?.type === 'login') return v.slice(0, 2) + '•••';
  const digits = v.replace(/\D/g, '');
  return digits.length > 7 ? '••• •••• ' + digits.slice(-4) : digits ? '••••' : v.slice(0, 2) + '•••';
};
export function display(i, privacy) {
  const v = String(i?.value || '');
  return privacy ? maskValue(i, v) : v;
}
export const hd = (h, privacy) => privacy ? String(h).slice(0, 1) + '•••' : h;
export function caps(ids, idById, privacy, hideNames = false) {
  return ids.map(idById).filter(Boolean).map(i => `<span class="cap" style="--c:${i.color}"><i></i>${esc(lbl(i.label || (i.type === 'login' ? LOGIN[provOf(i)].short : display(i, privacy)), hideNames))}</span>`).join('');
}
export function makeIcon(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = () => reject(new Error('read failed'));
    r.onload = () => {
      const im = new Image();
      im.onerror = () => reject(new Error('decode failed'));
      im.onload = () => {
        const s = Math.min(160, im.width, im.height), c = document.createElement('canvas');
        c.width = c.height = s;
        const g = c.getContext('2d');
        g.drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, s, s);
        resolve(c.toDataURL('image/png'));
      };
      im.src = r.result;
    };
    r.readAsDataURL(file);
  });
}
export const readList = k => { try { const v = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
