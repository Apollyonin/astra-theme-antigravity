# Ad Astra // LONE TRAIL (孤星) v1.1.2.5 — Stitch-Driven Avionics Workbench

基于《明日方舟：孤星》的 **NASA 朋克（NASA-Punk）**、**远视主义（Farsightedness）** 与 **Dieter Rams 磁带盒未来主义** 美学，先经 **Google Stitch MCP** 确立设计规范（`.stitch/DESIGN.md`）并生成三张桌面航电工作台蓝本，再以**路线一双轨解耦架构**彻底重构 Google Antigravity 桌面客户端。

## 架构总览（Stitch-Driven Dual-Track Monorepo）

```text
Ad Astra/
├── .stitch/
│   ├── DESIGN.md        # Stitch 项目级 Design System（assetId: 8cce7f9004144e1d88567963abe62e3e）
│   ├── metadata.json    # Stitch 项目与屏幕索引
│   └── exports/         # Stitch 导出的 3 张新式工作台高保真截图与 HTML 资产
├── packages/
│   ├── design-tokens/   # SSOT：对齐 Stitch 规范的 4 套孤星阶段色板、暗房终端、排版与密度 Tokens
│   ├── host-overlay/    # Track A：激进结构级视觉重塑层（layout-shell + dom-adapters + theme-engine + effects + Shadow DOM 挂件）
│   ├── playground/      # 独立工作台沙盒（1:1 复刻 Stitch 四区工作台，含 Git Diff 与 CSSOM 保护实时校验）
│   ├── mcp-studio/      # Track B：按 stitch::react-components 构建的官方 MCP App 飞控中心
│   └── deployer/        # 无守护进程 ASAR 注入/还原链（patch_asar.py）与官方插件部署（sync_plugin.py）
├── docs/
│   ├── DESIGN_SYSTEM.md
│   └── ACCEPTANCE_CHECKLIST.md
└── legacy_reference/    # v2.0 历史只读参考资产
```

## 重构推进阶段

- **阶段 1（已完成）**：基于 `taste-design` / `design-md` 编写 `.stitch/DESIGN.md` 并注册 Stitch 项目级 Design System
- **阶段 2（已完成）**：通过 Stitch 生成「Lunar White 主航电工作台」「Flight Control Studio」「Starfield Void 暗色变体」3 张高保真界面并导出至 `.stitch/exports/`
- **阶段 3（已完成）**：重构 `design-tokens`、`host-overlay/layout-shell`（去气泡指令条/遥测托盘/仪器舱/暗房终端/磁带盒指令台）、独立 `packages/playground` 与 `deployer` 无损注入链
- **阶段 4（已完成）**：按 `stitch::react-components` 重构 `@ad-astra/mcp-studio` 对齐 Screen 2 并部署至 `~/.gemini/config/plugins/ad-astra-studio/`，验收清单见 [docs/ACCEPTANCE_CHECKLIST.md](docs/ACCEPTANCE_CHECKLIST.md)

## AGY Market 安装与 `app.asar` 宿主补丁步骤（必读）

本插件采用**官方安全模式**（零 MITM 代理、不修改 `CLOUD_CODE_URL`），包含 **Track B 官方飞控面板（MCP App `Ad Astra Studio`）** 与 **Track A 桌面工作台视觉重塑（`app.asar` 注入）**：

1. **首次通过 AGY Market 安装后**，以及 **每次通过 AGY Market 更新插件后**，Track B 控制台会自动就绪，但工作台整框航天航电皮肤（Track A）需要你进入插件目录（`~/.gemini/config/plugins/ad-astra-studio/`）执行一次内置补丁脚本并重启 Antigravity：
   ```powershell
   # Windows 一键应用预构建宿主补丁并重启 Antigravity（无需 Node/npm 构建）
   .\packages\deployer\apply_astra.ps1 -Action apply -RestartAntigravity

   # 或者使用 Python 手动应用 / 检查 / 无损恢复官方原版 app.asar
   python packages/deployer/patch_asar.py --apply
   python packages/deployer/patch_asar.py --check
   .\packages\deployer\apply_astra.ps1 -Action restore -RestartAntigravity
   ```
2. **用户配置持久化**：主题阶段、昼夜日程、布局密度与自定义启动词保存在 `~/.gemini/antigravity/ad-astra/config.json`，插件更新不会覆盖用户数据。

---

## 快速启动与部署命令（源码开发）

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

## 生态兼容与友情链接

- **[Obsidian Prism](https://github.com/RMvdesi/obsidian-prism)**（[@RMvdesi](https://github.com/RMvdesi)）：Antigravity 光学外观与流光扩展。Ad Astra 在不修改 Obsidian Prism 任何源码的前提下，通过外部样式与宿主变量桥接完整适配其 `v1.0.9+` 的极光底栏、对话流光边框、控制中心 Hub、明暗极性同步、速率小窗及旁路状态协同；感谢作者在 [RMvdesi/obsidian-prism#373](https://github.com/RMvdesi/obsidian-prism/issues/373) 中提供 `palette: "host"` 宿主配色接口。
