# 账号星图 · Vue 3 产品技术方案

> 版本 v1.2 ｜ 2026-11-27 ｜ 目标：把现有「单文件原生 JS」本地应用重构为 Vue 3 工程，数据零迁移、视觉零变化。

## 0. 当前运行方式（v1.3 更新，权威）

**项目位置**：`D:\Projects\account-atlas`（2026-11-27 由 C 盘 WorkBuddy 工作区整体迁移；C 盘原目录内容已全部移入回收站，仅剩被会话进程锁定的空目录壳）。

**两种模式，端口同为 `0.0.0.0:8765`，数据文件与 API 契约完全一致**：

| 模式 | 命令（在 `vue-app/` 下） | 服务内容 | 适用场景 |
|---|---|---|---|
| 开发 | `npm run dev` | Vite dev server，直接提供 Vue 3 源码 + HMR | 改代码、调样式 |
| 生产 | `npm run build` → `npm run preview` | 托管 `dist/` 构建产物（压缩、无 HMR），`atlasApi()` 插件同样挂载 | 日常使用、演示、对外 |

> 2026-12-06 已切换为**生产模式**：`dist/` 构建通过（56 模块），`vite preview` 提供服务，`/api/*` 实测正常。**每次改完代码需重新 `npm run build` 并重启 `npm run preview`**，否则页面仍是旧构建。

| 项 | 当前实现 |
|---|---|
| 前端 | 开发：Vite dev server 提供源码 + HMR；生产：`vite preview` 托管 `dist/`，`0.0.0.0:8765` |
| 数据 API | `vite.config.js` 内置 `atlasApi()` 插件（`configureServer` / `configurePreviewServer`），提供 `/api/data` GET·POST·DELETE 与 `/api/status` |
| 数据文件 | 根目录 `atlas-data.json`，原子写盘，契约不变 |
| 局域网 | `/api/status` 动态返回 `lanIp`，本地与局域网双地址可用 |
| 网站分类 | **已锁死**：按平台自动归类，不提供单站改分类、也不提供「设置 → 网站分组」全局调整入口；历史数据里的 `catMap` / `catLocked` 仍由 `finalCat()` 尊重，保证既有分类不跳变 |
| 删除网站 | **只有开启「编辑」后才能删除**：网站页卡片与网站详情用 `ui.siteEdit`（离开该页自动退出）；身份详情的网站列表用 `ui.idEdit`（每次打开重置），删除均先弹确认、可撤销 |
| 左下角 | `ServicePill.vue` 改为纯状态牌（开发模式显示「Vue 3 开发服务运行中」，生产模式显示生产状态），**不再有启停开关** |
| 桌面入口 | 桌面「账号星图」`.lnk` → `D:\Projects\account-atlas\open-account-atlas.vbs` → 只打开 `http://127.0.0.1:8765/`；启动需先在 `vue-app/` 跑 `npm run dev` 或 `npm run preview`。快捷方式图标指向 `vue-app/public/app-icon.ico` |
| 路径可移植性 | `vite.config.js` 用 `path.resolve(dirname(import.meta.url), '..')` 相对定位数据文件，源码/构建配置/依赖均不含 C 盘绝对路径，迁移后零改动 |
| 已移除 | `server.mjs`、`atlas-protocol.vbs`、`start-account-atlas.vbs`、`stop-account-atlas.vbs`、`/api/stop`、`atlas://` 协议启动、`launchService()` / `waitServiceUp()` / `DISK.stop()`、`svc.busy` / `svc.starting`；旧文件归档在 `_legacy/old-launch/` |

> `npm run build` 生成 `dist/`，`npm run preview` 同样带数据 API 插件。下文第 2、3、5、6、9、12、13、14、15 节记录的是 v1.0 重构当时的方案；凡涉及「自建后台服务 / 协议启停」的描述，均以本章节为准。

---

## 1. 产品定位

**一句话**：记录「哪个邮箱 / 手机号注册了哪些网站与 App」，用卡片、宫格、关系图把账号资产可视化。

