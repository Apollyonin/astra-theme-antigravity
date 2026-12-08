# Ad Astra // LONE TRAIL (v1.0.5) — 项目技术与设计总结

> **定位**：基于《明日方舟：孤星》（Arknights: Lone Trail）的 **NASA 朋克（NASA-Punk）**、**远视主义（Farsightedness）** 与 **Dieter Rams 磁带盒未来主义** 的 Antigravity 桌面航电工作台视觉系统与 MCP 飞控套件。

---

## 一、核心设计演进（3 大风格谱系 · 6 个轨道阶段）

从最初的 4 套实验配色演进至 **v1.0.5** 的 **3 组风格谱系 / 6 个对称深浅阶段**：

| 谱系 (Family) | 阶段 ID & 代号 | 中文 / 英文名称 | 极性 | 主画布 (`bg`) | 主强调 (`accent`) | 辅助双色 (`ochre` / `teal`) | 舞台图形母题 |
| :--- | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| **Group 1 · 轨道遥测** (`orbital`) | `lunar` (`RL-01 // TRIMOUNT`) | 特里蒙穹顶 · 白昼 / TRIMOUNT DOME | 浅色 | `#f3f1e8` | `#b93a32`（朱红） | `#e59a38` / `#74b8ae` | 同心旋转轨道环 + 地平线轨迹 + 游标尺 + 轨道空间站 / 中继星 |
| **Group 1 · 轨道遥测** (`orbital`) | `starfield` (`RL-02 // AD ASTRA`) | 星荚破穹 · 孤星 / LONE TRAIL VOID | 深色 | `#111317` | `#d6493f`（绯红） | `#ebb04c` / `#7ec5ba` | 同左（星野暗空发光对比度校调） |
| **Group 2 · 纯橙测绘** (`survey`) | `rhine` (`RL-03 // PIONEER`) | 先驱计划 · 莱茵卷宗 / PIONEER SURVEY | 浅色 | `#f2ecdf` | `#e0641e`（调查橙） | `#f09c46` / `#b8421a` | 先驱大型圆环铭牌 `RHINE LAB.LCC · SPECIAL SURVEY` + 计数环 + 测绘弧线（**零青绿**） |
| **Group 2 · 纯橙测绘** (`survey`) | `stasis` (`RL-04 // ARC-01`) | 能量井 · 静止大厅 / ENERGY WELL | 深色 | `#161615` | `#eb7626`（焰橙） | `#f4a853` / `#c2491d` | 同左（暖炭深井 + 纯橙/焦锈双阶，**零青绿**） |
| **Group 3 · 525i 单色显像** (`crt`) | `monochrome` (`RL-05 // PRESERVER`) | 保存者 · 旧日显像 / PRESERVER ARCHIVE | 浅色 | `#f6f6f6` | `#181818`（墨黑） | `#5c5c5c` / `#9a9a9a` | 525i 精密扫描线 + 滚动扫频带 + OSD 信道角标 + 灰度阶梯测试卡（**全灰度**） |
| **Group 3 · 525i 单色显像** (`crt`) | `cathode` (`RL-06 // FRISTON`) | 弗里斯顿 · 石棺终端 / FRISTON TERMINAL | 深色 | `#131313` | `#e6e6e6`（荧光白） | `#9e9e9e` / `#5c5c5c` | 同左（CRT 暗角微光晕 + 525i 反白测试卡，**全灰度**） |

---

## 二、Monorepo 双轨解耦架构

```text
Ad Astra/
├── .stitch/                 # Google Stitch 设计原型（DESIGN.md、metadata.json、exports 高保真图与 HTML）
├── packages/
│   ├── design-tokens/       # SSOT 唯一事实来源：6 色板、排版、密度、阴影、缓动曲线与 SVG 徽记
│   ├── host-overlay/        # Track A：桌面宿主视觉重塑引擎（IIFE 注入 + CSSOM 扫描 + Canvas/SVG + Shadow DOM 顶栏）
│   ├── playground/          # 1:1 浏览器可视化沙盒（验证 4 区布局、Diff 语义保护与各状态面板）
│   ├── mcp-studio/          # Track B：基于 @modelcontextprotocol/ext-apps 的单文件 MCP App 飞控面板 + GitHub 更新器
│   └── deployer/            # 无守护进程 ASAR 基线归档/注入/无损还原（patch_asar.py）+ 插件同步 + 双通道发布脚本
└── ad-astra-design-kit/     # 本文档所在目录：AI 可读设计规范与跨项目可复用 UI 素材包
```

