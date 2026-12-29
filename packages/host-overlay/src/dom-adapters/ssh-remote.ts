export interface HostSshRemoteState {
  currentHost?: string | null;
  connectedHosts?: string[];
  connected?: Array<{ host?: string; configFile?: string }>;
}

export interface HostSshRemoteApi {
  kind?: string;
  getState?: () => Promise<HostSshRemoteState | null | undefined>;
  openLocalWindow?: () => Promise<void>;
  stopServer?: () => Promise<unknown>;
}

export interface SshRemoteInfo {
  isRemote: boolean;
  host: string | null;
  source: 'api' | 'dom' | 'none';
}

const MAX_HOST_LEN = 64;
const REFRESH_THROTTLE_MS = 5000;
const SSH_ROOT_ATTR = 'data-astra-ssh-host';

const EXPLICIT_DOM_SELECTORS = [
  '[data-ssh-host]',
  '[data-testid*="ssh-host"]',
  '[data-testid*="remote-host"]',
  '[data-testid*="remote-indicator"]',
  '[data-testid*="ssh-indicator"]',
  '[data-testid*="ssh-status"]',
].join(',');

const SSH_PREFIX_RX = /^(?:ssh|remote)\s*[:·/]\s*(.+)$/i;
const SSH_STRIP_RX = /^(?:(?:ssh|remote)\s*[:·/]\s*)+/i;

let cachedInfo: SshRemoteInfo = { isRemote: false, host: null, source: 'none' };
let inflight: Promise<SshRemoteInfo> | null = null;
let lastFetchTs = 0;

function getHostSshApi(): HostSshRemoteApi | null {
  try {
    const win = window as unknown as { sshRemote?: HostSshRemoteApi };
    const api = win.sshRemote;
    return api && typeof api === 'object' ? api : null;
  } catch {
    return null;
  }
}

export function sanitizeHostLabel(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  let value = raw.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!value) return null;
  value = value.replace(SSH_STRIP_RX, '').trim();
  if (!value) return null;
  if (value.length > MAX_HOST_LEN) {
    value = value.slice(0, MAX_HOST_LEN);
  }
  return value || null;
}

function isIgnoredElement(el: Element): boolean {
  if (el.id && el.id.startsWith('adastra-')) return true;
  if (
    typeof el.closest === 'function' &&
    el.closest(
      '#adastra-stage-layer, #adastra-cinema-ribbon, #adastra-command-deck-host, #adastra-utility-pod-host, #adastra-login-hud-host, #adastra-topbar-badge-host, [data-testid="conversation-list-sidebar"], div[data-testid="conversation-row-sidebar"]'
    )
  ) {
    return true;
  }
  return false;
}

function detectSshFromDom(): SshRemoteInfo {
  if (typeof document === 'undefined' || !document.body) {
    return { isRemote: false, host: null, source: 'none' };
  }

  try {
    const explicitNodes = document.querySelectorAll(EXPLICIT_DOM_SELECTORS);
    for (let i = 0; i < explicitNodes.length; i += 1) {
      const el = explicitNodes[i];
      if (isIgnoredElement(el)) continue;
      const candidate = sanitizeHostLabel(
        el.getAttribute('data-ssh-host') ||
          el.getAttribute('aria-label') ||
          el.getAttribute('title') ||
          el.textContent
      );
      if (candidate) {
        return { isRemote: true, host: candidate, source: 'dom' };
      }
    }

    const parkedNodes = document.querySelectorAll('[data-astra-module="parked-native"]');
    for (let p = 0; p < parkedNodes.length; p += 1) {
      const root = parkedNodes[p];
      if (isIgnoredElement(root)) continue;
      const leaves = root.querySelectorAll('span, div, button, a');
      for (let i = 0; i < leaves.length; i += 1) {
        const el = leaves[i];
        if (el.children.length > 1) continue;
        if (
          el.getAttribute('data-testid') === 'settings-button' ||
          el.closest?.('[data-testid="settings-button"]')
        ) {
          continue;
        }
        const raw = (el.textContent || '').replace(/\s+/g, ' ').trim();
        const match = SSH_PREFIX_RX.exec(raw);
        if (match) {
          const candidate = sanitizeHostLabel(match[1]);
          if (candidate) {
            return { isRemote: true, host: candidate, source: 'dom' };
          }
        }
      }
    }
  } catch {
    // Ignore selector failures in minimal DOM environments
  }

  return { isRemote: false, host: null, source: 'none' };
}

