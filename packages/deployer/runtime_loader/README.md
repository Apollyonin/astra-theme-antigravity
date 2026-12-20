# Ad Astra · macOS 运行时加载器（实验）

这是一个**不改包**的试用入口：默认用 Antigravity 官方自带的本地调试桥启动你已安装的、
签名完好的 `Antigravity.app`，然后只把打包好的 `overlay.js` / `overlay.css` 注入到
自己启动的那个窗口里。

- 不写入 `.app`，不修改 `app.asar`，不重新签名。
- 仅可选安装脚本会注册用户登录时启动的 LaunchAgent。
- 退出加载器（或 Cmd+Q 退出 Antigravity）后，主题立即卸载，界面回到原版。

> **状态**：实验路径。合并后的 `overlay.js` / `overlay.css` 与真实 Chromium 页面上的
> 注入、重载、退出还原已由自动化测试覆盖；但本版本**尚未在 macOS 真机上对
> Antigravity 2.42.0 做端到端人工验证**，因此出现异常时请按文末清单反馈。

---

## 1. 环境要求

| 项目 | 要求 |
| :-- | :-- |
| 系统 | macOS 12 或更新 |
| Antigravity | 官方安装版，位于 `/Applications/Antigravity.app`（Insiders 亦可） |
| Node.js | **22 或更新**（用到内置 `WebSocket`，无需 `npm install`） |

检查 Node 版本：

```bash
node -v   # 需要 v22.x 或更高
```

没有 Node 时请先安装 LTS 版：<https://nodejs.org/>

---

## 2. 三步上手

1. **完全退出 Antigravity**：按 `Cmd+Q`，确认 Dock 中没有残留图标。
   （加载器需要自己启动进程才能拿到专属调试端口；检测到已在运行时它会直接退出，不做任何改动。）
2. 解压 zip，把整个 `ad-astra-runtime-loader-v<X.Y.Z.N>-beta` 文件夹放到任意位置
   （桌面即可，不需要放进 `/Applications`）；`<X.Y.Z.N>` 为实际版本号。
3. 双击文件夹里的 **`Ad Astra Runtime`**（即 `Ad Astra Runtime.command`）。

若 macOS 因"无法验证开发者"或 Gatekeeper 拦截了加载器，请**停止运行**并按第 8 节
反馈；**不要**关闭 Gatekeeper/系统安全保护，也不要执行 `xattr` 移除隔离属性。

终端窗口会显示：

```
[astra ..:..:..] Ad Astra runtime loader <X.Y.Z.N>
[astra ..:..:..] overlay <X.Y.Z.N> is active in the Antigravity window.
```

只有看到 `is active in the Antigravity window` 才算注入成功：此时脚本已确认主题 API 已装载，且主题声明的 `--astra-*` 样式变量在页面层叠中实际可读；只有 API、样式未生效会被判为失败并自动还原。**不要关闭这个终端窗口**——它就是加载器。关闭窗口或按 `Ctrl+C` 只卸载主题并恢复原版界面，Antigravity 继续运行、不会丢失对话，但它的本地调试端口会一直开到你在应用里按 `Cmd+Q` 退出为止。

没有终端习惯时，也可以直接运行：

```bash
node astra-runtime-loader.mjs
node astra-runtime-loader.mjs --verbose     # 打印握手细节
node astra-runtime-loader.mjs --dry-run     # 只检查配置与资源，不启动
node astra-runtime-loader.mjs --attach      # 挂载到已带调试端口运行的 Antigravity
node astra-runtime-loader.mjs --watch       # 后台待命，检测到调试端口后自动挂载
```

### 可选：后台自动挂载 + 启动图标（免终端窗口）

如果不想每次重启 Antigravity 都重新跑脚本，可以安装可选的 `LaunchAgent` 和启动图标（不改原版 `Antigravity.app`，也不改任何第三方启动器）：

```bash
./install-launchagent.sh install-launcher       # 推荐：只装独立启动图标，不装常驻后台（与 Prism 互不干扰）
./install-launchagent.sh install                # 装好后台待命 + ~/Applications/Antigravity Ad Astra.app
./install-launchagent.sh install --no-launcher  # 只装后台待命（默认与 Antigravity Prism.app 自动双开）
./install-launchagent.sh status                 # 查看当前状态
./install-launchagent.sh uninstall              # 彻底卸载后台待命和启动图标
```

