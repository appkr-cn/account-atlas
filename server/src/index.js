/**
 * 账号星图后端入口（Express）
 * 与 reader 等项目同一套约定：systemd 跑 `node server/src/index.js`，
 * 端口由环境变量 PORT 注入（对外 3103，本机 dev 缺省 3003）。
 *
 * 职责：
 *   - 托管 client/dist 前端构建产物（SPA catch-all）
 *   - 提供 /api/status、/api/data（GET / POST / DELETE）
 *   - 数据原子落盘到 server/data/atlas-data.json（该目录在服务器上永不覆盖）
 */
const os = require('os');
const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');

const PORT = Number(process.env.PORT) || 3003;
const DATA_DIR = path.join(__dirname, '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'atlas-data.json');
const DIST = path.join(__dirname, '..', '..', 'client', 'dist');
const STARTED = Date.now();

// 局域网 IPv4 动态读取（供 /api/status 的 lanIp 使用）
const lanIP = () => Object.values(os.networkInterfaces()).flat()
  .filter((i) => i && i.family === 'IPv4' && !i.internal)
  .map((i) => i.address)
  .find((ip) => /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip)) || '';

function readData() {
  try {
    const j = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    return j && Array.isArray(j.identities) && Array.isArray(j.accounts) ? j : null;
  } catch {
    return null;
  }
}

function writeData(data) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify({ ...data, savedAt: Date.now() }));
  fs.renameSync(tmp, DATA_FILE);
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// ---- 健康检查（只读 JSON）----
app.get('/api/status', (_req, res) => res.json({
  running: true,
  pid: process.pid,
  startedAt: STARTED,
  lanIp: lanIP(),
  port: PORT,
}));

// ---- 数据契约 ----
app.get('/api/data', (_req, res) => res.json({ data: readData() }));

app.post('/api/data', (req, res) => {
  try {
    const j = req.body;
    const d = j && j.data ? j.data : j;
    if (!d || !Array.isArray(d.identities) || !Array.isArray(d.accounts)) throw new Error('invalid');
    writeData(d);
    return res.json({ ok: true, savedAt: Date.now() });
  } catch {
    return res.status(400).json({ ok: false, error: 'invalid data' });
  }
});

app.delete('/api/data', (_req, res) => {
  try { fs.unlinkSync(DATA_FILE); } catch { /* 忽略 */ }
  res.json({ ok: true });
});

// ---- 前端静态产物（SPA）----
const hasDist = fs.existsSync(DIST);
if (hasDist) {
  app.use(express.static(DIST));
  app.get('*', (_req, res) => res.sendFile(path.join(DIST, 'index.html')));
} else {
  console.warn('[static] client/dist 不存在，先跑 npm run build；当前只提供 /api');
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`atlas server running on http://127.0.0.1:${PORT}`);
});
