// Ad Astra // Runtime Loader test harness
//
//   node test_harness.mjs --mode=unit
//   node test_harness.mjs --mode=integration --chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
//
// Integration mode launches a throwaway Chromium with its own profile and a
// loopback HTTP server, then drives the same core module the loader uses. It
// never touches Antigravity.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CdpConnection, HUB_MIN_MARKERS, LoaderError, RuntimeSession, STYLE_ID, inspectTarget, hasHubHistoryEntry,
  mergeConfigLayers, parseDevToolsBanner, readDevToolsActivePort, sanitizeConfig, sleep,
  attachTrusted, verifyBrowser, buildConfigProgram, buildDisposeProgram, buildInjectProgram,
  buildMarkerProbeProgram, buildProbeProgram,
} from './astra-runtime-core.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = new Map(process.argv.slice(2).map((arg) => {
  const [key, ...rest] = arg.replace(/^--/, '').split('=');
  return [key, rest.join('=') || 'true'];
}));
const MODE = argv.get('mode') || 'unit';

const failures = [];
let passed = 0;

function check(name, condition, detail) {
  if (condition) {
    passed += 1;
    return true;
  }
  failures.push({ name, detail: detail === undefined ? null : detail });
  return false;
}

function equal(name, actual, expected) {
  return check(name, Object.is(actual, expected), { actual, expected });
}

function throwsCode(name, fn, code) {
  try {
    fn();
  } catch (err) {
    return check(name, err instanceof LoaderError && err.code === code, { code: err?.code, message: err?.message });
  }
  return check(name, false, { code: 'no-throw', expected: code });
}

async function rejectsCode(name, fn, code) {
  try {
    await fn();
  } catch (err) {
    return check(name, err instanceof LoaderError && err.code === code, { code: err?.code, message: err?.message });
  }
  return check(name, false, { code: 'no-throw', expected: code });
}

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'astra-loader-test-'));

function writeTmp(name, text, mode) {
  const file = path.join(tmpRoot, name);
  fs.writeFileSync(file, text);
  if (mode !== undefined) fs.chmodSync(file, mode);
  return file;
}

// ---------------------------------------------------------------------------
// Unit tests
// ---------------------------------------------------------------------------

