import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto, { createHash } from 'node:crypto';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync, gunzipSync } from 'node:zlib';
import { build } from 'esbuild';

class MockApp {
  async connect() {}
  getHostContext() {}
  getHostCapabilities() {}
  async callServerTool({ name, arguments: args }) {
    if (name === 'ad_astra_get_config') return { structuredContent: {
      config: { ...window.defaults, locale: location.hash.slice(1) },
    }};
    if (name === 'ad_astra_check_updates') return { structuredContent: {
      status: this.checked ? 'update_available' : (this.checked = true, 'up_to_date'),
      channel: 'stable', latestVersion: '99.1.2', latestCommitMessage: 'New release',
    }};
    if (name === 'ad_astra_install_update' && args.targetVersion === '99.1.2') {
      window.calls = (window.calls || 0) + 1;
      return new Promise(resolve => { window.finish = ok => resolve({ structuredContent: {
        ok, installedVersion: '99.1.2', errorMessage: ok ? undefined : 'offline',
        releaseUrl: 'https://github.com/Apollyonin/astra-theme-antigravity/releases',
      }}); });
    }
    throw Error(name);
  }
}

const dir = fs.mkdtempSync(join(tmpdir(), 'astra-update-'));
const home = join(dir, 'home');
const plugin = join(dir, 'plugin');
process.env.AD_ASTRA_HOME = home;
process.env.AD_ASTRA_PLUGIN_DIR = plugin;
process.env.USERPROFILE = process.env.HOME = process.env.ANTIGRAVITY_INSTALL_DIR = dir;
delete process.env.AD_ASTRA_TEST_LOCAL_RELEASE_DIR;
const sha = b => createHash('sha256').update(b).digest('hex');
const version = '99.1.2';
const wrapper = 'ad-astra-studio-' + version;
const studioName = 'ad-astra-studio.tar.gz';
const bundleName = 'ad-astra-runtime-v' + version + '.json.gz';
const PINNED_SPKI = 'MCowBQYDK2VwAyEAfiyn61OmThx7xMjW0ReEkEwPQA3m9k5P5bZkFKz2Cdg=';

// Ephemeral test trust anchor. The production signing key is never read here;
// the test build swaps only the pinned-key module for this generated key.
const testKey = crypto.generateKeyPairSync('ed25519');
const forgedKey = crypto.generateKeyPairSync('ed25519');
const spkiOf = pair => pair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
const testSpki = spkiOf(testKey);
const forgedSpki = spkiOf(forgedKey);
const unsignedManifest = manifest => {
  const unsigned = Object.create(null);
  for (const [name, value] of Object.entries(manifest)) if (name !== 'signature') unsigned[name] = value;
  return unsigned;
};
const signManifest = (manifest, key = testKey.privateKey) => ({
  ...manifest,
  signature: crypto.sign(null, Buffer.from(JSON.stringify(unsignedManifest(manifest))), key)
    .toString('base64'),
});
const testReleaseKey = spki => ({
  name: 'test-release-key',
  setup(builder) {
    builder.onResolve({ filter: /(^|\/)release-public-key\.js$/ }, () => ({
      path: 'test-release-public-key', namespace: 'test-release-key',
    }));
    builder.onLoad({ filter: /.*/, namespace: 'test-release-key' }, () => ({
      contents: 'export const RELEASE_PUBLIC_KEY_SPKI_BASE64 = ' + JSON.stringify(spki) + ';',
      loader: 'js',
    }));
  },
});

