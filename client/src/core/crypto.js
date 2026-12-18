// 浏览器加密兼容层：优先使用原生 Web Crypto（HTTPS / localhost），
// 在局域网 HTTP 等非安全上下文中自动回退到纯 JS 实现，
// 两者都使用相同的 PBKDF2-SHA256 + AES-GCM 256 位格式，可互相解密。
import { gcm } from '@noble/ciphers/aes.js';
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';

export const enc = new TextEncoder();
export const dec = new TextDecoder();

const getSubtle = () => (typeof crypto !== 'undefined' && crypto.subtle) || null;

export function randomBytes(n) {
  if (typeof crypto === 'undefined' || typeof crypto.getRandomValues !== 'function') {
    throw new Error('当前浏览器不支持加密能力');
  }
  return crypto.getRandomValues(new Uint8Array(n));
}

export async function deriveKey(pass, salt, iter) {
  const subtle = getSubtle();
  if (subtle && typeof subtle.deriveBits === 'function' && typeof subtle.importKey === 'function') {
    const base = await subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']);
    const bits = await subtle.deriveBits(
      { name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' },
      base, 256,
    );
    return new Uint8Array(bits);
  }
  return pbkdf2Async(sha256, enc.encode(pass), salt, { c: iter, dkLen: 32, asyncTick: 8 });
}

export async function encryptBytes(key, iv, plaintext) {
  const subtle = getSubtle();
  if (subtle && typeof subtle.importKey === 'function' && typeof subtle.encrypt === 'function') {
    const k = await subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt']);
    return new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, k, plaintext));
  }
  return gcm(key, iv).encrypt(plaintext);
}

export async function decryptBytes(key, iv, ciphertext) {
  const subtle = getSubtle();
  if (subtle && typeof subtle.importKey === 'function' && typeof subtle.decrypt === 'function') {
    const k = await subtle.importKey('raw', key, 'AES-GCM', false, ['decrypt']);
    return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv }, k, ciphertext));
  }
  return gcm(key, iv).decrypt(ciphertext);
}