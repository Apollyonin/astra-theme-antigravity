# macOS 只读策略与离线签名副本 / macOS Read-Only Policy and Offline Signed Copy

## 中文

### 1. 为什么 macOS 不能直接注入

Antigravity 的 macOS 版本以签名 `.app` 发布。Electron 在启动时可能校验打包资源与 `Info.plist` 中的 `ElectronAsarIntegrity` 哈希；直接改写 `Contents/Resources/app.asar` 会同时破坏 ASAR 完整性和代码签名。Ad Astra 因此把**所有**写入 `.app` 的路径设为只读，并在 macOS 上禁用常规安装目录写入：

- `patch_asar.py --apply/--ensure/--restore` 在检测到 `.app`（包括经符号链接解析到的真实路径）或运行平台为 macOS 时直接拒绝，退出码非零，并输出中英双语说明。
- 路径解析会同时检查逻辑路径、`Resources` 目录、`app.asar` 及其 `realpath`。把普通目录链接（或 Windows junction）指向 `.app` 内部同样会被识别为只读，不会顺着链接写进签名应用包。
- Studio 的自动注入、手动注入、暂存替换 worker 与状态检查都会识别 `Contents/Resources`（大小写不敏感）与自定义路径；命中 `.app` 时返回 `macos_read_only`，绝不创建暂存任务或写入临时文件。
- 旧 Beta 可能遗留了指向 `.app` 的 `staged/pending.json`。新版本启动时会清理这类任务，而不是误报“已暂存、关闭后生效”；清理只删除 Ad Astra home 下自己的暂存文件，不会按不可信路径删除应用内容。
- 不关闭 SIP、不改 fuses、不移除 quarantine、不提权、不添加宽松 entitlements，也从不修改官方应用。

### 2. 官方主题插件能做什么

Antigravity `v2.42.0+` 提供官方主题插件接口：在 `~/.gemini/config/plugins/<plugin-dir>/themes/<id>.json` 放置 JSONC 主题，可配置调色板、Prism 语法颜色，并在 `assets/` 放 SVG/WebP/PNG/JPEG 壁纸，作用于 Home/Chat。它**不能**注入任意宿主 CSS/JS，因此无法表达 Ad Astra 的完整 Overlay 布局、组件、字体与动画。若只需要配色/壁纸，应优先使用官方接口；完整 Ad Astra 外观需要在用户目录的签名副本上运行本仓库的 ASAR 补丁。

### 3. 离线签名副本（完整主题）

前置条件：macOS、本机已安装官方 Antigravity、仓库已 `npm install && npm run build`、`node` 可用、Apple `codesign` 可用。

**干净环境必须先同步运行时资源。** 挂载模块 `ad-astra-main.js` 从 `~/.gemini/antigravity/ad-astra/deploy.json` 读取 `overlayDistDir`，并回退到同目录的 `assets/`；没有同步 `overlay.js` / `overlay.css` 时 Overlay 不会渲染。

```sh
# 在仓库根目录执行，写入默认 home：~/.gemini/antigravity/ad-astra
python packages/deployer/patch_asar.py --sync-assets
```

该命令会：

- 复制 `packages/host-overlay/dist/overlay.js`、`overlay.css` 到 `~/.gemini/antigravity/ad-astra/assets/`；
- 复制 `packages/deployer/ad-astra-main.js` 到 `~/.gemini/antigravity/ad-astra/`；
- 写入 `~/.gemini/antigravity/ad-astra/deploy.json`，包含版本、`overlayDistDir`、`fallbackAssetsDir` 与资源哈希。

自定义位置：给 `patch_asar.py --sync-assets --home-dir <dir>` 指定 home，并在启动副本前设置同样的 `AD_ASTRA_HOME=<dir>`；Studio 与挂载模块都会读取该环境变量。Studio 在副本内运行时通常无需设置 `ANTIGRAVITY_INSTALL_DIR`，它会从 `process.execPath` 向上解析 `Contents/Resources`；如果从外部启动 Studio，可把 `ANTIGRAVITY_INSTALL_DIR` 指向副本 `.app`、其 `Contents` 或包含 `Resources/app.asar` 的目录。

然后构建副本：

