# Ad Astra // LONE TRAIL（孤星）v2.0 — 独立主题与自研引擎

以《明日方舟：孤星》（`BV12m4y12726` / `BV1cz4y1a7Tu` / `BV1hs4y1w7yq` / `BV1DM411V72x`）的 **NASA 朋克（NASA-Punk）**、**远视主义（Farsightedness）** 与 **Dieter Rams 磁带盒未来主义** 为底本，打造的 **100% 独立 Antigravity 主题与自研引擎**。

---

## 一、v2.0 视觉与架构全面重构

1. **正统「Ad Astra · 孤星」PV 与活动 UI 视觉基底**
   - **月牙白（`#F3F1E8`）× 哑光胶片炭黑（`#16181C`）** 主副高对比双色调。
   - **孤星标志性三色条纹**（复古朱红 `#B93A32` / 太阳琥珀 `#E59A38` / 莱茵青绿 `#74B8AE`）、**同心圆轨道波形纹**、**莱茵生命 `∞ (+/-)` 徽记** 与 **环形勋章按钮**。
   - 还原 `BV1hs4y1w7yq` 活动主界面双阶段蜕变：**「月牙白 · 特里蒙穹顶」↔「破穹 · 孤星深空」**，附带 `莱茵综合调查库` 与 `静止大厅` 两套补充阶段。
2. **全量宿主主题色接管（零原生主题色残留）**
   - 在 `themes/astra-core.css` 多作用域变量绑定基础上，内置 **运行时 CSSOM 变量扫描器**：自动发现宿主样式表中的表面、侧栏、边框、前景与主强调色变量并动态映射到当前孤星阶段色板（同时保护 Monaco/语法高亮/Git Diff 配色不被破坏）。
3. **主界面结构与动效体系升级**
   - **5 阶段 `Ad Astra` 序幕动画**：月牙白基底 + 炭黑上下电影遮幅、上升地平弧线、莱茵 `∞` 同心圆绘线、展开的三色条纹、`T-03 → LIFTOFF` 倒计时与幕布撕裂揭示入场。
   - **交互式 `<canvas>` 星野/失重粒子层**：月牙白阶段呈失重微滴漂浮与鼠标视差；破穹深空阶段呈多景深闪烁星野与流星微光（窗口后台自动暂停，零无效开销）。
   - **侧边栏航天航电甲板**：顶部 `Ad Astra` 炭黑三色徽章卡、环形勋章「新建任务」CTA 按钮（悬停外圈虚线旋转 + 光束扫掠）、高对比胶片铭牌选中态。
   - **流式传输脉冲**：AI 生成期间顶栏轨道图标加速旋转、输入台三色条纹持续流动。
4. **博物馆级 `Ad Astra` 飞控控制台（完全独立）**
   - 点击顶栏右侧 **`Ad Astra · 月牙白`** 徽章即可打开：
     - 炭黑顶部铭牌 + Dieter Rams 物理总开关（`ONLINE` / `BYPASS`）
     - 双主视觉阶段预览卡 + 双档案阶段卡
     - 4 枚《孤星》环形勋章控制钮（星图动效 / 序幕动画 / 机械微音 / 重播序幕）

---

## 二、目录结构

```text
Astra Theme/
├── engine/
│   ├── astra-engine-main.js   # Electron 主进程独立挂载器 (注入至 app.asar/dist/astra-engine-main.js)
│   ├── astra-runtime.js       # 渲染进程独立引擎 (CSSOM 扫描器、Canvas 动效、序幕动画、飞控台)
│   └── patch_asar_astra.py    # 独立无损 ASAR 注入/同步/校验/恢复工具
├── themes/
│   ├── astra-core.css         # Ad Astra v2.0 独立样式系统
│   └── presets.json           # 4 套孤星阶段色板元数据
├── apply_astra.ps1            # PowerShell 一键部署 / 重启脚本
├── preview.html               # 浏览器独立沙盒（含模拟原生暗色宿主变量覆盖测试）
└── README.md
```

---

## 三、安装、热重载与使用

### 1. 首次部署独立引擎到 Antigravity

> **仅首次（或客户端更新覆盖 `app.asar` 后）需要执行一次**：

```powershell
cd "c:\Users\Administrator\Documents\Gemini Antigravity\Astra Theme"
.\apply_astra.ps1 -Action apply -RestartAntigravity
```

### 2. 日常更新 / 热重载

如果此前已经注入过 `astra-engine-main.js`，只需要在 Antigravity 窗口内按 **`Ctrl + R`** 即可直接热加载最新版 `Ad Astra v2.0`（或执行 `python .\engine\patch_asar_astra.py --sync-assets` 同步离线备份资产）。

### 3. 快捷键与控制台 API

- `Alt + Shift + A`：开启 / 旁路（`BYPASS`）Ad Astra 引擎
- `Alt + Shift + P`：切换阶段（`月牙白` → `破穹深空` → `莱茵调查库` → `静止大厅`），带同心圆冲击波转场
- `Alt + Shift + B`：重播 `Ad Astra` 5 阶段序幕启动动画
- 控制台 API：`window.__AD_ASTRA__`（兼容别名 `window.__ASTRA_ENGINE__`）

### 4. 无损恢复原版

```powershell
.\apply_astra.ps1 -Action restore -RestartAntigravity
```

---

## 四、v2.1+ 后续优化方向

1. **自定义启动词与阶段自动日程切换**：支持按本地时间自动切换「日间月牙白 / 夜间破穹深空」。
2. **自定义 SVG 轨道星座拓扑**：在空会话主视觉处支持鼠标悬停连线与动态星历读数。
3. **模型下拉面板与上下文载荷条深度重绘**：将模型菜单重塑为莱茵生命「实验干员/计算模块选单」。
