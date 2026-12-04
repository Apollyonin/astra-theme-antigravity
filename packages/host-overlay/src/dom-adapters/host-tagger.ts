import { HOST_SELECTORS, queryFirst } from './selectors';
import { getMainWorkspace, getSidebarNav } from './host-adapter';

const SHELL_ATTR = 'data-astra-shell';
const MODULE_ATTR = 'data-astra-module';

function clearAllTags(): void {
  document.querySelectorAll(`[${SHELL_ATTR}]`).forEach((el) => el.removeAttribute(SHELL_ATTR));
  document.querySelectorAll(`[${MODULE_ATTR}]`).forEach((el) => el.removeAttribute(MODULE_ATTR));
  document.documentElement.style.removeProperty('--astra-deck-top');
  document.documentElement.style.removeProperty('--astra-workstation-top');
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
  const txt = (el.textContent || '').trim();
  const aria = (el.getAttribute('aria-label') || '').trim();
  return (
    txt === '设置' ||
    txt === 'Settings' ||
    aria.includes('Settings') ||
    aria.includes('设置')
  );
}

function findSettingsTrigger(nav: HTMLElement): HTMLElement | null {
  const candidates = nav.querySelectorAll('button, a, [role="button"]');
  for (let i = candidates.length - 1; i >= 0; i -= 1) {
    const el = candidates[i];
    if (!(el instanceof HTMLElement)) continue;
    if (el.getAttribute('data-testid') === 'new-conversation-button') continue;
    if (el.closest('div[data-testid="conversation-row-sidebar"]')) continue;
    if (isSettingsElement(el)) return el;
  }
  return null;
}

function isNavHeaderControl(el: HTMLElement): boolean {
  const aria = (el.getAttribute('aria-label') || '').toLowerCase();
  const title = (el.getAttribute('title') || '').toLowerCase();
  const hint = `${aria} ${title}`;
  return (
    hint.includes('sidebar') ||
    hint.includes('back') ||
    hint.includes('forward') ||
    hint.includes('search') ||
    hint.includes('侧边栏') ||
    hint.includes('后退') ||
    hint.includes('前进') ||
    hint.includes('搜索')
  );
}

function computeTopChromeClearance(nav: HTMLElement): number {
  let maxBottom = 38;
  const header = queryFirst(HOST_SELECTORS.titleBar);
  if (header) {
    const r = header.getBoundingClientRect();
    if (r.height > 0 && r.bottom < 120) {
      maxBottom = Math.max(maxBottom, r.bottom);
    }
  }
  const topControls = document.querySelectorAll(
    'header button, [data-testid="title-bar"] button, .titlebar button, div[role="navigation"] button'
  );
  for (let i = 0; i < topControls.length; i += 1) {
    const btn = topControls[i];
    if (!(btn instanceof HTMLElement)) continue;
    const rect = btn.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    if (rect.top < 84 && rect.bottom < 104 && isNavHeaderControl(btn)) {
      maxBottom = Math.max(maxBottom, rect.bottom);
    }
  }
  // If nav starts lower than header (for example custom top utility row), include safe inset only up to 84px
  const navRect = nav.getBoundingClientRect();
  if (navRect.top > maxBottom && navRect.top < 78) {
    maxBottom = navRect.top;
  }
  return Math.round(Math.min(84, Math.max(40, maxBottom)) + 6);
}

