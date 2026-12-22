#!/usr/bin/env node
// Ad Astra // Runtime Loader (macOS, experimental)
//
// Launches the signed Antigravity.app unmodified with the official local
// DevTools bridge (`--remote-debugging-port=0`), or with `--attach` connects
// to an already-running Antigravity instance opened with that flag (for
// example via a separate launcher), attaches to the verified Hub page, and
// injects the packaged overlay assets. With `--watch`, stays idle in the
// background and automatically attaches whenever Antigravity starts with
// that flag. Nothing is written into the .app and the stock UI comes back
// as soon as the loader exits.
//
// Exit codes: 0 ok, 2 usage/app problem, 3 Antigravity already running (launch mode),
// 4 DevTools handshake failed, 5 no trusted Hub page, 6 injection failed,
// 130 interrupted.

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CdpConnection, LoaderError, RuntimeSession, attachTrusted, inspectTarget, mergeConfigLayers,
  parseDevToolsBanner, readDevToolsActivePort, readJsonFile, sanitizeConfig, sleep,
  verifyBrowser,
} from './astra-runtime-core.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const EXIT = { ok: 0, usage: 2, running: 3, handshake: 4, trust: 5, inject: 6, interrupted: 130 };

const args = process.argv.slice(2);
const flags = new Set(args.filter((arg) => arg.startsWith('--')));
const verbose = flags.has('--verbose') || flags.has('-v');
const dryRun = flags.has('--dry-run');
const watchMode = flags.has('--watch');
const attachMode = watchMode || flags.has('--attach');

function log(level, message) {
  if (level === 'debug' && !verbose) return;
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  const stream = level === 'error' || level === 'warn' ? process.stderr : process.stdout;
  stream.write(`[astra ${stamp}] ${message}\n`);
}

function fail(code, message, hint) {
  log('error', message);
  if (hint) process.stderr.write(`             ${hint}\n`);
  process.exit(code);
}

// ---------------------------------------------------------------------------
// Version and assets
// ---------------------------------------------------------------------------

function normalizeDisplayVersion(raw) {
  // Accepts 1.3.1, 1.3.1.4, 1.3.1-beta.4 and 1.3.1.beta.4 alike.
  const m = /^(\d+)\.(\d+)\.(\d+)(?:[.-](?:beta[.-])?(\d+))?$/.exec(String(raw || '').trim());
  if (!m) return null;
  const beta = Number(m[4] ?? 0);
  return beta > 0 ? `${m[1]}.${m[2]}.${m[3]}.${beta}` : `${m[1]}.${m[2]}.${m[3]}`;
}

function resolveVersion() {
  const versionFile = path.join(SCRIPT_DIR, 'VERSION');
  if (fs.existsSync(versionFile)) {
    const value = normalizeDisplayVersion(fs.readFileSync(versionFile, 'utf8'));
    if (value) return { version: value, source: 'VERSION' };
  }
  let dir = SCRIPT_DIR;
  for (let i = 0; i < 4; i += 1) {
    dir = path.dirname(dir);
    const pkgPath = path.join(dir, 'package.json');
    if (!fs.existsSync(pkgPath)) continue;
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      const value = normalizeDisplayVersion(pkg.version);
      if (value) return { version: value, source: path.relative(SCRIPT_DIR, pkgPath) || 'package.json' };
    } catch { /* keep walking */ }
  }
  return { version: '0.0.0', source: 'fallback' };
}

function readAsset(name) {
  const file = path.join(SCRIPT_DIR, 'assets', name);
  let stat;
  try {
    stat = fs.lstatSync(file);
  } catch {
    fail(EXIT.usage, `Missing packaged asset: ${file}`, 'Run the portable build again, or see README.md in this folder.');
  }
  if (stat.isSymbolicLink() || !stat.isFile()) {
    fail(EXIT.usage, `Refusing a non-regular asset: ${file}`);
  }
  if (stat.size === 0 || stat.size > 8 * 1024 * 1024) {
    fail(EXIT.usage, `Asset has an unexpected size: ${file} (${stat.size} bytes)`);
  }
  return fs.readFileSync(file, 'utf8');
}

// ---------------------------------------------------------------------------
// Configuration (read-only, portable layer then user layer)
// ---------------------------------------------------------------------------

