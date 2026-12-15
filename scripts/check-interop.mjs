import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const dir = mkdtempSync(join(tmpdir(), 'astra-interop-'));
try {
  process.env.HOME = process.env.USERPROFILE = process.env.AD_ASTRA_HOME = process.env.ANTIGRAVITY_INSTALL_DIR = dir;
  const configDir = join(dir, '.gemini/config');
  const prismDir = join(configDir, 'plugins/obsidian-prism');
  mkdirSync(prismDir, { recursive: true });
  const server = join(dir, 'studio.cjs');
  await build({
    stdin: { resolveDir: resolve('packages/mcp-studio'), loader: 'tsx', contents: `
      import { renderToStaticMarkup } from 'react-dom/server';
      import { App } from './ui/App';
      import { readRuntimeStatus } from './server/config-store';
      import { DEFAULT_ASTRA_CONFIG, PRESETS } from '@ad-astra/design-tokens';
      import { STUDIO_STRINGS } from './ui/i18n/translations';
      export function render(enabled) {
        const status = readRuntimeStatus();
        globalThis.flight = { config: { ...DEFAULT_ASTRA_CONFIG, enabled }, status,
          presets: PRESETS, activePreset: PRESETS[0], locale: 'en', t: STUDIO_STRINGS.en, epigraphDraft: '' };
        return [status.companions.find(p => p.id === 'obsidian-prism'), renderToStaticMarkup(<App />)];
      }
    ` },
    plugins: [{ name: 'fixture', setup(b) {
      b.onLoad({filter: /useFlightControl\.ts$/}, () => ({contents: 'export const STUDIO_UI_VERSION="fixture"; export const useFlightControl = () => globalThis.flight'}));
    }}],
    define: {'import.meta.url': JSON.stringify(pathToFileURL(server).href)}, jsx: 'automatic', platform: 'node', bundle: true, outfile: server,
  });
  const { render } = await import(pathToFileURL(server));
  for (const installed of [false, true]) {
    if (installed) writeFileSync(join(prismDir, 'plugin.json'), '{"version":"1.1.0-beta.5"}');
    for (const enabled of [true, false]) for (const flag of [true, false, undefined]) {
      writeFileSync(join(configDir, 'config.json'), JSON.stringify({plugins: {'obsidian-prism': {enabled: flag}}}));
      const [prism, html] = render(enabled);
      assert.equal(prism.installed, installed);
      assert.equal(prism.active, installed && flag !== false);
      assert.equal(html.includes('id="home-style-title"'), enabled && prism.active);
    }
  }
  const code = (await build({stdin: {resolveDir: resolve('packages/host-overlay/src'), contents: `
    import { syncComposerVeils } from './dom-adapters/host-tagger';
    import { syncTelemetryInterop, resetTelemetryInterop } from './widgets/telemetry-interop';
    import { AstraStateStore } from './theme-engine/state';
    try { (${checkOverlay.toString()})(); } catch(e) { document.body.textContent = 'FAIL ' + e.stack; }
  `}, bundle: true, write: false})).outputFiles[0].text;
  const file = join(dir, 'fixture.html');
  writeFileSync(file, `<!doctype html><style>${readFileSync('packages/host-overlay/dist/overlay.css','utf8')}</style>
    <style>
    .fog,.dock::before,.viewport::after{content:"";height:36px;background:beige linear-gradient(transparent, beige);border-bottom:1px solid tan}
    .viewport{overflow-y:auto;mask-image:linear-gradient(black, transparent)}
    </style><body><main><div class="viewport"><div role="dialog"><div class="fog"></div></div><div class="markdown-body"><div class="fog"></div></div>
    <div class="fog" id="fade"><span></span><span></span></div></div>
    <div class="dock"><div><div><div><div class="surface-composer"><div class="surface-composer-card">
    <textarea></textarea><div data-agy-capsule-main></div><div id="ag-pulse-status-bar" data-ag-pulse-bar="true"></div>
    </div></div></div></div></div></div><div class="fog" id="next"></div></main>
    <div data-agy-capsule-subagent></div><script>${code}</script>`);
  const chrome = process.env.CHROME_PATH || (process.platform === 'win32'
    ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : 'chromium');
  const runFixture = file => execFileSync(chrome, ['--headless', '--disable-extensions', '--no-first-run',
    '--user-data-dir=' + dir, '--dump-dom', pathToFileURL(file).href],
    {encoding:'utf8', timeout:30000, windowsHide:true, stdio:['ignore','pipe','pipe']});
  const result = runFixture(file);
  assert.ok(result.includes('>PASS</body>'), result.slice(-900));

  const home = join(dir, 'home.html');
  const overlay = pathToFileURL(resolve('packages/host-overlay/dist/overlay.js'));
  writeFileSync(home, `<!doctype html><body>
    <main class="agy-home"><h1>Welcome</h1><div class="surface-composer"><textarea></textarea></div></main>
    <script>window.__AD_ASTRA_BOOTSTRAP__ = {config:{enabled:true, bootOnStart:false, homeStyle:'obsidian-prism'}};</script>
    <script src="${overlay}"></script>
    <script>document.addEventListener('DOMContentLoaded', () => {
      (${checkHome.toString()})().catch(e => document.body.textContent = 'FAIL ' + e.stack);
    });</script>`);
  const homeResult = runFixture(home);
  assert.ok(homeResult.includes('data-home-test="pass"'), homeResult.slice(-900));
  console.log('PASS composer paint, live Home fallback, Prism registry and Studio rendering, telemetry lifecycle');
} finally {
  rmSync(dir, {recursive:true, force:true, maxRetries:4});
}

