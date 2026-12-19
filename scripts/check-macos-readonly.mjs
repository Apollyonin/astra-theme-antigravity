import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildSync } from 'esbuild';

// Isolated regression: a macOS .app bundle is never written, stale pending jobs
// are discarded, and runtime status reports read-only instead of a false patch.
const root = fs.mkdtempSync(join(tmpdir(), 'astra-macos-readonly-'));
const home = join(root, 'home');
const app = join(root, 'Antigravity.app');
const contents = join(app, 'Contents');
const resources = join(contents, 'Resources');
const asar = join(resources, 'app.asar');
const stage = join(home, 'staged');
const pending = join(stage, 'pending.json');

function fixture() {
  const blob = Buffer.from('function open() {\n    registerWindowWebContents(win, hubContents);\n}\n');
  const json = Buffer.from(JSON.stringify({ files: { dist: { files: {
    'utils.js': { size: blob.length, offset: '0' },
  } } } }));
  const inner = Math.ceil((json.length + 4) / 4) * 4;
  const header = Buffer.alloc(12 + inner);
  [4, inner + 4, inner, json.length].forEach((n, i) => header.writeUInt32LE(n, i * 4));
  json.copy(header, 16);
  return Buffer.concat([header, blob]);
}

try {
  fs.mkdirSync(resources, { recursive: true });
  const pristine = fixture();
  fs.writeFileSync(asar, pristine);
  process.env.AD_ASTRA_HOME = home;
  process.env.ANTIGRAVITY_INSTALL_DIR = app;

  const outfile = join(root, 'checks.mjs');
  buildSync({
    stdin: {
      resolveDir: resolve('packages/mcp-studio/server'),
      contents: "export * from './auto-inject.ts'; export { readRuntimeStatus } from './config-store.ts'; export { findInstalledLayout, resolveInstallLayout } from './runtime-paths.ts';",
    },
    outfile,
    platform: 'node',
    bundle: true,
    format: 'esm',
  });
  const mod = await import(pathToFileURL(outfile));
  const {
    ensureAutoInjectOnStartup: inject,
    runPendingSwap,
    readRuntimeStatus,
    findInstalledLayout,
    resolveInstallLayout,
  } = mod;

  for (const candidate of [app, contents, resources, asar]) {
    const layout = resolveInstallLayout(candidate);
    assert.equal(layout.readOnly, true, String(candidate));
    assert.equal(layout.installDir, contents);
    assert.equal(layout.resourcesDir, resources);
  }
  assert.equal(findInstalledLayout().asarPath, asar);

  const status = inject();
  assert.equal(status.state, 'macos_read_only');
  assert.match(status.message, /read-only/i);
  assert.deepEqual(fs.readFileSync(asar), pristine);
  assert.ok(!fs.existsSync(stage), 'no staging area may be created');
  assert.ok(!fs.existsSync(join(home, 'baselines')), 'no baseline may be copied');

  fs.mkdirSync(stage, { recursive: true });
  fs.writeFileSync(join(stage, 'app.asar.patched'), Buffer.from('not a real candidate'));
  fs.writeFileSync(pending, JSON.stringify({
    asarPath: asar,
    version: '2.42.0+test',
    expectedOriginalSha256: 'a'.repeat(64),
    patchedSha256: 'b'.repeat(64),
    baselinePath: join(home, 'baselines', 'missing.asar.orig'),
    baselineSha256: 'c'.repeat(64),
    mainJsSha256: 'd'.repeat(64),
  }));
  fs.writeFileSync(join(stage, 'swap.status.json'), JSON.stringify({
    pid: process.pid, phase: 'waiting', attempt: 0,
    startedAt: new Date().toISOString(), lastAttemptAt: new Date().toISOString(),
    deadlineAt: new Date().toISOString(),
  }));

  await runPendingSwap({ homeDir: home, installDir: app });
  assert.ok(!fs.existsSync(pending), 'stale pending job must be removed');
  assert.ok(!fs.existsSync(join(stage, 'app.asar.patched')), 'stale candidate must be removed');
  const swap = JSON.parse(fs.readFileSync(join(stage, 'swap.status.json'), 'utf8'));
  assert.equal(swap.phase, 'aborted');
  assert.deepEqual(fs.readFileSync(asar), pristine);
  assert.deepEqual(fs.readdirSync(resources), ['app.asar'], 'bundle must stay byte-clean');

  const runtime = readRuntimeStatus();
  assert.equal(runtime.asarPatched, false);
  assert.equal(runtime.asarReadOnly, true);
  assert.equal(runtime.autoInjectState, 'macos_read_only');
  assert.equal(inject({ force: true }).state, 'macos_read_only');

  // A custom install path whose Resources is a link into the .app must be
  // detected as read-only from the realpath, and stale staging that targets it
  // must be cleared without writing through the link.
  const linked = join(root, 'linked-install');
  fs.mkdirSync(linked, { recursive: true });
  fs.symlinkSync(resources, join(linked, 'Resources'), process.platform === 'win32' ? 'junction' : 'dir');
  const linkedAsar = join(linked, 'Resources', 'app.asar');
  for (const candidate of [linked, join(linked, 'Resources'), linkedAsar]) {
    const layout = resolveInstallLayout(candidate);
    assert.ok(layout, `layout for ${candidate}`);
    assert.equal(layout.readOnly, true, `linked layout must be read-only for ${candidate}`);
  }
  process.env.ANTIGRAVITY_INSTALL_DIR = linked;
  assert.equal(findInstalledLayout().readOnly, true);
  assert.equal(inject({ force: true }).state, 'macos_read_only');
  assert.deepEqual(fs.readFileSync(asar), pristine);

  fs.writeFileSync(join(stage, 'app.asar.patched'), Buffer.from('stale linked candidate'));
  fs.writeFileSync(pending, JSON.stringify({
    asarPath: linkedAsar,
    version: '2.42.0+test',
    expectedOriginalSha256: 'a'.repeat(64),
    patchedSha256: 'b'.repeat(64),
    baselinePath: join(home, 'baselines', 'missing.asar.orig'),
    baselineSha256: 'c'.repeat(64),
    mainJsSha256: 'd'.repeat(64),
  }));
  await runPendingSwap({ homeDir: home, installDir: linked });
  assert.ok(!fs.existsSync(pending), 'linked stale pending job must be removed');
  assert.ok(!fs.existsSync(join(stage, 'app.asar.patched')), 'linked stale candidate must be removed');
  assert.deepEqual(fs.readFileSync(asar), pristine);
  assert.deepEqual(fs.readdirSync(resources), ['app.asar'], 'link must not reach into the bundle');

  console.log('PASS macOS .app read-only status, stale-pending cleanup and byte-clean bundle');
  console.log('PASS symlinked install path resolves read-only and is never written');
} finally {
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 10 });
}
