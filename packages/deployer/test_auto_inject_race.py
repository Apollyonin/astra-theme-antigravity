#!/usr/bin/env python3
"""Regression: the staged ASAR swap must win a Windows quick-restart window.

Every scenario runs against temporary copies of the real installed archive, so
the live Antigravity installation is never touched:

  1. Releasing app.asar for 550 ms (a fast close+reopen) must be patched by the
     Studio swap worker inside that window, and the swap must record state.
  2. Starting Studio on an already-mounted install must report ``patched`` and
     must not stage a redundant patch for the same version.
  3. The Python deployer must build the exact same patched archive as the
     Studio path (byte-identical mount).

Run with:
  python -m unittest packages/deployer/test_auto_inject_race.py -v
"""

from __future__ import annotations

import hashlib
import json
import os
import queue
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
SERVER_MJS = REPO_ROOT / "packages" / "mcp-studio" / "dist" / "server.mjs"
PATCH_ASAR = REPO_ROOT / "packages" / "deployer" / "patch_asar.py"
MAIN_JS_SRC = REPO_ROOT / "packages" / "deployer" / "ad-astra-main.js"
NODE = shutil.which("node")

MOUNT_MARKER = b"ad-astra-overlay-v3"


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(1048576), b""):
            digest.update(chunk)
    return digest.hexdigest()


def live_paths() -> tuple[Path, Path]:
    home = Path.home() / ".gemini" / "antigravity" / "ad-astra"
    local = Path(os.environ.get("LOCALAPPDATA") or (Path.home() / "AppData" / "Local"))
    return home, local / "Programs" / "antigravity"


def wait_until(predicate, timeout_s: float, interval: float = 0.05) -> bool:
    deadline = time.monotonic() + timeout_s
    while time.monotonic() < deadline:
        if predicate():
            return True
        time.sleep(interval)
    return False