- 形态：**本地优先（Local-first）PWA**，浏览器打开即用，无账号、无云端数据库、不存密码。
- 数据主权：全部数据落在本机 `atlas-data.json`，可选加密同步（Gist）为增值能力。
- 服务形态：**标准 Vue 3 开发服务** —— `vue-app/` 下 `npm run dev` 启动 Vite（`0.0.0.0:8765`），页面与 `/api/*` 同源提供；数据仍落盘 `atlas-data.json`。
- 访问面：本机 `127.0.0.1` + 同一 WiFi 下局域网 `0.0.0.0`，手机 / 平板可直接访问。

## 2. 现有实现与重构动因

| 维度 | 现状 | 问题 |
|---|---|---|
| 前端 | 单个 `app.js` 132 KB / 约 70 个顶层函数，全部 `innerHTML` 字符串拼接 | 无组件边界、状态散落在闭包变量、局部刷新靠整页重绘、事件靠全局委托 + `data-*` 字符串协议 |
| 样式 | `styles.css` 70 KB，成熟设计系统（深色 / 浅色、卡片、宫格、弹层） | 可直接复用，不应重写 |
| 数据 | `localStorage` 回退 + 磁盘 `atlas-data.json`，`localAt / savedAt` 冲突合并 | 逻辑正确但耦合在渲染代码里，难单测 |
| 服务 | ~~`server.mjs` 静态托管~~ → Vite dev server 插件提供 `/api/data`、`/api/status` | v1.1 已改为 `npm run dev` |
| 交付 | 桌面 `.lnk` 只打开主页；启动由终端 `npm run dev` 完成 | v1.1 已移除协议与启停脚本 |

**重构动因**：继续在 132 KB 单文件上加功能（分组、宫格、全局归类、变更提示）已经出现「改一处、坏三处」的回归；需要组件化、集中状态、可测试的分层，才能支撑后续迭代。

## 3. 重构目标与非目标

**目标**
1. Vue 3 + Vite 工程化，视图组件化、状态集中化（Pinia）、数据与渲染解耦。
2. **数据零迁移**：`atlas-data.json` 结构、字段名、备份格式（version 2）全部兼容。
3. **视觉零变化**：整体复用 `styles.css`，仅新增 Vue 组件必需的少量样式。
4. **部署零变化（v1.0 目标）**：API 契约与端口保持稳定；v1.1 起启动方式回归 `npm run dev`，协议与启停脚本已移除。
5. 修复并固化历史 bug：服务停机时浏览器示例数据回写覆盖真实数据。

**非目标（本期不做）**
- 不引入后端框架 / 数据库 / 用户登录体系。
- 不改动桌面入口、协议注册、防火墙与局域网方案。
- 不重写加密同步的加密协议（保留入口与既有实现）。
- 不引入 UI 组件库（会破坏现有视觉语言）。

## 4. 技术选型

| 层 | 选型 | 理由 |
|---|---|---|
| 框架 | **Vue 3.5**（Composition API + `<script setup>`） | 响应式细粒度更新，替代整页 `innerHTML` 重绘；单文件组件天然适合本项目的「弹层 + 宫格」形态 |
| 构建 | **Vite 6**，`base: './'` | 构建产物相对路径，`file://` / 本机 / 局域网 / 子路径均可打开；无需路由的 history fallback |
| 状态 | **Pinia** | 单一 store 管理 `identities / accounts / catMap / ui`，替代散落闭包变量；支持 `snap/undo` |
| 路由 | **不用 vue-router**，四个页签用响应式 `ui.tab` 切换 | 应用是单页四 Tab，不是多路由站点；避免引入 history 模式与静态托管 fallback |
| 语言 | **JavaScript（ESM）** | 现有代码与数据结构均为 JS，本期目标是架构重构而非类型治理；后续可渐进引入 TS |
| 样式 | 复用 `styles.css` + `scoped` 少量增补 | 设计系统已成熟，重写风险高、收益低 |
| 测试 | **Playwright + Edge**（沿用既有自测资产） | 已有多轮端到端回归脚本，继续覆盖数据落盘、宫格、分组、启停 |
| 服务 | **Vite dev server 插件**（v1.1） | `configureServer` 内用 Connect 中间件实现数据 API，无需独立进程或 Express |

## 5. 总体架构

