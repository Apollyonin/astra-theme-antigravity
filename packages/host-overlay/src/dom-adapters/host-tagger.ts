import { syncHistory } from './history';
import { HOST_SELECTORS, prismWallpaperActive, queryFirst } from './selectors';
import { findSidebarPluginsSection, getSidebarNav } from './host-adapter';

const SHELL_ATTR = 'data-astra-shell';
const MODULE_ATTR = 'data-astra-module';
const CRT_MODE_ATTR = 'data-astra-crt-mode';
const SEND_BTN_ATTR = 'data-astra-send-btn';
const USER_BUBBLE_ATTR = 'data-astra-user-bubble';
const WIN_BTN_ATTR = 'data-astra-win-btn';
const TOP_CHROME_CLEAR_ATTR = 'data-astra-top-chrome-clear';
const TOP_ACTION_ATTR = 'data-astra-top-action';
const LOGIN_BTN_ATTR = 'data-astra-login-btn';
const LOGIN_TITLE_ATTR = 'data-astra-login-title';
const LOGIN_HELP_ATTR = 'data-astra-login-help';
const TASK_INDICATOR_ATTR = 'data-astra-task-indicator';
const TASK_ROW_STATUS_ATTR = 'data-astra-row-status';
const TASK_ROW_FALLBACK_ATTR = 'data-astra-row-badge-fallback';
const TASK_SVG_HIDDEN_ATTR = 'data-astra-task-svg-hidden';

const COMPOSER_SEND_SELECTOR =
  'button[data-testid="input-send-button"]:not([aria-haspopup]), button[type="submit"]:not([aria-haspopup]), button[aria-label*="Send"]:not([aria-haspopup]), button[aria-label*="发送"]:not([aria-haspopup]), button[aria-label*="Submit"]:not([aria-haspopup]), button[aria-label*="提交"]:not([aria-haspopup])';

const lastRootVars: Record<string, string> = {};
const userBubbleCache = new WeakMap<HTMLElement, HTMLElement>();
interface CachedRowTask {
  sig: string;
  status: TaskStatusKind | null;
  targetEl: Element | null;
  isSvg: boolean;
  hostEl: HTMLElement | null;
  fallback: boolean;
}
const sidebarRowTaskCache = new WeakMap<HTMLElement, CachedRowTask>();
interface CachedNavTags {
  childCount: number;
  firstChild: Element | null;
  lastChild: Element | null;
  hasPluginsSection: boolean;
  tags: Array<{ el: HTMLElement; tag: string }>;
}
const navChildTagCache = new WeakMap<HTMLElement, CachedNavTags>();

let lastAuxSig = '';
let lastMonitorSig = '';
let auxResizeTimer = 0;
let pendingAuxResize = false;
let internalResizePulse = false;
let hadLoginTags = false;
let lastGeomTs = 0;
let lastGeomKey = '';
let lastSidebarTaskSyncTs = 0;
let lastWinW = 0;
let lastWinH = 0;
let lastNavChildCount = -1;
let lastSplitChildCount = -1;
let lastNavRef: HTMLElement | null = null;
let lastSplitRef: HTMLElement | null = null;
let lastMonitorRef: HTMLElement | null = null;
let lastAuxBayRef: HTMLElement | null = null;
let lastTitlebarRef: HTMLElement | null = null;
let lastTopToolRef: HTMLElement | null = null;

export function isInternalResizePulse(): boolean {
  return internalResizePulse;
}

function scheduleAuxResizePulse(): void {
  if (auxResizeTimer || pendingAuxResize) return;
  auxResizeTimer = window.setTimeout(() => {
    auxResizeTimer = 0;
    if (pendingAuxResize) return;
    pendingAuxResize = true;
    window.requestAnimationFrame(() => {
      pendingAuxResize = false;
      internalResizePulse = true;
      try {
        window.dispatchEvent(new Event('resize'));
      } finally {
        internalResizePulse = false;
      }
    });
  }, 90);
}