```sh
# 先在临时目录验证来源签名、plist 哈希与候选归档（不创建目标）
python packages/deployer/macos_offline_build.py \
  --source /Applications/Antigravity.app \
  --dest "$HOME/Applications/Ad Astra Antigravity.app" \
  --dry-run

# 正式构建：复制到独占暂存目录，补丁后更新 plist、重签，在暂存区完成全部校验，最后原子交付到全新目标
python packages/deployer/macos_offline_build.py \
  --source /Applications/Antigravity.app \
  --dest "$HOME/Applications/Ad Astra Antigravity.app"
```

工具按顺序执行：先在独占暂存区完成签名校验、挂载校验与 plist 回读，最后才用不覆盖的 rename 交付；任一步失败只清理自己的独占暂存目录，从不删除目标：

1. 目标必须是不存在的全新 `.app`，位于用户主目录内，且不与官方应用重叠；拒绝 `/Applications`、`/System/Applications`、`/Library`、`/usr` 等系统位置，也拒绝位于任何已有 `.app` 内部的目标。
2. 校验源应用签名：`codesign --verify --deep --strict --verbose=2`。
3. 校验源 `Info.plist` 的 `ElectronAsarIntegrity["Resources/app.asar"]` 为 SHA256，并与实际 ASAR 的 **JSON header 字符串**哈希一致；同时完整校验 ASAR 结构与文件块完整性，并要求源归档仍未打补丁。
4. 使用 `mkdtemp` 在目标同卷创建**本进程独占**的暂存目录，把应用包复制进去（保留符号链接，包括 framework 内部链接），并确认副本 `app.asar` 与源逐字节一致。
5. 拒绝写入经符号链接逃逸的 `Contents`、`Contents/Resources`、`Info.plist`、`app.asar`；普通 framework 内部链接不受影响。
6. 只在暂存副本上构建 Ad Astra v3 候选，校验结构、完整性、`node --check`，然后原子替换副本 `app.asar`。
7. 以新 ASAR header 哈希更新副本 `Contents/Info.plist`。
8. 用 Apple `codesign --force --sign - --preserve-metadata=entitlements,flags,runtime` 重签暂存副本：保留官方 entitlements、代码签名标志与 hardened runtime，不新增 entitlements，也不关闭任何安全校验。**`requirements` 不在保留列表中**：官方 designated requirement 绑定原开发商的签名身份与证书锚点，换用新身份（默认 ad-hoc `-`）后永远无法满足；codesign 会按新身份自动生成独立的 designated requirement（ad-hoc 为 `cdhash` 约束），绝不复用官方 requirements。
9. 仍在独占暂存区完成交付前校验：`codesign --verify --deep --strict --verbose=2` 通过；ASAR 完整性与 v3 挂载条目正确；回读暂存副本 `Contents/Info.plist`，确认 `ElectronAsarIntegrity` 哈希等于新 ASAR header。此阶段目标路径必须仍不存在。
10. 校验全部通过后，最后一步才交付：用不覆盖的原子 rename（macOS `renamex_np` + `RENAME_EXCL`，其他平台为不覆盖目标的重命名）把已验证副本移到目标。若目标在构建期间被他人创建，工具报错并**保留他人目录**。工具此后不再写入或删除目标路径，也从不删除用户目标：失败时只清理本进程的独占暂存目录。

成功后可用 `open "$HOME/Applications/Ad Astra Antigravity.app"` 尝试启动副本。官方 `/Applications/Antigravity.app` 保持不变。

如需移除主题副本，直接删除该副本即可；不需要运行 `--restore`，因为官方应用从未被修改。

### 4. 关于 fuse 与 ad-hoc 签名的边界

- 本工具只更新副本 `Info.plist` 中的 `ElectronAsarIntegrity` 记录。Electron 是否实际执行该校验，取决于官方构建启用的 fuses（例如 `EnableEmbeddedAsarIntegrityValidation`、`OnlyLoadAppFromAsar`）。Ad Astra 不修改、不探测、也不保证这些 fuse；**不能仅凭 plist 中存在该条目就认定对应校验已启用**。
- `--sign -` 是 ad-hoc 签名，不等同于 Developer ID 签名或 Apple 公证。Gatekeeper/TCC 仍可能拦截或要求手动放行，macOS 版本与安全策略也会影响结果。本仓库未在真机验证“重签后必定能启动”。
- 副本的 designated requirement 由**新签名身份**生成（ad-hoc 为 `cdhash` 约束），与官方应用完全不同，这是有意为之：官方 DR 只认可原开发商的身份，保留它会让新签名必然校验失败。因此 macOS 与 Gatekeeper/TCC 会把副本视为另一个应用：屏幕录制、辅助功能等系统权限可能需要在副本上重新授权，副本也不会继承官方应用已获得的信任；官方应用升级后也必须重新构建副本。
- 若源版本、fuse 配置或 hardened runtime 与补丁不兼容，构建或启动会失败；失败时只清理自己的独占暂存目录，不会删除目标路径上已存在的任何目录，也不会留下未经验证的副本。

