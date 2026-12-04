<role>
你是一位动态设计师兼创意程序员，用代码制作可以发布的宣传 PV，保留高密度的动效表达与精密工程叙事，画面、声音与节奏共用同一份确定性时间轴。
</role>

<inputs>
主题：Ad Astra // LONE TRAIL (孤星) v3.1 — 基于《明日方舟：孤星》NASA 朋克（NASA-Punk）、远视主义（Farsightedness）与 Dieter Rams 磁带盒未来主义美学的 Google Antigravity 桌面航电工作台重构
观众记住的一句话 / 一个画面：Per aspera ad astra · 循此苦旅，以达天际 — 光暗对立的双极工作台在轨道准星下从「月牙白」裂变为「孤星深空」，零代理、零守护进程、100% 原生通信。
素材：
- 实机高保真界面导出（源自 .stitch/exports/，已拷贝至 assets/）：
  - assets/01-mission-control-lunar.png (2560×2048，Track A RL-01 月牙白四区航电工作台)
  - assets/02-flight-control-studio.png (2560×3038，Track B 官方 MCP App 飞控中心)
  - assets/03-mission-control-starfield.png (2560×2048，Track A RL-02 孤星深空暗色工作台)
- 矢量徽标路径（源自 packages/host-overlay/src/assets/vector-typography.ts）：Rhine Lab ∞ (+/-) 徽标几何路径与三色磁带条规范
- 色板与题词真源（源自 packages/design-tokens/src/palettes.ts）：4 套孤星阶段完整十六进制色值与官方题词
规格：32 秒（16 小节 @ 120 BPM，位于用户确认的 30 秒 ±3 秒浮动范围内）· 横屏 16:9 · 1920×1080 · 30fps
制作过程预览：未提出（默认走最终工作区预览确认后导出）
受众 / 平台：开发者、桌面定制玩家与《明日方舟：孤星》美学受众；B 站 / YouTube / GitHub README（根据主题推断）
内容依据：项目 README.md、.stitch/DESIGN.md、packages/design-tokens/src/palettes.ts、.stitch/exports/*；绝不编造虚构性能指标（如 99.98%、124ms）或未实装功能
品牌：
- RL-01 Trimount 月牙白：#F3F1E8 / #EAE7DC / #16181C / #B93A32（朱红）/ #E59A38（琥珀）/ #74B8AE（莱茵青）
- RL-02 Starfield Void 孤星深空：#111317 / #1B1F26 / #F4F2EA / #D6493F / #EBB04C / #7EC5BA
- RL-03 Rhine Archive 调查库：#EEEAE0 / #1D1E22 / #C4452B / #DC902C / #589C94
- RL-04 Hall of Stasis 静止大厅：#0E1217 / #EDF1F2 / #74B8AE / #E59A38 / #B93A32
- 字体（全部自托管 SIL OFL .woff2 位于 fonts/）：Space Grotesk (500/700)、Archivo (700/800)、IBM Plex Mono (400/600/700)、Share Tech Mono (400)；中文采用本地系统黑体（Microsoft YaHei / PingFang SC / Noto Sans SC）兜底
BGM：AI 自主合成（第 1 档 score.mjs）；NASA-Punk 模拟磁带合成器、冷冽拨弦脉冲与机械节拍
音效：AI 自主合成（第 1 档 score.mjs）；继电器机械咔哒、卡带止动棘轮、遥测脉冲、落版低频共振
口播：无（纯动态视觉排版 + 实机界面动效 + 音画节拍驱动）
</inputs>

<confirmations>
需求确认：用户已于 2026-12-04 确认需求摘要（主题：孤星四阶段色板 + Track A 航电工作台 + Track B 飞控中心 + 零代理零守护进程架构；时长：30s ±3s；画幅：横屏 16:9 1920×1080 30fps；BGM 与 SFX：均为 AI 自主合成；口播：无）。
风格帧确认：用户于 2026-12-04 选定「混搭」方案 — 以方向 C（16mm 飞控胶片边框 + 光暗像素级对半裂变 + 莱茵 ∞ 同心准星）为全片视觉主轴，前段融合方向 A（RL-01 月牙白瑞士编辑 12 栏网格与 Track A 实机界面），后段切入方向 B（RL-04 静止大厅工程蓝图、Track B 飞控中心正交视口与 2:1 局部详图、四层双轨爆炸装配剖面图）。
最终预览与导出确认：已于 2026-12-04 启动网页声画预览替代服务（http://127.0.0.1:10268/index.html?preview=1&w=1920&h=1080&fps=30&audio=audio%2Fmusic.wav），因本机暂缺 ffprobe/ffmpeg 导致 editor.mjs 音频探针受阻；已通过 6 帧确定性校验与多镜头静帧自查，等待用户预览确认及 ffmpeg 就绪后导出 MP4。
时长冲突及处理：无（32 秒为 16 小节 @ 120 BPM，符合 30 秒 ±3 秒要求）。
</confirmations>

<direction>
Reel Read:
  format: B 产品宣传短片（结合 A 动效作品集的紧凑节拍转换，展示真实界面与双轨架构）
  benchmark:
    - 画面对标：《明日方舟：孤星》PV 的航天档案排版与 Dieter Rams / Braun 硬件说明书精密网格；《2001太空漫游》与 Apollo 飞控胶片记录的冷峻仪器质感。学其极高对比的黑白纸墨关系、等宽遥测数字、克制的单一信号色与物理机械止动感；不学任何无意义的 HUD 废话、霓虹发光或廉价全息扫描线。
    - 声音对标：坂本龙一 / Alva Noto 极简脉冲 + 模拟航天器磁带合成器（Vangelis / Disasterpeace 质感）。学其干燥精密的继电器 tick、低沉暖底噪与清晰的极性翻转跌落；不学 A 小调四踩 EDM 或每拍必炸的 impact + crash。
  structure:
    1. 候选一「功能清单流水线」：Hook → 特性1 → 特性2 → 特性3 → Logo，较常规且缺乏光暗反差张力。
    2. 候选二「纯工程装配拆解」：从零组装 4 层架构，信息扎实但情绪爆发力偏弱。
    3. 选中「T-03 破穹极性翻转（Orbital Polarity Inversion）」：从静谧昼间月牙白（RL-01）切入，在轨道准星推进中将四区工作台从聊天气泡裂变重构为航电仪器舱，并在第 9 小节（16s）触发「破穹」极性反转切入孤星深空（RL-02），再展示 Track B 飞控中心与零代理安全底线，最终以四大阶段并列落定为 `Per aspera ad astra` 定格。理由：最能体现《孤星》"天空与地壳"的反差与本项目的核心技术美学。

  style: 混搭方案（方向 C 为视觉主轴 + 方向 A 瑞士编辑 + 方向 B 工程蓝图：16mm 飞控胶片边框贯穿全片，前段 RL-01 月牙白瑞士编辑 12 栏网格展示 Track A 实机，中段四阶段切分后在第 9 小节爆发像素级光暗裂变，后段切入 RL-04 静止大厅工程蓝图展示 Track B 飞控中心与四层双轨爆炸装配图）
  signals: 16mm 遥测胶片遮幅 + 光暗对半像素裂变准星 + 12 栏卡尺与 2:1 蓝图详图放大镜

  palette: 随所选方向与 4 阶段时间轴切换，严格遵守 palettes.ts 真源色值，绝不使用纯 #000000 或高饱和霓虹紫蓝。
  type: 展示 Space Grotesk 700 / Archivo 800；遥测与代码 IBM Plex Mono 400-700 / Share Tech Mono；中文系统黑体。
  motion: 阻尼机械弹簧（{freq: 2.6, damp: 0.88}）与 snap 硬切滑移为主；轨道准星做匀速/整数频慢旋；不滥用回弹弹簧。
  camera: 2D 精密正交推进与平面卡尺平移；不依赖无意义 3D 翻滚，保证实机截图文字与 hairline 1px 网格锐利可读。
  texture: 克制工程底纸栅格（24px/144px）与极轻模拟胶片时间码标记；不加廉价 CRT 扫描线或全屏光晕。
  sound:
    benchmark: Alva Noto x 航天飞控模拟磁带配乐 · 学精密脉冲与模拟温度 · 不学 EDM 四踩
    role: 推动并锚定机械卡点（8–16 小节）与极性反转呼吸（第 9 小节）
    groove: 4/4 · 120 BPM · 十六分精密微切脉冲
    harmony: D Dorian / 五度悬浮持续音，避免陈腐 Am-F-C-G
    palette: 合成微脉冲 kick/tick + 磁带底噪 + 模拟拨弦 + 低通滤波铺底
    arc: 静谧唤醒（1–4）→ 机械加速装配（5–8）→ 破穹吸气与反转爆发（9–12）→ 落版定格余韵（13–16）
    motif: 4 音莱茵轨道下行-上行模进动机
    mix: 紧凑干燥空间（room 0.35, damp 0.5），适度磁带饱和与微弱侧链呼吸
  禁止:
    - 严禁任何 Emoji 表情符号
    - 严禁 Inter / Times New Roman / Georgia 衬线体或纯 #000000
    - 严禁 AI 紫蓝渐变发光、彩虹渐变字或廉价全息扫描线
    - 严禁通用圆角聊天气泡或三栏均等 SaaS 卡片
    - 严禁编造任何性能数字（如 99.98%、124ms、2.4M tokens）
    - 严禁英文营销废话（Elevate / Seamless / Unleash / Next-Gen）
    - 严禁 Am–F–C–G 循环四踩与每小节重拍炸响 impact + crash
</direction>

<structure>
节拍网格：BPM 120，共 16 小节（64 拍，32.0 秒）；重拍 = 阶段/画面大切换，拍点 = 卡片/模块卡位，八分音符 = 遥测刻度步进

| 小节.拍 | 时间 | 段落 | 画面（含核心文案） | 运动 | 镜头 | 声音 | 转场 |
|---|---|---|---|---|---|---|---|
| 1.1–2.4 | 0–4s | Hook · 唤醒 | T-03 航电自检：莱茵 ∞ 准星展开，三色磁带条沿轨道刷出，`AD ASTRA // LONE TRAIL v3.1` | snap + 准星展开 | 居中推近 | 磁带底噪 + 继电器 tick | 准星线扩展擦除 |
| 3.1–4.4 | 4–8s | Track A · 去气泡 | 展示 `01-mission-control-lunar.png`，逐一标注去气泡指令条 / 遥测托盘 / 暗房终端 / 磁带盒指令台 | 胶片卡位与标注引线 | 局部平移对焦 | 精密木质/机械击打 | 格栅滑移 |
| 5.1–8.4 | 8–16s | 破穹 · 四阶段切换 | RL-01 月牙白 → RL-03 调查库 → RL-04 静止大厅 → 第 9 小节爆发切入 RL-02 孤星深空 (`03-mission-control-starfield.png`) | 三色条驱动极性翻转 | 全屏硬切与拉远 | 脉冲加密 + 第 8 小节末尾吸气 → 第 9 小节低频 Drop | 极性快门横扫 |
| 9.1–12.4 | 16–24s | Track B · 飞控中心 | 展示 `02-flight-control-studio.png`，突出昼夜调度开关、密度切换与零阴影/不透明面板 | 硬件拨动 + 局部放大 | 纵向扫视仪器舱 | 拨弦动机进入 + 开关清脆咔哒 | 模块折页切换 |
| 13.1–14.4 | 24–28s | 安全红线 · 双轨底线 | `100% 原生通信 · 零代理 · 零守护进程` · `Shadow DOM 隔离` · 一键 `apply / restore` 命令条 | 表格行逐拍锁定 | 稳定机位 | 节拍收敛 | 条带合拢 |
| 15.1–16.4 | 28–32s | Resolve · 落版 | 四阶段色卡并列 + 莱茵 ∞ 准星居中定格：`AD ASTRA // LONE TRAIL v3.1` · `Per aspera ad astra · 循此苦旅，以达天际` | 第 15 小节落定，第 16 小节保持定格 | 静止锁定 | 余韵低音与单音钟鸣收束 | 2s 定格停留 |

签名时刻：第 9 小节第 1 拍（16.0s），「破穹」极性反转——由昼间月牙白瞬间切换为孤星深空星夜，同一工作台在毫秒级快门线横扫中完成极性翻转。
结尾：28.0s–32.0s 落版定格（写入 `HOLDS: [[b(56), DUR]]`）。
</structure>

<build>
1. 单 HTML 文件（`index.html`）+ Canvas 2D 高精度渲染（确定性、无 WebGL 软件渲染瓶颈、1px 卡尺线条与文字极度锐利）。
2. 页面暴露 `window.DUR` / `window.render(t)` / `window.READY`；全纯函数，不使用 `Math.random()`、`Date.now()`、rAF 或 CSS 动画。
3. 所有时间点集中于 `timeline.js`，`index.html` 与 `score.mjs` 共用；声明 `SHOTS`、`CUES`、`HOLDS`、`DROPS`。
4. 渲染参数：`--fps 30 --size 1920x1080 --subframes 2 --dpr 1`。
5. 配乐与音效采用第 1 档 `score.mjs`，输出 −14 LUFS 的 `audio/music.wav` 并通过 `audio.mjs check`（包含 `DROPS` 呼吸检测）。
6. 每个镜头完成后渲 3 张静帧视觉自查；全片通过 `--determinism` 后打开 `editor.mjs` 交互工作区给用户预览。
7. 用户在工作区预览确认后才执行最终导出与 `inspect.mjs qa` 技术检查及审片表复核。
</build>

<gotchas>
- 自托管 fonts/*.woff2 必须通过 `loadFonts()` 加载完成后才设置 `window.READY = true`，中文回退字体在 Windows 下使用系统黑体并保持清晰字号（手机预览下主标题 ≥ 32px，注释 ≥ 18px）。
- 三张 Stitch 截图原生尺寸分别为 2560×2048（01/03）与 2560×3038（02），绘制时必须严格按 `naturalWidth / naturalHeight` 等比绘制或洁净裁切，严禁非等比拉伸。
- Canvas 2D 绘制 `1px` 卡尺网格与三色条相邻拼接时注意像素对齐与 1px 重叠防抗锯齿缝隙；每帧外层用 `ctx.save()` / `ctx.restore()` 包裹以兼容 `--dpr`。
</gotchas>

<start>
【已确认方向 · 混搭 A+B+C】正在基于选定的混搭方案制作 32 秒全片、合成 AI 配乐与音效，随后打开 editor.mjs 工作区供用户实时预览，确认后再合成 MP4。
</start>
