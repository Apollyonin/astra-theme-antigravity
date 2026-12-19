/* Browser regression: AGY 2.42.0 selected-text quote pill (Quote / Side Question).
 *
 * Rebuilds the exact host shape:
 *   .selection-popup.selection-quote-popup
 *     > div.agy-selection-pill.surface-glass.flex.rounded-md.bg-muted.text-foreground.border.border-border.shadow-sm.overflow-hidden
 *       > button[data-testid="selection-quote-button"]   span.text-sm.whitespace-nowrap
 *                                                       span.text-sm.opacity-50.whitespace-nowrap
 *       > button[data-testid="selection-btw-button"]    (same label/shortcut spans, border-l border-border)
 * and copies the host rules that decide the failing paint (compiled_tailwind.css 2.42.0):
 *   :root { --color-foreground: var(--foreground); --color-muted: var(--muted); ... }
 *   body[data-agy-theme] .surface-glass { background-color: var(--glass); ... }
 *   body[data-agy-theme] .agy-selection-pill { border-radius: var(--nux-radius-pill); ... }
 * The host stamps --glass inline on <html> per native theme (#FFFFFF light / #131317 dark), which is why a
 * dark native theme under a light Ad Astra phase painted near-black ink on dark glass.
 *
 * Runs both native themes x all six phases x Prism on/off in headless Chrome over CDP, measures computed
 * colors, real :hover (Input.dispatchMouseEvent) and real :focus-visible (Tab), and asserts WCAG contrast for
 * labels and shortcut keys plus a visible focus ring. Decoys outside the popup are recorded to prove scope.
 *
 * Usage:
 *   node scripts/check-selection-quote.mjs                 # assert (needs built dist/overlay.css)
 *   node scripts/check-selection-quote.mjs --audit         # print the full matrix, never fail
 *   OVERLAY_CSS=<path> node scripts/check-selection-quote.mjs --audit   # baseline comparison
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');
const overlayCssPath = process.env.OVERLAY_CSS || join(root, 'packages/host-overlay/dist/overlay.css');
const audit = process.argv.includes('--audit');
const chromePath = process.env.CHROME_PATH || (process.platform === 'win32'
  ? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
  : 'chromium');

const PHASES = [
  { id: 'lunar', dark: false },
  { id: 'starfield', dark: true },
  { id: 'rhine', dark: false },
  { id: 'stasis', dark: true },
  { id: 'monochrome', dark: false },
  { id: 'cathode', dark: true },
];

const NATIVE = {
  light: {
    '--glass': '#ffffff',
    '--glass-border': 'rgb(10 10 12 / 0.065)',
    '--glass-highlight': 'rgb(255 255 255 / 1)',
    '--glass-shadow': '0 12px 32px -12px rgb(16 32 80 / 0.18), 0 2px 6px -2px rgb(16 32 80 / 0.06)',
    '--foreground': '#1f1f1f',
    '--background': '#ffffff',
    '--muted': '#f4f4f5',
    '--secondary': '#f4f4f5',
    '--border': 'rgb(10 10 12 / 0.06)',
    '--card': '#ffffff',
  },
  dark: {
    '--glass': '#131317',
    '--glass-border': 'rgb(255 255 255 / 0.085)',
    '--glass-highlight': 'rgb(255 255 255 / 0.085)',
    '--glass-shadow': '0 20px 44px -12px rgb(0 0 0 / 0.375), 0 3px 10px -2px rgb(0 0 0 / 0.275)',
    '--foreground': '#ffffff',
    '--background': '#070708',
    '--muted': '#141418',
    '--secondary': '#1b1b20',
    '--border': 'rgb(255 255 255 / 0.06)',
    '--card': '#131317',
  },
};

const overlayCss = readFileSync(overlayCssPath, 'utf8');
const folder = mkdtempSync(join(tmpdir(), 'astra-quote-'));
const profile = join(folder, 'chrome-profile');
let chrome;
let cdp;

try {
  writeFileSync(join(folder, 'fixture.html'), fixture(overlayCss));

  chrome = spawn(chromePath, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--force-device-scale-factor=1',
    '--window-size=1280,900',
    `--user-data-dir=${profile}`,
    '--remote-debugging-port=0',
    'about:blank',
  ], { stdio: 'ignore', windowsHide: true });

  const port = await waitForPort(profile);
  const target = await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent('about:blank')}`, {
    method: 'PUT',
  }).then((r) => r.json());
  cdp = await connect(target.webSocketDebuggerUrl);

  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  const loaded = cdp.once('Page.loadEventFired');
  await cdp.send('Page.navigate', { url: pathToFileURL(join(folder, 'fixture.html')).href });
  await loaded;

  const rows = [];
  for (const nativeTheme of ['light', 'dark']) {
    for (const prism of [false, true]) {
      for (const phase of PHASES) {
        rows.push(await measure(nativeTheme, phase, prism));
      }
    }
  }

  const failed = audit ? [] : validate(rows);

  if (audit) {
    console.log(JSON.stringify({ overlayCss: overlayCssPath, rows }, null, 2));
  } else if (failed.length) {
    for (const row of rows) console.log(formatRow(row));
    for (const f of failed) console.error('FAIL ' + f);
    process.exitCode = 1;
  } else {
    for (const row of rows) console.log(formatRow(row));
    console.log('PASS: 2 native themes x 6 phases x Prism on/off; labels >= 7:1, shortcuts >= 4.5:1, hover repaint, focus-visible ring; scoped decoy intact');
  }
} finally {
  try { cdp?.close(); } catch { /* ignore */ }
  try { chrome?.kill(); } catch { /* ignore */ }
  for (let i = 0; i < 5; i++) {
    try { rmSync(folder, { recursive: true, force: true, maxRetries: 10 }); break; } catch { /* retry */ }
  }
}

