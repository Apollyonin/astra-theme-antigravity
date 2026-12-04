# 角色与总目标
你是一名资深前端架构师、Electron 界面工程专家与 Design System 设计师。现在需要你为 **Google Antigravity 桌面客户端** 在当前新项目目录（`Ad Astra`）中完成一次**从零开始的 UI 架构级彻底重构**。

核心原则：
1. **严格保留现有的「Ad Astra // LONE TRAIL（孤星）」视觉设计风格**：
   - 基于《明日方舟：孤星》的 **NASA 朋克（NASA-Punk）**、**远视主义（Farsightedness）** 与 **Dieter Rams 磁带盒未来主义** 美学，完整继承 `legacy_reference/` 中沉淀的视觉基因、四阶段色板、三色条纹、航天航电质感与动效灵魂。
2. **彻底推翻旧的“插件级 / 单体注入脚本”架构**：
   - 严禁在 `legacy_reference/engine/astra-runtime.js` 与 `legacy_reference/themes/astra-core.css` 的庞大单体脚本上继续缝合或修补，也严禁直接编辑解包后的 Antigravity 官方混淆前端代码。
   - 原版内嵌在宿主 DOM 里的重交互弹窗（如旧版「飞控控制台」模态框）必须从宿主注入层彻底剥离。
3. **采用“双轨解耦架构（路线一）”**：
   - 将整个重构工程拆分为 **「Track A：独立工程编译的轻量化宿主 UI 注入层」** 与 **「Track B：官方 MCP Apps 承载的复杂交互面板」**，二者共享同一套 Design Tokens 与本地 JSON 偏好配置。

---

## 一、必须严格遵守的安全与合规红线（最高优先级）
1. **100% 走 Antigravity 官方订阅额度与原生通信**：
   - 严禁配置或启动任何本地 MITM 代理、严禁修改 `CLOUD_CODE_URL`、严禁拦截/篡改上游网络请求、严禁读取或复用任何内部 OAuth/Session Token。
   - 严禁替换、逆向或劫持 Antigravity 官方核心业务 JS 与 Electron IPC 协议。
2. **零常驻守护进程 & 无损可回滚**：
   - 注入层只做静态构建产物注入，不留任何后台驻留进程。
   - 任何涉及 `app.asar` 的写入都必须先校验并归档当前版本的官方原版基线，且始终保留一键无损恢复官方原版（`--restore`）的能力。
3. **宿主隔离与无破坏降级**：
   - 注入到原版窗口里的自定义 UI 控件（如顶栏徽章）必须挂载在独立容器 / Shadow DOM 中，严禁侵入或破坏官方 React 组件树的内部状态；任何增强模块异常时必须静默降级，不得影响原版聊天与代码编辑功能。

---

## 二、设计风格继承要求（先从 `legacy_reference/` 提取，再重构）
在写任何业务代码前，请先仔细阅读 `legacy_reference/README.md`、`legacy_reference/themes/presets.json`、`legacy_reference/themes/astra-core.css`、`legacy_reference/engine/astra-runtime.js` 及 `legacy_reference/preview.html`，提取并固化一份《Ad Astra Design System Spec》，完整保留以下核心风格与功能契约：

1. **四阶段「孤星」色板体系**（见 `legacy_reference/themes/presets.json`）：
   - **`lunar`（`RL-01 // TRIMOUNT` 月牙白 · 特里蒙穹顶）**：月牙白 `#F3F1E8` × 哑光胶片炭黑 `#16181C`，高亮极性。
   - **`starfield`（`RL-02 // AD ASTRA` 破穹 · 孤星深空）**：深空炭黑 `#111317` × 月牙白字色 `#F4F2EA`，暗黑极性。
   - **`rhine`（`RL-03 // GI-DB` 莱茵综合调查库）**：档案纸色 `#EEEAE0` × 深炭墨色 `#1D1E22`，高亮极性。
   - **`stasis`（`RL-04 // ARC-01` 静止大厅 · 极夜轨道）**：极夜深蓝黑 `#0E1217` × 极昼白 `#EDF1F2`，暗黑极性（以莱茵青绿 `#74B8AE` 为主强调色）。
   - 全部抽象为统一的语义化 CSS Variables（Design Tokens）与多作用域隔离绑定，支持无闪烁切换与同心圆冲击波转场。
