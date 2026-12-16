import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { Script } from 'node:vm';
import { findInstalledInstallDir, getAdAstraHome } from './runtime-paths.js';

const ANCHOR = "    registerWindowWebContents(win, hubContents);\n";
const SNIPPET = [
  "    // [ad-astra-overlay-v3] Ad Astra v3.0 decoupled overlay mount; must run before loadURL()",
  "    try {",
  "        require('./ad-astra-main').attach(hubContents);",
  "    } catch (error) {",
  "        console.error('[ad-astra] attach error:', error && error.message);",
  "    }",
  "",
].join('\n');
const MAIN = 'dist/ad-astra-main.js';
const UTILS = 'dist/utils.js';
const STUB = Buffer.from([
  "exports.attach = function(wc) {",
  "  const EXTERNAL_MAIN_FILE = require('node:path').join(require('node:os').homedir(), '.gemini', 'antigravity', 'ad-astra', 'ad-astra-main.js');",
  "  try { const id = require.resolve(EXTERNAL_MAIN_FILE); delete require.cache[id]; require(id).attach(wc); } catch {}",
  "};",
].join('\n'));

type Status = {
  state: 'patched' | 'applied_now' | 'staged_pending_restart' | 'skipped' | 'error';
  message: string;
};
let status: Status = { state: 'skipped', message: 'Startup check pending' };
export function getAutoInjectStatus(): Status { return { ...status }; }

type Entry = {
  files?: Record<string, Entry>;
  unpacked?: boolean;
  offset?: string;
  size?: number;
  integrity?: { algorithm: string; hash: string; blockSize: number; blocks: string[] };
};
type Pending = {
  asarPath: string; version: string; expectedOriginalSha256: string; patchedSha256: string;
  baselinePath: string; baselineSha256: string; mainJsSha256: string;
};

function check(condition: unknown, reason: string): asserts condition {
  if (!condition) throw new Error(reason);
}
const hash = (data: Buffer) => createHash('sha256').update(data).digest('hex');
const fileHash = (file: string) => hash(fs.readFileSync(file));
const blockSize = 4194304;
function integrity(blob: Buffer) {
  const blocks = [];
  for (let i = 0; i < Math.max(1, blob.length); i += blockSize) {
    blocks.push(hash(blob.subarray(i, i + blockSize)));
  }
  return { algorithm: 'SHA256', hash: hash(blob), blockSize, blocks };
}

function verifyAsar(raw: Buffer, resources: string) {
  const length = raw.readUInt32LE(12);
  const inner = Math.ceil((length + 4) / 4) * 4;
  const base = inner + 12;
  check(raw.readUInt32LE() === 4 && raw.readUInt32LE(4) === inner + 4 &&
    raw.readUInt32LE(8) === inner && base <= raw.length &&
    !raw.subarray(16 + length, base).some(Boolean), 'Invalid ASAR Pickle header');
  const header: Entry = JSON.parse(raw.toString('utf8', 16, 16 + length));
  const entries = new Map<string, { entry: Entry; blob: Buffer }>();
  let end = base;
  function walk(node: Entry, prefix: string) {
    for (const [name, entry] of Object.entries(node.files!)) {
      check(name && name !== '..' && name !== '.' && !/[\\/:]/.test(name), 'Invalid ASAR path');
      const rel = prefix + name;
      if (entry.files) { walk(entry, rel + '/'); continue; }
      if (entry.unpacked) {
        check(fs.existsSync(path.join(resources, 'app.asar.unpacked', rel)), 'Missing unpacked file ' + rel);
        continue;
      }
      const start = base + Number(entry.offset);
      const size = entry.size;
      check(Number.isSafeInteger(start) && start >= base && typeof size === 'number' &&
        Number.isSafeInteger(size) && size >= 0 && start + size <= raw.length, 'Invalid extent ' + rel);
      const blob = raw.subarray(start, start + size);
      if (entry.integrity) {
        const declared = entry.integrity;
        check(declared.algorithm === 'SHA256' && declared.hash === hash(blob), 'Integrity mismatch ' + rel);
        if (declared.blocks) {
          const step = declared.blockSize;
          check(Number.isSafeInteger(step) && step > 0 && declared.blocks.length === Math.max(1, Math.ceil(size / step)) &&
            declared.blocks.every((digest, i) => digest === hash(blob.subarray(i * step, (i + 1) * step))),
          'Block integrity mismatch ' + rel);
        }
      }
      entries.set(rel, { entry, blob });
      end = Math.max(end, start + size);
    }
  }
  walk(header, '');
  check(end === raw.length, 'ASAR trailing bytes');
  const utils = entries.get(UTILS)?.blob.toString('utf8');
  check(utils && Buffer.from(utils).equals(entries.get(UTILS)!.blob), 'Missing or invalid dist/utils.js');
  return { header, entries, utils };
}

