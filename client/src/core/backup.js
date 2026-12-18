// 加密备份（对齐上游 2.6）：导出时可选择设置密码，PBKDF2-SHA256(210000) + AES-GCM，
// 信封字段与上游一致：{ atlasEncrypted: 1, app: 'atlas', kdf, iter, salt, iv, ct }，可与上游备份互认。
import { deriveKey, encryptBytes, decryptBytes, randomBytes, enc, dec } from './crypto.js';

const ITER = 210000;
const b64 = buf => {
  const u = new Uint8Array(buf); let s = '';
  for (let k = 0; k < u.length; k += 0x8000) s += String.fromCharCode(...u.subarray(k, k + 0x8000));
  return btoa(s);
};
const unb64 = s => Uint8Array.from(atob(String(s).trim()), c => c.charCodeAt(0));

export const isEnvelope = d => !!(d && typeof d === 'object' && d.atlasEncrypted === 1 && d.ct && d.salt && d.iv);

export const BackupCrypto = {
  async seal(text, pass) {
    const salt = randomBytes(16);
    const iv = randomBytes(12);
    const key = await deriveKey(pass, salt, ITER);
    const ct = await encryptBytes(key, iv, enc.encode(text));
    return JSON.stringify({
      atlasEncrypted: 1, app: 'atlas', kdf: 'PBKDF2-SHA256', iter: ITER,
      salt: b64(salt), iv: b64(iv), ct: b64(ct),
    });
  },
  async open(env, pass) {
    if (!isEnvelope(env)) throw new Error('不是加密备份文件');
    try {
      const key = await deriveKey(pass, unb64(env.salt), env.iter || ITER);
      const pt = await decryptBytes(key, unb64(env.iv), unb64(env.ct));
      return dec.decode(pt);
    } catch {
      throw new Error('密码不对，再试一次');
    }
  },
};