function configSources() {
  const home = process.env.AD_ASTRA_HOME && process.env.AD_ASTRA_HOME.trim()
    ? path.resolve(process.env.AD_ASTRA_HOME)
    : path.join(os.homedir(), '.gemini', 'antigravity', 'ad-astra');
  return [
    { label: 'portable theme.json', file: path.join(SCRIPT_DIR, 'theme.json') },
    { label: 'user config.json', file: path.join(home, 'config.json') },
  ];
}

function loadConfig(now = Date.now()) {
  const layers = [];
  const report = [];
  for (const source of configSources()) {
    const raw = readJsonFile(source.file);
    if (raw === null) {
      report.push({ ...source, status: fs.existsSync(source.file) ? 'unreadable' : 'absent' });
      continue;
    }
    const { config, dropped } = sanitizeConfig(raw, { now });
    layers.push(config);
    report.push({ ...source, status: 'ok', keys: Object.keys(config), dropped });
  }
  return { config: mergeConfigLayers(layers), report };
}

function configStamp() {
  let stamp = '';
  for (const source of configSources()) {
    try {
      const stat = fs.lstatSync(source.file);
      stamp += `${source.file}:${stat.mtimeMs}:${stat.size}|`;
    } catch {
      stamp += `${source.file}:-|`;
    }
  }
  return stamp;
}

// ---------------------------------------------------------------------------
// Application discovery
// ---------------------------------------------------------------------------

const APP_CANDIDATES = [
  '/Applications/Antigravity.app',
  path.join(os.homedir(), 'Applications', 'Antigravity.app'),
  '/Applications/Antigravity Insiders.app',
  path.join(os.homedir(), 'Applications', 'Antigravity Insiders.app'),
];

function resolveApp() {
  const explicit = args.find((arg) => !arg.startsWith('-') && arg.endsWith('.app'));
  const candidates = [explicit, process.env.ANTIGRAVITY_APP, ...APP_CANDIDATES].filter(Boolean);
  for (const candidate of candidates) {
    const appPath = path.resolve(candidate);
    if (!appPath.endsWith('.app')) continue;
    const executable = path.join(appPath, 'Contents', 'MacOS', 'Antigravity');
    const asar = path.join(appPath, 'Contents', 'Resources', 'app.asar');
    if (fs.existsSync(executable) && fs.existsSync(asar)) {
      return { appPath, executable, asar, flavour: /insiders/i.test(appPath) ? 'Antigravity Insiders' : 'Antigravity' };
    }
  }
  return null;
}

function userDataDir(app) {
  const base = path.join(os.homedir(), 'Library', 'Application Support');
  return path.join(base, app.flavour);
}

// ---------------------------------------------------------------------------
// Process helpers (macOS only)
// ---------------------------------------------------------------------------

function run(command, commandArgs, options = {}) {
  const result = spawnSync(command, commandArgs, {
    encoding: 'utf8',
    timeout: options.timeoutMs ?? 5000,
    windowsHide: true,
  });
  return { status: result.status, stdout: (result.stdout || '').trim(), stderr: (result.stderr || '').trim() };
}

/** Return exact-match PIDs for this Antigravity executable. */
function findRunningInstances(app) {
  if (process.platform !== 'darwin') return [];
  const result = run('/bin/ps', ['-ax', '-o', 'pid=,comm=']);
  if (result.status !== 0) return [];
  const pids = [];
  for (const line of result.stdout.split(/\r?\n/)) {
    const match = /^\s*(\d+)\s+(.*)$/.exec(line);
    if (!match) continue;
    const pid = Number(match[1]);
    if (pid > 0 && pid !== process.pid && match[2].trim() === app.executable) {
      pids.push(pid);
    }
  }
  return pids;
}

/**
 * Prove the loopback port belongs to the expected Antigravity PID(s), and that
 * nothing else listens on it. Only `127.0.0.1`/`::1` sockets are accepted: a
 * debug port reachable from another host is never used.
 */