async function measure(nativeTheme, phase, prism) {
  await cdp.evaluate(`window.__astraQuoteApply(${JSON.stringify(nativeTheme)}, ${JSON.stringify(phase.id)}, ${phase.dark}, ${prism})`);
  await pause(450); // let the body color transition (tokens-bridge) settle before sampling
  // Resting state (mouse parked outside the pill, focus on the sentinel via a fresh page focus reset).
  await cdp.evaluate(`document.body.focus?.(); document.getElementById('sentinel').blur(); document.activeElement?.blur?.(); window.scrollTo(0,0); true`);
  await mouse(2, 2);
  const rest = await cdp.evaluate(`window.__astraQuoteRead()`);

  // Real :hover over the Quote button.
  await mouse(rest.quote.rect.x, rest.quote.rect.y);
  await pause(60);
  const hover = await cdp.evaluate(`window.__astraQuoteRead()`);
  await mouse(2, 2);

  // Real :focus-visible: keyboard-only Tab from the sentinel into the Quote button.
  await mouse(2, 2);
  await cdp.evaluate(`document.body.focus?.(); document.getElementById('sentinel').focus({preventScroll:true}); true`);
  await key('Tab');
  await pause(60);
  const active = await cdp.evaluate(`document.activeElement?.dataset.testid || document.activeElement?.id || ''`);
  const focus = await cdp.evaluate(`window.__astraQuoteRead()`);
  const decoys = await cdp.evaluate(`window.__astraQuoteDecoys()`);

  return {
    nativeTheme,
    phase: phase.id,
    polar: phase.dark ? 'dark' : 'light',
    prism,
    hostGlass: rest.hostGlass,
    rest,
    hover,
    focus,
    focusTarget: active,
    decoys,
  };
}

function validate(rows) {
  const fails = [];
  const expectedDecoy = { light: 'rgb(255, 255, 255)', dark: 'rgb(19, 19, 23)' };
  for (const row of rows) {
    const at = `native ${row.nativeTheme} / ${row.phase}${row.prism ? ' / prism' : ''}`;
    if (row.rest.pill.bg === expectedDecoy[row.nativeTheme]) {
      fails.push(`${at}: pill still painted with native --glass ${row.hostGlass} (host leakage)`);
    }
    if (row.rest.label.contrast < 7) {
      fails.push(`${at}: label contrast ${row.rest.label.contrast.toFixed(2)}:1 < 7:1 (${css(row.rest.label.fg)} on ${row.rest.pill.bg})`);
    }
    if (row.rest.shortcut.contrast < 4.5) {
      fails.push(`${at}: shortcut contrast ${row.rest.shortcut.contrast.toFixed(2)}:1 < 4.5:1 (${css(row.rest.shortcut.fg)} on ${row.rest.pill.bg})`);
    }
    if (row.hover.quote.rgba.join() === row.rest.quote.rgba.join()) {
      fails.push(`${at}: hover did not repaint the quote button`);
    }
    if (row.hover.label.contrast < 7) {
      fails.push(`${at}: hover label contrast ${row.hover.label.contrast.toFixed(2)}:1 < 7:1`);
    }
    if (row.hover.shortcut.contrast < 4.5) {
      fails.push(`${at}: hover shortcut contrast ${row.hover.shortcut.contrast.toFixed(2)}:1 < 4.5:1`);
    }
    if (row.focusTarget !== 'selection-quote-button') {
      fails.push(`${at}: Tab did not land on the quote button (${row.focusTarget})`);
    }
    if (row.focus.quote.outlineStyle !== 'solid' || row.focus.quote.outlineWidth !== '2px') {
      fails.push(`${at}: focus-visible ring missing (${row.focus.quote.outlineStyle} ${row.focus.quote.outlineWidth} ${row.focus.quote.outlineColor})`);
    }
    if (row.focus.quote.rgba.join() === row.rest.quote.rgba.join()) {
      fails.push(`${at}: focus-visible did not repaint the quote button`);
    }
    if (row.focus.label.contrast < 7) {
      fails.push(`${at}: focus label contrast ${row.focus.label.contrast.toFixed(2)}:1 < 7:1`);
    }
    if (row.focus.shortcut.contrast < 4.5) {
      fails.push(`${at}: focus shortcut contrast ${row.focus.shortcut.contrast.toFixed(2)}:1 < 4.5:1`);
    }
    const decoy = row.decoys.find((d) => d.id === 'decoy-plain-pill');
    if (!(row.prism && row.polar === 'dark') && decoy.bg !== expectedDecoy[row.nativeTheme]) {
      fails.push(`${at}: scoped decoy pill changed to ${decoy.bg}; expected native glass ${expectedDecoy[row.nativeTheme]}`);
    }
  }
  return fails;
}