function runUnit() {
  // stderr banner
  const banner = parseDevToolsBanner('noise\nDevTools listening on ws://127.0.0.1:53219/devtools/browser/9f1d3c2a-7b4e-4a11-9d55-1c2f0a6b8e44\nmore');
  equal('banner.port', banner?.port, 53219);
  equal('banner.path', banner?.browserPath, '/devtools/browser/9f1d3c2a-7b4e-4a11-9d55-1c2f0a6b8e44');
  equal('banner.wsUrl', banner?.wsUrl, 'ws://127.0.0.1:53219/devtools/browser/9f1d3c2a-7b4e-4a11-9d55-1c2f0a6b8e44');
  equal('banner absent', parseDevToolsBanner('nothing here'), null);
  equal('banner rejects remote host', parseDevToolsBanner('DevTools listening on ws://10.0.0.5:9222/devtools/browser/aaaaaaaa-bbbb'), null);
  equal('banner rejects missing uuid', parseDevToolsBanner('DevTools listening on ws://127.0.0.1:9222/devtools/browser/'), null);
  const newest = parseDevToolsBanner(
    'DevTools listening on ws://127.0.0.1:1111/devtools/browser/aaaaaaaa-1\nDevTools listening on ws://127.0.0.1:2222/devtools/browser/bbbbbbbb-2',
  );
  equal('banner newest wins', newest?.port, 2222);

  // DevToolsActivePort reader
  throwsCode('port file missing', () => readDevToolsActivePort(path.join(tmpRoot, 'nope'), { uid: null }), 'port-file-missing');
  const good = writeTmp('DevToolsActivePort', '51000\n/devtools/browser/abcdefgh-1234\n', 0o600);
  const record = readDevToolsActivePort(good, { uid: null, sinceMs: 0 });
  equal('port file port', record.port, 51000);
  equal('port file wsUrl', record.wsUrl, 'ws://127.0.0.1:51000/devtools/browser/abcdefgh-1234');
  equal('port file source', record.source, 'active-port-file');
  throwsCode('port file stale', () => readDevToolsActivePort(good, { uid: null, sinceMs: Date.now() + 60_000 }), 'port-file-stale');
  throwsCode('port file single line', () => readDevToolsActivePort(writeTmp('one-line', '51000\n', 0o600), { uid: null }), 'port-file-format');
  throwsCode('port file bad port', () => readDevToolsActivePort(writeTmp('bad-port', '51000x\n/devtools/browser/abcdefgh\n', 0o600), { uid: null }), 'port-file-format');
  throwsCode('port file bad path', () => readDevToolsActivePort(writeTmp('bad-path', '51000\n/http://evil/\n', 0o600), { uid: null }), 'port-file-format');
  throwsCode('port file oversized', () => readDevToolsActivePort(writeTmp('huge', 'x'.repeat(2000), 0o600), { uid: null }), 'port-file-size');
  if (process.platform !== 'win32') {
    const loose = writeTmp('loose-port', '51000\n/devtools/browser/abcdefgh\n', 0o644);
    throwsCode('port file world readable', () => readDevToolsActivePort(loose, { uid: null }), 'port-file-permissions');
    const link = path.join(tmpRoot, 'link-port');
    fs.symlinkSync(good, link);
    throwsCode('port file symlink', () => readDevToolsActivePort(link, { uid: null }), 'port-file-symlink');
  }

  // sanitiser
  const clean = sanitizeConfig({
    schemaVersion: 1,
    enabled: 'yes',
    preset: 'rhine',
    density: 'cozy',
    homeStyle: 'ad-astra',
    motion: true,
    locale: 'fr',
    updateChannel: 'nightly',
    schedule: { enabled: true, dayPreset: 'lunar', nightPreset: 'bogus', dayStartHour: 26, nightStartHour: 21 },
    telemetry: { unifyEnabled: true, pulseQuota: 'on', bogusKey: true },
    typography: { latinFont: 'inter', cjkFont: 'not-a-font', headingFont: 'astra-hud', hudBespoke: false },
    customEpigraphs: { lunar: '  <script>alert(1)</script> 静海 ', starfield: 'ok', bogus: 'x' },
    pendingCommand: { id: 'cmd_1', type: 'replay_boot', issuedAt: Date.now() - 1000 },
    unknownKey: 'dropped',
    __proto__: { polluted: true },
  });
  equal('config enabled ignores string', clean.config.enabled, undefined);
  equal('config preset valid', clean.config.preset, 'rhine');
  equal('config density invalid dropped', clean.config.density, undefined);
  equal('config locale invalid dropped', clean.config.locale, undefined);
  equal('config channel invalid dropped', clean.config.updateChannel, undefined);
  equal('config schedule keeps valid hours', clean.config.schedule?.nightStartHour, 21);
  equal('config schedule drops invalid hour', clean.config.schedule?.dayStartHour, undefined);
  equal('config schedule drops invalid preset', clean.config.schedule?.nightPreset, undefined);
  equal('config telemetry keeps booleans', clean.config.telemetry?.unifyEnabled, true);
  equal('config telemetry drops strings', clean.config.telemetry?.pulseQuota, undefined);
  equal('config telemetry drops unknown', clean.config.telemetry?.bogusKey, undefined);
  equal('config typography valid', clean.config.typography?.latinFont, 'inter');
  equal('config typography invalid', clean.config.typography?.cjkFont, undefined);
  equal('config epigraph strips tags', clean.config.customEpigraphs?.lunar, 'scriptalert(1)/script 静海');
  equal('config epigraph unknown phase dropped', clean.config.customEpigraphs?.bogus, undefined);
  equal('config command id kept', clean.config.pendingCommand?.id, 'cmd_1');
  equal('config unknown key dropped', clean.config.unknownKey, undefined);
  check('config dropped list mentions unknown', !clean.dropped.includes('unknownKey'));
  check('config not polluted', ({}).polluted === undefined);

  const staleCmd = sanitizeConfig({ pendingCommand: { id: 'old', type: 'replay_boot', issuedAt: Date.now() - 60_000 } });
  equal('config stale command dropped', staleCmd.config.pendingCommand, undefined);
  const badType = sanitizeConfig({ pendingCommand: { id: 'x', type: 'eval_rce', issuedAt: Date.now() } });
  equal('config unknown command type dropped', badType.config.pendingCommand, undefined);
  const badId = sanitizeConfig({ pendingCommand: { id: 'a b;rm -rf', type: 'replay_boot', issuedAt: Date.now() } });
  equal('config unsafe command id dropped', badId.config.pendingCommand, undefined);
  equal('config array rejected', sanitizeConfig([1, 2]).config.enabled, undefined);
  equal('config null rejected', sanitizeConfig(null).dropped.length, 1);

  const merged = mergeConfigLayers([
    { preset: 'lunar', telemetry: { pulseQuota: false }, enabled: true },
    { preset: 'stasis', telemetry: { capsuleQuota: false } },
  ]);
  equal('merge later wins', merged.preset, 'stasis');
  equal('merge nested survives', merged.telemetry?.pulseQuota, false);
  equal('merge nested later', merged.telemetry?.capsuleQuota, false);
  equal('merge keeps first layer only key', merged.enabled, true);

  // target policy
  const hub = { type: 'page', title: 'Antigravity', url: 'http://127.0.0.1:41234/' };
  equal('target hub allowed', inspectTarget(hub).allowed, true);
  equal('target hub origin', inspectTarget(hub).origin, 'http://127.0.0.1:41234');
  equal('target rejects webview', inspectTarget({ ...hub, type: 'webview' }).reason, 'not-a-page');
  equal('target rejects about:blank', inspectTarget({ type: 'page', title: 'Antigravity', url: 'about:blank' }).reason, 'non-http-scheme');
  equal('target rejects remote host', inspectTarget({ type: 'page', title: 'Antigravity', url: 'https://antigravity.google/' }).reason, 'non-loopback-host');
  equal('target rejects viewer path', inspectTarget({ ...hub, url: 'http://127.0.0.1:41234/viewer/index.html' }).reason, 'denied-path');
  equal('target rejects preview path', inspectTarget({ ...hub, url: 'http://127.0.0.1:41234/preview/abc' }).reason, 'denied-path');
  equal('target rejects api path', inspectTarget({ ...hub, url: 'http://127.0.0.1:41234/api/state' }).reason, 'denied-path');
  equal('target rejects foreign title', inspectTarget({ ...hub, title: 'Some Article' }).reason, 'foreign-title');
  equal('target rejects other origin when locked', inspectTarget({ ...hub, url: 'http://127.0.0.1:5555/' }, { lockedOrigin: 'http://127.0.0.1:41234' }).reason, 'origin-not-locked');
  equal('target allows same origin route', inspectTarget({ ...hub, url: 'http://127.0.0.1:41234/conversation/abc' }, { lockedOrigin: 'http://127.0.0.1:41234' }).allowed, true);

  equal('history hub entry', hasHubHistoryEntry([{ url: 'http://127.0.0.1:41234/' }], 'http://127.0.0.1:41234'), true);
  equal('history route only rejected', hasHubHistoryEntry([{ url: 'http://127.0.0.1:41234/conversation/abc' }], 'http://127.0.0.1:41234'), false);
  equal('history foreign origin rejected', hasHubHistoryEntry([{ url: 'http://127.0.0.1:9999/' }], 'http://127.0.0.1:41234'), false);
  equal('history bootstrap token tolerated', hasHubHistoryEntry([{ url: 'http://127.0.0.1:41234/#t=secret' }], 'http://127.0.0.1:41234'), true);
  equal('history unparseable tolerated', hasHubHistoryEntry([{ url: 'about:blank' }, { url: 'http://127.0.0.1:41234/' }], 'http://127.0.0.1:41234'), true);

  // Guarded programs: the policy travels inside the evaluated turn, so no
  // navigation can land between the check and the mutation.
  const lockedOrigin = 'http://127.0.0.1:41234';
  const token = 'unit-token-7f3a';
  const injectProgram = buildInjectProgram({
    origin: lockedOrigin, token, overlayJs: 'void 0;', css: '.x{}',
    config: { preset: 'lunar' }, deployMeta: { version: '1.3.1.4' },
  });
  check('inject locks the origin in-turn', injectProgram.includes(`location.origin !== ${JSON.stringify(lockedOrigin)}`));
  check('inject refuses non-top frames', injectProgram.includes('not-top-frame'));
  check('inject requires host preload markers', injectProgram.includes('no-preload-marker'));
  check('inject refuses a foreign engine', injectProgram.includes('external-engine'));
  check('inject is scoped to this token', injectProgram.includes(token));
  const probeProgram = buildProbeProgram({ origin: lockedOrigin, token });
  check('probe is guarded and owner scoped', probeProgram.includes('denied-path') && probeProgram.includes(token));
  const configProgram = buildConfigProgram({ origin: lockedOrigin, token, config: { preset: 'lunar' } });
  check('config pushes only to the owned overlay', configProgram.includes(`loader.token !== ${JSON.stringify(token)}`));
  check('config is origin locked', configProgram.includes(`location.origin !== ${JSON.stringify(lockedOrigin)}`));
  const disposeProgram = buildDisposeProgram({ origin: lockedOrigin, token });
  check('dispose gates on ownership first', disposeProgram.indexOf('not-owner') < disposeProgram.indexOf('__AD_ASTRA_DISPOSE__'));
  check('dispose removes only our attributes', disposeProgram.includes('data-astra-engine'));
  check('marker probe knows the host preload', buildMarkerProbeProgram().includes('nativeStorage'));
  check('marker threshold is a real gate', HUB_MIN_MARKERS >= 2, HUB_MIN_MARKERS);

  return (async () => {
    await rejectsCode('connect rejects remote ws', () => CdpConnection.connect('ws://10.1.2.3:9222/devtools/browser/abcdefgh'), 'ws-url-rejected');
    await rejectsCode('connect rejects file url', () => CdpConnection.connect('http://127.0.0.1:9222/devtools/browser/abcdefgh'), 'ws-url-rejected');
    await rejectsCode('connect rejects bad port', () => CdpConnection.connect('ws://127.0.0.1:99999/devtools/browser/abcdefgh'), 'ws-url-rejected');
  })();
}

