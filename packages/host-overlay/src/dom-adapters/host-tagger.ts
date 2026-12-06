import { HOST_SELECTORS, queryFirst } from './selectors';
import { getSidebarNav } from './host-adapter';

const SHELL_ATTR = 'data-astra-shell';
const MODULE_ATTR = 'data-astra-module';
const CRT_MODE_ATTR = 'data-astra-crt-mode';
const SEND_BTN_ATTR = 'data-astra-send-btn';
const USER_BUBBLE_ATTR = 'data-astra-user-bubble';
const LOGIN_BTN_ATTR = 'data-astra-login-btn';
const LOGIN_TITLE_ATTR = 'data-astra-login-title';
const LOGIN_HELP_ATTR = 'data-astra-login-help';

const COMPOSER_SEND_SELECTOR =
  'button[data-testid="input-send-button"]:not([aria-haspopup]), button[type="submit"]:not([aria-haspopup]), button[aria-label*="Send"]:not([aria-haspopup]), button[aria-label*="发送"]:not([aria-haspopup]), button[aria-label*="Submit"]:not([aria-haspopup]), button[aria-label*="提交"]:not([aria-haspopup])';

const lastRootVars: Record<string, string> = {};
const userBubbleCache = new WeakMap<HTMLElement, HTMLElement>();
let lastAuxSig = '';
let lastMonitorSig = '';
let pendingAuxResize = false;
let hadLoginTags = false;
let lastGeomTs = 0;
let lastGeomKey = '';
let lastNavRef: HTMLElement | null = null;
let lastSplitRef: HTMLElement | null = null;
let lastMonitorRef: HTMLElement | null = null;
let lastAuxBayRef: HTMLElement | null = null;

function scheduleAuxResizePulse(): void {
  if (pendingAuxResize) return;
  pendingAuxResize = true;
  window.requestAnimationFrame(() => {
    pendingAuxResize = false;
    window.dispatchEvent(new Event('resize'));
  });
}

function setRootVarIfChanged(name: string, value: string): void {
  if (lastRootVars[name] === value) return;
  lastRootVars[name] = value;
  document.documentElement.style.setProperty(name, value);
}

function removeRootVar(name: string): void {
  if (name in lastRootVars) {
    delete lastRootVars[name];
  }
  document.documentElement.style.removeProperty(name);
}

function reconcileAttribute(attr: string, desired: Map<HTMLElement, string>): void {
  const existing = document.querySelectorAll(`[${attr}]`);
  for (let i = 0; i < existing.length; i += 1) {
    const el = existing[i];
    if (!(el instanceof HTMLElement)) continue;
    if (!desired.has(el)) {
      el.removeAttribute(attr);
    }
  }
  desired.forEach((val, el) => {
    if (el.getAttribute(attr) !== val) {
      el.setAttribute(attr, val);
    }
  });
}

function clearShellAndModuleTags(): void {
  document.querySelectorAll(`[${SHELL_ATTR}]`).forEach((el) => el.removeAttribute(SHELL_ATTR));
  document.querySelectorAll(`[${MODULE_ATTR}]`).forEach((el) => el.removeAttribute(MODULE_ATTR));
  document.querySelectorAll(`[${CRT_MODE_ATTR}]`).forEach((el) => el.removeAttribute(CRT_MODE_ATTR));
  document.querySelectorAll(`[${LOGIN_BTN_ATTR}]`).forEach((el) => el.removeAttribute(LOGIN_BTN_ATTR));
  document.querySelectorAll(`[${LOGIN_TITLE_ATTR}]`).forEach((el) => el.removeAttribute(LOGIN_TITLE_ATTR));
  document.querySelectorAll(`[${LOGIN_HELP_ATTR}]`).forEach((el) => el.removeAttribute(LOGIN_HELP_ATTR));
  document.documentElement.removeAttribute('data-astra-view');
  document.documentElement.removeAttribute('data-astra-has-aux');
  removeRootVar('--astra-deck-top');
  removeRootVar('--astra-content-top');
  removeRootVar('--astra-archive-width');
  removeRootVar('--astra-archive-top');
  removeRootVar('--astra-monitor-top');
  removeRootVar('--astra-monitor-header');
  removeRootVar('--astra-aux-top');
  removeRootVar('--astra-aux-header');
  lastAuxSig = '';
  lastMonitorSig = '';
  hadLoginTags = false;
  lastGeomTs = 0;
  lastGeomKey = '';
  lastNavRef = null;
  lastSplitRef = null;
  lastMonitorRef = null;
  lastAuxBayRef = null;
}

function clearAllTags(): void {
  clearShellAndModuleTags();
  document.querySelectorAll(`[${SEND_BTN_ATTR}]`).forEach((el) => el.removeAttribute(SEND_BTN_ATTR));
  document.querySelectorAll(`[${USER_BUBBLE_ATTR}]`).forEach((el) => el.removeAttribute(USER_BUBBLE_ATTR));
}

function hasNonEmptyText(el: HTMLElement): boolean {
  return (el.textContent || '').trim().length > 0;
}

