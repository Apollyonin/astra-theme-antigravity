#!/usr/bin/env python3
"""Isolated regressions for macOS read-only .app handling and the offline builder.

Run with:
  python -m unittest packages/deployer/test_macos_readonly.py -v

The tests build synthetic .app bundles under a temp directory. They never touch
a real Antigravity installation, never invoke Apple codesign, and use a fake
command runner for signature verification/signing.
"""

from __future__ import annotations

import contextlib
import io
import json
import os
import plistlib
import shutil
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

DEPLOYER_DIR = Path(__file__).resolve().parent
if str(DEPLOYER_DIR) not in sys.path:
    sys.path.insert(0, str(DEPLOYER_DIR))

import macos_offline_build as offline  # noqa: E402
import patch_asar  # noqa: E402

ANCHOR = "    registerWindowWebContents(win, hubContents);\n"
UTILS = "function open() {\n" + ANCHOR + "}\n"


def build_asar(files: dict[str, bytes]) -> bytes:
    header: dict = {"files": {}}
    blobs: list[bytes] = []
    cursor = 0
    for rel, blob in files.items():
        node = header
        parts = rel.split("/")
        for part in parts[:-1]:
            node = node.setdefault("files", {}).setdefault(part, {"files": {}})
        node["files"][parts[-1]] = {
            "size": len(blob),
            "offset": str(cursor),
            "integrity": patch_asar.integrity_of(blob),
        }
        blobs.append(blob)
        cursor += len(blob)
    json_bytes = json.dumps(header, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    return patch_asar.serialize_pickle_header(json_bytes) + b"".join(blobs)


def app_fixture(base: Path, *, lower: bool = False, modified: bool = False) -> tuple[Path, bytes, bytes]:
    app = base / "Antigravity.app"
    contents = app / ("contents" if lower else "Contents")
    resources = contents / ("resources" if lower else "Resources")
    resources.mkdir(parents=True)
    utils = UTILS + (patch_asar.MARK_V3 if modified else "")
    asar_bytes = build_asar(
        {
            "dist/utils.js": utils.encode("utf-8"),
            "package.json": b'{"version":"2.42.0"}',
        }
    )
    asar_path = resources / "app.asar"
    asar_path.write_bytes(asar_bytes)
    digest = offline.asar_header_sha256(asar_path)
    plist = {
        "CFBundleIdentifier": "com.google.antigravity",
        "ElectronAsarIntegrity": {
            "Resources/app.asar": {"algorithm": "SHA256", "hash": digest},
        },
    }
    plist_bytes = plistlib.dumps(plist, fmt=plistlib.FMT_BINARY)
    (contents / "Info.plist").write_bytes(plist_bytes)
    return app, asar_bytes, plist_bytes


class FakeRunner:
    def __init__(self, on_sign=None, on_call=None) -> None:
        self.calls: list[list[str]] = []
        self.fail_sign = False
        self.fail_verify = False
        self.fail_verify_after_sign = False
        self.on_sign = on_sign
        self.on_call = on_call
        self.signed = False

    def __call__(self, argv):
        call = [str(item) for item in argv]
        self.calls.append(call)
        if self.on_call is not None:
            self.on_call(call)
        if '--force' in call:
            if self.on_sign is not None:
                self.on_sign()
            self.signed = True
            return (1, 'signing rejected by test') if self.fail_sign else (0, '')
        if '--verify' in call:
            if self.fail_verify or (self.fail_verify_after_sign and self.signed):
                return (1, 'signature invalid by test')
            return (0, 'valid')
        return (0, '')


class LayoutTests(unittest.TestCase):
    def test_resolves_every_bundle_level_and_marks_read_only(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            app, _asar, _plist = app_fixture(Path(tmp))
            contents = app / "Contents"
            resources = contents / "Resources"
            for candidate in (app, contents, resources, resources / "app.asar"):
                layout = patch_asar.resolve_install_layout(candidate)
                self.assertTrue(layout.read_only, candidate)
                self.assertEqual(layout.install_dir, contents.resolve())
                self.assertEqual(layout.resources_dir, resources.resolve())
                self.assertEqual(layout.asar_path, (resources / "app.asar").resolve())

    def test_resolves_lowercase_directories(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            app, _asar, _plist = app_fixture(Path(tmp), lower=True)
            layout = patch_asar.resolve_install_layout(app)
            self.assertTrue(layout.read_only)
            self.assertEqual(layout.resources_dir.name.lower(), "resources")
            self.assertTrue(layout.asar_path.exists())

    @unittest.skipIf(sys.platform == "darwin", "macOS disables regular install writes")
    def test_windows_style_install_stays_writable(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            install = Path(tmp) / "antigravity"
            resources = install / "resources"
            resources.mkdir(parents=True)
            (resources / "app.asar").write_bytes(build_asar({"dist/utils.js": UTILS.encode()}))
            layout = patch_asar.resolve_install_layout(install)
            self.assertFalse(layout.read_only)
            self.assertEqual(layout.install_dir, install.resolve())

    @unittest.skipUnless(sys.platform == "darwin", "macOS-only regular write policy")
    def test_macos_regular_install_is_always_read_only(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            install = Path(tmp) / "antigravity"
            resources = install / "resources"
            resources.mkdir(parents=True)
            (resources / "app.asar").write_bytes(build_asar({"dist/utils.js": UTILS.encode()}))
            layout = patch_asar.resolve_install_layout(install)
            self.assertTrue(layout.read_only)
            self.assertIsNone(layout.app_bundle)

    def test_symlinked_resources_into_app_are_read_only(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            app, _asar, _plist = app_fixture(Path(tmp))
            fake = Path(tmp) / "fake-install"
            fake.mkdir()
            try:
                os.symlink(app / "Contents" / "Resources", fake / "Resources", target_is_directory=True)
            except (OSError, NotImplementedError):
                self.skipTest("symbolic links are not permitted for this user")
            layout = patch_asar.resolve_install_layout(fake)
            self.assertTrue(layout.read_only)
            self.assertIsNotNone(layout.app_bundle)


class RefusalTests(unittest.TestCase):
    def test_apply_restore_and_sync_leave_bundle_byte_identical(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            app, asar_bytes, plist_bytes = app_fixture(Path(tmp))
            home = Path(tmp) / "home"
            deployer = patch_asar.AstraDeployer(app, home)
            for action in (lambda: deployer.apply(force=True, strip_legacy=True), deployer.restore):
                with self.assertRaises(SystemExit) as caught:
                    with contextlib.redirect_stdout(io.StringIO()):
                        action()
                message = str(caught.exception)
                self.assertIn("BLOCKED", message)
                self.assertIn("已阻止", message)
            resources = app / "Contents" / "Resources"
            self.assertEqual((resources / "app.asar").read_bytes(), asar_bytes)
            self.assertEqual((app / "Contents" / "Info.plist").read_bytes(), plist_bytes)
            self.assertEqual(sorted(item.name for item in resources.iterdir()), ["app.asar"])
            self.assertFalse((home / "patch.lock").exists())

    def test_check_reports_read_only_mode(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            app, _asar, _plist = app_fixture(Path(tmp))
            deployer = patch_asar.AstraDeployer(app, Path(tmp) / "home")
            output = io.StringIO()
            with contextlib.redirect_stdout(output):
                self.assertEqual(deployer.check(), 0)
            self.assertIn("read-only", output.getvalue())

    def test_apply_refuses_linked_resources_into_app(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            app, asar_bytes, plist_bytes = app_fixture(Path(tmp))
            fake = Path(tmp) / "fake-install"
            fake.mkdir()
            try:
                os.symlink(app / "Contents" / "Resources", fake / "Resources", target_is_directory=True)
            except (OSError, NotImplementedError):
                self.skipTest("symbolic links are not permitted for this user")
            deployer = patch_asar.AstraDeployer(fake, Path(tmp) / "home")
            with self.assertRaises(SystemExit) as caught:
                with contextlib.redirect_stdout(io.StringIO()):
                    deployer.apply(force=True, strip_legacy=True)
            self.assertIn("BLOCKED", str(caught.exception))
            resources = app / "Contents" / "Resources"
            self.assertEqual((resources / "app.asar").read_bytes(), asar_bytes)
            self.assertEqual((app / "Contents" / "Info.plist").read_bytes(), plist_bytes)
            self.assertEqual(sorted(item.name for item in resources.iterdir()), ["app.asar"])


class OfflineBuildTests(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.root = Path(self._tmp.name)
        self.home = self.root / "home"
        self.home.mkdir()
        self.codesign = self.root / "codesign"
        self.codesign.write_text("stub")

    def tearDown(self) -> None:
        self._tmp.cleanup()

    def options(self, source: Path, dest: Path | None = None, **kwargs) -> offline.BuildOptions:
        return offline.BuildOptions(
            source=source,
            dest=dest or (self.home / "Applications" / "Ad Astra Antigravity.app"),
            codesign=str(self.codesign),
            home_dir=self.home,
            **kwargs,
        )

    def test_builds_patches_updates_plist_and_signs_copy(self) -> None:
        app, source_asar_bytes, source_plist_bytes = app_fixture(self.root)
        runner = FakeRunner()
        result = offline.build_offline_copy(self.options(app), runner)
        self.assertTrue(result["ok"])
        dest = Path(result["dest"])
        self.assertTrue(dest.is_dir())
        self.assertEqual((app / "Contents" / "Resources" / "app.asar").read_bytes(), source_asar_bytes)
        self.assertEqual((app / "Contents" / "Info.plist").read_bytes(), source_plist_bytes)

        dest_asar = dest / "Contents" / "Resources" / "app.asar"
        patched = dest_asar.read_bytes()
        self.assertNotEqual(patched, source_asar_bytes)
        self.assertIn(patch_asar.MARK_V3.encode(), patched)
        self.assertEqual(patch_asar.verify_asar(dest_asar, dest_asar.parent), [])
        with open(dest / "Contents" / "Info.plist", "rb") as fh:
            plist = plistlib.load(fh)
        declared = plist["ElectronAsarIntegrity"]["Resources/app.asar"]["hash"]
        self.assertEqual(declared, offline.asar_header_sha256(dest_asar))
        self.assertEqual(declared, result["integrityHash"])
        self.assertEqual(sorted(item.name for item in dest_asar.parent.iterdir()), ["app.asar"])
        self.assertEqual(
            [p.name for p in dest.parent.iterdir() if p.name.startswith(".ad-astra-offline-")],
            [],
        )

        verify_source = [str(c) for c in runner.calls[0]]
        self.assertEqual(verify_source[1:4], ["--verify", "--deep", "--strict"])

        sign_calls = [c for c in runner.calls if "--force" in c]
        self.assertEqual(len(sign_calls), 1)
        sign = sign_calls[0]
        self.assertEqual(sign[1:4], ["--force", "--sign", "-"])
        self.assertEqual(sign[4], "--preserve-metadata=entitlements,flags,runtime")
        # The official designated requirement must never be carried over: the
        # new identity cannot satisfy it.
        self.assertNotIn("requirements", sign[4])

        # Source verify, sign and staged verify: three codesign calls, and the
        # copy is verified before the delivery rename.
        self.assertEqual(len(runner.calls), 3)
        verify_dest = runner.calls[-1]
        self.assertEqual(verify_dest[1:4], ["--verify", "--deep", "--strict"])
        self.assertIn(".ad-astra-offline-", str(Path(verify_dest[-1])))
        self.assertEqual(Path(verify_dest[-1]).name, dest.name)
        self.assertFalse(os.path.lexists(verify_dest[-1]))

    def test_dry_run_creates_no_destination(self) -> None:
        app, _asar, _plist = app_fixture(self.root)
        result = offline.build_offline_copy(self.options(app, dry_run=True), FakeRunner())
        self.assertTrue(result["dryRun"])
        self.assertFalse(Path(result["dest"]).exists())

    def test_rejects_existing_destination(self) -> None:
        app, _asar, _plist = app_fixture(self.root)
        dest = self.home / "Existing.app"
        dest.mkdir()
        with self.assertRaises(offline.OfflineBuildError):
            offline.build_offline_copy(self.options(app, dest), FakeRunner())

    def test_rejects_destination_outside_home(self) -> None:
        app, _asar, _plist = app_fixture(self.root)
        outside = self.root / "outside" / "Copy.app"
        with self.assertRaises(offline.OfflineBuildError) as caught:
            offline.build_offline_copy(self.options(app, outside), FakeRunner())
        self.assertIn("home directory", str(caught.exception))

    def test_rejects_non_app_source(self) -> None:
        plain = self.root / "plain"
        plain.mkdir()
        with self.assertRaises(offline.OfflineBuildError):
            offline.build_offline_copy(self.options(plain), FakeRunner())

    def test_rejects_plist_hash_mismatch(self) -> None:
        app, _asar, _plist = app_fixture(self.root)
        plist_path = app / "Contents" / "Info.plist"
        data = plistlib.loads(plist_path.read_bytes())
        data["ElectronAsarIntegrity"]["Resources/app.asar"]["hash"] = "0" * 64
        plist_path.write_bytes(plistlib.dumps(data, fmt=plistlib.FMT_BINARY))
        with self.assertRaises(offline.OfflineBuildError) as caught:
            offline.build_offline_copy(self.options(app), FakeRunner())
        self.assertIn("does not match", str(caught.exception))

    def test_rejects_missing_integrity_entry(self) -> None:
        app, _asar, _plist = app_fixture(self.root)
        plist_path = app / "Contents" / "Info.plist"
        plist_path.write_bytes(plistlib.dumps({"CFBundleIdentifier": "x"}, fmt=plistlib.FMT_BINARY))
        with self.assertRaises(offline.OfflineBuildError) as caught:
            offline.build_offline_copy(self.options(app), FakeRunner())
        self.assertIn("ElectronAsarIntegrity", str(caught.exception))

    def test_rejects_already_modified_source(self) -> None:
        app, _asar, _plist = app_fixture(self.root, modified=True)
        runner = FakeRunner()
        with self.assertRaises(offline.OfflineBuildError) as caught:
            offline.build_offline_copy(self.options(app), runner)
        self.assertIn("already modified", str(caught.exception))
        self.assertFalse((self.home / "Applications" / "Ad Astra Antigravity.app").exists())

    def test_rejects_bad_source_signature(self) -> None:
        app, _asar, _plist = app_fixture(self.root)
        runner = FakeRunner()
        runner.fail_verify = True
        with self.assertRaises(offline.OfflineBuildError) as caught:
            offline.build_offline_copy(self.options(app), runner)
        self.assertIn("signature", str(caught.exception).lower())
        self.assertFalse((self.home / "Applications" / "Ad Astra Antigravity.app").exists())

    def test_failed_signing_delivers_nothing_and_keeps_staging_private(self) -> None:
        app, _asar, _plist = app_fixture(self.root)
        dest = self.home / "Applications" / "Ad Astra Antigravity.app"
        runner = FakeRunner()
        runner.fail_sign = True
        with self.assertRaises(offline.OfflineBuildError) as caught:
            offline.build_offline_copy(self.options(app), runner)
        self.assertIn("codesign", str(caught.exception))
        self.assertFalse(os.path.lexists(dest))
        self.assertEqual(
            [p.name for p in dest.parent.iterdir() if p.name.startswith(".ad-astra-offline-")],
            [],
        )
        self.assertEqual([c for c in runner.calls if "--verify" in c], [runner.calls[0]])

    def test_signing_metadata_keeps_security_and_drops_official_requirements(self) -> None:
        sign, verify = offline._signing_commands(self.options(self.root), self.home / "Copy.app")
        self.assertEqual(sign[1:4], ["--force", "--sign", "-"])
        self.assertEqual(sign[4], f"--preserve-metadata={offline.PRESERVED_SIGNING_METADATA}")
        self.assertNotIn("requirements", offline.PRESERVED_SIGNING_METADATA)
        for kept in ("entitlements", "flags", "runtime"):
            self.assertIn(kept, offline.PRESERVED_SIGNING_METADATA)
        self.assertEqual(verify[1:4], ["--verify", "--deep", "--strict"])
        self.assertIn("--strict", verify)

        custom = offline._signing_commands(
            self.options(self.root, identity="Developer ID Application: Example"), self.home / "Copy.app"
        )[0]
        self.assertEqual(custom[3], "Developer ID Application: Example")
        self.assertNotIn("requirements", custom[4])

    def test_verifies_in_staging_then_delivers_last(self) -> None:
        app, _asar, _plist = app_fixture(self.root)
        dest = self.home / "Applications" / "Ad Astra Antigravity.app"
        events: list[str] = []

        def on_call(call: list[str]) -> None:
            kind = "sign" if "--force" in call else "verify"
            events.append(kind + (":present" if os.path.lexists(dest) else ":absent"))

        runner = FakeRunner(on_call=on_call)
        offline.build_offline_copy(self.options(app, dest), runner)
        # Source verify, sign and the staged verify all run before the
        # exclusive rename creates the destination.
        self.assertEqual(events, ["verify:absent", "sign:absent", "verify:absent"])
        self.assertTrue(dest.is_dir())
        staged = Path(runner.calls[-1][-1])
        self.assertIn(".ad-astra-offline-", str(staged))
        self.assertFalse(os.path.lexists(staged), "own staging must be cleaned after delivery")

    def test_verification_failure_delivers_nothing_and_keeps_destination(self) -> None:
        app, _asar, _plist = app_fixture(self.root)
        dest = self.home / "Applications" / "Ad Astra Antigravity.app"
        dest.parent.mkdir(parents=True, exist_ok=True)
        sentinel = dest / "foreign.txt"

        def on_sign() -> None:
            if not dest.exists():
                dest.mkdir()
                sentinel.write_text("foreign", encoding="utf-8")

        runner = FakeRunner(on_sign=on_sign)
        runner.fail_verify_after_sign = True
        with mock.patch.object(offline.shutil, "rmtree", wraps=shutil.rmtree) as spy:
            with self.assertRaises(offline.OfflineBuildError) as caught:
                offline.build_offline_copy(self.options(app, dest), runner)
        self.assertIn("strict verification", str(caught.exception).lower())
        self.assertEqual(sentinel.read_text(encoding="utf-8"), "foreign")
        self.assertEqual(sorted(item.name for item in dest.iterdir()), ["foreign.txt"])
        # Cleanup must only ever target this process's staging directory.
        for call in spy.call_args_list:
            self.assertNotEqual(Path(call.args[0]).resolve(), dest.resolve())
        self.assertEqual(
            [p.name for p in dest.parent.iterdir() if p.name.startswith(".ad-astra-offline-")],
            [],
        )

    def test_concurrent_destination_is_never_deleted(self) -> None:
        app, _asar, _plist = app_fixture(self.root)
        dest = self.home / "Applications" / "Ad Astra Antigravity.app"
        dest.parent.mkdir(parents=True, exist_ok=True)
        sentinel = dest / "foreign.txt"
        created = {"done": False}

        def on_sign() -> None:
            if created["done"]:
                return
            dest.mkdir()
            sentinel.write_text("foreign", encoding="utf-8")
            created["done"] = True

        with self.assertRaises(offline.OfflineBuildError) as caught:
            offline.build_offline_copy(self.options(app), FakeRunner(on_sign=on_sign))
        self.assertIn("appeared", str(caught.exception).lower())
        self.assertEqual(sentinel.read_text(encoding="utf-8"), "foreign")
        self.assertEqual(sorted(item.name for item in dest.iterdir()), ["foreign.txt"])
        staging = [p.name for p in dest.parent.iterdir() if p.name.startswith(".ad-astra-offline-")]
        self.assertEqual(staging, [])

    def test_copy_failure_only_cleans_its_own_staging_directory(self) -> None:
        app, _asar, _plist = app_fixture(self.root)
        dest = self.home / "Applications" / "Foreign.app"
        dest.mkdir(parents=True)
        sentinel = dest / "keep.txt"
        sentinel.write_text("keep", encoding="utf-8")
        with mock.patch.object(offline.shutil, "copytree", side_effect=OSError("copy failed")):
            with self.assertRaises(offline.OfflineBuildError) as caught:
                offline._stage_copy(app, dest)
        self.assertIn("Failed to copy", str(caught.exception))
        self.assertEqual(sentinel.read_text(encoding="utf-8"), "keep")
        staging = [p.name for p in dest.parent.iterdir() if p.name.startswith(".ad-astra-offline-")]
        self.assertEqual(staging, [])

    def test_rejects_destination_nested_inside_existing_app(self) -> None:
        app, _asar, _plist = app_fixture(self.root)
        outer = self.home / "Applications" / "Outer.app"
        target = outer / "Contents" / "Resources" / "Nested.app"
        target.parent.mkdir(parents=True)
        with self.assertRaises(offline.OfflineBuildError) as caught:
            offline.build_offline_copy(self.options(app, target), FakeRunner())
        self.assertIn("existing .app", str(caught.exception))
        self.assertFalse(target.exists())

    def test_rejects_symlinked_write_targets(self) -> None:
        app, _asar, _plist = app_fixture(self.root)
        external = self.root / "external"
        external.mkdir()
        original = app / "Contents" / "Resources" / "app.asar"
        moved = external / "app.asar"
        shutil.move(str(original), moved)
        try:
            os.symlink(moved, original)
        except (OSError, NotImplementedError):
            self.skipTest("symbolic links are not permitted for this user")
        with self.assertRaises(offline.OfflineBuildError) as caught:
            offline.build_offline_copy(self.options(app), FakeRunner())
        self.assertIn("symbolic link", str(caught.exception))
        self.assertTrue(moved.exists())
        self.assertFalse((self.home / "Applications" / "Ad Astra Antigravity.app").exists())

    def test_preserves_internal_framework_symlinks(self) -> None:
        app, _asar, _plist = app_fixture(self.root)
        framework = app / "Contents" / "Frameworks" / "Test.framework" / "Versions"
        (framework / "A").mkdir(parents=True)
        (framework / "A" / "Test").write_text("binary", encoding="utf-8")
        try:
            os.symlink("A", framework / "Current", target_is_directory=True)
        except (OSError, NotImplementedError):
            self.skipTest("symbolic links are not permitted for this user")
        result = offline.build_offline_copy(self.options(app), FakeRunner())
        delivered = Path(result["dest"]) / "Contents" / "Frameworks" / "Test.framework" / "Versions" / "Current"
        self.assertTrue(delivered.is_symlink())
        self.assertEqual(os.readlink(delivered), "A")


class SyncAssetsTests(unittest.TestCase):
    def test_sync_assets_installs_overlay_and_deploy_json(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            dist = root / "dist"
            dist.mkdir()
            overlay_js = dist / "overlay.js"
            overlay_css = dist / "overlay.css"
            main_js = root / "ad-astra-main.js"
            overlay_js.write_text("// js", encoding="utf-8")
            overlay_css.write_text("/* css */", encoding="utf-8")
            main_js.write_text("// main", encoding="utf-8")
            (root / "package.json").write_text(json.dumps({"version": "1.3.1-beta.3"}), encoding="utf-8")
            home = root / "home"
            with mock.patch.object(patch_asar, "REPO_ROOT", root), \
                 mock.patch.object(patch_asar, "OVERLAY_DIST_DIR", dist), \
                 mock.patch.object(patch_asar, "OVERLAY_JS_SRC", overlay_js), \
                 mock.patch.object(patch_asar, "OVERLAY_CSS_SRC", overlay_css), \
                 mock.patch.object(patch_asar, "MAIN_JS_SRC", main_js):
                deployer = patch_asar.AstraDeployer(root / "install", home)
                deployer.sync_assets_and_deploy()
            self.assertEqual((home / "assets" / "overlay.js").read_text(encoding="utf-8"), "// js")
            self.assertEqual((home / "assets" / "overlay.css").read_text(encoding="utf-8"), "/* css */")
            self.assertEqual((home / "ad-astra-main.js").read_text(encoding="utf-8"), "// main")
            deploy = json.loads((home / "deploy.json").read_text(encoding="utf-8"))
            self.assertEqual(deploy["version"], "1.3.1.3")
            self.assertTrue(deploy["mainJsSynced"])
            self.assertEqual(deploy["fallbackAssetsDir"], str(home / "assets"))


if __name__ == "__main__":
    unittest.main()
