# Ad Astra // LONE TRAIL Design System Spec (v1.1.2.1)

> 美学基底：基于《明日方舟：孤星》的 **NASA 朋克（NASA-Punk）**、**远视主义（Farsightedness）** 与 **Dieter Rams 磁带盒未来主义**。
> 本规范为 Monorepo 唯一事实来源（SSOT），由 `@ad-astra/design-tokens` 导出为 CSS Variables 与 TypeScript 常量，供 Track A（`host-overlay`）与 Track B（`mcp-studio`）共享消费。

---

## 一、四阶段「孤星」语义色板对照表

| Token 语义 | `lunar` (`RL-01 // TRIMOUNT`)<br>月牙白 · 特里蒙穹顶 | `starfield` (`RL-02 // AD ASTRA`)<br>破穹 · 孤星深空 | `rhine` (`RL-03 // GI-DB`)<br>莱茵综合调查库 | `stasis` (`RL-04 // ARC-01`)<br>静止大厅 · 极夜轨道 |
| :--- | :--- | :--- | :--- | :--- |
| **极性 (`polarity`)** | `light` | `dark` | `light` | `dark` |
| **主画布 (`--astra-bg`)** | `#F3F1E8` | `#111317` | `#EEEAE0` | `#0E1217` |
| **次表面 (`--astra-bg-2`)** | `#EAE7DC` | `#171A20` | `#E4DFD2` | `#141A21` |
| **侧栏 (`--astra-side`)** | `#E6E3D8` | `#0D0F13` | `#DFD9CB` | `#0A0D11` |
| **抬升卡片 (`--astra-side-elev`)** | `#FAF9F3` | `#1B1F26` | `#F7F4EC` | `#182029` |
| **浮层 (`--astra-pop-bg`)** | `#F8F6EE` | `#181B22` | `#F5F1E8` | `#151C24` |
| **航电铬黑 (`--astra-chrome`)** | `#16181C` | `#0B0D10` | `#1D1E22` | `#090C10` |
| **铬黑前景 (`--astra-chrome-ink`)** | `#F4F2EA` | `#F4F2EA` | `#F4F2EA` | `#EDF1F2` |
| **主字色 (`--astra-ink`)** | `#181A1F` | `#F4F2EA` | `#1B1B1D` | `#EDF1F2` |
| **次字色 (`--astra-ink-2`)** | `#4B5059` | `#A8AEB8` | `#504E49` | `#99A7B3` |
| **弱字色 (`--astra-ink-3`)** | `#767B84` | `#6E7581` | `#7C7870` | `#657482` |
| **边框 (`--astra-line` / `soft`)** | `#D1CDC0` / `#E2DFD4` | `#2A2F3A` / `#1F242D` | `#CBC4B4` / `#DCD6C7` | `#24303C` / `#1A232D` |
| **侧栏边界 (`--astra-side-border`)** | `#C6C1B3` | `#252A34` | `#BFB7A6` | `#1E2833` |
| **主强调 (`--astra-accent`)** | `#B93A32` | `#D6493F` | `#C4452B` | `#74B8AE` |
| **强调悬停 / 强对比** | `#9F2D26` / `#85221C` | `#E55E54` / `#FF8E84` | `#A83720` / `#872916` | `#8FCAC1` / `#B4E2DB` |
| **强调柔底 / 聚焦环** | `rgba(185,58,50,.12/.34)` | `rgba(214,73,63,.18/.42)` | `rgba(196,69,43,.13/.34)` | `rgba(116,184,174,.17/.38)` |
| **三色辅助（琥珀 / 青绿）** | `#E59A38` / `#74B8AE` | `#EBB04C` / `#7EC5BA` | `#DC902C` / `#589C94` | `#E59A38` / `#B93A32` |
| **代码块底色 (`--astra-code-bg`)** | `#EAE6D9` | `#14171D` | `#E6E0D2` | `#121820` |
| **选中铭牌 (`row-active-bg/ink`)** | `#16181C` / `#F4F2EA` | `#F4F2EA` / `#16181C` | `#1D1E22` / `#F4F2EA` | `#EDF1F2` / `#0E1217` |
| **原生标题栏 `[bg, symbol]`** | `['#16181C', '#F3F1E8']` | `['#0D0F13', '#F4F2EA']` | `['#1D1E22', '#F4F2EA']` | `['#0A0D11', '#EDF1F2']` |
| **默认启词 (`epigraph`)** | 从来没有人质疑日升月落，也没有人质疑万物生长。 | 正因为触不可及，天空才是湎于幻想之人的归宿。 | 科学是真切地看向每一个人。 | Per aspera ad astra · 循此苦旅，以达天际 |

### 孤星三色条纹派生规则