function setRootVarIfChanged(name: string, value: string): void {
  if (lastRootVars[name] === value && document.documentElement.style.getPropertyValue(name) === value) return;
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

function reconcileElementAttribute(attr: string, desired: Map<Element, string>, scope: ParentNode = document): void {
  const existing = scope.querySelectorAll(`[${attr}]`);
  for (let i = 0; i < existing.length; i += 1) {
    const el = existing[i];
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

function getClassString(el: Element): string {
  const raw = (el as { className?: unknown }).className;
  if (typeof raw === 'string') return raw;
  return el.getAttribute('class') || '';
}

let clearanceFrame = 0;

export function invalidateGeometryCache(): void {
  lastGeomKey = '';
  lastGeomTs = 0;
}

function measureDeckBottom(deckTop: number): number {
  const rect = document.getElementById('adastra-command-deck-host')?.getBoundingClientRect();
  // Before the write phase the deck may still be at its previous anchor.
  return rect && rect.height > 0 && Math.abs(rect.top - deckTop) < 1
    ? rect.bottom : deckTop + 52;
}

function clampPaneGap(gap: number): number {
  return Math.max(16, Math.min(220, Math.ceil(gap)));
}

function scheduleClearanceCheck(deckTop: number): void {
  if (clearanceFrame) window.cancelAnimationFrame(clearanceFrame);
  clearanceFrame = window.requestAnimationFrame(() => {
    clearanceFrame = 0;
    const rect = document.getElementById('adastra-command-deck-host')?.getBoundingClientRect();
    const bottom = rect && rect.height > 0 ? rect.bottom : deckTop + 52;
    const corrections: [string, number][] = [];
    const check = (pane: HTMLElement | null, variable: string) => {
      if (!pane?.isConnected) return;
      const box = pane.getBoundingClientRect();
      if (!box.width || !box.height || box.top >= bottom + 10) return;
      const delta = Math.ceil(bottom + 16 - box.top);
      const margin = parseFloat(window.getComputedStyle(pane).marginTop) || 0;
      corrections.push([variable, clampPaneGap(margin + delta)]);
    };
    check(lastMonitorRef, '--astra-monitor-top');
    check(lastAuxBayRef, '--astra-aux-top');
    for (const [name, gap] of corrections) setRootVarIfChanged(name, gap + 'px');
  });
}

function clearShellAndModuleTags(): void {
  if (clearanceFrame) window.cancelAnimationFrame(clearanceFrame);
  clearanceFrame = 0;
  document.querySelectorAll(`[${SHELL_ATTR}]`).forEach((el) => el.removeAttribute(SHELL_ATTR));
  document.querySelectorAll(`[${MODULE_ATTR}]`).forEach((el) => el.removeAttribute(MODULE_ATTR));
  document.querySelectorAll(`[${CRT_MODE_ATTR}]`).forEach((el) => el.removeAttribute(CRT_MODE_ATTR));
  document.querySelectorAll(`[${LOGIN_BTN_ATTR}]`).forEach((el) => el.removeAttribute(LOGIN_BTN_ATTR));
  document.querySelectorAll(`[${LOGIN_TITLE_ATTR}]`).forEach((el) => el.removeAttribute(LOGIN_TITLE_ATTR));
  document.querySelectorAll(`[${LOGIN_HELP_ATTR}]`).forEach((el) => el.removeAttribute(LOGIN_HELP_ATTR));
  document.querySelectorAll(`[${TOP_CHROME_CLEAR_ATTR}]`).forEach((el) => el.removeAttribute(TOP_CHROME_CLEAR_ATTR));
  document.querySelectorAll(`[${TOP_ACTION_ATTR}]`).forEach((el) => el.removeAttribute(TOP_ACTION_ATTR));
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
  removeRootVar('--astra-titlebar-height');
  removeRootVar('--astra-win-controls-top');
  if (auxResizeTimer) {
    window.clearTimeout(auxResizeTimer);
    auxResizeTimer = 0;
  }
  pendingAuxResize = false;
  lastAuxSig = '';
  lastMonitorSig = '';
  hadLoginTags = false;
  lastGeomTs = 0;
  lastGeomKey = '';
  lastWinW = 0;
  lastWinH = 0;
  lastNavChildCount = -1;
  lastSplitChildCount = -1;
  lastNavRef = null;
  lastSplitRef = null;
  lastMonitorRef = null;
  lastAuxBayRef = null;
  lastTitlebarRef = null;
  lastTopToolRef = null;
}

function clearAllTags(): void {
  clearShellAndModuleTags();
  lastSidebarTaskSyncTs = 0;
  document.querySelectorAll(`[${SEND_BTN_ATTR}]`).forEach((el) => el.removeAttribute(SEND_BTN_ATTR));
  document.querySelectorAll(`[${USER_BUBBLE_ATTR}]`).forEach((el) => el.removeAttribute(USER_BUBBLE_ATTR));
  document.querySelectorAll(`[${WIN_BTN_ATTR}]`).forEach((el) => el.removeAttribute(WIN_BTN_ATTR));
  document.querySelectorAll(`[${TOP_CHROME_CLEAR_ATTR}]`).forEach((el) => el.removeAttribute(TOP_CHROME_CLEAR_ATTR));
  document.querySelectorAll(`[${TOP_ACTION_ATTR}]`).forEach((el) => el.removeAttribute(TOP_ACTION_ATTR));
  document.querySelectorAll(`[${TASK_INDICATOR_ATTR}]`).forEach((el) => el.removeAttribute(TASK_INDICATOR_ATTR));
  document.querySelectorAll(`[${TASK_ROW_STATUS_ATTR}]`).forEach((el) => el.removeAttribute(TASK_ROW_STATUS_ATTR));
  document.querySelectorAll(`[${TASK_ROW_FALLBACK_ATTR}]`).forEach((el) => el.removeAttribute(TASK_ROW_FALLBACK_ATTR));
  document.querySelectorAll(`[${TASK_SVG_HIDDEN_ATTR}]`).forEach((el) => el.removeAttribute(TASK_SVG_HIDDEN_ATTR));
}

export function hasDetachedCrtMonitor(): boolean {
  return Boolean(lastMonitorRef && !lastMonitorRef.isConnected);
}

type TaskStatusKind = 'running' | 'scheduled' | 'waiting' | 'completed' | 'updated';

const TASK_STATUS_PRIORITY: Record<TaskStatusKind, number> = {
  running: 5,
  scheduled: 4,
  waiting: 3,
  completed: 2,
  updated: 1,
};

const TASK_EXCLUDED_META_RX =
  /\b(git[-_ ]?branch|git[-_ ]?fork|git[-_ ]?merge|git[-_ ]?pull|worktree|branch|pin|pinned|folder|directory|archive|trash|delete|remove|pencil|edit|more[-_ ]?horizontal|ellipsis|chevron|close|menu|search|settings)\b/i;

const TASK_RUNNING_RX =
  /\b(animate-spin|animate-pulse|animate-ping|animate-bounce|loader|loader-2|loader-circle|spinner|running|streaming|in[-_ ]?progress|processing|thinking|working|active[-_ ]?task)\b|运行中|进行中|处理中|执行中|等待子智能体/i;

const TASK_SCHEDULED_RX =
  /\b(clock|clock-\d+|timer|alarm[-_ ]?clock|alarm|calendar[-_ ]?clock|calendar[-_ ]?sync|hourglass|schedule|scheduled|cron|automation|recurring|periodic|repeat)\b|定时|计划任务|调度|倒计时|周期/i;

const TASK_WAITING_RX =
  /\b(waiting|approval|permission|confirm|attention|alert|warning|needs[-_ ]?(input|review|approval)|pause|paused)\b|待确认|待审批|需要确认|暂停/i;

const TASK_COMPLETED_RX =
  /\b(check|check[-_ ]?circle|circle[-_ ]?check|check[-_ ]?circle-2|completed|finished|done|success)\b|已完成|任务完成/i;

const TASK_UPDATED_RX =
  /\b(unread|updated|bell|notification|circle[-_ ]?dot|status[-_ ]?dot|unread[-_ ]?dot|dot|badge|sparkle)\b|未读|已更新|新消息|更新/i;

function getElementMetaText(el: Element): string {
  const parts = [
    getClassString(el),
    el.getAttribute('data-lucide') || '',
    el.getAttribute('data-testid') || '',
    el.getAttribute('aria-label') || '',
    el.getAttribute('title') || '',
    el.getAttribute('data-status') || '',
    el.getAttribute('data-state') || '',
  ];
  return parts.join(' ').trim();
}

function isDedicatedEmptyWrapper(el: Element, row: HTMLElement): boolean {
  if (!(el instanceof HTMLElement) || el === row) return false;
  if (el.tagName.toLowerCase() === 'svg') return false;
  if ((el.textContent || '').trim().length > 0) return false;
  if (el.querySelector('span.truncate')) return false;
  if (el.querySelector('.agy-row-actions')) return false;
  if (el.querySelector('button')) return false;
  return true;
}

function isExcludedBadgeElement(el: Element, row: HTMLElement): boolean {
  if (el.closest('.agy-row-actions')) return true;
  const closestBtn = el.closest('button');
  if (closestBtn && closestBtn !== row) return true;
  if (el.tagName.toLowerCase() === 'span' && el.classList.contains('truncate')) return true;
  const meta = getElementMetaText(el);
  if (meta && TASK_EXCLUDED_META_RX.test(meta)) return true;
  return false;
}

function collectSvgGeometrySig(svg: Element): {
  ds: string[];
  circles: Array<{ cx: string; cy: string; r: string }>;
  polylines: string[];
  rawHtml: string;
} {
  const ds: string[] = [];
  const circles: Array<{ cx: string; cy: string; r: string }> = [];
  const polylines: string[] = [];

  const nodes = svg.querySelectorAll('path, circle, polyline, line');
  for (let i = 0; i < nodes.length; i += 1) {
    const node = nodes[i];
    const tag = node.tagName.toLowerCase();
    if (tag === 'path') {
      const d = node.getAttribute('d') || '';
      if (d) ds.push(d);
    } else if (tag === 'circle') {
      circles.push({
        cx: node.getAttribute('cx') || '',
        cy: node.getAttribute('cy') || '',
        r: node.getAttribute('r') || '',
      });
    } else if (tag === 'polyline') {
      const pts = node.getAttribute('points') || '';
      if (pts) polylines.push(pts);
    }
  }

  const rawHtml = (svg as { innerHTML?: string }).innerHTML || '';
  return { ds, circles, polylines, rawHtml };
}

function classifySvg(svg: Element, row: HTMLElement): TaskStatusKind | null {
  if (isExcludedBadgeElement(svg, row)) return null;

  const parent = svg.parentElement;
  const parentMeta =
    parent && parent !== row && !(parent.tagName.toLowerCase() === 'span' && parent.classList.contains('truncate'))
      ? getElementMetaText(parent)
      : '';
  const combinedMeta = `${getElementMetaText(svg)} ${parentMeta}`.trim();
  if (combinedMeta && TASK_EXCLUDED_META_RX.test(combinedMeta)) return null;

  const geo = collectSvgGeometrySig(svg);
  const allD = `${geo.ds.join(' ')} ${geo.rawHtml}`;
  const allPts = `${geo.polylines.join(' ')} ${geo.rawHtml}`;

  // Reject Lucide GitBranch / GitFork / Folder / Pin SVGs even without class names
  const hasGitBranchCircle = geo.circles.some((c) => c.cx === '18' && c.cy === '6' && c.r === '3');
  const hasGitBranchMarkup =
    allD.includes('M6 3v12') ||
    allD.includes('M18 9a9 9 0 0 1-9 9') ||
    (hasGitBranchCircle || (geo.rawHtml.includes('cx="18"') && geo.rawHtml.includes('cy="6"') && geo.rawHtml.includes('r="3"')));
  if (hasGitBranchMarkup) return null;

  // Priority 1: running / spinning / loading
  if (TASK_RUNNING_RX.test(combinedMeta)) return 'running';
  if (
    allD.includes('M21 12a9 9 0 1 1-6.219-8.56') ||
    (allD.includes('M12 2v4') && allD.includes('16.2 7.8'))
  ) {
    return 'running';
  }

  // Priority 2: scheduled / clock / timer / hourglass
  if (TASK_SCHEDULED_RX.test(combinedMeta)) return 'scheduled';
  const hasClockFace =
    geo.circles.some((c) => c.cx === '12' && c.cy === '12' && (c.r === '10' || c.r === '8')) ||
    (geo.rawHtml.includes('cx="12"') && geo.rawHtml.includes('cy="12"') && (geo.rawHtml.includes('r="10"') || geo.rawHtml.includes('r="8"')));
  if (hasClockFace && (allPts.includes('12 6 12 12') || allD.includes('M12 6v6'))) {
    return 'scheduled';
  }
  if ((allD.includes('M10 2h4') && (hasClockFace || geo.rawHtml.includes('r="8"'))) || (allD.includes('M5 22h14') && allD.includes('M5 2h14'))) {
    return 'scheduled';
  }

  // Priority 3: waiting / approval / pause
  if (TASK_WAITING_RX.test(combinedMeta)) return 'waiting';

  // Priority 4: completed / check
  if (TASK_COMPLETED_RX.test(combinedMeta)) return 'completed';
  if (allD.includes('m9 12 2 2 4-4') || allD.includes('M20 6 9 17l-5-5') || allD.includes('M22 11.08V12')) {
    return 'completed';
  }

  // Priority 5: updated / unread / notification
  if (TASK_UPDATED_RX.test(combinedMeta)) return 'updated';

  return null;
}

function classifyNonSvgCandidate(
  el: HTMLElement,
  row: HTMLElement,
  getRowRect: () => DOMRect
): { status: TaskStatusKind; target: HTMLElement } | null {
  if (!isDedicatedEmptyWrapper(el, row)) return null;
  if (isExcludedBadgeElement(el, row)) return null;

  const meta = getElementMetaText(el);

  if (/\b(?:animate-spin|animate-pulse|animate-ping|animate-bounce)\b/i.test(meta) || TASK_RUNNING_RX.test(meta)) {
    const parent = el.parentElement;
    if (parent && isDedicatedEmptyWrapper(parent, row) && parent.children.length >= 2 && parent.children.length <= 4) {
      return { status: 'running', target: parent };
    }
    return { status: 'running', target: el };
  }

  if (TASK_SCHEDULED_RX.test(meta)) return { status: 'scheduled', target: el };
  if (TASK_WAITING_RX.test(meta)) return { status: 'waiting', target: el };
  if (TASK_COMPLETED_RX.test(meta)) return { status: 'completed', target: el };
  if (TASK_UPDATED_RX.test(meta)) return { status: 'updated', target: el };

  // Compact leaf status dot (e.g. w-2 h-2 rounded-full bg-blue-500 / bg-primary / bg-amber-500)
  if (el.children.length === 0 && /\brounded-full\b/i.test(meta)) {
    const hasDotSizeOrBg = /\b(?:w-[1-3]|h-[1-3]|size-[1-3]|w-\[|h-\[|size-\[|bg-|border-)\b/i.test(meta);
    const hasInlineBg = Boolean(el.style?.getPropertyValue('background-color') || el.style?.getPropertyValue('background'));
    let isRightSideCompactDot = false;
    if (!hasDotSizeOrBg && !hasInlineBg) {
      const r = el.getBoundingClientRect();
      const rowRect = getRowRect();
      if (r.width >= 4 && r.width <= 16 && r.height >= 4 && r.height <= 16 && r.left >= rowRect.left + rowRect.width * 0.45) {
        isRightSideCompactDot = true;
      }
    }
    if (hasDotSizeOrBg || hasInlineBg || isRightSideCompactDot) {
      if (/\b(?:amber|yellow|orange|warning|warn)\b/i.test(meta)) {
        return { status: 'waiting', target: el };
      }
      return { status: 'updated', target: el };
    }
  }

  return null;
}

function resolveIndicatorHost(el: Element, row: HTMLElement): HTMLElement | null {
  if (el instanceof HTMLElement && el.tagName.toLowerCase() !== 'svg') {
    if (isDedicatedEmptyWrapper(el, row)) return el;
    return null;
  }
  let cur: HTMLElement | null = el.parentElement;
  for (let step = 0; step < 2 && cur && cur !== row; step += 1) {
    if (isDedicatedEmptyWrapper(cur, row)) return cur;
    cur = cur.parentElement;
  }
  return null;
}

function computeRowTaskSig(row: HTMLElement, isGlobalStreaming: boolean): string {
  const parts: string[] = [
    isGlobalStreaming ? '1' : '0',
    getClassString(row),
    row.getAttribute('data-selected') || '',
    row.getAttribute('aria-selected') || '',
    row.getAttribute('data-status') || '',
    row.getAttribute('data-state') || '',
    String(row.children.length),
  ];

  // Bounded shallow walk (max depth 4, max 24 nodes): zero querySelectorAll, zero reflow
  const stack: Array<{ el: Element; depth: number }> = [];
  for (let i = row.children.length - 1; i >= 0; i -= 1) {
    stack.push({ el: row.children[i], depth: 1 });
  }

  let visited = 0;
  while (stack.length > 0 && visited < 24) {
    const item = stack.pop();
    if (!item) break;
    visited += 1;
    const el = item.el;
    const tag = el.tagName.toLowerCase();
    parts.push(
      `${item.depth}:${tag}:${getClassString(el)}:${el.getAttribute('data-lucide') || ''}:${el.getAttribute('aria-label') || ''}:${el.getAttribute('data-status') || ''}:${el.children.length}`
    );
    if (tag === 'path' || tag === 'circle' || tag === 'polyline') {
      parts.push(`${el.getAttribute('d') || ''}:${el.getAttribute('cx') || ''}:${el.getAttribute('r') || ''}:${el.getAttribute('points') || ''}`);
    }
    if (item.depth < 4) {
      for (let c = el.children.length - 1; c >= 0; c -= 1) {
        stack.push({ el: el.children[c], depth: item.depth + 1 });
      }
    }
  }

  return parts.join('|');
}

export function syncSidebarTaskStatuses(enabled: boolean, navOverride?: HTMLElement | null): void {
  if (!enabled || !document.body) {
    lastSidebarTaskSyncTs = 0;
    reconcileElementAttribute(TASK_INDICATOR_ATTR, new Map());
    reconcileElementAttribute(TASK_ROW_STATUS_ATTR, new Map());
    reconcileElementAttribute(TASK_ROW_FALLBACK_ATTR, new Map());
    reconcileElementAttribute(TASK_SVG_HIDDEN_ATTR, new Map());
    return;
  }

  lastSidebarTaskSyncTs = Date.now();
  const root: ParentNode = navOverride || getSidebarNav() || document;
  const rows = root.querySelectorAll('div[data-testid="conversation-row-sidebar"]');

  const desiredIndicator = new Map<Element, string>();
  const desiredRowStatus = new Map<Element, string>();
  const desiredRowFallback = new Map<Element, string>();
  const desiredSvgHidden = new Map<Element, string>();

  const isGlobalStreaming = document.documentElement.getAttribute('data-astra-streaming') === '1';
  const prismSidebar = document.documentElement.matches('[data-ag-cs-style]:not([data-ag-cs-sidebar="off"])');

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (!(row instanceof HTMLElement)) continue;

    const sig = String(prismSidebar) + computeRowTaskSig(row, isGlobalStreaming);
    const cached = sidebarRowTaskCache.get(row);
    if (
      cached &&
      cached.sig === sig &&
      (!cached.targetEl || ((cached.targetEl as { isConnected?: boolean }).isConnected !== false && row.contains(cached.targetEl))) &&
      (!cached.hostEl || (cached.hostEl.isConnected !== false && row.contains(cached.hostEl)))
    ) {
      if (cached.status) {
        desiredRowStatus.set(row, cached.status);
        if (cached.hostEl) {
          desiredIndicator.set(cached.hostEl, cached.status);
        } else {
          if (cached.isSvg && cached.targetEl) {
            desiredSvgHidden.set(cached.targetEl, '1');
          }
          if (cached.fallback) {
            desiredRowFallback.set(row, '1');
          }
        }
      }
      continue;
    }

    let cachedRowRect: DOMRect | null = null;
    const getRowRect = (): DOMRect => {
      if (!cachedRowRect) cachedRowRect = row.getBoundingClientRect();
      return cachedRowRect;
    };

    let bestStatus: TaskStatusKind | null = null;
    let bestElement: Element | null = null;
    let bestIsSvg = false;

    const considerMatch = (status: TaskStatusKind, el: Element, isSvg: boolean): void => {
      if (!bestStatus || TASK_STATUS_PRIORITY[status] > TASK_STATUS_PRIORITY[bestStatus]) {
        bestStatus = status;
        bestElement = el;
        bestIsSvg = isSvg;
      }
    };

    const svgs = row.querySelectorAll('svg');
    for (let s = 0; s < svgs.length; s += 1) {
      const svg = svgs[s];
      const status = classifySvg(svg, row);
      if (status) {
        considerMatch(status, svg, true);
      }
    }

    const candidates = row.querySelectorAll('span, div, i');
    for (let c = 0; c < candidates.length; c += 1) {
      const cand = candidates[c];
      if (!(cand instanceof HTMLElement)) continue;
      const match = classifyNonSvgCandidate(cand, row, getRowRect);
      if (match) {
        considerMatch(match.status, match.target, false);
      }
    }

    // Prism 1.1 owns the automation icon and its opaque hover mask.
    if (prismSidebar && bestStatus === 'scheduled') {
      sidebarRowTaskCache.set(row, { sig, status: null, targetEl: null, isSvg: false, hostEl: null, fallback: false });
      continue;
    }
    if (bestStatus && bestElement) {
      desiredRowStatus.set(row, bestStatus);
      const host = resolveIndicatorHost(bestElement, row);
      if (host) {
        desiredIndicator.set(host, bestStatus);
        sidebarRowTaskCache.set(row, {
          sig,
          status: bestStatus,
          targetEl: bestElement,
          isSvg: bestIsSvg,
          hostEl: host,
          fallback: false,
        });
      } else if (bestIsSvg) {
        desiredSvgHidden.set(bestElement, '1');
        desiredRowFallback.set(row, '1');
        sidebarRowTaskCache.set(row, {
          sig,
          status: bestStatus,
          targetEl: bestElement,
          isSvg: true,
          hostEl: null,
          fallback: true,
        });
      } else {
        desiredRowFallback.set(row, '1');
        sidebarRowTaskCache.set(row, {
          sig,
          status: bestStatus,
          targetEl: bestElement,
          isSvg: false,
          hostEl: null,
          fallback: true,
        });
      }
      continue;
    }

    const isSelected =
      row.getAttribute('data-selected') === 'true' ||
      row.getAttribute('aria-selected') === 'true' ||
      row.classList.contains('bg-sidebar-secondary');
    if (isSelected && isGlobalStreaming) {
      desiredRowStatus.set(row, 'running');
      desiredRowFallback.set(row, '1');
      sidebarRowTaskCache.set(row, {
        sig,
        status: 'running',
        targetEl: null,
        isSvg: false,
        hostEl: null,
        fallback: true,
      });
    } else {
      sidebarRowTaskCache.set(row, {
        sig,
        status: null,
        targetEl: null,
        isSvg: false,
        hostEl: null,
        fallback: false,
      });
    }
  }

  reconcileElementAttribute(TASK_INDICATOR_ATTR, desiredIndicator, root);
  reconcileElementAttribute(TASK_ROW_STATUS_ATTR, desiredRowStatus, root);
  reconcileElementAttribute(TASK_ROW_FALLBACK_ATTR, desiredRowFallback, root);
  reconcileElementAttribute(TASK_SVG_HIDDEN_ATTR, desiredSvgHidden, root);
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

interface WindowControlsMatch {
  buttons: Map<HTMLElement, string>;
  groupEl: HTMLElement | null;
  wrapEl: HTMLElement | null;
}

function collectWindowControlsTags(split: HTMLElement | null): WindowControlsMatch {
  const buttons = new Map<HTMLElement, string>();
  const winW = window.innerWidth || 1280;
  // Unlabelled chat actions cannot be native window controls. Resolve the
  // accessible name before touching layout, even on a virtualized transcript.
  const candidates = document.querySelectorAll(':is(button, [role="button"], a):is([aria-label], [title], [data-testid])');

  type WinBtnKind = 'minimize' | 'maximize' | 'close';
  const bestByKind: Partial<Record<WinBtnKind, { el: HTMLElement; right: number }>> = {};

  for (let i = 0; i < candidates.length; i += 1) {
    const el = candidates[i];
    if (!(el instanceof HTMLElement)) continue;
    const meta = [
      el.getAttribute('aria-label') || '',
      el.getAttribute('title') || '',
      el.getAttribute('data-testid') || '',
    ]
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!meta) continue;

    let kind: WinBtnKind | null = null;
    if (/\b(minimize|minimise)\b|最小化/i.test(meta)) {
      kind = 'minimize';
    } else if (/\b(maximize|maximise|unmaximize|restore)\b|最大化|还原|向下还原|恢复窗口/i.test(meta)) {
      kind = 'maximize';
    } else if (/\bclose\b|关闭/i.test(meta)) {
      kind = 'close';
    }

    if (!kind) continue;
    if (isAdAstraOwnElement(el)) continue;
    if (el.closest('[role="dialog"], [role="alertdialog"], [role="tablist"], .agy-aux-tab')) continue;

    const rect = el.getBoundingClientRect();
    if (
      rect.width < 18 ||
      rect.width > 68 ||
      rect.height < 18 ||
      rect.height > 56 ||
      rect.top < -2 ||
      rect.top > 24 ||
      rect.bottom > 58 ||
      rect.right < winW - 220
    ) {
      continue;
    }

    if (kind === 'close' && rect.right < winW - 72) continue;
    const prev = bestByKind[kind];
    if (!prev || rect.right >= prev.right) {
      bestByKind[kind] = { el, right: rect.right };
    }
  }

  const found: Array<{ kind: WinBtnKind; el: HTMLElement }> = [];
  (['minimize', 'maximize', 'close'] as WinBtnKind[]).forEach((k) => {
    const hit = bestByKind[k];
    if (hit) found.push({ kind: k, el: hit.el });
  });

  if (found.length < 2) {
    return { buttons, groupEl: null, wrapEl: null };
  }

  for (let i = 0; i < found.length; i += 1) {
    buttons.set(found[i].el, found[i].kind);
  }

  let lca: HTMLElement | null = findLowestCommonAncestor(found[0].el, found[1].el);
  if (lca && found[2]) {
    lca = findLowestCommonAncestor(lca, found[2].el);
  }

  let groupEl: HTMLElement | null = null;
  if (
    lca &&
    lca !== document.body &&
    lca !== document.documentElement &&
    lca.id !== 'root' &&
    (!split || !lca.contains(split))
  ) {
    const gr = lca.getBoundingClientRect();
    if (gr.height > 0 && gr.height <= 56 && gr.width <= 260 && gr.top <= 16) {
      groupEl = lca;
    }
  }

  let wrapEl: HTMLElement | null = null;
  const parent = groupEl?.parentElement ?? null;
  if (
    parent &&
    parent !== document.body &&
    parent !== document.documentElement &&
    parent.id !== 'root' &&
    (!split || !parent.contains(split))
  ) {
    const pr = parent.getBoundingClientRect();
    if (pr.height > 0 && pr.height <= 56 && pr.width <= 380 && pr.top <= 16) {
      wrapEl = parent;
    }
  }

  return { buttons, groupEl, wrapEl };
}

function resolveTitlebarShell(split: HTMLElement): HTMLElement | null {
  let titlebarShell =
    lastTitlebarRef && lastTitlebarRef.isConnected && !lastTitlebarRef.contains(split)
      ? lastTitlebarRef
      : null;

  if (!titlebarShell) {
    const titleSeed =
      document.querySelector('[data-testid="title-menu-bar"]') ||
      document.querySelector('[data-testid="title-menu-bar-item"]');
    const candidate = findOutermostTopRow(
      titleSeed instanceof HTMLElement ? titleSeed : null,
      split,
      6,
      -2,
      46
    );
    const minFullW = Math.max(240, (window.innerWidth || 800) * 0.5);
    if (candidate && !candidate.contains(split)) {
      const cr = candidate.getBoundingClientRect();
      if (cr.width >= minFullW && cr.top <= 6 && cr.height >= 24 && cr.height <= 46) {
        titlebarShell = candidate;
      }
    }
  }

  lastTitlebarRef = titlebarShell;
  return titlebarShell;
}

interface FloatingTopChromeMatch {
  leftPillEl: HTMLElement | null;
  topActionBtns: Map<HTMLElement, string>;
  clearAncestors: Map<HTMLElement, string>;
  winControlsTopOffset: number | null;
}

const TOP_LEFT_KNOWN_SELECTORS =
  '[data-testid="sidebar-toggle"], [data-testid="sidebar-search-button"], [data-testid="app-icon-new-conversation-button"], [data-testid="nav-back-button"]';

function isKnownTopLeftControl(el: HTMLElement): boolean {
  const tid = el.getAttribute('data-testid') || '';
  return (
    tid === 'sidebar-toggle' ||
    tid === 'sidebar-search-button' ||
    tid === 'app-icon-new-conversation-button' ||
    tid === 'nav-back-button'
  );
}

function collectFloatingTopChrome(
  split: HTMLElement | null,
  titlebarShell: HTMLElement | null,
  winControls: WindowControlsMatch
): FloatingTopChromeMatch {
  const topActionBtns = new Map<HTMLElement, string>();
  const clearAncestors = new Map<HTMLElement, string>();
  let leftPillEl: HTMLElement | null = null;
  const winW = window.innerWidth || 1280;

  const markTopBandAncestors = (startEl: HTMLElement | null, skipEl?: HTMLElement | null): void => {
    let cur = startEl ? startEl.parentElement : null;
    while (
      cur &&
      cur !== document.body &&
      cur !== document.documentElement &&
      cur.id !== 'root'
    ) {
      if ((split && cur.contains(split)) || (titlebarShell && cur === titlebarShell)) break;
      const r = cur.getBoundingClientRect();
      if (r.height > 0 && r.height <= 64 && r.top >= -4 && r.top <= 20 && cur !== skipEl) {
        clearAncestors.set(cur, '1');
      }
      cur = cur.parentElement;
    }
  };

  if (!titlebarShell) {
    // The split contains the transcript and sidebar. Traverse only its sibling
    // subtrees, which are the only places floating chrome can live.
    const selector = 'button, [role="button"], a';
    const allInteractives: Element[] = [];
    const collect = (node: Element) => {
      if (node === split) return;
      if (node.matches(selector)) allInteractives.push(node);
      if (split && node.contains(split)) {
        for (const child of node.children) collect(child);
      } else {
        node.querySelectorAll(selector).forEach(el => allInteractives.push(el));
      }
    };
    collect(document.body);

    const leftMaxRight = Math.min(440, winW * 0.45);
    const leftButtons: HTMLElement[] = [];
    let hasKnownLeft = false;

    for (let i = 0; i < allInteractives.length; i += 1) {
      const el = allInteractives[i];
      if (!(el instanceof HTMLElement)) continue;
      if (isAdAstraOwnElement(el) || winControls.buttons.has(el)) continue;
      if (el.closest('[role="dialog"], [role="alertdialog"], [role="tablist"], .agy-aux-tab')) continue;

      const r = el.getBoundingClientRect();
      if (
        r.width >= 16 &&
        r.width <= 120 &&
        r.height >= 16 &&
        r.height <= 48 &&
        r.top >= -2 &&
        r.top <= 24 &&
        r.bottom <= 56 &&
        r.left >= 0 &&
        r.right <= leftMaxRight
      ) {
        leftButtons.push(el);
        if (isKnownTopLeftControl(el) || el.querySelector(TOP_LEFT_KNOWN_SELECTORS)) {
          hasKnownLeft = true;
        }
      }
    }

    if (leftButtons.length >= 2 || (leftButtons.length === 1 && hasKnownLeft)) {
      let lca: HTMLElement | null =
        leftButtons.length === 1 ? leftButtons[0].parentElement : leftButtons[0];
      for (let i = 1; i < leftButtons.length && lca; i += 1) {
        lca = findLowestCommonAncestor(lca, leftButtons[i]);
      }

      if (
        lca &&
        lca !== document.body &&
        lca !== document.documentElement &&
        lca.id !== 'root' &&
        (!split || !lca.contains(split))
      ) {
        const gr = lca.getBoundingClientRect();
        if (
          gr.height > 0 &&
          gr.height <= 56 &&
          gr.width >= 40 &&
          gr.width <= Math.min(460, winW * 0.48) &&
          gr.top <= 16
        ) {
          leftPillEl = lca;
          markTopBandAncestors(leftPillEl, leftPillEl);
        }
      }
    }

    const rightMinRight = winW - 360;
    for (let i = 0; i < allInteractives.length; i += 1) {
      const el = allInteractives[i];
      if (!(el instanceof HTMLElement)) continue;
      if (isAdAstraOwnElement(el) || winControls.buttons.has(el)) continue;
      if (leftPillEl && (el === leftPillEl || leftPillEl.contains(el))) continue;
      if (el.closest('[role="dialog"], [role="alertdialog"], [role="tablist"], .agy-aux-tab')) continue;

      const r = el.getBoundingClientRect();
      if (
        r.width >= 20 &&
        r.width <= 46 &&
        r.height >= 20 &&
        r.height <= 44 &&
        r.top >= -2 &&
        r.top <= 24 &&
        r.bottom <= 56 &&
        r.right >= rightMinRight
      ) {
        topActionBtns.set(el, '1');
        markTopBandAncestors(el, winControls.groupEl);
      }
    }
  }

  let winControlsTopOffset: number | null = null;
  if (winControls.groupEl) {
    markTopBandAncestors(winControls.groupEl, winControls.groupEl);

    let sumY = 0;
    let countY = 0;
    topActionBtns.forEach((_v, btn) => {
      const r = btn.getBoundingClientRect();
      if (r.width >= 24 && r.height >= 24 && r.height <= 42) {
        sumY += (r.top + r.bottom) / 2;
        countY += 1;
      }
    });
    if (countY === 0 && topActionBtns.size > 0) {
      topActionBtns.forEach((_v, btn) => {
        const r = btn.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          sumY += (r.top + r.bottom) / 2;
          countY += 1;
        }
      });
    }

    let targetCenterY: number | null = countY > 0 ? sumY / countY : null;
    if (targetCenterY === null && leftPillEl) {
      const lr = leftPillEl.getBoundingClientRect();
      if (lr.height > 0 && lr.height <= 48) {
        targetCenterY = (lr.top + lr.bottom) / 2;
      }
    }

    if (targetCenterY !== null) {
      const wr = winControls.groupEl.getBoundingClientRect();
      let curMarginTop = 0;
      try {
        const parsed = parseFloat(window.getComputedStyle(winControls.groupEl).marginTop || '0');
        if (Number.isFinite(parsed)) curMarginTop = parsed;
      } catch {
        curMarginTop = 0;
      }
      const naturalTop = wr.top - curMarginTop;
      winControlsTopOffset = Math.max(-8, Math.min(20, Math.round(targetCenterY - 15 - naturalTop)));
    }
  }

  if (!titlebarShell || winControls.groupEl) {
    const maybeClearTopRightBackdrop = (el: Element | null): void => {
      if (!(el instanceof HTMLElement)) return;
      if (
        el === document.documentElement ||
        el === document.body ||
        el.id === 'root' ||
        el === split ||
        el === titlebarShell ||
        el === winControls.groupEl ||
        el === leftPillEl ||
        isAdAstraOwnElement(el) ||
        winControls.buttons.has(el) ||
        topActionBtns.has(el)
      ) {
        return;
      }
      if (split && split.contains(el)) return;
      if (leftPillEl && leftPillEl.contains(el)) return;
      const tag = (el.tagName || '').toUpperCase();
      if (tag === 'BUTTON' || tag === 'A' || tag === 'SVG' || tag === 'PATH') return;
      if (el.getAttribute('role') === 'button') return;

      const r = el.getBoundingClientRect();
      if (
        r.top >= -4 &&
        r.top <= 20 &&
        r.bottom <= 64 &&
        r.right >= winW - 12 &&
        r.width >= 24 &&
        r.width <= 360 &&
        r.height >= 16 &&
        r.height <= 64
      ) {
        clearAncestors.set(el, '1');
      }
    };

    // 1) Siblings along the window-controls ancestor chain (up to 4 levels)
    let level: HTMLElement | null = winControls.groupEl;
    for (let depth = 0; depth < 4 && level; depth += 1) {
      const parent = level.parentElement;
      if (!parent || parent === document.documentElement) break;
      for (let i = 0; i < parent.children.length; i += 1) {
        maybeClearTopRightBackdrop(parent.children[i]);
      }
      if (parent === document.body || parent.id === 'root' || (split && parent.contains(split))) {
        break;
      }
      level = parent;
    }

    // 2) Direct children of body and #root
    if (document.body) {
      for (let i = 0; i < document.body.children.length; i += 1) {
        maybeClearTopRightBackdrop(document.body.children[i]);
      }
    }
    const rootEl = document.getElementById('root');
    if (rootEl) {
      for (let i = 0; i < rootEl.children.length; i += 1) {
        maybeClearTopRightBackdrop(rootEl.children[i]);
      }
    }

    // 3) Probe exact top-right corner stack when elementsFromPoint is available
    const docAny = document as unknown as {
      elementsFromPoint?: (x: number, y: number) => Element[];
    };
    if (typeof docAny.elementsFromPoint === 'function') {
      const probes: Array<[number, number]> = [
        [Math.max(0, winW - 10), 6],
        [Math.max(0, winW - 64), 2],
        [Math.max(0, winW - 130), 34],
      ];
      for (let p = 0; p < probes.length; p += 1) {
        try {
          const stack = docAny.elementsFromPoint(probes[p][0], probes[p][1]);
          if (!Array.isArray(stack)) continue;
          for (let s = 0; s < stack.length; s += 1) {
            maybeClearTopRightBackdrop(stack[s]);
          }
        } catch {
          // Ignore probing errors
        }
      }
    }
  }

  return { leftPillEl, topActionBtns, clearAncestors, winControlsTopOffset };
}

function computeTopControlBottom(
  titlebarShell: HTMLElement | null,
  mainHeader: HTMLElement | null,
  winControlsGroup: HTMLElement | null,
  leftPillEl: HTMLElement | null
): number {
  let maxBottom = 0;

  if (titlebarShell) {
    const tr = titlebarShell.getBoundingClientRect();
    if (tr.width > 0 && tr.height >= 24 && tr.height <= 56 && tr.top <= 8 && tr.bottom < 92) {
      maxBottom = Math.max(maxBottom, tr.bottom);
    }
  }

  if (leftPillEl) {
    const lr = leftPillEl.getBoundingClientRect();
    if (lr.width > 0 && lr.height >= 20 && lr.height <= 56 && lr.top <= 16 && lr.bottom < 92) {
      maxBottom = Math.max(maxBottom, lr.bottom);
    }
  }

  if (mainHeader) {
    const hr = mainHeader.getBoundingClientRect();
    if (hr.width > 0 && hr.height >= 20 && hr.height <= 64 && hr.top >= 0 && hr.top < 84 && hr.bottom < 92) {
      maxBottom = Math.max(maxBottom, hr.bottom);
    }
  }

  if (winControlsGroup) {
    const wr = winControlsGroup.getBoundingClientRect();
    if (wr.width > 0 && wr.height >= 20 && wr.height <= 56 && wr.top >= 0 && wr.top < 48 && wr.bottom < 92) {
      maxBottom = Math.max(maxBottom, wr.bottom);
    }
  }

  const topControls = document.querySelectorAll(
    '[data-testid="app-icon-new-conversation-button"], [data-testid="sidebar-toggle"], [data-testid="sidebar-search-button"], [data-testid="nav-back-button"], header button, .titlebar button'
  );
  for (let i = 0; i < topControls.length; i += 1) {
    const btn = topControls[i];
    if (!(btn instanceof HTMLElement)) continue;
    const rect = btn.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    if (rect.top >= 0 && rect.top < 84 && rect.bottom >= 20 && rect.bottom < 92) {
      maxBottom = Math.max(maxBottom, rect.bottom);
    }
  }

  if (maxBottom <= 0) {
    return 70;
  }
  return Math.max(44, Math.min(78, Math.round(maxBottom + 6)));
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
    if (child.classList.contains('agy-sheet') && isSafeCrtCandidate(child)) return child;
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
    if (sib.id && (sib.id.startsWith('adastra-') || sib.id.startsWith('ag-prism-'))) continue;
    if (sib.getAttribute('data-ag-owned') === '1') continue;
    const ss = window.getComputedStyle(sib);
    if (
      ss.position === 'absolute' ||
      ss.position === 'fixed' ||
      ss.display === 'none' ||
      ss.pointerEvents === 'none'
    ) {
      continue;
    }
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
  // A negative transition margin must never imply a start below the visible pane.
  return Math.floor(r.top - Math.max(0, curMarginTop));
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

  const firstChild = children[0] || null;
  const lastChild = children[children.length - 1] || null;
  const cached = navChildTagCache.get(nav);
  if (
    cached &&
    cached.childCount === children.length &&
    cached.firstChild === firstChild &&
    cached.lastChild === lastChild &&
    cached.tags.length > 0 &&
    (cached.hasPluginsSection || !findSidebarPluginsSection(nav)) &&
    cached.tags.every((t) => t.el.isConnected && t.el.getAttribute(MODULE_ATTR) === t.tag)
  ) {
    for (let i = 0; i < cached.tags.length; i += 1) {
      desiredModules.set(cached.tags[i].el, cached.tags[i].tag);
    }
    return;
  }

  const resolvedTags: Array<{ el: HTMLElement; tag: string }> = [];
  const pushTag = (el: HTMLElement, tag: string): void => {
    desiredModules.set(el, tag);
    resolvedTags.push({ el, tag });
  };

  for (let i = 0; i < children.length; i += 1) {
    const child = children[i];

    // Check conversation list FIRST so a chat titled "设置"/"Settings" can NEVER be parked off-screen!
    const hasConvRow = Boolean(
      child.querySelector('[data-testid="conversation-list-sidebar"], div[data-testid="conversation-row-sidebar"]')
    );
    if (hasConvRow) {
      pushTag(child, 'archive-list-body');
      continue;
    }

    const hasNewChat = Boolean(
      child.querySelector('[data-testid="sidebar-navigation-items"], a[data-testid="new-conversation-button"]')
    );
    if (hasNewChat) {
      pushTag(child, 'parked-native');
      const next = children[i + 1];
      if (
        next &&
        !next.querySelector('button, a, [data-testid="conversation-list-sidebar"]') &&
        (next.getAttribute(MODULE_ATTR) === 'parked-spacer' || next.getBoundingClientRect().height <= 4)
      ) {
        pushTag(next, 'parked-spacer');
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
      pushTag(child, 'parked-native');
      const prev = children[i - 1];
      if (
        prev &&
        !prev.querySelector('button, a, [data-testid="conversation-list-sidebar"]') &&
        (prev.getAttribute(MODULE_ATTR) === 'parked-spacer' || prev.getBoundingClientRect().height <= 4)
      ) {
        pushTag(prev, 'parked-spacer');
      }
      continue;
    }

    if (i === 0 && !child.querySelector('button, a, [data-testid="conversation-list-sidebar"], [data-testid="sidebar-navigation-items"]')) {
      const alreadySpacer = child.getAttribute(MODULE_ATTR) === 'parked-spacer';
      const h = child.getBoundingClientRect().height;
      if (alreadySpacer || (h >= 20 && h <= 64)) {
        pushTag(child, 'parked-spacer');
      }
    }
  }

  const pluginsSection = findSidebarPluginsSection(nav);
  if (pluginsSection && !desiredModules.has(pluginsSection)) {
    pushTag(pluginsSection, 'parked-native');
    if (pluginsSection.parentElement === nav) {
      const idx = children.indexOf(pluginsSection);
      const adj = [
        idx > 0 ? children[idx - 1] : null,
        idx >= 0 && idx + 1 < children.length ? children[idx + 1] : null,
      ];
      for (let a = 0; a < adj.length; a += 1) {
        const sib = adj[a];
        if (
          sib &&
          !desiredModules.has(sib) &&
          !sib.querySelector('button, a, [data-testid="conversation-list-sidebar"]') &&
          (sib.getAttribute(MODULE_ATTR) === 'parked-spacer' || sib.getBoundingClientRect().height <= 4)
        ) {
          pushTag(sib, 'parked-spacer');
        }
      }
    }
  }

  navChildTagCache.set(nav, {
    childCount: children.length,
    firstChild,
    lastChild,
    hasPluginsSection: Boolean(pluginsSection),
    tags: resolvedTags,
  });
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
  titlebarShell: HTMLElement | null,
  winControls: WindowControlsMatch,
  floatingChrome: FloatingTopChromeMatch,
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

  if (titlebarShell) {
    desiredModules.set(titlebarShell, 'titlebar-shell');
  } else if (floatingChrome.leftPillEl) {
    desiredModules.set(floatingChrome.leftPillEl, 'topbar-pill-left');
  }

  if (winControls.groupEl && winControls.groupEl !== titlebarShell) {
    desiredModules.set(winControls.groupEl, 'window-controls');
  }

  if (
    winControls.wrapEl &&
    winControls.wrapEl !== titlebarShell &&
    winControls.wrapEl !== winControls.groupEl &&
    !desiredModules.has(winControls.wrapEl)
  ) {
    desiredModules.set(winControls.wrapEl, 'window-controls-wrap');
  }

  if (breadcrumbEl) {
    let cur: HTMLElement | null = breadcrumbEl;
    let chosen: HTMLElement = breadcrumbEl;
    while (cur && cur !== mainCol && cur !== titlebarShell) {
      if (cur.querySelector('.surface-composer, [data-testid="conversation-navigator"]')) {
        break;
      }
      const r = cur.getBoundingClientRect();
      if (r.height > 0 && r.height <= 64) {
        chosen = cur;
      }
      cur = cur.parentElement;
    }
    if (
      chosen !== titlebarShell &&
      chosen !== floatingChrome.leftPillEl &&
      chosen !== winControls.groupEl &&
      !desiredModules.has(chosen)
    ) {
      desiredModules.set(chosen, 'breadcrumb-bar');
    }
  }

  const topToolSeed = document.querySelector(
    '[data-testid="app-icon-new-conversation-button"], [data-testid="sidebar-toggle"], [data-testid="sidebar-search-button"]'
  );
  const seedInsideKnownTop =
    topToolSeed instanceof HTMLElement &&
    ((titlebarShell && (topToolSeed === titlebarShell || titlebarShell.contains(topToolSeed))) ||
      (floatingChrome.leftPillEl &&
        (topToolSeed === floatingChrome.leftPillEl || floatingChrome.leftPillEl.contains(topToolSeed))));

  if (!seedInsideKnownTop) {
    let topToolRow =
      lastTopToolRef &&
      lastTopToolRef.isConnected &&
      lastTopToolRef !== titlebarShell &&
      lastTopToolRef !== floatingChrome.leftPillEl &&
      !lastTopToolRef.contains(split)
        ? lastTopToolRef
        : null;
    if (!topToolRow) {
      topToolRow = findOutermostTopRow(
        topToolSeed instanceof HTMLElement ? topToolSeed : null,
        split,
        48,
        18,
        64,
        titlebarShell
      );
      lastTopToolRef = topToolRow;
    }
    if (topToolRow && !desiredModules.has(topToolRow)) {
      desiredModules.set(topToolRow, 'breadcrumb-bar');
    }
  } else {
    lastTopToolRef = null;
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

  const winControls = collectWindowControlsTags(null);
  const floatingChrome = collectFloatingTopChrome(null, null, winControls);
  if (floatingChrome.leftPillEl) desiredModules.set(floatingChrome.leftPillEl, 'topbar-pill-left');
  if (winControls.groupEl) desiredModules.set(winControls.groupEl, 'window-controls');
  if (winControls.wrapEl && winControls.wrapEl !== winControls.groupEl && !desiredModules.has(winControls.wrapEl)) {
    desiredModules.set(winControls.wrapEl, 'window-controls-wrap');
  }

  reconcileAttribute(SHELL_ATTR, desiredShells);
  reconcileAttribute(MODULE_ATTR, desiredModules);
  reconcileAttribute(CRT_MODE_ATTR, new Map());
  reconcileAttribute(WIN_BTN_ATTR, winControls.buttons);
  reconcileAttribute(TOP_CHROME_CLEAR_ATTR, floatingChrome.clearAncestors);
  reconcileAttribute(TOP_ACTION_ATTR, floatingChrome.topActionBtns);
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

  const desiredModules = new Map<HTMLElement, string>();
  const winControls = collectWindowControlsTags(null);
  const floatingChrome = collectFloatingTopChrome(null, null, winControls);
  if (floatingChrome.leftPillEl) desiredModules.set(floatingChrome.leftPillEl, 'topbar-pill-left');
  if (winControls.groupEl) desiredModules.set(winControls.groupEl, 'window-controls');
  if (winControls.wrapEl && winControls.wrapEl !== winControls.groupEl && !desiredModules.has(winControls.wrapEl)) {
    desiredModules.set(winControls.wrapEl, 'window-controls-wrap');
  }

  reconcileAttribute(SHELL_ATTR, desiredShells);
  reconcileAttribute(MODULE_ATTR, desiredModules);
  reconcileAttribute(CRT_MODE_ATTR, new Map());
  reconcileAttribute(WIN_BTN_ATTR, winControls.buttons);
  reconcileAttribute(TOP_CHROME_CLEAR_ATTR, floatingChrome.clearAncestors);
  reconcileAttribute(TOP_ACTION_ATTR, floatingChrome.topActionBtns);
  reconcileAttribute(LOGIN_BTN_ATTR, new Map());
  reconcileAttribute(LOGIN_TITLE_ATTR, new Map());
  reconcileAttribute(LOGIN_HELP_ATTR, new Map());
  document.documentElement.setAttribute('data-astra-view', 'loading');
  return true;
}

const protectedSurface = [
  '[data-ag-prism-cg-owned="1"]', '[data-ag-owned="1"]', '.ag-cs-home-panel-seat', '.ag-cs-home-panel', '[data-has-browser-hole="true"]',
  '[data-has-drawer-browser-hole="true"]', '[role="dialog"]', '[role="menu"]',
  '[role="listbox"]', '[popover]', '[data-radix-popper-content-wrapper]', '[aria-modal="true"]',
  '[data-testid="user-message"]', '[data-astra-user-bubble]', '.markdown-body',
  '.agy-overlay', '[role="alertdialog"]', '[data-radix-menu-content]',
].join(',');
const veilAttr = 'data-astra-composer-veil';
let veils = new Set<HTMLElement>();

const veilBoundary = 'main, body, .agy-sheet, [data-main-content-body], [data-astra-module="crt-monitor"]';
const veilExcluded = [
  protectedSurface, ...HOST_SELECTORS.messageContent, ...HOST_SELECTORS.thinkingBlock,
  '.surface-composer-card', '[data-ag-cs-home-sheet="1"]', '.agy-home', 'article', 'nav', 'aside',
  'dialog', 'menu', 'button', 'a', 'input', 'textarea', 'select', '[contenteditable="true"]', '[role="button"]',
  '[role="toolbar"]', '[role="textbox"]', '[data-agy-capsule-main]', '[data-ag-pulse-bar]',
].join(',');

function hasFade(style: CSSStyleDeclaration): boolean {
  return style.backgroundImage.includes('gradient(')
    || style.maskImage?.includes('gradient(')
    || style.getPropertyValue('-webkit-mask-image').includes('gradient(')
    || Boolean(style.webkitMaskImage?.includes('gradient('));
}

// Only inspect shallow decorative trees. Never read the full transcript's textContent.
function decorativeStrip(node: HTMLElement): boolean {
  if (node.matches('[role], [tabindex]') || node.childNodes.length > 8) return false;
  return Array.from(node.childNodes).every(child => child instanceof HTMLElement
    ? child.matches('div:empty, span:empty') && !child.matches(veilExcluded + ', [role], [tabindex], .surface-composer')
    : child.nodeType !== Node.TEXT_NODE || !child.textContent?.trim());
}

export function syncComposerVeils(enabled: boolean): void {
  const next = new Set<HTMLElement>();
  if (enabled && !prismWallpaperActive()) {
    // Batch paint reads before attribute writes. No coordinates or layout dimensions.
    const inspect = (el: Element | null, dock = false) => {
      if (!(el instanceof HTMLElement) || !el.matches('div, span, section, form')
        || el.matches(veilExcluded + ', .surface-composer, [data-astra-module], [data-tiling-pane]')
        || next.has(el)) return;
      const strip = decorativeStrip(el);
      const style = getComputedStyle(el);
      const scroll = /auto|scroll/.test(style.overflowY) || el.matches('[role="log"], [class*="transcript"]');
      const overlay = !strip && !dock && !scroll && style.pointerEvents === 'none'
        && !el.querySelector(veilExcluded + ', .surface-composer, [tabindex]');
      if (!strip && !dock && !scroll && !overlay) return;
      // Our CSS hides the original paint on subsequent passes.
      if (veils.has(el) || hasFade(style)
        || ((strip || dock || overlay) && (style.backgroundColor !== 'rgba(0, 0, 0, 0)'
          || style.borderTopStyle !== 'none' || style.borderBottomStyle !== 'none'))
        || ['::before', '::after'].some(pseudo => hasFade(getComputedStyle(el, pseudo)))) {
        next.add(el);
      }
    };
    for (const composer of document.querySelectorAll<HTMLElement>('.surface-composer')) {
      if (composer.closest(veilExcluded)) continue;
      for (let node: HTMLElement | null = composer; node && !node.matches(veilBoundary); node = node.parentElement) {
        if (node !== composer) inspect(node, true);
        for (const side of [node.previousElementSibling, node.nextElementSibling]) {
          if (!side || side.matches(veilExcluded + ', .surface-composer, ' + veilBoundary)) continue;
          inspect(side);
          // Transcript fades can sit on either edge, inside a separate scroll viewport.
          for (const edge of new Set([side.firstElementChild, side.lastElementChild])) {
            if (!edge || edge.matches(veilExcluded + ', .surface-composer')) continue;
            inspect(edge);
            if (edge.matches('[class*="scroll"], [class*="overflow"], [role="log"], [class*="transcript"]')) {
              inspect(edge.firstElementChild);
              inspect(edge.lastElementChild);
            }
          }
        }
      }
    }
  }
  for (const node of veils) if (!next.has(node)) node.removeAttribute(veilAttr);
  for (const node of next) if (!node.hasAttribute(veilAttr)) node.setAttribute(veilAttr, '1');
  veils = next;
}

export function findHomeTerminal() {
  if (document.documentElement.matches('[data-astra-view="login"], [data-astra-view="loading"]')) return;
  for (const composer of document.querySelectorAll<HTMLElement>('.surface-composer')) {
    if (composer.closest(protectedSurface)) continue;
    const workspace = composer.closest<HTMLElement>('[data-main-content-body], main, [data-tiling-pane], [data-astra-module="crt-monitor"]');
    const nativeHome = composer.closest<HTMLElement>('.agy-home, [data-testid="home-screen"]')
      ?? workspace?.querySelector<HTMLElement>('.agy-home, [data-testid="home-screen"]');
    const stage = nativeHome ?? workspace;
    if (!stage || stage.closest(protectedSurface) || (workspace ?? stage).querySelector(
      [...HOST_SELECTORS.messageContent, '[data-message-id]', '[data-testid="assistant-message"]',
        'input[type="password"]', '[data-astra-login-btn]'].join(',')
    )) continue;
    const excluded = [
      protectedSurface, 'nav', 'aside', '[role="toolbar"]', '[role="navigation"]', '.surface-composer',
      '[hidden]', '[aria-hidden="true"]', '[data-testid*="workspace-selector"], [data-testid*="workspace-picker"]', '[data-testid*="selector"]',
      '[data-testid="input-box-bottom-toolbar"]', '[role="tablist"]', '[role="combobox"]',
    ].join(',');
    const visible = (el: HTMLElement) => el.textContent?.trim() && !el.closest(excluded) && el.getClientRects().length;
    const greeting = [...stage.querySelectorAll<HTMLElement>('[data-testid="home-greeting"]')].find(visible)
      ?? [...stage.querySelectorAll<HTMLElement>('h1, h2')].find(visible);
    if (!greeting) continue;

    // A row may have multiple single-child wrappers. Group at the first
    // branching ancestor, keeping the actual dispatch target for the badge.
    const groups = new Map<HTMLElement, HTMLElement[]>();
    const action = 'button, [role="button"], a, .cursor-pointer, [tabindex="0"], [onclick]';
    const controls = [
      'header', 'footer', '[role="banner"]', '[data-testid*="header"]', '[data-testid*="topbar"]',
      '[data-testid*="sidebar"]', '[data-testid*="workspace"]', '[data-testid*="toolbar"]',
      '[data-testid*="picker"]', '[data-testid*="composer"]', '.surface-composer-card',
      '[aria-expanded]', '[aria-haspopup]:not([aria-haspopup="false"])', '[aria-pressed]',
      '[type="submit"]', '[data-state="open"]', '.adastra-home-rail',
    ].join(',');
    for (const item of stage.querySelectorAll<HTMLElement>(action + ', li, [data-testid*="suggestion-item"]')) {
      if (!visible(item) || item.closest(controls) || item.querySelector(controls)
        || item.contains(composer) || item.contains(greeting)
        || greeting.contains(item) || item.querySelector(action)
        || (item.textContent?.trim().length ?? 0) < 4) continue;
      let group = item.parentElement;
      while (group && group !== stage && group.childElementCount === 1) group = group.parentElement;
      if (!group || !stage.contains(group) || group.closest(controls)) continue;
      const items = groups.get(group) ?? [];
      items.push(item);
      groups.set(group, items);
    }
    // React also binds clicks to plain div rows without a DOM onclick
    // attribute. Require a named list or the known native copy in that case.
    const suggestionList = '[data-testid*="suggest"], [data-testid*="prompt"]';
    const nativeCopy = /^(Brief me on my meetings every morning|Catch up on my recent meeting notes|Turn a doc into a slide deck)$/i;
    for (const list of stage.querySelectorAll<HTMLElement>('div, ul, ol')) {
      if (list.childElementCount !== 3 || groups.get(list)?.length === 3 || list.closest(controls)
        || list.contains(composer) || list.contains(greeting) || list.closest(excluded)) continue;
      const rows = [...list.children].filter((el): el is HTMLElement => el instanceof HTMLElement);
      if (rows.length !== 3 || !rows.every(el => el.matches('div, li, button, a') && visible(el)
        && !el.matches(controls) && !el.querySelector(controls)
        && (list.closest(suggestionList) || nativeCopy.test(el.textContent!.trim())))) continue;
      groups.set(list, rows.map(el => el.querySelector<HTMLElement>(action) ?? el));
    }
    const candidates = [...groups].filter(([, items]) => items.length >= 2 && items.length <= 6);
    const prompts = candidates.find(([group]) => group.closest(suggestionList))
      ?? candidates.find(([, items]) => items.length === 3)
      ?? candidates[0];
    if (nativeHome || prompts || /welcome|what.s next|good to see|你好|欢迎|开始对话/i.test(greeting.textContent ?? '')) {
      return { stage, greeting, composer, prompts };
    }
  }
}

// Only a palette change may reuse existing tags. Host mutations and resize
// callbacks still take the normal reconciliation path, even during a fade.
export function canReuseWorkstation(): boolean {
  return Boolean(lastGeomKey && lastMonitorRef?.isConnected &&
    lastMonitorRef.getAttribute(MODULE_ATTR) === 'crt-monitor' &&
    lastNavRef?.isConnected && lastNavRef.children.length === lastNavChildCount &&
    lastSplitRef?.isConnected && lastSplitRef.children.length === lastSplitChildCount &&
    lastSplitRef.contains(lastMonitorRef) && lastSplitRef.contains(lastNavRef) &&
    (!lastAuxBayRef || lastAuxBayRef.isConnected) &&
    window.innerWidth === lastWinW && window.innerHeight === lastWinH);
}

export interface TagHostModulesOptions {
  skipUnchangedGeometry?: boolean;
}

export function tagHostModules(enabled: boolean, options?: TagHostModulesOptions): void {
  reconcileHostModules(enabled, options);
  syncHistory(enabled && lastMonitorRef?.isConnected ? lastMonitorRef : null);
  syncComposerVeils(enabled);
}

function reconcileHostModules(enabled: boolean, options?: TagHostModulesOptions): void {
  if (!enabled || !document.body) {
    clearAllTags();
    return;
  }

  // READ PHASE A: Composer & User Messages (zero attribute mutations yet)
  const desiredSendBtns = collectComposerSendButtons();
  const desiredUserBubbles = collectUserMessageBubbles();

  const nav = getSidebarNav();
  if (!nav) {
    reconcileAttribute(SEND_BTN_ATTR, desiredSendBtns);
    reconcileAttribute(USER_BUBBLE_ATTR, desiredUserBubbles);
    if (detectAndTagLoginScreen()) return;
    if (detectAndTagLoadingScreen()) return;
    clearShellAndModuleTags();
    return;
  }

  const now = Date.now();
  const winW = window.innerWidth;
  const winH = window.innerHeight;
  const visibleDeckBottom = document.getElementById('adastra-command-deck-host')?.getBoundingClientRect().bottom;
  const minimumTop = visibleDeckBottom ? visibleDeckBottom + 10 : 96;
  const monitorNeedsClearanceCheck = Boolean(
    (lastMonitorRef?.isConnected && lastMonitorRef.getBoundingClientRect().top < minimumTop) ||
    (lastAuxBayRef?.isConnected && lastAuxBayRef.getBoundingClientRect().top < minimumTop)
  );
  if (
    options?.skipUnchangedGeometry &&
    !monitorNeedsClearanceCheck &&
    nav === lastNavRef &&
    nav.children.length === lastNavChildCount &&
    lastSplitRef &&
    lastSplitRef.isConnected &&
    lastSplitRef.children.length === lastSplitChildCount &&
    lastMonitorRef &&
    lastMonitorRef.isConnected &&
    (!lastAuxBayRef || lastAuxBayRef.isConnected) &&
    winW === lastWinW &&
    winH === lastWinH &&
    now - lastGeomTs < 240
  ) {
    reconcileAttribute(SEND_BTN_ATTR, desiredSendBtns);
    reconcileAttribute(USER_BUBBLE_ATTR, desiredUserBubbles);
    return;
  }

  const navRect = nav.getBoundingClientRect();
  if (navRect.width < 60 || navRect.height < 60) {
    reconcileAttribute(SEND_BTN_ATTR, desiredSendBtns);
    reconcileAttribute(USER_BUBBLE_ATTR, desiredUserBubbles);
    if (detectAndTagLoginScreen()) return;
    if (detectAndTagLoadingScreen()) return;
    clearShellAndModuleTags();
    return;
  }

  const { split, navCol, mainCol } = resolveSplitAndColumns(nav);
  if (!split || !navCol || !mainCol) {
    reconcileAttribute(SEND_BTN_ATTR, desiredSendBtns);
    reconcileAttribute(USER_BUBBLE_ATTR, desiredUserBubbles);
    clearShellAndModuleTags();
    return;
  }

  // READ PHASE B: Resolve all landmarks & measure layout BEFORE mutating any DOM attributes or CSS vars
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

  const winControls = collectWindowControlsTags(split);
  const titlebarShell = resolveTitlebarShell(split);
  const floatingChrome = collectFloatingTopChrome(split, titlebarShell, winControls);
  const mainHeader = resolveMainHeader(mainCol, crtMonitor, breadcrumbEl);
  const deckTop = computeTopControlBottom(
    titlebarShell,
    mainHeader,
    winControls.groupEl,
    floatingChrome.leftPillEl
  );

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
    titlebarShell,
    winControls,
    floatingChrome,
    desiredShells,
    desiredModules
  );

  const currentAuxBay = auxMatch ? auxMatch.auxBay : null;
  const geomKey = `${winW}x${winH}:${split.children.length}:${mainCol.children.length}:${auxMatch ? '1' : '0'}:${deckTop}`;
  const shouldMeasureGeometry = !(
    options?.skipUnchangedGeometry &&
    !monitorNeedsClearanceCheck &&
    nav === lastNavRef &&
    split === lastSplitRef &&
    crtMonitor === lastMonitorRef &&
    currentAuxBay === lastAuxBayRef &&
    geomKey === lastGeomKey &&
    now - lastGeomTs < 650
  );

  let archiveWidth = 0;
  let targetContentTop = 0;
  let archiveTopGap = 0;
  let monitorTopGap = 0;
  let monitorHeaderH = 0;
  let monitorSig = '';
  let auxTopGap = 0;
  let auxHeaderH = 0;
  let auxSig = '';

  if (shouldMeasureGeometry) {
    const deckBottom = measureDeckBottom(deckTop);
    targetContentTop = Math.max(96, deckBottom + 16);

    const splitTop = split.getBoundingClientRect().top;
    archiveTopGap = Math.max(46, Math.min(148, Math.round(targetContentTop - splitTop)));

    const monitorAnchor =
      crtMonitor === mainCol
        ? { naturalTop: splitTop, parentTop: splitTop }
        : measureVerticalHeaderAnchor(crtMonitor, splitTop, deckBottom);
    const actualMonitorNaturalTop = measureActualNaturalTop(crtMonitor, splitTop);
    const effectiveMonitorNaturalTop = Math.min(monitorAnchor.naturalTop, actualMonitorNaturalTop);
    monitorTopGap = clampPaneGap(targetContentTop - effectiveMonitorNaturalTop);
    monitorHeaderH = Math.max(0, Math.round(effectiveMonitorNaturalTop - monitorAnchor.parentTop));

    archiveWidth = Math.max(220, Math.min(420, Math.round(navCol.getBoundingClientRect().width || navRect.width)));

    const crtRect = crtMonitor.getBoundingClientRect();
    const monW = Math.round(crtRect.width / 2) * 2;
    const monH = Math.round(crtRect.height / 2) * 2;
    monitorSig = `${monW}x${monH}@${monitorTopGap}`;

    if (auxMatch) {
      const { auxRoot, auxBay } = auxMatch;
      const auxAnchor =
        auxBay === auxRoot
          ? {
              naturalTop: splitTop,
              parentTop: auxRoot.parentElement ? auxRoot.parentElement.getBoundingClientRect().top : splitTop,
            }
          : measureVerticalHeaderAnchor(auxBay, splitTop, deckBottom);
      const actualNaturalTop = measureActualNaturalTop(auxBay, splitTop);
      const effectiveAuxNaturalTop = Math.min(auxAnchor.naturalTop, actualNaturalTop);
      auxTopGap = clampPaneGap(targetContentTop - effectiveAuxNaturalTop);
      auxHeaderH = Math.max(0, Math.round(effectiveAuxNaturalTop - auxAnchor.parentTop));
      const auxRect = auxBay.getBoundingClientRect();
      const auxW = Math.round(auxRect.width / 2) * 2;
      const auxH = Math.round(auxRect.height / 2) * 2;
      auxSig = `${auxW}x${auxH}@${auxTopGap}`;
    }
  }

  // WRITE PHASE: Reconcile all DOM attributes & root CSS variables in one batch (ZERO subsequent forced reflows!)
  document.documentElement.removeAttribute('data-astra-view');
  document.documentElement.removeAttribute('data-astra-login-state');
  if (hadLoginTags) {
    reconcileAttribute(LOGIN_BTN_ATTR, new Map());
    reconcileAttribute(LOGIN_TITLE_ATTR, new Map());
    reconcileAttribute(LOGIN_HELP_ATTR, new Map());
    hadLoginTags = false;
  }

  reconcileAttribute(SEND_BTN_ATTR, desiredSendBtns);
  reconcileAttribute(USER_BUBBLE_ATTR, desiredUserBubbles);
  reconcileAttribute(WIN_BTN_ATTR, winControls.buttons);
  reconcileAttribute(TOP_CHROME_CLEAR_ATTR, floatingChrome.clearAncestors);
  reconcileAttribute(TOP_ACTION_ATTR, floatingChrome.topActionBtns);
  reconcileAttribute(SHELL_ATTR, desiredShells);
  reconcileAttribute(MODULE_ATTR, desiredModules);
  reconcileAttribute(CRT_MODE_ATTR, desiredCrtModes);

  if (floatingChrome.winControlsTopOffset !== null) {
    setRootVarIfChanged('--astra-win-controls-top', `${floatingChrome.winControlsTopOffset}px`);
  } else {
    removeRootVar('--astra-win-controls-top');
  }

  if (!options?.skipUnchangedGeometry || now - lastSidebarTaskSyncTs >= 240) {
    syncSidebarTaskStatuses(true, nav);
  }

  if (!shouldMeasureGeometry) {
    return;
  }

  lastGeomTs = now;
  lastGeomKey = geomKey;
  lastWinW = winW;
  lastWinH = winH;
  lastNavChildCount = nav.children.length;
  lastSplitChildCount = split.children.length;
  lastNavRef = nav;
  lastSplitRef = split;
  lastMonitorRef = crtMonitor;
  lastAuxBayRef = currentAuxBay;
  scheduleClearanceCheck(deckTop);

  setRootVarIfChanged('--astra-archive-width', `${archiveWidth}px`);
  setRootVarIfChanged('--astra-deck-top', `${deckTop}px`);
  setRootVarIfChanged('--astra-content-top', `${targetContentTop}px`);
  setRootVarIfChanged('--astra-archive-top', `${archiveTopGap}px`);
  setRootVarIfChanged('--astra-monitor-top', `${monitorTopGap}px`);
  setRootVarIfChanged('--astra-monitor-header', `${monitorHeaderH}px`);

  if (monitorSig !== lastMonitorSig) {
    lastMonitorSig = monitorSig;
    scheduleAuxResizePulse();
  }

  if (auxMatch) {
    setRootVarIfChanged('--astra-aux-top', `${auxTopGap}px`);
    setRootVarIfChanged('--astra-aux-header', `${auxHeaderH}px`);
    document.documentElement.setAttribute('data-astra-has-aux', '1');
    if (auxSig !== lastAuxSig) {
      lastAuxSig = auxSig;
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
