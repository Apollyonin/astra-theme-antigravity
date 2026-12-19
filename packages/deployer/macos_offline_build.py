#!/usr/bin/env python3
"""
AD ASTRA // macOS Offline Signed-Copy Builder
---------------------------------------------
macOS refuses to launch an Electron app whose sealed resources were modified
unless the bundle is re-signed. Ad Astra therefore never writes into the
official Antigravity.app. This tool creates a brand-new copy in the user's home
directory, patches only that copy, updates its ElectronAsarIntegrity hash and
re-signs it with Apple's codesign.

Safety properties (fail closed):
  * source must be a signed .app bundle whose ASAR header hash matches its plist
  * source app.asar must still be the clean official archive
  * destination must be new, inside the user's home, outside forbidden roots and
    not nested inside any existing .app bundle
  * the copy is built in a private staging directory owned by this process;
    Contents, Resources, Info.plist and app.asar must be real paths inside it,
    never symlinks that escape the bundle (framework-internal symlinks are kept)
  * the copy is re-signed with the chosen identity: entitlements, code-signing
    flags and the hardened runtime are preserved, but the official
    ``requirements`` are not. The original designated requirement names the
    official signing identity, so a copy signed with any other identity (the
    default is ad-hoc ``-``) could never satisfy it; codesign derives a fresh
    designated requirement for the new identity instead
  * the finished copy is fully verified while it is still private: strict
    codesign verification, ASAR mount/integrity and an Info.plist read-back all
    run inside the staging directory, before the destination exists
  * delivery is the last step and never overwrites: renamex_np with RENAME_EXCL
    on macOS, a no-overwrite rename elsewhere
  * only the copy is patched; the official application is never touched
  * the destination is never deleted by this process, even on failure; any
    failure removes only the private staging directory
  * no quarantine removal, no fuse changes, no privilege escalation and no
    added entitlements

Usage:
  python packages/deployer/macos_offline_build.py \
      --source /Applications/Antigravity.app \
      --dest "$HOME/Applications/Antigravity Ad Astra.app"

  python packages/deployer/macos_offline_build.py --source ... --dest ... --dry-run

This must run on macOS for real signing. The core builder accepts an injected
command runner so the logic can be regression-tested on Windows with a stub.
"""

from __future__ import annotations

import argparse
import errno
import hashlib
import os
import plistlib
import shutil
import stat
import struct
import subprocess
import sys
import tempfile
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Sequence

try:  # Imported as a module by the isolated tests.
    from . import patch_asar  # type: ignore
except Exception:  # Executed directly: the script directory is on sys.path.
    import patch_asar  # type: ignore


CommandRunner = Callable[[Sequence[str]], tuple[int, str]]

# Metadata carried over from the official signature when re-signing the copy.
# ``requirements`` is intentionally missing: see ``_signing_commands``.
PRESERVED_SIGNING_METADATA = "entitlements,flags,runtime"


class OfflineBuildError(RuntimeError):
    def __init__(self, en: str, zh: str | None = None) -> None:
        super().__init__(en)
        self.en = en
        self.zh = zh

    def bilingual(self) -> str:
        return self.en if not self.zh else f"{self.en}\n[中文] {self.zh}"


@dataclass
class BuildOptions:
    source: Path
    dest: Path
    identity: str = "-"
    codesign: str = "/usr/bin/codesign"
    dry_run: bool = False
    verify_js: bool = True
    home_dir: Path = field(default_factory=lambda: Path.home())


def default_runner(argv: Sequence[str]) -> tuple[int, str]:
    try:
        proc = subprocess.run(
            list(argv),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=300,
        )
        return proc.returncode, (proc.stdout or "") + (proc.stderr or "")
    except FileNotFoundError as exc:
        return 127, str(exc)
    except subprocess.SubprocessError as exc:
        return 1, str(exc)