```mermaid
flowchart TB
  subgraph Device[本机 / 同一 WiFi 设备]
    Browser[浏览器 Vue3 SPA]
    Desktop[桌面「账号星图」.lnk]
  end
  subgraph Vite[Vite dev server · npm run dev · 8765]
    Dev[Vue 3 源码 + HMR]
    API[/api/data GET·POST·DELETE/]
    Status[/api/status · lanIp/]
  end
  Disk[(atlas-data.json)]
  LS[(localStorage 回退)]

  Desktop -->|打开主页| Browser
  Browser <-->|HTTP 同源| Dev
  Browser <-->|读写数据| API
  Browser <-->|状态探测| Status
  API <--> Disk
  Browser <-.->|服务不可用时| LS
```

**数据流（单向）**：用户操作 → Pinia action 变更 state → `save()` 计算 `localAt / updatedAt / deleted` → 防抖写 `localStorage` + POST `/api/data` → 响应式自动更新所有视图。

## 6. 目录结构

```
D:/Projects/account-atlas/
├── vue-app/                     # 新工程（本次重构产出）
│   ├── package.json             # vue / vite / @vitejs/plugin-vue / pinia
│   ├── vite.config.js           # base:'./'  outDir:'dist'
│   ├── index.html               # Vite 入口（保留主题预载、manifest、PWA meta）
│   ├── public/                  # 静态资源：logo.svg / icon*.png /
│   │   ├── icons/               #   app-icon.ico / icons/ / manifest / sw.js
│   └── src/
│       ├── main.js              # createApp + Pinia + 全局样式
│       ├── App.vue              # 应用外壳：TopBar / 四视图 / TabBar / Sheet / Toast / 状态牌
│       ├── core/
│       │   ├── constants.js     # CATS / CAT_META / PRESETS(111) / SKINS / ICON / LEGACY_CAT
│       │   ├── utils.js         # esc / zh / uid / cleanDomain / platformKey / favIcon / brand / display
│       │   ├── api.js            # DISK 同步层：load / save / status
│       │   └── catalog.js        # 纯函数：finalCat / allPlatforms / migrateCats / clashAccount
│       ├── stores/atlas.js       # Pinia：state + actions + undo + 导入导出 + 示例数据
│       ├── components/
│       │   ├── AppTile.vue        # 图标+文字宫格单元（复用全站）
│       │   ├── WalletDeck.vue    # 卡片轮播外壳：coverflow 3D 层次 + 拖拽/箭头/圆点/方向键切换
│       │   ├── WalletCard.vue    # 邮箱/手机号卡片
│       │   ├── FavIcon.vue       # 图标：本地→远程 favicon→文字回退
│       │   ├── TopBar.vue / TabBar.vue / Toast.vue / ServicePill.vue / Spotlight.vue
│       │   └── SheetHost.vue     # 弹层容器（Teleport + 动态组件）
│       ├── views/
│       │   ├── HomeView.vue      # 卡片 + 全部网站宫格 + 最近添加
│       │   ├── SitesView.vue      # 分类筛选 + 宫格 + 行内删除
│       │   ├── GraphView.vue     # 关系图（完整复刻：布局 / 聚焦 / 动画）
│       │   └── SettingsView.vue  # 全局设置（分组 / 显示 / 数据 / 其他）
│       └── sheets/
│           ├── DetailSheet.vue    # 身份详情 / 网站详情
│           ├── IdentityForm.vue   # 身份新增与编辑
│           ├── AccountForm.vue    # 网站新增与编辑（含同名去重、平台联想）
│           ├── PickAppsSheet.vue  # 从平台库批量选网站（宫格）
│           ├── GroupSheet.vue     # ★ 全局平台归类（100 平台 / 搜索 / 拖拽 / 变更提示）
│           ├── CatPicker.vue      # 11 分类图标宫格选择器
│           └── MiscSheets.vue     # 确认删除 / 卡片排序 / 同步
├── _legacy/                     # 旧测试产物 / 旧启动脚本归档（不参与运行；旧静态站点已清除）
├── open-account-atlas.vbs        # 桌面入口：只打开主页（启动需先 npm run dev）
├── atlas-data.json                # 数据文件（结构不变）
└── 账号星图-Vue3产品技术方案.md   # 本文档
```

## 7. 组件设计

