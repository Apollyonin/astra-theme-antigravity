# Ad Astra // LONE TRAIL — AI Session Bootstrap Prompt

> **用法**：将本提示词（可配合 `ai-session/session-context.json` 与 `DESIGN.md`）粘贴到任意新 AI 对话的第一条消息中，即可让 AI 立刻按 **Ad Astra v1.0.5** 设计系统为你设计或开发其他软件的 UI。

---

## 中文版 Session 启动提示词（直接复制使用）

```text
请严格按照挂载的 `ad-astra-design-kit/` 设计规范，为我设计并实现目标软件的 UI 界面：

1. 规范加载顺序：
   - 首先读取 `ad-astra-design-kit/ai-session/session-context.json` 与 `ad-astra-design-kit/DESIGN.md`；
   - 样式变量直接复用 `ad-astra-design-kit/tokens/tokens.css`（支持 `data-astra-preset` 切换 6 个阶段：`lunar` / `starfield` / `rhine` / `stasis` / `monochrome` / `cathode`、`data-astra-density` 切换 `compact`/`standard`/`spacious`、`data-astra-motion` 控制动效开关）；
   - 组件与 GPU 动效优先参考或引入 `ad-astra-design-kit/snippets/components.css` 与 `ad-astra-design-kit/snippets/motion-keyframes.css`；
   - 图标与背景工程底图直接调用 `ad-astra-design-kit/assets/svg/` 下的矢量文件。

2. 必须遵守的视觉法则：
   - 美学基调：NASA 朋克（NASA-Punk）+ 远视主义航电 + Dieter Rams 磁带盒未来主义（克制精密、实体胶片铭牌、卡尺分隔线、不对称驾驶舱分栏）。
   - 三大风格谱系严格隔离：
     * Group 1 (`lunar`/`starfield`)：红/琥珀/青绿三色轨道遥测；
     * Group 2 (`rhine`/`stasis`)：纯橙/琥珀先驱测绘，严禁出现青绿色；
     * Group 3 (`monochrome`/`cathode`)：525i 单色 CRT 灰度终端，严禁彩色点缀。
   - 视觉红线：禁止任何 Emoji（改用单色 `currentColor` 几何 SVG）、禁止纯黑 `#000000`、禁止赛博霓虹紫/蓝发光渐变、禁止半透明毛玻璃浮层（浮层必须使用 `--astra-pop-bg` 全不透明）、禁止 `Inter` 字体、禁止编造假遥测数据（如 `99.98%` / `12ms`）。
   - 性能与可访问性：所有 CSS `@keyframes` 仅驱动 `transform` 与 `opacity`，必须适配 `data-astra-motion="off"` 与 `prefers-reduced-motion: reduce`。

3. 请先说明你理解后的界面区块规划，然后直接生成可运行的高完成度界面代码。我的目标软件如下：
   - 【软件名称 / 类型】：_______________________
   - 【默认阶段（如 lunar / starfield / rhine / stasis / monochrome / cathode）】：_______________________
   - 【核心功能与交互页面】：_______________________
```

---

## English Session Bootstrap Prompt

```text
Design and implement the UI for the target application strictly following the bundled `ad-astra-design-kit/`:

1. Context Loading:
   - Read `ad-astra-design-kit/ai-session/session-context.json` and `ad-astra-design-kit/DESIGN.md` first.
   - Use `ad-astra-design-kit/tokens/tokens.css` as the single source of truth for CSS custom properties (supporting `data-astra-preset` across `lunar`, `starfield`, `rhine`, `stasis`, `monochrome`, `cathode`, `data-astra-density`, and `data-astra-motion`).
   - Reuse component primitives from `ad-astra-design-kit/snippets/components.css`, GPU keyframes from `ad-astra-design-kit/snippets/motion-keyframes.css`, and vector graphics from `ad-astra-design-kit/assets/svg/`.

2. Mandatory Design Constraints:
   - Aesthetic: Cockpit-calibrated NASA-Punk + Farsightedness + Dieter Rams cassette-futurism.
   - Respect the 3 isolated families: Group 1 (`lunar`/`starfield` tri-color orbital), Group 2 (`rhine`/`stasis` pure burnt-orange survey, zero teal), Group 3 (`monochrome`/`cathode` 525i grayscale CRT).
   - Zero emojis, zero `#000000`, zero neon AI purple/blue glow, zero glassmorphism blur popovers (`--astra-pop-bg` must stay 100% opaque), zero `Inter` font, zero fabricated uptime/latency numbers.
   - Animate `transform` and `opacity` only, with complete `data-astra-motion="off"` and `prefers-reduced-motion: reduce` support.

3. Target Software Brief:
   - App Name & Purpose: _______________________
   - Default Phase Preset: _______________________
   - Key Views & Controls: _______________________
```