function css(color) {
  return `rgba(${Math.round(color[0])}, ${Math.round(color[1])}, ${Math.round(color[2])}, ${color[3].toFixed(2)})`;
}

function formatRow(row) {
  return [
    `${row.nativeTheme.padEnd(5)} ${row.phase.padEnd(10)} ${row.polar.padEnd(5)} ${row.prism ? 'prism' : 'native'}`,
    `pill ${row.rest.pill.bg}`,
    `label ${css(row.rest.label.fg)} ${row.rest.label.contrast.toFixed(1)}:1`,
    `key ${css(row.rest.shortcut.fg)} ${row.rest.shortcut.contrast.toFixed(1)}:1`,
    `hover ${row.hover.quote.bg} ${row.hover.label.contrast.toFixed(1)}:1`,
    `focus ${row.focus.quote.outlineColor}`,
  ].join(' | ');
}

/* ------------------------------------------------------------------ fixture */

function fixture(css) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<style>
  /* --- AGY 2.42.0 host replica (selectors copied from compiled_tailwind.css) --- */
  :root {
    --color-foreground: var(--foreground);
    --color-background: var(--background);
    --color-muted: var(--muted);
    --color-muted-foreground: var(--muted-foreground);
    --color-secondary: var(--secondary);
    --color-border: var(--border);
    --nux-radius-md: 12px;
    --nux-radius-lg: 16px;
    --nux-radius-pill: 999px;
    --nux-overlay-inset: 5px;
    --nux-chip-shadow: 0 4px 12px -4px rgb(16 24 40 / 0.16), 0 1px 2px rgb(16 24 40 / 0.06);
  }
  body { margin: 0; font: 14px/1.25 system-ui, sans-serif; }
  /* Tailwind preflight (host base layer) */
  button { margin: 0; padding: 0; border: 0 solid; background-color: transparent; background-image: none; font: inherit; color: inherit; }
  body[data-agy-theme] .surface-glass {
    background-color: var(--glass);
    border-color: var(--glass-border);
    -webkit-backdrop-filter: blur(20px) saturate(1.6);
    backdrop-filter: blur(20px) saturate(1.6);
    box-shadow: inset 0 1px 0 var(--glass-highlight), var(--glass-shadow);
  }
  body[data-agy-theme] .agy-selection-pill {
    border-radius: var(--nux-radius-pill);
    box-shadow: inset 0 1px 0 var(--glass-highlight), var(--nux-chip-shadow);
  }
  /* --- host utilities --- */
  .bg-muted { background-color: var(--color-muted); }
  .text-foreground { color: var(--color-foreground); }
  .border-border { border-color: var(--color-border); }
  .border { border-width: 1px; border-style: solid; }
  .border-l { border-left-width: 1px; border-left-style: solid; }
  .flex { display: flex; }
  .overflow-hidden { overflow: hidden; }
  .rounded-md { border-radius: var(--nux-radius-pill); }
  .shadow-sm { box-shadow: 0 1px 2px rgb(0 0 0 / 0.05); }
  .text-sm { font-size: 0.875rem; line-height: 1.25rem; }
  .opacity-50 { opacity: 0.5; }
  .px-2 { padding-left: 0.5rem; padding-right: 0.5rem; }
  .py-1 { padding-top: 0.25rem; padding-bottom: 0.25rem; }
  .items-center { align-items: center; }
  .justify-center { justify-content: center; }
  .gap-1 { gap: 0.25rem; }
  .shrink-0 { flex-shrink: 0; }
  .flex-1 { flex: 1 1 0%; }
  .min-w-0 { min-width: 0; }
  .whitespace-nowrap { white-space: nowrap; }
  .cursor-pointer { cursor: pointer; }
  .hover\\:bg-secondary:hover { background-color: var(--color-secondary); }
  button { margin: 0; }
  #decoy-secondary { padding: 4px 10px; }
  pre { margin: 0; padding: 8px; }
