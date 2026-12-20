import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { Script } from 'node:vm';
import { findInstalledLayout, getAdAstraHome, isReadOnlyAsarPath, resolveInstallLayout } from './runtime-paths.js';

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

// Antigravity keeps app.asar open while it runs, and a quick restart can release
// the file for only a few hundred milliseconds. Renames are cheap and atomic, so
// the swapper hammers the rename alone (stat + rename) and never re-hashes the
// archive in the hot loop.
const SWAP_FAST_MS = 75;
const SWAP_SLOW_MS = 300;
const SWAP_HOT_MS = 3 * 60_000;
const SWAP_DEADLINE_MS = 12 * 60 * 60_000;

const STUB = Buffer.from([
  "exports.attach = function(wc) {",
  "  const EXTERNAL_MAIN_FILE = require('node:path').join(require('node:os').homedir(), '.gemini', 'antigravity', 'ad-astra', 'ad-astra-main.js');",
  "  try { const id = require.resolve(EXTERNAL_MAIN_FILE); delete require.cache[id]; require(id).attach(wc); } catch {}",
  "};",
].join('\n'));

type Status = {
  state: 'patched' | 'applied_now' | 'staged_pending_restart' | 'macos_read_only' | 'skipped' | 'error';
  message: string;
  attempts?: number;
  lastError?: string;
  workerAlive?: boolean;
};
let status: Status = { state: 'skipped', message: 'Startup check pending' };
export function getAutoInjectStatus(): Status { return { ...status }; }

const READ_ONLY_MESSAGE =
  'macOS .app bundle: Ad Astra keeps the signed official application read-only. ' +
  'Build and launch a signed copy in your user folder with packages/deployer/macos_offline_build.py instead.';
const READ_ONLY_PATCHED_MESSAGE =
  'Verified mount detected in a signed .app bundle; Ad Astra keeps .app bundles read-only and will not rewrite them.';

function readOnlyStatus(): Status {
  return { state: 'macos_read_only', message: READ_ONLY_MESSAGE };
}