def asar_header_sha256(path: Path) -> str:
    """SHA-256 of the ASAR JSON header string (what Electron seals)."""
    raw = path.read_bytes()
    if len(raw) < 16:
        raise OfflineBuildError(f"ASAR too short: {path}", f"ASAR 文件过短：{path}")
    json_len = struct.unpack_from("<I", raw, 12)[0]
    if json_len <= 0 or 16 + json_len > len(raw):
        raise OfflineBuildError(f"Invalid ASAR header length in {path}", f"ASAR 头部长度无效：{path}")
    return hashlib.sha256(raw[16 : 16 + json_len]).hexdigest()


def _ci_child(parent: Path, name: str) -> Path | None:
    direct = parent / name
    if direct.exists():
        return direct
    try:
        target = name.lower()
        for entry in parent.iterdir():
            if entry.name.lower() == target:
                return entry
    except OSError:
        return None
    return None


def _bundle_paths(source: Path) -> tuple[Path, Path, Path]:
    contents = _ci_child(source, "Contents")
    if contents is None or not contents.is_dir():
        raise OfflineBuildError(
            f"Not a macOS .app bundle (missing Contents): {source}",
            f"不是 macOS .app 应用包（缺少 Contents）：{source}",
        )
    resources = _ci_child(contents, "Resources")
    if resources is None or not resources.is_dir():
        raise OfflineBuildError(
            f"Bundle has no Contents/Resources: {source}",
            f"应用包缺少 Contents/Resources：{source}",
        )
    return contents, resources, _ci_child(resources, "app.asar") or (resources / "app.asar")


def _forbidden_destination(dest: Path) -> bool:
    forbidden = [Path("/Applications"), Path("/System/Applications"), Path("/Library"), Path("/usr")]
    for root in forbidden:
        try:
            if dest == root.resolve() or dest.is_relative_to(root.resolve()):
                return True
        except OSError:
            continue
    return False


def validate_paths(options: BuildOptions) -> tuple[Path, Path, Path, Path]:
    source = options.source.expanduser()
    dest = options.dest.expanduser()
    try:
        source = source.resolve(strict=True)
    except OSError as exc:
        raise OfflineBuildError(f"Source app not found: {source} ({exc})", f"找不到源应用：{source}") from exc
    if not source.is_dir() or not source.name.lower().endswith(".app"):
        raise OfflineBuildError(
            f"Source must be an Antigravity .app bundle: {source}",
            f"源必须是 Antigravity .app 应用包：{source}",
        )

    try:
        dest = dest.resolve(strict=False)
    except OSError:
        dest = dest.absolute()
    if not dest.name.lower().endswith(".app"):
        raise OfflineBuildError(
            f"Destination must be a new .app path: {dest}",
            f"目标必须是全新的 .app 路径：{dest}",
        )
    if dest.exists():
        raise OfflineBuildError(
            f"Destination already exists; choose a brand-new path: {dest}",
            f"目标已存在，请选择一个全新路径：{dest}",
        )
    for parent in dest.parents:
        if parent.name.lower().endswith(".app") and parent.exists():
            raise OfflineBuildError(
                f"Destination must not be nested inside an existing .app bundle: {parent}",
                f"目标不能位于任何已有 .app 应用包内：{parent}",
            )
    if dest == source or dest.is_relative_to(source) or source.is_relative_to(dest):
        raise OfflineBuildError(
            "Destination must not overlap the official source bundle",
            "目标不能与官方源应用包重叠",
        )
    home = options.home_dir.expanduser().resolve()
    if not dest.is_relative_to(home):
        raise OfflineBuildError(
            f"Destination must be inside your home directory ({home}): {dest}",
            f"目标必须位于用户目录（{home}）内：{dest}",
        )
    if _forbidden_destination(dest):
        raise OfflineBuildError(
            f"Refusing to write into a system application location: {dest}",
            f"拒绝写入系统应用目录：{dest}",
        )

    contents, resources, asar = _bundle_paths(source)
    if not asar.exists():
        raise OfflineBuildError(f"Source bundle has no app.asar: {asar}", f"源应用包缺少 app.asar：{asar}")
    return source, dest, resources, asar


def _symlink_between(bundle: Path, target: Path) -> Path | None:
    """Return a symlink on the target's path up to (excluding) the bundle root."""
    current = target
    while current != bundle and current != current.parent:
        try:
            if current.is_symlink():
                return current
        except OSError:
            return current
        current = current.parent
    return None