| 组件 | 职责 | 关键 props / emits |
|---|---|---|
| `App.vue` | 主题、导航、全局弹层、Toast、服务状态的编排 | — |
| `TopBar.vue` | 标题、主题切换、搜索、添加、更多菜单 | `tab` / `emit('action')` |
| `TabBar.vue` | 4 页签 + 滑块动画 | `active` / `emit('change')` |
| `AppTile.vue` | 图标 + 文字宫格单元，可选删除角标 | `account`, `del` / `open`,`delete` |
| `WalletCard.vue` | 身份卡片（渐变卡面、运营商、eSIM、隐私遮挡） | `identity` / `open` |
| `WalletDeck.vue` | 卡片轮播：scroll 驱动 coverflow 3D（旋转/缩放/变暗）、鼠标拖拽吸附、左右箭头、可点圆点、← → 方向键、点非当前卡片先居中 | — / `open` |
| `GroupSheet.vue` | 全局归类：平台库、搜索、拖拽换组、草稿、保存 | `platforms` / `save(draft)` |
| `CatPicker.vue` | 11 分类彩色图标宫格 + 当前高亮 | `current` / `pick(cat)` |
| `ServicePill.vue` | 左下角纯状态牌「Vue 3 开发服务运行中」，无启停交互 | — |
| `SheetHost.vue` | 统一弹层（遮罩、下滑关闭、锁滚动），按类型渲染 sheets | `sheet` 状态来自 store |

**设计要点**
- 弹层用 `Teleport to="body"` + 单一 `ui.sheet = { type, payload }` 驱动，替代原版「字符串 HTML + setTimeout 绑定事件」。
- 所有列表 `:key` 用 `id`，避免 `innerHTML` 整体替换导致的拖拽 / 焦点丢失。
- `favIcon` 改为组件：本地 `icons/*.png` → 远程 favicon → 首字母回退，三级降级保留。

## 8. 数据模型与状态

```ts
// atlas-data.json（契约不变）
{
  identities: [{ id, type: 'email'|'phone'|'login', value, label, color,
                 notes?, esim?, provider?, via?, updatedAt? }],
  accounts:   [{ id, name, domain, category, handle, identityIds: string[],
                 notes?, icon?, createdAt, updatedAt, catLocked? }],
  catMap:     { 'p:github.com': '设计开发', 'n:自定义平台': '游戏' }, // 全局平台分类
  deleted:    { [id]: timestamp },   // 墓碑，供多端合并
  localAt:    number,                 // 浏览器侧最后修改时间
  savedAt:    number                  // 服务写入时间
}
```

**Pinia store `useAtlasStore`**
- `state`：`identities / accounts / catMap / deleted / localAt / savedAt`
- `ui`：`tab / cat / privacy / kind / active / theme / sheet / toast`
- `getters`：`accountsOf(id)`、`platforms()`、`finalCat(a)`、`sortedAccounts()`
- `actions`：`boot()`、`save()`、`snap()/undo()`、`addIdentity/updIdentity/delIdentity`、`addAccount/updAccount/delAccount`、`setPlatformCats(draft)`、`exportData()/importData()`、`demo()/wipe()`

**冲突合并规则（必须保留）**
1. 打开页面：`GET /api/data`；若磁盘较新 → 以磁盘为准并覆盖 `localStorage`；若浏览器较新且**不是示例数据** → 写回磁盘。
2. `state.demo === true` 的数据**绝不写回磁盘**（历史事故根因）。
3. 服务不可用时用 `localStorage`；空数据且服务不可用 → 保持空态并提示，不自动载入示例。
4. 开发服务由终端 `npm run dev` 控制；页面仅每 4 s 探测一次 `/api/status` 用于状态显示，不做启停。

## 9. API 契约（v1.1 由 Vite dev server 插件提供）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/status` | `{ running, pid, startedAt, lanIp, port }` |
| ~~POST~~ | ~~`/api/stop`~~ | **v1.1 已移除**，开发服务由终端控制 |
| GET | `/api/data` | `{ data: 磁盘 JSON 或 null }` |
| POST | `/api/data` | `{ data: {...} }` 原子替换写入，附 `savedAt` |
| DELETE | `/api/data` | 删除数据文件 |
| GET | `/*` | Vite dev server 提供 Vue 3 源码 + HMR；`npm run preview` 时托管 `dist`，`no-store`，含 CORS |

