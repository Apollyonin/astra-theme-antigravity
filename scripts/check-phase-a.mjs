import { buildSync } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

// Run after npm run build. Use Chromium's actual layout, cascade and canvas rasterizer.
const chrome = process.env.CHROME_PATH || (process.platform === 'win32'
  ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : 'chromium');
const folder = mkdtempSync(join(tmpdir(), 'astra-phase-a-'));
const css = resolve('packages/host-overlay/dist/overlay.css');
const code = buildSync({
  stdin: { resolveDir: resolve('packages/host-overlay/src'), contents: `
    import { CanvasFxController } from './effects/canvas-fx';
    import { HostDomObserver } from './dom-adapters/host-observer';
    import { tagHostModules, invalidateGeometryCache } from './dom-adapters/host-tagger';
    (${test.toString()})().catch(e => document.body.textContent = 'FAIL ' + e.stack);
  ` },
  bundle: true, write: false,
}).outputFiles[0].text;

try {
  const file = join(folder, 'test.html');
  writeFileSync(file, `<!doctype html><html data-astra-engine="on" style="--astra-bg:#f2eee4">
    <style>${readFileSync(css, "utf8")}</style>
    <style>
      body {margin:0}
      #adastra-command-deck-host {position:fixed;top:var(--astra-deck-top,44px);width:600px;height:52px}
      #split {display:flex;height:100vh}
      #col {display:flex;flex-direction:column;flex:1}
      main {height:600px}
      .agy-home, .agy-sheet, [data-astra-home-stage] {background:#f2eee4}
      html[data-ag-cs-style] .agy-sheet[data-sheet-inset] [data-main-content-body] {margin:0!important}
      html[data-ag-prism] .agy-sheet {background:#f2eee4!important}
    </style>
    <body><div id="adastra-stage-layer"><canvas id="adastra-fx-canvas"></canvas></div>
    <div id="adastra-command-deck-host"></div>
    <div id="split" data-testid="sidebar-split"><div role="navigation" class="bg-sidebar" style="width:240px;flex:none"></div>
    <div id="col" class="agy-sheet" style="min-width:540px" data-sheet-inset></div><aside style="width:260px;flex:none"></aside></div>
    <script>${code}</script>`);
  const output = execFileSync(chrome, ['--headless', '--disable-extensions', '--no-first-run',
    '--user-data-dir=' + folder, '--window-size=1280,900', '--dump-dom', pathToFileURL(file).href],
    { encoding: 'utf8', timeout: 30000, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  assert.ok(output.includes('<body>PASS'), output.slice(-1200));
  console.log('PASS: pane clearance, Prism toggles, browser holes, six animated and static presets');
} finally {
  rmSync(folder, { recursive: true, force: true, maxRetries: 4 });
}

async function test() {
  const check = (ok, why) => { if (!ok) throw Error(why); };
  const html = document.documentElement;
  const deck = document.querySelector('#adastra-command-deck-host');
  const col = document.querySelector('#col');
  const aux = document.querySelector('aside');
  const frames = new Map();
  let seq = 0;
  window.requestAnimationFrame = cb => { frames.set(++seq, cb); return seq; };
  window.cancelAnimationFrame = id => frames.delete(id);
  const settle = () => { const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach(cb => cb()); };
  const transparent = el => getComputedStyle(el).backgroundColor === 'rgba(0, 0, 0, 0)';
  const observer = new HostDomObserver();
  let changes = 0;
  observer.start(() => {}, undefined, undefined, () => {
    changes++;
    invalidateGeometryCache();
    tagHostModules(true, { skipUnchangedGeometry: true });
  });
  for (const attr of ['data-ag-cs-style', 'data-ag-prism', 'data-ag-cs-style', 'data-ag-prism']) {
    col.innerHTML = '<main data-main-content-body><div class="agy-home" data-ag-cs-home-sheet="1"><div data-astra-home-stage="1"></div></div></main>';
    const pane = col.firstChild;
    // A departing header can temporarily push the replacement tab below the deck.
    const header = document.createElement('div');
    header.style.cssText = 'height:112px;flex:none';
    col.prepend(header);
    html.toggleAttribute(attr);
    await Promise.resolve();
    check(pane.dataset.astraModule === 'crt-monitor', 'replacement monitor ' + changes + col.outerHTML + html.dataset.astraView);
    // Simulate a shift after measurement, before the browser paints.
    header.remove();
    deck.style.height = '74px';
    settle();
    for (const el of [pane, aux]) {
      const gap = el.getBoundingClientRect().top - deck.getBoundingClientRect().bottom;
      check(gap >= 10 && gap <= 17, el.tagName + ' clearance ' + gap);
      check(getComputedStyle(el).marginBottom === '34px', 'ribbon');
    }
    deck.style.height = '52px';
    for (const el of [col, pane, ...pane.querySelectorAll('*')]) check(transparent(el), 'opaque ' + el.outerHTML);
  }
  check(changes === 4, 'observer');
  observer.stop();
  const pane = col.firstChild;
  const stage = document.querySelector('#adastra-stage-layer');
  for (const attr of ['data-has-browser-hole', 'data-has-drawer-browser-hole']) {
    document.body.setAttribute(attr, 'true');
    check(!transparent(pane) && getComputedStyle(stage).opacity === '0', 'sibling ' + attr);
    pane.setAttribute(attr, 'true');
    check(transparent(pane), 'native ' + attr);
    pane.removeAttribute(attr);
    document.body.removeAttribute(attr);
  }
  html.setAttribute('data-ag-prism-wallpaper', 'on');
  check(getComputedStyle(stage).opacity === '0', 'wallpaper');
  html.removeAttribute('data-ag-prism-wallpaper');
  const canvas = stage.firstChild;
  const original = canvas.getContext.bind(canvas);
  canvas.getContext = (type, opts) => {
    check(!opts?.desynchronized, 'desynchronized');
    return original(type, opts);
  };
  let now = 100;
  performance.now = () => now;
  const timers = new Map();
  window.setTimeout = (cb, delay) => { timers.set(++seq, { cb, delay }); return seq; };
  window.clearTimeout = id => timers.delete(id);
  const fx = new CanvasFxController();
  const pixels = () => original('2d').getImageData(320, 180, 540, 420).data;
  for (const id of ['lunar', 'starfield', 'rhine', 'stasis', 'monochrome', 'cathode']) {
    html.dataset.astraPreset = id;
    html.dataset.astraDark = ['starfield', 'stasis', 'cathode'].includes(id) ? '1' : '0';
    check(transparent(pane) && getComputedStyle(stage).opacity === '1', id + ' stage');
    const grid = getComputedStyle(document.body, '::before');
    check(grid.backgroundImage !== 'none' && grid.backgroundSize.includes('24px') && grid.backgroundSize.includes('144px'), id + ' grid');
    const preset = () => ({ id });
    canvas.width = 0;
    fx.start(true, true, preset);
    check(canvas.width > 0 && timers.size === 1, id + ' start');
    const before = pixels();
    now += 17000;
    const [key, timer] = [...timers][0];
    timers.delete(key);
    timer.cb();
    settle(); // Paint at the next display frame.
    check([...timers.values()][0]?.delay === 75, id + ' ambient');
    check(pixels().some((v, i) => v !== before[i]), id + ' animated');
    html.classList.add('adastra-booting');
    const [next, ambient] = [...timers][0];
    timers.delete(next);
    ambient.cb();
    settle();
    check(!timers.size, 'boot pause');
    html.classList.remove('adastra-booting');
    canvas.width = 0;
    fx.start(true, true, preset);
    check(timers.size === 1 && pixels().some(v => v), 'post-boot restart');
    for (const lowPower of [false, true]) {
      canvas.width = 0;
      fx.start(true, lowPower, preset, lowPower);
      check(!timers.size && pixels().some(v => v), id + ' static');
    }
  }
  fx.stop();
  document.body.textContent = 'PASS';
}