2. **标志性视觉母题与空间节奏**：
   - **孤星三色条纹**：复古朱红（`#B93A32`）、太阳琥珀（`#E59A38`）、莱茵青绿（`#74B8AE`）。
   - **航天航电与物理仪表面板质感**：同心圆轨道波形纹、莱茵生命 `∞ (+/-)` 徽记、环形勋章按钮（悬停外圈虚线旋转 + 光束扫掠）、侧边栏航天航电甲板、高对比胶片铭牌选中态、Dieter Rams 风格物理拨动开关与精确排版。
   - **核心氛围动效**：5 阶段 `Ad Astra` 序幕启动动画（`T-03 → LIFTOFF` 与幕布撕裂揭示入场）、交互式 `<canvas>` 失重微滴/深空星野粒子层（窗口后台自动暂停）、AI 生成期间的流式传输脉冲（顶栏轨道图标加速旋转、输入台三色条纹流动）。
3. **快捷键与控制台 API 兼容**：
   - 保留 `Alt + Shift + A`（开启 / 旁路 `BYPASS`）、`Alt + Shift + P`（四阶段循环切换）、`Alt + Shift + B`（重播 5 阶段序幕动画）。
   - 保留控制台接口 `window.__AD_ASTRA__`（及兼容别名 `window.__ASTRA_ENGINE__`）。

---

## 三、目标新架构（Monorepo 双轨解耦）
请基于以下现代前端工程结构，在 `Ad Astra` 根目录重新设计并实现整个项目（使用 TypeScript + pnpm/npm workspace + Vite）：

```text
Ad Astra/
├── packages/
│   ├── design-tokens/        # 单一事实来源：4 套孤星阶段色板、三色条纹、排版、动效 Token，导出 CSS + TS 类型
│   ├── host-overlay/         # Track A：轻量宿主视觉与布局层（Vite 编译为干净的 overlay.css + overlay.js）
│   │   ├── src/
│   │   │   ├── styles/       # 模块化布局与视觉重构（顶栏/航电侧边栏/聊天流/卡片/代码块/思考块/输入台）
│   │   │   ├── theme-engine/ # 阶段状态机、受保护的 CSSOM 变量扫描映射器（保护 Monaco/语法高亮/Git Diff）、window.__AD_ASTRA__
│   │   │   ├── dom-adapters/ # 极薄的宿主选择器适配层（集中收口所有易随客户端版本变化的 DOM 选择器，便于升级热修）
│   │   │   ├── effects/      # 模块化动效：Canvas 失重微滴/星野粒子层、5 阶段序幕动画、流式传输脉冲、同心圆冲击波
│   │   │   ├── widgets/      # 仅放必须贴合主窗口的极简挂件（Shadow DOM 隔离的顶栏「Ad Astra · 月牙白」徽章，点击可唤起控制或切换）
│   │   │   └── main.ts       # 统一生命周期初始化、快捷键绑定、配置监听与异常静默降级
│   ├── mcp-studio/           # Track B：官方 MCP App（React + TS + Vite vite-plugin-singlefile + @modelcontextprotocol/ext-apps）
│   │   ├── ui/               # 博物馆级「Ad Astra Flight Control Studio」官方工作台（aux_pane + global 入口）：
│   │   │                     #   - 炭黑顶部铭牌 + Dieter Rams ONLINE/BYPASS 物理总开关
│   │   │                     #   - 4 套孤星阶段实时预览卡 + 按本地时间自动日程切换（日间月牙白 / 夜间破穹深空）
│   │   │                     #   - 4 枚环形勋章控制钮（星图动效 / 序幕动画 / 机械微音 / 重播序幕）
│   │   │                     #   - 自定义启动词（epigraph）、布局密度、轨道星座拓扑与后续扩展工坊
│   │   └── server/           # 本地 MCP Server（提供 text/html;profile=mcp-app 单文件 ui:// 资源，声明 aux_pane 与 global 入口，读写共享 config.json）
│   └── deployer/             # 构建与投放工具链
│       ├── patch_asar.py     # 只负责：官方基线归档、校验、原子化注入 overlay 产物、升级检测与一键还原（--check/--ensure/--apply/--restore）
│       └── sync_plugin.py    # 将 mcp-studio 构建产物部署至 ~/.gemini/config/plugins/ad-astra-studio/
└── legacy_reference/         # 只读参考目录（仅用于提取旧版设计与逻辑契约，构建产物严禁直接引用或打包它）
```