function collectUserMessageBubbles(): Map<HTMLElement, string> {
  const desired = new Map<HTMLElement, string>();
  const messages = document.querySelectorAll('[data-testid="user-message"]');

  for (let i = 0; i < messages.length; i += 1) {
    const msg = messages[i];
    if (!(msg instanceof HTMLElement)) continue;

    const cached = userBubbleCache.get(msg);
    if (cached && cached.isConnected && msg.contains(cached)) {
      desired.set(cached, '1');
      continue;
    }

    const divs = msg.querySelectorAll('div');
    let noImgMatch: HTMLElement | null = null;
    let fallbackMatch: HTMLElement | null = null;

    for (let d = 0; d < divs.length; d += 1) {
      const el = divs[d];
      if (!(el instanceof HTMLElement)) continue;
      if (el.closest('pre, code, button, [role="toolbar"]')) continue;
      if (!hasNonEmptyText(el)) continue;

      const cls = typeof el.className === 'string' ? el.className : '';
      if (!/\brounded(?:\b|-)/.test(cls)) continue;
      if (!/\b(?:bg-|border\b|shadow\b|px-|py-)/.test(cls)) continue;

      if (!fallbackMatch) {
        fallbackMatch = el;
      }
      if (!el.querySelector('img')) {
        const text = (el.textContent || '').trim();
        if (!noImgMatch || text === (noImgMatch.textContent || '').trim()) {
          noImgMatch = el;
        }
      }
    }

    const chosen = noImgMatch || fallbackMatch;
    if (chosen) {
      userBubbleCache.set(msg, chosen);
      desired.set(chosen, '1');
    }
  }

  return desired;
}

const COMPOSER_EXPLICIT_SEND_TEXT = /^(send|submit|发送|提交)$/i;

function getNormalizedControlText(btn: HTMLElement): string {
  return (btn.textContent || '').replace(/\s+/g, ' ').trim();
}

function isExcludedComposerControl(btn: HTMLElement): boolean {
  const role = (btn.getAttribute('role') || '').toLowerCase();
  if (
    btn.hasAttribute('aria-haspopup') ||
    btn.hasAttribute('aria-expanded') ||
    role === 'combobox' ||
    role === 'switch' ||
    role === 'tab'
  ) {
    return true;
  }

  const testId = (btn.getAttribute('data-testid') || '').toLowerCase();
  const aria = (btn.getAttribute('aria-label') || '').toLowerCase();
  const title = (btn.getAttribute('title') || '').toLowerCase();
  const text = getNormalizedControlText(btn).toLowerCase();
  const combined = `${testId} ${aria} ${title} ${text}`;

  const excludedKeywords = [
    'stop',
    '停止',
    'mic',
    'voice',
    'audio',
    'record',
    '语音',
    '麦克风',
    'attach',
    'upload',
    'file',
    'image',
    '附件',
    '上传',
    'cancel',
    '取消',
    '极速',
    '审计',
    '规划',
    '快速',
    '思考',
    '深度',
    '模型',
    '模式',
    'fast',
    'audit',
    'plan',
    'planning',
    'mode',
    'model',
    'agent',
    'think',
    'effort',
    'auto',
    'dropdown',
    'select',
    'menu',
    'options',
    'settings',
    '设置',
    '更多',
    'more',
    'mention',
    'slash',
    'workflow',
    'add',
    'plus',
    '添加',
    '新建',
  ];

  for (let i = 0; i < excludedKeywords.length; i += 1) {
    if (combined.includes(excludedKeywords[i])) {
      return true;
    }
  }
  return false;
}

function collectComposerSendButtons(): Map<HTMLElement, string> {
  const desired = new Map<HTMLElement, string>();
  const composers = document.querySelectorAll('.surface-composer');

  for (let i = 0; i < composers.length; i += 1) {
    const composer = composers[i];
    if (!(composer instanceof HTMLElement)) continue;

    const explicitCandidates = composer.querySelectorAll(COMPOSER_SEND_SELECTOR);
    let explicitMatch: HTMLElement | null = null;
    for (let c = 0; c < explicitCandidates.length; c += 1) {
      const candidate = explicitCandidates[c];
      if (candidate instanceof HTMLElement && !isExcludedComposerControl(candidate)) {
        explicitMatch = candidate;
        break;
      }
    }
    if (explicitMatch) {
      desired.set(explicitMatch, '1');
      continue;
    }

    const composerRect = composer.getBoundingClientRect();
    if (composerRect.width <= 0 || composerRect.height <= 0) continue;

    const buttons = composer.querySelectorAll('button');
    let bestBtn: HTMLElement | null = null;
    let bestRight = -Infinity;

    for (let b = 0; b < buttons.length; b += 1) {
      const btn = buttons[b];
      if (!(btn instanceof HTMLElement)) continue;
      if (!btn.querySelector('svg')) continue;
      if (isExcludedComposerControl(btn)) continue;

      const text = getNormalizedControlText(btn);
      if (text.length > 0 && !COMPOSER_EXPLICIT_SEND_TEXT.test(text)) continue;

      const rect = btn.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      if (rect.width > 52 || rect.height > 52) continue;
      if (rect.right < composerRect.right - 72) continue;

      if (rect.right >= bestRight) {
        bestRight = rect.right;
        bestBtn = btn;
      }
    }

    if (bestBtn) {
      desired.set(bestBtn, '1');
    }
  }

  return desired;
}

function findLowestCommonAncestor(a: HTMLElement, b: HTMLElement): HTMLElement | null {
  const ancestors = new Set<HTMLElement>();
  let cur: HTMLElement | null = a;
  while (cur) {
    ancestors.add(cur);
    cur = cur.parentElement;
  }
  cur = b;
  while (cur) {
    if (ancestors.has(cur)) return cur;
    cur = cur.parentElement;
  }
  return null;
}

function findDirectChildContaining(parent: HTMLElement, descendant: HTMLElement): HTMLElement | null {
  let cur: HTMLElement | null = descendant;
  while (cur && cur.parentElement !== parent) {
    cur = cur.parentElement;
  }
  return cur && cur.parentElement === parent ? cur : null;
}