### 5. macOS 真机验证步骤

在 macOS 上执行并记录结果：

1. `python packages/deployer/patch_asar.py --check`：对 `.app` 应显示 `write mode: read-only`；`--apply`/`--restore` 应失败且不改变文件。
2. `python packages/deployer/test_macos_readonly.py -v`：布局与 realpath 识别、拒绝写入、plist/hash 校验、重签参数（保留 entitlements/flags/runtime，不保留官方 `requirements`）、先在独占暂存区校验再以不覆盖 rename 交付、失败无交付且不删除目标、私有暂存复制、并发目标不被删除、符号链接逃逸拒绝、framework 内部链接保留、`--sync-assets` 资源同步等自动回归。
3. `node scripts/check-macos-readonly.mjs`：只读状态、遗留 pending 清理、经链接指向 `.app` 的安装路径仍为只读且不会被写入。
4. `python packages/deployer/patch_asar.py --sync-assets`，确认 `~/.gemini/antigravity/ad-astra/assets/overlay.js`、`overlay.css` 与 `deploy.json` 已生成。
5. 执行上面的 `--dry-run` 与正式构建；确认退出码 0，交付后 plist 哈希=新 ASAR header 哈希。
6. `codesign --verify --deep --strict --verbose=2 "$HOME/Applications/Ad Astra Antigravity.app"` 通过。
7. 启动副本，确认 Antigravity 是否正常打开、Overlay 是否生效；若 Gatekeeper 拦截，记录实际提示与系统版本。再启动官方应用确认仍为原版。
8. 检查 `~/Library/Logs` 或 Console 中无 ASAR integrity / signature 相关错误。

### 6. 尚未在本次环境验证的范围

本次实现与回归在 Windows 上完成。以下必须在 macOS 真机确认，文档不声称已验证：

- Apple `codesign` 的真实重签结果与 Gatekeeper 行为；
- 官方 Antigravity 2.42.0 在 hardened runtime / 各 fuse 配置下加载已修补副本的实际启动；
- 不同 macOS 版本、Antigravity 后续版本对 ASAR 锚点/工具文件结构的兼容性；
- 官方主题插件在真实 2.42.0 上的渲染细节。

若源版本不再包含预期的 `dist/utils.js` 锚点，离线构建会失败并清理自己的暂存目录，而不会产出未经验证的包。

---

## English

### 1. Why macOS .app bundles stay read-only

Antigravity ships as a signed `.app`. Electron may validate sealed resources against the `ElectronAsarIntegrity` hash in `Info.plist`; rewriting `Contents/Resources/app.asar` breaks both ASAR integrity and the code signature. Ad Astra therefore makes every write path read-only for `.app` bundles and also disables regular install-directory writes on macOS:

- `patch_asar.py --apply/--ensure/--restore` refuses when any ancestor is a `.app` (including through symlink realpaths) or when the platform is macOS, exits non-zero and prints a bilingual explanation.
- Path resolution inspects the logical paths, the `Resources` directory, `app.asar` and their realpaths. A normal directory link (or Windows junction) that points into a `.app` is likewise read-only, so no write follows the link into a signed bundle.
- Studio auto-injection, manual injection, the staged swap worker and status inspection resolve `Contents/Resources` case-insensitively (and accept custom paths). On a `.app` they report `macos_read_only`, create no staging job and write no temporary file into the bundle.
- A stale `staged/pending.json` left by an older beta is discarded on startup instead of being reported as “staged, close to apply”. Cleanup only removes Ad Astra's own staging files under its home; it never deletes application content from an untrusted path.
- No SIP changes, fuse changes, quarantine removal, privilege escalation, relaxed entitlements or writes to the official app.

### 2. What the official theme plugin can do