### 架构职责硬性边界（必须严格划分）
- **Track A (`host-overlay`) 只做纯粹的宿主表现层与轻量氛围动效**：
  1. 主窗口深度视觉与布局重构（CSS 变量全量接管 + CSSOM 扫描保护 + 航电侧边栏/输入台/聊天卡片重绘）；
  2. 四阶段状态机、快捷键、`<canvas>` 星野/失重粒子、5 阶段序幕、流式脉冲；
  3. Shadow DOM 隔离的极简顶栏徽章；
  4. 单向读取与响应 Track B 写入的本地 `config.json` 偏好配置。
  *原则：零重型 UI 框架依赖、选择器全部收口在 `dom-adapters/`，官方客户端版本升级时只需维护这一层。*
- **Track B (`mcp-studio`) 承接所有复杂控制与交互工作台**：
  - 将旧版臃肿的注入式「飞控控制台」弹窗及其未来扩展（时间日程自动切阶段、自定义启动词、布局密度调节、模型选单/星历扩展配置等）**全部迁移为官方 MCP App**。
  - 严格遵循官方 MCP Apps 规范：使用 `@modelcontextprotocol/ext-apps`、打包为单文件 HTML（`vite-plugin-singlefile`）、默认 CSP 合规、**禁用 `localStorage`**（持久化全部通过 `app.callServerTool()` 读写本地配置），并在需要时通过 `app.sendMessage()` 与主对话联动。
  - 复用 `packages/design-tokens`，确保面板视觉与主窗口的孤星阶段实时一致。

---

## 四、执行流程要求（请分阶段推进，不要一次性盲写）

### 阶段 1：设计提取与架构蓝图（先输出方案，等我确认再编码）
1. 盘点 `legacy_reference/`，提取并整理完整的 **Ad Astra Design System Spec**（4 阶段色板、三色条纹、字体/间距/阴影/动效 Token 对照表）以及旧版引擎的已有特性清单。
2. 梳理旧版单体注入架构的痛点，给出新 Monorepo 中 Track A（`host-overlay`）与 Track B（`mcp-studio`）的详细功能切分表与 `dom-adapters/` 抽象边界。
3. 设计 `host-overlay` 与 `mcp-studio` 之间的无守护进程配置同步方案（基于本地统一 `config.json` 与轻量触发/重载契约）。
4. **暂停并向我展示阶段 1 方案，待我确认后再进入编码。**

### 阶段 2：搭建工程骨架与 Design Tokens
- 初始化 Monorepo、TypeScript、Vite 构建脚本与 `packages/design-tokens`。
- 基于并升级旧版 `preview.html` 的思路，提供本地浏览器 Playground（含模拟原生暗色宿主变量覆盖测试），让我能在浏览器中先行直观验收四阶段切换、卡片、代码块、输入框与序幕/粒子效果。

### 阶段 3：实现 Track A（`host-overlay` + `deployer/patch_asar.py`）
- 模块化实现布局样式、CSSOM 保护扫描器、`dom-adapters/`、主题状态机、Canvas 粒子、5 阶段序幕、流式脉冲与 Shadow DOM 徽章。
- 实现带官方基线归档、校验与无损 `--restore` 回滚的注入工具链。

### 阶段 4：实现 Track B（`mcp-studio` 官方 MCP App + `sync_plugin.py`）
- 按官方 MCP Apps 规范完成「Ad Astra Flight Control Studio」与插件一键部署脚本。
- 提供端到端验收清单（含 `aux_pane` / `global` 入口验证、原版功能回归检查、热重载与 `--restore` 无损还原验证）。

请现在先阅读 `legacy_reference/` 中的文件，从【阶段 1】开始执行。
