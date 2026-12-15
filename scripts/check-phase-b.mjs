import { buildSync } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const chrome = process.env.CHROME_PATH || (process.platform === 'win32'
  ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : 'chromium');
const folder = mkdtempSync(join(tmpdir(), 'astra-phase-b-'));
try {
  process.env.AD_ASTRA_HOME = folder;
  process.env.ANTIGRAVITY_INSTALL_DIR = folder;
  const store = join(folder, 'store.mjs');
  buildSync({ entryPoints: ['packages/mcp-studio/server/config-store.ts'], outfile: store,
    platform: 'node', format: 'esm', bundle: true });
  const { ConfigPatchSchema, updateConfig, readConfig } = await import(pathToFileURL(store));
  assert.equal(readConfig().homeStyle, 'ad-astra');
  assert.equal(ConfigPatchSchema.safeParse({ homeStyle: 'unknown' }).success, false);
  const studio = readFileSync('packages/mcp-studio/dist/studio.html', 'utf8');
  for (const homeStyle of ['obsidian-prism', 'ad-astra']) {
    const snapshot = updateConfig(ConfigPatchSchema.parse({ homeStyle }));
    const prism = snapshot.runtimeStatus.companions.find(p => p.id === 'obsidian-prism');
    if (prism.version === '1.1.0-beta.5') assert.equal(prism.supportsNativeApi, true);
    updateConfig({ motion: false });
    assert.equal(readConfig().homeStyle, homeStyle);
    assert.ok(studio.includes(homeStyle));
  }
  for (const label of ['data-home-style', 'Home Screen Style (Override Priority)', '新建对话页风格']) {
    assert.ok(studio.includes(label), label);
  }
  const code = buildSync({ stdin: { resolveDir: resolve('packages/host-overlay/src'), contents: `
    import { syncSidebarTaskStatuses } from './dom-adapters/host-tagger';
    import { AstraStateStore } from './theme-engine/state';
    import { syncHomeTerminal } from './widgets/home-terminal';
    import { syncEmptyHero } from './widgets/stage-and-chrome';
    import { syncObsidianPrismInterop } from './widgets/prism-interop';
    try { (${test.toString()})(); } catch(e) { document.body.textContent = 'FAIL ' + e.stack; }
  ` }, bundle: true, write: false }).outputFiles[0].text;
  const file = join(folder, 'test.html');
  writeFileSync(file, `<!doctype html><html data-ag-cs-style="crystal" data-ag-cs-home="studio">
    <style>${readFileSync('packages/host-overlay/dist/overlay.css', 'utf8')}</style>
    ${process.env.PRISM_CSS ? `<link rel="stylesheet" href="${pathToFileURL(process.env.PRISM_CSS).href}">` : ''}
    <style>.agy-home{height:840px;box-sizing:border-box;padding-top:100px}
    header{position:absolute;top:28px;right:10px}.dock{margin-top:80px}.ag-cs-home-panel-seat{display:flex}.ag-cs-brand-glow{filter:blur(2px)}</style>
    <body><div id="adastra-stage-layer"><canvas id="adastra-fx-canvas"></canvas></div>
    <main class="agy-sheet" data-ag-cs-home-sheet="1"><div class="agy-home">
      <header><button>Restart to Update</button><button>Other header control</button></header>
      <div data-testid="home-greeting"><h1>Good morning</h1></div>
      <div class="ag-cs-home-panel-seat" data-ag-owned="1"><section class="ag-cs-home-panel">Studio</section></div>
      <div class="ag-cs-brand-glow"><canvas class="ag-cs-ripple-canvas"></canvas></div>
      <nav><a>First navigation</a><a>Second navigation</a></nav>
      <div id="commands">
        <div><div><button aria-controls="editor">Brief me on my meetings every morning</button></div></div>
        <div><div><div class="cursor-pointer"><i></i>Catch up on my recent meeting notes</div></div></div>
        <div><div><a href="#">Turn a doc into a slide deck</a></div></div>
      </div>
      <div class="dock"><div data-testid="workspace-picker"><button>Choose workspace</button><button>Open folder</button></div>
        <div class="surface-composer"><textarea></textarea><button>Choose model</button><button>Send prompt</button></div></div>
    </div></main><script>${code}</script>`);
  const output = execFileSync(chrome, ['--headless', '--disable-extensions', '--no-first-run',
    '--user-data-dir=' + folder, '--window-size=1440,1000', '--dump-dom', pathToFileURL(file).href],
    { encoding: 'utf8', timeout: 30000, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  assert.ok(output.includes('<body>PASS'), output.slice(-1000));
  console.log('PASS: Home sections, dispatch, Prism priority, wallpaper, Studio controls and persistence');
} finally {
  rmSync(folder, { recursive: true, force: true, maxRetries: 4 });
}

function test() {
  const check = (ok, why) => { if (!ok) throw Error(why); };
  const root = document.documentElement;
  const state = new AstraStateStore();
  const q = selector => document.querySelector(selector);
  const style = selector => getComputedStyle(q(selector));
  const apply = (homeStyle, enabled = true, preset = 'lunar') => {
    state.applyExternalConfig({ homeStyle, enabled, preset });
    state.applyRootAttributes();
    const phase = state.getActivePreset();
    const cfg = state.getConfig();
    syncHomeTerminal(enabled, phase, cfg.homeStyle);
    syncEmptyHero(enabled, true, phase, cfg.homeStyle);
    syncObsidianPrismInterop(enabled, phase, cfg.homeStyle);
    check(root.dataset.astraHomeStyle === (enabled ? cfg.homeStyle : undefined), 'priority');
  };
  const editor = q('textarea');
  editor.focus();
  for (const preset of ['lunar', 'starfield', 'rhine', 'stasis', 'monochrome', 'cathode']) {
    apply('ad-astra', true, preset);
    for (const name of ['mission-bar', 'frame', 'clearance', 'cli', 'footer']) {
      const id = '#adastra-home-' + name;
      check(style(id).pointerEvents === 'none' && q(id).getClientRects().length, id);
      if (name === 'clearance' || name === 'cli') {
        const rail = style(id);
        check(rail.backgroundColor === 'rgba(0, 0, 0, 0)' && rail.boxShadow === 'none', preset + ' ' + id);
      }
    }
    check(q('#adastra-home-mission-bar').getBoundingClientRect().right <= q('header button').getBoundingClientRect().left, 'update clearance');
    check(q('#adastra-home-footer').getBoundingClientRect().bottom <= q('.dock').getBoundingClientRect().top, 'footer');
    check(document.querySelectorAll('.adastra-home-rail').length === 5, 'duplicate rails');
    check(document.querySelectorAll('[data-astra-home-prompt-item]').length === 3, 'row count');
    for (const [i, el] of [...document.querySelectorAll('#commands > div > div > *')].entries()) {
      check(el.dataset.astraHomeCommand === '0' + (i + 1), 'row ' + i);
    }
    check(style('main').display !== 'none' && editor === document.activeElement, 'native sheet/focus');
  }
  let dispatched = 0;
  q('#commands button').addEventListener('click', () => dispatched++);
  q('#commands button').click();
  check(dispatched === 1 && editor === document.activeElement, 'native click');
  const commands = q('#commands');
  commands.innerHTML = '<div>Brief me on my meetings every morning</div><div>Catch up on my recent meeting notes</div><div>Turn a doc into a slide deck</div>';
  apply('ad-astra');
  check(commands.querySelectorAll('[data-astra-home-prompt-item]').length === 3, 'plain div rows');
  commands.innerHTML = '<li><div><div role="button">Generate a report</div></div></li>'.repeat(3);
  apply('ad-astra');
  check(commands.querySelectorAll('[role="button"][data-astra-home-prompt-item]').length === 3, 'role buttons');
  commands.insertAdjacentHTML('afterend', '<section data-ag-prism-cg-owned="1"><button>Guard setting</button><button>More settings</button></section>');
  commands.remove();
  apply('ad-astra');
  check(!q('[data-astra-home-prompt-item]'), 'unrelated controls');
  const sidebar = document.createElement('aside');
  sidebar.innerHTML = '<div data-testid="conversation-row-sidebar"><span><svg class="lucide-clock" width="16" height="16"></svg></span></div>';
  document.body.append(sidebar);
  syncSidebarTaskStatuses(true, sidebar);
  check(!sidebar.querySelector('[data-astra-task-indicator],[data-astra-task-svg-hidden],[data-astra-row-badge-fallback]'), 'automation mask');
  const overlays = ['.ag-cs-home-panel-seat', '.ag-cs-home-panel', '.ag-cs-brand-glow', '.ag-cs-ripple-canvas'];
  for (const el of overlays) check(style(el).display === 'none', el);
  q('main').insertAdjacentHTML('beforeend', '<div id="adastra-empty-hero"></div>');
  apply('obsidian-prism');
  check(!q('.adastra-home-rail,#adastra-empty-hero,[data-astra-home-stage],[data-astra-home-greeting],[data-astra-home-prompts],[data-astra-home-command],[data-astra-home-prompt-item]'), 'cleanup');
  for (const el of overlays) check(style(el).display !== 'none', 'release ' + el);
  check(style('.ag-cs-brand-glow').filter === 'blur(2px)', 'Prism glow');
  for (const live of ['1', 'dark']) {
    root.dataset.agWpLive = live;
    check(style('#adastra-stage-layer').opacity === '0', 'live wallpaper');
    root.dataset.agPrismWallpaperHole = '1';
    check(style('#adastra-stage-layer').opacity !== '0', 'wallpaper cutout');
    delete root.dataset.agPrismWallpaperHole;
  }
  delete root.dataset.agWpLive;
  delete root.dataset.agCsStyle;
  delete q('main').dataset.agCsHomeSheet;
  q('.ag-cs-home-panel-seat').remove();
  apply('obsidian-prism');
  check(!q('.adastra-home-rail') && editor === document.activeElement, 'native fallback');
  apply('invalid');
  check(q('#adastra-home-cli'), 'default');
  apply('ad-astra', false);
  check(!q('.adastra-home-rail'), 'off');
  document.body.textContent = 'PASS';
}
