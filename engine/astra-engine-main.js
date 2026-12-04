'use strict';

// ASTRA STANDALONE THEME ENGINE (Main Process Mount Module)
// Injected into app.asar/dist/astra-engine-main.js by patch_asar_astra.py.
// Completely independent of custom_theme or any third-party plugin.

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const ENGINE_HOME = path.join(os.homedir(), '.gemini', 'antigravity', 'astra_engine');
const CONFIG_FILE = path.join(ENGINE_HOME, 'config.json');
const FALLBACK_ASSETS = path.join(ENGINE_HOME, 'assets');

const attached = new WeakSet();

function readSourceRoots() {
  const roots = [];
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
      if (cfg && typeof cfg.sourceDir === 'string' && cfg.sourceDir.trim()) {
        roots.push(cfg.sourceDir.trim());
      }
    }
  } catch (err) {
    console.error('[astra-engine] bad config.json:', err && err.message);
  }
  roots.push(FALLBACK_ASSETS);
  return roots;
}

function readFirstExisting(relPath) {
  const roots = readSourceRoots();
  for (const root of roots) {
    try {
      const candidate = path.join(root, relPath);
      if (fs.existsSync(candidate)) {
        return fs.readFileSync(candidate, 'utf8');
      }
    } catch (err) {
      console.error('[astra-engine] read asset error:', err && err.message);
    }
  }
  return null;
}

exports.attach = function attach(wc) {
  if (!wc || typeof wc !== 'object' || attached.has(wc)) return;
  attached.add(wc);

  let generation = 0;

  async function mount() {
    const gen = generation;
    if (wc.isDestroyed && wc.isDestroyed()) return;

    const css = readFirstExisting(path.join('themes', 'astra-core.css'));
    const js = readFirstExisting(path.join('engine', 'astra-runtime.js'));
    const rawPresets = readFirstExisting(path.join('themes', 'presets.json'));

    if (!css || !js) {
      console.error('[astra-engine] missing core assets (astra-core.css / astra-runtime.js)');
      return;
    }

    let presets = [];
    try {
      presets = rawPresets ? JSON.parse(rawPresets) : [];
    } catch (err) {
      console.error('[astra-engine] bad presets.json:', err && err.message);
      presets = [];
    }

    try {
      if (gen !== generation || (wc.isDestroyed && wc.isDestroyed())) return;
      await wc.insertCSS(css, { cssOrigin: 'user' });
      if (gen !== generation || (wc.isDestroyed && wc.isDestroyed())) return;
      await wc.executeJavaScript(
        `(() => {
          const ASTRA_PRESETS = ${JSON.stringify(presets)};
          ${js}
        })()`,
        true
      );
    } catch (err) {
      console.error('[astra-engine] mount failed:', err && err.message);
    }
  }

  wc.on('dom-ready', () => {
    generation += 1;
    void mount();
  });
};