启动：开发 `cd vue-app && npm run dev`；生产 `cd vue-app && npm run build && npm run preview` → 均监听 `0.0.0.0:8765`；桌面 `.lnk` 只打开 `http://127.0.0.1:8765/`。

## 10. 功能矩阵与迁移映射

| 功能 | 原实现 | Vue 落点 | 优先级 |
|---|---|---|---|
| 身份卡片 / 分类切换 / 隐私遮挡 | `renderWallet` `display` | `WalletDeck.vue` + `WalletCard.vue` + store `ui` | P0 |
| 卡片 coverflow 轮播与切换 | `coverflow` `centerCard` `scroll` / 方向键 | `WalletDeck.vue`（3D 层次 + 拖拽 / 箭头 / 圆点 / 方向键） | P0 |
| 全部网站图标宫格（点开编辑） | `renderGrid` `appTile` | `HomeView` + `AppTile` | P0 |
| 网站页按分类分区展示（分类徽标+计数）+ **左侧竖排分类导航** + 编辑模式（**仅编辑态可删除**） | `renderSites` | `SitesView` | P0 |
| 身份 / 网站新增编辑、同名去重 | `identityForm` `accountForm` `clashAccount` | `IdentityForm` / `AccountForm` | P0 |
| 从平台库批量选网站（宫格） | `pickApps` | `PickAppsSheet` | P0 |
| 全局平台归类（100 平台 / 搜索 / 拖拽 / 变更提示） | `groupSheet` `pickCat` | `GroupSheet` + `CatPicker` | P0 |
| 删除确认 + 撤销 | `confirmSheet` `undoToast` | `MiscSheets` + store `undo` | P0 |
| 导入 / 导出备份（含 catMap） | `exportData` `importData` | store | P0 |
| 服务状态（网页内展示，v1.1 已移除启停） | `SVC` | `ServicePill` 纯状态牌 + `core/api.js` | P0 |
| 关系图 | `Graph` | `GraphView`（完整复刻：布局 / 聚焦 / 动画） | P1 |
| 搜索 Spotlight | `openSpot` | `Spotlight.vue` | P1 |
| 卡片排序 | `orderSheet` | `MiscSheets` | P1 |
| 主题 / PWA / Service Worker | `paintTheme` `sw.js` | `App.vue` + `public/` | P1 |
| 加密同步（Gist） | `Sync` | 保留入口，沿用既有实现 | P2 |

## 11. 迁移策略（三步走）

1. **并行**：新建 `vue-app/`，`npm install` + `npm run build` 产出 `dist/`，旧版 `account-atlas/` 原封不动并行保留。
2. **切换**：`server.mjs` 仅改 `SITE` 指向 `vue-app/dist`；重启服务，用同一份 `atlas-data.json` 验证。（旧静态站点已于 2026-11-27 移入回收站清除，不再提供回滚。）
3. **验证**：Playwright 回归 → 数据一致性比对（5 身份 / 6 网站 / catMap / 无密码字段）→ 本地与局域网双地址可访问 → 桌面入口可用。

**数据零迁移**：不写任何转换脚本，新旧版本读写同一份 JSON；备份文件 version 2 双向兼容。

## 12. 构建与部署

```bash
cd vue-app
npm install

# 开发：源码 + HMR
npm run dev          # Vite dev server，0.0.0.0:8765

# 生产：构建产物 + 预览托管（同样带 /api/* 插件）
npm run build        # -> vue-app/dist/
npm run preview      # 托管 dist，0.0.0.0:8765
```

> 生产模式下改动代码后必须重新 `npm run build`；若 `dist` 被运行中的 preview 占用导致清空失败，先停 preview 再构建，然后重新 `npm run preview`。