function build(source: ReturnType<typeof verifyAsar>, main: Buffer) {
  const { header, entries, utils } = source;
  const dist = header.files!.dist.files!;
  check(!/ad-astra-overlay-v3|astra-engine-attach-v1|agy-theme-attach-v2/.test(utils) &&
    !dist['ad-astra-main.js'] && !dist['astra-engine-main.js'] && !dist['custom-theme-main.js'],
    'Refusing to archive an already modified baseline');
  check(utils.split(ANCHOR).length === 2, 'Expected exactly one window registration anchor');
  const patched = utils.replace(ANCHOR, ANCHOR + SNIPPET);
  new Script(patched, { filename: UTILS });
  new Script(main.toString('utf8'), { filename: MAIN });
  entries.get(UTILS)!.blob = Buffer.from(patched);
  const entry: Entry = { size: main.length };
  dist['ad-astra-main.js'] = entry;
  entries.set(MAIN, { entry, blob: main });
  let offset = 0;
  const blobs = [];
  for (const { entry, blob } of entries.values()) {
    entry.size = blob.length;
    entry.offset = String(offset);
    entry.integrity = integrity(blob);
    delete entry.unpacked;
    offset += blob.length;
    blobs.push(blob);
  }
  const json = Buffer.from(JSON.stringify(header));
  const inner = Math.ceil((json.length + 4) / 4) * 4;
  const pickle = Buffer.alloc(12 + inner);
  [4, inner + 4, inner, json.length].forEach((value, i) => pickle.writeUInt32LE(value, i * 4));
  json.copy(pickle, 16);
  return Buffer.concat([pickle, ...blobs]);
}

function atomic(file: string, data: Buffer | object) {
  const tmp = file + '.' + randomUUID();
  try {
    fs.writeFileSync(tmp, Buffer.isBuffer(data) ? data : JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
    fs.renameSync(tmp, file);
  } finally { fs.rmSync(tmp, { force: true }); }
}

function paths(home: string) {
  const stage = path.join(home, 'staged');
  return { home, stage, swapLock: path.join(stage, 'swap.lock'), candidate: path.join(stage, 'app.asar.patched'), pending: path.join(stage, 'pending.json'),
    state: path.join(home, 'state.json'), lock: path.join(home, 'patch.lock') };
}
type Paths = ReturnType<typeof paths>;

export function lock(file: string) {
  try { fs.writeFileSync(file, String(process.pid), { flag: 'wx' }); }
  catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
    // An interrupted server or helper must not disable future startup checks.
    const owner = Number(fs.readFileSync(file, 'utf8'));
    if (!Number.isSafeInteger(owner) || owner <= 0) return false;
    try { process.kill(owner, 0); return false; }
    catch (probe) {
      if ((probe as NodeJS.ErrnoException).code !== 'ESRCH') return false;
    }
    if (Number(fs.readFileSync(file, 'utf8')) !== owner) return false;
    fs.unlinkSync(file);
    fs.writeFileSync(file, String(process.pid), { flag: 'wx' });
  }
  return true;
}

function locked(err: unknown) {
  return ['EPERM', 'EBUSY', 'EACCES'].includes((err as NodeJS.ErrnoException).code || '');
}

