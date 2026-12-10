# 更新日志

本项目遵循语义化版本。版本记录维护在本文件，发版前人工更新到顶部；细则见 `docs/GIT-RULES.md`。

## [1.0.0] - 2026-12-10

### Added

- 重构为 Vue 3.5 + Vite 6 + Pinia 前端（`client/`）与 Express 4 后端（`server/`）双端全栈。
- 数据落盘 `server/data/atlas-data.json`，原子写盘；接口 `GET/POST/DELETE /api/data`、`GET /api/status`。
- 接入 shipkit 发布链路，部署到内网服务器，对外 3103，systemd 托管，健康检查 `/api/status`。
- 提供本地开发：后端 3103、前端 5103，`/api` 代理贯通。

### Changed

- 版本号归一为 `1.0.0`，根 / client / server 三处 `package.json` 同步。
- 本地开发端口对齐线上：后端 3103、前端 5103。

### Removed

- 移除原生三端（android / ios / native）、旧网页单文件与公网 GitHub Pages 发布流程。
- 移除左下角服务状态牌与「下载 App」残留入口；加密同步保留为占位入口。
- 移除首页「最近添加」时间线区块及专属样式与工具函数。