- `vite.config.js` 关键项：`base: './'`、`build.outDir: 'dist'`、`emptyOutDir: true`、`assetsInlineLimit: 0`（图标走 public）、`server/preview: { port: 8765, host: '0.0.0.0', strictPort: true }`、内置 `atlasApi()` 插件。
- `Cache-Control: no-store` 已保证发版后刷新即生效；dev 模式有 HMR，无需手工改 `?v=` 版本号。
- PWA：`public/` 内放 manifest / 图标 / `sw.js`；`sw.js` 改为网络优先、仅缓存图标，避免缓存带 hash 的构建产物。

## 13. 测试计划

| 类别 | 用例 |
|---|---|
| 数据 | 首次加载磁盘数据 5/6；新增→落盘→刷新仍在；删除→撤销→恢复；示例数据不回写磁盘（停机场景） |
| 视图 | 四页签切换；主页宫格全部网站；网站页分类筛选；图标三级降级 |
| 交互 | 身份 / 网站新增编辑；同名去重保留原有记录；删除确认；导入导出（含 catMap） |
| 全局归类 | 面板列出全部预设 + 自定义平台；搜索过滤；点击换分类提示「A → B」；拖拽换组；保存后所有账号同步、新增网站沿用 |
| 服务 | `/api/status` 返回 lanIp；`npm run dev` 启动后状态牌显示运行中；本机 + 局域网首页均 200；无启停请求 |
| 回归 | 0 JS 运行时错误；与迁移前 `atlas-data.json` 逐字段比对一致 |

## 14. 风险与对策

| 风险 | 影响 | 对策 |
|---|---|---|
| 示例数据回写覆盖真实数据 | 数据丢失 | 合并规则加 `demo` 拦截，已固化并写入回归用例 |
| Service Worker 缓存旧版资源 | 发版后白屏 | `sw.js` 改网络优先；`no-store` 响应头 |
| 图标 `icons/*.png` 缺失 404 | 控制台噪声 | 组件级 `onerror` 回退文字图标，不作为 JS 错误 |
| 服务未启动 / 进程被回收 | 网址打不开 | 在 `vue-app/` 重新执行 `npm run dev`（开发）或 `npm run preview`（生产）；桌面 `.lnk` 只负责打开主页 |
| 生产模式下改了代码但页面没变 | 看到旧界面 | 重新 `npm run build` 并重启 `npm run preview`（构建时需先停 preview 释放 `dist`） |
| 拖拽在 Vue 重渲染下丢失指针 | 归类不可用 | 拖拽期间只改草稿、不重排 DOM；`pointerup` 一次性提交 |
| 视觉回归 | 用户可感知 | 100% 复用 `styles.css`，新增样式仅 `scoped` |

## 15. 里程碑

| 阶段 | 产出 | 状态 |
|---|---|---|
| M1 方案 | 本文档 + 架构图 | ✅ |
| M2 工程骨架 | `vue-app/` + 核心层 + Vite 构建 | ✅ |
| M3 视图迁移 | 四个页面 + 全部弹层组件 | ✅ |
| M4 回归 | Playwright 全量自测 + 数据比对 + 双地址交付 | ✅ 28/28 PASS |
| M5 清理 | 旧测试产物 / 旧启动脚本归档至 `_legacy/`、记忆更新；旧静态站点后续已彻底清除 | ✅ |
| M6 启动方式回归 Vue 3 | `npm run dev` + Vite 插件承载 API；移除协议启停与 `server.mjs` | ✅ 14/14 PASS |
| M7 迁移 D 盘 | 整体复制至 `D:\Projects\account-atlas`、桌面快捷方式重定向、D 盘启动验证；顺带修复宽视口箭头遮挡 | ✅ 18/18 PASS |
| M8 旧文件清除 | C 盘原目录 1428 文件 + D 盘 `_legacy/account-atlas/` 119 文件移入回收站；仅剩会话锁定的空目录壳 | ✅ |

