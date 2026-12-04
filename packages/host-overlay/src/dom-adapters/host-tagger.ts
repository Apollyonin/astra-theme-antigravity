import { HOST_SELECTORS, queryFirst } from './selectors';
import { getSidebarNav } from './host-adapter';

const SHELL_ATTR = 'data-astra-shell';
const MODULE_ATTR = 'data-astra-module';
const CRT_MODE_ATTR = 'data-astra-crt-mode';
const SEND_BTN_ATTR = 'data-astra-send-btn';

const COMPOSER_SEND_SELECTOR =
  'button[data-testid="input-send-button"], button[type="submit"], button[aria-label*="Send"], button[aria-label*="发送"], button[aria-label*="Submit"], button[aria-label*="提交"]';

const lastRootVars: Record<string, string> = {};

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
  removeRootVar('--astra-deck-top');
  removeRootVar('--astra-archive-width');
  removeRootVar('--astra-archive-top');
  removeRootVar('--astra-monitor-top');
}

function clearAllTags(): void {
  clearShellAndModuleTags();
  document.querySelectorAll(`[${SEND_BTN_ATTR}]`).forEach((el) => el.removeAttribute(SEND_BTN_ATTR));
}

function isExcludedComposerControl(btn: HTMLElement): boolean {
  const testId = (btn.getAttribute('data-testid') || '').toLowerCase();
  const aria = (btn.getAttribute('aria-label') || '').toLowerCase();
  const title = (btn.getAttribute('title') || '').toLowerCase();
  const combined = `${testId} ${aria} ${title}`;
  return (
    combined.includes('stop') ||
    combined.includes('停止') ||
    combined.includes('mic') ||
    combined.includes('voice') ||
    combined.includes('audio') ||
    combined.includes('record') ||
    combined.includes('语音') ||
    combined.includes('麦克风') ||
    combined.includes('attach') ||
    combined.includes('upload') ||
    combined.includes('file') ||
    combined.includes('image') ||
    combined.includes('附件') ||
    combined.includes('上传') ||
    combined.includes('cancel') ||
    combined.includes('取消')
  );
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

      const rect = btn.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      if (rect.right < composerRect.right - 96) continue;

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
  for (let i = 0; i < split.children.length; i += 1) {
    const child = split.children[i];
    if (!(child instanceof HTMLElement)) continue;
    if (child === navCol || child.contains(nav)) continue;
    const w = child.getBoundingClientRect().width;
    if (w > 200 && w > bestWidth) {
      mainCol = child;
      bestWidth = w;
    }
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
  if (directMain instanceof HTMLElement && isSafeCrtCandidate(directMain)) return directMain;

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

export function tagHostModules(enabled: boolean): void {
  if (!enabled || !document.body) {
    clearAllTags();
    return;
  }

  const desiredSendBtns = collectComposerSendButtons();
  reconcileAttribute(SEND_BTN_ATTR, desiredSendBtns);

  const nav = getSidebarNav();
  if (!nav) {
    clearShellAndModuleTags();
    return;
  }

  const navRect = nav.getBoundingClientRect();
  if (navRect.width < 60 || navRect.height < 60) {
    clearShellAndModuleTags();
    return;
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

  collectNavChildTags(nav, desiredModules);

  // Reconcile tags cleanly: removes stale tags from unmounted/swapped containers automatically
  reconcileAttribute(SHELL_ATTR, desiredShells);
  reconcileAttribute(MODULE_ATTR, desiredModules);
  reconcileAttribute(CRT_MODE_ATTR, desiredCrtModes);

  const deckTop = computeTopControlBottom();
  const splitTop = split.getBoundingClientRect().top;
  const archiveTopGap = Math.max(54, Math.min(120, Math.round(deckTop + 58 - splitTop)));
  const monitorAnchorBottom =
    crtMonitor !== mainCol && breadcrumbEl
      ? breadcrumbEl.getBoundingClientRect().bottom + 4
      : splitTop;
  const monitorTopGap = Math.max(54, Math.min(120, Math.round(deckTop + 58 - monitorAnchorBottom)));

  const archiveWidth = Math.max(220, Math.min(420, Math.round(navCol.getBoundingClientRect().width || navRect.width)));

  // Memoized writes: ZERO root style invalidation when geometry hasn't changed!
  setRootVarIfChanged('--astra-archive-width', `${archiveWidth}px`);
  setRootVarIfChanged('--astra-deck-top', `${deckTop}px`);
  setRootVarIfChanged('--astra-archive-top', `${archiveTopGap}px`);
  setRootVarIfChanged('--astra-monitor-top', `${monitorTopGap}px`);
}