type Entry = {
  files?: Record<string, Entry>;
  unpacked?: boolean;
  offset?: string;
  size?: number;
  integrity?: { algorithm: string; hash: string; blockSize: number; blocks: string[] };
};
type Pending = {
  // Preserve the pre-build snapshot across deferred swaps. Older jobs stay strict.
  baselineMissing?: [string, string][];
  asarPath: string; version: string; expectedOriginalSha256: string; patchedSha256: string;
  baselinePath: string; baselineSha256: string; mainJsSha256: string;
};
type SwapPhase = 'waiting' | 'applied' | 'aborted' | 'error';
type SwapStatus = {
  pid: number; phase: SwapPhase; attempt: number; startedAt: string; lastAttemptAt: string;
  deadlineAt: string; message?: string; lastError?: string;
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

function verifyAsar(raw: Buffer, resources: string, baselineMissing?: Map<string, string>) {
  const missing = new Map<string, string>();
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
        const stat = fs.statSync(path.join(resources, 'app.asar.unpacked', rel), { throwIfNoEntry: false });
        if (!stat) {
          const metadata = JSON.stringify(entry);
          if (baselineMissing) check(baselineMissing.get(rel) === metadata, 'Missing unpacked file ' + rel);
          else missing.set(rel, metadata);
        } else check(stat.isFile(), 'Invalid unpacked file ' + rel);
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
  return { header, entries, utils, missing };
}

function isCleanMount(source: ReturnType<typeof verifyAsar>) {
  const dist = source.header.files?.dist?.files ?? {};
  return !source.utils.includes(SNIPPET) &&
    !/astra-engine-attach-v1|agy-theme-attach-v2/.test(source.utils) &&
    !dist['ad-astra-main.js'] && !dist['astra-engine-main.js'] && !dist['custom-theme-main.js'];
}

function build(source: ReturnType<typeof verifyAsar>, main: Buffer) {
  const { header, entries, utils } = source;
  check(isCleanMount(source), 'Refusing to archive an already modified baseline');
  check(utils.split(ANCHOR).length === 2, 'Expected exactly one window registration anchor');
  const patched = utils.replace(ANCHOR, ANCHOR + SNIPPET);
  new Script(patched, { filename: UTILS });
  new Script(main.toString('utf8'), { filename: MAIN });
  entries.get(UTILS)!.blob = Buffer.from(patched);
  const dist = header.files!.dist.files!;
  const entry: Entry = { size: main.length };
  dist[MAIN.slice(MAIN.indexOf('/') + 1)] = entry;
  entries.set(MAIN, { entry, blob: main });
  let offset = 0;
  const blobs = [];
  for (const { entry: item, blob } of entries.values()) {
    item.size = blob.length;
    item.offset = String(offset);
    item.integrity = integrity(blob);
    delete item.unpacked;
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

// Cleanup must never turn a successful swap into a reported failure.
function discard(file: string) {
  try { fs.rmSync(file, { force: true }); } catch { /* retried by the next job */ }
}

function atomic(file: string, data: Buffer | object) {
  const tmp = file + '.' + randomUUID();
  try {
    fs.writeFileSync(tmp, Buffer.isBuffer(data) ? data : JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
    fs.renameSync(tmp, file);
  } finally { discard(tmp); }
}

function paths(home: string) {
  const stage = path.join(home, 'staged');
  return { home, stage, swapLock: path.join(stage, 'swap.lock'), candidate: path.join(stage, 'app.asar.patched'),
    pending: path.join(stage, 'pending.json'), swapStatus: path.join(stage, 'swap.status.json'),
    state: path.join(home, 'state.json'), lock: path.join(home, 'patch.lock') };
}
type Paths = ReturnType<typeof paths>;

function safeUnlink(file: string) {
  try { fs.unlinkSync(file); } catch { /* already released */ }
}

function pidAlive(pid: number) {
  if (!Number.isSafeInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; }
  catch (err) { return (err as NodeJS.ErrnoException).code === 'EPERM'; }
}

export function lock(file: string) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try { fs.writeFileSync(file, String(process.pid), { flag: 'wx' }); return true; }
    catch (err) { if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err; }
    let owner = NaN;
    try { owner = Number(fs.readFileSync(file, 'utf8')); }
    catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') continue;
      throw err;
    }
    if (Number.isSafeInteger(owner) && owner > 0 && pidAlive(owner)) return false;
    // An interrupted server or helper must not disable future startup checks;
    // only reclaim a lock whose owner is gone (or whose pid never reached disk).
    try {
      if (Number.isSafeInteger(owner) && owner > 0) {
        if (Number(fs.readFileSync(file, 'utf8')) === owner) fs.unlinkSync(file);
      } else if (Date.now() - fs.statSync(file).mtimeMs > 30_000) {
        fs.unlinkSync(file);
      }
    } catch { /* another process already reclaimed the stale lock */ }
  }
  return false;
}

function locked(err: unknown) {
  return ['EPERM', 'EBUSY', 'EACCES'].includes((err as NodeJS.ErrnoException).code || '');
}

function targetSignature(file: string): string | null {
  try {
    const stat = fs.statSync(file);
    return [stat.dev, stat.ino, stat.size, stat.mtimeMs, stat.ctimeMs].join(':');
  } catch { return null; }
}

function normalize(file: string) {
  const resolved = path.resolve(file);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function readJsonFile<T>(file: string): T | null {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) as T; }
  catch { return null; }
}

function readSwapStatus(p: Paths): SwapStatus | null {
  return readJsonFile<SwapStatus>(p.swapStatus);
}

function writeSwapStatus(p: Paths, swap: SwapStatus) {
  try {
    fs.mkdirSync(p.stage, { recursive: true });
    atomic(p.swapStatus, swap);
  } catch { /* Diagnostics must never block a verified swap. */ }
}

function readExternalMain(home: string): Buffer | null {
  try {
    const data = fs.readFileSync(path.join(home, 'ad-astra-main.js'));
    return data.length > 0 && data.length <= 8 * 1024 * 1024 && data.includes('exports.attach') ? data : null;
  } catch { return null; }
}