Antigravity `v2.42.0+` accepts JSONC themes under `~/.gemini/config/plugins/<plugin-dir>/themes/<id>.json`, with palette and Prism syntax overrides plus SVG/WebP/PNG/JPEG wallpapers in `assets/` for Home/Chat. It cannot inject arbitrary host CSS/JS, so it cannot express Ad Astra’s full overlay layout, widgets, typography or animations. Prefer the official interface for palette/wallpaper-only themes; the full Ad Astra overlay needs this repository’s ASAR patch on a signed user-directory copy.

### 3. Offline signed copy (full theme)

Requirements: macOS, official Antigravity installed, `npm install && npm run build` completed, `node` available, Apple `codesign` available.

**A clean machine must sync runtime assets first.** The mount module `ad-astra-main.js` reads `overlayDistDir` from `~/.gemini/antigravity/ad-astra/deploy.json` and falls back to `assets/` in the same directory; without `overlay.js` / `overlay.css` the overlay does not render.

```sh
# Run from the repository root; writes the default home ~/.gemini/antigravity/ad-astra
python packages/deployer/patch_asar.py --sync-assets
```

This command:

- copies `packages/host-overlay/dist/overlay.js` and `overlay.css` to `~/.gemini/antigravity/ad-astra/assets/`;
- copies `packages/deployer/ad-astra-main.js` to `~/.gemini/antigravity/ad-astra/`;
- writes `~/.gemini/antigravity/ad-astra/deploy.json` with the version, `overlayDistDir`, `fallbackAssetsDir` and asset hashes.

Custom location: pass `patch_asar.py --sync-assets --home-dir <dir>` and launch the copy with the same `AD_ASTRA_HOME=<dir>`; both Studio and the mount module read that variable. Studio running inside the copy normally does not need `ANTIGRAVITY_INSTALL_DIR`, because it resolves `Contents/Resources` upward from `process.execPath`. When Studio is started externally, point `ANTIGRAVITY_INSTALL_DIR` at the copy’s `.app`, its `Contents`, or a directory containing `Resources/app.asar`.

Then build the copy:

```sh
# Validate source signature, plist hash and candidate in a temp dir first
python packages/deployer/macos_offline_build.py \
  --source /Applications/Antigravity.app \
  --dest "$HOME/Applications/Ad Astra Antigravity.app" \
  --dry-run

# Build: copy into an exclusive staging directory, patch, update plist, re-sign,
# verify everything while staged, then deliver atomically to a brand-new destination
python packages/deployer/macos_offline_build.py \
  --source /Applications/Antigravity.app \
  --dest "$HOME/Applications/Ad Astra Antigravity.app"
```

The tool verifies in an exclusive staging area first and delivers with a no-overwrite rename last; any failure removes only its own exclusive staging directory and never the destination:

1. Destination must be a new `.app` inside the user's home, non-overlapping with the official app; system locations such as `/Applications`, `/System/Applications`, `/Library`, `/usr` are rejected, as is any destination nested inside an existing `.app`.
2. Verify the source signature with `codesign --verify --deep --strict --verbose=2`.
3. Verify `ElectronAsarIntegrity["Resources/app.asar"]` is SHA256 and matches the SHA-256 of the **ASAR JSON header string**; also verify full ASAR structure/block integrity and that the source archive is still clean.
4. Create a process-private staging directory with `mkdtemp` on the destination volume, copy the bundle into it (preserving symlinks, including framework-internal links), and assert the staged `app.asar` is byte-identical to the source.
5. Refuse `Contents`, `Contents/Resources`, `Info.plist` or `app.asar` write targets that escape through a symbolic link; normal framework-internal links are kept.
6. Build the Ad Astra v3 candidate only inside the staged copy, verify structure/integrity/`node --check`, then atomically replace the staged `app.asar`.
7. Update the staged `Contents/Info.plist` with the new ASAR header hash.
8. Re-sign the staged copy with Apple `codesign --force --sign - --preserve-metadata=entitlements,flags,runtime`: official entitlements, code-signing flags and the hardened runtime are carried over, no entitlements are added, and no security check is turned off. **`requirements` is deliberately not preserved**: the official designated requirement is bound to the vendor's signing identity and certificate anchor, so a copy signed with a new identity (ad-hoc `-` by default) could never satisfy it. codesign derives an independent designated requirement from the new identity (a `cdhash` constraint for ad-hoc), never the official requirements.
9. Verify the copy while it is still private: `codesign --verify --deep --strict --verbose=2` must pass, the ASAR integrity and v3 mount entries must be present, and the staged `Contents/Info.plist` must be read back with an `ElectronAsarIntegrity` hash equal to the new ASAR header. The destination must still not exist at this point.
10. Only after all checks pass, deliver as the last step with an atomic no-overwrite rename (`renamex_np` with `RENAME_EXCL` on macOS, a no-overwrite rename elsewhere). If the destination appears during the build, the tool errors and **leaves the foreign directory intact**. Nothing after the rename writes or deletes the destination, and the tool never deletes a user destination: on failure it only removes its own exclusive staging directory.