function isSettingsElement(el: Element): boolean {
  if (el.getAttribute('data-testid') === 'settings-button') return true;
  const txt = (el.textContent || '').trim();
  const aria = (el.getAttribute('aria-label') || '').trim();
  return txt === '设置' || txt === 'Settings' || aria === 'Settings' || aria === '设置';
}

function computeTopControlBottom(): number {
  let maxBottom = 64;
  const topControls = document.querySelectorAll(
    '[data-testid="app-icon-new-conversation-button"], [data-testid="sidebar-toggle"], [data-testid="sidebar-search-button"], header button, .titlebar button'
  );
  for (let i = 0; i < topControls.length; i += 1) {
    const btn = topControls[i];
    if (!(btn instanceof HTMLElement)) continue;
    const rect = btn.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    if (rect.top >= 24 && rect.top < 84 && rect.bottom < 92) {
      maxBottom = Math.max(maxBottom, rect.bottom);
    }
  }
  return Math.max(66, Math.min(78, Math.round(maxBottom + 6)));
}

function resolveSplitAndColumns(nav: HTMLElement): {
  split: HTMLElement | null;
  navCol: HTMLElement | null;
  mainCol: HTMLElement | null;
} {
  let split = queryFirst(HOST_SELECTORS.sidebarSplit);
  if (!split) {
    const anchor =
      document.querySelector('main') ||
      queryFirst(HOST_SELECTORS.composerRoot) ||
      document.querySelector('[data-testid="conversation-navigator"]');
    if (anchor instanceof HTMLElement) {
      split = findLowestCommonAncestor(nav, anchor);
    }
  }
  if (!split || split === document.body || split === document.documentElement) {
    return { split: null, navCol: null, mainCol: null };
  }

  const navCol = findDirectChildContaining(split, nav) || nav;
  let mainCol: HTMLElement | null = null;
  let bestWidth = 0;
  let composerCol: HTMLElement | null = null;
  for (let i = 0; i < split.children.length; i += 1) {
    const child = split.children[i];
    if (!(child instanceof HTMLElement)) continue;
    if (child === navCol || child.contains(nav)) continue;
    const w = child.getBoundingClientRect().width;
    if (w <= 200) continue;
    if (child.querySelector('.surface-composer, [data-testid="conversation-navigator"], main')) {
      composerCol = child;
      break;
    }
    if (w > bestWidth) {
      mainCol = child;
      bestWidth = w;
    }
  }
  if (composerCol) {
    mainCol = composerCol;
  }

  return { split, navCol, mainCol };
}

function isSafeCrtCandidate(el: HTMLElement): boolean {
  const style = window.getComputedStyle(el);
  if (style.display === 'contents' || style.display === 'none') return false;
  if (style.position === 'absolute' || style.position === 'fixed') return false;
  return true;
}

function resolveCrtMode(crtMonitor: HTMLElement): 'flex-col' | 'box' {
  const parent = crtMonitor.parentElement;
  if (parent) {
    const ps = window.getComputedStyle(parent);
    if (ps.display.includes('flex') && ps.flexDirection === 'column') {
      return 'flex-col';
    }
  }
  return 'box';
}

function resolveCrtMonitor(mainCol: HTMLElement, breadcrumb: HTMLElement | null): HTMLElement {
  const directMain = mainCol.tagName === 'MAIN' ? mainCol : mainCol.querySelector('main');
  if (directMain instanceof HTMLElement && isSafeCrtCandidate(directMain)) {
    const r = directMain.getBoundingClientRect();
    if (r.width > 120 && r.height > 120) return directMain;
  }

  const anchor =
    mainCol.querySelector('.surface-composer') ||
    mainCol.querySelector('[data-testid="conversation-navigator"]');

  if (anchor instanceof HTMLElement) {
    let cur: HTMLElement | null = anchor.parentElement;
    let candidate: HTMLElement | null = null;
    while (cur && cur !== mainCol) {
      if (breadcrumb && cur.contains(breadcrumb)) {
        break;
      }
      const r = cur.getBoundingClientRect();
      if (r.width > 200 && r.height > 260 && isSafeCrtCandidate(cur)) {
        candidate = cur;
      }
      cur = cur.parentElement;
    }
    if (candidate) return candidate;
  }

  for (let i = 0; i < mainCol.children.length; i += 1) {
    const child = mainCol.children[i];
    if (!(child instanceof HTMLElement)) continue;
    if (breadcrumb && (child === breadcrumb || child.contains(breadcrumb))) continue;
    const r = child.getBoundingClientRect();
    if (r.width > 200 && r.height > 260 && isSafeCrtCandidate(child)) return child;
  }

  return mainCol;
}

function resolveMainHeader(
  mainCol: HTMLElement,
  crtMonitor: HTMLElement,
  breadcrumbEl: HTMLElement | null
): HTMLElement | null {
  if (breadcrumbEl) return breadcrumbEl;
  if (crtMonitor !== mainCol && mainCol.children.length >= 2) {
    for (let i = 0; i < mainCol.children.length; i += 1) {
      const child = mainCol.children[i];
      if (!(child instanceof HTMLElement)) continue;
      if (child === crtMonitor || child.contains(crtMonitor)) break;
      const r = child.getBoundingClientRect();
      if (
        r.height >= 22 &&
        r.height <= 64 &&
        (Boolean(child.querySelector('[role="tablist"], nav, button, a')) || child.children.length >= 1)
      ) {
        return child;
      }
    }
  }
  return null;
}

