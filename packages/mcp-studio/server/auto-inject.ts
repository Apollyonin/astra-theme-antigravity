import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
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
  return { home, stage, candidate: path.join(stage, 'app.asar.patched'), pending: path.join(stage, 'pending.json'),
    state: path.join(home, 'state.json'), lock: path.join(home, 'patch.lock') };
}
type Paths = ReturnType<typeof paths>;

function lock(file: string) {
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

export async function runPendingSwap() {
  const p = paths(getAdAstraHome());
  const swapLock = path.join(p.stage, 'swap.lock');
  if (!lock(swapLock)) return;
  let tmp = '';
  let preparedHash = '';
  try {
    const deadline = Date.now() + 30 * 60_000;
    while (Date.now() < deadline) {
      await delay(2000);
      if (!lock(p.lock)) continue;
      try {
        if (!fs.existsSync(p.pending)) return;
        const job: Pending = JSON.parse(fs.readFileSync(p.pending, 'utf8'));
        const install = findInstalledInstallDir();
        check(install && path.join(install, 'resources', 'app.asar') === job.asarPath, 'Install path changed');
        if (fileHash(job.asarPath) !== job.expectedOriginalSha256) {
          clearStage(p);
          return;
        }
        if (!tmp || preparedHash !== job.patchedSha256) {
          if (tmp) fs.rmSync(tmp, { force: true });
          tmp = prepare(job, fs.readFileSync(p.candidate));
          preparedHash = job.patchedSha256;
        }
        if (apply(p, job, tmp)) {
          clearStage(p);
          return;
        }
      } catch (err) {
        if (!locked(err)) throw err;
      } finally { fs.unlinkSync(p.lock); }
    }
  } finally {
    fs.unlinkSync(swapLock);
    if (tmp) fs.rmSync(tmp, { force: true });
  }
}

function inject(install: string, p: Paths): Status {
  const resources = path.join(install, 'resources');
  const asarPath = path.join(resources, 'app.asar');
  const raw = fs.readFileSync(asarPath);
  const expectedOriginalSha256 = hash(raw);
  let source = verifyAsar(raw, resources);
  const mounted = source.entries.get(MAIN)?.blob;
  if (source.utils.includes(SNIPPET) && mounted?.includes('EXTERNAL_MAIN_FILE')) {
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
    if (main === STUB) return { state: 'skipped', message: 'Waiting for external mount assets' };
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
      return { state: 'applied_now', message: 'Verified mount installed. Restart Antigravity to activate.' };
    }
  } finally { fs.rmSync(tmp, { force: true }); }
  fs.mkdirSync(p.stage, { recursive: true });
  atomic(p.candidate, bytes);
  check(fileHash(p.candidate) === job.patchedSha256, 'Staged digest mismatch');
  atomic(p.pending, job);
  const child = spawn(process.execPath, [fileURLToPath(import.meta.url), '--ad-astra-swap'], {
    windowsHide: true, detached: true, stdio: 'ignore',
    env: { ...process.env, AD_ASTRA_HOME: p.home, ANTIGRAVITY_INSTALL_DIR: install },
  });
  child.once('error', err => { status = { state: 'error', message: err.message }; });
  child.unref();
  return { state: 'staged_pending_restart', message: 'Verified mount staged. Close Antigravity to finish.' };
}

export function ensureAutoInjectOnStartup(options: { installDir?: string; homeDir?: string } = {}): Status {
  try {
    const install = options.installDir || findInstalledInstallDir();
    if (!install) return status = { state: 'skipped', message: 'Antigravity installation not found' };
    const p = paths(path.resolve(options.homeDir || getAdAstraHome()));
    fs.mkdirSync(p.home, { recursive: true });
    if (!lock(p.lock)) return status = { state: 'skipped', message: 'Patch already in progress' };
    try { status = inject(path.resolve(install), p); }
    finally { fs.unlinkSync(p.lock); }
  } catch (error) {
    status = { state: 'error', message: String(error) };
  }
  return getAutoInjectStatus();
}