def _validate_write_targets(bundle: Path) -> None:
    """Refuse to write through symlinks that leave the copied bundle.

    ``copytree(symlinks=True)`` preserves every link inside frameworks, which is
    required for a valid bundle. The files Ad Astra rewrites, however,
    (Contents, Contents/Resources, Info.plist and app.asar) must be real paths
    inside the copy; otherwise a hostile source could redirect the patch into
    the official application or any other location.
    """
    try:
        bundle_real = bundle.resolve(strict=True)
    except OSError as exc:
        raise OfflineBuildError(
            f"Copied bundle is unreadable: {bundle} ({exc})",
            f"副本应用包不可读：{bundle}",
        ) from exc
    if bundle.is_symlink():
        raise OfflineBuildError(
            "Refusing to patch a copied bundle that is itself a symbolic link",
            "拒绝修改本身是符号链接的副本应用包",
        )

    contents, resources, asar = _bundle_paths(bundle)
    plist = _ci_child(contents, "Info.plist")
    if plist is None or not plist.exists():
        raise OfflineBuildError(
            f"Copied bundle has no Contents/Info.plist: {bundle}",
            f"副本应用包缺少 Contents/Info.plist：{bundle}",
        )

    for label, target in (
        ("Contents", contents),
        ("Contents/Resources", resources),
        ("Contents/Resources/app.asar", asar),
        ("Contents/Info.plist", plist),
    ):
        linked = _symlink_between(bundle, target)
        if linked is not None:
            raise OfflineBuildError(
                f"Refusing to write {label}: {linked} is a symbolic link inside the copied bundle",
                f"拒绝写入 {label}：{linked} 是副本内的符号链接",
            )
        try:
            real = target.resolve(strict=False)
        except OSError as exc:
            raise OfflineBuildError(
                f"Cannot resolve {label}: {target} ({exc})",
                f"无法解析 {label}：{target}",
            ) from exc
        if not real.is_relative_to(bundle_real):
            raise OfflineBuildError(
                f"Refusing to write {label}: it resolves outside the copied bundle ({real})",
                f"拒绝写入 {label}：解析到了副本应用包之外（{real}）",
            )


def _stage_copy(source: Path, dest: Path) -> tuple[Path, Path]:
    """Copy the bundle into a private staging directory next to ``dest``.

    The staging directory is created with ``mkdtemp`` so it is unique to this
    process. A failed copy removes only that directory; a destination created by
    someone else is never touched.
    """
    dest.parent.mkdir(parents=True, exist_ok=True)
    staging_root = Path(
        tempfile.mkdtemp(prefix=".ad-astra-offline-", dir=str(dest.parent))
    )
    staging_app = staging_root / dest.name
    try:
        shutil.copytree(source, staging_app, symlinks=True, copy_function=shutil.copy2)
    except BaseException as exc:
        shutil.rmtree(staging_root, ignore_errors=True)
        if isinstance(exc, OfflineBuildError):
            raise
        raise OfflineBuildError(
            f"Failed to copy the app bundle: {exc}",
            f"复制应用包失败：{exc}",
        ) from exc
    return staging_root, staging_app


