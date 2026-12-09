import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// 项目根目录（vue-app 的上一级），数据仍是同一份 atlas-data.json
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'atlas-data.json');
const PORT = Number(process.env.ATLAS_PORT || 8765);
const STARTED = Date.now();

// 局域网 IPv4 动态读取（供 /api/status 的 lanIp 使用）
const lanIP = () => Object.values(os.networkInterfaces()).flat()
  .filter(i => i && i.family === 'IPv4' && !i.internal)
  .map(i => i.address)
  .find(ip => /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip)) || '';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'no-store',
};
const send = (res, code, body, type = 'application/json; charset=utf-8') => {
  res.statusCode = code;
  for (const [k, v] of Object.entries({ ...headers, 'Content-Type': type })) res.setHeader(k, v);
  res.end(body);
};
function readData() {
  try {
    const j = JSON.parse(fs.readFileSync(DATA, 'utf8'));
    return j && Array.isArray(j.identities) && Array.isArray(j.accounts) ? j : null;
  } catch { return null; }
}
function writeData(data) {
  const tmp = DATA + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify({ ...data, savedAt: Date.now() }));
  fs.renameSync(tmp, DATA);
}
const readBody = req => new Promise(resolve => {
  let body = '';
  req.on('data', c => { body += c; if (body.length > 20e6) req.destroy(); });
  req.on('end', () => resolve(body));
});

// 把原 server.mjs 的数据契约搬进 Vite：npm run dev 一条命令同时提供页面与 /api/*
// 不再有独立后台进程，开发服务的启停完全由终端控制。
function atlasApi() {
  const handle = async (req, res, next) => {
    let pathname;
    try { pathname = new URL(req.url, `http://localhost:${PORT}`).pathname; }
    catch { return next(); }

    if (req.method === 'OPTIONS') return send(res, 204, '');
    if (pathname === '/api/status') {
      return send(res, 200, JSON.stringify({ running: true, pid: process.pid, startedAt: STARTED, lanIp: lanIP(), port: PORT }));
    }
    if (pathname === '/api/data') {
      if (req.method === 'GET') return send(res, 200, JSON.stringify({ data: readData() }));
      if (req.method === 'DELETE') {
        try { fs.unlinkSync(DATA); } catch {}
        return send(res, 200, JSON.stringify({ ok: true }));
      }
      if (req.method === 'POST') {
        const body = await readBody(req);
        try {
          const j = JSON.parse(body);
          const d = j && j.data ? j.data : j;
          if (!d || !Array.isArray(d.identities) || !Array.isArray(d.accounts)) throw 0;
          writeData(d);
          return send(res, 200, JSON.stringify({ ok: true, savedAt: Date.now() }));
        } catch { return send(res, 400, JSON.stringify({ ok: false, error: 'invalid data' })); }
      }
      return send(res, 405, JSON.stringify({ ok: false }));
    }
    next();
  };
  return {
    name: 'atlas-local-api',
    configureServer(server) { server.middlewares.use(handle); },
    configurePreviewServer(server) { server.middlewares.use(handle); },
  };
}

// base:'./' 保证构建产物在 file:// / 127.0.0.1 / 局域网 IP / 子路径下都能打开
export default defineConfig({
  base: './',
  plugins: [vue(), atlasApi()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    assetsInlineLimit: 0,
  },
  // 标准 Vue 3 启动：npm run dev。保持 8765 / 0.0.0.0 以兼容桌面入口与局域网访问。
  server: { port: PORT, host: '0.0.0.0', strictPort: true },
  preview: { port: PORT, host: '0.0.0.0', strictPort: true },
});