推荐方式：运行 `install-launcher` 后，把 `~/Applications/Antigravity Ad Astra.app` 拖进程序坞。点它只开 **Ad Astra**（不依赖 Prism、无终端窗口、退出软件自动结束）；点 `Antigravity Prism.app` 时 Ad Astra 不会介入覆盖。

---

## 3. 运行时的行为

- 加载器以 `--remote-debugging-port=0` 启动 Antigravity，端口由系统随机分配。
- 默认模式只连接**自己刚启动的这个进程**：优先解析子进程 stderr 的
  `DevTools listening on ws://127.0.0.1:<端口>/devtools/browser/<uuid>`，回退读取
  `~/Library/Application Support/Antigravity/DevToolsActivePort`，并要求该文件是
  本人所有、权限 `0600`、非符号链接、且在本次启动之后写入；最后用 `lsof` 证明所有
  监听地址都是 `127.0.0.1`/`[::1]`、只有一个 PID，且该 PID 就是自己启动的子进程。
  任一条不满足即中止，不注入。
- 只向通过安全策略的页面注入：`http(s)` + 回环主机、标题含 `Antigravity`、路径不在
  `/viewer`、`/preview`、`/sandbox`、`/stream`、`/api` 等黑名单内，并且导航历史里
  存在同源的 `/` 入口（即 Hub 启动页）。锁定该 origin 之后，只有同源路由页会被注入；
  `iframe` 与 webview 永不注入。
- 每次读取或写入（注入、配置下发、退出清理）都在**同一个页面执行上下文内的单次原子脚本**里重新校验：顶层帧、锁定 origin、路径黑名单、以及 Antigravity preload 通过 contextBridge 暴露的特征全局量（`nativeStorage`、`agent`、`electronNative` 等）。因此即使定位校验通过后页面又跳到同源 `/viewer`，或跳到另一个同端口起服务的伪造页面，也不会执行。
- 每次运行生成随机令牌并记录在页面上；配置下发与退出清理只对带有本会话令牌的覆盖层生效。页面里已有其他来源安装的 `__AD_ASTRA__`（例如改包后的 ASAR 挂载）时，加载器不会覆盖它，也不会在退出时清理它。
- 页面内导航或重载后会自动重新注入；同一文档重复注入是幂等的，不会重复启动第二份覆盖层。
- 每 1.5 秒检查一次配置文件的修改时间，变化时把**清洗后的**配置下发给页面，无需重启。

---

## 4. 退出与还原

| 操作 | 结果 |
| :-- | :-- |
| 在终端按 `Ctrl+C` | 卸载主题，恢复原版界面；Antigravity 继续运行，**调试端口仍开着** |
| 关闭终端窗口（`SIGHUP`） | 同上：只卸载主题，不关闭 Antigravity 的调试端口 |
| `Cmd+Q` 退出 Antigravity | 关闭已注入页面，调试端口随之关闭；加载器检测到进程结束并自动退出 |
| 直接关掉终端标签/强制结束 | 主题随页面一起消失；重新启动 Antigravity 即为原版 |

**重要**：`Ctrl+C` 只是卸载主题并断开加载器，**不会关闭** Antigravity 的本地调试端口
（该端口由 Antigravity 自己持有，加载器不杀进程、不改应用）；要关闭调试端口，请在
Antigravity 里按 `Cmd+Q` 完全退出。

卸载时会调用主题自己的 `__AD_ASTRA_DISPOSE__()`，并额外清理
`data-astra-*` 属性、`adastra-*` 类名、`#adastra-runtime-loader-style` 与
`adastra-*` 节点，最后删除 `window.__AD_ASTRA__` 等全局对象。**不会**留下需要手动
清理的文件或服务；页面中并非本会话安装的 `__AD_ASTRA__` 不会被触碰。

---

## 5. 它明确不做的事

- 仅 `--attach` 和 `--watch` 连接已运行的实例。它们通过 `ps` 匹配完整可执行文件路径，检查端口文件属主和权限，不要求启动时间戳，并通过 `lsof` 确认只有一个匹配的 PID 在回环地址监听。
- 不打开对外网监听的调试端口，只使用 `127.0.0.1` 随机端口。
- 不读取、不上传任何登录令牌、Cookie 或对话内容。
- 不下载远程代码，只加载本文件夹 `assets/` 里的两个文件。
- 不向第三方网页、预览面板、子框架注入脚本。
- 不把任意配置当作代码执行：`theme.json` 与 `config.json` 会按字段白名单清洗，
  未知字段、错误类型、越界数值、过期或未知类型的 `pendingCommand` 一律丢弃。
