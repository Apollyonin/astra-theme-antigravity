import { buildSync } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const chrome = process.env.CHROME_PATH || (process.platform === 'win32'
  ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : 'chromium');
const folder = mkdtempSync(join(tmpdir(), 'astra-ssh-host-'));

try {
  const css = resolve('packages/host-overlay/dist/overlay.css');
  const code = buildSync({
    stdin: {
      resolveDir: resolve('packages/host-overlay/src'),
      contents: `
        import { AstraStateStore } from './theme-engine/state';
        import {
          refreshSshRemoteInfo,
          resetSshRemoteCache,
          syncSshRemoteRootAttr,
        } from './dom-adapters/ssh-remote';
        import { syncStageLayer } from './widgets/stage-and-chrome';
        import { syncVintageDecks } from './widgets/vintage-decks';
        (${test.toString()})().catch(e => {
          document.body.textContent = 'FAIL ' + (e && e.stack ? e.stack : String(e));
        });
      `,
    },
    bundle: true,
    write: false,
  }).outputFiles[0].text;

  const file = join(folder, 'test.html');
  writeFileSync(
    file,
    `<!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
        <style>${readFileSync(css, 'utf8')}</style>
        <style>
          body { margin: 0; }
          [data-astra-shell="workstation"] { display: flex; height: 100vh; }
        </style>
      </head>
      <body>
        <div id="split" data-testid="sidebar-split" data-astra-shell="workstation">
          <div role="navigation" class="bg-sidebar" style="width:240px;flex:none">
            <div data-testid="sidebar-navigation-items">
              <a data-testid="new-conversation-button" href="#new">New</a>
              <button type="button">Plugins</button>
              <button type="button">Automations</button>
            </div>
            <div data-astra-module="parked-native" id="parked-footer">
              <button type="button" data-testid="settings-button">Settings</button>
            </div>
          </div>
          <main style="flex:1"><div class="surface-composer"></div></main>
        </div>
        <script>${code}</script>
      </body>
    </html>`
  );

  const output = execFileSync(
    chrome,
    [
      '--headless',
      '--disable-extensions',
      '--no-first-run',
      '--user-data-dir=' + folder,
      '--window-size=1280,900',
      '--virtual-time-budget=3000',
      '--dump-dom',
      pathToFileURL(file).href,
    ],
    { encoding: 'utf8', timeout: 30000, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }
  );
  assert.ok(output.includes('<body>PASS'), output.slice(-1500));
  console.log('PASS: SSH host indicator (API ssh/local, DOM fallback, 6 presets, truncation/copy, cleanup)');
} finally {
  rmSync(folder, { recursive: true, force: true, maxRetries: 4 });
}

