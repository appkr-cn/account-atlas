# 账号星图 · Atlas

> 这个邮箱注册过什么？那个手机号绑了哪些 App？一眼看清。

记录「哪个邮箱 / 手机号注册了哪些网站与 App」，用卡片、宫格、关系图把账号资产可视化。本地优先，数据落盘到后端，不存密码。

## 技术栈

| 层 | 技术 |
|---|---|
| 前端 | Vue 3.5 + Vite 6 + Pinia，JavaScript（ESM）；四 Tab 切换，不引入 vue-router |
| 后端 | Express 4 + cors，Node 22 |
| 数据 | `server/data/atlas-data.json`，原子写盘；`server/data` 不入库、部署时不覆盖 |

## 目录结构

```
account-atlas-manager/
├── client/                  # Vue3 + Vite 前端
│   ├── index.html
│   ├── public/              # manifest / sw.js / icons / 应用图标
│   └── src/
│       ├── main.js / App.vue / styles.css
│       ├── core/             # constants / utils / api / catalog
│       ├── stores/atlas.js   # Pinia 状态与动作
│       ├── components/ views/ sheets/
├── server/                  # Express 后端
│   ├── package.json
│   └── src/index.js         # 静态托管 + /api/status + /api/data
├── package.json             # 聚合脚本（dev / build / start / ship / push / release）
└── deploy/                  # 发布脚本；host.json 含服务器地址，不入库
    ├── release.mjs           # 发版主流程（升版本 + CHANGELOG）
    ├── push.mjs             # 快照交付（commit/tag/推库 + 同步，不升版本）
    └── ship.mjs              # 产物同步服务器
```

## 本地开发

```bash
npm install          # 安装根依赖（concurrently）

npm run dev          # 前后端并发起：后端 3103，前端 5103（/api 代理到后端）
npm run build        # 仅构建前端到 client/dist
npm run start        # 直接跑后端（托管 client/dist）
```

- 开发模式前端由 Vite 提供源码 + HMR，`/api` 经代理贯通后端进程。
- 生产模式由 Express 托管 `client/dist`，SPA 路由 fallback 到 `index.html`。

## 部署

- 目标：局域网服务器 `192.168.0.3`，目录 `/opt/apps/account-atlas-manager`，systemd 服务 `account-atlas-manager.service`，对外端口 **3103**。
- 健康检查：`GET /api/status`。
- 同步命令：
  - `npm run ship`：只推前端构建产物（不动 Git）
  - `npm run ship:server`：前端 + 后端，重启服务
  - `npm run push`：commit/tag → 推 GitHub → 同步（不升版本、不写 CHANGELOG）
  - `npm run release`：升版本 → 构建 → commit/tag → push → 同步

## API 契约

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/status` | `{ running, pid, startedAt, lanIp, port }` |
| GET | `/api/data` | `{ data: 磁盘 JSON 或 null }` |
| POST | `/api/data` | `{ data: {...} }` 原子写入；校验 `identities` / `accounts` 均为数组，附 `savedAt` |
| DELETE | `/api/data` | 删除数据文件 |

## 许可

代码采用 [GPL-3.0](LICENSE)，版权所有 © 2026。`client/public/icons/` 下第三方网站、App 图标归各自所有者。