def _deliver_exclusive(staging_app: Path, dest: Path) -> None:
    """Atomic, no-overwrite delivery of the finished copy.

    macOS uses ``renamex_np`` with ``RENAME_EXCL``; other platforms use a rename
    that must not replace an existing path. A concurrently created destination
    is reported as an error and left untouched.
    """
    if os.path.lexists(dest):
        raise OfflineBuildError(
            f"Destination appeared while building; refusing to overwrite it: {dest}",
            f"构建期间目标已被创建，拒绝覆盖：{dest}",
        )
    if sys.platform == "darwin":
        import ctypes

        try:
            libc = ctypes.CDLL(None, use_errno=True)
            renamex_np = libc.renamex_np
        except (AttributeError, OSError) as exc:
            raise OfflineBuildError(
                f"renamex_np is unavailable; cannot deliver atomically without overwriting ({exc})",
                f"无法使用 renamex_np 进行不覆盖的原子交付（{exc}）",
            ) from exc
        renamex_np.argtypes = [ctypes.c_char_p, ctypes.c_char_p, ctypes.c_uint]
        renamex_np.restype = ctypes.c_int
        if renamex_np(os.fsencode(staging_app), os.fsencode(dest), 0x4) != 0:
            error = ctypes.get_errno()
            if error in (errno.EEXIST, errno.ENOTEMPTY):
                raise OfflineBuildError(
                    f"Destination appeared while building; refusing to overwrite it: {dest}",
                    f"构建期间目标已被创建，拒绝覆盖：{dest}",
                )
            raise OSError(error, os.strerror(error), str(dest))
        return
    if sys.platform.startswith("linux"):
        import ctypes

        try:
            libc = ctypes.CDLL(None, use_errno=True)
            renameat2 = libc.renameat2
        except (AttributeError, OSError):
            renameat2 = None
        if renameat2 is not None:
            renameat2.argtypes = [
                ctypes.c_int,
                ctypes.c_char_p,
                ctypes.c_int,
                ctypes.c_char_p,
                ctypes.c_uint,
            ]
            renameat2.restype = ctypes.c_int
            result = renameat2(
                -100,  # AT_FDCWD
                os.fsencode(staging_app),
                -100,
                os.fsencode(dest),
                1,  # RENAME_NOREPLACE
            )
            if result != 0:
                error = ctypes.get_errno()
                if error in (errno.EEXIST, errno.ENOTEMPTY):
                    raise OfflineBuildError(
                        f"Destination appeared while building; refusing to overwrite it: {dest}",
                        f"构建期间目标已被创建，拒绝覆盖：{dest}",
                    )
                raise OSError(error, os.strerror(error), str(dest))
            return
    try:
        os.rename(staging_app, dest)
    except FileExistsError as exc:
        raise OfflineBuildError(
            f"Destination appeared while building; refusing to overwrite it: {dest}",
            f"构建期间目标已被创建，拒绝覆盖：{dest}",
        ) from exc


def _verify_staged_copy(staged: Path) -> str:
    """Read the finished copy back while it is still inside the staging area.

    Mounting the ASAR, checking every block and comparing the on-disk
    ``Info.plist`` with the new ASAR header all happen before the exclusive
    rename, so a failure here can never leave a half-verified bundle at the
    user's destination.
    """
    _contents, resources, asar = _bundle_paths(staged)
    problems = patch_asar.verify_asar(asar, resources)
    if problems:
        raise OfflineBuildError(
            f"Staged copy failed ASAR verification: {problems[0]}",
            f"暂存副本的 ASAR 校验失败：{problems[0]}",
        )
    info = patch_asar.inspect_asar(asar)
    if not (info["has_v3_attach"] and info["has_v3_main"]):
        raise OfflineBuildError(
            "Staged copy is missing the Ad Astra v3 mount",
            "暂存副本缺少 Ad Astra v3 挂载",
        )
    data, _fmt, _plist = load_bundle_plist(staged)
    integrity = data.get("ElectronAsarIntegrity")
    entry = integrity.get("Resources/app.asar") if isinstance(integrity, dict) else None
    declared = entry.get("hash") if isinstance(entry, dict) else None
    actual = asar_header_sha256(asar)
    if not isinstance(declared, str) or declared.lower() != actual:
        raise OfflineBuildError(
            "Staged copy Info.plist hash does not match its app.asar header",
            "暂存副本的 Info.plist 哈希与 app.asar 头部不一致",
        )
    return actual