function prepare(job: Pending, bytes: Buffer): string {
  check(!isReadOnlyAsarPath(job.asarPath), 'Refusing to write inside a macOS .app bundle');
  const tmp = job.asarPath + '.astra-' + randomUUID();
  try {
    fs.writeFileSync(tmp, bytes, { flag: 'wx' });
    const candidate = fs.readFileSync(tmp);
    check(hash(candidate) === job.patchedSha256, 'Candidate digest changed');
    const verified = verifyAsar(candidate, path.dirname(job.asarPath), new Map(job.baselineMissing));
    check(verified.utils.includes(SNIPPET) && hash(verified.entries.get(MAIN)!.blob) === job.mainJsSha256,
      'Invalid candidate mount');
    check(fileHash(job.baselinePath) === job.baselineSha256, 'Baseline digest changed');
    return tmp;
  } catch (err) {
    discard(tmp);
    throw err;
  }
}

function recordApplied(p: Paths, job: Pending) {
  const data = {
    patcher_version: 3, version: job.version, baseline_path: job.baselinePath,
    baseline_sha256: job.baselineSha256, patched_sha256: job.patchedSha256,
    main_js_sha256: job.mainJsSha256, strip_legacy: true, updated_at: new Date().toISOString(),
  };
  try { atomic(p.state, data); }
  catch {
    // The archive is already the patched build; losing the record would make a
    // later startup refuse to re-patch, so fall back to a plain write.
    try { fs.writeFileSync(p.state, JSON.stringify(data, null, 2) + '\n'); } catch { /* reported by verify */ }
  }
}

// Only the final same-directory rename may change the live archive.
function apply(p: Paths, job: Pending, tmp: string): boolean {
  check(!isReadOnlyAsarPath(job.asarPath), 'Refusing to write inside a macOS .app bundle');
  check(fileHash(tmp) === job.patchedSha256, 'Candidate changed during patch');
  check(fileHash(job.baselinePath) === job.baselineSha256, 'Baseline changed during patch');
  check(fileHash(job.asarPath) === job.expectedOriginalSha256, 'Antigravity changed during patch');
  try { fs.renameSync(tmp, job.asarPath); }
  catch (err) { if (locked(err)) return false; throw err; }
  check(fileHash(job.asarPath) === job.patchedSha256, 'Installed archive digest changed');
  recordApplied(p, job);
  return true;
}

// Hot-loop variant: the caller already verified the candidate, and only a cheap
// stat runs before each atomic rename attempt. Full hashes happen once per job,
// when the archive visibly changes, and after a successful swap.
function tryApply(p: Paths, job: Pending, tmp: string): 'applied' | 'locked' {
  try { fs.renameSync(tmp, job.asarPath); }
  catch (err) { if (locked(err)) return 'locked'; throw err; }
  check(fileHash(job.asarPath) === job.patchedSha256, 'Installed archive digest changed');
  recordApplied(p, job);
  return 'applied';
}

function clearStage(p: Paths, job?: Pending) {
  if (job) {
    const pending = readJsonFile<Pending>(p.pending);
    if (pending && pending.patchedSha256 !== job.patchedSha256) return;
  }
  discard(p.pending);
  discard(p.candidate);
}

