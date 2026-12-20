import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { buildSync } from 'esbuild';

const dist = resolve('packages/mcp-studio/dist');
const html = fs.readFileSync(join(dist, 'studio.html'), 'utf8');
for (const label of ['ad_astra_ensure_auto_inject', '一键注入 ASAR', 'Inject ASAR', '重新校验 / 注入 ASAR', 'Re-Inject ASAR']) {
  assert.ok(html.includes(label), label);
}

const root = fs.mkdtempSync(join(tmpdir(), "astra test ' & 中文 "));
const home = join(root, 'home');
const install = join(root, 'app');
const asar = join(install, 'resources', 'app.asar');
const stage = join(home, 'staged');
const log = join(stage, 'swap.log');
const swapLock = join(stage, 'swap.lock');
const pending = join(stage, 'pending.json');
const read = file => fs.readFileSync(file, 'utf8');
const logText = () => fs.existsSync(log) ? read(log) : '';
const env = { ...process.env, AD_ASTRA_HOME: home, ANTIGRAVITY_INSTALL_DIR: install };
async function until(test) {
  for (let i = 0; i < 200; i++) {
    if (test()) return;
    await delay(100);
  }
  assert.fail('Timeout\n' + logText());
}

function fixture() {
  const blob = Buffer.from('function open() {\n    registerWindowWebContents(win, hubContents);\n}\n');
  const json = Buffer.from(JSON.stringify({ files: { dist: { files: {
    // Stock Antigravity can omit an unpacked license from disk.
    'LICENSE': { size: 42, unpacked: true },
    'utils.js': { size: blob.length, offset: '0' },
  } } } }));
  const inner = Math.ceil((json.length + 4) / 4) * 4;
  const header = Buffer.alloc(12 + inner);
  [4, inner + 4, inner, json.length].forEach((n, i) => header.writeUInt32LE(n, i * 4));
  json.copy(header, 16);
  return Buffer.concat([header, blob]);
}

let holder, server;
try {
  fs.mkdirSync(join(install, 'resources'), { recursive: true });
  fs.mkdirSync(stage, { recursive: true });
  const pristine = fixture();
  fs.writeFileSync(asar, pristine);
  process.env.AD_ASTRA_HOME = home;
  process.env.ANTIGRAVITY_INSTALL_DIR = install;
  const outfile = join(root, 'checks.mjs');
  buildSync({ stdin: { resolveDir: resolve('packages/mcp-studio/server'),
    contents: "export * from './auto-inject.ts'; export { readRuntimeStatus } from './config-store.ts';" },
    outfile, platform: 'node', bundle: true, format: 'esm' });
  const { parseSwapArgs, ensureAutoInjectOnStartup: inject, readRuntimeStatus } = await import(pathToFileURL(outfile));
  assert.deepEqual(parseSwapArgs(['--ad-astra-swap', '--home', home, '--install', install]),
    { homeDir: home, installDir: install });
  assert.equal(inject().state, 'applied_now');
  const candidate = fs.readFileSync(asar);
  const state = JSON.parse(read(join(home, 'state.json')));
  const job = { asarPath: asar, version: state.version, expectedOriginalSha256: state.baseline_sha256,
    baselineMissing: [['dist/LICENSE', JSON.stringify({ size: 42, unpacked: true })]],
    patchedSha256: state.patched_sha256, baselinePath: state.baseline_path,
    baselineSha256: state.baseline_sha256, mainJsSha256: state.main_js_sha256 };
  function restorePending() {
    fs.writeFileSync(asar, pristine);
    fs.writeFileSync(join(stage, 'app.asar.patched'), candidate);
    fs.writeFileSync(pending, JSON.stringify(job));
  }
  restorePending();
  assert.equal(readRuntimeStatus().autoInjectState, 'staged_pending_restart');
  fs.writeFileSync(asar, candidate);
  assert.notEqual(readRuntimeStatus().autoInjectState, 'staged_pending_restart');
  restorePending();
  assert.equal(inject().state, 'applied_now');
  assert.ok(!fs.existsSync(pending));
  assert.equal(inject().state, 'patched');
  fs.writeFileSync(join(home, 'ad-astra-main.js'), 'exports.attach = function() {}; // EXTERNAL_MAIN_FILE refreshed');
  assert.equal(inject({ force: true }).state, 'applied_now');
  assert.ok(read(asar).includes('refreshed'));
  assert.deepEqual(fs.readFileSync(state.baseline_path), pristine);
  console.log('PASS Studio labels, CLI, matching status, immediate recovery and forced refresh');

  if (process.platform === 'win32') {
    fs.unlinkSync(join(home, 'ad-astra-main.js'));
    fs.writeFileSync(asar, pristine);
    holder = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      '$f = [IO.File]::Open($env:TEST_ASAR, "Open", "Read", "Read"); Write-Output "ready"; [Console]::ReadLine(); $f.Dispose()'],
      { windowsHide: true, env: { ...env, TEST_ASAR: asar }, stdio: ['pipe', 'pipe', 'inherit'] });
    await once(holder.stdout, 'data');
    // Simulate a worker already present so the first locked attempt only stages.
    fs.writeFileSync(swapLock, String(process.pid));
    assert.equal(inject().state, 'staged_pending_restart');
    assert.deepEqual(fs.readFileSync(join(stage, 'app.asar.patched')), candidate);
    assert.equal(inject().state, 'staged_pending_restart');
    assert.equal(read(swapLock), String(process.pid));
    assert.ok(!logText().includes('launch='));
    // Use a real exited process as the stale lock owner.
    const dead = spawn(process.execPath, ['-e', ''], { windowsHide: true });
    await once(dead, 'exit');
    fs.writeFileSync(swapLock, String(dead.pid));
    server = spawn(process.execPath, [join(dist, 'server.mjs')], { env, windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'] });
    await until(() => logText().includes('poll=locked attempt='));
    assert.match(logText(), /launch=wmi pid=/);
    const pid = Number(read(swapLock));
    assert.ok(logText().includes('launch=wmi pid=' + pid));
    const info = JSON.parse(execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      'Get-CimInstance Win32_Process -Filter "ProcessId=' + pid + '" | Select-Object Name,ParentProcessId,CommandLine | ConvertTo-Json'],
      { windowsHide: true, encoding: 'utf8' }));
    assert.equal(info.Name, 'node.exe');
    assert.notEqual(info.ParentProcessId, server.pid);
    const parent = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      '(Get-Process -Id ' + info.ParentProcessId + ').ProcessName'],
      { windowsHide: true, encoding: 'utf8' }).trim();
    assert.match(parent, /^wmiprvse$/i);
    assert.match(info.CommandLine, /--ad-astra-swap/);
    server.kill();
    await once(server, 'exit');
    process.kill(pid, 0);
    assert.deepEqual(fs.readFileSync(asar), pristine);
    holder.stdin.end('\n');
    await until(() => !fs.existsSync(swapLock) && !fs.existsSync(pending));
    assert.deepEqual(fs.readFileSync(asar), candidate);
    assert.match(logText(), /verified swap applied/);
    console.log('PASS independent Windows swap after parent exit\n' + logText());
  }
} finally {
  if (server?.exitCode === null && !server.killed) server.kill();
  if (holder?.exitCode === null && !holder.killed) holder.kill();
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 10 });
}