**交付实测**
- 构建产物：`dist/index.html` + `assets/index-*.js`（167 KB / gzip 61 KB）+ `assets/index-*.css`（64 KB / gzip 13 KB）。
- v1.1 起 `server.mjs` 已归档至 `_legacy/old-launch/`，由 `vite.config.js` 的 `atlasApi()` 插件提供 `/api/*`；启动方式改为 `npm run dev`。
- 端到端 28 项全通过、0 JS 运行时错误：Vue 挂载、四栏导航、主页/网站页 6 个宫格、筛选、详情编辑落盘、同名去重、删除+撤销、全局设置、100 平台归类、搜索、11 分类宫格、变更提示、catMap 落盘、备份导出含 catMap、服务状态。
- 数据：迁移前后 `atlas-data.json` 逐字节一致（5 身份 / 6 网站、无 demo、无密码）。
- 本机 `127.0.0.1` 与局域网（`lanIp` 动态读取，迁移后为 `192.168.0.5`）均实测：首页 200、JS/CSS/manifest/icon 200、页面 6 个宫格、服务状态「运行中」、0 JS 错误。
- 关系图专项 18 项全 PASS：画布 380×408（修复被全局 `svg{22px}` 压扁的显示 bug）、5 身份卡片 / 6 网站节点 / 6 连线、点击聚焦高亮、详情弹层、浅色主题，0 JS 错误。
- 卡片排版专项 17 项全 PASS（画布 380×528）：修复主标题与副标题因负 margin + 62px 卡片高度而真实重叠 2px 的问题；卡片增至 82px 并把名称/账号收进 `.mtxt` 分组，卡片间隙 16→18px、网站节点间隙 0→12px、分组标签到卡片 7.1→14.1px，深色/浅色截图复核清晰。
- 卡片轮播专项 24 项全 PASS、0 JS 错误：修复主页卡片 `gap:0` 紧贴且桌面鼠标无法切换的问题；新增 `WalletDeck.vue` 复刻 coverflow 3D（当前卡片 scale 1 / 两侧 rotateY + 缩小 + 变暗），布局 gap 0→18px、宽视口视觉间距约 51px；补齐鼠标拖拽吸附、左右箭头、可点圆点、← → 方向键、点非当前卡片先居中再点开详情；垂直滚轮不劫持页面滚动；窄视口 494px 与宽视口 1100px、深色/浅色均截图复核。
- 桌面仍只保留「账号星图」一个 `.lnk`；`open-account-atlas.vbs` 已简化为只打开主页，不再拉起后台进程。
- **迁移 D 盘专项（2026-11-27）18 项全 PASS、0 JS 错误**：完整复制 1426 文件 / 72M 至 `D:\Projects\account-atlas`，9 个关键文件 md5 一致；D 盘 `node_modules` 直接 `npm run build` 成功；POST 回写验证服务只写 D 盘 `atlas-data.json`（C 盘备份 `savedAt` 不变）；桌面 `.lnk` 参数与图标重定向到 D 盘，原文件备份至 `_legacy/old-launch/账号星图.lnk.bak`；本地与局域网首页 / JS / CSS / manifest / 图标 / `api/data` 全 200。
- **顺带修复宽视口轮播箭头遮挡**：`styles.css` 中 `.wallet{padding-bottom:52px;margin-bottom:-38px}` 的负边距让 wallet 盒子下探盖住 `.deck-nav`，`elementFromPoint` 命中 `DIV.wallet` 而非按钮，导致 1100px 宽视口下真实鼠标点不到箭头 / 圆点（DOM `click()` 正常，故旧测试未发现）。给 `.deck-nav` 加 `position:relative;z-index:2`，视觉零变化；宽视口实测点击后 `active 0→1→0`、`scrollLeft 0→364→0` 稳定。

## 16. 后续演进建议（不在本期）

- 逐步引入 TypeScript + `zod` 校验 `atlas-data.json`，防手工改坏数据。
- 把 `/api/data` 升级为带 ETag 的乐观并发，替代 `localAt` 时间戳。
- 关系图在当前 DOM 版（已完整复刻原版布局与聚焦交互）基础上换 `d3-force` 或 Canvas，支持拖拽与缩放。
- 加密同步改为可插拔 provider（Gist / WebDAV / 自建）。
- **旧文件清除（2026-11-27）**：C 盘 `2026_11_22_17-25-24` 内 1428 文件与 D 盘 `_legacy/account-atlas/` 119 文件全部移入回收站（可还原）；`.workbuddy` 4 份日志在 D 盘有完整副本。C 盘仅剩空目录壳（WorkBuddy 会话主进程锁定 cwd，PID 18880，无法删除），不影响任何功能。清理后服务、数据、桌面入口、构建产物复核全部正常。