function measureVerticalHeaderAnchor(
  el: HTMLElement,
  fallbackTop: number,
  deckBottom: number
): { naturalTop: number; parentTop: number } {
  const parent = el.parentElement;
  const parentTop = parent ? parent.getBoundingClientRect().top : fallbackTop;
  let naturalTop = parentTop;
  if (!parent) return { naturalTop, parentTop };

  const elRect = el.getBoundingClientRect();
  for (let i = 0; i < parent.children.length; i += 1) {
    const sib = parent.children[i];
    if (sib === el) break;
    if (!(sib instanceof HTMLElement)) continue;
    const r = sib.getBoundingClientRect();
    if (r.height < 16 || r.height > 120 || r.bottom > deckBottom + 28) continue;
    const overlapW = Math.min(r.right, elRect.right) - Math.max(r.left, elRect.left);
    if (overlapW > Math.max(40, elRect.width * 0.4)) {
      naturalTop = Math.max(naturalTop, r.bottom);
    }
  }
  return { naturalTop, parentTop };
}

function measureActualNaturalTop(el: HTMLElement, fallbackNaturalTop: number): number {
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return fallbackNaturalTop;
  let curMarginTop = 0;
  try {
    const parsed = parseFloat(window.getComputedStyle(el).marginTop || '0');
    if (Number.isFinite(parsed)) curMarginTop = parsed;
  } catch {
    curMarginTop = 0;
  }
  return Math.round(r.top - curMarginTop);
}

interface AuxPanelMatch {
  auxRoot: HTMLElement;
  auxBay: HTMLElement;
  auxHeader: HTMLElement | null;
}

function findRightSiblingAuxCandidate(
  container: HTMLElement,
  leftAnchor: HTMLElement,
  excludeNav: HTMLElement,
  breadcrumb: HTMLElement | null
): HTMLElement | null {
  const anchorRight = leftAnchor.getBoundingClientRect().right;
  let best: HTMLElement | null = null;
  let bestArea = 0;
  for (let i = 0; i < container.children.length; i += 1) {
    const child = container.children[i];
    if (!(child instanceof HTMLElement)) continue;
    if (child === leftAnchor || child === excludeNav || child.contains(leftAnchor) || child.contains(excludeNav)) {
      continue;
    }
    if (breadcrumb && (child === breadcrumb || child.contains(breadcrumb))) {
      continue;
    }
    const r = child.getBoundingClientRect();
    if (r.width < 160 || r.height < 260) continue;
    if (r.left < anchorRight - 24) continue;
    if (!isSafeCrtCandidate(child)) continue;
    const area = r.width * r.height;
    if (area > bestArea) {
      best = child;
      bestArea = area;
    }
  }
  return best;
}

function splitAuxHeaderAndBay(auxRoot: HTMLElement, deckTop: number): AuxPanelMatch {
  if (auxRoot.children.length >= 2) {
    const first = auxRoot.children[0];
    if (first instanceof HTMLElement) {
      const firstRect = first.getBoundingClientRect();
      const fh = firstRect.height;
      const looksLikeTabs =
        fh >= 22 &&
        fh <= 64 &&
        firstRect.bottom <= deckTop + 6 &&
        (Boolean(first.querySelector('[role="tablist"], nav, button')) || first.children.length >= 1);
      if (looksLikeTabs) {
        for (let i = 1; i < auxRoot.children.length; i += 1) {
          const body = auxRoot.children[i];
          if (!(body instanceof HTMLElement)) continue;
          const br = body.getBoundingClientRect();
          if (br.width >= 160 && br.height >= 200 && isSafeCrtCandidate(body)) {
            return { auxRoot, auxBay: body, auxHeader: first };
          }
        }
      }
    }
  }
  return { auxRoot, auxBay: auxRoot, auxHeader: null };
}

function resolveAuxBay(
  split: HTMLElement,
  navCol: HTMLElement,
  mainCol: HTMLElement,
  crtMonitor: HTMLElement,
  breadcrumb: HTMLElement | null,
  deckTop: number
): AuxPanelMatch | null {
  // Topology A: Direct 3rd column inside [data-testid="sidebar-split"]
  let auxRoot = findRightSiblingAuxCandidate(split, mainCol, navCol, breadcrumb);

  // Topology B: Horizontal split inside mainCol beside crtMonitor
  if (!auxRoot && crtMonitor !== mainCol) {
    let cur: HTMLElement | null = crtMonitor;
    while (cur && cur !== mainCol) {
      const parent: HTMLElement | null = cur.parentElement;
      if (!parent) break;
      const sib = findRightSiblingAuxCandidate(parent, cur, navCol, breadcrumb);
      if (sib) {
        auxRoot = sib;
        break;
      }
      cur = parent;
    }
  }

  if (!auxRoot) return null;
  return splitAuxHeaderAndBay(auxRoot, deckTop);
}