function verifyListenerPid(port, expectedPids) {
  const allowed = new Set(Array.isArray(expectedPids) ? expectedPids : [expectedPids]);
  const result = run('/usr/sbin/lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-Fpn']);
  if (result.status !== 0) {
    return { ok: false, reason: 'lsof-unavailable' };
  }
  const records = [];
  let current = null;
  for (const line of result.stdout.split(/\r?\n/)) {
    if (!line) continue;
    if (line[0] === 'p') {
      current = { pid: Number(line.slice(1)), names: [] };
      records.push(current);
    } else if (line[0] === 'n' && current) {
      current.names.push(line.slice(1));
    }
  }
  if (records.length === 0) return { ok: false, reason: 'no-listener' };

  const loopback = /^(?:127\.0\.0\.1|\[::1\]):\d{1,5}$/;
  for (const record of records) {
    if (record.names.length === 0) return { ok: false, reason: 'listener-address-unknown' };
    if (!record.names.every((name) => loopback.test(name))) {
      return { ok: false, reason: 'non-loopback-listener' };
    }
  }
  const pids = [...new Set(records.map((record) => record.pid))];
  if (pids.length !== 1) return { ok: false, reason: 'multiple-listeners' };
  if (!allowed.has(pids[0])) return { ok: false, reason: 'pid-mismatch' };
  return { ok: true };
}

const HANDSHAKE_MESSAGES = {
  'handshake-failed': 'Antigravity did not publish a local DevTools endpoint.',
  'port-owner-unverified': 'The DevTools port could not be tied to the process we started.',
  'port-file-missing': 'Antigravity did not write its DevTools port record.',
  'port-file-permissions': 'The DevTools port record has unsafe permissions.',
  'port-file-owner': 'The DevTools port record belongs to another user.',
  'port-file-symlink': 'The DevTools port record is a symlink.',
  'port-file-stale': 'The DevTools port record is older than this launch.',
  'port-file-format': 'The DevTools port record is malformed.',
  'ws-rejected': 'The local DevTools endpoint refused the connection.',
  'ws-timeout': 'Timed out connecting to the local DevTools endpoint.',
  'unexpected-browser': 'The endpoint is not a Chromium instance.',
};

// ---------------------------------------------------------------------------
// Handshake
// ---------------------------------------------------------------------------

async function handshake(child, app, startedAt, deadlineMs = 25_000) {
  const portFile = path.join(userDataDir(app), 'DevToolsActivePort');
  let stderrBuffer = '';
  let banner = null;
  let fileRecord = null;
  let lastFileError = null;

  const onStderr = (chunk) => {
    stderrBuffer = (stderrBuffer + chunk.toString('utf8')).slice(-65_536);
    const found = parseDevToolsBanner(stderrBuffer);
    if (found) banner = found;
  };
  child.stderr.on('data', onStderr);

  const deadline = Date.now() + deadlineMs;
  while (Date.now() < deadline) {
    if (banner) break;
    try {
      const record = readDevToolsActivePort(portFile, { sinceMs: startedAt });
      // Ignore a record that has not been touched since the previous run.
      if (record.mtimeMs >= startedAt - 1000) fileRecord = record;
    } catch (err) {
      lastFileError = err;
    }
    if (child.exitCode !== null) break;
    await sleep(120);
  }
  child.stderr.removeListener('data', onStderr);

  const record = banner || fileRecord;
  if (!record) {
    throw new LoaderError('handshake-failed', 'Antigravity did not publish a DevTools endpoint', {
      portFileSeen: fs.existsSync(portFile),
      lastFileError: lastFileError?.code ?? null,
    });
  }

  const ownership = verifyListenerPid(record.port, child.pid);
  if (!ownership.ok) {
    throw new LoaderError('port-owner-unverified', 'Could not prove the DevTools port belongs to our child process', {
      reason: ownership.reason,
    });
  }
  return { ...record };
}

function attachHandshake(app, runningPids) {
  const portFile = path.join(userDataDir(app), 'DevToolsActivePort');
  let record;
  try {
    record = readDevToolsActivePort(portFile);
  } catch (err) {
    throw new LoaderError(err?.code ?? 'handshake-failed', 'Could not read DevToolsActivePort');
  }
  const ownership = verifyListenerPid(record.port, runningPids);
  if (!ownership.ok) {
    throw new LoaderError('port-owner-unverified', 'Could not prove the DevTools port belongs to the running Antigravity process', {
      reason: ownership.reason,
    });
  }
  return { ...record };
}

// ---------------------------------------------------------------------------
// Trust wait
// ---------------------------------------------------------------------------

