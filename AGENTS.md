# AGENTS

本文件指导自动化助手在 Compact UI 项目中工作。

开始任务前，必须先阅读并遵循工作区公共规则 [../../AGENTS.md](../../AGENTS.md)，再阅读本文件。以下仅列出项目专属要求。

## 项目入口

- `DESIGN.md`：产品目标、用户体验与成功标准。
- `README.md`：功能清单、开发命令、打包与验证说明。
- `module/module.json`：Foundry V13 模组清单。
- `module/styles/compact-ui.css`：全部紧凑样式（位于 `@layer modules` 内，由 `:where(html.<feature-class>)` 门控）。
- `module/scripts/features.mjs`：11 项特性注册表、根类名同步与聊天分组纯规则逻辑。
- `module/scripts/chat.mjs`：面向 `#chat` 与 `#chat-popout` 的聊天消息 DOM 协调器与 `Shift` 悬停检查绑定。
- `module/scripts/main.mjs`：Foundry `init`、`ready` 与聊天钩子接入层。
- `types/`：TypeScript 声明契约（不进入发行包）。
- `tests/`：`node --test` 单元测试、jsdom DOM 测试与样式结构校验。

## 实现原则

- 保持零构建原生 ESM（`.mjs`）与单份样式表，不引入 `!important` 或与 `compact-ui` 无关的全局 UI 修改。
- 聊天样式与 DOM 协调仅作用于 `#chat` 与 `#chat-popout`，不得修改 `#chat-notifications`。
- 合集包横排规则必须保留 `[hidden]` 过滤属性行为，不得覆盖原生隐藏状态。

## 验证与部署

完整检查与测试命令为 `pnpm run check`、`pnpm test`，发行打包命令为 `pnpm run package`。

验证时重点覆盖：11 项开关的独立即时生效、连续聊天分组的 30 秒阈值与身份字段边界、消息删除/更新/向上滚动加载后的重排、`Shift` 悬停展开行为，以及 `#chat-notifications` 隔离性。
