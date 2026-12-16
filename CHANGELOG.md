# 变更记录

## 未发布

### 调整

- 同步近期界面与分类调整

## v1.1.1 — 2026-12-16

### 调整

- 日常更新

## v1.1.0 — 2026-12-12

### 调整

- 汇总近期调整：修复 push 清空暂存段后无法重建未发布段；CHANGELOG 改为未发布段暂存、release 冻结版本节；release 支持版本位自动判定与 --bump/--no-auto 选项

## v1.0.8 — 2026-12-12

### 调整

- 修复未发布段被清空后 push 无法重建的问题；CHANGELOG 暂存与冻结链路打通

### 修复

- 修复 release 清空暂存段后，push 写入时无法自动重建未发布段的问题
- 修复 release 升版本后，版本号与 CHANGELOG 改动未纳入提交的问题

## v1.0.7 — 2026-12-12

### 调整

- CHANGELOG 改为未发布段暂存：push 追加条目，release 冻结成版本节
- CHANGELOG 未发布段暂存机制：push 追加条目，release 统一冻结为版本节并清空暂存段；脚本与规范文档对齐

## v1.0.6 — 2026-12-12

### 调整

- 新增 push 快照交付命令：不升版本、不写 CHANGELOG，构建后提交并复用当前版本号 tag 推库，再调 ship 同步服务器；AGENTS / GIT-RULES / README / 技术方案对齐 release / push / ship 三类分工

## v1.0.5 — 2026-12-12

### 调整

- 发版命令与脚本名恢复为 release，与发版职责对齐

## v1.0.4 — 2026-12-12

### 调整

- 规则文档概念词改用中文「发版」，命令名与脚本名保留 push

## v1.0.3 — 2026-12-12

### 调整

- 发版脚本与命令 release 更名为 push

## v1.0.2 — 2026-12-11

### 调整

- 发布链路收敛：脚本改名 release/ship、配置统一 host.json，规范文档对齐母版

## v1.0.1 — 2026-12-10

### 调整

- 发布收尾统一走 npm run release，规范文档对齐

## v1.0.0 — 2026-12-10

### 新增

- 重构为 Vue 3.5 + Vite 6 + Pinia 前端（`client/`）与 Express 4 后端（`server/`）双端全栈。
- 数据落盘 `server/data/atlas-data.json`，原子写盘；接口 `GET/POST/DELETE /api/data`、`GET /api/status`。
- 接入项目内发布链路（`deploy/publish.mjs`、`deploy/sync.mjs`），部署到内网服务器，对外 3103，systemd 托管，健康检查 `/api/status`。
- 提供本地开发：后端 3103、前端 5103，`/api` 代理贯通。

### 调整

- 版本号归一为 `1.0.0`，根 / client / server 三处 `package.json` 同步。
- 本地开发端口对齐线上：后端 3103、前端 5103。

### 移除

- 移除原生三端（android / ios / native）、旧网页单文件与公网 GitHub Pages 发布流程。
- 移除左下角服务状态牌与「下载 App」残留入口；加密同步保留为占位入口。
- 移除首页「最近添加」时间线区块及专属样式与工具函数。