async function waitForHub(connection, { timeoutMs = 60_000, log: logFn }) {
  const deadline = Date.now() + timeoutMs;
  const seen = new Map();
  while (Date.now() < deadline) {
    const { targetInfos = [] } = await connection.send('Target.getTargets');
    for (const info of targetInfos) {
      const verdict = inspectTarget(info);
      if (!verdict.allowed) {
        seen.set(info.targetId, verdict.reason);
        continue;
      }
      const attached = await attachTrusted(connection, info, { lockedOrigin: null });
      if (attached.ok) return { targetInfo: info, sessionId: attached.sessionId, origin: attached.origin };
      seen.set(info.targetId, attached.reason);
      logFn('debug', `candidate rejected (${attached.reason})`);
    }
    await sleep(250);
  }
  throw new LoaderError('no-trusted-hub', 'Timed out waiting for an Antigravity Hub page', {
    rejected: [...seen.entries()].map(([id, reason]) => ({ id, reason })),
  });
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

const WATCH_POLL_MS = 2500;
const WATCH_RETRY_MS = 5000;

async function runWatchLoop({ app, version, overlayJs, overlayCss, initialConfig }) {
  let shuttingDown = false;
  let activeSession = null;
  let activeConnection = null;
  let lastState = '';
  let configWatcher = null;
  let wakeResolve = null;

  const setState = (state, message, level = 'info') => {
    if (lastState === state) return;
    lastState = state;
    if (message) log(level, message);
  };

  const pause = (ms) => new Promise((resolve) => {
    if (shuttingDown) {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      wakeResolve = null;
      resolve();
    }, ms);
    wakeResolve = () => {
      clearTimeout(timer);
      wakeResolve = null;
      resolve();
    };
  });

  const shutdown = async (reason, code) => {
    if (shuttingDown) return;
    shuttingDown = true;
    if (configWatcher) {
      clearInterval(configWatcher);
      configWatcher = null;
    }
    if (wakeResolve) wakeResolve();
    if (reason === 'interrupt') {
      log('info', 'Ctrl+C: stopping watch mode and removing the theme from the current window.');
    } else {
      log('info', `stopping watch mode (${reason}).`);
    }
    if (activeSession) {
      try {
        const result = await activeSession.dispose();
        if (result?.leftover && (result.leftover.api || result.leftover.style || result.leftover.engine)) {
          log('warn', 'dispose left remnants in the page');
        }
      } catch { /* connection may already be gone */ }
      activeSession = null;
    }
    if (activeConnection) {
      activeConnection.close();
      activeConnection = null;
    }
    process.exit(code);
  };

  process.on('SIGINT', () => { void shutdown('interrupt', EXIT.interrupted); });
  process.on('SIGTERM', () => { void shutdown('terminated', EXIT.ok); });
  process.on('SIGHUP', () => { void shutdown('hangup', EXIT.ok); });

  log('info', `Ad Astra runtime loader ${version} (watch mode)`);
  log('info', `waiting for ${app.flavour} with a local DevTools bridge (no files are modified)`);

  let currentConfig = initialConfig;
  while (!shuttingDown) {
    const running = findRunningInstances(app);
    if (running.length === 0) {
      setState('idle', 'Antigravity is not running; standing by.', 'debug');
      await pause(WATCH_POLL_MS);
      continue;
    }

    let endpoint;
    try {
      endpoint = attachHandshake(app, running);
    } catch (err) {
      const msg = HANDSHAKE_MESSAGES[err?.code] ?? 'no usable local DevTools bridge yet';
      setState(`waiting-cdp:${err?.code ?? 'error'}`, `Antigravity is running without a usable DevTools bridge (${msg}); waiting.`);
      await pause(WATCH_RETRY_MS);
      continue;
    }

    let connection;
    try {
      connection = await CdpConnection.connect(endpoint.wsUrl, { timeoutMs: 15_000 });
      const browser = await verifyBrowser(connection);
      log('debug', `browser: ${browser.product}`);
    } catch (err) {
      if (connection) connection.close();
      setState(`ws:${err?.code ?? 'error'}`, HANDSHAKE_MESSAGES[err?.code] ?? 'The local DevTools bridge did not become usable; retrying.');
      await pause(WATCH_RETRY_MS);
      continue;
    }

    let hub;
    try {
      hub = await waitForHub(connection, { timeoutMs: 20_000, log });
    } catch {
      connection.close();
      setState('waiting-hub', 'Waiting for an Antigravity Hub page that passes the trust checks.');
      await pause(WATCH_RETRY_MS);
      continue;
    }

    // Reload config right before attaching so edits made while Antigravity was
    // closed take effect immediately on the next launch.
    currentConfig = loadConfig().config;
    const session = new RuntimeSession({
      connection,
      sessionId: hub.sessionId,
      targetId: hub.targetInfo.targetId,
      overlayJs,
      css: overlayCss,
      config: currentConfig,
      deployMeta: { version, source: 'runtime-loader', overlayDistDir: 'runtime_loader/assets' },
      log,
    });

    // A termination signal can arrive while start() verifies an injected overlay.
    activeSession = session;
    activeConnection = connection;
    let installed;
    try {
      installed = await session.start(hub.origin);
    } catch (err) {
      if (shuttingDown) return;
      activeSession = activeConnection = null;
      await session.dispose();
      log('warn', `Injection failed (${err?.code ?? 'error'}); will retry.`);
      connection.close();
      await pause(WATCH_RETRY_MS);
      continue;
    }
    if (shuttingDown) return;
    if (!installed?.ok) {
      activeSession = activeConnection = null;
      if (installed?.reason === 'external-engine' || installed?.reason === 'owned-by-another-loader') {
        setState(`external:${installed.reason}`, `Another Ad Astra instance is already active (${installed.reason}); standing by.`);
        connection.close();
        await pause(WATCH_RETRY_MS);
        continue;
      }
      setState(`inject-fail:${installed?.reason ?? 'unknown'}`, `The overlay did not load (${installed?.reason ?? 'unknown'}); will retry.`, 'warn');
      try { await session.dispose(); } catch { /* ignore */ }
      connection.close();
      await pause(WATCH_RETRY_MS);
      continue;
    }

    const activeVersion = installed.state?.version ?? version;
    lastState = 'attached';
    log('info', `overlay ${activeVersion} is active in the Antigravity window.`);

    let stamp = configStamp();
    configWatcher = setInterval(async () => {
      if (shuttingDown || !activeSession) return;
      const next = configStamp();
      if (next === stamp) return;
      stamp = next;
      const { config: updated, report: updatedReport } = loadConfig();
      try {
        const applied = await activeSession.applyConfig(updated);
        const changed = updatedReport.filter((item) => item.status === 'ok').map((item) => item.label).join(', ');
        log('info', `config reloaded (${changed || 'none'}; ${applied.ok ? 'applied' : `not applied: ${applied.reason}`})`);
      } catch (err) {
        log('warn', `Config reload failed (${err?.code ?? 'error'}).`);
      }
    }, 1500);

    await new Promise((resolve) => {
      if (connection.closed || shuttingDown) {
        resolve();
        return;
      }
      connection.onClose(resolve);
    });

    if (configWatcher) {
      clearInterval(configWatcher);
      configWatcher = null;
    }
    activeSession = null;
    activeConnection = null;
    connection.close();
    if (!shuttingDown) {
      setState('detached', 'Antigravity closed; returning to standby.');
      await pause(WATCH_POLL_MS);
    }
  }
}