def load_bundle_plist(bundle: Path) -> tuple[dict, plistlib.PlistFormat, Path]:
    contents, _resources, _ = _bundle_paths(bundle)
    plist_path = _ci_child(contents, "Info.plist")
    if plist_path is None or not plist_path.exists():
        raise OfflineBuildError(
            f"Bundle has no Contents/Info.plist: {bundle}",
            f"应用包缺少 Contents/Info.plist：{bundle}",
        )
    raw = plist_path.read_bytes()
    fmt = plistlib.FMT_BINARY if raw.startswith(b"bplist00") else plistlib.FMT_XML
    try:
        data = plistlib.loads(raw, fmt=fmt)
    except Exception as exc:  # plistlib raises several parser errors
        raise OfflineBuildError(f"Invalid Info.plist: {exc}", f"Info.plist 无法解析：{exc}") from exc
    if not isinstance(data, dict):
        raise OfflineBuildError("Info.plist root is not a dictionary", "Info.plist 根节点不是字典")
    return data, fmt, plist_path


def read_source_integrity(source: Path, asar: Path) -> tuple[dict, plistlib.PlistFormat, Path, dict]:
    data, fmt, plist_path = load_bundle_plist(source)

    integrity = data.get("ElectronAsarIntegrity")
    if not isinstance(integrity, dict) or not integrity:
        raise OfflineBuildError(
            "Info.plist has no ElectronAsarIntegrity entry",
            "Info.plist 缺少 ElectronAsarIntegrity 条目",
        )
    entry = integrity.get("Resources/app.asar")
    if not isinstance(entry, dict):
        raise OfflineBuildError(
            "Info.plist has no ElectronAsarIntegrity entry for Resources/app.asar",
            "Info.plist 缺少 Resources/app.asar 的 ElectronAsarIntegrity 条目",
        )
    if str(entry.get("algorithm", "")).upper() != "SHA256":
        raise OfflineBuildError(
            "Unsupported ASAR integrity algorithm (expected SHA256)",
            "不支持的 ASAR 完整性算法（需要 SHA256）",
        )
    declared = entry.get("hash")
    if not isinstance(declared, str) or len(declared) != 64:
        raise OfflineBuildError("Invalid ElectronAsarIntegrity hash", "ElectronAsarIntegrity 哈希无效")

    actual = asar_header_sha256(asar)
    if actual.lower() != declared.lower():
        raise OfflineBuildError(
            "Source ASAR header hash does not match Info.plist; refusing to patch an inconsistent bundle",
            "源 ASAR 头部哈希与 Info.plist 不一致，拒绝修改不一致的应用包",
        )
    return data, fmt, plist_path, entry


def verify_source(
    options: BuildOptions, source: Path, asar: Path, runner: CommandRunner
) -> None:
    if not Path(options.codesign).exists():
        raise OfflineBuildError(
            f"codesign not found at {options.codesign}; this tool must run on macOS",
            f"找不到 codesign（{options.codesign}）；此工具必须在 macOS 上运行",
        )
    code, output = runner(
        [options.codesign, "--verify", "--deep", "--strict", "--verbose=2", str(source)]
    )
    if code != 0:
        raise OfflineBuildError(
            "Source signature verification failed: " + output.strip()[:800],
            "源应用签名校验失败：" + output.strip()[:800],
        )
    problems = patch_asar.verify_asar(asar, asar.parent)
    if problems:
        raise OfflineBuildError(
            f"Source app.asar failed integrity verification: {problems[0]}",
            f"源 app.asar 完整性校验失败：{problems[0]}",
        )
    if not patch_asar.is_clean_official_asar(patch_asar.inspect_asar(asar)):
        raise OfflineBuildError(
            "Source app.asar is already modified; use a clean official installation",
            "源 app.asar 已被修改，请使用干净官方安装",
        )


def update_copy_plist(plist_path: Path, data: dict, fmt: plistlib.PlistFormat, asar: Path) -> str:
    new_hash = asar_header_sha256(asar)
    integrity = data.get("ElectronAsarIntegrity")
    if not isinstance(integrity, dict):
        raise OfflineBuildError("Copy Info.plist lost ElectronAsarIntegrity", "副本 Info.plist 丢失 ElectronAsarIntegrity")
    integrity["Resources/app.asar"] = {"algorithm": "SHA256", "hash": new_hash}
    mode = stat.S_IMODE(plist_path.stat().st_mode)
    tmp = plist_path.with_name(plist_path.name + f".astra-offline.{os.getpid()}")
    try:
        with open(tmp, "wb") as fh:
            plistlib.dump(data, fh, fmt=fmt, sort_keys=False)
        os.chmod(tmp, mode)
        os.replace(tmp, plist_path)
    finally:
        tmp.unlink(missing_ok=True)
    if asar_header_sha256(asar) != new_hash:
        raise OfflineBuildError("Copy ASAR hash changed during plist update", "更新 plist 时副本 ASAR 哈希发生变化")
    return new_hash


