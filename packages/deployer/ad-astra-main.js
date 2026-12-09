'use strict';

// AD ASTRA OVERLAY v1.1.1.1 (Electron Main Process Mount Module)
// Injected into app.asar/dist/ad-astra-main.js by packages/deployer/patch_asar.py.
// Zero resident daemons; watches ~/.gemini/antigravity/ad-astra/ only while the window lives.

const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const AD_ASTRA_HOME = path.join(os.homedir(), '.gemini', 'antigravity', 'ad-astra');
const DEPLOY_FILE = path.join(AD_ASTRA_HOME, 'deploy.json');
const CONFIG_FILE = path.join(AD_ASTRA_HOME, 'config.json');
const FALLBACK_ASSETS = path.join(AD_ASTRA_HOME, 'assets');

const attached = new WeakSet();

function readJsonSafe(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw.trim()) return null;
    return JSON.parse(raw);
  } catch (err) {
    console.error('[ad-astra] failed to parse JSON:', filePath, err && err.message);
    return null;
  }
}

function readDeployMeta() {
  return readJsonSafe(DEPLOY_FILE) || {};
}

function resolveOverlayRoots(deployMeta) {
  const roots = [];
  if (deployMeta && typeof deployMeta.overlayDistDir === 'string' && deployMeta.overlayDistDir.trim()) {
    roots.push(deployMeta.overlayDistDir.trim());
  }
  roots.push(FALLBACK_ASSETS);
  return roots;
}

function readOverlayAsset(filename, deployMeta) {
  const roots = resolveOverlayRoots(deployMeta);
  for (const root of roots) {
    try {
      const candidate = path.join(root, filename);
      if (fs.existsSync(candidate)) {
        return fs.readFileSync(candidate, 'utf8');
      }
    } catch (err) {
      console.error('[ad-astra] read asset error:', filename, err && err.message);
    }
  }
  return null;
}

function readUserConfig() {
  const parsed = readJsonSafe(CONFIG_FILE);
  return parsed && typeof parsed === 'object' ? parsed : null;
}

function hashObject(obj) {
  try {
    return crypto.createHash('sha256').update(JSON.stringify(obj)).digest('hex');
  } catch {
    return '';
  }
}

exports.attach = function attach(wc) {
  if (!wc || typeof wc !== 'object' || attached.has(wc)) return;
  attached.add(wc);

  let generation = 0;
  let lastPushedHash = '';
  let insertedCssKey = null;
  let watcher = null;
  let debounceTimer = null;

  function stopWatcher() {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    if (watcher) {
      try {
        watcher.close();
      } catch {
        // Ignore close errors
      }
      watcher = null;
    }
  }

  function pushConfigUpdate() {
    if (wc.isDestroyed && wc.isDestroyed()) {
      stopWatcher();
      return;
    }
    const cfg = readUserConfig();
    if (!cfg) return;
    const digest = hashObject(cfg);
    if (digest && digest === lastPushedHash) return;
    lastPushedHash = digest;

    const payload = JSON.stringify(cfg);
    wc.executeJavaScript(
      `window.__AD_ASTRA__ && typeof window.__AD_ASTRA__.__applyExternalConfig === 'function' && window.__AD_ASTRA__.__applyExternalConfig(${payload});`,
      true
    ).catch((err) => {
      console.error('[ad-astra] pushConfigUpdate failed:', err && err.message);
    });
  }

  function ensureConfigWatcher() {
    if (watcher) return;
    try {
      fs.mkdirSync(AD_ASTRA_HOME, { recursive: true });
      watcher = fs.watch(AD_ASTRA_HOME, (_eventType, filename) => {
        if (filename && !String(filename).toLowerCase().startsWith('config.json')) return;
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          debounceTimer = null;
          pushConfigUpdate();
        }, 80);
      });
      watcher.on('error', (err) => {
        console.error('[ad-astra] config watcher error:', err && err.message);
        stopWatcher();
      });
    } catch (err) {
      console.error('[ad-astra] failed to start config watcher:', err && err.message);
    }
  }

  async function mount() {
    const gen = generation;
    if (wc.isDestroyed && wc.isDestroyed()) return;

    const deployMeta = readDeployMeta();
    const css = readOverlayAsset('overlay.css', deployMeta);
    const js = readOverlayAsset('overlay.js', deployMeta);
    if (!css || !js) {
      console.error('[ad-astra] missing overlay assets (overlay.css / overlay.js)');
      return;
    }

    const initialConfig = readUserConfig();
    if (initialConfig) {
      lastPushedHash = hashObject(initialConfig);
    }
    const bootstrapPayload = JSON.stringify({
      config: initialConfig || undefined,
      deployMeta: {
        version: '1.1.1.1',
        overlayDistDir: deployMeta.overlayDistDir || '',
        injectedAt: deployMeta.updatedAt || '',
      },
    });

    try {
      if (gen !== generation || (wc.isDestroyed && wc.isDestroyed())) return;
      if (insertedCssKey && typeof wc.removeInsertedCSS === 'function') {
        try {
          await wc.removeInsertedCSS(insertedCssKey);
        } catch {
          // Ignore stale CSS key on page navigation
        }
        insertedCssKey = null;
      }
      insertedCssKey = await wc.insertCSS(css, { cssOrigin: 'user' });
      if (gen !== generation || (wc.isDestroyed && wc.isDestroyed())) return;
      await wc.executeJavaScript(
        `(() => { window.__AD_ASTRA_BOOTSTRAP__ = ${bootstrapPayload}; })();\n${js}`,
        true
      );
      ensureConfigWatcher();
    } catch (err) {
      console.error('[ad-astra] mount failed:', err && err.message);
    }
  }

  wc.on('dom-ready', () => {
    generation += 1;
    void mount();
  });

  if (typeof wc.once === 'function') {
    wc.once('destroyed', stopWatcher);
  }
};