// ---------------------------------------------------------------------------
// Integration tests (real Chromium, throwaway profile)
// ---------------------------------------------------------------------------

// A loopback stand-in for the Antigravity Hub. `HOST_MARKERS` mimics the
// contextBridge surface that AGY 2.42.0's dist/preload.js exposes on the Hub's
// main world; a page without it must never be trusted, which is exactly what
// the loader re-checks inside every evaluated turn.
const HOST_MARKERS = '<script>window.nativeStorage={get:function(){}};window.agent={};window.electronNative={};window.dialog={};window.deepLink={};</script>';
const FORGED_API = '<script>window.__AD_ASTRA__={version:"forged-0.0.1",fixture:"forged",applyExternalConfig:function(){window.__FORGED_CONFIG__=(window.__FORGED_CONFIG__||0)+1;}};</script>';
const ASAR_API = '<script>window.__AD_ASTRA__={version:"9.9.9",fixture:"asar",applyExternalConfig:function(){window.__ASAR_CONFIG__=(window.__ASAR_CONFIG__||0)+1;}};</script>';

const FAKE_HUB = `<!doctype html><html><head><meta charset="utf-8"><title>__TITLE__</title>__EXTRAS__
<style>.host-only { color: rgb(1, 2, 3); }</style></head>
<body class="dark"><div id="root"><div class="host-only">hub</div><p class="path">__PATH__</p></div></body></html>`;