const oldFetch = globalThis.fetch;
try {
  // The pinned trust anchor is a valid Ed25519 SPKI key and matches the required value.
  const pinnedKeyPath = join(dir, 'pinned-key.mjs');
  await build({ entryPoints: ['packages/mcp-studio/server/release-public-key.ts'], bundle: true,
    platform: 'node', format: 'esm', outfile: pinnedKeyPath });
  const pinnedKey = await import(pathToFileURL(pinnedKeyPath).href);
  assert.equal(pinnedKey.RELEASE_PUBLIC_KEY_SPKI_BASE64, PINNED_SPKI);
  const pinnedSignaturePath = join(dir, 'pinned-signature.mjs');
  await build({ entryPoints: ['packages/mcp-studio/server/release-signature.ts'], bundle: true,
    platform: 'node', format: 'esm', outfile: pinnedSignaturePath });
  const pinnedSignature = await import(pathToFileURL(pinnedSignaturePath).href);
  const pem = pinnedSignature.releasePublicKeyPem();
  assert.ok(pem.startsWith('-----BEGIN PUBLIC KEY-----\n' + PINNED_SPKI + '\n'), pem);
  assert.equal(crypto.createPublicKey(pem).asymmetricKeyType, 'ed25519');
  assert.throws(() => pinnedSignature.releasePublicKeyPem(forgedSpki.replace(/^./, 'A')));

  const server = join(dir, 'updater.mjs');
  await build({ entryPoints: ['packages/mcp-studio/server/updater.ts'], platform: 'node',
    bundle: true, format: 'esm', outfile: server, plugins: [testReleaseKey(testSpki)] });
  const { installLatestUpdate } = await import(pathToFileURL(server).href);
  const checkerPath = join(dir, 'checker.mjs');
  await build({ entryPoints: ['packages/mcp-studio/server/update-checker.ts'], platform: 'node',
    bundle: true, format: 'esm', outfile: checkerPath, plugins: [testReleaseKey(testSpki)] });
  const { checkForUpdates } = await import(pathToFileURL(checkerPath).href);
  const files = { overlay: {}, plugin: {} };
  const hashes = {};
  function add(section, name, data) {
    const sha256 = sha(data);
    files[section][name] = { sha256, base64: Buffer.from(data).toString('base64') };
    hashes[section + '/' + name] = sha256;
    if (section === 'plugin') {
      const file = join(dir, wrapper, name);
      fs.mkdirSync(join(file, '..'), { recursive: true });
      fs.writeFileSync(file, data);
    }
  }
  for (const name of ['overlay.js', 'overlay.css', 'ad-astra-main.js']) add('overlay', name, name);
  add('plugin', 'plugin.json', JSON.stringify({ name: 'ad-astra-studio', version }));
  add('plugin', 'dist/server.mjs', 'server');
  add('plugin', 'dist/studio.html', 'studio');
  execFileSync('tar', ['-czf', join(dir, studioName), '-C', dir, wrapper]);
  const studio = fs.readFileSync(join(dir, studioName));
  const bundle = gzipSync(JSON.stringify({ schemaVersion: 1, version, files }));
  const base = { schemaVersion: 1, version, bundleName, files: hashes,
    bundleSha256: sha(bundle), studioSha256: sha(studio) };
  let manifest = signManifest(base);
  const repo = 'https://github.com/Apollyonin/astra-theme-antigravity/releases/';
  const assets = { [studioName]: studio, [bundleName]: bundle };
  let redirect = false;
  globalThis.fetch = async url => {
    if (redirect && url.endsWith(studioName)) return Response.redirect('https://example.org/invalid');
    if (url.includes('/commits/')) return Response.json({});
    if (url.endsWith('/releases/latest')) return Response.json({
      tag_name: 'v' + version, html_url: repo + 'tag/v' + version,
      assets: ['ad-astra-manifest.json', bundleName, studioName].map(name => ({
        name, browser_download_url: repo + 'download/v' + version + '/' + name,
      })),
    });
    if (url.endsWith('/ad-astra-manifest.json')) return Response.json(manifest);
    const data = assets[url.split('/').pop()];
    assert.ok(data);
    return new Response(data);
  };
  const install = () => installLatestUpdate({ channel: 'stable', targetVersion: version });
  const main = join(home, 'ad-astra-main.js');
  fs.mkdirSync(home, { recursive: true });
  fs.writeFileSync(main, 'old');
  const rejected = async code => {
    const result = await install();
    assert.equal(result.errorCode, code, JSON.stringify(result));
    assert.equal(fs.readFileSync(main, 'utf8'), 'old');
    assert.ok(!fs.existsSync(join(home, 'deploy.json')));
    assert.ok(!fs.existsSync(join(plugin, 'plugin.json')));
  };
  redirect = true;
  await rejected('UNTRUSTED_URL');
  redirect = false;
  assert.equal((await installLatestUpdate({ targetVersion: '99.1.1' })).errorCode, 'INVALID_BUNDLE');

  // A release without a valid Ed25519 signature must never be installed.
  manifest = { ...base };
  await rejected('SIGNATURE_MISSING');
  manifest = { ...base, signature: '' };
  await rejected('SIGNATURE_MISSING');
  manifest = signManifest(base, forgedKey.privateKey);
  await rejected('SIGNATURE_INVALID');
  manifest = { ...signManifest(base), bundleSha256: '0'.repeat(64) };
  await rejected('SIGNATURE_INVALID');
  manifest = { ...signManifest(base), studioSha256: '0'.repeat(64) };
  await rejected('SIGNATURE_INVALID');
  manifest = { ...signManifest(base), files: { ...hashes, 'plugin/dist/server.mjs': '1'.repeat(64) } };
  await rejected('SIGNATURE_INVALID');
  manifest = { ...signManifest({ ...base, version: '99.1.1',
    bundleName: 'ad-astra-runtime-v99.1.1.json.gz' }), version, bundleName };
  await rejected('SIGNATURE_INVALID');
  manifest = { ...base, signature: Buffer.alloc(32).toString('base64') };
  await rejected('SIGNATURE_INVALID');
  manifest = { ...signManifest(base), ['__proto__']: { added: true } };
  await rejected('SIGNATURE_INVALID');
  manifest = { ...base, signature: '%%%not-base64%%%' };
  await rejected('SIGNATURE_INVALID');
  manifest = signManifest(base);
  console.log('PASS pinned key, missing/forged/tampered/cross-version signatures rejected');

  manifest = signManifest({ ...base, bundleSha256: '0'.repeat(64) });
  await rejected('CHECKSUM_MISMATCH');
  assets[bundleName] = Buffer.from('bad gzip');
  manifest = signManifest({ ...base, bundleSha256: sha(assets[bundleName]) });
  await rejected('INVALID_BUNDLE');
  assets[bundleName] = bundle;
  manifest = signManifest({ ...base, studioSha256: '0'.repeat(64) });
  await rejected('CHECKSUM_MISMATCH');
  for (const path of [wrapper + '/../escape', '/absolute', 'C:/escape']) {
    const tar = gunzipSync(studio);
    tar.fill(0, 0, 100).write(path);
    tar.fill(32, 148, 156);
    const sum = tar.subarray(0, 512).reduce((a, b) => a + b, 0);
    tar.write(sum.toString(8).padStart(6, '0') + '\0 ', 148);
    assets[studioName] = gzipSync(tar);
    manifest = signManifest({ ...base, studioSha256: sha(assets[studioName]) });
    await rejected('INVALID_BUNDLE');
  }
  assets[studioName] = studio;
  manifest = signManifest(base);
  fs.mkdirSync(plugin);
  fs.writeFileSync(join(plugin, 'dist'), 'blocked');
  await rejected('WRITE_FAILED');
  assert.equal(fs.existsSync(join(home, 'assets', 'overlay.js')), false);
  fs.unlinkSync(join(plugin, 'dist'));
  const pending = install();
  assert.equal((await install()).errorCode, 'BUSY');
  const result = await pending;
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.installedVersion, version);
  assert.equal(result.needsRestart, true);
  assert.ok(result.updatedPaths.includes(main));
  assert.equal(fs.readFileSync(main, 'utf8'), 'ad-astra-main.js');
  assert.equal(fs.readFileSync(join(plugin, 'dist/studio.html'), 'utf8'), 'studio');
  assert.equal(JSON.parse(fs.readFileSync(join(plugin, 'plugin.json'))).version, version);
  assert.equal(JSON.parse(fs.readFileSync(join(home, 'deploy.json'))).installedVersion, version);
  console.log('PASS install, checksums, gzip, unsafe tar paths, rollback and concurrency');

  // Legacy unsigned releases must still surface update information.
  manifest = { ...base };
  const legacy = await checkForUpdates(undefined, 'stable');
  assert.equal(legacy.status, 'update_available', JSON.stringify(legacy));
  assert.equal(legacy.latestVersion, version);
  assert.equal(legacy.signatureVerified, false);
  manifest = signManifest(base);
  const signed = await checkForUpdates(undefined, 'stable');
  assert.equal(signed.status, 'update_available', JSON.stringify(signed));
  assert.equal(signed.signatureVerified, true);
  manifest = { ...signManifest(base), studioSha256: '0'.repeat(64) };
  const tampered = await checkForUpdates(undefined, 'stable');
  assert.equal(tampered.status, 'update_available', JSON.stringify(tampered));
  assert.equal(tampered.signatureVerified, false);
  manifest = signManifest(base);
  console.log('PASS legacy update check compatibility with signature state reporting');
  await testUI();
} finally {
  globalThis.fetch = oldFetch;
  fs.rmSync(dir, { recursive: true, force: true });
}