def _signing_commands(options: BuildOptions, dest: Path) -> tuple[list[str], list[str]]:
    """Re-sign a copy with the new identity, then verify it.

    ``requirements`` is deliberately absent from ``--preserve-metadata``: the
    official designated requirement is bound to the vendor's signing identity
    and anchor, so a copy re-signed with a different identity (ad-hoc ``-`` by
    default) could never satisfy it. codesign instead derives a fresh
    designated requirement from the new identity (for ad-hoc signing, a cdhash
    constraint). Entitlements, code-signing flags and the hardened runtime are
    still carried over; nothing is relaxed, added or removed.
    """
    sign = [
        options.codesign,
        "--force",
        "--sign",
        options.identity,
        f"--preserve-metadata={PRESERVED_SIGNING_METADATA}",
        str(dest),
    ]
    verify = [options.codesign, "--verify", "--deep", "--strict", "--verbose=2", str(dest)]
    return sign, verify


def build_offline_copy(options: BuildOptions, runner: CommandRunner | None = None) -> dict:
    """Create, patch and sign a new copy. Returns a summary dictionary."""
    runner = runner or default_runner
    source, dest, source_resources, source_asar = validate_paths(options)
    data, fmt, source_plist, _ = read_source_integrity(source, source_asar)
    verify_source(options, source, source_asar, runner)

    if options.dry_run:
        with tempfile.TemporaryDirectory(prefix="astra_offline_dry_") as tmpdir:
            candidate = Path(tmpdir) / "app.asar.candidate"
            patch_asar.build_candidate_asar(source_asar, candidate, strip_legacy=True)
            problems = patch_asar.verify_asar(candidate, source_resources)
            if problems:
                raise OfflineBuildError(
                    f"Dry-run candidate failed verification: {problems[0]}",
                    f"预演候选校验失败：{problems[0]}",
                )
            if options.verify_js:
                patch_asar.verify_candidate_js(candidate)
            info = patch_asar.inspect_asar(candidate)
            if not (info["has_v3_attach"] and info["has_v3_main"]):
                raise OfflineBuildError("Dry-run candidate is missing the Ad Astra mount", "预演候选缺少 Ad Astra 挂载")
        return {
            "ok": True,
            "dryRun": True,
            "source": str(source),
            "dest": str(dest),
            "sourceAsar": str(source_asar),
            "sourceHash": asar_header_sha256(source_asar),
            "message": "Dry run passed: source signed, plist hash matched, candidate built and verified.",
        }

    staging_root: Path | None = None
    try:
        staging_root, staging_app = _stage_copy(source, dest)
        _validate_write_targets(staging_app)

        _staging_contents, staging_resources, staging_asar = _bundle_paths(staging_app)
        if not staging_asar.exists() or patch_asar.sha256_file(staging_asar) != patch_asar.sha256_file(source_asar):
            raise OfflineBuildError("Copied app.asar does not match the source", "复制后的 app.asar 与源不一致")

        tmp = staging_asar.with_name(staging_asar.name + f".astra-offline.{os.getpid()}")
        try:
            patch_asar.build_candidate_asar(staging_asar, tmp, strip_legacy=True)
            problems = patch_asar.verify_asar(tmp, staging_resources)
            if problems:
                raise OfflineBuildError(
                    f"Patched copy failed verification: {problems[0]}",
                    f"补丁副本校验失败：{problems[0]}",
                )
            if options.verify_js:
                patch_asar.verify_candidate_js(tmp)
            os.replace(tmp, staging_asar)
        finally:
            tmp.unlink(missing_ok=True)

        copied_plist_data, copied_fmt, copied_plist = load_bundle_plist(staging_app)
        new_hash = update_copy_plist(copied_plist, copied_plist_data, copied_fmt, staging_asar)
        if asar_header_sha256(staging_asar) != new_hash:
            raise OfflineBuildError("Copy ASAR hash mismatch after patch", "补丁后副本 ASAR 哈希不一致")

        sign, verify = _signing_commands(options, staging_app)
        code, output = runner(sign)
        if code != 0:
            raise OfflineBuildError(
                f"codesign failed: {output.strip()[:800]}",
                f"codesign 签名失败：{output.strip()[:800]}",
            )

        # Everything is verified while the copy is still private: strict
        # signature verification, the v3 mount, block integrity and the
        # Info.plist read-back. The destination does not exist yet, so a
        # failure here leaves nothing behind that this process has to remove.
        code, output = runner(verify)
        if code != 0:
            raise OfflineBuildError(
                f"Signed copy failed strict verification: {output.strip()[:800]}",
                f"签名副本严格校验失败：{output.strip()[:800]}",
            )
        new_hash = _verify_staged_copy(staging_app)

        # The delivered file layout is known from the staged copy, so nothing
        # has to be read from the destination after the rename.
        dest_asar = dest / staging_asar.relative_to(staging_app)

        # The exclusive rename is the last step and the only one that can
        # change the live destination. Nothing after it writes, deletes or
        # even reads; this process never deletes the destination, whoever
        # created it.
        _deliver_exclusive(staging_app, dest)

        return {
            "ok": True,
            "dryRun": False,
            "source": str(source),
            "dest": str(dest),
            "sourceAsar": str(source_asar),
            "patchedAsar": str(dest_asar),
            "integrityHash": new_hash,
            "message": "Signed copy built and verified. Launch it from Finder, or run: open <dest>",
        }
    except BaseException as exc:
        # Only the private staging directory is ever removed (see finally).
        # The destination is never deleted, even if a previous step had
        # already delivered a copy: it may belong to the user or another
        # process by now.
        if isinstance(exc, OfflineBuildError):
            raise
        raise OfflineBuildError(f"Offline build failed: {exc}", f"离线构建失败：{exc}") from exc
    finally:
        if staging_root is not None:
            shutil.rmtree(staging_root, ignore_errors=True)