export function createDisconnectWarningGuard({ log, delayMs = 1500 }) {
  let suppressed = false;
  let pendingMessage = null;
  let timer = null;

  const clearPending = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    pendingMessage = null;
  };

  const sessionLog = (level, message) => {
    if (level === 'warn' && message.startsWith('lost the local DevTools connection')) {
      if (suppressed || pendingMessage !== null) return;
      pendingMessage = message;
      timer = setTimeout(() => {
        const msg = pendingMessage;
        clearPending();
        if (!suppressed && msg) log('warn', msg);
      }, delayMs);
      timer.unref?.();
      return;
    }
    log(level, message);
  };

  const finish = ({ suppress }) => {
    if (suppress) {
      suppressed = true;
      clearPending();
      return;
    }
    if (pendingMessage !== null) {
      const msg = pendingMessage;
      clearPending();
      log('warn', msg);
    }
  };

  return { sessionLog, finish };
}

async function main() {
  const { version, source: versionSource } = resolveVersion();

  const overlayJs = readAsset('overlay.js');
  const overlayCss = readAsset('overlay.css');
  const { config, report } = loadConfig();
  const app = resolveApp();

  if (dryRun) {
    console.log('Ad Astra runtime loader (dry run)');
    console.log(`  platform       : ${process.platform}${process.platform === 'darwin' ? '' : ' (launch not supported here)'}`);
    console.log(`  mode           : ${watchMode ? 'watch' : attachMode ? 'attach' : 'launch'}`);
    console.log(`  loader version : ${version} (from ${versionSource})`);
    console.log(`  app            : ${app ? app.appPath : 'not found'}`);
    if (app) console.log(`  userData       : ${userDataDir(app)}`);
    console.log(`  overlay.js     : ${overlayJs.length} bytes`);
    console.log(`  overlay.css    : ${overlayCss.length} bytes`);
    console.log(`  config keys    : ${Object.keys(config).join(', ') || '(none)'}`);
    for (const item of report) {
      console.log(`  source         : ${item.label} [${item.status}] ${item.file}${item.dropped?.length ? ` dropped=${item.dropped.join(',')}` : ''}`);
    }
    return EXIT.ok;
  }

  if (process.platform !== 'darwin') {
    fail(EXIT.usage, `This loader targets macOS; current platform is ${process.platform}.`, 'On Windows use Ad Astra Studio; see the main README.');
  }
  if (!app) {
    fail(EXIT.usage, 'Antigravity.app was not found.', 'Install it in /Applications, or pass the path to a .app, or set ANTIGRAVITY_APP.');
  }

  if (watchMode) {
    await runWatchLoop({ app, version, overlayJs, overlayCss, initialConfig: config });
    return EXIT.ok;
  }

  const running = findRunningInstances(app);
  let endpoint;
  let exitPromise;
  if (attachMode) {
    if (running.length === 0) {
      fail(EXIT.usage,
        'Antigravity is not running.',
        'Launch Antigravity with --remote-debugging-port=0 (for example via Antigravity Prism.app), or run this loader without --attach.');
    }
    log('info', `Ad Astra runtime loader ${version} (attach mode)`);
    log('info', `verifying local DevTools bridge for running ${app.flavour} (no files are modified)`);
    try {
      endpoint = attachHandshake(app, running);
    } catch (err) {
      log('error', HANDSHAKE_MESSAGES[err?.code] ?? 'The local DevTools bridge did not become usable.');
      log('error', 'Nothing was injected. Make sure Antigravity was launched with --remote-debugging-port=0.');
      process.exit(EXIT.handshake);
    }
    log('debug', 'local DevTools endpoint ready; the only listener is the running Antigravity process on loopback');
  } else {
    if (running.length > 0) {
      fail(EXIT.running,
        'Antigravity is already running, so the loader cannot use a fresh DevTools port.',
        'Quit Antigravity completely (Cmd+Q) and run this loader again, or pass --attach if it was launched with --remote-debugging-port=0.');
    }

    const startedAt = Date.now();
    log('info', `Ad Astra runtime loader ${version}`);
    log('info', `starting ${app.flavour} with a local DevTools bridge (no files are modified)`);

    const child = spawn(app.executable, ['--remote-debugging-port=0'], {
      stdio: ['ignore', 'pipe', 'pipe'],
      // Own process group: Ctrl+C in this terminal must unload the theme without
      // killing Antigravity (only Cmd+Q inside the app closes the debug port).
      detached: true,
      env: { ...process.env },
    });
    // Capture stderr for the handshake banner only: never echo it, because it can
    // carry the DevTools endpoint, tokens and user paths.
    child.stdout.on('data', () => {});
    child.stderr.on('data', () => {});
    exitPromise = new Promise((resolve) => child.once('exit', (code, signal) => resolve({ code, signal })));

    try {
      endpoint = await handshake(child, app, startedAt);
    } catch (err) {
      log('error', HANDSHAKE_MESSAGES[err?.code] ?? 'The local DevTools bridge did not become usable.');
      log('error', 'Nothing was injected. Quit Antigravity and try again.');
      process.exit(EXIT.handshake);
    }
    log('debug', 'local DevTools endpoint ready; the only listener is our own child process on loopback');
  }

  let connection;
  let browser;
  try {
    connection = await CdpConnection.connect(endpoint.wsUrl, { timeoutMs: 15_000 });
    browser = await verifyBrowser(connection);
  } catch (err) {
    // Never echo the raw error: it can carry the endpoint, a token or a path.
    log('error', HANDSHAKE_MESSAGES[err?.code] ?? 'The local DevTools bridge did not become usable.');
    log('error', 'Nothing was injected. Quit Antigravity and try again.');
    process.exit(EXIT.handshake);
  }
  log('debug', `browser: ${browser.product}`);

  let hub;
  try {
    hub = await waitForHub(connection, { log });
  } catch {
    log('error', 'No Antigravity Hub page passed the trust checks; nothing was injected.');
    log('error', 'The window may still be loading. Quit Antigravity and try again.');
    connection.close();
    process.exit(EXIT.trust);
  }

  let shuttingDown = false;
  const disconnectWarning = createDisconnectWarningGuard({ log });

  const session = new RuntimeSession({
    connection,
    sessionId: hub.sessionId,
    targetId: hub.targetInfo.targetId,
    overlayJs,
    css: overlayCss,
    config,
    deployMeta: { version, source: 'runtime-loader', overlayDistDir: 'runtime_loader/assets' },
    log: disconnectWarning.sessionLog,
  });

  let installed;
  try {
    installed = await session.start(hub.origin);
  } catch (err) {
    log('error', `Injection failed (${err?.code ?? 'error'}). Nothing is applied.`);
    connection.close();
    process.exit(EXIT.inject);
  }
  if (!installed?.ok) {
    log('error', `The overlay did not load (${installed?.reason ?? 'unknown'}); nothing is applied.`);
    await session.dispose();
    connection.close();
    process.exit(EXIT.inject);
  }

  const activeVersion = installed.state?.version ?? version;
  log('info', `overlay ${activeVersion} is active in the Antigravity window.`);
  log('info', 'Quit Antigravity (Cmd+Q) to close the debug port and restore the stock UI.');
  log('info', 'Stopping this loader (Ctrl+C) unloads the theme but leaves Antigravity running with the debug port open.');

  let stamp = configStamp();
  const watcher = setInterval(async () => {
    if (shuttingDown) return;
    const next = configStamp();
    if (next === stamp) return;
    stamp = next;
    const { config: updated, report: updatedReport } = loadConfig();
    try {
      const applied = await session.applyConfig(updated);
      const changed = updatedReport.filter((item) => item.status === 'ok').map((item) => item.label).join(', ');
      log('info', `config reloaded (${changed || 'none'}; ${applied.ok ? 'applied' : `not applied: ${applied.reason}`})`);
    } catch (err) {
      log('warn', `Config reload failed (${err?.code ?? 'error'}).`);
    }
  }, 1500);

  const shutdown = async (reason, code, { suppressDisconnectWarning = false } = {}) => {
    if (shuttingDown) return;
    shuttingDown = true;
    clearInterval(watcher);
    disconnectWarning.finish({ suppress: suppressDisconnectWarning });
    if (reason === 'interrupt') {
      log('info', 'Ctrl+C: removing the theme now. Antigravity keeps running with its debug port open.');
      log('info', 'Quit Antigravity (Cmd+Q) to close that port.');
    } else {
      log('info', 'Antigravity closed; restoring the stock UI.');
    }
    const result = await session.dispose();
    if (result?.leftover && (result.leftover.api || result.leftover.style || result.leftover.engine)) {
      log('warn', 'dispose left remnants in the page');
    }
    connection.close();
    process.exit(code);
  };

  process.on('SIGINT', () => { void shutdown('interrupt', EXIT.interrupted, { suppressDisconnectWarning: true }); });
  process.on('SIGTERM', () => { void shutdown('terminated', EXIT.interrupted, { suppressDisconnectWarning: true }); });
  process.on('SIGHUP', () => { void shutdown('hangup', EXIT.interrupted, { suppressDisconnectWarning: true }); });

  if (exitPromise) {
    const { code, signal } = await exitPromise;
    const normalExit = code === 0 && signal == null;
    await shutdown(`Antigravity exited: ${signal ?? code}`, EXIT.ok, { suppressDisconnectWarning: normalExit });
  } else {
    await new Promise((resolve) => {
      if (connection.closed) resolve();
      else connection.onClose(resolve);
    });
    await shutdown('attach-disconnected', EXIT.ok, { suppressDisconnectWarning: false });
  }
}

function isDirectExecution() {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
  }
}

if (isDirectExecution()) {
  main().catch((err) => {
    // Deliberately no stack and no details: they can carry endpoints and paths.
    log('error', `Unexpected failure (${err?.code ?? 'error'}).`);
    process.exit(1);
  });
}