async function checkHome() {
  const root = document.documentElement;
  for (const live of [false, true, false, true]) {
    root.toggleAttribute('data-ag-cs-style', live);
    await Promise.resolve(); // Deliver the root mutation without a resize or config refresh.
    const expected = live ? 'obsidian-prism' : 'ad-astra';
    if (root.dataset.astraHomeStyle !== expected) throw Error('Expected ' + expected);
    if (document.querySelectorAll('#adastra-home-mission-bar').length !== (live ? 0 : 1)) {
      throw Error('Unexpected terminal count for ' + expected);
    }
    if (window.__AD_ASTRA__.getState().homeStyle !== 'obsidian-prism') throw Error('Lost Home preference');
  }
  root.dataset.homeTest = 'pass';
}

function checkOverlay() {
  const check = (ok, label) => { if (!ok) throw Error(label); };
  const root = document.documentElement;
  const q = s => document.querySelector(s);
  const css = (s, pseudo) => getComputedStyle(q(s), pseudo);
  const state = new AstraStateStore();
  state.applyExternalConfig({enabled:true, preset:'lunar'});
  state.applyRootAttributes();
  const stripe = () => css('.surface-composer-card', '::before').backgroundImage;
  const original = stripe();
  check(original.includes('linear-gradient'), 'stripe fixture');
  syncComposerVeils(true);
  syncComposerVeils(true);
  for (const [s,p] of [['#fade'], ['#next'], ['.viewport','::after'], ['.dock','::before']]) {
    const style = css(s,p);
    check(style.backgroundImage === 'none' && style.backgroundColor === 'rgba(0, 0, 0, 0)' && style.borderBottomStyle === 'none', s);
  }
  check(css('.viewport').maskImage === 'none' && stripe() === original, 'mask or stripe');
  check(css('.markdown-body .fog').backgroundImage !== 'none', 'message');
  check(css('[role=dialog] .fog').backgroundImage !== 'none', 'dialog');
  check(!q('.surface-composer[data-astra-composer-veil], .surface-composer-card[data-astra-composer-veil]'), 'input');
  root.dataset.agPrismWallpaper = 'on';
  syncComposerVeils(true);
  check(css('#fade').backgroundImage !== 'none', 'wallpaper');
  delete root.dataset.agPrismWallpaper;
  const hosts = document.querySelectorAll('[data-agy-capsule-main],[data-agy-capsule-subagent],[data-ag-pulse-bar]');
  for (const host of hosts) host.attachShadow({mode:'open'});
  const pulse = q('#ag-pulse-status-bar');
  pulse.style.height = '22px';
  pulse.shadowRoot.innerHTML = '<div id="speed-card"></div><div id="cache-card"></div><div id="context-card"></div><div class="quota-details"></div>';
  const capsule = q('[data-agy-capsule-main]');
  capsule.shadowRoot.innerHTML = '<div id="deck-metrics-strip"><div data-el="grpQuota"></div><div data-el="grpCtx"></div></div>';
  const card = q('.surface-composer-card');
  for (const [enabled, unifyEnabled, pack] of [[true,false,'off'],[true,true,'on'],[true,false,'off'],[false,false,undefined]]) {
    syncTelemetryInterop(enabled, state.getActivePreset(), {unifyEnabled});
    check(pulse.hasAttribute('data-pulse-theme') === enabled && pulse.hasAttribute('data-pv-light') === enabled, 'Pulse BYPASS');
    check(root.dataset.astraTelemetryPack === pack, 'pack ' + pack);
    check(card.hasAttribute('data-astra-bottom-dock') === (pack === 'on'), 'dock ' + pack);
    for (const host of hosts) check((getComputedStyle(host).display === 'none') === (pack === 'off'), host.outerHTML);
  }
  for (const visible of [false, true]) {
    syncTelemetryInterop(true, state.getActivePreset(), {unifyEnabled:true,
      pulseQuota:!visible, pulseSpeed:visible, pulseCache:visible, pulseContext:visible,
      capsuleQuota:visible, capsuleContext:!visible});
    for (const [host, selector, expected] of [[pulse,'#speed-card',visible],[pulse,'#cache-card',visible],
      [pulse,'#context-card',visible],[pulse,'.quota-details',!visible],
      [capsule,'[data-el=grpQuota]',visible],[capsule,'[data-el=grpCtx]',!visible]]) {
      check((getComputedStyle(host.shadowRoot.querySelector(selector)).display !== 'none') === expected, selector);
    }
    check(getComputedStyle(pulse).display !== 'none', 'quota-only Pulse');
  }
  syncTelemetryInterop(true, state.getActivePreset(), {unifyEnabled:false});
  const late = document.createElement('div');
  late.id = 'ag-pulse-status-bar-2';
  document.body.append(late);
  check(getComputedStyle(late).display === 'none', 'late Pulse host');
  check(pulse.hasAttribute('data-pulse-theme') && pulse.hasAttribute('data-pv-light'), 'Pulse overrides');
  resetTelemetryInterop();
  check(!pulse.hasAttribute('data-pulse-theme') && !pulse.hasAttribute('data-pv-light'), 'Pulse teardown');
  check(getComputedStyle(late).display !== 'none', 'native after dispose');
  check(!root.hasAttribute('data-astra-telemetry-pack'), 'dispose');
  document.body.textContent = 'PASS';
}
