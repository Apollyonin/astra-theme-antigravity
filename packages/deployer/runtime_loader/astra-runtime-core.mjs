// Ad Astra // Runtime Loader — CDP core
//
// Dependency-free helpers for the experimental macOS runtime loader.
// This module never touches the filesystem of Antigravity.app, never talks to a
// browser it did not start, and never evaluates anything outside a target page
// that passed the trust policy below.
//
// Node 22+ is required for the global WebSocket implementation.

import { randomUUID } from 'node:crypto';
import fs from 'node:fs';

export const LOADER_ID = 'ad-astra-runtime-loader';
export const STYLE_ID = 'adastra-runtime-loader-style';
export const OVERRIDE_STYLE_ID = 'adastra-host-override';

const MAX_PORT_FILE_BYTES = 512;
const DEVTOOLS_BROWSER_PATH = /^\/devtools\/browser\/[A-Za-z0-9._-]{8,}$/;
const WS_URL_PATTERN = /^ws:\/\/(?:127\.0\.0\.1|localhost|\[::1\]):(\d{1,5})(\/devtools\/browser\/[A-Za-z0-9._-]{8,})$/;
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

// Paths inside the Hub that must never receive the overlay: preview panes,
// streamed artifacts, the API surface and devtools frontends all render
// foreign content inside the same process.
const DENIED_PATH = /^\/(?:viewer|preview|sandbox|stream|api|assets|static|files|devtools|__devtools__|node_modules)(?:\/|$)/i;

const PHASE_IDS = new Set(['lunar', 'starfield', 'rhine', 'stasis', 'monochrome', 'cathode']);
const DENSITIES = new Set(['compact', 'standard', 'spacious']);
const HOME_STYLES = new Set(['ad-astra', 'obsidian-prism']);
const LOCALES = new Set(['zh', 'en']);
const CHANNELS = new Set(['stable', 'beta']);
const LATIN_FONTS = new Set([
  'saira', 'tektur', 'bruno-ace', 'audiowide', 'jetbrains-mono', 'inter', 'segoe-ui', 'system', 'custom',
]);
const CJK_FONTS = new Set([
  'noto-sans-sc', 'glow-sans-sc', 'microsoft-yahei', 'pingfang-sc', 'sarasa-gothic', 'lxgw-wenkai',
  'noto-serif-sc', 'system', 'custom',
]);
const HEADING_FONTS = new Set(['saira', 'tektur', 'astra-hud', 'bruno-ace', 'audiowide']);
const TELEMETRY_KEYS = [
  'unifyEnabled', 'pulseSpeed', 'pulseCache', 'pulseContext', 'pulseQuota', 'capsuleQuota', 'capsuleContext',
];
const COMMAND_TYPES = new Set(['replay_boot', 'test_shockwave']);
const COMMAND_MAX_AGE_MS = 15_000;

// Attributes the overlay owns on <html>. Removed again on dispose.
const ENGINE_ATTRIBUTES = [
  'data-astra-engine', 'data-astra-preset', 'data-astra-density', 'data-astra-motion',
  'data-astra-power', 'data-astra-dark', 'data-astra-home-style', 'data-astra-login-state',
  'data-astra-streaming', 'data-astra-view',
];

export class LoaderError extends Error {
  constructor(code, message, details) {
    super(message);
    this.name = 'LoaderError';
    this.code = code;
    if (details !== undefined) this.details = details;
  }
}

export function isLoopbackHost(hostname) {
  return typeof hostname === 'string' && LOOPBACK_HOSTS.has(hostname.toLowerCase());
}

/** Extract the DevTools banner Chromium writes to stderr, newest occurrence wins. */
export function parseDevToolsBanner(text) {
  if (typeof text !== 'string' || !text) return null;
  const re = /DevTools listening on (ws:\/\/(?:127\.0\.0\.1|localhost|\[::1\]):(\d{1,5})(\/devtools\/browser\/[A-Za-z0-9._-]{8,}))/g;
  let match;
  let last = null;
  while ((match = re.exec(text)) !== null) last = match;
  if (!last) return null;
  const port = Number(last[2]);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) return null;
  return { wsUrl: last[1], port, browserPath: last[3], source: 'stderr' };
}

/**
 * Read the userData/DevToolsActivePort record written by the Antigravity host.
 *
 * The file doubles as the CDP secret, so it is only accepted when it is a
 * regular non-symlink file owned by the current user, mode 0600, and freshly
 * written after we started our own child process.
 */
