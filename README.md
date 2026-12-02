# Compact UI · 紧凑界面

参考 Plutonium 的紧凑界面（Compact UI）机制，为 Foundry VTT **V13** 实现的独立轻量模组。提供 11 项可单独开关的客户端视觉紧凑选项，全部支持即时生效、无需刷新页面。

## 功能清单

所有开关默认启用，均保存在客户端本地（`scope: "client"`），只影响当前用户视角：

| 设置项 | 作用域 | 说明 |
| --- | --- | --- |
| 紧凑场景目录 | `#scenes` / `#scenes-popout` | 场景条目压缩至 `30px` 高度，单行居中省略显示名称，并压缩折叠文件夹边距。 |
| 紧凑角色目录 | `#actors` / `#actors-popout` | 缩略图裁剪居中、行高压缩至 `24px`，并同步收紧嵌套文件夹标题。 |
| 紧凑物品目录 | `#items` / `#items-popout` | 与角色目录相同的 `24px` 紧凑条目与折叠文件夹布局。 |
| 紧凑日志目录 | `#journal` / `#journal-popout` | 日志条目行高压缩至 `24px`，左内边距收紧为 `8px`。 |
| 紧凑掷骰表目录 | `#tables` / `#tables-popout` | 掷骰表条目行高压缩至 `24px`，裁剪缩略图并收紧文件夹标题。 |
| 紧凑牌堆目录 | `#cards` / `#cards-popout` | 牌堆条目行高压缩至 `24px`，裁剪缩略图并收紧文件夹标题。 |
| 紧凑合集包目录 | `#compendium` / `#compendium-popout` | 保留横幅底图的同时将名称、来源包名与状态图标排为单行横排，并维持原生 `[hidden]` 筛选。 |
| 紧凑宏目录 | `#macros` / `#macros-popout` | 宏条目行高压缩至 `24px`，裁剪缩略图并收紧文件夹标题。 |
| 紧凑目录操作按钮 | `.sidebar-tab .action-buttons` | 降低侧栏顶部“创建文档/创建文件夹”按钮高度至 `20px`。 |
| 紧凑窗口标题栏按钮 | `.window-app`（非 `dnd5e2` / `monarch`） | 为旧版 Application V1 窗口提供页签风格的紧凑标题栏按钮与关闭按钮。 |
| 紧凑聊天记录 | `#chat` / `#chat-popout` | 压缩消息内边距并移除圆角；30 秒内同作者、同颜色、同别名与同密语/盲骰设置的连续消息自动折叠合并。按住 `Shift` 悬停在折叠消息上可临时展开消息头与删除按钮。 |

## 安装

将 `module/` 目录内容放入 Foundry 数据目录的 `Data/modules/compact-ui/`（确保目录下直接包含 `module.json`），重启或在世界“管理模组”中启用 **Compact UI · 紧凑界面**。使用 `pnpm run package` 生成的发行 ZIP 内已包含 `compact-ui/` 顶层目录。

## 开发与验证

```bash
pnpm install
pnpm run check
pnpm test
pnpm run package
```

- `pnpm run check`：校验 `en.json` 与 `cn.json` 键值完整性、对所有 `.mjs` 脚本执行 `node --check`，并运行 `tsc --noEmit` 静态类型检查（基于 `fvtt-types` V13.351）。
- `pnpm test`：运行 `tests/*.test.mjs`（涵盖特性目录、根类名门控、聊天分组规则、`jsdom` 下的 `MutationObserver`/删除动画/悬停交互与 CSS 结构约束）。上述测试基于 `jsdom` 与模拟数据，不等同于在真实 Foundry 客户端中的实机验收。
- 实机验收建议：使用 `node ../../tools/fvtt-dev.mjs --world <world> --link compact-ui` 启动隔离测试实例，分别核对八类目录及弹出窗口、合集包类型筛选、30 秒内连续发消息与 `Shift` 悬停删消息，以及关闭任意开关后界面立即恢复原生状态。