// Old betas could stage a patch for /Applications/Antigravity.app. macOS .app
// bundles are read-only now, so drop such jobs instead of reporting them as
// pending or letting a worker write into the signed bundle.
function clearReadOnlyStage(p: Paths): boolean {
  const pending = readJsonFile<Pending>(p.pending);
  if (!pending || !isReadOnlyAsarPath(pending.asarPath)) return false;
  discard(p.pending);
  discard(p.candidate);
  try {
    const swap = readSwapStatus(p);
    if (swap && swap.phase === 'waiting') {
      writeSwapStatus(p, { ...swap, phase: 'aborted', message: 'Read-only .app bundle' });
    }
  } catch { /* diagnostics only */ }
  return true;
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

function stagedWithProgress(p: Paths): Status {
  const swap = readSwapStatus(p);
  const attempts = swap?.attempt ?? 0;
  const workerAlive = Boolean(swap && swap.phase === 'waiting' && pidAlive(swap.pid));
  const suffix = attempts ? ` (${attempts} unlock attempt${attempts === 1 ? '' : 's'})` : '';
  return {
    state: 'staged_pending_restart',
    message: workerAlive
      ? `Verified patch staged${suffix}; it applies the moment Antigravity releases app.asar.`
      : 'Verified patch staged; the swap worker is idle and will be restarted on next launch.',
    attempts,
    lastError: swap?.lastError,
    workerAlive,
  };
}

function launchSwap(p: Paths, install: string): Status {
  const args = [fileURLToPath(import.meta.url), '--ad-astra-swap', '--home', p.home, '--install', install];
  safeUnlink(p.swapStatus);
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
      return stagedWithProgress(p);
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
  return stagedWithProgress(p);
}

function ensureWorker(p: Paths, install: string): Status {
  if (!lock(p.swapLock)) return stagedWithProgress(p);
  safeUnlink(p.swapLock);
  return launchSwap(p, install);
}

// A stale or damaged pending job must never override live status.
function matchingPending(p: Paths, target: string, digest?: string): Pending | undefined {
  if (!fs.existsSync(p.pending) || isReadOnlyAsarPath(target)) return;
  try {
    const job: Pending = JSON.parse(fs.readFileSync(p.pending, 'utf8'));
    if (job.asarPath === target && job.expectedOriginalSha256 === (digest ?? fileHash(target)) &&
        job.patchedSha256 === fileHash(p.candidate) && job.baselineSha256 === fileHash(job.baselinePath)) return job;
  } catch { /* Incomplete or stale staging is not a usable patch. */ }
}

export function runtimeInjectStatus(home: string, install: string | null, patched: boolean): Status {
  if (install) {
    const layout = resolveInstallLayout(install);
    if (layout?.readOnly) {
      return patched
        ? { state: 'patched', message: READ_ONLY_PATCHED_MESSAGE }
        : readOnlyStatus();
    }
    const p = paths(home);
    if (matchingPending(p, layout?.asarPath ?? path.join(install, 'resources', 'app.asar'))) {
      return stagedWithProgress(p);
    }
  }
  if (status.state === 'staged_pending_restart') {
    return patched ? { state: 'patched', message: 'Mount installed' } : { state: 'skipped', message: 'No matching staged patch' };
  }
  return getAutoInjectStatus();
}

export async function runPendingSwap(options: InjectOptions = {}) {
  const p = paths(path.resolve(options.homeDir || getAdAstraHome()));
  const layout = options.installDir ? resolveInstallLayout(options.installDir) : findInstalledLayout();
  const install = layout?.installDir ?? null;
  if (layout?.readOnly) {
    clearReadOnlyStage(p);
    logSwap(p, 'finished: read-only .app target');
    return;
  }
  if (!lock(p.swapLock)) return;
  const startedAt = Date.now();
  const deadline = startedAt + SWAP_DEADLINE_MS;
  let swap: SwapStatus = {
    pid: process.pid, phase: 'waiting', attempt: 0,
    startedAt: new Date(startedAt).toISOString(), lastAttemptAt: new Date(startedAt).toISOString(),
    deadlineAt: new Date(deadline).toISOString(),
  };
  writeSwapStatus(p, swap);
  logSwap(p, 'worker pid=' + process.pid + ' poll=' + SWAP_FAST_MS + 'ms');
  let job: Pending | null = null;
  let jobRaw = '';
  let tmp = '';
  let preparedHash = '';
  let targetSig = '';
  let candidateSig = '';
  let baselineSig = '';
  let prepareFailures = 0;
  let lastStatusWrite = 0;
  let lastLoggedAttempt = 0;
  try {
    while (Date.now() < deadline) {
      if (!fs.existsSync(p.pending)) { logSwap(p, 'finished: no pending job'); return; }
      let rawPending: string;
      try { rawPending = fs.readFileSync(p.pending, 'utf8'); }
      catch (err) {
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') { logSwap(p, 'finished: no pending job'); return; }
        throw err;
      }
      if (rawPending !== jobRaw) {
        preparedHash = '';
        try { job = JSON.parse(rawPending) as Pending; } catch { job = null; }
        jobRaw = rawPending;
      }
      if (!job) { await delay(SWAP_FAST_MS); continue; }
      if (isReadOnlyAsarPath(job.asarPath)) {
        logSwap(p, 'finished: pending job targets a read-only .app bundle');
        swap = { ...swap, phase: 'aborted', message: 'Read-only .app bundle' };
        writeSwapStatus(p, swap);
        clearStage(p, job);
        return;
      }
      if (!install || !layout || normalize(layout.asarPath) !== normalize(job.asarPath)) {
        logSwap(p, 'finished: install path changed');
        swap = { ...swap, phase: 'aborted', message: 'Antigravity install path changed' };
        writeSwapStatus(p, swap);
        return;
      }
      const currentSig = targetSignature(job.asarPath);
      if (currentSig === null) { await delay(SWAP_FAST_MS); continue; }
      if (!tmp || preparedHash !== job.patchedSha256) {
        let bytes: Buffer;
        try { bytes = fs.readFileSync(p.candidate); }
        catch (err) {
          if ((err as NodeJS.ErrnoException).code === 'ENOENT') { await delay(SWAP_FAST_MS); continue; }
          throw err;
        }
        if (tmp) discard(tmp);
        try {
          tmp = prepare(job, bytes);
        } catch (err) {
          prepareFailures += 1;
          logSwap(p, 'prepare retry ' + prepareFailures + ': ' + (err as Error).message);
          if (prepareFailures > 4) throw err;
          job = null; jobRaw = '';
          await delay(SWAP_FAST_MS);
          continue;
        }
        prepareFailures = 0;
        // Verify the target once per prepared candidate, then trust its stat.
        if (fileHash(job.asarPath) !== job.expectedOriginalSha256) {
          logSwap(p, 'finished: target changed before prepare');
          swap = { ...swap, phase: 'aborted', message: 'Antigravity archive changed' };
          writeSwapStatus(p, swap);
          clearStage(p, job);
          return;
        }
        candidateSig = targetSignature(tmp) ?? '';
        baselineSig = targetSignature(job.baselinePath) ?? '';
        preparedHash = job.patchedSha256;
        targetSig = targetSignature(job.asarPath) ?? '';
      } else if (currentSig !== targetSig) {
        // Something touched the archive (host update or another patcher).
        if (fileHash(job.asarPath) !== job.expectedOriginalSha256) {
          logSwap(p, 'finished: target changed while waiting');
          swap = { ...swap, phase: 'aborted', message: 'Antigravity archive changed' };
          writeSwapStatus(p, swap);
          clearStage(p, job);
          return;
        }
        targetSig = currentSig;
      }
      swap = { ...swap, attempt: swap.attempt + 1, lastAttemptAt: new Date().toISOString() };
      if (swap.attempt === 1 || swap.attempt - lastLoggedAttempt >= 60) {
        lastLoggedAttempt = swap.attempt;
        logSwap(p, 'poll=locked attempt=' + swap.attempt);
      }
      check(targetSignature(tmp) === candidateSig && targetSignature(job.baselinePath) === baselineSig, 'Staged files changed while waiting');
      if (!lock(p.lock)) { await delay(SWAP_FAST_MS); continue; }
      try {
        if (!fs.existsSync(p.pending) || fs.readFileSync(p.pending, 'utf8') !== jobRaw ||
            targetSignature(job.asarPath) !== targetSig) continue;
        if (tryApply(p, job, tmp) === 'applied') {
          logSwap(p, 'finished: verified swap applied');
          swap = { ...swap, phase: 'applied', message: 'Applied verified patch' };
          writeSwapStatus(p, swap);
          clearStage(p, job);
          return;
        }
      } finally { safeUnlink(p.lock); }
      if (Date.now() - lastStatusWrite >= 5000) { lastStatusWrite = Date.now(); writeSwapStatus(p, swap); }
      await delay(Date.now() - startedAt < SWAP_HOT_MS ? SWAP_FAST_MS : SWAP_SLOW_MS);
    }
    logSwap(p, 'timeout waiting for unlock');
    swap = { ...swap, phase: 'error', message: 'Timed out waiting for Antigravity to release app.asar' };
    writeSwapStatus(p, swap);
  } catch (err) {
    logSwap(p, 'error: ' + err);
    swap = { ...swap, phase: 'error', message: String(err) };
    writeSwapStatus(p, swap);
    throw err;
  } finally {
    safeUnlink(p.swapLock);
    if (tmp) discard(tmp);
  }
}

const applied: Status = { state: 'applied_now', message: 'Verified mount installed. Restart Antigravity to activate.' };

function inject(install: string, p: Paths, force = false): Status {
  const layout = resolveInstallLayout(install);
  if (!layout) throw new Error('Unrecognized Antigravity installation layout: ' + install);
  if (layout.readOnly) return readOnlyStatus();
  const resources = layout.resourcesDir;
  const asarPath = layout.asarPath;
  const raw = fs.readFileSync(asarPath);
  const expectedOriginalSha256 = hash(raw);
  let source = verifyAsar(raw, resources);
  const shell = path.join(install, 'version');
  const shellVersion = (fs.existsSync(shell) && fs.readFileSync(shell, 'utf8').trim()) || 'unknown';
  const appVersion = JSON.parse(source.entries.get('package.json')?.blob.toString() || '{}').version;
  const version = appVersion ? appVersion + '+' + shellVersion : shellVersion;

  const external = readExternalMain(p.home);
  const externalSha = external ? hash(external) : '';
  const pending = matchingPending(p, asarPath, expectedOriginalSha256);

  // Recover an already verified staging job; only a changed external mount (or an
  // explicit force after such a change) warrants rebuilding the candidate.
  if (!force && pending && (!external || pending.mainJsSha256 === externalSha)) {
    if (!lock(p.swapLock)) return stagedWithProgress(p);
    safeUnlink(p.swapLock);
    let tmp = '';
    try {
      tmp = prepare(pending, fs.readFileSync(p.candidate));
      if (!apply(p, pending, tmp)) {
        discard(tmp);
        return launchSwap(p, install);
      }
      logSwap(p, 'finished: recovered staged patch', true);
      clearStage(p, pending);
      return applied;
    } catch (err) {
      logSwap(p, 'recovery skipped: ' + err);
      if (tmp) discard(tmp);
    }
  }

  const mountedMain = source.entries.get(MAIN)?.blob;
  const stubMounted = Boolean(mountedMain && mountedMain.includes('EXTERNAL_MAIN_FILE'));
  if (stubMounted && !external && !mountedMain?.equals(STUB)) {
    return { state: 'skipped', message: 'External mount module missing; deploy ad-astra-main.js and re-inject' };
  }
  if (mountedMain && source.utils.includes(SNIPPET)) {
    const state = readJsonFile<Record<string, unknown>>(p.state);
    const recorded = Boolean(state && state.version === version &&
      state.patched_sha256 === expectedOriginalSha256 && state.main_js_sha256 === hash(mountedMain));
    // A same-version archive is only "already mounted" when it matches its own
    // recorded build and still embeds the current external module.
    const embeddedCurrent = !external || hash(mountedMain) === externalSha;
    if (recorded && embeddedCurrent) {
      return { state: 'patched', message: 'Verified mount already installed' };
    }
  }

  const main = external || mountedMain || STUB;
  check(main.includes('exports.attach'), 'Invalid external mount module');

  const baselines = path.join(p.home, 'baselines');
  fs.mkdirSync(baselines, { recursive: true });
  let baselineSha256 = expectedOriginalSha256;
  let baselinePath = path.join(baselines, 'app_' + version.replace(/[^\w.-]/g, '_') + '_' + baselineSha256.slice(0, 8) + '.asar.orig');
  if (mountedMain) {
    const state = readJsonFile<Record<string, unknown>>(p.state);
    const declared = typeof state?.baseline_path === 'string' ? state.baseline_path : '';
    const declaredOk = Boolean(state && state.version === version && state.patched_sha256 === expectedOriginalSha256 &&
      typeof state.baseline_sha256 === 'string' && declared && fs.existsSync(declared));
    if (declaredOk) {
      baselinePath = declared;
      baselineSha256 = state!.baseline_sha256 as string;
    } else {
      // A lost or stale state.json must not force a reinstall: recover any
      // archived official baseline of the same build that is still a clean mount.
      const safeVer = version.replace(/[^\w.-]/g, '_');
      const recoverable = fs.readdirSync(baselines)
        .filter(name => name.startsWith('app_' + safeVer + '_') && name.endsWith('.asar.orig'))
        .slice(0, 8);
      let recovered = '';
      for (const name of recoverable) {
        const candidate = path.join(baselines, name);
        try {
          const blob = fs.readFileSync(candidate);
          const parsed = verifyAsar(blob, resources);
          const candidateVersion = JSON.parse(parsed.entries.get('package.json')?.blob.toString() || '{}').version;
          if (isCleanMount(parsed) &&
              (candidateVersion ? candidateVersion + '+' + shellVersion : shellVersion) === version) {
            // Only accept a recovery baseline that reproduces the installed bytes.
            if (hash(build(parsed, mountedMain)) !== expectedOriginalSha256) continue;
            recovered = candidate;
            baselineSha256 = hash(blob);
            break;
          }
        } catch { /* try the next archived baseline */ }
      }
      if (!recovered) {
        throw new Error('app.asar is already patched but no verified official baseline matches ' + version +
          '; restore the official app.asar (patch_asar.py --restore) or reinstall Antigravity');
      }
      baselinePath = recovered;
    }
    const baseline = fs.readFileSync(baselinePath);
    check(hash(baseline) === baselineSha256, 'Invalid archived baseline');
    source = verifyAsar(baseline, resources);
    check(isCleanMount(source), 'Archived baseline is not a clean official archive');
  }

  const bytes = build(source, main);
  const job: Pending = {
    baselineMissing: [...source.missing],
    asarPath, version, expectedOriginalSha256, patchedSha256: hash(bytes),
    baselinePath, baselineSha256, mainJsSha256: hash(main),
  };
  // Repeated force clicks on the same inputs must not rewrite the staging area.
  if (pending && pending.patchedSha256 === job.patchedSha256 && pending.baselineSha256 === job.baselineSha256 &&
      pending.mainJsSha256 === job.mainJsSha256) {
    return ensureWorker(p, install);
  }
  if (baselineSha256 === expectedOriginalSha256 && !fs.existsSync(baselinePath)) atomic(baselinePath, raw);
  check(fileHash(baselinePath) === baselineSha256, 'Baseline verification failed');

  const tmp = prepare(job, bytes);
  try {
    if (apply(p, job, tmp)) {
      clearStage(p, job);
      return applied;
    }
  } finally { discard(tmp); }

  fs.mkdirSync(p.stage, { recursive: true });
  atomic(p.candidate, bytes);
  check(fileHash(p.candidate) === job.patchedSha256, 'Staged digest mismatch');
  atomic(p.pending, job);
  return ensureWorker(p, install);
}

export function ensureAutoInjectOnStartup(options: InjectOptions = {}): Status {
  try {
    const layout = options.installDir ? resolveInstallLayout(options.installDir) : findInstalledLayout();
    const p = paths(path.resolve(options.homeDir || getAdAstraHome()));
    clearReadOnlyStage(p);
    if (!layout) return status = { state: 'skipped', message: 'Antigravity installation not found' };
    fs.mkdirSync(p.home, { recursive: true });
    if (layout.readOnly) return status = readOnlyStatus();
    if (!lock(p.lock)) {
      const job = matchingPending(p, layout.asarPath);
      return status = job ? stagedWithProgress(p) : { state: 'skipped', message: 'Patch already in progress' };
    }
    try { status = inject(layout.installDir, p, options.force); }
    finally { safeUnlink(p.lock); }
  } catch (error) {
    status = { state: 'error', message: String(error) };
  }
  return getAutoInjectStatus();
}
