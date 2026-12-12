# GIT-RULES.md — 提交、标签与 CHANGELOG 规范

> 本细则是 `AGENTS.md` 第 9 节的展开；这里只约束本仓库。规则变更直接改本文件。

## 1. 分支

- 主分支 `main`，保持可发布状态；日常改动在 `main` 上小步提交。
- 不长期保留特性分支，合并后删除。

## 2. 提交信息格式（Conventional Commits）

结构：`<类型>: <中文简述>`

- **类型**：
  - `feat`：新功能
  - `fix`：修缺陷
  - `refactor`：重构，不改外部行为
  - `style`：样式、文案、排版
  - `chore`：构建、配置、依赖、目录整理、发布动作
  - `docs`：文档
  - `test`：测试
- **简述**：中文、祈使语气，说清做了什么，句尾不加句号。
- **一个提交只解决一件事**；多件事拆开提交，不顺手混入无关改动。

示例：

```
feat: 关系图支持单击卡片浮到左列顶部
fix: 拖拽归类时指针在重渲染后丢失
chore: 本地端口对齐线上 3103 / 5103
docs: 补充提交与发布规范
```

## 3. 标签（tag）

- 格式：`vX.Y.Z`（语义化版本），打 **annotated tag**：`git tag -a vX.Y.Z -m "..."`。
- 标签由 `npm run release` 自动创建；`npm run push` 复用当前版本号 tag（已存在则跳过打标签）；不手动打轻量 tag。
- 版本位：

| 改动 | 升位 |
|---|---|
| 数据不兼容、接口契约变更 | MAJOR |
| 新功能、界面重构、默认行为变化 | MINOR |
| 修缺陷、样式文案、内部重构 | PATCH |

- **自动判定**：`release` 不传版本位参数时，按信号自动归位，优先级 提交前缀 > CHANGELOG 分类 > 改动路径：`feat:` / 未发布段「新增」「移除」→ MINOR；`fix:` / `refactor:` / `style:` / `chore:` / `docs:` / `test:` / 「修复」「调整」→ PATCH。
- **MAJOR 不自动授予**：命中 `BREAKING CHANGE` 或前缀 `!` 等破坏性信号时脚本中止，需人工确认后显式 `--major`。
- 显式覆盖：`--bump patch|minor|major` 最高优先，其次 `--major` / `--minor`；`--no-auto` 关闭自动判定、默认 PATCH。
- 标签只打在已发布、可回滚的提交上。

## 4. CHANGELOG 写法

- 文件：根目录 `CHANGELOG.md`，遵循 Keep a Changelog 风格。
- 版本节格式：`## vX.Y.Z — YYYY-MM-DD`（全角破折号前后各一个空格），最新版本在最顶部。
- 分类：`新增` / `调整` / `修复` / `移除`，按需出现，不写空段。
- **未发布段**：`## 未发布` 是日常条目的暂存区。`deploy/push.mjs` 把 `--notes` 按 `--category`（默认「调整」）追加到该段对应分类小节，重复条目跳过；不开版本节、不升版本。
- **冻结**：`deploy/release.mjs` 发版时把未发布段累积条目按分类搬进新版本节，并入本次 `--notes`（归「调整」），随后清空暂存段；未预填时条目经 `--message` / `--notes` 传入。
- 纯文档、测试、依赖升级不单独占版本号，记录进随附版本条目。
- 条目正文不写提交短 hash。

## 5. 版本号一致性

- 唯一来源：根 `package.json`；`client/package.json`、`server/package.json` 三处同步，由 `deploy/release.mjs` 写回。
- 发版后用 `grep -rn "<旧版本>"` 确认没有残留。

## 6. 发版流程

- **三类操作不混用**：发版（`npm run release`）归档确定版本（走下面固定顺序）；`npm run push` 不升版本、不写 CHANGELOG，只把改动提交、打当前版本号 tag 推库并同步服务器；`ship` 只同步产物，不升版本、不打标签、不动 Git。三者都须用户明确确认后执行，不手工 `git commit` / `git push`；发版不是默认收尾，日常自测通过后默认 `ship` 推产物。
- 发版等价手工步骤，顺序固定：
  1. 升版本（默认 PATCH；`--minor` / `--major` 改升位），根 / client / server 三处 `package.json` 同步
  2. 在 `CHANGELOG.md` 顶部插入 `## vX.Y.Z — 日期`
  3. `npm run build`
  4. `git add -A` → `git commit -m "release: vX.Y.Z"`
  5. `git tag -a vX.Y.Z -m "<要点>"`
  6. `git push origin HEAD --follow-tags`
  7. 打包 `client/dist` → scp 到服务器 → 原子替换 → 写 `VERSION` → 健康检查探活 15 秒
- 只推产物：`npm run ship`；连后端并重启：`npm run ship:server`。
- 快照交付：`npm run push`；流程为 `npm run build` → `git add -A` → `git commit -m "chore: <要点>"` → 复用当前版本号 tag（已存在跳过）→ `git push origin HEAD --follow-tags` → 调 `ship` 同步服务器。
- 脚本选项：`release` 支持 `--bump patch|minor|major`、`--major` / `--minor`、`--no-auto`（关闭自动判定）、`--server`、`--no-ship`、`--no-bump`（不升版本）、`--dry-run`、`--message` / `--notes`；`push` 支持 `--server`、`--no-ship`、`--dry-run`、`--message` / `--notes`。

## 7. 哪些不入库

- 不提交 `node_modules/`、`dist/`、`server/data/*.json`、`*.log`、`deploy/host.json`、`.workbuddy/`。
- 提交与代码里不写本机绝对路径、个人账号；服务器地址只出现在部署配置与部署文档中。