class QuickRestartRegression(unittest.TestCase):
    maxDiff = None

    @classmethod
    def setUpClass(cls) -> None:
        if not NODE:
            raise unittest.SkipTest("node executable not found on PATH")
        if not SERVER_MJS.exists():
            raise unittest.SkipTest("missing packages/mcp-studio/dist/server.mjs (run `npm run build:studio`)")
        home, install = live_paths()
        state_file = home / "state.json"
        if not state_file.exists():
            raise unittest.SkipTest("live Ad Astra state.json not found")
        state = json.loads(state_file.read_text(encoding="utf-8"))
        baseline = Path(str(state.get("baseline_path") or ""))
        if not baseline.exists():
            raise unittest.SkipTest("no archived official baseline to copy")
        cls.state = state
        cls.live_home = home
        cls.live_install = install
        cls.baseline = baseline
        cls.workspace = Path(tempfile.mkdtemp(prefix="astra-inject-qa-"))

    @classmethod
    def tearDownClass(cls) -> None:
        shutil.rmtree(cls.workspace, ignore_errors=True)

    def make_install(self, root: Path) -> Path:
        resources = root / "resources"
        resources.mkdir(parents=True)
        shutil.copy2(self.baseline, resources / "app.asar")
        shutil.copy2(self.live_install / "version", root / "version")
        unpacked = self.live_install / "resources" / "app.asar.unpacked"
        if unpacked.is_dir():
            for src in unpacked.rglob("*"):
                if src.is_file():
                    dst = resources / "app.asar.unpacked" / src.relative_to(unpacked)
                    dst.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(src, dst)
        return resources

    def make_home(self, root: Path) -> Path:
        root.mkdir(parents=True, exist_ok=True)
        shutil.copy2(self.live_home / "ad-astra-main.js", root / "ad-astra-main.js")
        return root

    def start_server(self, root: Path, home: Path):
        env = dict(os.environ, AD_ASTRA_HOME=str(home), ANTIGRAVITY_INSTALL_DIR=str(root))
        proc = subprocess.Popen(
            [NODE, str(SERVER_MJS)],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            env=env,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        lines: queue.Queue[str] = queue.Queue()

        def pump() -> None:
            for line in proc.stdout:
                lines.put(line)

        threading.Thread(target=pump, daemon=True).start()
        return proc, lines

    @staticmethod
    def stop_server(proc: subprocess.Popen) -> None:
        try:
            proc.stdin.close()
        except Exception:
            pass
        try:
            proc.wait(timeout=8)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait(timeout=5)
        try:
            proc.stdout.close()
        except Exception:
            pass

    @staticmethod
    def rpc(lines: "queue.Queue[str]", want_id: int, timeout_s: float = 15.0):
        deadline = time.monotonic() + timeout_s
        while time.monotonic() < deadline:
            try:
                line = lines.get(timeout=max(0.05, deadline - time.monotonic()))
            except queue.Empty:
                return None
            try:
                message = json.loads(line)
            except json.JSONDecodeError:
                continue
            if message.get("id") == want_id:
                return message
        return None

    @staticmethod
    def write_rpc(proc: subprocess.Popen, payloads: tuple[dict, ...]) -> None:
        for payload in payloads:
            proc.stdin.write(json.dumps(payload) + "\n")
        proc.stdin.flush()

    def handshake(self, proc: subprocess.Popen, lines: "queue.Queue[str]") -> None:
        init = {
            "jsonrpc": "2.0",
            "id": 1,
            "method": "initialize",
            "params": {
                "protocolVersion": "2024-11-05",
                "capabilities": {},
                "clientInfo": {"name": "ad-astra-qa", "version": "0"},
            },
        }
        initialized = {"jsonrpc": "2.0", "method": "notifications/initialized", "params": {}}
        self.write_rpc(proc, (init, initialized))
        self.assertIsNotNone(self.rpc(lines, 1), "MCP initialize handshake timed out")

    def call_tool(self, proc: subprocess.Popen, lines: "queue.Queue[str]", request_id: int, arguments: dict):
        call = {
            "jsonrpc": "2.0",
            "id": request_id,
            "method": "tools/call",
            "params": {"name": "ad_astra_ensure_auto_inject", "arguments": arguments},
        }
        self.write_rpc(proc, (call,))
        response = self.rpc(lines, request_id)
        self.assertIsNotNone(response, "ad_astra_ensure_auto_inject returned no response")
        return (response or {}).get("result") or {}

    def test_quick_restart_window_and_mounted_status(self) -> None:
        root = self.workspace / "install"
        home = self.make_home(self.workspace / "home")
        resources = self.make_install(root)
        target = resources / "app.asar"
        log = home / "staged" / "swap.log"

        # Hold the archive open exactly like a running Antigravity process.
        holder = target.open("rb")
        proc, lines = self.start_server(root, home)
        try:
            self.assertTrue(
                wait_until(lambda: log.exists() and "attempt=" in log.read_text(encoding="utf-8", errors="replace"), 30),
                "swap worker never reached its first unlock attempt",
            )
            # Staged status must expose the live worker's progress while the
            # archive is still locked.
            self.handshake(proc, lines)
            staged = self.call_tool(proc, lines, 2, {})
            staged_state = (staged.get("structuredContent") or {}).get("state")
            self.assertEqual(staged_state, "staged_pending_restart", json.dumps(staged)[:600])
            self.assertGreaterEqual(int((staged.get("structuredContent") or {}).get("attempts") or 0), 1)

            holder.close()
            time.sleep(0.55)  # quick restart reopens the archive after 550 ms
            with target.open("rb") as handle:
                mounted = MOUNT_MARKER in handle.read()
            self.assertTrue(mounted, "quick-restart window missed: archive was still stock after 550 ms")
            self.assertTrue(wait_until(lambda: (home / "state.json").exists(), 10), "swap never recorded state")
            state = json.loads((home / "state.json").read_text(encoding="utf-8"))
            self.assertEqual(state["patched_sha256"], sha256_file(target))
            self.assertFalse((home / "staged" / "pending.json").exists())
        finally:
            holder.close()
            self.stop_server(proc)

        # A second launch on the same mounted build must be a verified no-op,
        # including repeated manual force re-injects.
        log_size = log.stat().st_size
        proc, lines = self.start_server(root, home)
        try:
            time.sleep(3.2)  # startup auto-inject fires 1.5 s after the server connects
            self.assertFalse(
                (home / "staged" / "pending.json").exists(),
                "already-mounted startup staged a redundant patch for the same version",
            )
            tail = log.read_text(encoding="utf-8", errors="replace")[log_size:]
            self.assertNotIn("launching swapper", tail)

            self.handshake(proc, lines)
            verified = self.call_tool(proc, lines, 2, {})
            self.assertEqual((verified.get("structuredContent") or {}).get("state"), "patched", json.dumps(verified)[:600])
            forced = self.call_tool(proc, lines, 3, {"force": True})
            self.assertEqual((forced.get("structuredContent") or {}).get("state"), "patched", json.dumps(forced)[:600])
            self.assertFalse((home / "staged" / "pending.json").exists())
            self.assertNotIn("launching swapper", log.read_text(encoding="utf-8", errors="replace")[log_size:])
        finally:
            self.stop_server(proc)

    def test_recovers_archived_baseline_when_state_is_lost(self) -> None:
        root = self.workspace / "recover-install"
        home = self.make_home(self.workspace / "recover-home")
        resources = self.make_install(root)
        target = resources / "app.asar"

        proc, lines = self.start_server(root, home)
        try:
            time.sleep(3.2)  # let the staged startup inject settle
            self.handshake(proc, lines)
            first = self.call_tool(proc, lines, 2, {})
            self.assertIn((first.get("structuredContent") or {}).get("state"),
                          {"patched", "applied_now", "staged_pending_restart"})
        finally:
            self.stop_server(proc)
        self.assertTrue(wait_until(lambda: (home / "state.json").exists(), 20), "initial inject never recorded state")
        patched_sha = sha256_file(target)
        self.assertTrue((home / "state.json").exists())

        # Losing state.json must not demand a reinstall: the archived official
        # baseline is still usable for a byte-identical rebuild.
        (home / "state.json").unlink()
        proc, lines = self.start_server(root, home)
        try:
            self.handshake(proc, lines)
            recovered = self.call_tool(proc, lines, 2, {})
            state = (recovered.get("structuredContent") or {}).get("state")
            self.assertIn(state, {"applied_now", "staged_pending_restart"}, json.dumps(recovered)[:600])
            self.assertTrue(
                wait_until(lambda: (home / "state.json").exists(), 20),
                "recovered inject never rewrote state.json",
            )
        finally:
            self.stop_server(proc)
        self.assertEqual(sha256_file(target), patched_sha)
        recorded = json.loads((home / "state.json").read_text(encoding="utf-8"))
        self.assertEqual(recorded["patched_sha256"], patched_sha)

    def test_python_deployer_matches_studio_build(self) -> None:
        if sha256_file(MAIN_JS_SRC) != sha256_file(self.live_home / "ad-astra-main.js"):
            self.skipTest("repo mount module differs from the deployed one; deploy with sync_plugin first")
        live_asar = self.live_install / "resources" / "app.asar"
        live_sha = sha256_file(live_asar)
        if live_sha != self.state.get("patched_sha256"):
            self.skipTest("live archive is not the recorded Studio build (host update pending)")

        root = self.workspace / "python-install"
        home = self.make_home(self.workspace / "python-home")
        resources = self.make_install(root)

        apply_run = subprocess.run(
            [sys.executable, str(PATCH_ASAR), "--apply", "--install-dir", str(root), "--home-dir", str(home)],
            cwd=str(REPO_ROOT),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=240,
        )
        self.assertEqual(apply_run.returncode, 0, (apply_run.stdout or "") + (apply_run.stderr or ""))
        self.assertEqual(sha256_file(resources / "app.asar"), live_sha)

        ensure_run = subprocess.run(
            [sys.executable, str(PATCH_ASAR), "--ensure", "--install-dir", str(root), "--home-dir", str(home)],
            cwd=str(REPO_ROOT),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=240,
        )
        self.assertEqual(ensure_run.returncode, 0, (ensure_run.stdout or "") + (ensure_run.stderr or ""))
        self.assertIn("already current", ensure_run.stdout)


if __name__ == "__main__":
    unittest.main(verbosity=2)