async function testUI() {
  const chrome = process.env.CHROME_PATH || (process.platform === 'win32'
    ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : 'chromium');
  const js = join(dir, 'ui.js');
  await build({
    stdin: { resolveDir: resolve('packages/mcp-studio'), loader: 'tsx', contents: [
      "import {createRoot} from 'react-dom/client'; import {App} from './ui/App';",
      "import {DEFAULT_ASTRA_CONFIG} from '@ad-astra/design-tokens'; window.defaults = DEFAULT_ASTRA_CONFIG;",
      "createRoot(document.getElementById('root')).render(<App/>);",
      '(' + exercise.toString() + ')().catch(err => document.body.textContent = String(err))',
    ].join('\n') },
    jsx: 'automatic', bundle: true, outfile: js,
    plugins: [{ name: 'mock-mcp', setup(builder) {
      builder.onResolve({filter: /^@modelcontextprotocol\/ext-apps$/}, () => ({ path: 'mock', namespace: 'fixture' }));
      builder.onLoad({filter: /.*/, namespace: 'fixture'}, () => ({ contents: [
        'export function applyDocumentTheme(){} export function applyHostStyleVariables(){}',
        'export const App = ' + MockApp.toString(),
      ].join('\n') }));
    } }],
  });
  const html = join(dir, 'ui.html');
  fs.writeFileSync(html, '<div id="root"></div><script src="ui.js"></script>');
  for (const locale of ['zh', 'en']) {
    const dom = execFileSync(chrome, ['--headless', '--no-first-run', '--disable-extensions',
      '--user-data-dir=' + join(dir, locale), '--virtual-time-budget=5000', '--dump-dom',
      pathToFileURL(html).href + '#' + locale], { encoding: 'utf8', timeout: 30000, windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'] });
    assert.ok(dom.includes('>PASS</body>'), dom.slice(-900));
  }
  console.log('PASS Studio ZH/EN visibility, adjacency, install, retry and completion');
}

async function exercise() {
  const zh = location.hash === '#zh';
  const find = label => [...document.querySelectorAll('button')].find(b => b.textContent === label);
  const wait = async predicate => {
    for (let i = 0; i < 100; i++) {
      if (predicate()) return;
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    throw Error('Timeout ' + predicate + ' ' + document.body.innerText.slice(-300));
  };
  const action = () => document.querySelector('.update-pill + button');
  await wait(() => find(zh ? '检查更新' : 'Check Updates'));
  if (action()) throw Error('Premature update');
  find(zh ? '检查更新' : 'Check Updates').click();
  await wait(() => action()?.textContent === (zh ? '立即更新' : 'Update Now'));
  action().click();
  await wait(() => action()?.disabled && action().textContent.includes(zh ? '正在下载' : 'Downloading'));
  action().click();
  if (window.calls !== 1) throw Error('Duplicate install');
  window.finish(false);
  await wait(() => action()?.textContent === (zh ? '重试更新' : 'Retry Update'));
  if (!document.body.innerText.includes('offline')) throw Error('Missing error');
  action().click();
  await wait(() => window.calls === 2);
  window.finish(true);
  await wait(() => !action() && document.querySelector('.update-pill.ok')?.textContent.includes('99.1.2'));
  document.body.textContent = 'PASS';
}
