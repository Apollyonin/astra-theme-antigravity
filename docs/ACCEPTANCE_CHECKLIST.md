# Ad Astra // LONE TRAIL v1.1.2.4 (Stitch Avionics Workbench) 端到端验收清单

本清单用于验收经过 **Google Stitch** 重塑后的 **Track A (`host-overlay/layout-shell`)** 与 **Track B (`mcp-studio`)** 在本地 Google Antigravity 桌面客户端中的完整闭环表现。

---

## 一、构建与前置验证

1. **全量类型检查与构建（4 个 Workspace 包）**：
   ```powershell
   npm install
   npm run typecheck
   npm run build
   ```
   - 确认产出 `packages/design-tokens/dist/{tokens.css,studio-tokens.css,presets.json}`
   - 确认产出 `packages/host-overlay/dist/{overlay.js,overlay.css}`
   - 确认产出 `packages/playground/dist/index.html`
   - 确认产出 `packages/mcp-studio/dist/{studio.html,server.mjs}`
2. **干跑 ASAR 校验 & 资产/插件全量同步**：
   ```powershell
   npm run dry-run:asar
   npm run sync:all
   ```
   - 确认 `[DRY-RUN PASS]` 且 `~/.gemini/config/plugins/ad-astra-studio/` 下 6 项文件均为 `[OK]`。

---

## 二、客户端注入与视觉/功能全面回归验证

> 注意：写入 `app.asar` 前需保存工作并关闭 `Antigravity.exe`（可用 `-RestartAntigravity` 自动重启）。

```powershell
cd "c:\Users\Administrator\Documents\Gemini Antigravity\Ad Astra"
.\packages\deployer\apply_astra.ps1 -Action apply -Build -RestartAntigravity
```

1. **Track A 四区航电工作台视觉与原生交互回归**：
   - [ ] **顶栏航电轨**：40px 顶轨展示分段辅助 Tab（选中态高对比反转且关闭按钮 `×` 可点击）+ Shadow DOM 隔离的双件挂件（`Ad Astra · LUNAR WHITE` 胶囊 + `[status: NOMINAL / STREAMING]` 徽标）。左键胶囊四阶段切相（带冲击波），右键 / `Alt+左键` 瞬切 `ONLINE / BYPASS`。
   - [ ] **左侧任务索引甲板**：顶部方框 `∞ (+/-)` 品牌铭牌 + `LAUNCH NEW MISSION` 全宽行动条（右侧虚线圆环 `+` 悬停旋转扫光）+ 胶片铭牌对话行（选中态黑/白反转 + 4px 垂直三色脊线）。新建对话与切换历史会话事件 100% 正常。
   - [ ] **中央去气泡化任务日志流**：24px/144px 工程制图网格 + 右上同心轨道水印；用户消息呈全宽简报条、思考过程呈青绿左轨可折叠托盘、工具调用呈琥珀左轨仪器舱（审批按钮 100% 可点击）、代码块呈暗房终端框且语法高亮未被破坏。
   - [ ] **底部磁带盒指令台**：顶部贯通 3px 三色条纹（AI 流式输出时连续流动）；模型切换、模式切换、附件上传、`/` 斜杠指令、发送/停止按钮 100% 正常触发。
   - [ ] **右侧辅助舱与弹窗保护**：Code Diff 红/绿语义色完整保留；内置浏览器、Artifacts、终端、插件页及设置弹窗 100% 不透明无模糊遮挡。
   - [ ] **快捷键验证**：`Alt+Shift+A`（`BYPASS` 瞬回原版）、`Alt+Shift+P`（四阶段切换）、`Alt+Shift+B`（重播 5 阶段序幕）。

2. **Track B「Ad Astra Studio」MCP App 与无守护热同步验证**：
   - [ ] 在右侧辅助面板 `+`（`aux_pane`）和左侧导航栏（`global`）均可打开 `Ad Astra Studio`（对齐 Stitch `02-flight-control-studio.png`：12 栏非对称 2×2 阶段卡片、4 通道勋章继电器、昼夜日程与密度双栏、自定义启动词、底部炭黑遥测栏）。
   - [ ] 在 Studio 中切换 `RL-01 ~ RL-04`、切换 `PWR ONLINE/BYPASS`、修改密度/启动词、点击「重播序幕」，主窗口 `< 150ms` 内实时同步响应，零独立后台进程残留。
   - [ ] `global` 视图自动隐藏「SEND TELEMETRY SUMMARY」按钮；`aux_pane` 视图可正常发送状态摘要到当前对话。

---

## 三、合规安全与一键无损还原官方原版

- [ ] **合规核查**：未修改 `CLOUD_CODE_URL`，未启动任何本地 MITM 代理，100% 走官方订阅额度与原生通信。
- [ ] **无损还原**：
  ```powershell
  .\packages\deployer\apply_astra.ps1 -Action restore -RestartAntigravity
  python packages\deployer\patch_asar.py --check
  ```
  - 确认还原后客户端恢复纯官方原版，且 `app.asar` SHA-256 与已归档官方基线字节级完全一致。