async function test() {
  const check = (ok, why) => {
    if (!ok) throw new Error(why);
  };
  const root = document.documentElement;
  const store = new AstraStateStore();
  const noop = () => {};
  let keyClicks = 0;
  const callbacks = {
    onCyclePhase: noop,
    onTogglePolarity: noop,
    onToggleEnabled: noop,
    onKeyClick: () => { keyClicks += 1; },
    onViewSwitch: noop,
  };

  const applyAll = async (enabled, presetId, forceRefresh = true) => {
    store.applyExternalConfig({ enabled, preset: presetId, motion: false });
    store.applyRootAttributes();
    const preset = store.getActivePreset();
    const info = await refreshSshRemoteInfo(undefined, forceRefresh);
    const sshHost = enabled && info.isRemote ? info.host : null;
    syncSshRemoteRootAttr(enabled, info);
    syncStageLayer(enabled, preset, sshHost);
    syncVintageDecks(enabled, false, preset, callbacks, sshHost);
    return info;
  };

  const getDeckShadow = () => document.getElementById('adastra-command-deck-host')?.shadowRoot || null;

  // Case 1: SSH window via official window.sshRemote API across all 6 presets
  window.sshRemote = {
    kind: 'ssh',
    getState: async () => ({
      currentHost: 'lrt-pc',
      connectedHosts: ['lrt-pc', 'a100-server'],
    }),
  };

  const presets = ['lunar', 'starfield', 'rhine', 'stasis', 'monochrome', 'cathode'];
  for (const presetId of presets) {
    resetSshRemoteCache();
    const info = await applyAll(true, presetId, true);
    check(info.isRemote === true && info.host === 'lrt-pc' && info.source === 'api', `case1 info ${presetId}`);
    check(root.getAttribute('data-astra-ssh-host') === 'lrt-pc', `case1 root attr ${presetId}`);

    const shadow = getDeckShadow();
    check(Boolean(shadow), `case1 deck shadow ${presetId}`);
    const sshWrap = shadow.getElementById('deck-ssh-wrap');
    const sshBadge = shadow.getElementById('deck-ssh-badge');
    const sshHostEl = shadow.getElementById('deck-ssh-host');
    const backBtn = shadow.getElementById('deck-back-btn');
    const utilityCluster = shadow.querySelector('.utility-cluster');

    check(sshWrap && !sshWrap.hidden, `case1 wrap visible ${presetId}`);
    const badgeRect = sshBadge.getBoundingClientRect();
    const backRect = backBtn.getBoundingClientRect();
    const utilRect = utilityCluster.getBoundingClientRect();
    check(badgeRect.width > 0 && badgeRect.height > 0, `case1 badge rect ${presetId}`);
    check(badgeRect.left >= backRect.right - 0.5, `case1 no overlap with back btn ${presetId}`);
    check(badgeRect.right <= utilRect.left + 0.5, `case1 no overlap with utility cluster ${presetId}`);
    check(sshHostEl.textContent === 'lrt-pc', `case1 host text ${presetId}`);

    const sshTagEl = shadow.getElementById('deck-ssh-tag');
    const hostFont = getComputedStyle(sshHostEl).fontFamily;
    const tagFont = getComputedStyle(sshTagEl).fontFamily;
    check(
      hostFont.includes('Saira Variable') || hostFont.includes('Tektur Variable'),
      `case1 host font mismatch ${presetId}: ${hostFont}`
    );
    check(
      tagFont.includes('AstraHUD-Telemetry'),
      `case1 tag font mismatch ${presetId}: ${tagFont}`
    );

    const accent = getComputedStyle(document.getElementById('adastra-command-deck-host'))
      .getPropertyValue('--deck-ssh-accent')
      .trim();
    check(accent.length > 0, `case1 ssh accent ${presetId}`);

    const ribSsh = document.getElementById('adastra-rib-ssh');
    check(ribSsh && !ribSsh.hidden, `case1 ribbon visible ${presetId}`);
    check(ribSsh.textContent === 'SSH // lrt-pc', `case1 ribbon text ${presetId}`);
    check(getComputedStyle(ribSsh).display !== 'none', `case1 ribbon computed display ${presetId}`);
    const ribFont = getComputedStyle(ribSsh).fontFamily;
    check(ribFont.includes('AstraHUD-Telemetry'), `case1 ribbon font mismatch ${presetId}: ${ribFont}`);
  }

  // Case 2: Local window must NEVER misreport connectedHosts as SSH
  resetSshRemoteCache();
  window.sshRemote = {
    kind: 'local',
    getState: async () => ({
      currentHost: null,
      connectedHosts: ['lrt-pc'],
    }),
  };
  const localInfo = await applyAll(true, 'lunar', true);
  check(localInfo.isRemote === false && localInfo.host === null && localInfo.source === 'api', 'case2 local info');
  check(!root.hasAttribute('data-astra-ssh-host'), 'case2 root attr absent');
  check(getDeckShadow().getElementById('deck-ssh-wrap').hidden === true, 'case2 deck hidden');
  check(document.getElementById('adastra-rib-ssh').hidden === true, 'case2 ribbon hidden');

  // Case 3: DOM fallback when window.sshRemote is unavailable
  delete window.sshRemote;
  resetSshRemoteCache();
  const plainDomInfo = await applyAll(true, 'lunar', true);
  check(plainDomInfo.isRemote === false && plainDomInfo.host === null, 'case3 plain dom no false positive');
  check(!root.hasAttribute('data-astra-ssh-host'), 'case3 plain dom attr absent');

  const indicator = document.createElement('div');
  indicator.setAttribute('data-testid', 'remote-host-indicator');
  indicator.textContent = 'SSH: gpu-node-01';
  document.getElementById('parked-footer').appendChild(indicator);

  resetSshRemoteCache();
  const domInfo = await applyAll(true, 'lunar', true);
  check(domInfo.isRemote === true && domInfo.host === 'gpu-node-01' && domInfo.source === 'dom', 'case3 dom fallback');
  check(root.getAttribute('data-astra-ssh-host') === 'gpu-node-01', 'case3 dom root attr');
  check(getDeckShadow().getElementById('deck-ssh-host').textContent === 'gpu-node-01', 'case3 deck text');
  check(document.getElementById('adastra-rib-ssh').textContent === 'SSH // gpu-node-01', 'case3 ribbon text');
  indicator.remove();

  // Case 4: Long hostname truncation + click copy feedback
  const longHost = 'very-long-remote-ssh-hostname-cluster-node-01.internal.example.com';
  window.sshRemote = {
    kind: 'ssh',
    getState: async () => ({ currentHost: longHost, connectedHosts: [longHost] }),
  };
  resetSshRemoteCache();
  await applyAll(true, 'starfield', true);
  const longBadge = getDeckShadow().getElementById('deck-ssh-badge');
  const longTag = getDeckShadow().getElementById('deck-ssh-tag');
  check(longBadge.getBoundingClientRect().width <= 222, `case4 width truncated: ${longBadge.getBoundingClientRect().width}`);
  check(longBadge.title.includes(longHost.slice(0, 64)), 'case4 title contains host');
  let copiedText = '';
  try {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (v) => { copiedText = v; } },
    });
  } catch {
    // Some headless contexts disallow redefining navigator.clipboard
  }
  longBadge.click();
  check(keyClicks === 1, 'case4 key click callback');
  check(longBadge.classList.contains('copied'), 'case4 copied class');
  check(longTag.textContent === 'COPIED', 'case4 copied tag');
  if (copiedText) {
    check(copiedText === longHost.slice(0, 64), 'case4 clipboard text');
  }

  // Case 5: Disable / BYPASS cleanup
  await applyAll(false, 'lunar', false);
  check(!root.hasAttribute('data-astra-ssh-host'), 'case5 root attr removed');
  check(!document.getElementById('adastra-command-deck-host'), 'case5 deck removed');
  check(!document.getElementById('adastra-cinema-ribbon'), 'case5 ribbon removed');

  document.body.textContent = 'PASS';
}
