# Ad Astra // LONE TRAIL (孤星) v3.0

基于《明日方舟：孤星》的 **NASA 朋克（NASA-Punk）**、**远视主义（Farsightedness）** 与 **Dieter Rams 磁带盒未来主义** 美学，为 Google Antigravity 桌面客户端打造的**双轨解耦 UI 重构工程**。

## 架构总览（Dual-Track Monorepo）

```text
Ad Astra/
├── packages/
│   ├── design-tokens/   # SSOT：4 套孤星阶段色板、三色条纹、排版/密度/动效 Token (CSS + TS)
│   ├── host-overlay/    # Track A：轻量宿主视觉层、受保护 CSSOM 扫描器、Shadow DOM 徽章与 Playground
│   ├── mcp-studio/      # Track B：官方 MCP App 飞控工作台（阶段 4）
│   └── deployer/        # 无守护进程 ASAR 基线归档、注入与 --restore 工具链（阶段 3–4）
├── docs/
│   └── DESIGN_SYSTEM.md # 完整设计规范与契约文档
└── legacy_reference/    # v2.0 只读参考资产
```

## 重构推进阶段

- **阶段 1（已完成）**：设计提取与架构蓝图（`docs/DESIGN_SYSTEM.md`）
- **阶段 2（已完成）**：Monorepo 骨架、`@ad-astra/design-tokens` 与升级版浏览器 Playground
- **阶段 3（已完成）**：`host-overlay` 宿主适配层（`HostDomObserver` / `ScheduleWatcher` / `ConfigBridge`）与 `deployer` 无损 ASAR 注入/还原链
- **阶段 4（已完成）**：官方 MCP App `@ad-astra/mcp-studio`（`aux_pane` + `global` 双入口）与 `sync_plugin.py` 插件部署，验收清单见 [docs/ACCEPTANCE_CHECKLIST.md](docs/ACCEPTANCE_CHECKLIST.md)

## 快速启动与部署命令

```powershell
# 1. 安装依赖与全量构建
npm install
npm run typecheck
npm run build

# 2. 启动浏览器 Playground（本地可视化沙盒）
npm run dev:playground

# 3. 一键同步 Track A 资产与 Track B MCP App 插件（~/.gemini/config/plugins/ad-astra-studio/）
npm run sync:all

# 4. 检查 ASAR 与干跑校验（不修改在线 app.asar）
npm run check:asar
npm run dry-run:asar

# 5. Windows 一键注入 / 无损恢复官方原版
.\packages\deployer\apply_astra.ps1 -Action apply -Build -RestartAntigravity
.\packages\deployer\apply_astra.ps1 -Action restore -RestartAntigravity
```

## 安全与合规红线

- **100% 官方原生通信**：无 MITM 代理、不修改 `CLOUD_CODE_URL`、不劫持官方核心业务 JS 与 IPC。
- **零常驻守护进程**：仅静态构建产物注入，支持官方基线校验归档与一键 `--restore` 无损恢复。
- **宿主隔离与静默降级**：自定义顶栏徽章挂载于独立 Shadow DOM，任何模块异常静默降级，不影响原版聊天与代码编辑功能。