function prepare(job: Pending, bytes: Buffer): string {
  const tmp = job.asarPath + '.astra-' + randomUUID();
  try {
    fs.writeFileSync(tmp, bytes, { flag: 'wx' });
    const candidate = fs.readFileSync(tmp);
    check(hash(candidate) === job.patchedSha256, 'Candidate digest changed');
    const verified = verifyAsar(candidate, path.dirname(job.asarPath));
    check(verified.utils.includes(SNIPPET) && hash(verified.entries.get(MAIN)!.blob) === job.mainJsSha256,
      'Invalid candidate mount');
    check(fileHash(job.baselinePath) === job.baselineSha256, 'Baseline digest changed');
    return tmp;
  } catch (err) {
    fs.rmSync(tmp, { force: true });
    throw err;
  }
}

// Only the final same-directory rename may change the live archive.
function apply(p: Paths, job: Pending, tmp: string): boolean {
  const target = job.asarPath;
  check(fileHash(tmp) === job.patchedSha256, 'Candidate changed during patch');
  check(fileHash(job.baselinePath) === job.baselineSha256, 'Baseline changed during patch');
  check(fileHash(target) === job.expectedOriginalSha256, 'Antigravity changed during patch');
  try { fs.renameSync(tmp, target); }
  catch (err) { if (locked(err)) return false; throw err; }
  check(fileHash(target) === job.patchedSha256, 'Installed archive digest changed');
  atomic(p.state, {
    patcher_version: 3, version: job.version, baseline_path: job.baselinePath,
    baseline_sha256: job.baselineSha256, patched_sha256: job.patchedSha256,
    main_js_sha256: job.mainJsSha256, strip_legacy: true, updated_at: new Date().toISOString(),
  });
  return true;
}

function clearStage(p: Paths) {
  fs.rmSync(p.pending, { force: true });
  fs.rmSync(p.candidate, { force: true });
}

type InjectOptions = { installDir?: string; homeDir?: string; force?: boolean };

export function parseSwapArgs(args: string[]) {
  const { values } = parseArgs({ args, options: {
    'ad-astra-swap': { type: 'boolean' }, home: { type: 'string' }, install: { type: 'string' },
  } });
  check(values['ad-astra-swap'], 'Missing swap flag');
  return { homeDir: values.home, installDir: values.install };
}

function logSwap(p: Paths, message: string, reset = false) {
  try {
    const file = path.join(p.stage, 'swap.log');
    const line = new Date().toISOString() + ' ' + message.slice(0, 512) + '\n';
    if (reset || !fs.existsSync(file) || fs.statSync(file).size > 32768) fs.writeFileSync(file, line);
    else fs.appendFileSync(file, line);
  } catch { /* Diagnostics must never block a verified swap. */ }
}

const staged: Status = {
  state: 'staged_pending_restart',
  message: 'Verified patch staged. Close Antigravity to apply automatically, then reopen it.',
};

function launchSwap(p: Paths, install: string): Status {
  const args = [fileURLToPath(import.meta.url), '--ad-astra-swap', '--home', p.home, '--install', install];
  logSwap(p, 'poll=locked, launching swapper', true);
  if (process.platform === 'win32') {
    // Pass paths as data, never interpolate them into PowerShell source. WMI does
    // not inherit our environment, so both resolved directories travel in argv.
    const command = [process.execPath, ...args].map(arg => '"' + arg.replace(/(\\+)$/, '$1$1') + '"').join(' ');
    const script = [
      "$ErrorActionPreference = 'Stop'",
      '$startup = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0 }',
      '$result = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $env:AD_ASTRA_SWAP_COMMAND; ProcessStartupInformation = $startup }',
      'if ($result.ReturnValue -ne 0 -or !$result.ProcessId) { throw $result.ReturnValue }',
      '$result.ProcessId',
    ].join('; ');
    const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', script], {
      windowsHide: true, encoding: 'utf8', timeout: 10000,
      env: { ...process.env, AD_ASTRA_SWAP_COMMAND: command },
    });
    if (result.status === 0 && Number(result.stdout.trim()) > 0) {
      logSwap(p, 'launch=wmi pid=' + result.stdout.trim());
      return staged;
    }
    logSwap(p, 'wmi failed: ' + (result.error || result.stderr || result.status));
  }
  const child = spawn(process.execPath, args, { windowsHide: true, detached: true, stdio: 'ignore' });
  child.once('error', err => {
    logSwap(p, 'spawn error: ' + err.message);
    status = { state: 'error', message: err.message };
  });
  child.unref();
  logSwap(p, 'launch=spawn pid=' + child.pid);
  check(child.pid, 'Could not start swapper');
  return staged;
}

