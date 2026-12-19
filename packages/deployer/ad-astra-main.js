'use strict';

// AD ASTRA OVERLAY v1.3.1.9 (Electron Main Process Mount Module)
// Injected into app.asar/dist/ad-astra-main.js by packages/deployer/patch_asar.py.
// Zero resident daemons; watches ~/.gemini/antigravity/ad-astra/ only while the window lives.

const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const AD_ASTRA_HOME_OVERRIDE = process.env.AD_ASTRA_HOME && process.env.AD_ASTRA_HOME.trim();
const AD_ASTRA_HOME = AD_ASTRA_HOME_OVERRIDE
  ? path.resolve(AD_ASTRA_HOME_OVERRIDE)
  : path.join(os.homedir(), '.gemini', 'antigravity', 'ad-astra');
const DEPLOY_FILE = path.join(AD_ASTRA_HOME, 'deploy.json');
const CONFIG_FILE = path.join(AD_ASTRA_HOME, 'config.json');
const FALLBACK_ASSETS = path.join(AD_ASTRA_HOME, 'assets');

const attached = new WeakSet();
const EXTERNAL_MAIN_FILE = path.join(AD_ASTRA_HOME, 'ad-astra-main.js');
const embedded = { version: '1.3.1.9' };
const repo = 'Apollyonin/astra-theme-antigravity';
const githubHosts = new Set(['github.com', 'api.github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com']);
const versionPattern = /^\d+\.\d+\.\d+(?:\.\d+)?$/;

function installedVersion(meta) {
  const plugin = path.join(os.homedir(), '.gemini', 'config', 'plugins', 'ad-astra-studio', 'plugin.json');
  for (const value of [meta.version, meta.installedVersion, readJsonSafe(plugin)?.version]) {
    if (typeof value === 'string' && versionPattern.test(value)) return value;
  }
  return embedded.version;
}

function compareVersion(a, b) {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (let i = 0; i < 4; i++) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff) return diff;
  }
  return 0;
}

function githubJson(url, redirects = 3, deadline = Date.now() + 6000) {
  return new Promise((resolve, reject) => {
    const target = new URL(url);
    if (target.protocol !== 'https:' || !githubHosts.has(target.host) || target.username || target.password || Date.now() >= deadline) {
      return reject(new Error('Invalid GitHub request'));
    }
    const req = require('node:https').get(target, { headers: { 'User-Agent': 'Ad-Astra-Studio' } }, res => {
      res.on('error', reject);
      if (res.statusCode >= 300 && res.statusCode < 400 && redirects && res.headers.location) {
        res.resume();
        try {
          resolve(githubJson(new URL(res.headers.location, target), redirects - 1, deadline));
        } catch (error) { reject(error); }
        return;
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error('GitHub unavailable'));
      }
      let body = '';
      res.setEncoding('utf8');
      res.on('data', chunk => {
        body += chunk;
        if (body.length > 1048576) res.destroy(new Error('Oversized response'));
      });
      res.on('end', () => {
        try { resolve(JSON.parse(body)); } catch (error) { reject(error); }
      });
    });
    const timer = setTimeout(() => req.destroy(new Error('Timeout')), deadline - Date.now());
    req.on('close', () => clearTimeout(timer));
    req.on('error', reject);
  });
}

function mandatoryPayload(currentVersion, manifest, releaseUrl) {
  const latestVersion = manifest.version;
  const minSupportedVersion = manifest.minSupportedVersion || '1.2.1';
  if (![latestVersion, minSupportedVersion].every(v => typeof v === 'string' && versionPattern.test(v))) return;
  const belowBaseline = compareVersion(currentVersion, minSupportedVersion) < 0;
  const mandatoryReleasePending = manifest.mandatory === true && compareVersion(latestVersion, currentVersion) > 0;
  if (!belowBaseline && !mandatoryReleasePending) return;
  return {
    currentVersion, latestVersion, minSupportedVersion, releaseUrl,
    mandatoryReason: typeof manifest.mandatoryReason === 'string' ? manifest.mandatoryReason : '',
    checkedAt: new Date().toISOString(), channel: 'stable',
  };
}

// External modules are reloaded per window. Share the single check across all copies.
const sessionKey = Symbol.for('ad-astra.startupStableCheck');
function scheduleStableCheck(wc) {
  if (!process[sessionKey]) {
    process[sessionKey] = new Promise(resolve => setTimeout(resolve, 3500)).then(async () => {
      const release = await githubJson('https://api.github.com/repos/' + repo + '/releases/latest');
      if (release.prerelease || release.draft) return;
      const asset = release.assets.find(item => item.name === 'ad-astra-manifest.json');
      if (!asset) return;
      const manifest = await githubJson(asset.browser_download_url);
      if (release.tag_name !== 'v' + manifest.version) return;
      return mandatoryPayload(installedVersion(readDeployMeta()), manifest,
        'https://github.com/' + repo + '/releases/tag/' + release.tag_name);
    }).catch(() => undefined);
  }
  process[sessionKey].then(payload => {
    if (!payload || wc.isDestroyed?.()) return;
    return wc.executeJavaScript(
      'window.__AD_ASTRA_MANDATORY_UPDATE__ = ' + JSON.stringify(payload) +
      '; window.__AD_ASTRA__?.showMandatoryUpdateBanner?.(window.__AD_ASTRA_MANDATORY_UPDATE__);'
    );
  }).catch(() => {});
}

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
  if (path.resolve(__filename) !== path.resolve(EXTERNAL_MAIN_FILE) && fs.existsSync(EXTERNAL_MAIN_FILE)) {
    try {
      const resolved = require.resolve(EXTERNAL_MAIN_FILE);
      if (fs.realpathSync(resolved) !== fs.realpathSync(__filename)) {
        delete require.cache[resolved];
        const ext = require(resolved);
        return ext.attach(wc);
      }
    } catch (error) {
      console.warn('[ad-astra] using embedded mount:', error.message);
    }
  }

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
        version: installedVersion(deployMeta),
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
    scheduleStableCheck(wc);
    void mount();
  });

  if (typeof wc.once === 'function') {
    wc.once('destroyed', stopWatcher);
  }
};
