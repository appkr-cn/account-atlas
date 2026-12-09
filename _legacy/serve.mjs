// 生产预览服务（Vite preview API）
// 不走 `vite preview` 命令行：CLI 会监听 stdin 快捷键，终端输入关闭时进程可能被回收；
// 这里直接用 API 起 HTTP 服务，并且不依赖启动时的当前目录，便于被计划任务/快捷方式拉起。
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';

const here = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.ATLAS_PORT || 8765);

const log = (...a) => {
  const line = `[${new Date().toISOString()}] ${a.join(' ')}`;
  try { fs.appendFileSync(path.join(here, 'serve.log'), line + '\n'); } catch {}
  console.log(line);
};

try {
  const server = await preview({
    root: here,
    configFile: path.join(here, 'vite.config.js'),
    preview: { host: '0.0.0.0', port, strictPort: true },
  });
  server.printUrls();
  log('preview started on', port, 'pid', process.pid);

  const close = async () => {
    try { await server.httpServer.close(); } catch {}
    process.exit(0);
  };
  process.on('SIGINT', close);
  process.on('SIGTERM', close);
} catch (e) {
  log('preview failed:', e?.stack || e);
  process.exit(1);
}