function matchingPending(p: Paths, target: string, digest?: string): Pending | undefined {
  if (!fs.existsSync(p.pending)) return;
  try {
    const job: Pending = JSON.parse(fs.readFileSync(p.pending, 'utf8'));
    if (job.asarPath === target && job.expectedOriginalSha256 === (digest ?? fileHash(target)) &&
        job.patchedSha256 === fileHash(p.candidate) && job.baselineSha256 === fileHash(job.baselinePath)) return job;
  } catch { /* Incomplete or stale staging is not a usable patch. */ }
}

export function runtimeInjectStatus(home: string, install: string | null, patched: boolean): Status {
  if (install && matchingPending(paths(home), path.join(install, 'resources', 'app.asar'))) return { ...staged };
  if (status.state === 'staged_pending_restart') {
    return patched ? { state: 'patched', message: 'Mount installed' } : { state: 'skipped', message: 'No matching staged patch' };
  }
  return getAutoInjectStatus();
}

export async function runPendingSwap(options: InjectOptions = {}) {
  const p = paths(path.resolve(options.homeDir || getAdAstraHome()));
  const install = options.installDir ? path.resolve(options.installDir) : findInstalledInstallDir();
  if (!lock(p.swapLock)) return;
  logSwap(p, 'worker pid=' + process.pid);
  let polls = 0;
  let tmp = '';
  let preparedHash = '';
  try {
    const deadline = Date.now() + 30 * 60_000;
    while (Date.now() < deadline) {
      await delay(2000);
      if (!lock(p.lock)) continue;
      try {
        if (!fs.existsSync(p.pending)) { logSwap(p, 'finished: no pending job'); return; }
        const job: Pending = JSON.parse(fs.readFileSync(p.pending, 'utf8'));
        check(install && path.join(install, 'resources', 'app.asar') === job.asarPath, 'Install path changed');
        if (fileHash(job.asarPath) !== job.expectedOriginalSha256) {
          logSwap(p, 'finished: target changed');
          clearStage(p);
          return;
        }
        if (!tmp || preparedHash !== job.patchedSha256) {
          if (tmp) fs.rmSync(tmp, { force: true });
          tmp = prepare(job, fs.readFileSync(p.candidate));
          preparedHash = job.patchedSha256;
        }
        if (apply(p, job, tmp)) {
          logSwap(p, 'finished: verified swap applied');
          clearStage(p);
          return;
        }
      } catch (err) {
        if (!locked(err)) throw err;
      } finally { fs.unlinkSync(p.lock); }
      if (polls++ % 30 === 0) logSwap(p, 'poll=locked attempt=' + polls);
    }
    logSwap(p, 'timeout waiting for unlock');
  } catch (err) {
    logSwap(p, 'error: ' + err);
    throw err;
  } finally {
    fs.unlinkSync(p.swapLock);
    if (tmp) fs.rmSync(tmp, { force: true });
  }
}

const applied: Status = { state: 'applied_now', message: 'Verified mount installed. Restart Antigravity to activate.' };