function extractHostFromState(state: HostSshRemoteState | null | undefined): string | null {
  if (!state || typeof state !== 'object') return null;
  const direct = sanitizeHostLabel(state.currentHost);
  if (direct) return direct;
  if (Array.isArray(state.connectedHosts) && state.connectedHosts.length === 1) {
    const single = sanitizeHostLabel(state.connectedHosts[0]);
    if (single) return single;
  }
  if (Array.isArray(state.connected) && state.connected.length === 1) {
    const single = sanitizeHostLabel(state.connected[0]?.host);
    if (single) return single;
  }
  return null;
}

function isSameInfo(a: SshRemoteInfo, b: SshRemoteInfo): boolean {
  return a.isRemote === b.isRemote && a.host === b.host;
}

function commitInfo(next: SshRemoteInfo, onChange?: (info: SshRemoteInfo) => void): SshRemoteInfo {
  const changed = !isSameInfo(cachedInfo, next);
  cachedInfo = next;
  if (changed && onChange) {
    onChange({ ...cachedInfo });
  }
  return { ...cachedInfo };
}

export function getCachedSshRemoteInfo(): SshRemoteInfo {
  return { ...cachedInfo };
}

export function refreshSshRemoteInfo(
  onChange?: (info: SshRemoteInfo) => void,
  force = false
): Promise<SshRemoteInfo> {
  const api = getHostSshApi();

  if (api && api.kind === 'local') {
    lastFetchTs = Date.now();
    return Promise.resolve(commitInfo({ isRemote: false, host: null, source: 'api' }, onChange));
  }

  if (api && api.kind === 'ssh') {
    if (typeof api.getState !== 'function') {
      return Promise.resolve(commitInfo(detectSshFromDom(), onChange));
    }
    const now = Date.now();
    const needsFetch = force || !cachedInfo.host || now - lastFetchTs >= REFRESH_THROTTLE_MS;
    if (!needsFetch) {
      return Promise.resolve({ ...cachedInfo });
    }
    if (inflight) {
      return inflight;
    }
    lastFetchTs = now;
    inflight = Promise.resolve()
      .then(() => api.getState!())
      .then((state) => {
        const host = extractHostFromState(state);
        if (host) {
          return commitInfo({ isRemote: true, host, source: 'api' }, onChange);
        }
        const domFallback = detectSshFromDom();
        if (domFallback.isRemote && domFallback.host) {
          return commitInfo(domFallback, onChange);
        }
        return commitInfo({ isRemote: false, host: null, source: 'api' }, onChange);
      })
      .catch(() => {
        const domFallback = detectSshFromDom();
        if (domFallback.isRemote && domFallback.host) {
          return commitInfo(domFallback, onChange);
        }
        return commitInfo({ isRemote: false, host: null, source: 'api' }, onChange);
      })
      .finally(() => {
        inflight = null;
      });
    return inflight;
  }

  const domInfo = detectSshFromDom();
  return Promise.resolve(commitInfo(domInfo, onChange));
}

export function syncSshRemoteRootAttr(
  enabled: boolean,
  info: SshRemoteInfo = cachedInfo
): void {
  const root = document.documentElement;
  if (!root) return;
  if (enabled && info.isRemote && info.host) {
    if (root.getAttribute(SSH_ROOT_ATTR) !== info.host) {
      root.setAttribute(SSH_ROOT_ATTR, info.host);
    }
  } else if (root.hasAttribute(SSH_ROOT_ATTR)) {
    root.removeAttribute(SSH_ROOT_ATTR);
  }
}

export function resetSshRemoteCache(): void {
  cachedInfo = { isRemote: false, host: null, source: 'none' };
  inflight = null;
  lastFetchTs = 0;
  document.documentElement?.removeAttribute(SSH_ROOT_ATTR);
}
