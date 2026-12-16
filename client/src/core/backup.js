// 加密备份（对齐上游 2.6）：导出时可选择设置密码，PBKDF2-SHA256(210000) + AES-GCM，
// 信封字段与上游一致：{ atlasEncrypted: 1, app: 'atlas', kdf, iter, salt, iv, ct }，可与上游备份互认。
const enc = new TextEncoder(), dec = new TextDecoder();
const ITER = 210000;
const b64 = buf => {
  const u = new Uint8Array(buf); let s = '';
  for (let k = 0; k < u.length; k += 0x8000) s += String.fromCharCode(...u.subarray(k, k + 0x8000));
  return btoa(s);
};
const unb64 = s => Uint8Array.from(atob(String(s).trim()), c => c.charCodeAt(0));

export const isEnvelope = d => !!(d && typeof d === 'object' && d.atlasEncrypted === 1 && d.ct && d.salt && d.iv);

async function derive(pass, salt, iter = ITER) {
  const subtle = typeof crypto !== 'undefined' && crypto.subtle;
  if (!subtle) throw new Error('当前地址不是 HTTPS 或 localhost，浏览器不提供加密能力');
  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
}

export const BackupCrypto = {
  async seal(text, pass) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await derive(pass, salt);
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(text));
    return JSON.stringify({
      atlasEncrypted: 1, app: 'atlas', kdf: 'PBKDF2-SHA256', iter: ITER,
      salt: b64(salt), iv: b64(iv), ct: b64(ct),
    });
  },
  async open(env, pass) {
    if (!isEnvelope(env)) throw new Error('不是加密备份文件');
    const subtle = typeof crypto !== 'undefined' && crypto.subtle;
    if (!subtle) throw new Error('当前地址不是 HTTPS 或 localhost，浏览器不提供加密能力');
    try {
      const key = await derive(pass, unb64(env.salt), env.iter || ITER);
      const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(env.iv) }, key, unb64(env.ct));
      return dec.decode(pt);
    } catch {
      throw new Error('密码不对，再试一次');
    }
  },
};