export function readDevToolsActivePort(filePath, options = {}) {
  const {
    sinceMs = 0,
    uid = typeof process.getuid === 'function' ? process.getuid() : null,
    fsImpl = fs,
    enforcePermissions = process.platform !== 'win32',
  } = options;

  let stat;
  try {
    stat = fsImpl.lstatSync(filePath);
  } catch (err) {
    throw new LoaderError('port-file-missing', 'DevToolsActivePort was not created by our child process', {
      path: filePath, cause: err?.code,
    });
  }
  if (stat.isSymbolicLink()) {
    throw new LoaderError('port-file-symlink', 'Refusing a symlinked DevToolsActivePort', { path: filePath });
  }
  if (!stat.isFile()) {
    throw new LoaderError('port-file-not-regular', 'DevToolsActivePort is not a regular file', { path: filePath });
  }
  if (enforcePermissions && (stat.mode & 0o077) !== 0) {
    throw new LoaderError('port-file-permissions', 'DevToolsActivePort must be mode 0600', {
      path: filePath, mode: (stat.mode & 0o777).toString(8),
    });
  }
  if (uid !== null && stat.uid !== uid) {
    throw new LoaderError('port-file-owner', 'DevToolsActivePort is not owned by the current user', {
      path: filePath, uid: stat.uid, expected: uid,
    });
  }
  if (stat.mtimeMs < sinceMs - 1000) {
    throw new LoaderError('port-file-stale', 'DevToolsActivePort predates our child process', {
      path: filePath, mtimeMs: stat.mtimeMs, sinceMs,
    });
  }
  if (stat.size === 0 || stat.size > MAX_PORT_FILE_BYTES) {
    throw new LoaderError('port-file-size', 'DevToolsActivePort has an unexpected size', { size: stat.size });
  }

  const text = fsImpl.readFileSync(filePath, 'utf8');
  const lines = text.split(/\r?\n/).filter((line) => line.length > 0);
  if (lines.length < 2) {
    throw new LoaderError('port-file-format', 'DevToolsActivePort is missing its browser path');
  }
  const port = Number(lines[0]);
  if (!Number.isInteger(port) || port <= 0 || port > 65535 || String(port) !== lines[0].trim()) {
    throw new LoaderError('port-file-format', 'DevToolsActivePort has an invalid port');
  }
  const browserPath = lines[1].trim();
  if (!DEVTOOLS_BROWSER_PATH.test(browserPath)) {
    throw new LoaderError('port-file-format', 'DevToolsActivePort has an invalid browser path');
  }
  return {
    port,
    browserPath,
    wsUrl: `ws://127.0.0.1:${port}${browserPath}`,
    mtimeMs: stat.mtimeMs,
    source: 'active-port-file',
  };
}

/** Minimal flattened JSON-RPC client over the browser-level WebSocket endpoint. */
export class CdpConnection {
  #ws;
  #nextId = 1;
  #pending = new Map();
  #listeners = new Set();
  #closed = false;
  #closeHandlers = new Set();