def main(argv: Sequence[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Build a signed macOS Ad Astra copy without touching the official app")
    ap.add_argument("--source", required=True, help="Official Antigravity .app bundle")
    ap.add_argument("--dest", required=True, help="Brand-new .app path inside your home directory")
    ap.add_argument("--identity", default="-", help="codesign identity (default: ad-hoc '-')")
    ap.add_argument("--codesign", default="/usr/bin/codesign", help="codesign binary")
    ap.add_argument("--dry-run", action="store_true", help="Validate and build the candidate in a temp dir only")
    ap.add_argument("--skip-js-check", action="store_true", help="Skip node --check on patched scripts")
    args = ap.parse_args(argv)

    if sys.platform != "darwin":
        print(
            "[BLOCKED] macOS offline build must run on macOS (codesign + plist sealing).\n"
            "[已阻止] 离线签名构建必须在 macOS 上运行。",
            file=sys.stderr,
        )
        return 2

    options = BuildOptions(
        source=Path(args.source),
        dest=Path(args.dest),
        identity=args.identity,
        codesign=args.codesign,
        dry_run=args.dry_run,
        verify_js=not args.skip_js_check,
    )
    try:
        result = build_offline_copy(options)
    except OfflineBuildError as exc:
        print(exc.bilingual(), file=sys.stderr)
        return 2
    if result.get("dryRun"):
        print("[DRY-RUN PASS] " + result["message"])
        print(f"  source : {result['source']}")
        print(f"  dest   : {result['dest']} (not created)")
    else:
        print("[OK] " + result["message"])
        print(f"  source : {result['source']}")
        print(f"  copy   : {result['dest']}")
        print(f"  asar   : {result['patchedAsar']}")
        print(f"  hash   : {result['integrityHash']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
