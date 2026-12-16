// 卡片背景图与封面取色（对齐上游 2.8）：
// identity.bg = 官方背景 id（当前未内置图片）；identity.pic = 自定义图片的内容 id（SHA-256 前 32 位 hex）。
// 两个 id 随数据同步，但图片本身只留在当前浏览器 localStorage['atlas.pic.<id>']。
const BGS = [];
export const PIC_PREFIX = 'atlas.pic.';
const PIC_KEY = id => PIC_PREFIX + id;
export const picUrl = id => { try { return id && localStorage.getItem(PIC_KEY(id)) || ''; } catch { return ''; } };
export const officialBg = id => BGS.find(b => b.id === id)?.src || '';
// 表单预览时传入 _bg（'' 表示无图）；否则按自定义图片 → 官方背景查找
export const bgSrc = i => i?._bg !== undefined ? i._bg : picUrl(i.pic) || officialBg(i.bg);

const TINT = new Map(), tintJobs = new Map(), picHere = new Map();
const hash36 = str => { let h = 2166136261; for (let k = 0; k < str.length; k++) { h ^= str.charCodeAt(k); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
export function tintSrc(i) {
  if (!i) return null;
  if (i._bg !== undefined) return i._bg ? ['u' + hash36(i._bg), i._bg] : null;
  if (i.pic && /^[0-9a-f]{32}$/.test(i.pic)) {
    let u = picHere.get(i.pic);
    if (!u) { u = picUrl(i.pic); if (u) picHere.set(i.pic, u); }
    if (u) return ['p' + i.pic, u];
  }
  const o = officialBg(i.bg); if (o && /^[\w-]+$/.test(i.bg)) return ['b' + i.bg, o];
  return null;
}
// 32×20 降采样代表色：低彩色像素占多数（<30% 彩色）时取中性色，否则取主导色相（12 bin ±1），亮度限制在 0.42–0.82
export function pictureTint(d) {
  const hsv = (r, g, b) => {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), dd = mx - mn; let h = 0;
    if (dd) { h = mx === r ? ((g - b) / dd) % 6 : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4; h *= 60; if (h < 0) h += 360; }
    return [h, mx ? dd / mx : 0, mx];
  };
  let nr = 0, ng = 0, nb = 0, nn = 0; const cols = [], bins = new Array(12).fill(0), n = d.length / 4;
  for (let k = 0; k < d.length; k += 4) {
    const r = d[k] / 255, g = d[k + 1] / 255, b = d[k + 2] / 255, [hu, s, v] = hsv(r, g, b);
    if (s >= .25 && v >= .2) { const bin = Math.floor(hu / 30) % 12; cols.push([r, g, b, bin, s * v]); bins[bin] += s * v; }
    else { nr += r; ng += g; nb += b; nn++; }
  }
  let h, sa, v;
  if (cols.length < .3 * n) {
    if (!nn) return null;
    [h, sa, v] = hsv(nr / nn, ng / nn, nb / nn); sa = Math.min(sa, .12);
  } else {
    const sc = i => bins[(i + 11) % 12] + bins[i] + bins[(i + 1) % 12];
    let top = 0; for (let i = 1; i < 12; i++) if (sc(i) > sc(top)) top = i;
    let sr = 0, sg = 0, sb = 0, sw = 0;
    for (const c of cols) if (Math.min(Math.abs(c[3] - top), 12 - Math.abs(c[3] - top)) <= 1) { sr += c[0] * c[4]; sg += c[1] * c[4]; sb += c[2] * c[4]; sw += c[4]; }
    if (!sw) return null;
    [h, sa, v] = hsv(sr / sw, sg / sw, sb / sw); sa = Math.min(.85, sa * 1.25 + .05);
  }
  v = Math.min(.82, Math.max(.42, v));
  const c = v * sa, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
  const [R, G, B] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return '#' + [R, G, B].map(t => Math.round((t + m) * 255).toString(16).padStart(2, '0')).join('');
}
async function computeTint(src) {
  const blob = src.startsWith('data:') ? new Blob([Uint8Array.from(atob(src.split(',')[1]), c => c.charCodeAt(0))], { type: 'image/jpeg' }) : await (await fetch(src)).blob();
  let bmp;
  try { bmp = await createImageBitmap(blob, { resizeWidth: 32, resizeHeight: 20, resizeQuality: 'medium' }); }
  catch { bmp = await createImageBitmap(blob); }
  const c = document.createElement('canvas'); c.width = 32; c.height = 20;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0, 32, 20); bmp.close?.();
  return pictureTint(g.getImageData(0, 0, 32, 20).data);
}
export function tintOf(i) {
  const s = tintSrc(i); if (!s) return Promise.resolve(null);
  const [key, src] = s;
  if (TINT.has(key)) return Promise.resolve(TINT.get(key));
  if (!tintJobs.has(key)) tintJobs.set(key, computeTint(src).then(hx => {
    if (hx) { TINT.set(key, hx); try { document.documentElement.style.setProperty('--tint-' + key, hx); } catch {} }
    return hx;
  }).catch(() => null));
  return tintJobs.get(key);
}
// 卡面以外的所有主题色（光晕、阴影、标签、小卡、关系图连线、分享图）跟随封面代表色：
// 无图卡片直接返回 i.color；有图卡片返回 CSS 变量（取色完成后自动生效），取色过程中不阻塞渲染
export function ic(i) {
  if (!i) return '#8e8e93';
  const s = tintSrc(i); if (!s) return i.color;
  if (TINT.has(s[0])) return TINT.get(s[0]);
  tintOf(i);
  return `var(--tint-${s[0]}, ${i.color})`;
}
export const tintHex = async i => (await tintOf(i)) || i?.color || '#8e8e93';
export async function picId(url) {
  const bytes = Uint8Array.from(atob(url.split(',')[1]), c => c.charCodeAt(0));
  const d = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(d)].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 32);
}
// 任意图片 → 居中裁成信用卡比例（1.586:1）的 JPEG，体积足够小，可存 localStorage
export async function makeBg(blob) {
  let img;
  try { img = await createImageBitmap(blob); }
  catch { img = await new Promise((ok, no) => { const u = URL.createObjectURL(blob), im = new Image(); im.onload = () => { URL.revokeObjectURL(u); ok(im); }; im.onerror = () => { URL.revokeObjectURL(u); no(); }; im.src = u; }); }
  const w = img.width, h = img.height; if (!w || !h) throw 0;
  const R = 1.586, W = 900, H = Math.round(W / R);
  let sw = w, sh = w / R; if (sh > h) { sh = h; sw = h * R; }
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
  g.drawImage(img, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, W, H);
  img.close?.();
  return c.toDataURL('image/jpeg', 0.82);
}
// 保存前把用到的自定义图片写入本机；并清理已不再被任何身份引用的旧图片
export function syncPicStore(identities) {
  try {
    const live = new Set();
    for (const i of identities || []) {
      if (i.pic && /^[0-9a-f]{32}$/.test(i.pic) && i._picData) {
        localStorage.setItem(PIC_KEY(i.pic), i._picData);
      }
      if (i.pic) live.add(i.pic);
    }
    Object.keys(localStorage).filter(k => k.startsWith(PIC_PREFIX) && !live.has(k.slice(PIC_PREFIX.length))).forEach(k => localStorage.removeItem(k));
  } catch {}
}
// 表单保存时把预览用的 data URL 落盘成 pic id（带 _picData 临时字段）
export async function finalizeBgPic(i) {
  if (i._picData) {
    const id = await picId(i._picData);
    i.pic = id;
    try { localStorage.setItem(PIC_KEY(id), i._picData); } catch {}
    delete i._picData;
  }
  if (i._bg !== undefined) delete i._bg;
  return i;
}