function tagFunctionDeck(nav: HTMLElement): boolean {
  const newChatBtn = queryFirst(HOST_SELECTORS.newChatButton, nav);
  if (!newChatBtn) return false;

  // Walk up from newChatBtn to the highest container inside nav that holds Fig 5 buttons
  // without swallowing the conversation archive list, settings trigger, or top-left header controls.
  let deckEl: HTMLElement = newChatBtn;
  while (deckEl.parentElement && deckEl.parentElement !== nav) {
    const p = deckEl.parentElement;
    if (
      p.querySelector('div[data-testid="conversation-row-sidebar"]') ||
      p.querySelector('[data-astra-module="settings-pod"]')
    ) {
      break;
    }
    const buttons = Array.from(p.querySelectorAll('button, a')).filter(
      (b): b is HTMLElement => b instanceof HTMLElement
    );
    if (buttons.some((b) => isNavHeaderControl(b) || isSettingsElement(b))) {
      break;
    }
    deckEl = p;
  }

  // Fallback if newChatBtn was directly inside the shared nav root: use newChatBtn itself or its non-list parent
  if (deckEl === newChatBtn && newChatBtn.parentElement && newChatBtn.parentElement !== nav) {
    const maybeRow = newChatBtn.parentElement;
    if (!maybeRow.querySelector('div[data-testid="conversation-row-sidebar"]')) {
      deckEl = maybeRow;
    }
  }

  deckEl.setAttribute(MODULE_ATTR, 'function-deck');

  // Flatten any vertical wrapper divs inside function-deck so F1-F6 flow horizontally
  const allContainers = deckEl.querySelectorAll('div, nav, ul, section');
  for (let i = 0; i < allContainers.length; i += 1) {
    const c = allContainers[i];
    if (!(c instanceof HTMLElement)) continue;
    if (c.closest('a[data-testid="new-conversation-button"], button, a')) continue;
    if (c.querySelector('a, button')) {
      c.setAttribute(MODULE_ATTR, 'function-deck-flow');
    }
  }

  const items = deckEl.querySelectorAll('a, button');
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (item instanceof HTMLElement) {
      item.setAttribute(MODULE_ATTR, 'function-deck-item');
    }
  }
  return true;
}

function tagSettingsPod(nav: HTMLElement): boolean {
  const trigger = findSettingsTrigger(nav);
  if (!trigger) return false;

  let pod: HTMLElement = trigger;
  while (pod.parentElement && pod.parentElement !== nav) {
    const p = pod.parentElement;
    if (
      p.querySelector('div[data-testid="conversation-row-sidebar"]') ||
      p.querySelector('a[data-testid="new-conversation-button"]') ||
      p.querySelector('[data-astra-module="function-deck"]')
    ) {
      break;
    }
    const buttons = p.querySelectorAll('button, a');
    if (buttons.length > 2) break;
    pod = p;
  }

  pod.setAttribute(MODULE_ATTR, 'settings-pod');
  trigger.setAttribute(MODULE_ATTR, 'settings-trigger');
  return true;
}

export function tagHostModules(enabled: boolean): void {
  if (!enabled || !document.body) {
    clearAllTags();
    return;
  }

  const nav = getSidebarNav();
  const mainEl = getMainWorkspace();
  if (!nav || !mainEl) return;

  const navRect = nav.getBoundingClientRect();
  if (navRect.width < 40 || navRect.height < 40) {
    clearAllTags();
    return;
  }

  const lca = findLowestCommonAncestor(nav, mainEl);
  if (lca && lca !== document.body && lca !== document.documentElement) {
    const navCol = findDirectChildContaining(lca, nav);
    const mainCol = findDirectChildContaining(lca, mainEl);
    if (navCol && mainCol && navCol !== mainCol) {
      lca.setAttribute(SHELL_ATTR, 'workstation');
      if (navCol !== nav) navCol.setAttribute(MODULE_ATTR, 'archive-rail');
      if (mainCol !== mainEl) mainCol.setAttribute(MODULE_ATTR, 'crt-bezel');
    }
  }

  nav.setAttribute(MODULE_ATTR, 'archive-drive');
  mainEl.setAttribute(MODULE_ATTR, 'crt-monitor');

  // Tag bottom Settings pod BEFORE Function Deck so Function Deck walk stops cleanly
  tagSettingsPod(nav);
  const hasDeck = tagFunctionDeck(nav);

  const deckTop = computeTopChromeClearance(nav);
  document.documentElement.style.setProperty('--astra-deck-top', `${deckTop}px`);

  const lcaTop = lca ? lca.getBoundingClientRect().top : 38;
  const workstationPad = hasDeck ? Math.max(54, Math.min(112, Math.round(deckTop + 54 - lcaTop))) : 8;
  document.documentElement.style.setProperty('--astra-workstation-top', `${workstationPad}px`);
}
