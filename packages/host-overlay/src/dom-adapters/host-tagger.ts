import { HOST_SELECTORS, queryFirst } from './selectors';
import { getSidebarNav } from './host-adapter';

const SHELL_ATTR = 'data-astra-shell';
const MODULE_ATTR = 'data-astra-module';

function clearAllTags(): void {
  document.querySelectorAll(`[${SHELL_ATTR}]`).forEach((el) => el.removeAttribute(SHELL_ATTR));
  document.querySelectorAll(`[${MODULE_ATTR}]`).forEach((el) => el.removeAttribute(MODULE_ATTR));
  document.documentElement.style.removeProperty('--astra-deck-top');
  document.documentElement.style.removeProperty('--astra-archive-width');
  document.documentElement.style.removeProperty('--astra-archive-top');
  document.documentElement.style.removeProperty('--astra-monitor-top');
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
  return txt === '设置' || txt === 'Settings' || aria.includes('Settings') || aria.includes('设置');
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

function resolveCrtMonitor(mainCol: HTMLElement, breadcrumb: HTMLElement | null): HTMLElement {
  const directMain = mainCol.tagName === 'MAIN' ? mainCol : mainCol.querySelector('main');
  if (directMain instanceof HTMLElement) return directMain;

  const anchor =
    mainCol.querySelector('.surface-composer') ||
    mainCol.querySelector('[data-testid="conversation-navigator"]');

  if (anchor instanceof HTMLElement) {
    let cur: HTMLElement | null = anchor;
    let candidate: HTMLElement = anchor;
    while (cur && cur !== mainCol) {
      if (breadcrumb && cur.contains(breadcrumb)) {
        break;
      }
      const r = cur.getBoundingClientRect();
      if (r.width > 200 && r.height > 260) {
        candidate = cur;
      }
      cur = cur.parentElement;
    }
    if (candidate !== anchor) return candidate;
  }

  for (let i = 0; i < mainCol.children.length; i += 1) {
    const child = mainCol.children[i];
    if (!(child instanceof HTMLElement)) continue;
    if (breadcrumb && (child === breadcrumb || child.contains(breadcrumb))) continue;
    const r = child.getBoundingClientRect();
    if (r.width > 200 && r.height > 260) return child;
  }

  return mainCol;
}

function tagNavChildren(nav: HTMLElement): void {
  const children: HTMLElement[] = [];
  for (let i = 0; i < nav.children.length; i += 1) {
    const c = nav.children[i];
    if (c instanceof HTMLElement) children.push(c);
  }

  for (let i = 0; i < children.length; i += 1) {
    const child = children[i];
    const hasNewChat = Boolean(
      child.querySelector('[data-testid="sidebar-navigation-items"], a[data-testid="new-conversation-button"]')
    );
    const hasConvRow = Boolean(
      child.querySelector('[data-testid="conversation-list-sidebar"], div[data-testid="conversation-row-sidebar"]')
    );
    const hasSettings =
      Boolean(child.querySelector('[data-testid="settings-button"]')) ||
      isSettingsElement(child) ||
      Array.from(child.querySelectorAll('button, a, [role="button"]')).some(isSettingsElement);
    const btnCount = child.querySelectorAll('button, a').length;
    const h = child.getBoundingClientRect().height;

    if (hasNewChat) {
      child.setAttribute(MODULE_ATTR, 'parked-native');
      const next = children[i + 1];
      if (
        next &&
        !next.querySelector('button, a, [data-testid="conversation-list-sidebar"]') &&
        next.getBoundingClientRect().height <= 4
      ) {
        next.setAttribute(MODULE_ATTR, 'parked-spacer');
      }
      continue;
    }

    if (hasSettings) {
      child.setAttribute(MODULE_ATTR, 'parked-native');
      const prev = children[i - 1];
      if (
        prev &&
        !prev.querySelector('button, a, [data-testid="conversation-list-sidebar"]') &&
        prev.getBoundingClientRect().height <= 4
      ) {
        prev.setAttribute(MODULE_ATTR, 'parked-spacer');
      }
      continue;
    }

    if (hasConvRow) {
      child.setAttribute(MODULE_ATTR, 'archive-list-body');
      continue;
    }

    if (i === 0 && btnCount === 0 && h >= 20 && h <= 64) {
      child.setAttribute(MODULE_ATTR, 'parked-spacer');
    }
  }
}

export function tagHostModules(enabled: boolean): void {
  if (!enabled || !document.body) {
    clearAllTags();
    return;
  }

  const nav = getSidebarNav();
  if (!nav) {
    clearAllTags();
    return;
  }

  const navRect = nav.getBoundingClientRect();
  if (navRect.width < 60 || navRect.height < 60) {
    clearAllTags();
    return;
  }

  const { split, navCol, mainCol } = resolveSplitAndColumns(nav);
  if (!split || !navCol || !mainCol) {
    clearAllTags();
    return;
  }

  split.setAttribute(SHELL_ATTR, 'workstation');
  if (navCol !== nav) {
    navCol.setAttribute(MODULE_ATTR, 'archive-rail');
  }
  nav.setAttribute(MODULE_ATTR, 'archive-drive');
  mainCol.setAttribute(MODULE_ATTR, 'crt-bezel');

  const breadcrumb = mainCol.querySelector(
    'nav:not([data-testid="conversation-navigator"]):not(.agy-tl-rail)'
  );
  const breadcrumbEl = breadcrumb instanceof HTMLElement ? breadcrumb : null;
  if (breadcrumbEl) {
    breadcrumbEl.setAttribute(MODULE_ATTR, 'breadcrumb-nav');
  }

  const crtMonitor = resolveCrtMonitor(mainCol, breadcrumbEl);
  crtMonitor.setAttribute(MODULE_ATTR, 'crt-monitor');

  tagNavChildren(nav);

  const deckTop = computeTopControlBottom();
  const splitTop = split.getBoundingClientRect().top;
  const archiveTopGap = Math.max(54, Math.min(120, Math.round(deckTop + 58 - splitTop)));
  const monitorAnchorBottom =
    crtMonitor !== mainCol && breadcrumbEl
      ? breadcrumbEl.getBoundingClientRect().bottom + 4
      : splitTop;
  const monitorTopGap = Math.max(54, Math.min(120, Math.round(deckTop + 58 - monitorAnchorBottom)));

  const archiveWidth = Math.max(220, Math.min(420, Math.round(navCol.getBoundingClientRect().width || navRect.width)));
  document.documentElement.style.setProperty('--astra-archive-width', `${archiveWidth}px`);
  document.documentElement.style.setProperty('--astra-deck-top', `${deckTop}px`);
  document.documentElement.style.setProperty('--astra-archive-top', `${archiveTopGap}px`);
  document.documentElement.style.setProperty('--astra-monitor-top', `${monitorTopGap}px`);
}
