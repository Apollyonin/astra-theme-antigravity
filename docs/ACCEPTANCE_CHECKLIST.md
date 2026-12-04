# Ad Astra // LONE TRAIL v3.0 端到端验收清单

本清单用于验收 **Track A (`host-overlay` + `deployer/patch_asar.py`)** 与 **Track B (`mcp-studio` + `sync_plugin.py`)** 在本地 Google Antigravity 桌面客户端中的完整闭环表现。

---

## 一、构建与部署前检查

1. **全量类型检查与构建**：
   ```powershell
   npm install
   npm run typecheck
   npm run build
   ```
   - 确认产出 `packages/design-tokens/dist/{tokens.css,studio-tokens.css,presets.json}`
   - 确认产出 `packages/host-overlay/dist/{overlay.js,overlay.css}` 与 `dist-playground/index.html`
   - 确认产出 `packages/mcp-studio/dist/{studio.html,server.mjs}`
2. **干跑 ASAR 校验 & 插件同步**：
   ```powershell
   npm run dry-run:asar
   npm run sync:all
   ```
   - 确认 `[DRY-RUN PASS]` 且 `legacy v1 attach = False`
   - 确认 `~/.gemini/config/plugins/ad-astra-studio/` 下 6 项核心文件均为 `[OK]`

---

## 二、客户端投入使用与热同步验证

> 注意：写入 `app.asar` 前需关闭 `Antigravity.exe`（可用 `-RestartAntigravity` 自动重启）。

```powershell
.\packages\deployer\apply_astra.ps1 -Action apply -Build -RestartAntigravity
```

1. **Track A 宿主界面验收**：
   - [ ] 启动时播放 5 阶段 `Ad Astra` 序幕动画（`T-03 → T-02 → T-01 → LIFTOFF`），按 `Esc` 或点击可跳过。
   - [ ] 顶栏右侧显示 Shadow DOM 隔离的 **Ad Astra · 阶段** 徽章（左键切相带冲击波、右键/`Alt+左键`切换 `ONLINE / BYPASS`）。
   - [ ] 航电侧边栏顶部显示炭黑三色徽章卡，新建对话按钮为环形勋章悬停扫光样式，选中对话行带有左侧 4px 三色垂直条纹。
   - [ ] 快捷键 `Alt+Shift+A`（启停）、`Alt+Shift+P`（切相）、`Alt+Shift+B`（重播序幕）正常响应。
   - [ ] 打开客户端内置设置弹窗与右键菜单，背景 100% 不透明且无模糊遮挡；代码块语法高亮与 Git Diff 色彩未被 CSSOM 扫描器破坏。

2. **Track B 官方 MCP App 入口验收**：
   - [ ] **侧边栏 (`aux_pane`) 入口**：点击聊天右侧辅助面板 `+` 按钮，可见 `Ad Astra Studio` 并可正常加载单文件面板。
   - [ ] **左侧栏 (`global`) 入口**：点击左侧导航栏 `Ad Astra Studio` 全页视图可正常加载（且 `global` 视图下自动隐藏「发送状态摘要到当前对话」按钮）。
   - [ ] **无守护进程实时热同步（Track B → Track A）**：
     - 在 Studio 中切换四阶段（`lunar` / `starfield` / `rhine` / `stasis`）或切换 `ONLINE / BYPASS` 物理开关，主窗口在 `< 150ms` 内无刷新同步切相并触发冲击波；
     - 在 Studio 中调节布局密度（紧凑/标准/宽松）、编辑自定义启动词、开启昼夜日程，主窗口立即响应；
     - 点击 Studio 中「重播序幕」环形勋章，主窗口立即播放 5 阶段序幕；
     - 确认 `~/.gemini/antigravity/ad-astra/config.json` 中 `revision` 递增落盘，且无任何独立后台守护进程残留。

---

## 三、原版功能回归 & 合规安全核查

- [ ] **原版核心功能无损**：正常发送消息、流式输出（输入台三色条纹流动 + 顶栏轨道旋转加速）、代码编辑器、终端与插件管理均正常可用。
- [ ] **合规红线检查**：未配置或修改 `CLOUD_CODE_URL`，未启动任何本地 MITM 代理，100% 走官方订阅通信。

---

## 四、一键无损还原官方原版验收

```powershell
.\packages\deployer\apply_astra.ps1 -Action restore -RestartAntigravity
python packages\deployer\patch_asar.py --check
```

- [ ] 还原后客户端恢复为 100% 纯官方原版外观。
- [ ] `--check` 输出 `v3 attach: False`、`v3 main blob: False`、`legacy v1 attach: False`，且 `app.asar` SHA-256 与归档官方基线完全一致。