function collectNavChildTags(nav: HTMLElement, desiredModules: Map<HTMLElement, string>): void {
  const children: HTMLElement[] = [];
  for (let i = 0; i < nav.children.length; i += 1) {
    const c = nav.children[i];
    if (c instanceof HTMLElement) children.push(c);
  }

  for (let i = 0; i < children.length; i += 1) {
    const child = children[i];

    // Check conversation list FIRST so a chat titled "设置"/"Settings" can NEVER be parked off-screen!
    const hasConvRow = Boolean(
      child.querySelector('[data-testid="conversation-list-sidebar"], div[data-testid="conversation-row-sidebar"]')
    );
    if (hasConvRow) {
      desiredModules.set(child, 'archive-list-body');
      continue;
    }

    const hasNewChat = Boolean(
      child.querySelector('[data-testid="sidebar-navigation-items"], a[data-testid="new-conversation-button"]')
    );
    if (hasNewChat) {
      desiredModules.set(child, 'parked-native');
      const next = children[i + 1];
      if (
        next &&
        !next.querySelector('button, a, [data-testid="conversation-list-sidebar"]') &&
        (next.getAttribute(MODULE_ATTR) === 'parked-spacer' || next.getBoundingClientRect().height <= 4)
      ) {
        desiredModules.set(next, 'parked-spacer');
      }
      continue;
    }

    // Check settings button safely (only scan small containers, never huge subtrees)
    const hasExplicitSettings = Boolean(child.querySelector('[data-testid="settings-button"]'));
    let hasSettings = hasExplicitSettings || isSettingsElement(child);
    if (!hasSettings && child.children.length <= 4) {
      const btns = child.querySelectorAll('button, a, [role="button"]');
      if (btns.length <= 4) {
        for (let b = 0; b < btns.length; b += 1) {
          if (isSettingsElement(btns[b])) {
            hasSettings = true;
            break;
          }
        }
      }
    }

    if (hasSettings) {
      desiredModules.set(child, 'parked-native');
      const prev = children[i - 1];
      if (
        prev &&
        !prev.querySelector('button, a, [data-testid="conversation-list-sidebar"]') &&
        (prev.getAttribute(MODULE_ATTR) === 'parked-spacer' || prev.getBoundingClientRect().height <= 4)
      ) {
        desiredModules.set(prev, 'parked-spacer');
      }
      continue;
    }

    if (i === 0 && !child.querySelector('button, a, [data-testid="conversation-list-sidebar"], [data-testid="sidebar-navigation-items"]')) {
      const alreadySpacer = child.getAttribute(MODULE_ATTR) === 'parked-spacer';
      const h = child.getBoundingClientRect().height;
      if (alreadySpacer || (h >= 20 && h <= 64)) {
        desiredModules.set(child, 'parked-spacer');
      }
    }
  }
}

function findOutermostTopRow(
  seed: HTMLElement | null,
  split: HTMLElement,
  maxTop: number,
  minTop: number,
  maxHeight: number,
  excludeEl?: HTMLElement | null
): HTMLElement | null {
  if (!seed) return null;
  let cur: HTMLElement | null = seed;
  let best: HTMLElement | null = null;
  const minW = Math.max(240, (window.innerWidth || 800) * 0.5);

  while (
    cur &&
    cur !== document.body &&
    cur !== document.documentElement &&
    cur !== split &&
    cur.id !== 'root'
  ) {
    if (cur.contains(split) || (excludeEl && cur === excludeEl)) break;
    const r = cur.getBoundingClientRect();
    if (r.height > 0 && r.height <= maxHeight && r.top <= maxTop && r.top >= minTop) {
      if (r.width >= minW || !best) {
        best = cur;
      }
    }
    cur = cur.parentElement;
  }
  return best;
}

function tagAppShellAndTopChrome(
  split: HTMLElement,
  navCol: HTMLElement,
  mainCol: HTMLElement,
  auxRoot: HTMLElement | null,
  breadcrumbEl: HTMLElement | null,
  desiredShells: Map<HTMLElement, string>,
  desiredModules: Map<HTMLElement, string>
): void {
  const rootEl = document.getElementById('root');
  if (rootEl instanceof HTMLElement && !desiredShells.has(rootEl)) {
    desiredShells.set(rootEl, 'app-root');
  }

  let ancestor = split.parentElement;
  while (ancestor && ancestor !== document.body && ancestor !== document.documentElement) {
    if (!desiredShells.has(ancestor)) {
      desiredShells.set(ancestor, 'app-root');
    }
    ancestor = ancestor.parentElement;
  }

  for (let i = 0; i < split.children.length; i += 1) {
    const child = split.children[i];
    if (!(child instanceof HTMLElement)) continue;
    if (child === navCol || child === mainCol || child === auxRoot) continue;
    if (!desiredModules.has(child) && child.getBoundingClientRect().width < 120) {
      desiredModules.set(child, 'split-gutter');
    }
  }

  const titleSeed =
    document.querySelector('[data-testid="title-menu-bar"]') ||
    document.querySelector('[data-testid="title-menu-bar-item"]');
  const titlebarShell = findOutermostTopRow(
    titleSeed instanceof HTMLElement ? titleSeed : null,
    split,
    6,
    -2,
    46
  );
  if (titlebarShell) {
    desiredModules.set(titlebarShell, 'titlebar-shell');
  }

  if (breadcrumbEl) {
    let cur: HTMLElement | null = breadcrumbEl;
    let chosen: HTMLElement = breadcrumbEl;
    while (cur && cur !== mainCol) {
      if (cur.querySelector('.surface-composer, [data-testid="conversation-navigator"]')) {
        break;
      }
      const r = cur.getBoundingClientRect();
      if (r.height > 0 && r.height <= 64) {
        chosen = cur;
      }
      cur = cur.parentElement;
    }
    if (!desiredModules.has(chosen)) {
      desiredModules.set(chosen, 'breadcrumb-bar');
    }
  }

  const topToolSeed = document.querySelector(
    '[data-testid="app-icon-new-conversation-button"], [data-testid="sidebar-toggle"], [data-testid="sidebar-search-button"]'
  );
  const topToolRow = findOutermostTopRow(
    topToolSeed instanceof HTMLElement ? topToolSeed : null,
    split,
    48,
    18,
    64,
    titlebarShell
  );
  if (topToolRow && !desiredModules.has(topToolRow)) {
    desiredModules.set(topToolRow, 'breadcrumb-bar');
  }
}

