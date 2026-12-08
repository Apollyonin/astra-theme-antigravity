# Ad Astra // LONE TRAIL — UI Design Kit & Asset Pack (`v1.0.5`)

一套面向 AI 与开发者的 **独立可读设计规范、Session 上下文与工程级 UI 素材包**，帮助 AI 在任意新软件 / Web 应用 / 桌面端项目中 30 秒内精准复现《明日方舟：孤星》NASA 朋克 × Dieter Rams 磁带盒未来主义视觉风格。

---

## 目录结构

```text
ad-astra-design-kit/
├── README.md                          # 本说明与 4 种快速接入方式
├── PROJECT_SUMMARY.md                 # Ad Astra v1.0.5 完整项目技术与视觉演进总结
├── DESIGN.md                          # AI 可读设计系统主规范（6 阶段色板 / 排版 / 组件 / 动效 / 红线）
├── showcase.html                      # 离线交互式预览展板（直接用浏览器打开即可试用 6 套主题与全部素材）
├── ad-astra-design-kit-v1.0.5.zip     # 一键带走的全量压缩包
├── ai-session/
│   ├── session-context.json           # 机器可读全量 Session 上下文清单（Token / 组件 / 资产路径索引）
│   ├── SESSION_BOOTSTRAP.md           # 开箱即用的首轮 AI 提示词模板（中/英双语）
│   ├── SKILL.md                       # 可直接导入 Antigravity / Claude 的 Agent Skill
│   └── CURSOR_RULES.mdc               # 可直接放入 .cursor/rules/ 的 IDE 规则文件
├── tokens/
│   ├── design-tokens.json             # W3C 结构化 JSON Tokens（字体/圆角/密度/阴影/动效/6 套色板）
│   ├── presets.json                   # 精确 6 阶段配置数据
│   ├── tokens.css                     # 纯净 CSS 变量表（支持 data-astra-preset / density / motion）
│   └── fonts.css                      # 字体族声明
├── snippets/
│   ├── components.css                 # 零宿主耦合的通用 Ad Astra 组件原语样式表
│   ├── motion-keyframes.css           # GPU-Only 关键帧与减动效保护规则
│   └── relay-audio.ts                 # 零依赖 WebAudio 机械继电器微音效模块
└── assets/
    ├── svg/
    │   ├── brand/                     # 莱茵 ∞(+/-)、Ad Astra 徽标、先驱圆章（3 个）
    │   ├── icons/                     # 16×16 任务运行/定时/更新/完成/等待与 Star 矢量图标（10 个）
    │   └── stage/                     # 轨道同心环、地平线、游标尺、空间站、525i 测试卡等背景矢量（10 个）
    └── reference-screens/             # Google Stitch 导出的 3 张高保真桌面参考图
```

---

## 四种快速调用方式

### 方式 1：在新 AI 对话中快速发起 UI 设计（最快）
1. 将整份 `ad-astra-design-kit/` 文件夹（或 `ad-astra-design-kit-v1.0.5.zip`）挂载到目标项目或会话目录。
2. 复制 [`ai-session/SESSION_BOOTSTRAP.md`](./ai-session/SESSION_BOOTSTRAP.md) 中的提示词发给 AI，并附上你要设计的软件需求。
3. 也可直接让 AI 先读取 [`ai-session/session-context.json`](./ai-session/session-context.json) 与 [`DESIGN.md`](./DESIGN.md)，AI 即可自动索引所有色板 Token、组件原语与 23 个 SVG 资产。

### 方式 2：作为 Agent Skill 持久加载
- 将 [`ai-session/SKILL.md`](./ai-session/SKILL.md)（可连同 `tokens/` 与 `assets/`）复制为技能目录（如 `.gemini/skills/ad-astra-ui-design/` 或 `~/.agents/skills/ad-astra-ui-design/`），之后任意项目直接唤醒该技能即可生成同款 UI。

### 方式 3：作为 Cursor / IDE 项目规则
- 将 [`ai-session/CURSOR_RULES.mdc`](./ai-session/CURSOR_RULES.mdc) 复制到目标仓库的 `.cursor/rules/ad-astra-ui.mdc`。

### 方式 4：前端项目直接引入代码资产
```html
<html data-astra-preset="lunar" data-astra-density="standard" data-astra-motion="on">
<head>
  <link rel="stylesheet" href="./tokens/fonts.css" />
  <link rel="stylesheet" href="./tokens/tokens.css" />
  <link rel="stylesheet" href="./snippets/motion-keyframes.css" />
  <link rel="stylesheet" href="./snippets/components.css" />
</head>
```
- 先用浏览器直接双击打开 [`showcase.html`](./showcase.html) 可离线体验全部 6 套阶段切换、任务动效图标、组件规范与继电器音效。