### 1. Track A (`host-overlay`) 关键工程能力
- **10 条防白屏安全不变量**：禁止在 `[data-astra-module="crt-monitor"]` 或 `[data-astra-module="aux-bay"]` 上覆盖 `position: relative !important`；禁止增删 React 托管子 DOM（全部通过 `data-astra-*` 属性标记与 CSS pseudo-elements 渲染）；强制所有自定义样式按钮带 `-webkit-appearance: none !important; appearance: none !important;`；静态化 `.adastra-stage-station` / `.adastra-stage-satellite`；零 `text-*` 类名通配篡改。
- **自适应流体性能优化**：
  - `HostDomObserver` 动态区分流式状态（空闲 `160ms` / 流式 `280ms`），自动跳过正在流式输出的正文节点（`planner-response-text` / `.markdown-body`）的 `childList` 变更，并将全页面 `aria-label` 监听改为严格限定在侧栏 `nav` 内的 `sidebarObserver`（`120ms` 节流）。
  - `host-tagger.ts` 使用 `WeakMap` 缓存气泡定位、650ms 几何测量防抖、根 CSS 变量按需写入记忆化；`cssom-sweeper.ts` 缓存样式表签名；`canvas-fx.ts` 锁定 `30fps`、`DPR <= 2`、三角函数查表与窗口失焦降频（`66ms`）。
- **GPU-Only 动效体系与三系转场**：
  - 所有关键帧严格仅动画 `transform` 与 `opacity`，完整遵循 `@media (prefers-reduced-motion: reduce)` 与 `[data-astra-motion="off"]`。
  - 切换阶段触发三系差异化冲击波（`orbital` 双环+标尺+扫光、`survey` 先驱橙波、`crt` 525i 白扫描带+OSD 跳台），切换对话触发 `90ms` 防抖可取消的 CRT 双扫描线刷新。
- **重绘侧栏任务状态矢量微标**：
  - 修复原生状态圆点被渐变擦除规则隐藏的问题，无侵入标记并重绘 `running`（双弧卡尺旋翼 + 核心菱形脉冲）、`scheduled`（精密天文计时盘 + 12 步进指针）、`updated`（嵌套 45° 菱形信标 + 扩散环）、`completed`（切角八边印章 + 对勾）、`waiting`（琥珀色警示菱形核），完整适配 3 套风格与深浅/选中态。

### 2. Track B (`mcp-studio`) 飞控中心与双通道发布
- **双入口交互 UI**：单文件打包的 `studio.html`（`vite-plugin-singlefile`），支持 `aux_pane` 侧栏与 `global` 全屏视图、中/英双语切换、实时 MET 任务钟、6 阶段视觉选择器、4 通道圆章继电器（动效/启动序幕/音效/重播）、昼夜自动日程、3 档密度（`compact`/`standard`/`spacious`）、自定义启动词工坊。
- **双通道更新与直装引擎**：底部遥测栏内置**正式版 (`stable`) / 测试版 (`beta`)** 分段切换器与「若喜欢请点 Star」按钮。后台 `updater.ts` 支持从 GitHub Release 拉取 `.json.gz` 预编译包与 `ad-astra-manifest.json`，进行逐文件 + 整包 SHA-256 校验、自动备份与失败回滚。
- **分支策略（`AGENTS.md`）**：所有迭代优先以 `v1.0.x-beta`（`prerelease: true`, `make_latest: false`）推送到 `beta` 分支验证；仅在用户明确确认后才通过 `--channel stable --bump minor` 合并发布到 `main`（官方 `Latest` 维持 `v1.0.0`）。

---

## 三、如何用本素材包复刻该风格到其他软件

1. **给 AI 对话直接注入上下文**：复制 [`ai-session/SESSION_BOOTSTRAP.md`](./ai-session/SESSION_BOOTSTRAP.md) 作为首轮 Prompt，或把 [`ai-session/session-context.json`](./ai-session/session-context.json) + [`DESIGN.md`](./DESIGN.md) 一起喂给 AI，说明你的目标软件功能，即可让 AI 按 100% 一致的视觉语言直接生成界面。
2. **装入 Antigravity / Claude / Cursor**：将 [`ai-session/SKILL.md`](./ai-session/SKILL.md) 放入技能目录，或把 [`ai-session/CURSOR_RULES.mdc`](./ai-session/CURSOR_RULES.mdc) 放入 `.cursor/rules/`。
3. **直接引入前端代码**：引入 [`tokens/tokens.css`](./tokens/tokens.css) + [`snippets/motion-keyframes.css`](./snippets/motion-keyframes.css) + [`snippets/components.css`](./snippets/components.css)，或打开 [`showcase.html`](./showcase.html) 在浏览器离线实时预览所有 6 套阶段、组件、状态图标与继电器音效。
