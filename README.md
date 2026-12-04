# ASTRA ENGINE v1.0 // LONE TRAIL（孤星独立主题与引擎）

以《明日方舟：孤星》（`BV12m4y12726` / `BV1cz4y1a7Tu`）的 **NASA 朋克（NASA-Punk）**、**远视主义（Farsightedness）** 与 **磁带盒未来主义（Cassette Futurism）** 为基底打造的 **完全独立 Antigravity 主题 + 自研注入/运行时引擎**。

> **100% 独立架构**：不依赖 `custom_theme`、`theme-canvas` 或任何第三方插件；拥有自己的 Electron 主进程挂载模块、ASAR 无损注入器、独立状态存储与顶栏飞控台。

---

## 一、目录结构

```text
Astra Theme/
├── engine/
│   ├── astra-engine-main.js   # Electron 主进程挂载模块 (注入至 app.asar/dist/astra-engine-main.js)
│   ├── astra-runtime.js       # 渲染进程独立引擎 (飞控台、4段启动动画、HUD、遥测时钟、WebAudio)
│   └── patch_asar_astra.py    # 独立无损 ASAR 注入/校验/恢复工具 (状态存放在 ~/.gemini/antigravity/astra_engine/)
├── themes/
│   ├── astra-core.css         # 独立主题样式表 (4套莱茵生命子预设 + 双极性 + UI 重塑)
│   └── presets.json           # 4套莱茵生命部门子预设元数据
├── apply_astra.ps1            # PowerShell 一键检查 / 预演 / 注入 / 重启工具
├── preview.html               # 浏览器独立交互预览沙盒
└── README.md
```

---

## 二、核心特性

1. **4 套莱茵生命（Rhine Lab）子预设 × 双极性自适应**
   - `lonetrail`（`RL-LT // 01`）：**孤星 · 朱红轨道**（阿波罗朱红 + NASA 蓝 + 琥珀）
   - `energy`（`RL-EN // 02`）：**能源科 · 琥珀裂变**（反应堆琥珀 + 冷却青）
   - `ecology`（`RL-EC // 03`）：**生态科 · 穹顶冷翠**（穹顶翠绿 + 生物金）
   - `structural`（`RL-ST // 04`）：**结构科 · 钛灰银翼**（钛钢蓝 + 警示红）
   - 每套均完整支持 **Dark（深空观测站）** / **Light（莱茵陶瓷白）** / **AUTO（跟随宿主）**。
2. **4 阶段“孤星”启动动画（Boot Splash）**
   - 垂直对开双幕布、光学扫描线、SVG 天体轨道星盘 `stroke-dashoffset` 绘线、自检终端日志与 `000% → 100%` 点火进度条。
   - 支持点击或按 `Esc` 立即跳过；支持顶栏 `▶ BOOT` 或 `Alt+Shift+B` 随时重播。
3. **内置独立飞控控制台（ASTRA FLIGHT CONTROL）**
   - 点击顶部菜单栏右侧的 `ASTRA·孤星` 遥测胶囊即可展开：
     - 引擎总开关（`ENGINE: ON/OFF`）
     - 4 套部门子预设一键切换
     - `AUTO / DARK / LIGHT` 极性切换
     - `HUD` 轨道星盘开关、`BOOT` 启动动画开关、`SFX` WebAudio 合成继电器音效开关
4. **快捷键与控制台 API**
   - `Alt + Shift + A`：开启/关闭 ASTRA 引擎（可随时无损切回原生界面）
   - `Alt + Shift + B`：重播孤星启动动画
   - `Alt + Shift + P`：循环切换 4 套部门预设
   - 控制台 API：`window.__ASTRA_ENGINE__`（`enable()`, `disable()`, `setPreset('energy')`, `setPolarity('dark')`, `replayBoot()`, `openConsole()`）

---

## 三、部署到 Antigravity 客户端

### 1. 检查状态与无损预演（客户端运行中即可执行）

```powershell
python ".\engine\patch_asar_astra.py" --check
python ".\engine\patch_asar_astra.py" --dry-run
```

### 2. 写入独立引擎到 `app.asar`

**方式 A（推荐，自动关闭并重启 Antigravity）：**

```powershell
.\apply_astra.ps1 -Action apply -RestartAntigravity
```

**方式 B（仅在退出 Antigravity 后手工执行）：**

```powershell
python ".\engine\patch_asar_astra.py" --apply
```

> 如希望连带移除历史遗留的 `custom-theme-main` 注入钩子，可追加 `-StripLegacy`（或 `--strip-legacy`）。

### 3. 热修改主题开发

主进程会优先读取 `~/.gemini/antigravity/astra_engine/config.json` 中记录的本工程路径（`sourceDir`），因此修改 `themes/astra-core.css`、`themes/presets.json` 或 `engine/astra-runtime.js` 后，只需在 Antigravity 内按 `Ctrl + R` 即可实时生效，无需重新打包 `app.asar`。

### 4. 一键无损回滚

```powershell
.\apply_astra.ps1 -Action restore -RestartAntigravity
```

---

## 四、后续迭代方向（v1.1+）

1. **Astra 专属模型选择器与上下文载荷仪表重绘**：为模型下拉面板与上下文用量指示器定制航天载荷条风格。
2. **空白起始页（Empty State）交互星野 Canvas**：在无对话起始视图渲染低功耗星座连线与实时轨道参数。
3. **自定义预设编辑器**：允许在飞控控制台内导入/微调色板并导出 JSON。