</style>
<style id="astra-overlay-css">
${css}
</style>
</head>
<body data-agy-theme="custom" class="light">
  <a id="sentinel" href="#" style="position:fixed;left:4px;top:4px;z-index:9">sentinel</a>

  <div class="selection-popup selection-quote-popup overflow-visible z-50" style="position:fixed;left:40px;top:40px">
    <div id="pill" class="agy-selection-pill surface-glass flex rounded-md bg-muted text-foreground border border-border shadow-sm overflow-hidden">
      <button id="quote" type="button" data-testid="selection-quote-button"
              class="flex items-center gap-1 justify-center px-2 py-1 transition-colors cursor-pointer hover:bg-secondary text-sm flex-1 min-w-0">
        <span class="text-sm whitespace-nowrap">Quote</span>
        <span class="text-sm opacity-50 whitespace-nowrap">Ctrl+L</span>
      </button>
      <button id="btw" type="button" data-testid="selection-btw-button"
              class="flex items-center gap-1 justify-center px-2 py-1 transition-colors cursor-pointer hover:bg-secondary text-sm border-l border-border shrink-0">
        <span class="text-sm whitespace-nowrap">Side Question</span>
        <span class="text-sm opacity-50 whitespace-nowrap">Ctrl+Shift+Enter</span>
      </button>
    </div>
  </div>

  <p id="decoy-copy" class="text-foreground" style="margin:120px 0 0 40px">Body copy should follow the phase ink.</p>
  <button id="decoy-secondary" class="bg-secondary border-border border" type="button" style="margin:12px 0 0 40px">Secondary</button>
  <pre id="decoy-code" style="margin:12px 0 0 40px;width:280px"><code>const untouched = true;</code></pre>
  <div id="decoy-plain-pill" class="agy-selection-pill surface-glass flex rounded-md bg-muted text-foreground border border-border shadow-sm overflow-hidden"
       style="position:fixed;left:40px;top:220px;padding:6px 10px">
    <span class="text-sm whitespace-nowrap">Glass outside the popup</span>
  </div>

<script>
window.__astraQuoteApply = (nativeTheme, preset, dark, prism) => {
  const root = document.documentElement;
  root.setAttribute('data-astra-engine', 'on');
  root.setAttribute('data-astra-preset', preset);
  root.setAttribute('data-astra-density', 'standard');
  root.setAttribute('data-astra-motion', 'on');
  if (dark) root.setAttribute('data-astra-dark', '1');
  else root.removeAttribute('data-astra-dark');
  if (prism) root.setAttribute('data-ag-cs-style', 'crystal');
  else root.removeAttribute('data-ag-cs-style');
  document.body.dataset.agyTheme = 'custom';
  document.body.classList.toggle('dark', nativeTheme === 'dark');
  document.body.classList.toggle('light', nativeTheme === 'light');
  const native = __ASTRA_NATIVE[nativeTheme];
  for (const [key, value] of Object.entries(native)) root.style.setProperty(key, value);
  return true;
};