function inject(install: string, p: Paths, force = false): Status {
  const resources = path.join(install, 'resources');
  const asarPath = path.join(resources, 'app.asar');
  const raw = fs.readFileSync(asarPath);
  const expectedOriginalSha256 = hash(raw);
  const pending = matchingPending(p, asarPath, expectedOriginalSha256);
  // The patch lock serializes recovery with the worker's apply step.
  if (pending && !force) {
    if (!lock(p.swapLock)) return staged;
    fs.unlinkSync(p.swapLock);
    const tmp = prepare(pending, fs.readFileSync(p.candidate));
    try {
      if (!apply(p, pending, tmp)) return launchSwap(p, install);
      logSwap(p, 'finished: recovered staged patch', true);
      clearStage(p);
      return applied;
    } finally { fs.rmSync(tmp, { force: true }); }
  }
  let source = verifyAsar(raw, resources);
  const mounted = source.entries.get(MAIN)?.blob;
  if (!force && source.utils.includes(SNIPPET) && mounted?.includes('EXTERNAL_MAIN_FILE')) {
    return { state: 'patched', message: 'External mount already installed' };
  }
  const shell = path.join(install, 'version');
  const shellVersion = (fs.existsSync(shell) && fs.readFileSync(shell, 'utf8').trim()) || 'unknown';
  const app = JSON.parse(source.entries.get('package.json')?.blob.toString() || '{}').version;
  const version = app ? app + '+' + shellVersion : shellVersion;
  const baselines = path.join(p.home, 'baselines');
  fs.mkdirSync(baselines, { recursive: true });
  let baselineSha256 = expectedOriginalSha256;
  let baselinePath = path.join(baselines, 'app_' + version.replace(/[^\w.-]/g, '_') + '_' + baselineSha256.slice(0, 8) + '.asar.orig');
  const external = path.join(p.home, 'ad-astra-main.js');
  const main = fs.existsSync(external) ? fs.readFileSync(external) : STUB;
  if (mounted || /astra-engine-attach-v1|agy-theme-attach-v2/.test(source.utils)) {
    // Upgrade an old mount only from its recorded pristine archive.
    if (!force && main === STUB) return { state: 'skipped', message: 'Waiting for external mount assets' };
    const state = JSON.parse(fs.readFileSync(p.state, 'utf8'));
    check(state.version === version && state.patched_sha256 === expectedOriginalSha256, 'Unrecognized previous patch');
    baselinePath = state.baseline_path;
    baselineSha256 = state.baseline_sha256;
    const baseline = fs.readFileSync(baselinePath);
    check(hash(baseline) === baselineSha256, 'Invalid archived baseline');
    source = verifyAsar(baseline, resources);
  }
  check(main.includes('exports.attach'), 'Invalid external mount module');
  const bytes = build(source, main);
  if (baselineSha256 === expectedOriginalSha256 && !fs.existsSync(baselinePath)) atomic(baselinePath, raw);
  check(fileHash(baselinePath) === baselineSha256, 'Baseline verification failed');
  const job = { asarPath, version, expectedOriginalSha256, patchedSha256: hash(bytes),
    baselinePath, baselineSha256, mainJsSha256: hash(main) };
  const tmp = prepare(job, bytes);
  try {
    if (apply(p, job, tmp)) {
      clearStage(p);
      return applied;
    }
  } finally { fs.rmSync(tmp, { force: true }); }
  fs.mkdirSync(p.stage, { recursive: true });
  atomic(p.candidate, bytes);
  check(fileHash(p.candidate) === job.patchedSha256, 'Staged digest mismatch');
  atomic(p.pending, job);
  if (!lock(p.swapLock)) return staged;
  fs.unlinkSync(p.swapLock);
  return launchSwap(p, install);
}

export function ensureAutoInjectOnStartup(options: InjectOptions = {}): Status {
  try {
    const install = options.installDir || findInstalledInstallDir();
    if (!install) return status = { state: 'skipped', message: 'Antigravity installation not found' };
    const p = paths(path.resolve(options.homeDir || getAdAstraHome()));
    fs.mkdirSync(p.home, { recursive: true });
    if (!lock(p.lock)) return status = { state: 'skipped', message: 'Patch already in progress' };
    try { status = inject(path.resolve(install), p, options.force); }
    finally { fs.unlinkSync(p.lock); }
  } catch (error) {
    status = { state: 'error', message: String(error) };
  }
  return getAutoInjectStatus();
}