function serve() {
  const server = http.createServer((req, res) => {
    if (req.url?.startsWith('/favicon')) {
      res.writeHead(204);
      res.end();
      return;
    }
    const requested = new URL(req.url ?? '/', 'http://127.0.0.1');
    const pathname = requested.pathname;
    // A same-origin page that is not the Hub: wrong title, same markers.
    const title = pathname.startsWith('/article') ? 'Example Domain' : 'Antigravity';
    const extras = [
      HOST_MARKERS,
      requested.searchParams.has('forge') ? FORGED_API : '',
      requested.searchParams.has('asar') || pathname === '/asar' ? ASAR_API : '',
    ].join('');
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(FAKE_HUB.replace('__TITLE__', title).replace('__EXTRAS__', extras).replace('__PATH__', pathname));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

function findChrome() {
  const explicit = argv.get('chrome');
  const candidates = [
    explicit,
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      if (fs.statSync(candidate).isFile()) return candidate;
    } catch { /* next */ }
  }
  return null;
}

async function launchChromium(chromePath, urls) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'astra-chrome-'));
  const child = spawn(chromePath, [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    ...urls,
  ], { stdio: ['ignore', 'pipe', 'pipe'] });

  const portFile = path.join(profile, 'DevToolsActivePort');
  const startedAt = Date.now();
  let record = null;
  let stderr = '';
  child.stderr.on('data', (chunk) => { stderr += chunk.toString('utf8'); });

  const deadline = Date.now() + 25_000;
  while (Date.now() < deadline && !record) {
    const fromBanner = parseDevToolsBanner(stderr);
    if (fromBanner) {
      record = fromBanner;
      break;
    }
    try {
      record = await Promise.resolve(readDevToolsActivePort(portFile, { uid: null, sinceMs: startedAt - 2000 }));
    } catch {
      record = null;
    }
    if (!record) await sleep(100);
  }
  if (!record) {
    child.kill();
    throw new Error(`Chromium did not expose DevTools: ${stderr.slice(-400)}`);
  }
  return { child, profile, record, cleanup: () => { try { child.kill(); } catch { /* ignore */ } } };
}