  constructor(ws) {
    this.#ws = ws;
    ws.addEventListener('message', (event) => { void this.#onMessage(event); });
    ws.addEventListener('close', () => {
      this.#closed = true;
      for (const item of this.#pending.values()) {
        clearTimeout(item.timer);
        item.reject(new LoaderError('cdp-closed', 'The DevTools connection closed'));
      }
      this.#pending.clear();
      for (const handler of this.#closeHandlers) handler();
    });
  }

  static async connect(wsUrl, options = {}) {
    const { timeoutMs = 10_000, WebSocketImpl = globalThis.WebSocket } = options;
    const parsed = WS_URL_PATTERN.exec(String(wsUrl || ''));
    if (!parsed) {
      throw new LoaderError('ws-url-rejected', 'Refusing a WebSocket endpoint that is not a loopback DevTools URL');
    }
    if (Number(parsed[1]) <= 0 || Number(parsed[1]) > 65535) {
      throw new LoaderError('ws-url-rejected', 'Refusing an out-of-range DevTools port');
    }
    if (typeof WebSocketImpl !== 'function') {
      throw new LoaderError('no-websocket', 'This Node.js runtime has no global WebSocket; Node 22 or newer is required');
    }

    const ws = new WebSocketImpl(wsUrl);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new LoaderError('ws-timeout', 'Timed out connecting to the DevTools endpoint'));
        try { ws.close(); } catch { /* ignore */ }
      }, timeoutMs);
      const done = (fn) => (arg) => { clearTimeout(timer); fn(arg); };
      ws.addEventListener('open', done(resolve), { once: true });
      ws.addEventListener('error', done(() => reject(new LoaderError('ws-rejected', 'The DevTools endpoint refused the WebSocket'))), { once: true });
    });
    return new CdpConnection(ws);
  }

  get closed() {
    return this.#closed;
  }

  onEvent(handler) {
    this.#listeners.add(handler);
    return () => this.#listeners.delete(handler);
  }

  onClose(handler) {
    this.#closeHandlers.add(handler);
    return () => this.#closeHandlers.delete(handler);
  }

  send(method, params = {}, sessionId, timeoutMs = 10_000) {
    if (this.#closed) return Promise.reject(new LoaderError('cdp-closed', 'The DevTools connection is closed'));
    const id = this.#nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#pending.delete(id);
        reject(new LoaderError('cdp-timeout', `DevTools call timed out: ${method}`));
      }, timeoutMs);
      this.#pending.set(id, { resolve, reject, timer, method });
      try {
        this.#ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
      } catch (err) {
        clearTimeout(timer);
        this.#pending.delete(id);
        reject(new LoaderError('cdp-send-failed', `Could not send ${method}`, { cause: String(err) }));
      }
    });
  }

  close() {
    this.#closed = true;
    try { this.#ws.close(); } catch { /* ignore */ }
  }

  async #onMessage(event) {
    let text = event.data;
    if (typeof text !== 'string') {
      try {
        text = typeof text?.text === 'function' ? await text.text() : String(text);
      } catch {
        return;
      }
    }
    let message;
    try {
      message = JSON.parse(text);
    } catch {
      return;
    }
    if (message.id !== undefined && this.#pending.has(message.id)) {
      const item = this.#pending.get(message.id);
      this.#pending.delete(message.id);
      clearTimeout(item.timer);
      if (message.error) {
        item.reject(new LoaderError('cdp-error', `${item.method}: ${message.error.message || 'unknown error'}`, message.error));
      } else {
        item.resolve(message.result ?? {});
      }
      return;
    }
    if (message.method) {
      for (const handler of this.#listeners) {
        try { handler(message); } catch { /* listeners must not break the socket */ }
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Configuration sanitising
// ---------------------------------------------------------------------------

function asBool(value) {
  return typeof value === 'boolean' ? value : undefined;
}

function asEnum(set, value) {
  return typeof value === 'string' && set.has(value) ? value : undefined;
}

function asHour(value) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 23) return undefined;
  return value;
}

function asText(value, maxLength) {
  if (typeof value !== 'string') return undefined;
  const cleaned = value
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return undefined;
  return cleaned.slice(0, maxLength);
}

function asId(value) {
  const text = asText(value, 64);
  return text && /^[A-Za-z0-9._:-]+$/.test(text) ? text : undefined;
}

/**
 * Reduce an untrusted JSON document to the subset of AstraConfig the overlay
 * accepts. Unknown keys, wrong types and out-of-range values are dropped, never
 * forwarded: the payload crosses into the page as executable JSON.
 */
export function sanitizeConfig(raw, options = {}) {
  const { now = Date.now() } = options;
  const dropped = [];
  const config = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { config, dropped: ['<root>'] };
  }

  const keep = (key, value) => {
    if (value !== undefined) {
      config[key] = value;
      return;
    }
    // Absent keys are not "dropped": only report values that were sent but rejected.
    if (Object.prototype.hasOwnProperty.call(raw, key)) dropped.push(key);
  };

  keep('enabled', asBool(raw.enabled));
  keep('preset', asEnum(PHASE_IDS, raw.preset));
  keep('density', asEnum(DENSITIES, raw.density));
  keep('homeStyle', asEnum(HOME_STYLES, raw.homeStyle));
  keep('locale', asEnum(LOCALES, raw.locale));
  keep('updateChannel', asEnum(CHANNELS, raw.updateChannel));
  keep('motion', asBool(raw.motion));
  keep('bootOnStart', asBool(raw.bootOnStart));
  keep('sound', asBool(raw.sound));
  keep('constellation', asBool(raw.constellation));
  keep('lowPower', asBool(raw.lowPower));

  if (raw.schedule === null || raw.schedule === undefined) {
    if (raw.schedule === null) dropped.push('schedule');
  } else if (typeof raw.schedule === 'object' && !Array.isArray(raw.schedule)) {
    const schedule = {};
    const enabled = asBool(raw.schedule.enabled);
    const dayPreset = asEnum(PHASE_IDS, raw.schedule.dayPreset);
    const nightPreset = asEnum(PHASE_IDS, raw.schedule.nightPreset);
    const dayStartHour = asHour(raw.schedule.dayStartHour);
    const nightStartHour = asHour(raw.schedule.nightStartHour);
    if (enabled !== undefined) schedule.enabled = enabled;
    if (dayPreset !== undefined) schedule.dayPreset = dayPreset;
    if (nightPreset !== undefined) schedule.nightPreset = nightPreset;
    if (dayStartHour !== undefined) schedule.dayStartHour = dayStartHour;
    if (nightStartHour !== undefined) schedule.nightStartHour = nightStartHour;
    if (Object.keys(schedule).length > 0) config.schedule = schedule;
    else dropped.push('schedule');
  } else {
    dropped.push('schedule');
  }

  if (raw.telemetry && typeof raw.telemetry === 'object' && !Array.isArray(raw.telemetry)) {
    const telemetry = {};
    for (const key of TELEMETRY_KEYS) {
      const value = asBool(raw.telemetry[key]);
      if (value !== undefined) telemetry[key] = value;
    }
    if (Object.keys(telemetry).length > 0) config.telemetry = telemetry;
    else dropped.push('telemetry');
  } else if (raw.telemetry !== undefined) {
    dropped.push('telemetry');
  }

  if (raw.typography && typeof raw.typography === 'object' && !Array.isArray(raw.typography)) {
    const typography = {};
    const latinFont = asEnum(LATIN_FONTS, raw.typography.latinFont);
    const cjkFont = asEnum(CJK_FONTS, raw.typography.cjkFont);
    const headingFont = asEnum(HEADING_FONTS, raw.typography.headingFont);
    const hudBespoke = asBool(raw.typography.hudBespoke);
    const ceremonialSerif = asBool(raw.typography.ceremonialSerif);
    if (latinFont !== undefined) typography.latinFont = latinFont;
    if (cjkFont !== undefined) typography.cjkFont = cjkFont;
    if (headingFont !== undefined) typography.headingFont = headingFont;
    if (hudBespoke !== undefined) typography.hudBespoke = hudBespoke;
    if (ceremonialSerif !== undefined) typography.ceremonialSerif = ceremonialSerif;
    if (Object.keys(typography).length > 0) config.typography = typography;
    else dropped.push('typography');
  } else if (raw.typography !== undefined) {
    dropped.push('typography');
  }

  if (raw.customEpigraphs && typeof raw.customEpigraphs === 'object' && !Array.isArray(raw.customEpigraphs)) {
    const epigraphs = {};
    for (const [phase, value] of Object.entries(raw.customEpigraphs)) {
      if (!PHASE_IDS.has(phase)) continue;
      const text = asText(value, 120);
      if (text !== undefined) epigraphs[phase] = text;
    }
    if (Object.keys(epigraphs).length > 0) config.customEpigraphs = epigraphs;
    else dropped.push('customEpigraphs');
  } else if (raw.customEpigraphs !== undefined) {
    dropped.push('customEpigraphs');
  }

  if (raw.pendingCommand === null) {
    config.pendingCommand = null;
  } else if (raw.pendingCommand && typeof raw.pendingCommand === 'object') {
    const id = asId(raw.pendingCommand.id);
    const type = asEnum(COMMAND_TYPES, raw.pendingCommand.type);
    const issuedAt = typeof raw.pendingCommand.issuedAt === 'number' && Number.isFinite(raw.pendingCommand.issuedAt)
      ? raw.pendingCommand.issuedAt
      : undefined;
    const fresh = issuedAt !== undefined && now - issuedAt >= 0 && now - issuedAt < COMMAND_MAX_AGE_MS;
    if (id && type && fresh) config.pendingCommand = { id, type, issuedAt };
    else dropped.push('pendingCommand');
  } else if (raw.pendingCommand !== undefined) {
    dropped.push('pendingCommand');
  }

  return { config, dropped };
}