function isAdAstraOwnElement(el: HTMLElement): boolean {
  if (el.id && el.id.startsWith('adastra-')) return true;
  if (typeof el.closest === 'function') {
    if (el.closest('#adastra-stage-layer, #adastra-splash-root, #adastra-crt-wipe, #adastra-login-curtain, #adastra-command-deck-host, #adastra-utility-pod-host, #adastra-login-hud-host, #adastra-badge-host')) {
      return true;
    }
  }
  return false;
}

function detectAndTagLoginScreen(): boolean {
  if (document.querySelector('.surface-composer') || getSidebarNav()) {
    return false;
  }

  const root = document.getElementById('root') || document.body;
  if (!root) return false;

  const titleCandidates = root.querySelectorAll('h1, h2, h3, div, p, span');
  const titleRx = /欢迎使用\s*antigravity|welcome\s+to\s+antigravity|sign\s+in\s+to\s+antigravity/i;
  let titleEl: HTMLElement | null = null;
  for (let i = 0; i < titleCandidates.length; i += 1) {
    const el = titleCandidates[i];
    if (!(el instanceof HTMLElement)) continue;
    if (isAdAstraOwnElement(el)) continue;
    if (el.closest('button, a')) continue;
    if (el.querySelector('button, a')) continue;
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text || text.length > 48) continue;
    if (titleRx.test(text)) {
      const hasChildMatch = Array.from(el.children).some((child) => {
        const cText = (child.textContent || '').replace(/\s+/g, ' ').trim();
        return titleRx.test(cText);
      });
      if (!hasChildMatch) {
        titleEl = el;
        break;
      }
      if (!titleEl) titleEl = el;
    }
  }

  const actionEls = root.querySelectorAll('button, a, [role="button"]');
  let primaryBtn: HTMLElement | null = null;
  let secondaryBtn: HTMLElement | null = null;
  let helpEl: HTMLElement | null = null;

  for (let i = 0; i < actionEls.length; i += 1) {
    const el = actionEls[i];
    if (!(el instanceof HTMLElement)) continue;
    if (isAdAstraOwnElement(el)) continue;
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text || text.length > 64) continue;
    if (!primaryBtn && /continue\s+with\s+google|使用\s*google|google\s*账号|sign\s+in\s+with\s+google/i.test(text)) {
      primaryBtn = el;
      continue;
    }
    if (!secondaryBtn && /enterprise|企业账号|use\s+enterprise|sso|organization/i.test(text)) {
      secondaryBtn = el;
      continue;
    }
    if (!helpEl && /登录遇到问题|trouble\s+signing\s+in|having\s+trouble|need\s+help/i.test(text)) {
      helpEl = el;
    }
  }

  if (!primaryBtn && titleEl) {
    for (let i = 0; i < actionEls.length; i += 1) {
      const el = actionEls[i];
      if (!(el instanceof HTMLElement) || isAdAstraOwnElement(el)) continue;
      if (typeof el.className === 'string' && /\bbg-primary\b/.test(el.className)) {
        primaryBtn = el;
        break;
      }
    }
  }

  if (!primaryBtn && !titleEl) {
    return false;
  }

  let loginCard: HTMLElement | null = null;
  if (primaryBtn && secondaryBtn) {
    const lca = findLowestCommonAncestor(primaryBtn, secondaryBtn);
    if (lca && lca !== document.body && lca !== document.documentElement) {
      let cur: HTMLElement | null = lca;
      loginCard = lca;
      for (let step = 0; step < 2 && cur && cur !== root && cur !== document.body; step += 1) {
        if (titleEl && cur.contains(titleEl)) break;
        const r = cur.getBoundingClientRect();
        if (r.width >= 200 && r.width <= 720) {
          loginCard = cur;
          const cls = typeof cur.className === 'string' ? cur.className : '';
          if (/\b(?:rounded|border|bg-)/.test(cls)) break;
        }
        cur = cur.parentElement;
      }
    }
  } else if (primaryBtn) {
    let cur = primaryBtn.parentElement;
    while (cur && cur !== root && cur !== document.body) {
      if (titleEl && cur.contains(titleEl)) break;
      const r = cur.getBoundingClientRect();
      if (r.width >= 200 && r.width <= 720) {
        loginCard = cur;
        const cls = typeof cur.className === 'string' ? cur.className : '';
        if (/\b(?:rounded|border|bg-)/.test(cls)) break;
      }
      cur = cur.parentElement;
    }
  }

  let loginStage: HTMLElement | null = null;
  if (loginCard && titleEl) {
    const stageCandidate = findLowestCommonAncestor(loginCard, titleEl);
    if (stageCandidate && stageCandidate !== document.body && stageCandidate !== document.documentElement && stageCandidate !== root) {
      loginStage = stageCandidate;
    }
  }

  const desiredShells = new Map<HTMLElement, string>();
  const desiredModules = new Map<HTMLElement, string>();
  const desiredLoginBtns = new Map<HTMLElement, string>();
  const desiredLoginTitles = new Map<HTMLElement, string>();
  const desiredLoginHelps = new Map<HTMLElement, string>();

  const shellRoot = document.getElementById('root') || (document.body.firstElementChild instanceof HTMLElement ? document.body.firstElementChild : document.body);
  desiredShells.set(shellRoot, 'login-screen');
  if (loginStage && loginStage !== shellRoot) {
    desiredModules.set(loginStage, 'login-stage');
  }
  if (loginCard) {
    desiredModules.set(loginCard, 'login-card');
  }
  if (primaryBtn) desiredLoginBtns.set(primaryBtn, 'primary');
  if (secondaryBtn) desiredLoginBtns.set(secondaryBtn, 'secondary');
  if (titleEl) desiredLoginTitles.set(titleEl, '1');
  if (helpEl) desiredLoginHelps.set(helpEl, '1');

  reconcileAttribute(SHELL_ATTR, desiredShells);
  reconcileAttribute(MODULE_ATTR, desiredModules);
  reconcileAttribute(CRT_MODE_ATTR, new Map());
  reconcileAttribute(LOGIN_BTN_ATTR, desiredLoginBtns);
  reconcileAttribute(LOGIN_TITLE_ATTR, desiredLoginTitles);
  reconcileAttribute(LOGIN_HELP_ATTR, desiredLoginHelps);
  hadLoginTags = true;
  document.documentElement.setAttribute('data-astra-view', 'login');
  return true;
}

