# Ad Astra 项目摘要

## 项目定位与包结构

- Ad Astra 是面向 Google Antigravity 桌面客户端的双轨解耦 UI 项目，当前正式版本为 `1.2.0`。
- `packages/host-overlay`：注入 Antigravity 的 CSS/JS 主题层。源码重点目录为 `src/layout-shell/*.css`、`src/widgets`、`src/dom-adapters`、`src/theme-engine`。
- `packages/design-tokens`：共享设计 Tokens 的单一事实来源，向 overlay 与 Studio 提供 CSS/TypeScript 资源。
- `packages/mcp-studio`：官方 MCP App Studio。
- `packages/playground`：独立工作台沙盒。
- `packages/deployer`：部署与发布工具，包含 `patch_asar.py`、`sync_plugin.py`、`release_sync.py`。

## 注入机制

- ASAR 补丁调用 `packages/deployer/ad-astra-main.js`。
- 该模块从 `~/.gemini/antigravity/ad-astra/deploy.json` 读取 `overlayDistDir`，通常指向 `packages/host-overlay/dist`。
- 它通过 `insertCSS(css, { cssOrigin: 'user' })` 注入 `overlay.css`，再执行 `overlay.js`。
- User-Origin 的 `!important` 规则可压过 CDP 注入的 Author `<style>` 预览规则。

## DOM 适配约定

- 所有样式规则限定在 `html[data-astra-engine="on"]` 下。
- `host-tagger.ts` 负责打 `data-astra-module` 标记，已知模块包括 `archive-drive`、`crt-bezel`、`crt-monitor`、`breadcrumb-bar`、`aux-bezel`、`aux-bay`、`window-controls`、`topbar-pill-left` 等。
- Bypass 通过 `window.__AD_ASTRA__.disable` 实现，必须完全还原宿主状态。

## 第三方与宿主兼容

- Obsidian Prism 使用 `[data-ag-cs-style]`。其规则常挂在 `#antigravity\.agentSidePanelInputBox` 下，覆盖时需使用包含该 ID 的选择器。
- Antigrative Dashboard v0.9.25 与 AGY Capsule 的遥测停靠在输入框下方边栏，采用 tray 模式并预留 `margin-bottom`。
- 原生内置浏览器使用 WebContentsView，通过 `data-has-browser-hole` 与 `[data-browser-hole]` 实现透视。
- 严禁修改 `~/.gemini/config/plugins/{agy-capsule,antigravity-pulse,obsidian-prism}`。

## 验证与调试

- `npm run typecheck`
- `npm run build`
- `node --check packages/host-overlay/dist/overlay.js`
- 回归命令：`node "C:\Users\Administrator\.gemini\antigravity\brain\1acedc31-54a2-4195-9bc5-ed7955552d15\scratch\verify_v36.mjs"`
- 实机调试使用 `%APPDATA%\Antigravity\DevToolsActivePort` 对应的 CDP，只做只读检查。

## 发布与派单边界

- Beta 发布命令为 `python packages/deployer/release_sync.py --channel beta --build --push`，采用 `X.Y.Z.N` 预发布编号；改动通过验证后由 Gemini / Antigravity 自动推送 Beta 版（当前正式版基线为 `1.2.0`）。
- 正式版发布到 `main` 仅在用户明确确认后执行。
- 派单内禁止 Codex 自行发布或推送，禁止重启 `Antigravity.exe`；派单超时或熔断时由 Antigravity 自动重派一次。