/** Merge sanitised layers, later layers win per top-level key. */
export function mergeConfigLayers(layers) {
  const merged = {};
  for (const layer of layers) {
    if (!layer) continue;
    for (const [key, value] of Object.entries(layer)) {
      if (value === undefined) continue;
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        merged[key] = { ...(merged[key] ?? {}), ...value };
      } else {
        merged[key] = value;
      }
    }
  }
  return merged;
}

export function readJsonFile(filePath, fsImpl = fs) {
  try {
    const stat = fsImpl.lstatSync(filePath);
    if (stat.isSymbolicLink() || !stat.isFile() || stat.size > 262_144) return null;
    return JSON.parse(fsImpl.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Target trust
// ---------------------------------------------------------------------------

/** Describe what a page target is and whether the overlay may be installed. */
export function inspectTarget(targetInfo, options = {}) {
  const { lockedOrigin = null } = options;
  if (!targetInfo || targetInfo.type !== 'page') {
    return { allowed: false, reason: 'not-a-page' };
  }
  let url;
  try {
    url = new URL(targetInfo.url);
  } catch {
    return { allowed: false, reason: 'unparseable-url' };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { allowed: false, reason: 'non-http-scheme' };
  }
  if (!isLoopbackHost(url.hostname)) {
    return { allowed: false, reason: 'non-loopback-host' };
  }
  if (DENIED_PATH.test(url.pathname)) {
    return { allowed: false, reason: 'denied-path' };
  }
  const title = String(targetInfo.title || '');
  if (!/antigravity/i.test(title)) {
    return { allowed: false, reason: 'foreign-title' };
  }
  if (lockedOrigin && url.origin !== lockedOrigin) {
    return { allowed: false, reason: 'origin-not-locked' };
  }
  return { allowed: true, origin: url.origin, hostname: url.hostname };
}

/**
 * The Hub always boots from `<origin>/`. Requiring that entry in the navigation
 * history ties a target to an Antigravity Hub shell and rejects a preview page
 * that happens to live on the same loopback origin.
 */
export function hasHubHistoryEntry(entries, origin) {
  if (!Array.isArray(entries) || !origin) return false;
  return entries.some((entry) => {
    try {
      const url = new URL(entry.url);
      return url.origin === origin && url.pathname === '/';
    } catch {
      return false;
    }
  });
}

export function redactUrl(raw) {
  if (typeof raw !== 'string') return '';
  const withoutHash = raw.split('#')[0];
  return withoutHash.replace(/([?&](?:t|token|code)=)[^&]*/gi, '$1<redacted>');
}

// ---------------------------------------------------------------------------
// Injected programs
//
// Every read and every write runs as one guarded program evaluated in a single
// JS turn, so a navigation cannot commit between the check and the mutation.
// The guard rejects anything that is not the top frame of the locked Hub origin
// on an allowed path, and requires Antigravity's own contextBridge preload
// markers: a loopback page with a spoofed title cannot pass.
// ---------------------------------------------------------------------------

export const LOADER_KEY = '__AD_ASTRA_LOADER__';
const DECISION_KEY = '__AD_ASTRA_LOADER_DECISION__';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Exposed by Antigravity 2.42.0's dist/preload.js through contextBridge.
export const PRELOAD_MARKERS = [
  'nativeStorage',
  'agent',
  'electronNative',
  'extensions',
  'electronUpdater',
  'dialog',
  'deepLink',
  'ide',
  'wsl',
  'nativeNotifications',
];
export const HUB_MIN_MARKERS = 3;

const DENIED_PATH_LITERAL = `new RegExp(${JSON.stringify(DENIED_PATH.source)}, 'i')`;

function guardSource(origin) {
  return `(function () {
    if (window.top !== window || window.parent !== window) return { ok: false, reason: 'not-top-frame' };
    if (location.origin !== ${JSON.stringify(origin)}) return { ok: false, reason: 'origin-mismatch' };
    if (${DENIED_PATH_LITERAL}.test(location.pathname)) return { ok: false, reason: 'denied-path' };
    var names = ${JSON.stringify(PRELOAD_MARKERS)};
    var found = 0;
    for (var i = 0; i < names.length; i += 1) {
      if (typeof window[names[i]] !== 'undefined') found += 1;
    }
    if (found < ${HUB_MIN_MARKERS}) return { ok: false, reason: 'no-preload-marker', markers: found };
    return null;
  })()`;
}

function guardedProgram(origin, body) {
  return `(function () {
    var guard = ${guardSource(origin)};
    if (guard) return guard;
${body}
  })()`;
}

function ownerCheck(token) {
  return `var loader = window.${LOADER_KEY};
    if (!loader || typeof loader !== 'object' || loader.token !== ${JSON.stringify(token)}) {
      return { ok: false, reason: 'not-owner' };
    }`;
}

/** Raw marker probe used when accepting a target, before any injection. */
export function buildMarkerProbeProgram() {
  return `(function () {
    if (window.top !== window) return { ok: false, reason: 'not-top-frame' };
    var names = ${JSON.stringify(PRELOAD_MARKERS)};
    var found = 0;
    for (var i = 0; i < names.length; i += 1) {
      if (typeof window[names[i]] !== 'undefined') found += 1;
    }
    return { ok: found >= ${HUB_MIN_MARKERS}, markers: found, path: location.pathname };
  })()`;
}

/** Guarded read: ownership, API, engine state and whether our CSS is effective. */
export function buildProbeProgram({ origin, token }) {
  return guardedProgram(origin, `    var api = window.__AD_ASTRA__;
    var loader = window.${LOADER_KEY};
    var root = document.documentElement;
    var headline = '';
    var background = '';
    try {
      headline = getComputedStyle(root).getPropertyValue('--astra-font-logo').trim();
      background = getComputedStyle(root).getPropertyValue('--astra-bg').trim();
    } catch (err) { /* detached document */ }
    return {
      ok: true,
      owned: !!(loader && loader.token === ${JSON.stringify(token)}),
      hasApi: !!api,
      version: api && typeof api.version === 'string' ? api.version : null,
      engine: root.getAttribute('data-astra-engine'),
      styleReady: headline.length > 0 || background.length > 0,
      styleTag: !!document.getElementById(${JSON.stringify(STYLE_ID)}),
      path: location.pathname
    };`);
}


/**
 * Guarded write: decides, then injects in the same turn. Refuses to overwrite an
 * overlay that this session did not install (for example the ASAR mount), and
 * skips a document that already carries this session's injection.
 */
export function buildInjectProgram({ origin, token, overlayJs, css, config, deployMeta }) {
  return `window.${DECISION_KEY} = (function () {
    var guard = ${guardSource(origin)};
    if (guard) return guard;
    var api = window.__AD_ASTRA__ || window.__ASTRA_ENGINE__;
    var loader = window.${LOADER_KEY};
    if (loader && loader.token === ${JSON.stringify(token)} && api) {
      return { ok: true, skipped: 'already-injected' };
    }
    if (api) return { ok: false, reason: 'external-engine' };
    if (loader && loader.token !== ${JSON.stringify(token)}) {
      return { ok: false, reason: 'owned-by-another-loader' };
    }
    return { ok: true, proceed: true };
  })();
if (window.${DECISION_KEY} && window.${DECISION_KEY}.proceed) {
  (function () {
    var id = ${JSON.stringify(STYLE_ID)};
    var el = document.getElementById(id);
    if (!el) {
      el = document.createElement('style');
      el.id = id;
    }
    (document.head || document.documentElement).appendChild(el);
    var text = ${JSON.stringify(css)};
    if (el.textContent !== text) el.textContent = text;
  })();
  window.__AD_ASTRA_BOOTSTRAP__ = ${JSON.stringify({ config, deployMeta })};
  window.${LOADER_KEY} = { token: ${JSON.stringify(token)}, injectedAt: Date.now(), version: ${JSON.stringify(deployMeta?.version ?? '0.0.0')} };
  ${overlayJs}
  window.${DECISION_KEY} = { ok: true, injected: true };
}
(function () {
  var decision = window.${DECISION_KEY} || { ok: false, reason: 'no-decision' };
  try { delete window.${DECISION_KEY}; } catch (err) { /* ignore */ }
  return decision;
})()`;
}

/** Guarded write: push a sanitised config, only into our own overlay. */
export function buildConfigProgram({ origin, token, config }) {
  return guardedProgram(origin, `    ${ownerCheck(token)}
    var api = window.__AD_ASTRA__;
    if (!api || typeof api.applyExternalConfig !== 'function') return { ok: false, reason: 'no-api' };
    try {
      api.applyExternalConfig(${JSON.stringify(config)});
    } catch (err) {
      return { ok: false, reason: 'apply-threw', message: String(err && err.message ? err.message : err) };
    }
    return { ok: true };`);
}

/**
 * Guarded write: tear down only what this session installed. Ownership is the
 * gate, so a page that merely looks like the Hub is never touched, and an
 * overlay installed by the ASAR mount keeps running.
 */
export function buildDisposeProgram({ origin, token }) {
  return `(function () {
    var loader = window.${LOADER_KEY};
    if (!loader || typeof loader !== 'object' || loader.token !== ${JSON.stringify(token)}) {
      return { ok: true, skipped: 'not-owner' };
    }
    if (window.top !== window) return { ok: true, skipped: 'not-top-frame' };
    var result = { ok: true, disposed: false };
    try {
      if (typeof window.__AD_ASTRA_DISPOSE__ === 'function') {
        window.__AD_ASTRA_DISPOSE__();
        result.disposed = true;
      }
    } catch (err) {
      result.error = String(err && err.message ? err.message : err);
    }
    try { document.getElementById(${JSON.stringify(STYLE_ID)})?.remove(); } catch (err) { /* ignore */ }
    try {
      var attrs = ${JSON.stringify(ENGINE_ATTRIBUTES)};
      for (var i = 0; i < attrs.length; i += 1) document.documentElement.removeAttribute(attrs[i]);
      var root = document.documentElement;
      var rootClasses = Array.prototype.slice.call(root.classList);
      for (var j = 0; j < rootClasses.length; j += 1) {
        if (rootClasses[j].indexOf('adastra-') === 0) root.classList.remove(rootClasses[j]);
      }
      if (document.body) {
        var bodyClasses = Array.prototype.slice.call(document.body.classList);
        for (var k = 0; k < bodyClasses.length; k += 1) {
          if (bodyClasses[k].indexOf('adastra-') === 0) document.body.classList.remove(bodyClasses[k]);
        }
      }
    } catch (err) {
      result.error = result.error || String(err);
    }
    try {
      delete window.__AD_ASTRA__;
      delete window.__ASTRA_ENGINE__;
      delete window.__AD_ASTRA_DISPOSE__;
      delete window.__AD_ASTRA_BOOTSTRAP__;
      delete window.${LOADER_KEY};
    } catch (err) {
      result.error = result.error || String(err);
    }
    return result;
  })()`;
}

/** Guarded read used after teardown to prove nothing of ours is left behind. */
export function buildResidueProgram({ origin }) {
  return guardedProgram(origin, `    return {
      ok: true,
      api: !!window.__AD_ASTRA__,
      style: !!document.getElementById(${JSON.stringify(STYLE_ID)}),
      engine: document.documentElement.getAttribute('data-astra-engine'),
      loader: !!window.${LOADER_KEY}
    };`);
}

// ---------------------------------------------------------------------------
// Runtime session
// ---------------------------------------------------------------------------

/**
 * One attached Antigravity Hub page. Owns its own DOM injection, its
 * re-injection on navigation and its teardown. A random per-process token ties
 * every config push and every teardown to the overlay this session installed.
 */
export class RuntimeSession {
  #connection;
  #sessionId;
  #targetId;
  #overlayJs;
  #css;
  #deployMeta;
  #log;
  #token;
  #config = {};
  #origin = null;
  #frameId = null;
  #disposed = false;
  #installed = false;
  #busy = null;
  #pendingReason = null;
  #timer = null;
  #unsubscribe = null;
  #unsubscribeClose = null;
  #stats = { injections: 0, skips: 0, navigations: 0, failures: 0, lastError: null };
  #debounceMs;

  constructor({ connection, sessionId, targetId, overlayJs, css, deployMeta = {}, config = {}, log = () => {}, debounceMs = 90, token }) {
    this.#connection = connection;
    this.#sessionId = sessionId;
    this.#targetId = targetId;
    this.#overlayJs = overlayJs;
    this.#css = css;
    this.#deployMeta = deployMeta;
    this.#config = config;
    this.#log = log;
    this.#debounceMs = debounceMs;
    this.#token = token || randomUUID();
  }

  get targetId() { return this.#targetId; }
  get origin() { return this.#origin; }
  get installed() { return this.#installed && !this.#disposed; }
  get stats() { return { ...this.#stats }; }

  #send(method, params = {}, timeoutMs) {
    return this.#connection.send(method, params, this.#sessionId, timeoutMs);
  }

  async #evaluate(expression, timeoutMs = 20_000) {
    const result = await this.#send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: false,
      allowUnsafeEvalBlockedByCSP: true,
      includeCommandLineAPI: false,
      silent: false,
    }, timeoutMs);
    if (result.exceptionDetails) {
      const detail = result.exceptionDetails.exception?.description
        || result.exceptionDetails.text
        || 'script threw';
      throw new LoaderError('evaluate-failed', String(detail).split('\n')[0]);
    }
    return result.result?.value;
  }

  async start(origin) {
    this.#origin = origin;
    await this.#send('Page.enable');
    await this.#send('Runtime.enable');
    const tree = await this.#send('Page.getFrameTree');
    this.#frameId = tree?.frameTree?.frame?.id ?? null;
    this.#subscribe();

    const injected = await this.inject('initial');
    if (!injected.ok) {
      await this.#cleanup();
      return { ok: false, reason: injected.reason ?? 'injection-failed' };
    }
    const verified = await this.#verify(8000);
    if (!verified.ok) {
      await this.#cleanup();
      return { ok: false, reason: verified.reason ?? 'verification-failed' };
    }
    this.#installed = true;
    return { ok: true, state: verified.state };
  }

  #subscribe() {
    this.#unsubscribe = this.#connection.onEvent((message) => {
      if (message.sessionId !== this.#sessionId) return;
      switch (message.method) {
        case 'Page.frameNavigated':
          if (message.params?.frame?.parentId) return;
          this.#stats.navigations += 1;
          this.#schedule('navigation');
          break;
        case 'Page.loadEventFired':
          this.#schedule('load');
          break;
        case 'Runtime.executionContextsCleared':
          this.#schedule('context-cleared');
          break;
        default:
          break;
      }
    });
    this.#unsubscribeClose = this.#connection.onClose(() => {
      this.#log('warn', 'lost the local DevTools connection; the overlay will not follow navigation until the loader is restarted');
      this.#cancel();
    });
  }

  /** Guarded read of the live document. Never throws for policy rejections. */
  async probe() {
    try {
      return await this.#evaluate(buildProbeProgram({ origin: this.#origin, token: this.#token }), 8000);
    } catch (err) {
      return { ok: false, reason: 'probe-failed', error: String(err?.message ?? err) };
    }
  }

  async #verify(timeoutMs) {
    const deadline = Date.now() + timeoutMs;
    let last = null;
    while (Date.now() < deadline) {
      const state = await this.probe();
      last = state;
      if (state?.ok && state.owned && state.hasApi) {
        // Only require visible CSS when the user actually asked for the theme.
        if (state.engine !== 'on' || state.styleReady) return { ok: true, state };
      }
      await sleep(120);
    }
    const reason = !last?.ok
      ? (last?.reason ?? 'probe-failed')
      : (!last.owned ? 'not-owner' : (!last.hasApi ? 'no-api' : 'style-not-applied'));
    return { ok: false, reason, state: last };
  }

  #schedule(reason) {
    if (this.#disposed) return;
    this.#pendingReason = reason;
    if (this.#timer) return;
    this.#timer = setTimeout(() => {
      this.#timer = null;
      const why = this.#pendingReason;
      this.#pendingReason = null;
      void this.#enqueue(why);
    }, this.#debounceMs);
    if (typeof this.#timer?.unref === 'function') this.#timer.unref();
  }

  #cancel() {
    if (this.#timer) {
      clearTimeout(this.#timer);
      this.#timer = null;
    }
    this.#pendingReason = null;
  }

  #enqueue(reason) {
    const previous = this.#busy ?? Promise.resolve();
    const next = previous.then(() => this.inject(reason)).catch(() => {});
    this.#busy = next;
    return next;
  }

  /** Inject or re-inject the overlay. Cheap and idempotent per document. */
  async inject(reason) {
    if (this.#disposed) return { ok: false, reason: 'disposed' };
    let attempts = 0;
    let lastError = null;
    while (attempts < 6 && !this.#disposed) {
      attempts += 1;
      try {
        const readyState = await this.#evaluate('document.readyState', 6000);
        if (readyState === 'loading') {
          await sleep(120);
          continue;
        }
        const decision = await this.#evaluate(buildInjectProgram({
          origin: this.#origin,
          token: this.#token,
          overlayJs: this.#overlayJs,
          css: this.#css,
          config: this.#config,
          deployMeta: this.#deployMeta,
        }), 60_000);

        if (decision?.skipped) {
          this.#stats.skips += 1;
          this.#log('debug', `overlay already present in this document (${reason})`);
          return { ok: true, skipped: decision.skipped };
        }
        if (decision?.ok) {
          this.#stats.injections += 1;
          this.#stats.lastError = null;
          this.#log('debug', `overlay injected (${reason}) attempt=${attempts}`);
          return { ok: true };
        }
        // Policy refusals are final: retrying cannot make a foreign page ours.
        if (decision?.reason && decision.reason !== 'no-decision') {
          this.#log('warn', `refusing to inject (${decision.reason})`);
          return { ok: false, reason: decision.reason };
        }
        throw new LoaderError('inject-undecided', 'The injection program produced no decision');
      } catch (err) {
        lastError = err;
        if (this.#disposed) return { ok: false, reason: 'disposed' };
        // A throwing overlay or a vanished execution context cannot be repaired
        // by running the same program again in the same document.
        if (err?.code === 'evaluate-failed') break;
        await sleep(150 * attempts);
      }
    }
    this.#stats.failures += 1;
    this.#stats.lastError = String(lastError?.code ?? 'unknown');
    // Never leave a bare stylesheet behind when the overlay itself did not load.
    // The teardown program is ownership-gated, so it cannot touch a foreign page.
    try {
      await this.#evaluate(buildDisposeProgram({ origin: this.#origin, token: this.#token }), 8000);
    } catch { /* document may be mid-navigation */ }
    this.#log('warn', `injection failed after ${attempts} attempts`);
    return { ok: false, reason: lastError?.code === 'evaluate-failed' ? 'overlay-threw' : 'exhausted' };
  }

  /** Push a new sanitised config; only our own overlay receives it. */
  async applyConfig(config) {
    this.#config = config;
    if (this.#disposed) return { ok: false, reason: 'disposed' };
    if (!this.#installed) return { ok: false, reason: 'not-installed' };
    let attempts = 0;
    while (attempts < 3) {
      attempts += 1;
      try {
        const result = await this.#evaluate(buildConfigProgram({
          origin: this.#origin,
          token: this.#token,
          config,
        }), 10_000);
        if (result?.ok) return { ok: true };
        if (result?.reason === 'not-owner') {
          this.#installed = false;
          return { ok: false, reason: 'not-owner' };
        }
        if (result?.reason === 'no-api') {
          await sleep(150 * attempts);
          continue;
        }
        return { ok: false, reason: result?.reason ?? 'unknown' };
      } catch (err) {
        await sleep(150 * attempts);
        if (attempts >= 3) return { ok: false, reason: 'error', error: String(err?.message ?? err) };
      }
    }
    return { ok: false, reason: 'no-api' };
  }

  async #cleanup() {
    try {
      return await this.#evaluate(buildDisposeProgram({ origin: this.#origin, token: this.#token }), 15_000);
    } catch {
      return { ok: false, reason: 'cleanup-failed' };
    }
  }

  async dispose() {
    if (this.#disposed) return { ok: true, already: true };
    this.#disposed = true;
    this.#installed = false;
    this.#cancel();
    this.#unsubscribe?.();
    this.#unsubscribeClose?.();
    try {
      await this.#busy;
    } catch { /* ignore */ }

    let result;
    try {
      result = await this.#evaluate(buildDisposeProgram({ origin: this.#origin, token: this.#token }), 15_000);
    } catch (err) {
      result = { ok: false, reason: 'dispose-failed', error: String(err?.message ?? err) };
    }

    if (result?.ok && !result.skipped) {
      try {
        const residue = await this.#evaluate(buildResidueProgram({ origin: this.#origin }), 8000);
        if (residue?.ok) result.leftover = residue;
      } catch { /* page may already be gone */ }
    }

    try {
      await this.#send('Runtime.disable', {}, 3000);
      await this.#send('Page.disable', {}, 3000);
    } catch { /* tab may already be gone */ }
    return result;
  }
}