function detectAndTagLoadingScreen(): boolean {
  if (document.querySelector('.surface-composer') || getSidebarNav()) {
    return false;
  }

  const root = document.getElementById('root') || document.body;
  if (!root) return false;

  const hasProgress = Boolean(
    root.querySelector('[role="progressbar"], .animate-spin, [data-testid*="loading"], [data-testid*="spinner"]')
  );
  const rawText = (root.textContent || '').replace(/\s+/g, ' ').trim();
  const hasLoadingCopy =
    rawText.length > 0 &&
    rawText.length <= 120 &&
    /(loading|signing\s+in|authenticating|initializing|preparing|setting\s+up|正在加载|正在登录|初始化|正在连接|准备中)/i.test(
      rawText
    );

  if (!hasProgress && !hasLoadingCopy) {
    return false;
  }

  const desiredShells = new Map<HTMLElement, string>();
  const shellRoot =
    document.getElementById('root') ||
    (document.body.firstElementChild instanceof HTMLElement ? document.body.firstElementChild : document.body);
  desiredShells.set(shellRoot, 'loading-screen');

  reconcileAttribute(SHELL_ATTR, desiredShells);
  reconcileAttribute(MODULE_ATTR, new Map());
  reconcileAttribute(CRT_MODE_ATTR, new Map());
  reconcileAttribute(LOGIN_BTN_ATTR, new Map());
  reconcileAttribute(LOGIN_TITLE_ATTR, new Map());
  reconcileAttribute(LOGIN_HELP_ATTR, new Map());
  document.documentElement.setAttribute('data-astra-view', 'loading');
  return true;
}

export interface TagHostModulesOptions {
  skipUnchangedGeometry?: boolean;
}

