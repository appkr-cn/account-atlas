// 分享我的星图（对齐上游 2.5）：离屏 Canvas 绘制汇总卡片图，默认隐藏所有账号值
import { SKINS, CATS, FALLBACK_CAT } from './constants.js';
import { typeName, customIcon, localIcon, brand, maskValue, lbl } from './utils.js';
import { finalCat } from './catalog.js';
import { tintHex } from './backgrounds.js';

const FONT = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", sans-serif';
const loadImg = src => new Promise(ok => {
  if (!src) return ok(null);
  const im = new Image();
  im.onload = () => ok(im);
  im.onerror = () => ok(null);
  im.src = src;
});
function rr(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function fitText(g, t, max) {
  if (g.measureText(t).width <= max) return t;
  const s = [...t];
  while (s.length && g.measureText(s.join('') + '…').width > max) s.pop();
  return s.join('') + '…';
}
function skinStops(c) {
  const m = SKINS[c] ? [...SKINS[c][1].matchAll(/(#[0-9a-f]{6}) (\d+)%/gi)].map(x => [x[1], +x[2] / 100]) : [];
  return m.length ? m : [[c || '#3a3a3c', 0], [c || '#3a3a3c', 1]];
}

export function shareableIdentities(store) {
  return store.identities.filter(i => store.accounts.some(a => (a.identityIds || []).includes(i.id)));
}

export async function drawShare(store, ids, hide) {
  const light = store.ui.theme === 'light' || document.documentElement.dataset.theme === 'light';
  const W = 360, S = 3;
  const fg = light ? '#1c1c1e' : '#ffffff', sub = light ? 'rgba(60,60,67,.7)' : 'rgba(255,255,255,.62)';
  const idSet = new Set(ids.map(i => i.id));
  const accs = store.accounts.filter(a => (a.identityIds || []).some(x => idSet.has(x)));
  const order = store.catNames || [...CATS, FALLBACK_CAT];
  const cats = Object.entries(accs.reduce((m, a) => {
    const c = finalCat(a, store.catMap, store.catNames); m[c] = (m[c] || 0) + 1; return m;
  }, {})).sort((a, b) => b[1] - a[1] || order.indexOf(a[0]) - order.indexOf(b[0]));
  const lists = ids.map(i => store.accountsOf(i.id));
  const rows = l => Math.max(1, Math.ceil(Math.min(l.length, 14) / 7));
  const H = 22 + 44 + 14 + 58 + 14 + (cats.length ? 26 : 0) + lists.reduce((h, l) => h + 14 + 22 + rows(l) * 42 + 10 + 12, 0) + 30 + 22;
  const c = document.createElement('canvas'); c.width = W * S; c.height = H * S;
  const g = c.getContext('2d'); g.scale(S, S);
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, light ? '#ffffff' : '#15151b'); bg.addColorStop(1, light ? '#eef0f6' : '#07070a');
  rr(g, 0, 0, W, H, 28); g.fillStyle = bg; g.fill();
  g.save(); rr(g, 0, 0, W, H, 28); g.clip();
  const tints = await Promise.all(ids.map(i => tintHex(i)));
  const acc = tints[0] || '#0a84ff', gl = g.createRadialGradient(54, 0, 0, 54, 0, 330);
  gl.addColorStop(0, acc + (light ? '40' : '73')); gl.addColorStop(1, acc + '00');
  g.fillStyle = gl; g.fillRect(0, 0, W, H);
  const logo = await loadImg('icon.png');
  let y = 22;
  if (logo) { g.save(); rr(g, 22, y, 40, 40, 10); g.clip(); g.drawImage(logo, 22, y, 40, 40); g.restore(); }
  g.fillStyle = fg; g.font = `700 22px ${FONT}`; g.textBaseline = 'alphabetic'; g.fillText('我的账号星图', 74, y + 22);
  const d = new Date(); g.fillStyle = sub; g.font = `400 12px ${FONT}`;
  g.fillText(`${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`, 74, y + 39);
  y += 44 + 14;
  [[ids.length, '个身份'], [accs.length, '个 App'], [cats.length, '个分类']].forEach(([n, l], k) => {
    const w = (W - 44 - 16) / 3, x = 22 + k * (w + 8);
    rr(g, x, y, w, 58, 16); g.fillStyle = light ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.07)'; g.fill();
    g.textAlign = 'center'; g.fillStyle = fg; g.font = `700 22px ${FONT}`; g.fillText(String(n), x + w / 2, y + 30);
    g.fillStyle = sub; g.font = `400 11px ${FONT}`; g.fillText(l, x + w / 2, y + 47); g.textAlign = 'left';
  });
  y += 58 + 14;
  if (cats.length) {
    g.fillStyle = sub; g.font = `500 12px ${FONT}`;
    g.fillText(fitText(g, cats.map(([k, n]) => `${k} ${n}`).join('  ·  '), W - 44), 22, y + 12); y += 26;
  }
  for (const [n, i] of ids.entries()) {
    const list = lists[n], h = 14 + 22 + rows(list) * 42 + 10;
    const lg = g.createLinearGradient(22 + (W - 44) * .21, y, 22 + (W - 44) * .79, y + h);
    for (const [col, at] of skinStops(tints[n])) lg.addColorStop(at, col);
    rr(g, 22, y, W - 44, h, 20); g.fillStyle = lg; g.fill();
    g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = .6; g.stroke();
    const head = typeName(i) + (hide ? (i.label && !store.ui.hideNames ? ' · ' + lbl(i.label, store.ui.hideNames) : '') : ' ' + maskValue(i));
    g.fillStyle = '#fff'; g.font = `600 13px ${FONT}`;
    const cnt = `→ ${list.length} 个 App`, cw = g.measureText(cnt).width;
    g.fillText(cnt, W - 36 - cw, y + 27);
    g.font = `600 15px ${FONT}`; g.fillText(fitText(g, head, W - 72 - cw - 10), 36, y + 28);
    const shown = list.slice(0, 14), more = list.length > 14;
    for (const [j, a] of shown.entries()) {
      const x = 36 + (j % 7) * 42, iy = y + 14 + 22 + 6 + Math.floor(j / 7) * 42;
      g.save(); rr(g, x, iy, 34, 34, 8); g.clip();
      if (more && j === 13) {
        g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x, iy, 34, 34);
        g.fillStyle = '#fff'; g.font = `700 12px ${FONT}`; g.textAlign = 'center'; g.fillText('+' + (list.length - 13), x + 17, iy + 21); g.textAlign = 'left';
      } else {
        const im = await loadImg(customIcon(a) || localIcon(a));
        if (im) g.drawImage(im, x, iy, 34, 34);
        else {
          g.fillStyle = brand(a); g.fillRect(x, iy, 34, 34);
          g.fillStyle = '#fff'; g.font = `600 15px ${FONT}`; g.textAlign = 'center';
          g.fillText([...(a.name || '?').trim()][0]?.toUpperCase() || '?', x + 17, iy + 22); g.textAlign = 'left';
        }
      }
      g.restore();
    }
    y += h + 12;
  }
  y += 8; g.fillStyle = fg; g.font = `600 13px ${FONT}`; g.fillText('账号星图', 22, y + 12);
  g.fillStyle = sub; g.font = `400 12px ${FONT}`; const u = 'huichen.dev/account-atlas';
  g.fillText(u, W - 22 - g.measureText(u).width, y + 12);
  g.restore();
  return c;
}

export async function saveShareImage(canvas, title = '我的账号星图') {
  const blob = await new Promise(ok => canvas.toBlob(ok, 'image/png'));
  if (!blob) throw new Error('图片没生成成功');
  const name = `账号星图-${new Date().toISOString().slice(0, 10)}.png`;
  const file = new File([blob], name, { type: 'image/png' });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title });
      return 'shared';
    }
  } catch (err) { if (err?.name === 'AbortError') return 'abort'; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  return 'downloaded';
}