/** Verify the browser we are talking to is Chromium/Electron, not some proxy. */
export async function verifyBrowser(connection) {
  const version = await connection.send('Browser.getVersion');
  const product = String(version?.product || '');
  if (!/Chrome\/|Chromium\//.test(product)) {
    throw new LoaderError('unexpected-browser', 'The DevTools endpoint is not Chromium', { product });
  }
  return { product, protocolVersion: version?.protocolVersion };
}

/** Attach to one target that satisfies both the URL policy and the marker probe. */
export async function attachTrusted(connection, targetInfo, options = {}) {
  const { lockedOrigin = null, attacher = defaultAttacher } = options;
  const verdict = inspectTarget(targetInfo, { lockedOrigin });
  if (!verdict.allowed) return { ok: false, reason: verdict.reason };
  return attacher(connection, targetInfo, verdict);
}

async function defaultAttacher(connection, targetInfo, verdict) {
  const { sessionId } = await connection.send('Target.attachToTarget', {
    targetId: targetInfo.targetId,
    flatten: true,
  });
  const cleanup = () => connection.send('Target.detachFromTarget', { sessionId }).catch(() => {});

  let history;
  try {
    history = await connection.send('Page.getNavigationHistory', {}, sessionId);
  } catch (err) {
    await cleanup();
    return { ok: false, reason: 'history-unavailable', error: String(err?.message ?? err) };
  }
  if (!hasHubHistoryEntry(history?.entries, verdict.origin)) {
    await cleanup();
    return { ok: false, reason: 'no-hub-entry' };
  }

  // A loopback page that claims to be Antigravity but lacks the host preload
  // markers is not the Hub; refuse before anything is evaluated in it.
  let markers;
  try {
    markers = await connection.send('Runtime.evaluate', {
      expression: buildMarkerProbeProgram(),
      returnByValue: true,
      awaitPromise: false,
      allowUnsafeEvalBlockedByCSP: true,
    }, sessionId);
  } catch (err) {
    await cleanup();
    return { ok: false, reason: 'marker-probe-failed', error: String(err?.message ?? err) };
  }
  const probe = markers?.result?.value;
  if (!probe?.ok) {
    await cleanup();
    return { ok: false, reason: probe?.reason ?? 'no-preload-marker', markers: probe?.markers ?? 0 };
  }
  return { ok: true, sessionId, origin: verdict.origin };
}

export { sleep };