const canvas = document.createElement('canvas');
canvas.width = canvas.height = 1;
const ctx = canvas.getContext('2d', { willReadFrequently: true });
function rgba(color) {
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = '#010203';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1, 1);
  const d = ctx.getImageData(0, 0, 1, 1).data;
  return [d[0], d[1], d[2], d[3] / 255];
}
function over(fg, bg) {
  const a = fg[3];
  return [fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a), 1];
}
function lum(c) {
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
}
function contrast(a, b) {
  const l1 = lum(a), l2 = lum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
function bgOf(el) {
  const c = rgba(getComputedStyle(el).backgroundColor);
  return c[3] < 1 ? over(c, rgba(getComputedStyle(el.parentElement).backgroundColor)) : c;
}
function textOf(el, base) {
  const cs = getComputedStyle(el);
  const c = rgba(cs.color);
  const opacity = Number(cs.opacity);
  return over([c[0], c[1], c[2], c[3] * opacity], base);
}
window.__astraQuoteRead = () => {
  const pill = document.getElementById('pill');
  const quote = document.getElementById('quote');
  const btw = document.getElementById('btw');
  const label = quote.querySelector('span.text-sm:not(.opacity-50)');
  const key = quote.querySelector('span.opacity-50');
  const pillBg = bgOf(pill);
  const quoteBg = bgOf(quote);
  const q = getComputedStyle(quote);
  const rect = quote.getBoundingClientRect();
  const readText = (el, bg) => {
    const fg = rgba(getComputedStyle(el).color);
    return { fg, contrast: contrast(textOf(el, bg), bg) };
  };
  return {
    hostGlass: getComputedStyle(document.documentElement).getPropertyValue('--glass').trim(),
    pill: { bg: getComputedStyle(pill).backgroundColor, rgba: pillBg },
    quote: {
      bg: getComputedStyle(quote).backgroundColor,
      rgba: quoteBg,
      rect: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
      outlineStyle: q.outlineStyle,
      outlineWidth: q.outlineWidth,
      outlineColor: q.outlineColor,
    },
    btw: { bg: getComputedStyle(btw).backgroundColor },
    label: readText(label, quoteBg),
    shortcut: readText(key, quoteBg),
  };
};
window.__astraQuoteDecoys = () => {
  const ids = ['decoy-secondary', 'decoy-code', 'decoy-plain-pill'];
  const out = ids.map((id) => {
    const el = document.getElementById(id);
    const cs = getComputedStyle(el);
    return { id, bg: cs.backgroundColor, color: cs.color, borderColor: cs.borderColor };
  });
  const plain = document.getElementById('decoy-plain-pill');
  return out.map((row) => row.id === 'decoy-plain-pill'
    ? { ...row, bg: getComputedStyle(plain).backgroundColor }
    : row);
};
const __ASTRA_NATIVE = ${JSON.stringify(NATIVE)};
</script>
</body>
</html>`;
}

/* ----------------------------------------------------------------------- CDP */

async function waitForPort(profileDir) {
  const file = join(profileDir, 'DevToolsActivePort');
  const started = Date.now();
  while (Date.now() - started < 20000) {
    if (existsSync(file)) {
      const [port] = readFileSync(file, 'utf8').split('\n');
      if (port) return Number(port);
    }
    await pause(50);
  }
  throw new Error('Chrome DevToolsActivePort not found; contents: ' + (existsSync(file) ? readFileSync(file, 'utf8') : '<missing>'));
}

function connect(url) {
  return new Promise((resolvePromise, reject) => {
    const ws = new WebSocket(url);
    let next = 0;
    const pending = new Map();
    const waiters = new Map();
    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id !== undefined) {
        const entry = pending.get(msg.id);
        if (!entry) return;
        pending.delete(msg.id);
        if (msg.error) entry.reject(new Error(msg.method + ': ' + JSON.stringify(msg.error)));
        else entry.resolve(msg.result);
        return;
      }
      const list = waiters.get(msg.method);
      if (list?.length) list.shift()(msg.params);
    };
    ws.onerror = reject;
    ws.onopen = () => {
      resolvePromise({
        send(method, params = {}) {
          const id = ++next;
          return new Promise((res, rej) => {
            pending.set(id, { resolve: res, reject: rej });
            ws.send(JSON.stringify({ id, method, params }));
          });
        },
        once(method) {
          return new Promise((res) => {
            const list = waiters.get(method) || [];
            list.push(res);
            waiters.set(method, list);
          });
        },
        async evaluate(expression) {
          const result = await this.send('Runtime.evaluate', {
            expression,
            returnByValue: true,
            awaitPromise: true,
            userGesture: true,
          });
          if (result.exceptionDetails) {
            throw new Error('evaluate failed: ' + (result.exceptionDetails.exception?.description || result.exceptionDetails.text));
          }
          return result.result.value;
        },
        close() { ws.close(); },
      });
    };
  });
}

async function mouse(x, y) {
  await cdp.send('Input.dispatchMouseEvent', {
    type: 'mouseMoved', x: Math.round(x), y: Math.round(y), button: 'none', pointerType: 'mouse',
  });
}

async function key(name) {
  const code = name === 'Tab' ? 9 : undefined;
  await cdp.send('Input.dispatchKeyEvent', {
    type: 'rawKeyDown', key: name, code: name, windowsVirtualKeyCode: code, nativeVirtualKeyCode: code,
  });
  await cdp.send('Input.dispatchKeyEvent', {
    type: 'keyUp', key: name, code: name, windowsVirtualKeyCode: code, nativeVirtualKeyCode: code,
  });
}

function pause(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