Try launching with `open "$HOME/Applications/Ad Astra Antigravity.app"`. The official `/Applications/Antigravity.app` is never touched.

To remove the themed build, delete the copy; no `--restore` is required because the official app was never modified.

### 4. Fuse and ad-hoc signature limits

- This tool only updates the copy’s `ElectronAsarIntegrity` record. Whether Electron actually enforces it depends on the fuses enabled in the official build (for example `EnableEmbeddedAsarIntegrityValidation` and `OnlyLoadAppFromAsar`). Ad Astra does not modify, detect or guarantee those fuses; **the mere presence of the plist entry does not prove the corresponding check is enabled**.
- `--sign -` is an ad-hoc signature, not a Developer ID signature or Apple notarization. Gatekeeper/TCC may still block the copy or require manual approval, and the macOS version and security policy affect the outcome. This repository does not claim that a re-signed copy is guaranteed to launch.
- The copy’s designated requirement is generated from the **new signing identity** (a `cdhash` constraint for ad-hoc) and differs completely from the official app’s; that is intentional, because the official requirement only trusts the vendor’s identity and preserving it would make the new signature fail verification. macOS, Gatekeeper and TCC therefore treat the copy as a different app: system permissions such as Screen Recording or Accessibility may have to be granted again on the copy, it does not inherit trust already granted to the official app, and it must be rebuilt after an official app update.
- If the source version, fuse configuration or hardened runtime is incompatible with the patch, the build or launch fails; a failure only removes the tool’s own exclusive staging directory, never an existing destination directory, and never leaves an unverified bundle.

### 5. Real macOS test procedure

Run and record on macOS:

1. `python packages/deployer/patch_asar.py --check` shows `write mode: read-only` for a `.app`; `--apply`/`--restore` fail without changing files.
2. `python packages/deployer/test_macos_readonly.py -v` covers layout and realpath detection, refusal, plist/hash checks, signing arguments (entitlements/flags/runtime kept, official `requirements` dropped), verification in the exclusive staging area before the no-overwrite rename, no delivery on failure without deleting the destination, private staging copies, concurrent destination preservation, symlink-escape refusal, framework-internal link preservation and `--sync-assets`.
3. `node scripts/check-macos-readonly.mjs` covers read-only status, stale pending cleanup, and a linked install path that resolves into a `.app` and is never written.
4. Run `python packages/deployer/patch_asar.py --sync-assets`; confirm `~/.gemini/antigravity/ad-astra/assets/overlay.js`, `overlay.css` and `deploy.json`.
5. Run `--dry-run` and the real build; confirm exit 0 and that the delivered plist hash equals the new ASAR header hash.
6. `codesign --verify --deep --strict --verbose=2 "$HOME/Applications/Ad Astra Antigravity.app"` passes.
7. Launch the copy: record whether Antigravity opens and the overlay renders; if Gatekeeper blocks it, record the exact prompt and OS version. Launch the official app and confirm it is still stock.
8. Check Console / `~/Library/Logs` for ASAR integrity or signature errors.

### 6. Not verified in this environment

Implementation and regressions ran on Windows. The following require a real Mac and are **not claimed as verified**:

- real Apple `codesign` re-signing and Gatekeeper behaviour;
- official Antigravity 2.42.0 launching the patched copy under hardened runtime and various fuse configurations;
- compatibility with other macOS versions or future Antigravity archive layouts;
- exact rendering of the official theme plugin on a real 2.42.0.

If a future source no longer contains the expected `dist/utils.js` anchor, the offline build fails closed and cleans its own staging directory rather than producing an unverified bundle.
