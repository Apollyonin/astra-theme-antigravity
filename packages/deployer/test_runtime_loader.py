#!/usr/bin/env python3
"""Regressions for the experimental macOS runtime loader.

Run with:
  python -m unittest packages/deployer/test_runtime_loader.py -v

Two layers are covered:

* the portable bundle produced by ``pack_runtime_loader`` (layout, modes,
  checksums, version stamping), and
* the Node core/CLI, through ``runtime_loader/test_harness.mjs``: field-whitelist
  sanitiser, target trust policy, and a real Chromium integration pass that
  injects the packaged overlay, reloads the page, swaps config live and tears
  everything down again.

The Chromium pass uses a throwaway profile against a loopback HTTP server. It
never starts Antigravity and needs no macOS host.
"""

from __future__ import annotations

import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

DEPLOYER_DIR = Path(__file__).resolve().parent
if str(DEPLOYER_DIR) not in sys.path:
    sys.path.insert(0, str(DEPLOYER_DIR))

import pack_runtime_loader as packer  # noqa: E402

REPO_ROOT = DEPLOYER_DIR.parents[1]
LOADER_DIR = DEPLOYER_DIR / "runtime_loader"
HARNESS = LOADER_DIR / "test_harness.mjs"

CHROME_CANDIDATES = [
    os.environ.get("ASTRA_TEST_CHROME"),
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
]


def find_chrome() -> str | None:
    for candidate in CHROME_CANDIDATES:
        if candidate and Path(candidate).is_file():
            return candidate
    return None


def find_node() -> str | None:
    return shutil.which("node")


def run_node(args: list[str], cwd: Path, timeout: int = 180) -> subprocess.CompletedProcess:
    node = find_node()
    if not node:
        raise unittest.SkipTest("node is not installed")
    return subprocess.run([node, *args], cwd=str(cwd), capture_output=True, text=True, timeout=timeout)


class PackedBundleTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.tmp = Path(tempfile.mkdtemp(prefix="astra-pack-"))
        cls.version = packer.read_display_version()
        cls.zip_path = packer.build(cls.tmp, None)

    @classmethod
    def tearDownClass(cls) -> None:
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def test_bundle_name_uses_four_segment_version(self) -> None:
        self.assertRegex(self.version, r"^\d+\.\d+\.\d+\.\d+$")
        self.assertEqual(self.zip_path.name, f"ad-astra-runtime-loader-v{self.version}-beta-macos.zip")
        self.assertTrue(self.zip_path.is_file())

    def test_bundle_layout(self) -> None:
        prefix = f"ad-astra-runtime-loader-v{self.version}-beta"
        expected = {
            f"{prefix}/Ad Astra Runtime.command",
            f"{prefix}/install-launchagent.sh",
            f"{prefix}/astra-runtime-loader.mjs",
            f"{prefix}/astra-runtime-core.mjs",
            f"{prefix}/theme.json",
            f"{prefix}/README.md",
            f"{prefix}/README.en.md",
            f"{prefix}/assets/overlay.js",
            f"{prefix}/assets/overlay.css",
            f"{prefix}/VERSION",
            f"{prefix}/SHA256SUMS",
        }
        with zipfile.ZipFile(self.zip_path) as archive:
            names = set(archive.namelist())
            self.assertEqual(expected, names)
            version_text = archive.read(f"{prefix}/VERSION").decode("utf-8")
            self.assertEqual(version_text.strip(), self.version)

    def test_command_and_assets_have_correct_modes(self) -> None:
        prefix = f"ad-astra-runtime-loader-v{self.version}-beta"
        with zipfile.ZipFile(self.zip_path) as archive:
            for name in archive.namelist():
                info = archive.getinfo(name)
                mode = (info.external_attr >> 16) & 0o777
                if name.endswith(("Ad Astra Runtime.command", "install-launchagent.sh")):
                    self.assertEqual(mode, 0o755, name)
                    if name.endswith(".sh"):
                        self.assertNotIn(b"\r", archive.read(name))
                    self.assertTrue(info.create_system == 3, "executable entry must be a unix entry")
                else:
                    self.assertEqual(mode, 0o644, name)

    def test_entries_are_relative_and_flat(self) -> None:
        with zipfile.ZipFile(self.zip_path) as archive:
            for name in archive.namelist():
                self.assertFalse(name.startswith("/"), name)
                self.assertNotIn("..", Path(name).parts, name)
                self.assertNotIn("\\", name, name)

    def test_packaged_assets_match_the_build(self) -> None:
        prefix = f"ad-astra-runtime-loader-v{self.version}-beta"
        source_js = REPO_ROOT / "packages" / "host-overlay" / "dist" / "overlay.js"
        source_css = REPO_ROOT / "packages" / "host-overlay" / "dist" / "overlay.css"
        with zipfile.ZipFile(self.zip_path) as archive:
            self.assertEqual(archive.read(f"{prefix}/assets/overlay.js"), source_js.read_bytes())
            self.assertEqual(archive.read(f"{prefix}/assets/overlay.css"), source_css.read_bytes())

    def test_checksum_manifest_matches_contents(self) -> None:
        prefix = f"ad-astra-runtime-loader-v{self.version}-beta"
        with zipfile.ZipFile(self.zip_path) as archive:
            lines = archive.read(f"{prefix}/SHA256SUMS").decode("utf-8").strip().splitlines()
            listed = {}
            for line in lines:
                digest, name = line.split("  ", 1)
                listed[name] = digest

        with zipfile.ZipFile(self.zip_path) as archive:
            for name, digest in listed.items():
                actual = hashlib.sha256(archive.read(f"{prefix}/{name}")).hexdigest()
                self.assertEqual(actual, digest, name)
            self.assertIn("assets/overlay.js", listed)
            self.assertIn("astra-runtime-loader.mjs", listed)
            self.assertNotIn("SHA256SUMS", listed)

    def test_packaged_loader_has_no_network_or_repack_paths(self) -> None:
        prefix = f"ad-astra-runtime-loader-v{self.version}-beta"
        with zipfile.ZipFile(self.zip_path) as archive:
            core = archive.read(f"{prefix}/astra-runtime-core.mjs").decode("utf-8")
            cli = archive.read(f"{prefix}/astra-runtime-loader.mjs").decode("utf-8")
        for source in (core, cli):
            self.assertNotIn("require('node:https')", source)
            self.assertNotIn('require("node:https")', source)
            self.assertNotIn("fetch(", source)
            self.assertNotIn("request(", source)
        self.assertIn("--remote-debugging-port=0", cli)
        self.assertIn("127.0.0.1", core)
        self.assertIn("lsof", cli)

    def test_check_mode_accepts_the_fresh_bundle(self) -> None:
        result = subprocess.run(
            [sys.executable, str(DEPLOYER_DIR / "pack_runtime_loader.py"), "--check", "--out", str(self.tmp)],
            capture_output=True,
            text=True,
            timeout=120,
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("ok:", result.stdout)

    def test_display_version_matches_root_package(self) -> None:
        pkg = json.loads((REPO_ROOT / "package.json").read_text(encoding="utf-8"))
        raw = pkg["version"]
        self.assertEqual(self.version, packer.read_display_version())
        self.assertIn(self.version.split(".")[0], raw)


class CommandScriptTests(unittest.TestCase):
    def test_command_is_a_bash_script_with_lf_endings(self) -> None:
        path = LOADER_DIR / "Ad Astra Runtime.command"
        data = path.read_bytes()
        self.assertTrue(data.startswith(b"#!/bin/bash\n"), data[:32])
        self.assertNotIn(b"\r\n", data)
        text = data.decode("utf-8")
        self.assertIn("astra-runtime-loader.mjs", text)
        self.assertIn("node", text)
        self.assertIn("22", text)

    def test_readmes_are_present_and_bilingual(self) -> None:
        zh = (LOADER_DIR / "README.md").read_text(encoding="utf-8")
        en = (LOADER_DIR / "README.en.md").read_text(encoding="utf-8")
        self.assertIn("运行时加载器", zh)
        self.assertIn("runtime loader", en)
        self.assertIn("尚未", zh)
        self.assertIn("not been verified", en.lower().replace("**", ""))
        for text in (zh, en):
            lowered = text.lower()
            self.assertIn("lsof", lowered)
            self.assertIn("0600", text)
            self.assertIn("--remote-debugging-port", text)


class NodeUnitTests(unittest.TestCase):
    def test_core_unit_suite_passes(self) -> None:
        result = run_node([str(HARNESS), "--mode=unit"], cwd=LOADER_DIR, timeout=120)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        summary = json.loads(result.stdout)
        self.assertEqual(summary["failed"], 0, summary["failures"])
        self.assertIsNone(summary["error"])
        self.assertGreaterEqual(summary["passed"], 50)


class ChromiumIntegrationTests(unittest.TestCase):
    def test_real_chromium_injection_reload_and_teardown(self) -> None:
        chrome = find_chrome()
        if not chrome:
            self.skipTest("no Chromium/Chrome binary available")
        result = run_node(
            [str(HARNESS), "--mode=integration", f"--chrome={chrome}"],
            cwd=LOADER_DIR,
            timeout=240,
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        summary = json.loads(result.stdout)
        self.assertEqual(summary["failed"], 0, summary["failures"])
        self.assertIsNone(summary["error"])
        self.assertGreaterEqual(summary["passed"], 20)


class LoaderDryRunTests(unittest.TestCase):
    """Stage a bundle and drive the real CLI without launching Antigravity."""

    def setUp(self) -> None:
        self.tmp = Path(tempfile.mkdtemp(prefix="astra-dryrun-"))
        self.addCleanup(shutil.rmtree, self.tmp, True)
        for name in ("astra-runtime-loader.mjs", "astra-runtime-core.mjs", "theme.json", "README.md"):
            shutil.copy2(LOADER_DIR / name, self.tmp / name)
        assets = self.tmp / "assets"
        assets.mkdir()
        for name in ("overlay.js", "overlay.css"):
            shutil.copy2(REPO_ROOT / "packages" / "host-overlay" / "dist" / name, assets / name)
        (self.tmp / "VERSION").write_text(packer.read_display_version() + "\n", encoding="utf-8")

    def test_dry_run_reports_version_assets_and_config(self) -> None:
        result = run_node(["astra-runtime-loader.mjs", "--dry-run"], cwd=self.tmp, timeout=120)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        out = result.stdout
        self.assertIn("dry run", out)
        self.assertIn(packer.read_display_version(), out)
        self.assertIn("overlay.js", out)
        self.assertIn("config keys", out)
        self.assertRegex(out, r"overlay\.css\s+:\s+\d+ bytes")
        self.assertIn("enabled", out.split("config keys")[1].splitlines()[0])

    def test_dry_run_survives_oversized_and_malformed_config(self) -> None:
        (self.tmp / "theme.json").write_text('{"preset": "not-a-phase", "enabled": "yes"}', encoding="utf-8")
        home = self.tmp / "home"
        home.mkdir()
        (home / "config.json").write_text("not json at all", encoding="utf-8")
        env = {**os.environ, "AD_ASTRA_HOME": str(home)}
        node = find_node()
        if not node:
            self.skipTest("node is not installed")
        result = subprocess.run(
            [node, "astra-runtime-loader.mjs", "--dry-run"],
            cwd=str(self.tmp),
            capture_output=True,
            text=True,
            timeout=120,
            env=env,
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("unreadable", result.stdout)
        self.assertNotIn("not-a-phase", result.stdout)

    def test_dry_run_supports_attach_and_watch_modes(self) -> None:
        for flag, expected_mode in (("--attach", "attach"), ("--watch", "watch")):
            result = run_node(["astra-runtime-loader.mjs", flag, "--dry-run"], cwd=self.tmp, timeout=120)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            self.assertRegex(result.stdout, rf"mode\s*:\s*{expected_mode}")

    def test_install_launchagent_script_is_valid_bash_with_lf(self) -> None:
        script = LOADER_DIR / "install-launchagent.sh"
        raw = script.read_bytes()
        self.assertNotIn(b"\r", raw, "install-launchagent.sh must use LF endings")
        bash = shutil.which("bash")
        if not bash:
            self.skipTest("bash is not installed")
        result = subprocess.run([bash, "-n"], input=raw, capture_output=True, timeout=30)
        self.assertEqual(result.returncode, 0, result.stderr)

    def run_launcher_case(self, checks: str) -> None:
        bash = shutil.which("bash")
        if not bash:
            self.skipTest("bash is not installed")
        source = (LOADER_DIR / "install-launchagent.sh").read_text(encoding="utf-8")
        for command in ("plutil", "osascript", "ps"):
            source = source.replace(f"/usr/bin/{command}", command).replace(f"/bin/{command}", command)
        (self.tmp / "install.sh").write_bytes(source.encode())
        fixture = r"""
set -eu
export HOME="$PWD" PATH="$PWD/bin:$PATH" ANTIGRAVITY_APP="$PWD/Test.app"
mkdir -p bin Library/LaunchAgents Test.app/Contents/{MacOS,Resources}
echo '#!/bin/bash' > Test.app/Contents/MacOS/Antigravity
touch Test.app/Contents/Resources/app.asar
chmod +x Test.app/Contents/MacOS/Antigravity
label=io.github.apollyonin.ad-astra-runtime-loader
plist="Library/LaunchAgents/$label.plist"
app="Applications/Antigravity Ad Astra.app"
launch="$app/Contents/MacOS/launch"
lock="Library/Caches/$label/launch.lock"
echo original > "$plist"
echo 'echo Darwin' > bin/uname
echo 'exit "${LINT_RC:-0}"' > bin/plutil
echo 'echo "$*" >> "$HOME/dialogs"' > bin/osascript
cat > bin/launchctl <<'SH'
echo "$1" >> "$HOME/calls"
case "$1:${PROBE:-absent}" in
  print:post) [ -f "$HOME/unloading" ] || exit 0 ;;
  print:absent) exit 113 ;;
  print:missing) echo "Could not find service" >&2; exit 1 ;;
  bootout:*) touch "$HOME/unloading"; exit 0 ;;
esac
echo "I/O error" >&2
exit 5
SH
cat > bin/ps <<'SH'
case "$*" in
  "-p "*) echo "$HOME/Applications/Antigravity Ad Astra.app/Contents/MacOS/launch" ;;
  "-ax -o comm=") echo "$(cd -P "$ANTIGRAVITY_APP" && pwd -P)/Contents/MacOS/Antigravity" ;;
esac
SH
cat > bin/node <<'SH'
#!/bin/bash
if [ "$1" = -p ]; then echo 22; exit 0; fi
[ "$2" = --attach ] || exit 9
echo attach >> "$HOME/spawns"
sleep "${DELAY:-0}"
exit "${RESULT:-0}"
SH
for mock in bin/{uname,plutil,osascript,launchctl,ps}; do
  body=$(cat "$mock")
  printf '#!/bin/bash\n%s\n' "$body" > "$mock"
done
chmod +x bin/*
install_launcher() { bash install.sh install-launcher; }
expect_failure() {
  if install_launcher; then exit 1; fi
  test "$(cat "$plist")" = original
  test -z "$(find . -name '.ad-astra.*')"
}
"""
        result = subprocess.run(
            [bash, "-s"], input=(fixture + checks).encode(), cwd=self.tmp,
            capture_output=True, timeout=40,
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_launcher_creation_failure_preserves_agent(self) -> None:
        self.run_launcher_case(r"""
touch Applications
expect_failure
test ! -e calls
rm Applications
LINT_RC=1 expect_failure
test ! -e calls
test ! -e "$app"
""")

    def test_launcher_probe_errors_restore_previous_bundle(self) -> None:
        self.run_launcher_case(r"""
PROBE=missing install_launcher
test ! -e "$plist"
echo original > "$plist"
echo previous > "$launch"
PROBE=initial expect_failure
test "$(cat calls)" = "$(printf 'print\nprint')"
test "$(cat "$launch")" = previous
PROBE=post expect_failure
test -f unloading
test "$(cat "$launch")" = previous
""")

    def test_launcher_concurrent_clicks_and_dead_owner(self) -> None:
        self.run_launcher_case(r"""
install_launcher
export DELAY=2
bash "$launch" &
first=$!
bash "$launch" &
second=$!
wait "$first"
wait "$second"
test "$(cat spawns)" = attach
test ! -e "$lock"
mkdir -p "$lock/launch.2147483646.dead"
DELAY=0 bash "$launch"
test "$(cat spawns)" = "$(printf 'attach\nattach')"
test ! -e "$lock"
""")

    def test_launcher_immediate_and_delayed_attach_failure(self) -> None:
        self.run_launcher_case(r"""
install_launcher
echo "overlay old is active in the Antigravity window." > Library/Logs/ad-astra-runtime-loader/stdout.log
for delay in 0 2; do
  if DELAY=$delay RESULT=3 bash "$launch"; then exit 1; fi
  grep -q 'display dialog.*could not attach' dialogs
  rm dialogs
  test ! -e "$lock"
done
test "$(cat spawns)" = "$(printf 'attach\nattach')"
""")

    def test_launcher_marker_and_path_escaping(self) -> None:
        bash = shutil.which("bash")
        if not bash:
            self.skipTest("bash is not installed")
        script = (LOADER_DIR / "install-launchagent.sh").read_bytes()
        helpers, separator, _ = script.partition(b'\nACTION=')
        self.assertTrue(separator)
        checks = rb"""
value="A & <B> 'C'"
test "$(xml_escape "$value")" = "A &amp; &lt;B&gt; &apos;C&apos;"
eval "quoted=$(sh_single_quote "$value")"
test "$quoted" = "$value"
mkdir -p "$LAUNCHER_APP/Contents/Resources"
remove_launcher
test -d "$LAUNCHER_APP"
echo unrelated > "$LAUNCHER_MARKER"
remove_launcher
test -f "$LAUNCHER_MARKER"
echo "$LABEL" > "$LAUNCHER_MARKER"
owns_launcher
"""
        result = subprocess.run(
            [bash, "-s"], cwd=self.tmp, input=b'HOME="$PWD"\n' + helpers + checks,
            capture_output=True, timeout=30,
        )
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_missing_asset_fails_with_usage_code(self) -> None:
        (self.tmp / "assets" / "overlay.css").unlink()
        node = find_node()
        if not node:
            self.skipTest("node is not installed")
        result = subprocess.run(
            [node, "astra-runtime-loader.mjs", "--dry-run"],
            cwd=str(self.tmp),
            capture_output=True,
            text=True,
            timeout=120,
        )
        self.assertEqual(result.returncode, 2, result.stdout + result.stderr)
        self.assertIn("overlay.css", result.stderr)


class SourceHygieneTests(unittest.TestCase):
    def test_loader_never_kills_or_repacks(self) -> None:
        cli = (LOADER_DIR / "astra-runtime-loader.mjs").read_text(encoding="utf-8")
        # The loader may look for app.asar to identify an install, but it must
        # never write to it, re-sign it, or kill a process it does not own.
        for forbidden in ("child.kill(", "process.kill(", "SIGKILL", "taskkill", "codesign",
                          "writeFileSync", "writeFile(", "renameSync", "rmSync", "unlinkSync"):
            self.assertNotIn(forbidden, cli)
        self.assertIn("findRunningInstances", cli)
        self.assertIn("verifyListenerPid", cli)
        self.assertIn("Contents', 'Resources', 'app.asar'", cli)

    def test_core_rejects_remote_and_privileged_targets(self) -> None:
        core = (LOADER_DIR / "astra-runtime-core.mjs").read_text(encoding="utf-8")
        self.assertIn("non-loopback-host", core)
        self.assertIn("denied-path", core)
        self.assertIn("no-hub-entry", core)
        self.assertIn("port-file-permissions", core)
        self.assertNotIn("Target.createTarget", core)
        self.assertNotIn("Runtime.setAsyncCallStackDepth", core)

    def test_no_python_bytecode_or_temp_assets_committed(self) -> None:
        for path in LOADER_DIR.rglob("*"):
            if path.is_dir():
                continue
            self.assertNotEqual(path.suffix, ".pyc", path)
            self.assertLess(path.stat().st_size, 4 * 1024 * 1024, path)


class PrivacyAndDiagnosticsTests(unittest.TestCase):
    """Locks in the review fix: verbose logs stay safe, lsof stays strict."""

    def test_verbose_logging_never_echoes_child_output_or_details(self) -> None:
        cli = (LOADER_DIR / "astra-runtime-loader.mjs").read_text(encoding="utf-8")
        for forbidden in (
            "err.details",
            "err?.details",
            "err.stack",
            "err?.stack",
            "JSON.stringify(err",
            "process.stdout.write(String(chunk))",
            "process.stderr.write(String(chunk))",
            "redactUrl(info.url)",
        ):
            self.assertNotIn(forbidden, cli)
        self.assertIn("HANDSHAKE_MESSAGES", cli)
        self.assertIn("never echo it", cli)

    def test_lsof_accepts_only_loopback_listeners_owned_by_the_child(self) -> None:
        cli = (LOADER_DIR / "astra-runtime-loader.mjs").read_text(encoding="utf-8")
        for needle in ("-sTCP:LISTEN", "-Fpn", "non-loopback-listener", "multiple-listeners", "pid-mismatch"):
            self.assertIn(needle, cli)

    def test_readmes_explain_ctrl_c_versus_cmd_q_and_safe_feedback(self) -> None:
        zh = (LOADER_DIR / "README.md").read_text(encoding="utf-8")
        en = (LOADER_DIR / "README.en.md").read_text(encoding="utf-8")
        self.assertIn("调试端口", zh)
        self.assertIn("安全诊断", zh)
        self.assertNotIn("完整终端输出（可去掉", zh)
        self.assertIn("Cmd+Q", zh)
        lowered = en.lower()
        self.assertIn("debug port", lowered)
        self.assertIn("safe diagnostics", lowered)
        self.assertIn("Cmd+Q", en)
        self.assertNotIn("Full Terminal output from a `--verbose` run", en)


class DisconnectWarningTests(unittest.TestCase):
    """Locks in disconnect warning behavior for attach vs launch exits."""

    def test_disconnect_warning_suppression_and_flush(self) -> None:
        script = r"""
import assert from 'node:assert/strict';
import { createDisconnectWarningGuard } from './astra-runtime-loader.mjs';

const msg = 'lost the local DevTools connection; the overlay will not follow navigation until the loader is restarted';

// 1. Intentional exit (SIGINT/SIGTERM) or child exit code 0 suppresses pending warning.
{
  const logs = [];
  const guard = createDisconnectWarningGuard({ log: (level, text) => logs.push([level, text]), delayMs: 500 });
  guard.sessionLog('warn', msg);
  assert.deepEqual(logs, []);
  guard.finish({ suppress: true });
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual(logs, []);
}

// 2. Unexpected --attach disconnect or non-zero child exit flushes warning immediately.
{
  const logs = [];
  const guard = createDisconnectWarningGuard({ log: (level, text) => logs.push([level, text]), delayMs: 1500 });
  guard.sessionLog('warn', msg);
  assert.deepEqual(logs, []);
  guard.finish({ suppress: false });
  assert.deepEqual(logs, [['warn', msg]]);
}

// 3. Delayed warning still fires if process stays alive past delayMs.
{
  const logs = [];
  const guard = createDisconnectWarningGuard({ log: (level, text) => logs.push([level, text]), delayMs: 20 });
  guard.sessionLog('warn', msg);
  await new Promise((r) => setTimeout(r, 50));
  assert.deepEqual(logs, [['warn', msg]]);
}
"""
        result = run_node(["--input-type=module", "-e", script], cwd=LOADER_DIR, timeout=30)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)


if __name__ == "__main__":
    unittest.main()
