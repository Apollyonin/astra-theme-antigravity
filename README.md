# ASTRA // LONE TRAIL（孤星 · 远视主义 NASA-Punk 主题先行版 `v0.1`）

以《明日方舟：孤星》（`BV12m4y12726` / `BV1cz4y1a7Tu`）的莱茵生命航天视觉体系、**NASA 朋克（NASA-Punk）**、**远视主义（Farsightedness）** 与 **磁带盒未来主义（Cassette Futurism）** 为基底，为 **Antigravity** 打造的完全体视觉与交互主题先行版。

---

## 一、v0.1 先行版已实现内容

1. **4 阶段“孤星”启动动画（Boot Splash）**
   - 阶段 1：孔径对开双幕布、光学扫描光束与角落坐标标尺（`28.5729°N 80.6490°W`）。
   - 阶段 2：SVG 天体轨道星盘 `stroke-dashoffset` 动态绘线。
   - 阶段 3：等宽工程自检终端日志逐行点亮 + 实时 `000% → 100%` 点火进度条。
   - 阶段 4：`ASTRA // LONE TRAIL` 锁徽与题记「从来没有人质疑日升月落」落定后，双幕布垂直对开揭示主工作区。
   - 每个窗口会话自动播放一次，也可随时点击顶栏 `▶ BOOT` 按钮重播，或按 `Esc`/点击 `[ SKIP // ESC ]` 跳过。
2. **双极性航天色彩与工程图纸背景**
   - **Dark（深空观测站）**：深空钛黑 `#0b0e12` + 莱茵朱红 `#ff5e2b` + 航天蓝 `#4b9cd3` + 警示琥珀 `#eab348` + 24px/120px 制图网格。
   - **Light（莱茵陶瓷白）**：工程陶瓷白 `#f2f0e8` + 阿波罗朱红 `#e04f1f` + NASA 蓝 `#1e5b88` + 制图坐标网格。
3. **主界面 UI 大幅重塑（完全隔离在 `html[data-agy-theme="astra"]`）**
   - **侧边栏航空电子甲板**：硬朗 2px 工业倒角、虚线分段标题栏、45° 切角 `NEW MISSION` 发起按钮与斜向扫描光效；会话条目左侧朱红/琥珀发射轨高亮。
   - **指令发送甲板（Composer）**：三色航天遥测顶边条（朱红 → 琥珀 → NASA 蓝）、45° 切角发射按钮。
   - **信息流与 Markdown 排印**：瑞士现代主义工程标题左标线、任务记录式引用块、仪器顶栏代码块与等宽数字表格。
   - **顶栏任务遥测胶囊（`#astra-telemetry-pill`）**：实时 `T+HH:MM:SS` 任务计时器、`NOMINAL` / `TX ACTIVE` 脉冲信标与 `▶ BOOT` 启动序列重播入口。
   - **环境轨道星盘 HUD（`#astra-hud-layer`）**：右上角超慢速矢量轨道星盘、四角基准十字与右侧高度刻度尺（窗口失焦/后台自动暂停动画）。
4. **零外网依赖字体体系**
   - 展示/UI：`Bahnschrift` + `MiSans` + `Noto Sans SC`
   - 遥测/代码：`Cascadia Mono` / `Cascadia Code`（启用 `tabular-nums` 等宽数字）
   - 航空标牌印记：`OCR A Extended` / `Unispace`
   - 题记衬线：`Source Han Serif SC Heavy`

---

## 二、安装与启用方法

### 1. 安装到 Antigravity（已完成或可随时重装）

```powershell
python "c:\Users\Administrator\Documents\Gemini Antigravity\Astra Theme\install_astra.py" --install
```

### 2. 在 Antigravity 中激活

1. 在 Antigravity 窗口中按 `Ctrl + R` 重载界面（或重启 Antigravity）。
2. 点击顶部菜单栏右侧的主题胶囊按钮，在实体转盘中拨动选择 **「孤星 / Astra」**。
3. 或在开发者工具控制台执行：
   ```js
   window.__AGY_THEME__.set('astra');
   window.__AGY_ASTRA__.replayBoot(); // 重播启动动画
   ```

### 3. 独立沙盒预览

在浏览器中直接打开：
- `c:\Users\Administrator\Documents\Gemini Antigravity\Astra Theme\preview.html`

右下角控制坞支持一键切换 **Dark / Light**、对比 **Astra / 原版**、**重播启动动画**、模拟 **TX ACTIVE** 以及测试弹窗不透明安全边界。

### 4. 无损卸载与状态检查

```powershell
python "c:\Users\Administrator\Documents\Gemini Antigravity\Astra Theme\install_astra.py" --status
python "c:\Users\Administrator\Documents\Gemini Antigravity\Astra Theme\install_astra.py" --uninstall
```

---

## 三、v0.2+ 后续优化路线图

1. **主题专属立绘皮肤（Hakimi / Muse 宇航员换装）**：为 `custom_theme/app/outfits/astra/` 绘制莱茵生命宇航服 7 姿态 `.webp`，接入 `OUTFIT_CANDIDATE_THEMES`。
2. **机械音与航天按键反馈（Web Audio API）**：在 `astra.js` 中为转盘切换、发送指令、启动幕布开启增加可选的纯合成低频继电器/CRT 哔声。
3. **脉冲抽屉 & 模型选择器深度航天化**：为 `#agy-model-picker` 与上下文环形图 `#agy-codex-ctx-btn` 增加“轨道载荷余量 / 燃料表”样式重绘。
4. **更多启动序列变体 & 控制台定制面板**：增加莱茵生命各科室（能源科 / 生态科 / 结构科）配色子预设与启动动画时长/题记自定义开关。
5. **自定义轨道星图 Canvas**：在极低 CPU 占用的前提下为新建空白页（Empty State）绘制可交互星野与轨道倒计时视图。
