#!/usr/bin/env python3
"""Isolated tests for release_sync workspace filtering and manifest signing.

Run with:
  python -m unittest packages/deployer/test_release_sync.py -v

These tests never push, bump versions, write an install directory, or use the
real signing key. Signing tests generate an ephemeral Ed25519 key in a temp dir.
"""

from __future__ import annotations

import base64
import importlib.util
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

DEPLOYER_DIR = Path(__file__).resolve().parent
REPO_ROOT = DEPLOYER_DIR.parent.parent
MODULE_PATH = DEPLOYER_DIR / "release_sync.py"
SIGNER_SCRIPT = REPO_ROOT / "scripts" / "sign-manifest.mjs"


def load_release_sync():
    spec = importlib.util.spec_from_file_location("release_sync_under_test", MODULE_PATH)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load {MODULE_PATH}")
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


release_sync = load_release_sync()


class WorkspaceFilterTests(unittest.TestCase):
    def test_push_requires_build_before_version_change(self):
        from unittest.mock import patch
        with patch.object(sys, "argv", ["release_sync.py", "--push"]), patch.object(release_sync, "apply_version") as stamp:
            with self.assertRaisesRegex(SystemExit, "requires --build"):
                release_sync.main()
            stamp.assert_not_called()

    @unittest.skipUnless(shutil.which("git"), "Git is unavailable")
    def test_nested_gitignore(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            subprocess.run(["git", "init", "-q"], cwd=root, check=True)
            docs = root / "docs"
            docs.mkdir()
            (docs / ".gitignore").write_text("private.md\n")
            (docs / "private.md").write_text("local")
            (docs / "public.md").write_text("public")
            paths = {name for name, _, _ in release_sync.collect_workspace_files(root)}
            self.assertIn("docs/public.md", paths)
            self.assertNotIn("docs/private.md", paths)

    def test_allowed_source_and_document_paths(self):
        allowed = [
            ".gitignore",
            "AGENTS.md",
            "LICENSE",
            "README.md",
            "README.en.md",
            "agy-market.json",
            "package.json",
            "tsconfig.base.json",
            "REFACTOR_PROMPT.md",
            "docs/ACCEPTANCE_CHECKLIST.md",
            "docs/DESIGN_SYSTEM.md",
            "packages/mcp-studio/server/updater.ts",
            "packages/deployer/release_sync.py",
            "scripts/check-update.mjs",
            "scripts/sign-manifest.mjs",
            "ad-astra-xhs/cards.html",
            "ad-astra-design-kit/ad-astra-design-kit-v1.0.5.zip",
            "ad-astra-shotcraft/out/qa/audio-stats.txt",
            "legacy_reference/README.md",
            ".stitch/DESIGN.md",
            "packages/MCP-STUDIO/Server/Updater.TS",
        ]
        for rel_path in allowed:
            with self.subTest(rel_path=rel_path):
                self.assertTrue(release_sync.should_publish_path(Path(rel_path)))

    def test_sensitive_paths_and_extensions_are_rejected_case_insensitively(self):
        denied = [
            # Local handoff and private config, including nested/case variants.
            ".gemini-handoff/gem-1/task.md",
            ".GEMINI-HANDOFF/gem-1/task.md",
            "packages/.GEMINI-HANDOFF/task.md",
            "packages/Sub/.Gemini-Handoff/task.md",
            ".gemini/config.json",
            ".npmrc",
            ".env",
            ".env.local",
            "docs/.Env.Production",
            "docs/PRIVATE.PEM",
            "docs/private.pem",
            "docs/sub/Secret.Key",
            "docs/Credentials.JSON",
            "packages/mcp-studio/Credentials.JSON",
            "docs/config.env",
            "docs/sub/.envrc",
            "docs/secrets/PRIVATE.PEM",
            "docs/SECRETS/notes.md",
            "docs/.ssh/id_ed25519",
            "docs/id_ed25519",
            "docs/ID_RSA",
            "docs/server.p12",
            "docs/server.PFX",
            # Build output, dependency trees, archives and media.
            ".git/config",
            "node_modules/pkg/index.js",
            "packages/host-overlay/dist/overlay.js",
            "packages/host-overlay/Dist/overlay.js",
            "packages/deployer/__pycache__/release_sync.cpython-313.pyc",
            "packages/deployer/__PyCache__/release_sync.cpython-313.pyc",
            "release/ad-astra-manifest.json",
            "ad-astra-pv/secret.md",
            "trajectory-exports/run.json",
            "package-lock.json",
            "docs/DEBUG.LOG",
            "docs/tsconfig.TSBUILDINFO",
            "2026-12-04 13-54-42.mkv",
            "docs/demo.MP4",
            "docs/Thumbs.db",
            "docs/.DS_STORE",
            "unknown-root/file.md",
            "docs/secrets.json",
            "docs/SECRETS.JSON",
            "C:/Windows/win.ini",
        ]
        for rel_path in denied:
            with self.subTest(rel_path=rel_path):
                self.assertFalse(release_sync.should_publish_path(Path(rel_path)))

    def test_directory_filter_is_case_insensitive(self):
        self.assertTrue(release_sync.should_publish_dir(Path("docs")))
        self.assertTrue(release_sync.should_publish_dir(Path("Docs/Nested")))
        self.assertFalse(release_sync.should_publish_dir(Path(".GEMINI-HANDOFF")))
        self.assertFalse(release_sync.should_publish_dir(Path("packages/.GEMINI-HANDOFF")))
        self.assertFalse(release_sync.should_publish_dir(Path("packages/Node_Modules/x")))
        self.assertFalse(release_sync.should_publish_dir(Path("packages/src/Dist")))
        self.assertFalse(release_sync.should_publish_dir(Path("unknown-root")))

    def test_collect_workspace_files_applies_allowlist_and_skips_symlinks(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)

            def write(rel_path: str, data: bytes = b"x") -> None:
                target = root / rel_path
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(data)

            write("README.md", b"readme")
            write("docs/guide.md", b"guide")
            write("packages/app/src/index.ts", b"source")
            write("scripts/check-update.mjs", b"check")
            write(".gemini-handoff/session/task.md", b"local")
            write("packages/.GEMINI-HANDOFF/session/task.md", b"nested-local")
            write("packages/app/dist/bundle.js", b"build")
            write("packages/app/node_modules/dep/index.js", b"dependency")
            write("release/ad-astra-manifest.json", b"manifest")
            write("docs/PRIVATE.PEM", b"secret")
            write("docs/Credentials.JSON", b"credentials")
            write("package-lock.json", b"lock")

            symlink_supported = True
            try:
                os.symlink(root / "README.md", root / "docs" / "linked.md")
                outside = root / "outside"
                outside.mkdir()
                (outside / "leak.md").write_bytes(b"outside")
                os.symlink(outside, root / "packages" / "linked-dir", target_is_directory=True)
            except (OSError, NotImplementedError):
                symlink_supported = False

            files = release_sync.collect_workspace_files(root)
            published = {rel_path for rel_path, _, _ in files}
            expected = {
                "README.md",
                "docs/guide.md",
                "packages/app/src/index.ts",
                "scripts/check-update.mjs",
            }
            self.assertEqual(published, expected)
            if symlink_supported:
                self.assertNotIn("docs/linked.md", published)
                self.assertNotIn("packages/linked-dir/leak.md", published)

            for rel_path, data, blob_sha in files:
                self.assertEqual(blob_sha, release_sync.git_blob_sha(data), rel_path)

    def test_remote_tree_payload_preserves_existing_files(self):
        entries = [{"path": "README.md", "mode": "100644", "type": "blob", "sha": "a" * 40}]
        payload = release_sync.build_tree_payload("b" * 40, entries)
        self.assertEqual(payload["base_tree"], "b" * 40)
        self.assertEqual(payload["tree"], entries)

    def test_absolute_and_parent_escape_paths_are_rejected(self):
        self.assertFalse(release_sync.should_publish_path(Path("../README.md")))
        self.assertFalse(release_sync.should_publish_path(Path("docs/../../.env")))
        self.assertFalse(release_sync.should_publish_path(Path("C:/secret.txt")))


class ManifestSigningTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if shutil.which("node") is None:
            raise unittest.SkipTest("Node.js is required for manifest signing tests")
        if not SIGNER_SCRIPT.is_file():
            raise unittest.SkipTest(f"Missing signer script: {SIGNER_SCRIPT}")

    def _run_node(self, args: list[str], cwd: Path = REPO_ROOT) -> subprocess.CompletedProcess:
        return subprocess.run(
            ["node", *args],
            cwd=str(cwd),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=120,
        )

    def _make_key(self, directory: Path, stem: str) -> tuple[Path, Path, str]:
        private_key = directory / f"{stem}-private.pem"
        public_key = directory / f"{stem}-public.pem"
        script = """
const crypto = require('node:crypto');
const fs = require('node:fs');
const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
fs.writeFileSync(process.argv[1], privateKey.export({ type: 'pkcs8', format: 'pem' }));
fs.writeFileSync(process.argv[2], publicKey.export({ type: 'spki', format: 'pem' }));
process.stdout.write(publicKey.export({ type: 'spki', format: 'der' }).toString('base64'));
"""
        result = self._run_node(["-e", script, str(private_key), str(public_key)])
        self.assertEqual(result.returncode, 0, result.stderr)
        return private_key, public_key, result.stdout.strip()

    def _write_manifest(self, path: Path) -> dict:
        manifest = {
            "schemaVersion": 1,
            "version": "9.9.9.9",
            "generatedAt": "2026-12-18T00:00:00Z",
            "bundleName": "ad-astra-runtime-v9.9.9.9.json.gz",
            "bundleSha256": "a" * 64,
            "bundleSize": 1234,
            "mandatory": False,
            "files": {"overlay/overlay.js": "b" * 64},
            "studioName": "ad-astra-studio.tar.gz",
            "studioSha256": "c" * 64,
            "studioSize": 5678,
        }
        path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        return manifest

    def _assert_signature_valid(self, manifest_path: Path, public_key: Path) -> None:
        script = """
const crypto = require('node:crypto');
const fs = require('node:fs');
const manifest = JSON.parse(fs.readFileSync(process.argv[1], 'utf8'));
const { signature, ...unsigned } = manifest;
const key = crypto.createPublicKey(fs.readFileSync(process.argv[2], 'utf8'));
const ok = crypto.verify(null, Buffer.from(JSON.stringify(unsigned), 'utf8'), key,
  Buffer.from(String(signature), 'base64'));
process.stdout.write(ok ? 'true' : 'false');
"""
        result = self._run_node(["-e", script, str(manifest_path), str(public_key)])
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, "true")

    def test_signs_final_manifest_matches_pinned_key_contract(self):
        with tempfile.TemporaryDirectory() as temp:
            directory = Path(temp)
            private_key, public_key, spki = self._make_key(directory, "primary")
            manifest_path = directory / "ad-astra-manifest.json"
            original = self._write_manifest(manifest_path)
            original_order = list(original.keys())

            result = self._run_node(
                [
                    str(SIGNER_SCRIPT),
                    "--manifest",
                    str(manifest_path),
                    "--key",
                    str(private_key),
                    "--expect-spki",
                    spki,
                ]
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertNotIn("PRIVATE KEY", result.stdout + result.stderr)

            signed = json.loads(manifest_path.read_text(encoding="utf-8"))
            self.assertEqual(list(signed.keys())[:-1], original_order)
            self.assertEqual(list(signed.keys())[-1], "signature")
            signature = signed["signature"]
            self.assertEqual(len(signature), 88)
            self.assertEqual(base64.b64decode(signature).__len__(), 64)
            self._assert_signature_valid(manifest_path, public_key)

            verify = self._run_node(
                [
                    str(SIGNER_SCRIPT),
                    "--manifest",
                    str(manifest_path),
                    "--verify",
                    "--public-spki",
                    spki,
                ]
            )
            self.assertEqual(verify.returncode, 0, verify.stderr)
            self.assertIn("verified", verify.stdout)

    def test_tampered_manifest_is_rejected(self):
        with tempfile.TemporaryDirectory() as temp:
            directory = Path(temp)
            private_key, public_key, spki = self._make_key(directory, "primary")
            manifest_path = directory / "ad-astra-manifest.json"
            self._write_manifest(manifest_path)
            sign = self._run_node(
                [
                    str(SIGNER_SCRIPT),
                    "--manifest",
                    str(manifest_path),
                    "--key",
                    str(private_key),
                    "--expect-spki",
                    spki,
                ]
            )
            self.assertEqual(sign.returncode, 0, sign.stderr)

            tampered = json.loads(manifest_path.read_text(encoding="utf-8"))
            tampered["version"] = "9.9.9.10"
            manifest_path.write_text(json.dumps(tampered, indent=2) + "\n", encoding="utf-8")
            verify = self._run_node(
                [
                    str(SIGNER_SCRIPT),
                    "--manifest",
                    str(manifest_path),
                    "--verify",
                    "--public-spki",
                    spki,
                ]
            )
            self.assertNotEqual(verify.returncode, 0)
            self.assertIn("does not match", verify.stderr)

    def test_wrong_key_is_refused_without_touching_manifest(self):
        with tempfile.TemporaryDirectory() as temp:
            directory = Path(temp)
            private_a, _, spki_a = self._make_key(directory, "primary")
            private_b, _, _ = self._make_key(directory, "other")
            manifest_path = directory / "ad-astra-manifest.json"
            self._write_manifest(manifest_path)
            before = manifest_path.read_bytes()

            result = self._run_node(
                [
                    str(SIGNER_SCRIPT),
                    "--manifest",
                    str(manifest_path),
                    "--key",
                    str(private_b),
                    "--expect-spki",
                    spki_a,
                ]
            )
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("pinned Studio release public key", result.stderr)
            self.assertEqual(manifest_path.read_bytes(), before)
            self.assertNotIn("PRIVATE KEY", result.stdout + result.stderr)
            self.assertTrue(private_a.is_file())

    def test_signer_defaults_to_studio_pinned_public_key(self):
        with tempfile.TemporaryDirectory() as temp:
            directory = Path(temp)
            private_key, _, _ = self._make_key(directory, "unpinned")
            result = self._run_node([str(SIGNER_SCRIPT), "--check-key", "--key", str(private_key)])
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("pinned Studio release public key", result.stderr)

    def test_studio_pinned_key_source_is_canonical_ed25519_spki(self):
        spki = release_sync.read_pinned_release_public_key()
        der = base64.b64decode(spki)
        self.assertEqual(len(der), 44)
        self.assertEqual(der[:12], bytes.fromhex("302a300506032b6570032100"))
        self.assertEqual(base64.b64encode(der).decode("ascii"), spki)

    def test_python_wrapper_signs_and_verifies_with_isolated_key(self):
        with tempfile.TemporaryDirectory() as temp:
            directory = Path(temp)
            private_key, _, spki = self._make_key(directory, "primary")
            manifest_path = directory / "ad-astra-manifest.json"
            self._write_manifest(manifest_path)

            original_reader = release_sync.read_pinned_release_public_key
            previous_env = os.environ.get(release_sync.SIGNING_KEY_ENV)
            release_sync.read_pinned_release_public_key = lambda: spki
            os.environ[release_sync.SIGNING_KEY_ENV] = str(private_key)
            try:
                self.assertTrue(release_sync.sign_release_manifest(manifest_path, required=True))
            finally:
                release_sync.read_pinned_release_public_key = original_reader
                if previous_env is None:
                    os.environ.pop(release_sync.SIGNING_KEY_ENV, None)
                else:
                    os.environ[release_sync.SIGNING_KEY_ENV] = previous_env

            signed = json.loads(manifest_path.read_text(encoding="utf-8"))
            self.assertEqual(list(signed.keys())[-1], "signature")

    def test_missing_key_stops_required_signing(self):
        with tempfile.TemporaryDirectory() as temp:
            directory = Path(temp)
            manifest_path = directory / "ad-astra-manifest.json"
            self._write_manifest(manifest_path)
            missing = directory / "missing-private.pem"

            previous_env = os.environ.get(release_sync.SIGNING_KEY_ENV)
            os.environ[release_sync.SIGNING_KEY_ENV] = str(missing)
            try:
                with self.assertRaises(SystemExit):
                    release_sync.sign_release_manifest(manifest_path, required=True)
                self.assertFalse(release_sync.sign_release_manifest(manifest_path, required=False))
            finally:
                if previous_env is None:
                    os.environ.pop(release_sync.SIGNING_KEY_ENV, None)
                else:
                    os.environ[release_sync.SIGNING_KEY_ENV] = previous_env


if __name__ == "__main__":
    unittest.main(verbosity=2)