每个阶段均由 `(accent, ochre, teal)` 三元组按 `0–34% / 34–67% / 67–100%` 精确派生水平（`90deg`）与垂直（`180deg`）渐变，确保 4 套阶段均有专属三色条纹：
- `--astra-tri-stripe`: `linear-gradient(90deg, accent 0% 34%, ochre 34% 67%, teal 67% 100%)`
- `--astra-tri-vert`: `linear-gradient(180deg, accent 0% 34%, ochre 34% 67%, teal 67% 100%)`

---

## 二、字体、空间、圆角、阴影与动效 Token

| 维度 | Token 键 | 规范值 |
| :--- | :--- | :--- |
| **字体族** | `--astra-font-display` | `'Bahnschrift', 'DIN Alternate', 'Agency FB', 'Noto Sans SC', 'MiSans', sans-serif` |
| | `--astra-font-ui` | `'Bahnschrift', 'MiSans', 'Noto Sans SC', 'Segoe UI', system-ui, sans-serif`（`font-feature-settings: "tnum" 1, "ss01" 1`） |
| | `--astra-font-mono` | `'Cascadia Mono', 'Cascadia Code', Consolas, monospace` |
| | `--astra-font-stamp` | `'OCR A Extended', 'Unispace', 'Cascadia Mono', monospace` |
| | `--astra-font-serif` | `'Source Han Serif SC Heavy', 'Source Han Serif SC', Georgia, serif` |
| **网格与圆角** | 航电工程网格 | 次网格 `24px × 24px`、主网格 `144px × 144px` + 右上地平弧光 / 左下副光晕 |
| | `--astra-radius-{xs,sm,md,pill}` | `2px` / `3px` / `4px` / `999px` |
| **布局密度** | `data-astra-density` | `compact` (`--astra-space-scale: 0.85`) / `standard` (`1`) / `spacious` (`1.15`) |
| **阴影层级** | `--astra-shadow-{card,composer,popover}` | 卡片 `0 4px 12px rgba(0,0,0,.14)`；输入台 `0 4px 14px rgba(0,0,0,.08), 0 14px 34px rgba(0,0,0,.10)`；弹层 `0 12px 34px rgba(0,0,0,.18), 0 36px 88px rgba(0,0,0,.24)` |
| **标志母题** | 莱茵 `∞ (+/-)` / 环形勋章 | 双极 `∞ (+/-)` 矢量徽记；外圈虚线旋转 + 琥珀光束扫掠 |
| **动效缓动** | `--astra-ease-out` / `--astra-ease-cinema` | `cubic-bezier(0.22, 1, 0.36, 1)` / `cubic-bezier(0.76, 0, 0.24, 1)` |
| **核心节奏** | 轨道 / 流式 / 序幕 / Canvas | 舞台轨道 `150s` / `-105s`；输入台三色带 `1.6s`、顶栏轨道 `2.4s`；冲击波 `0.62s` + 扫光 `0.52s`；序幕 `T-03(0ms) → T-02(520ms) → T-01(1040ms) → LIFTOFF(1560ms) → 撕裂入场(2380ms)`；Canvas `30fps`、`DPR ≤ 2`、后台暂停 |

---

## 三、快捷键与控制台 API 契约

- `Alt + Shift + A`：开启 / 旁路（`BYPASS`）Ad Astra 引擎
- `Alt + Shift + P`：四阶段循环切换（`lunar` → `starfield` → `rhine` → `stasis`），带同心圆冲击波转场
- `Alt + Shift + B`：重播 5 阶段序幕启动动画（`Esc` 或点击立即跳过）
- 全局接口：`window.__AD_ASTRA__` 与兼容别名 `window.__ASTRA_ENGINE__`

---

## 四、双轨解耦边界与配置同步协议

1. **Track A (`host-overlay`)**：仅负责宿主表现层与轻量氛围动效（CSS 变量接管 + 受保护 CSSOM 扫描器 + 航电侧边栏/聊天流/输入台重绘 + Canvas 粒子 + 5 阶段序幕 + Shadow DOM 顶栏徽章），零重型 UI 框架依赖，选择器收口于 `dom-adapters/`。
2. **Track B (`mcp-studio`)**：官方 MCP App（`@modelcontextprotocol/ext-apps` + `vite-plugin-singlefile`，`aux_pane` + `global` 双入口，禁用 `localStorage`，通过 `app.callServerTool()` 读写配置）。
3. **配置同步**：
   - `~/.gemini/antigravity/ad-astra/deploy.json`：部署元数据（只由 `deployer` 维护）。
   - `~/.gemini/antigravity/ad-astra/config.json`：用户偏好唯一事实来源（Track B 原子写入，递增 `revision`；Electron 主进程挂载器 `fs.watch` 父目录后防抖推送给 Track A）。
4. **安全合规红线**：100% 走 Antigravity 官方订阅额度与原生通信；严禁 MITM 代理、严禁修改 `CLOUD_CODE_URL`、严禁劫持官方核心业务 JS 与 IPC；支持官方基线归档与一键 `--restore` 无损还原。