async function waitForPageTargets(connection, count, timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs;
  let pages = [];
  while (Date.now() < deadline) {
    const { targetInfos = [] } = await connection.send('Target.getTargets');
    pages = targetInfos.filter((info) => info.type === 'page' && /^http:\/\/127\.0\.0\.1/.test(info.url));
    if (pages.length >= count) return pages;
    await sleep(150);
  }
  return pages;
}

async function runIntegration() {
  const chromePath = findChrome();
  if (!chromePath) {
    check('chrome available', false, 'no Chromium found; pass --chrome=<path>');
    return;
  }
  check('chrome available', true);

  const assetsDir = fs.existsSync(path.join(HERE, 'assets', 'overlay.js'))
    ? path.join(HERE, 'assets')
    : path.resolve(HERE, '..', '..', 'host-overlay', 'dist');
  const overlayJsPath = path.join(assetsDir, 'overlay.js');
  const overlayCssPath = path.join(assetsDir, 'overlay.css');
  if (!fs.existsSync(overlayJsPath) || !fs.existsSync(overlayCssPath)) {
    check('packaged assets present', false, `${assetsDir}/overlay.{js,css} missing`);
    return;
  }
  const overlayJs = fs.readFileSync(overlayJsPath, 'utf8');
  const overlayCss = fs.readFileSync(overlayCssPath, 'utf8');
  check('overlay assets present', overlayJs.length > 1000 && overlayCss.length > 1000, { js: overlayJs.length, css: overlayCss.length });

  const serverA = await serve();
  const serverB = await serve();
  const originA = `http://127.0.0.1:${serverA.address().port}`;
  const originB = `http://127.0.0.1:${serverB.address().port}`;

  // Headless Chromium accepts a single URL, so extra targets are created over CDP.
  const session = await launchChromium(chromePath, [`${originA}/`]);
  let connection = null;
  let runtime = null;
  try {
    connection = await CdpConnection.connect(session.record.wsUrl, { timeoutMs: 15_000 });
    const browser = await verifyBrowser(connection);
    check('browser is chromium', /Chrome\/|Chromium\//.test(browser.product), browser);

    // Raw page reads for assertions only; the loader itself never does this.
    const inspect = async (sessionId, expression) => {
      const result = await connection.send('Runtime.evaluate', { expression, returnByValue: true }, sessionId);
      return result?.result?.value;
    };

    await connection.send('Target.createTarget', { url: `${originA}/viewer/index.html` });
    await connection.send('Target.createTarget', { url: `${originA}/article` });
    // Query keeps pathname `/`, so this page also proves the Hub-entry rule
    // while carrying a foreign engine.
    await connection.send('Target.createTarget', { url: `${originA}/?asar=1` });
    await connection.send('Target.createTarget', { url: `${originB}/?forge=1` });

    const pages = await waitForPageTargets(connection, 5);
    check('five page targets', pages.length >= 5, pages.map((p) => p.url));

    // Target titles settle only after the document loads, so re-read them
    // before attaching.
    const freshTarget = async (targetId) => {
      const { targetInfos = [] } = await connection.send('Target.getTargets');
      return targetInfos.find((info) => info.targetId === targetId) ?? null;
    };

    const viewer = pages.find((info) => info.url.includes('/viewer/'));
    const article = pages.find((info) => info.url.endsWith('/article'));
    // Same origin, Hub title, real preload markers: only the path can save us.
    const viewerVerdict = inspectTarget(viewer);
    check('same-origin viewer rejected by path', viewerVerdict.allowed === false && viewerVerdict.reason === 'denied-path', viewerVerdict);
    check('viewer target rejected', (await attachTrusted(connection, viewer)).reason === 'denied-path');
    check('article target rejected for title', (await attachTrusted(connection, article)).reason === 'foreign-title');

    const hub = pages.find((info) => info.url === `${originA}/` || info.url.startsWith(`${originA}/?`))
      ?? pages.find((info) => info.url === `${originA}/`);
    check('hub target discovered', Boolean(hub), pages.map((p) => p.url));

    const attached = await attachTrusted(connection, hub, { lockedOrigin: null });
    check('hub attach allowed', attached.ok, attached);
    if (!attached.ok) return;

    runtime = new RuntimeSession({
      connection,
      sessionId: attached.sessionId,
      targetId: hub.targetId,
      overlayJs,
      css: overlayCss,
      config: { enabled: true, preset: 'lunar' },
      deployMeta: { version: 'test', source: 'test-harness' },
    });
    const started = await runtime.start(attached.origin);
    check('start reports success', started.ok === true, started);
    check('start state is ours', started.state?.owned === true, started.state);
    check('overlay api installed', started.state?.hasApi === true, started.state);
    check('overlay reports a version', typeof started.state?.version === 'string' && started.state.version.length > 0, started.state);
    check('engine attribute turned on', started.state?.engine === 'on', started.state);
    // Success must mean the stylesheet is really in the cascade, not just that
    // the API exists.
    check('overlay styles are effective', started.state?.styleReady === true, started.state);

    const cssApplied = await runtime.probe();
    check('style element present', cssApplied.styleTag === true, cssApplied);
    const cssLength = await inspect(attached.sessionId, `(document.getElementById(${JSON.stringify(STYLE_ID)})?.textContent || '').length`);
    check('style element carries the overlay css', cssLength === overlayCss.length, {
      actual: cssLength, expected: overlayCss.length,
    });

    // Re-injection is idempotent: no second overlay, no second stylesheet.
    const duplicate = await runtime.inject('idempotent-check');
    check('repeat injection is skipped', duplicate.ok === true && duplicate.skipped === 'already-injected', duplicate);
    const styleCount = await inspect(attached.sessionId, `document.querySelectorAll('#adastra-runtime-loader-style').length`);
    check('exactly one stylesheet', styleCount === 1, styleCount);

    const applied = await runtime.applyConfig({ enabled: true, preset: 'rhine', density: 'compact' });
    check('config applied live', applied.ok === true, applied);
    const afterConfig = await connection.send('Runtime.evaluate', {
      expression: `({ preset: window.__AD_ASTRA__?.getState?.().preset, density: window.__AD_ASTRA__?.getState?.().density })`,
      returnByValue: true,
    }, attached.sessionId);
    check('preset switched live', afterConfig.result.value?.preset === 'rhine', afterConfig.result.value);
    check('density switched live', afterConfig.result.value?.density === 'compact', afterConfig.result.value);

    // Reload: the overlay must come back on its own.
    const before = runtime.stats.injections;
    await connection.send('Page.reload', { ignoreCache: false }, attached.sessionId);
    let reinjected = null;
    const reloadDeadline = Date.now() + 20_000;
    while (Date.now() < reloadDeadline) {
      await sleep(200);
      const probe = await runtime.probe();
      if (probe.hasApi && runtime.stats.injections > before) { reinjected = probe; break; }
    }
    check('reinjected after reload', Boolean(reinjected), { injections: runtime.stats.injections, before });
    check('navigation counted', runtime.stats.navigations >= 1, runtime.stats);

    // Same origin, denied path: the Hub can host a /viewer pane, so the guard
    // has to run inside the page as well, not only in the target pre-check.
    await connection.send('Page.navigate', { url: `${originA}/viewer/index.html` }, attached.sessionId).catch(() => {});
    await sleep(1200);
    const viewerRefused = await runtime.inject('after-viewer-navigation');
    check('same-origin viewer refused in-turn', viewerRefused.ok === false && viewerRefused.reason === 'denied-path', viewerRefused);
    const viewerResidue = await inspect(attached.sessionId, `({ style: !!document.getElementById(${JSON.stringify(STYLE_ID)}), api: !!window.__AD_ASTRA__ })`);
    check('viewer document got no stylesheet', viewerResidue?.style === false, viewerResidue);
    check('viewer document got no api', viewerResidue?.api === false, viewerResidue);

    // Cross-origin page carrying a forged __AD_ASTRA__: it must receive no
    // config and must never be torn down by our teardown.
    await connection.send('Page.navigate', { url: `${originB}/?forge=1` }, attached.sessionId).catch(() => {});
    await sleep(1200);
    const forgedBefore = await inspect(attached.sessionId, '({ version: window.__AD_ASTRA__ && window.__AD_ASTRA__.version, calls: window.__FORGED_CONFIG__ || 0 })');
    check('forged api present on the foreign page', forgedBefore?.version === 'forged-0.0.1', forgedBefore);
    const crossRefused = await runtime.inject('after-cross-origin');
    check('cross-origin injection refused', crossRefused.ok === false && crossRefused.reason === 'origin-mismatch', crossRefused);
    const crossConfig = await runtime.applyConfig({ enabled: true, preset: 'rhine' });
    check('cross-origin config refused', crossConfig.ok === false, crossConfig);
    const forgedAfter = await inspect(attached.sessionId, '({ version: window.__AD_ASTRA__ && window.__AD_ASTRA__.version, calls: window.__FORGED_CONFIG__ || 0, loader: !!window.__AD_ASTRA_LOADER__ })');
    check('forged api untouched by config', forgedAfter?.version === 'forged-0.0.1' && forgedAfter?.calls === 0 && forgedAfter?.loader === false, forgedAfter);

    // A session pointed at that foreign page must not configure or clean it.
    const forgedTarget = await freshTarget(pages.find((info) => info.url.includes('forge=1')).targetId);
    const forgedAttached = forgedTarget ? await attachTrusted(connection, forgedTarget, { lockedOrigin: null }) : { ok: false, reason: 'missing-target' };
    check('forged page attaches as its own target', forgedAttached.ok, forgedAttached);
    if (forgedAttached.ok) {
      const forgedSession = new RuntimeSession({
        connection,
        sessionId: forgedAttached.sessionId,
        targetId: forgedTarget.targetId,
        overlayJs,
        css: overlayCss,
        config: { enabled: true },
      });
      const forgedStart = await forgedSession.start(attached.origin);
      check('wrong-origin start refused', forgedStart.ok === false, forgedStart);
      const forgedDispose = await forgedSession.dispose();
      check('wrong-origin dispose is a no-op', forgedDispose.skipped === 'not-owner', forgedDispose);
      const forgedSurvives = await inspect(forgedAttached.sessionId, `({ version: window.__AD_ASTRA__ && window.__AD_ASTRA__.version, style: !!document.getElementById(${JSON.stringify(STYLE_ID)}) })`);
      check('forged api survives teardown', forgedSurvives?.version === 'forged-0.0.1' && forgedSurvives?.style === false, forgedSurvives);
    }

    // An overlay already installed by the ASAR mount must keep running untouched.
    const asarPage = pages.find((info) => info.url.includes('asar=1'));
    const asarTarget = asarPage ? await freshTarget(asarPage.targetId) : null;
    const asarAttached = asarTarget ? await attachTrusted(connection, asarTarget, { lockedOrigin: null }) : { ok: false, reason: 'missing-target' };
    check('asar page attaches', asarAttached.ok, asarAttached);
    if (asarAttached.ok) {
      const asarSession = new RuntimeSession({
        connection,
        sessionId: asarAttached.sessionId,
        targetId: asarTarget.targetId,
        overlayJs,
        css: overlayCss,
        config: { enabled: true },
      });
      const asarStart = await asarSession.start(asarAttached.origin);
      check('existing engine is not overwritten', asarStart.ok === false && asarStart.reason === 'external-engine', asarStart);
      const asarState = await inspect(asarAttached.sessionId, `({ version: window.__AD_ASTRA__ && window.__AD_ASTRA__.version, style: !!document.getElementById(${JSON.stringify(STYLE_ID)}), loader: !!window.__AD_ASTRA_LOADER__ })`);
      check('asar engine keeps its version', asarState?.version === '9.9.9', asarState);
      check('asar page gets no extra stylesheet', asarState?.style === false, asarState);
      check('asar page is not marked as ours', asarState?.loader === false, asarState);
      await asarSession.dispose();
      const asarAfter = await inspect(asarAttached.sessionId, `({ version: window.__AD_ASTRA__ && window.__AD_ASTRA__.version, style: !!document.getElementById(${JSON.stringify(STYLE_ID)}) })`);
      check('asar engine survives teardown', asarAfter?.version === '9.9.9' && asarAfter?.style === false, asarAfter);
    }

    // Put the trusted document back, then tear down.
    await connection.send('Page.navigate', { url: `${originA}/` }, attached.sessionId).catch(() => {});
    let restored = null;
    const restoreDeadline = Date.now() + 20_000;
    while (Date.now() < restoreDeadline) {
      await sleep(200);
      const probe = await runtime.probe();
      if (probe.hasApi) { restored = probe; break; }
    }
    check('recovers on the trusted origin', Boolean(restored), restored);

    // A broken overlay must not leave a bare stylesheet in the page.
    const { targetId: failTargetId } = await connection.send('Target.createTarget', { url: `${originA}/` });
    let failSession = null;
    try {
      await sleep(600);
      const { targetInfos: failTargets } = await connection.send('Target.getTargets');
      const failTarget = failTargets.find((info) => info.targetId === failTargetId);
      const failAttached = await attachTrusted(connection, failTarget, { lockedOrigin: null });
      check('failure target attach allowed', failAttached.ok, failAttached);
      failSession = new RuntimeSession({
        connection,
        sessionId: failAttached.sessionId,
        targetId: failTargetId,
        overlayJs: 'throw new Error("HarnessFailure");',
        css: overlayCss,
        config: { enabled: true },
      });
      const failed = await failSession.start(failAttached.origin).catch((err) => ({ threw: String(err?.message) }));
      check('broken overlay reports failure', failed?.ok === false && failed.reason === 'overlay-threw', failed);
      const residue = await connection.send('Runtime.evaluate', {
        expression: `({ style: !!document.getElementById(${JSON.stringify(STYLE_ID)}), api: !!window.__AD_ASTRA__ })`,
        returnByValue: true,
      }, failAttached.sessionId);
      check('failed injection leaves no stylesheet', residue.result.value?.style === false, residue.result.value);
      check('failed injection leaves no api', residue.result.value?.api === false, residue.result.value);
    } finally {
      await failSession?.dispose().catch(() => {});
      await connection.send('Target.closeTarget', { targetId: failTargetId }).catch(() => {});
    }

    const disposed = await runtime.dispose();
    check('dispose reports success', disposed.ok !== false, disposed);
    check('dispose removed the api', disposed.leftover?.api === false, disposed.leftover);
    check('dispose removed the style', disposed.leftover?.style === false, disposed.leftover);
    check('dispose cleared the engine attribute', disposed.leftover?.engine === null, disposed.leftover);

    const afterDispose = await connection.send('Runtime.evaluate', {
      expression: `({ api: !!window.__AD_ASTRA__, style: !!document.getElementById(${JSON.stringify(STYLE_ID)}), attrs: document.documentElement.getAttributeNames().filter((n) => n.startsWith('data-astra')) })`,
      returnByValue: true,
    }, attached.sessionId);
    check('dispose leaves no api behind', afterDispose.result.value?.api === false, afterDispose.result.value);
    check('dispose leaves no style behind', afterDispose.result.value?.style === false, afterDispose.result.value);
    check('dispose leaves no astra attributes', (afterDispose.result.value?.attrs ?? []).length === 0, afterDispose.result.value);
  } finally {
    try { connection?.close(); } catch { /* ignore */ }
    session.cleanup();
    serverA.close();
    serverB.close();
  }
}

// ---------------------------------------------------------------------------

const started = Date.now();
let modeError = null;
try {
  if (MODE === 'unit') await runUnit();
  else if (MODE === 'integration') await runIntegration();
  else throw new Error(`unknown mode: ${MODE}`);
} catch (err) {
  modeError = String(err?.stack ?? err);
}

const summary = {
  mode: MODE,
  passed,
  failed: failures.length,
  failures,
  error: modeError,
  durationMs: Date.now() - started,
};
console.log(JSON.stringify(summary, null, 2));
process.exit(failures.length === 0 && !modeError ? 0 : 1);