export function tagHostModules(enabled: boolean, options?: TagHostModulesOptions): void {
  if (!enabled || !document.body) {
    clearAllTags();
    return;
  }

  const desiredSendBtns = collectComposerSendButtons();
  reconcileAttribute(SEND_BTN_ATTR, desiredSendBtns);
  reconcileAttribute(USER_BUBBLE_ATTR, collectUserMessageBubbles());

  const nav = getSidebarNav();
  if (!nav) {
    if (detectAndTagLoginScreen()) return;
    if (detectAndTagLoadingScreen()) return;
    clearShellAndModuleTags();
    return;
  }

  const navRect = nav.getBoundingClientRect();
  if (navRect.width < 60 || navRect.height < 60) {
    if (detectAndTagLoginScreen()) return;
    if (detectAndTagLoadingScreen()) return;
    clearShellAndModuleTags();
    return;
  }

  document.documentElement.removeAttribute('data-astra-view');
  document.documentElement.removeAttribute('data-astra-login-state');
  if (hadLoginTags) {
    reconcileAttribute(LOGIN_BTN_ATTR, new Map());
    reconcileAttribute(LOGIN_TITLE_ATTR, new Map());
    reconcileAttribute(LOGIN_HELP_ATTR, new Map());
    hadLoginTags = false;
  }

  const { split, navCol, mainCol } = resolveSplitAndColumns(nav);
  if (!split || !navCol || !mainCol) {
    clearShellAndModuleTags();
    return;
  }

  const desiredShells = new Map<HTMLElement, string>();
  const desiredModules = new Map<HTMLElement, string>();
  const desiredCrtModes = new Map<HTMLElement, string>();

  desiredShells.set(split, 'workstation');
  if (navCol !== nav) {
    desiredModules.set(navCol, 'archive-rail');
  }
  desiredModules.set(nav, 'archive-drive');
  desiredModules.set(mainCol, 'crt-bezel');

  const breadcrumb = mainCol.querySelector(
    'nav:not([data-testid="conversation-navigator"]):not(.agy-tl-rail)'
  );
  const breadcrumbEl = breadcrumb instanceof HTMLElement ? breadcrumb : null;

  const crtMonitor = resolveCrtMonitor(mainCol, breadcrumbEl);
  desiredModules.set(crtMonitor, 'crt-monitor');
  desiredCrtModes.set(crtMonitor, resolveCrtMode(crtMonitor));

  const deckTop = computeTopControlBottom();
  const mainHeader = resolveMainHeader(mainCol, crtMonitor, breadcrumbEl);

  const auxMatch = resolveAuxBay(split, navCol, mainCol, crtMonitor, mainHeader, deckTop);
  if (auxMatch) {
    const { auxRoot, auxBay, auxHeader } = auxMatch;
    if (auxBay !== auxRoot) {
      desiredModules.set(auxRoot, 'aux-bezel');
      if (auxHeader && !desiredModules.has(auxHeader)) {
        desiredModules.set(auxHeader, 'breadcrumb-bar');
      }
    }
    desiredModules.set(auxBay, 'aux-bay');
    desiredCrtModes.set(auxBay, resolveCrtMode(auxBay));
  }

  collectNavChildTags(nav, desiredModules);
  tagAppShellAndTopChrome(
    split,
    navCol,
    mainCol,
    auxMatch ? auxMatch.auxRoot : null,
    mainHeader,
    desiredShells,
    desiredModules
  );

  // Reconcile tags cleanly: removes stale tags from unmounted/swapped containers automatically
  reconcileAttribute(SHELL_ATTR, desiredShells);
  reconcileAttribute(MODULE_ATTR, desiredModules);
  reconcileAttribute(CRT_MODE_ATTR, desiredCrtModes);

  const currentAuxBay = auxMatch ? auxMatch.auxBay : null;
  const geomKey = `${window.innerWidth}x${window.innerHeight}:${split.children.length}:${mainCol.children.length}:${auxMatch ? '1' : '0'}`;
  const now = Date.now();
  if (
    options?.skipUnchangedGeometry &&
    nav === lastNavRef &&
    split === lastSplitRef &&
    crtMonitor === lastMonitorRef &&
    currentAuxBay === lastAuxBayRef &&
    geomKey === lastGeomKey &&
    now - lastGeomTs < 650
  ) {
    return;
  }
  lastGeomTs = now;
  lastGeomKey = geomKey;
  lastNavRef = nav;
  lastSplitRef = split;
  lastMonitorRef = crtMonitor;
  lastAuxBayRef = currentAuxBay;

  const deckEl = document.getElementById('adastra-command-deck-host');
  const deckRect = deckEl ? deckEl.getBoundingClientRect() : null;
  const deckBottom =
    deckRect && deckRect.height >= 40 && deckRect.bottom >= deckTop + 40
      ? Math.round(deckRect.bottom)
      : deckTop + 52;
  const targetContentTop = deckBottom + 16;

  const splitTop = split.getBoundingClientRect().top;
  const archiveTopGap = Math.max(58, Math.min(148, Math.round(targetContentTop - splitTop)));

  const monitorAnchor =
    crtMonitor === mainCol
      ? { naturalTop: splitTop, parentTop: splitTop }
      : measureVerticalHeaderAnchor(crtMonitor, splitTop, deckBottom);
  const monitorTopGap = Math.max(16, Math.min(148, Math.round(targetContentTop - monitorAnchor.naturalTop)));
  const monitorHeaderH = Math.max(0, Math.round(monitorAnchor.naturalTop - monitorAnchor.parentTop));

  const archiveWidth = Math.max(220, Math.min(420, Math.round(navCol.getBoundingClientRect().width || navRect.width)));

  // Memoized writes: ZERO root style invalidation when geometry hasn't changed!
  setRootVarIfChanged('--astra-archive-width', `${archiveWidth}px`);
  setRootVarIfChanged('--astra-deck-top', `${deckTop}px`);
  setRootVarIfChanged('--astra-content-top', `${targetContentTop}px`);
  setRootVarIfChanged('--astra-archive-top', `${archiveTopGap}px`);
  setRootVarIfChanged('--astra-monitor-top', `${monitorTopGap}px`);
  setRootVarIfChanged('--astra-monitor-header', `${monitorHeaderH}px`);

  const crtRect = crtMonitor.getBoundingClientRect();
  const monitorSig = `${Math.round(crtRect.width)}x${Math.round(crtRect.height)}@${monitorTopGap}`;
  if (monitorSig !== lastMonitorSig) {
    lastMonitorSig = monitorSig;
    scheduleAuxResizePulse();
  }

  if (auxMatch) {
    const { auxRoot, auxBay } = auxMatch;
    const auxAnchor =
      auxBay === auxRoot
        ? {
            naturalTop: splitTop,
            parentTop: auxRoot.parentElement ? auxRoot.parentElement.getBoundingClientRect().top : splitTop,
          }
        : measureVerticalHeaderAnchor(auxBay, splitTop, deckBottom);
    const actualNaturalTop = measureActualNaturalTop(auxBay, auxAnchor.naturalTop);
    const effectiveAuxNaturalTop =
      auxBay === auxRoot
        ? actualNaturalTop
        : Math.min(auxAnchor.naturalTop, actualNaturalTop);
    const auxTopGap = Math.max(16, Math.min(180, Math.round(targetContentTop - effectiveAuxNaturalTop)));
    const auxHeaderH = Math.max(0, Math.round(effectiveAuxNaturalTop - auxAnchor.parentTop));
    setRootVarIfChanged('--astra-aux-top', `${auxTopGap}px`);
    setRootVarIfChanged('--astra-aux-header', `${auxHeaderH}px`);
    document.documentElement.setAttribute('data-astra-has-aux', '1');
    const auxRect = auxBay.getBoundingClientRect();
    const sig = `${Math.round(auxRect.width)}x${Math.round(auxRect.height)}@${auxTopGap}`;
    if (sig !== lastAuxSig) {
      lastAuxSig = sig;
      scheduleAuxResizePulse();
    }
  } else {
    removeRootVar('--astra-aux-top');
    removeRootVar('--astra-aux-header');
    document.documentElement.removeAttribute('data-astra-has-aux');
    if (lastAuxSig !== '') {
      lastAuxSig = '';
      scheduleAuxResizePulse();
    }
  }
}