- 不冒充 ASAR 挂载：Studio 的"注入状态"仍会显示未注入，这是正确的。

---

## 6. 配置

加载器按顺序只读合并两层配置，后者覆盖前者：

1. 本文件夹的 `theme.json`（便携层，默认 `enabled: true`、`preset: lunar`）
2. `~/.gemini/antigravity/ad-astra/config.json`（Studio 写入的用户配置；可用
   `AD_ASTRA_HOME` 改路径）

支持的字段：`enabled`、`preset`、`density`、`homeStyle`、`locale`、
`updateChannel`、`motion`、`bootOnStart`、`sound`、`constellation`、`lowPower`、
`schedule`（含 4 个时段字段）、`telemetry`（7 个布尔开关）、`typography`
（字体枚举与 2 个布尔值）、`customEpigraphs`（仅限 6 个相位，纯文本、去标签、
≤120 字符）、`pendingCommand`（仅 `replay_boot` / `test_shockwave`，且签发时间
在 15 秒内）。

想换相位：改 `theme.json` 的 `"preset": "lunar"` 为 `starfield` / `rhine` /
`stasis` / `monochrome` / `cathode`，保存后约 1～2 秒自动生效。
**不要在 `theme.json` 里写注释**（JSON 不支持）。

---

## 7. 排错

| 退出码 | 含义 | 处理 |
| :-- | :-- | :-- |
| `0` | 正常结束 | — |
| `2` | 找不到 Node 或 Antigravity.app | 装 Node 22+，或把 `.app` 放到 `/Applications`，或 `node astra-runtime-loader.mjs "/路径/Antigravity.app"` |
| `3` | Antigravity 已在运行 | `Cmd+Q` 完全退出后重试 |
| `4` | 调试端口握手失败 | 端口文件不属于本次启动、权限/属主不符，或 `lsof` 发现监听地址不是回环 / 不唯一属于子进程；`--verbose` 只打印安全分类 |
| `5` | 等待超时，没有符合安全策略的窗口 | 等 Antigravity 主窗口加载完成；若长时间失败请反馈 |
| `6` | 注入失败 | 页面可能被 CSP 拦截，或主题 API 已出现但样式未真正生效（脚本会自动还原，不留痕迹）；`--verbose` 只打印失败分类 |
| `130` | 被中断（`Ctrl+C`） | 主题已还原原版界面；Antigravity 仍在运行且调试端口尚开，需要时请 `Cmd+Q` 完全退出 |

**关于 `--verbose`**：它只输出额外的安全分类日志（握手阶段、目标被拒原因、注入/配置结果），
**不会**打印子进程原始 stderr、DevTools 的 WebSocket 地址或 UUID、端口号、`err.details`、
配置文件路径或任何令牌。

---

## 8. 反馈清单

遇到问题时请提供以下**安全诊断**，不要粘贴原始日志或包含敏感信息的截图：

1. `node -v`、macOS 版本、Antigravity 版本（`2.42.0`）。
2. 加载器退出码（`echo $?`，或终端最后一行 `[astra ..:..:..]` 的分类提示）。
3. 现象描述：完全没变化 / 部分样式生效 / 闪一下就恢复 / 具体提示文案。
4. 是否安装过其他主题插件（如 Obsidian Prism），以及是否需要与之共存。
5. 如果是"部分生效"，只描述出错界面的位置与表现即可；
   **不要**回传 DevTools 地址、`DevToolsActivePort` 文件内容、终端完整输出、
   用户名/路径或任何令牌、Cookie。

---

## 9. 文件说明

```
ad-astra-runtime-loader-v<X.Y.Z.N>-beta/
├── Ad Astra Runtime.command      # 双击入口（终端包装）
├── astra-runtime-loader.mjs      # 启动器：校验、握手、注入、配置同步、退出还原
├── astra-runtime-core.mjs        # CDP 客户端、目标信任策略、配置清洗、注入脚本
├── theme.json                    # 便携配置层
├── assets/overlay.js             # 打包的主题（不联网下载）
├── assets/overlay.css
├── VERSION                       # 实际版本（<X.Y.Z.N>）
├── SHA256SUMS                    # 文件校验值
├── README.md                     # 本文件
└── README.en.md
```
