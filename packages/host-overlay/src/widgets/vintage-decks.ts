import { RHINE_INFINITY_SVG, type PhasePreset } from '@ad-astra/design-tokens';
import { findSidebarPluginsSection } from '../dom-adapters/host-adapter';
import { HOST_SELECTORS, queryFirst } from '../dom-adapters/selectors';

const COMMAND_DECK_HOST_ID = 'adastra-command-deck-host';
const UTILITY_POD_HOST_ID = 'adastra-utility-pod-host';
const LOGIN_HUD_HOST_ID = 'adastra-login-hud-host';

export interface VintageDecksCallbacks {
  onCyclePhase: () => void;
  onTogglePolarity?: () => void;
  onToggleEnabled: () => void;
  onKeyClick: () => void;
  onViewSwitch?: (kind: 'chat' | 'subview' | 'settings') => void;
}

interface NativeNavItem {
  el: HTMLElement;
  label: string;
  isActive: boolean;
  iconSvg: SVGElement | null;
  iconImgSrc: string | null;
}

let lastDeckSignature = '';
let lastPodSignature = '';
let lastDeckThemeId = '';
let lastPodThemeId = '';
let lastLoginHudThemeId = '';
let lastLoginHudPhaseText = '';
let lastDeckStreamState = '';
let lastDeckPhaseText = '';
let lastDeckBackState = '';
let lastDeckSshHost = '';
let sshCopyResetTimer = 0;
let subviewEntered = false;
let wasInHostSubview = false;
let lastConvEl: HTMLElement | null = null;
let lastConvLabel = '';
let suppressRailClickUntil = 0;
let commandDeckCleanup: (() => void) | null = null;
let cachedNativeBackBtn: HTMLElement | null = null;
let lastBackBtnScanTs = 0;
let cachedModuleTabs: NativeNavItem[] = [];
let lastModuleExpandTs = 0;

function setClassFlag(el: Element | null, cls: string, active: boolean): void {
  if (!el) return;
  if (active) {
    el.classList.add(cls);
  } else {
    el.classList.remove(cls);
  }
}

function updateRailOverflow(rail: HTMLElement | null, railWrap: HTMLElement | null): void {
  if (!rail) return;
  const maxScroll = Math.max(0, (rail.scrollWidth || 0) - (rail.clientWidth || 0));
  const canScroll = maxScroll > 2;
  const scrollLeft = rail.scrollLeft || 0;
  setClassFlag(rail, 'can-scroll', canScroll);
  setClassFlag(railWrap, 'has-overflow-left', canScroll && scrollLeft > 2);
  setClassFlag(railWrap, 'has-overflow-right', canScroll && scrollLeft < maxScroll - 2);
}

function syncHostMotionAttr(host: HTMLElement): void {
  const motionAttr =
    document.documentElement?.getAttribute('data-astra-motion') === 'off' ? 'off' : 'on';
  if (host.getAttribute('data-motion') !== motionAttr) {
    host.setAttribute('data-motion', motionAttr);
  }
}

function applyDeckThemeVars(host: HTMLElement, preset: PhasePreset): void {
  syncHostMotionAttr(host);
  const p = preset.palette;
  const isDark = preset.polarity === 'dark';
  host.setAttribute('data-polarity', preset.polarity);
  host.style.setProperty('--deck-bg', p.side);
  host.style.setProperty('--deck-elev', p.elev);
  host.style.setProperty('--deck-ink', p.ink);
  host.style.setProperty('--deck-ink2', p.ink2);
  host.style.setProperty('--deck-line', p.sideBorder);
  host.style.setProperty('--deck-line-soft', p.line);
  host.style.setProperty('--deck-chrome', p.chrome);
  host.style.setProperty('--deck-chrome-ink', p.chromeInk);
  host.style.setProperty('--deck-accent', p.accent);
  host.style.setProperty('--deck-ochre', p.ochre);
  host.style.setProperty('--deck-teal', p.teal);
  host.style.setProperty('--deck-led-idle', preset.id === 'stasis' || preset.id === 'cathode' ? p.accent : preset.id === 'monochrome' ? '#161616' : p.teal);
  host.style.setProperty(
    '--deck-ssh-accent',
    preset.id === 'monochrome'
      ? p.chromeInk
      : preset.id === 'cathode'
        ? p.accent
        : preset.id === 'rhine' || preset.id === 'stasis'
          ? p.ochre
          : p.teal
  );
  host.style.setProperty('--deck-specular', isDark ? 'rgba(244, 242, 234, 0.08)' : 'rgba(255, 255, 255, 0.55)');
  host.style.setProperty('--deck-inset-bot', isDark ? 'rgba(0, 0, 0, 0.48)' : 'rgba(22, 24, 28, 0.14)');
  host.style.setProperty(
    '--deck-shadow',
    preset.id === 'rhine'
      ? '4px 4px 0 rgba(30, 28, 26, 0.16)'
      : preset.id === 'stasis'
        ? '0 0 0 1px rgba(235, 118, 38, 0.28), 0 8px 24px rgba(0, 0, 0, 0.54)'
        : preset.id === 'monochrome'
          ? '0 6px 18px rgba(20, 20, 20, 0.09)'
          : preset.id === 'cathode'
            ? '0 0 0 1px rgba(240, 240, 240, 0.18), 0 10px 26px rgba(0, 0, 0, 0.60)'
            : isDark
              ? '0 10px 26px rgba(0, 0, 0, 0.52)'
              : '0 6px 18px rgba(14, 16, 20, 0.09)'
  );
  host.style.setProperty(
    '--deck-stripe',
    preset.id === 'rhine'
      ? 'linear-gradient(90deg, #f5b971 0 25%, #eb8a34 25% 50%, #e0641e 50% 75%, #b53f18 75% 100%)'
      : preset.id === 'stasis'
        ? 'linear-gradient(90deg, #f7bf78 0 25%, #f0953c 25% 50%, #eb7626 50% 75%, #b8421a 75% 100%)'
        : preset.id === 'monochrome'
          ? 'linear-gradient(90deg, #c2c2c2 0 25%, #8a8a8a 25% 50%, #4d4d4d 50% 75%, #161616 75% 100%)'
          : preset.id === 'cathode'
            ? 'linear-gradient(90deg, #474747 0 25%, #787878 25% 50%, #b5b5b5 50% 75%, #ededed 75% 100%)'
            : 'linear-gradient(90deg, #82b5a8 0 25%, #e5b24d 25% 50%, #e6782e 50% 75%, #c6412d 75% 100%)'
  );
  host.style.setProperty(
    '--deck-radius',
    preset.id === 'rhine' ? '6px' : preset.id === 'stasis' ? '4px' : '14px'
  );
  host.style.setProperty(
    '--deck-keycap-radius',
    preset.id === 'rhine' ? '4px' : preset.id === 'stasis' ? '3px' : '9px'
  );
  host.style.setProperty('--deck-keycap-rim', isDark ? 'rgba(244, 242, 234, 0.08)' : 'rgba(255, 255, 255, 0.5)');
  host.style.setProperty('--deck-launch-bg', isDark ? p.elev : p.chrome);
  host.style.setProperty('--deck-launch-border', isDark ? p.line : 'rgba(244, 242, 234, 0.2)');
  host.style.setProperty('--deck-bypass-bg', isDark ? p.elev : p.chrome);
  host.style.setProperty('--deck-bypass-border', isDark ? p.line : 'rgba(244, 242, 234, 0.2)');
  host.style.setProperty('--deck-active-bg', isDark ? p.accentSoft : p.elev);
}

function cleanShortcutLabel(raw: string): string {
  return raw
    .replace(/(Ctrl|Cmd|Alt|Shift)\s*\+\s*[A-Za-z0-9]+/gi, '')
    .replace(/⌘\s*[A-Za-z0-9]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function shouldFilterOutNavItem(el: HTMLElement, rawText: string): boolean {
  if (el.getAttribute('data-testid') === 'new-conversation-button') return true;
  if (el.getAttribute('aria-haspopup') === 'menu') return true;
  const aria = (el.getAttribute('aria-label') || '').trim();
  const combined = `${rawText} ${aria}`.toLowerCase();
  if (
    combined.includes('more options') ||
    combined.includes('plugins options') ||
    combined.includes('options for') ||
    combined.includes('更多选项')
  ) {
    return true;
  }
  return rawText.length === 0;
}

const PLUGINS_GROUP_TITLE_RX = /^(plugins|插件|已安装插件|plugin\s*hub)$/i;

function appendTabCandidates(
  candidates: NodeListOf<Element>,
  items: NativeNavItem[],
  seenLabels: Set<string>,
  skipPluginsHeading: boolean
): void {
  for (let i = 0; i < candidates.length; i += 1) {
    const el = candidates[i];
    if (!(el instanceof HTMLElement)) continue;
    const rawText = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (shouldFilterOutNavItem(el, rawText)) continue;

    const label = cleanShortcutLabel(rawText);
    if (!label || seenLabels.has(label)) continue;
    if (skipPluginsHeading && PLUGINS_GROUP_TITLE_RX.test(label)) continue;
    seenLabels.add(label);

    const img = el.querySelector('img');
    const svg = el.querySelector('svg');
    const imgSrc =
      img instanceof HTMLElement
        ? ((img as { src?: string }).src || img.getAttribute('src') || null)
        : null;
    const isActive =
      el.getAttribute('aria-selected') === 'true' ||
      el.getAttribute('data-selected') === 'true' ||
      el.getAttribute('aria-current') === 'page' ||
      el.classList.contains('bg-sidebar-secondary');

    items.push({
      el,
      label,
      isActive,
      iconSvg: svg instanceof SVGElement ? svg : null,
      iconImgSrc: imgSrc || null,
    });
  }
}

function collectModuleTabs(): NativeNavItem[] {
  const container =
    queryFirst(HOST_SELECTORS.sidebarNavItems) ||
    queryFirst(HOST_SELECTORS.newChatButton)?.parentElement;
  const pluginsSection = findSidebarPluginsSection();

  const collapse = container?.querySelector<HTMLElement>('[data-testid="plugins-nav-collapse-button"]');
  const pluginItems = container?.querySelector('[data-testid="plugin-nav-items"]');
  const ariaLabel = collapse?.getAttribute('aria-label') || '';
  if (
    collapse &&
    (collapse.getAttribute('aria-expanded') === 'false' || /expand|展开/i.test(ariaLabel)) &&
    (!pluginItems || !pluginItems.querySelector('a, button')) &&
    Date.now() - lastModuleExpandTs >= 1500
  ) {
    lastModuleExpandTs = Date.now();
    collapse.click();
  }

  const items: NativeNavItem[] = [];
  const seenLabels = new Set<string>();

  if (container) {
    appendTabCandidates(container.querySelectorAll('a, button'), items, seenLabels, false);
  }
  if (pluginsSection && pluginsSection !== container) {
    appendTabCandidates(
      pluginsSection.querySelectorAll('a, button, [role="button"]'),
      items,
      seenLabels,
      true
    );
  }

  if (items.length > 0) {
    cachedModuleTabs = items.map((item) => ({
      ...item,
      iconSvg: item.iconSvg ? (item.iconSvg.cloneNode(true) as SVGElement) : null,
    }));
    return items;
  }
  if (
    cachedModuleTabs.length > 0 &&
    document.querySelector('[data-astra-shell="workstation"]') &&
    document.querySelector('[data-testid="sidebar-toggle"]')
  ) {
    return cachedModuleTabs.map((item) => ({ ...item, isActive: false }));
  }
  return items;
}

function proxyNativeClick(target: HTMLElement | null, onKeyClick: () => void): void {
  onKeyClick();
  if (!target) return;
  try {
    target.click();
  } catch {
    target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  }
}

function isElementEnabledButton(btn: HTMLElement): boolean {
  if ((btn as HTMLButtonElement).disabled) return false;
  if (btn.getAttribute('aria-disabled') === 'true') return false;
  try {
    const st = window.getComputedStyle(btn);
    if (st.display === 'none' || st.visibility === 'hidden' || st.pointerEvents === 'none') {
      return false;
    }
    if (st.opacity && parseFloat(st.opacity) <= 0.45) {
      return false;
    }
  } catch {
    // Fallback cleanly in minimal DOM environments
  }
  return true;
}

function rememberActiveConversation(): void {
  const activeRow = document.querySelector(
    'div[data-testid="conversation-row-sidebar"][data-selected="true"], div[data-testid="conversation-row-sidebar"].bg-sidebar-secondary, div[data-testid="conversation-row-sidebar"][aria-selected="true"]'
  );
  if (activeRow instanceof HTMLElement) {
    lastConvEl = activeRow;
    const label = (activeRow.textContent || '').replace(/\s+/g, ' ').trim();
    if (label) {
      lastConvLabel = label;
    }
  }
}

function findNativeBackButton(): HTMLElement | null {
  if (cachedNativeBackBtn && cachedNativeBackBtn.isConnected) {
    const rect = cachedNativeBackBtn.getBoundingClientRect();
    if (rect.width > 0 && rect.width <= 64 && rect.top >= 0 && rect.top < 96) {
      if (isElementEnabledButton(cachedNativeBackBtn)) return cachedNativeBackBtn;
    } else {
      cachedNativeBackBtn = null;
    }
  }

  const now = Date.now();
  if (now - lastBackBtnScanTs < 400) {
    return null;
  }
  lastBackBtnScanTs = now;

  const candidates = document.querySelectorAll(
    'button[data-testid*="back"], button[data-testid*="Back"], button[aria-label*="Back"], button[aria-label*="back"], button[aria-label*="返回"], button[title*="Back"], button[title*="back"], button[title*="返回"]'
  );
  for (let i = 0; i < candidates.length; i += 1) {
    const btn = candidates[i];
    if (!(btn instanceof HTMLElement)) continue;
    const rect = btn.getBoundingClientRect();
    if (rect.width <= 0 || rect.width > 64 || rect.top < 0 || rect.top >= 96) continue;
    if (isElementEnabledButton(btn)) {
      cachedNativeBackBtn = btn;
      return btn;
    }
  }

  const sidebarToggle = document.querySelector('[data-testid="sidebar-toggle"]');
  if (sidebarToggle instanceof HTMLElement && sidebarToggle.parentElement) {
    const parentBtns = sidebarToggle.parentElement.querySelectorAll('button');
    let seenToggle = false;
    for (let i = 0; i < parentBtns.length; i += 1) {
      const btn = parentBtns[i];
      if (!(btn instanceof HTMLElement)) continue;
      if (btn === sidebarToggle || btn.contains(sidebarToggle)) {
        seenToggle = true;
        continue;
      }
      if (!seenToggle) continue;
      if (btn.getAttribute('data-testid') === 'sidebar-search-button') continue;
      const rect = btn.getBoundingClientRect();
      if (rect.width > 0 && rect.width <= 44 && rect.top >= 0 && rect.top < 96) {
        if (isElementEnabledButton(btn)) {
          cachedNativeBackBtn = btn;
          return btn;
        }
        break;
      }
    }
  }
  return null;
}

function findConversationReturnTarget(): HTMLElement | null {
  let row: HTMLElement | null = lastConvEl && lastConvEl.isConnected ? lastConvEl : null;

  if (!row && lastConvLabel) {
    const allRows = document.querySelectorAll('div[data-testid="conversation-row-sidebar"]');
    for (let i = 0; i < allRows.length; i += 1) {
      const candidate = allRows[i];
      if (!(candidate instanceof HTMLElement)) continue;
      const txt = (candidate.textContent || '').replace(/\s+/g, ' ').trim();
      if (txt === lastConvLabel) {
        row = candidate;
        break;
      }
    }
  }

  if (!row) {
    const fallbackRow = document.querySelector(
      'div[data-testid="conversation-row-sidebar"][data-selected="true"], div[data-testid="conversation-row-sidebar"].bg-sidebar-secondary, div[data-testid="conversation-row-sidebar"][aria-selected="true"], div[data-testid="conversation-row-sidebar"]'
    );
    if (fallbackRow instanceof HTMLElement) {
      row = fallbackRow;
    }
  }

  if (!row) return null;
  const clickable = row.querySelector('a, button');
  if (clickable instanceof HTMLElement && !clickable.closest('.agy-row-actions')) {
    return clickable;
  }
  return row;
}

function triggerBackNavigation(callbacks: VintageDecksCallbacks): void {
  subviewEntered = false;
  wasInHostSubview = false;
  callbacks.onViewSwitch?.('chat');

  const closeBtns = document.querySelectorAll(
    '[role="dialog"] button[aria-label*="Close"], [role="dialog"] button[aria-label*="close"], [role="dialog"] button[aria-label*="关闭"], [role="dialog"] button[data-testid*="close"]'
  );
  for (let i = 0; i < closeBtns.length; i += 1) {
    const btn = closeBtns[i];
    if (btn instanceof HTMLElement && isElementEnabledButton(btn)) {
      proxyNativeClick(btn, callbacks.onKeyClick);
      return;
    }
  }

  const nativeBack = findNativeBackButton();
  if (nativeBack) {
    proxyNativeClick(nativeBack, callbacks.onKeyClick);
    return;
  }

  const convTarget = findConversationReturnTarget();
  if (convTarget) {
    proxyNativeClick(convTarget, callbacks.onKeyClick);
    return;
  }

  callbacks.onKeyClick();
  try {
    window.history?.back?.();
  } catch {
    // Ignore restricted history back calls
  }
}

/* Module A: Left Rail Launch Pod (Top-Left above Left Archive Drive, z-index: 20) */
function mountLaunchPod(preset: PhasePreset, callbacks: VintageDecksCallbacks): void {
  let host = document.getElementById(UTILITY_POD_HOST_ID);
  let shadow: ShadowRoot;

  if (!host) {
    host = document.createElement('div');
    host.id = UTILITY_POD_HOST_ID;
    host.className = 'notranslate';
    host.style.cssText = [
      'position:fixed',
      'top:var(--astra-deck-top, 70px)',
      'left:10px',
      'width:calc(var(--astra-archive-width, 256px) - 16px)',
      'height:52px',
      'z-index:20',
      'display:block',
      '-webkit-app-region:no-drag',
    ].join(';');

    shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        :host {
          display: block;
          font-family: 'Space Grotesk', 'Archivo', 'Noto Sans SC', 'Microsoft YaHei UI', sans-serif;
          -webkit-app-region: no-drag;
          user-select: none;
        }
        .pod {
          position: relative;
          height: 52px;
          box-sizing: border-box;
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 4px 8px 0;
          border-radius: var(--deck-radius, 14px);
          border: 1.5px solid var(--deck-line, #c6c1b3);
          background: var(--deck-bg, #e6e3d8);
          color: var(--deck-ink, #181a1f);
          box-shadow:
            inset 0 1px 0 var(--deck-specular, rgba(255, 255, 255, 0.55)),
            inset 0 -1px 0 var(--deck-inset-bot, rgba(22, 24, 28, 0.14)),
            var(--deck-shadow, 0 6px 16px rgba(14, 16, 20, 0.09));
          overflow: hidden;
        }
        /* Req 3 Fix: Full-width top 3-color Lone Trail stripe clipped cleanly by .pod overflow */
        .pod::before {
          content: "";
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          height: 3px;
          border-radius: 0;
          background: var(--deck-stripe, linear-gradient(90deg, var(--deck-accent) 0 34%, var(--deck-ochre) 34% 67%, var(--deck-teal) 67% 100%));
        }
        .logo-well {
          position: relative;
          width: 32px;
          height: 32px;
          border-radius: var(--deck-keycap-radius, 9px);
          background: var(--deck-launch-bg, var(--deck-chrome, #16181c));
          color: var(--deck-chrome-ink, #f4f2ea);
          border: 1px solid var(--deck-launch-border, rgba(244, 242, 234, 0.12));
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 4px;
          box-sizing: border-box;
          flex-shrink: 0;
          box-shadow: inset 0 1px 0 var(--deck-keycap-rim, rgba(255, 255, 255, 0.16));
          transition: transform 150ms cubic-bezier(0.34, 1.38, 0.64, 1), box-shadow 150ms ease;
        }
        .logo-well::after {
          content: "";
          position: absolute;
          top: 3px;
          right: 3px;
          width: 4px;
          height: 4px;
          border-radius: 50%;
          background: var(--deck-led-idle, var(--deck-teal, #74b8ae));
          box-shadow: 0 0 5px var(--deck-led-idle, var(--deck-teal, #74b8ae));
          animation: podLed 2.4s ease-in-out infinite alternate;
        }
        .logo-well svg {
          width: 100%;
          height: 100%;
          transition: transform 240ms cubic-bezier(0.34, 1.38, 0.64, 1);
        }
        .pod:hover .logo-well svg {
          transform: scale(1.08);
        }
        @keyframes podLed {
          from { opacity: 0.45; }
          to { opacity: 1; }
        }
        .launch-btn {
          -webkit-app-region: no-drag;
          position: relative;
          flex: 1;
          min-width: 0;
          height: 34px;
          padding: 0 10px;
          border-radius: var(--deck-keycap-radius, 9px);
          border: 1px solid var(--deck-launch-border, rgba(244, 242, 234, 0.2));
          border-bottom: 3px solid var(--deck-accent, #b93a32);
          background: var(--deck-launch-bg, var(--deck-chrome, #16181c));
          color: var(--deck-chrome-ink, #f4f2ea);
          font-family: 'Archivo', 'Noto Sans SC', 'Microsoft YaHei UI', sans-serif;
          font-size: 12px;
          font-weight: 700;
          display: inline-flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
          cursor: pointer;
          overflow: hidden;
          transition: transform 150ms cubic-bezier(0.34, 1.38, 0.64, 1), border-color 150ms ease, box-shadow 150ms ease;
        }
        .launch-btn::after {
          content: "";
          position: absolute;
          inset: 0;
          background: linear-gradient(108deg, transparent 22%, rgba(229, 154, 56, 0.18) 50%, transparent 78%);
          transform: translateX(-120%);
          transition: transform 380ms cubic-bezier(0.16, 1, 0.3, 1);
          pointer-events: none;
        }
        .launch-btn:hover {
          transform: translateY(-1px);
          border-bottom-color: var(--deck-ochre, #e59a38);
        }
        .launch-btn:hover::after {
          transform: translateX(120%);
        }
        .launch-btn:active {
          transform: translateY(1px) scale(0.975);
          border-bottom-width: 1.5px;
          transition-duration: 75ms;
        }
        .launch-btn:focus-visible {
          outline: 2px solid var(--deck-accent, #b93a32);
          outline-offset: 2px;
        }
        :host([data-motion="off"]) .logo-well::after {
          animation: none !important;
        }
        :host([data-motion="off"]) .launch-btn,
        :host([data-motion="off"]) .launch-btn::after,
        :host([data-motion="off"]) .logo-well,
        :host([data-motion="off"]) .logo-well svg {
          transition: none !important;
        }
        @media (prefers-reduced-motion: reduce) {
          .logo-well::after { animation: none !important; }
          .launch-btn, .launch-btn::after, .logo-well, .logo-well svg { transition: none !important; }
        }
        .launch-left {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          white-space: nowrap;
        }
        .plus-badge {
          color: var(--deck-ochre, #e59a38);
          font-family: 'Share Tech Mono', monospace;
          font-size: 14px;
          line-height: 1;
        }
        .kbd-hint {
          font-family: 'Share Tech Mono', 'IBM Plex Mono', monospace;
          font-size: 9.5px;
          padding: 2px 5px;
          border-radius: 5px;
          background: rgba(244, 242, 234, 0.12);
          color: rgba(244, 242, 234, 0.76);
          letter-spacing: 0.04em;
        }
      </style>
      <div class="pod">
        <div class="logo-well" title="Rhine Lab // Ad Astra">${RHINE_INFINITY_SVG}</div>
        <button type="button" class="launch-btn" id="pod-new-chat-btn" title="新建对话 (Ctrl+N)">
          <span class="launch-left">
            <span class="plus-badge">+</span>
            <span>新建对话</span>
          </span>
          <span class="kbd-hint">Ctrl+N</span>
        </button>
      </div>
    `;

    shadow.getElementById('pod-new-chat-btn')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const target = queryFirst(HOST_SELECTORS.newChatButton);
      callbacks.onViewSwitch?.('chat');
      proxyNativeClick(target, callbacks.onKeyClick);
    });

    document.body.appendChild(host);
    lastPodSignature = '';
    lastPodThemeId = '';
  }

  syncHostMotionAttr(host);
  if (lastPodThemeId !== preset.id) {
    lastPodThemeId = preset.id;
    applyDeckThemeVars(host, preset);
  }
  const sig = preset.id;
  if (sig === lastPodSignature) return;
  lastPodSignature = sig;
}

/* Module B: Center Top Codex Command Strip (Above Main Stream, z-index: 20) */
function mountCommandDeck(
  streaming: boolean,
  preset: PhasePreset,
  callbacks: VintageDecksCallbacks,
  sshHost: string | null = null
): void {
  let host = document.getElementById(COMMAND_DECK_HOST_ID);
  let shadow: ShadowRoot;

  if (!host) {
    host = document.createElement('div');
    host.id = COMMAND_DECK_HOST_ID;
    host.className = 'notranslate';
    host.style.cssText = [
      'position:fixed !important',
      'top:var(--astra-deck-top, 70px) !important',
      'margin:0 !important',
      'left:calc(var(--astra-archive-width, 256px) + 12px)',
      'right:12px',
      'height:52px',
      'z-index:20',
      'display:block',
      '-webkit-app-region:no-drag',
    ].join(';');

    shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        :host {
          display: block;
          font-family: 'Space Grotesk', 'Archivo', 'Noto Sans SC', 'Microsoft YaHei UI', sans-serif;
          -webkit-app-region: no-drag;
          user-select: none;
        }
        .deck {
          position: relative;
          height: 52px;
          box-sizing: border-box;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 4px 10px 0;
          border-radius: var(--deck-radius, 14px);
          border: 1.5px solid var(--deck-line, #c6c1b3);
          background: var(--deck-bg, #e6e3d8);
          color: var(--deck-ink, #181a1f);
          box-shadow:
            inset 0 1px 0 var(--deck-specular, rgba(255, 255, 255, 0.55)),
            inset 0 -1px 0 var(--deck-inset-bot, rgba(22, 24, 28, 0.14)),
            var(--deck-shadow, 0 6px 18px rgba(14, 16, 20, 0.09));
          overflow: hidden;
        }
        /* Req 3 Fix: Full-width top 3-color Lone Trail stripe clipped cleanly by .deck overflow */
        .deck::before {
          content: "";
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          height: 3px;
          border-radius: 0;
          background: var(--deck-stripe, linear-gradient(90deg, var(--deck-accent) 0 34%, var(--deck-ochre) 34% 67%, var(--deck-teal) 67% 100%));
        }
        .deck::after {
          content: "";
          position: absolute;
          left: 10px;
          right: 10px;
          bottom: 2px;
          height: 1px;
          background: linear-gradient(90deg, transparent 0%, var(--deck-line, #c6c1b3) 20%, transparent 50%, var(--deck-line, #c6c1b3) 80%, transparent 100%);
          opacity: 0.42;
          pointer-events: none;
        }
        .keycap-rail-wrap {
          flex: 1;
          min-width: 0;
          position: relative;
          display: flex;
          align-items: center;
          overflow: hidden;
        }
        .rail-fade {
          position: absolute;
          top: 0;
          bottom: 0;
          width: 24px;
          pointer-events: none;
          opacity: 0;
          transition: opacity 150ms ease;
          z-index: 2;
        }
        .rail-fade-left {
          left: 0;
          background: linear-gradient(90deg, var(--deck-bg) 0%, var(--deck-bg) 30%, transparent 100%);
        }
        .rail-fade-right {
          right: 0;
          background: linear-gradient(270deg, var(--deck-bg) 0%, var(--deck-bg) 30%, transparent 100%);
        }
        .keycap-rail-wrap.has-overflow-left .rail-fade-left,
        .keycap-rail-wrap.has-overflow-right .rail-fade-right {
          opacity: 1;
        }
        .keycap-rail {
          flex: 1;
          min-width: 0;
          display: flex;
          align-items: center;
          gap: 7px;
          overflow-x: auto;
          overflow-y: hidden;
          scrollbar-width: none;
          padding: 2px 2px;
          touch-action: pan-x;
          -webkit-user-drag: none;
        }
        .keycap-rail::-webkit-scrollbar { display: none; }
        .keycap-rail.can-scroll {
          cursor: grab;
        }
        .keycap-rail.dragging {
          cursor: grabbing !important;
          user-select: none;
          -webkit-user-select: none;
          scroll-behavior: auto;
        }
        .keycap-rail.dragging .keycap {
          cursor: grabbing !important;
        }
        .keycap {
          -webkit-app-region: no-drag;
          position: relative;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          height: 33px;
          padding: 0 12px;
          border-radius: var(--deck-keycap-radius, 9px);
          border: 1px solid var(--deck-line-soft, #d1cdc0);
          border-bottom: 2.5px solid var(--deck-line, #c6c1b3);
          background: var(--deck-elev, #faf9f3);
          color: var(--deck-ink, #181a1f);
          font-family: 'Archivo', 'Noto Sans SC', 'Microsoft YaHei UI', sans-serif;
          font-size: 12px;
          font-weight: 600;
          white-space: nowrap;
          flex-shrink: 0;
          cursor: pointer;
          overflow: hidden;
          box-shadow: inset 0 1px 0 var(--deck-keycap-rim, rgba(255, 255, 255, 0.5));
          transition: transform 150ms cubic-bezier(0.34, 1.38, 0.64, 1), border-color 140ms ease, box-shadow 140ms ease, background-color 140ms ease;
        }
        .keycap::after {
          content: "";
          position: absolute;
          inset: 0;
          background: linear-gradient(108deg, transparent 20%, rgba(229, 154, 56, 0.16) 50%, transparent 80%);
          transform: translateX(-120%);
          transition: transform 360ms cubic-bezier(0.16, 1, 0.3, 1);
          pointer-events: none;
        }
        .keycap:hover {
          transform: translateY(-1px);
          border-color: var(--deck-accent);
          border-bottom-color: var(--deck-accent);
        }
        .keycap:hover::after {
          transform: translateX(120%);
        }
        .keycap:active {
          transform: translateY(1px) scale(0.975);
          border-bottom-width: 1px;
          transition-duration: 75ms;
        }
        .keycap:focus-visible,
        .deck-back-btn:focus-visible,
        .util-btn:focus-visible {
          outline: 2px solid var(--deck-accent, #b93a32);
          outline-offset: 2px;
        }
        .keycap.active {
          background: var(--deck-active-bg, var(--deck-elev, #faf9f3));
          border-color: var(--deck-led-idle, var(--deck-teal, #74b8ae));
          border-bottom-color: var(--deck-led-idle, var(--deck-teal, #74b8ae));
          box-shadow: 0 0 0 2px rgba(116, 184, 174, 0.24);
        }
        .fn-code {
          font-family: 'Share Tech Mono', 'IBM Plex Mono', monospace;
          font-size: 9.5px;
          opacity: 0.65;
          letter-spacing: 0.04em;
        }
        .key-icon {
          width: 14px;
          height: 14px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .key-icon svg, .key-icon img {
          width: 14px;
          height: 14px;
          border-radius: 3px;
          object-fit: cover;
        }
        .deck-back-wrap {
          display: inline-flex;
          align-items: center;
          padding-right: 10px;
          margin-right: 2px;
          border-right: 1px dashed var(--deck-line, #c6c1b3);
          flex-shrink: 0;
        }
        .deck-ssh-wrap {
          display: inline-flex;
          align-items: center;
          padding-right: 10px;
          margin-right: 2px;
          border-right: 1px dashed var(--deck-line, #c6c1b3);
          flex-shrink: 0;
        }
        .deck-ssh-wrap[hidden] {
          display: none;
        }
        .deck-ssh-badge {
          -webkit-app-region: no-drag;
          height: 33px;
          max-width: 220px;
          padding: 0 10px;
          border-radius: var(--deck-keycap-radius, 9px);
          border: 1px solid var(--deck-launch-border, rgba(244, 242, 234, 0.2));
          border-bottom: 2.5px solid var(--deck-ssh-accent, var(--deck-teal, #74b8ae));
          background: var(--deck-launch-bg, var(--deck-chrome, #16181c));
          color: var(--deck-chrome-ink, #f4f2ea);
          font-family: var(--astra-font-display, 'Saira Variable', 'Tektur Variable', 'Noto Sans SC', 'Microsoft YaHei UI', sans-serif);
          font-size: 12px;
          font-weight: 700;
          letter-spacing: 0.05em;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          cursor: pointer;
          white-space: nowrap;
          overflow: hidden;
          box-sizing: border-box;
          box-shadow: inset 0 1px 0 var(--deck-keycap-rim, rgba(255, 255, 255, 0.14));
          transition: transform 150ms cubic-bezier(0.34, 1.38, 0.64, 1), border-color 140ms ease, box-shadow 140ms ease;
        }
        .deck-ssh-badge:hover {
          transform: translateY(-1px);
          border-color: var(--deck-ssh-accent, var(--deck-teal, #74b8ae));
          box-shadow: 0 0 0 2px color-mix(in srgb, var(--deck-ssh-accent, #74b8ae) 24%, transparent);
        }
        .deck-ssh-badge:active {
          transform: translateY(1px) scale(0.975);
          border-bottom-width: 1px;
          transition-duration: 75ms;
        }
        .deck-ssh-badge:focus-visible {
          outline: 2px solid var(--deck-accent, #b93a32);
          outline-offset: 2px;
        }
        .deck-ssh-badge.copied .ssh-tag {
          color: var(--deck-ochre, #e59a38);
        }
        .ssh-dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: var(--deck-ssh-accent, var(--deck-teal, #74b8ae));
          box-shadow: 0 0 6px var(--deck-ssh-accent, var(--deck-teal, #74b8ae));
          flex-shrink: 0;
        }
        .ssh-tag {
          font-family: var(--astra-font-stamp, 'AstraHUD-Telemetry', 'JetBrains Mono Variable', monospace);
          font-size: 9.5px;
          font-weight: 600;
          letter-spacing: 0.12em;
          color: var(--deck-ssh-accent, var(--deck-teal, #74b8ae));
          padding-right: 6px;
          border-right: 1px solid color-mix(in srgb, var(--deck-ssh-accent, #74b8ae) 36%, transparent);
          flex-shrink: 0;
        }
        .ssh-host {
          font-family: var(--astra-font-display, 'Saira Variable', 'Tektur Variable', 'Noto Sans SC', 'Microsoft YaHei UI', sans-serif);
          font-size: 12px;
          font-weight: 700;
          letter-spacing: 0.04em;
          min-width: 0;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .deck-back-btn {
          -webkit-app-region: no-drag;
          height: 33px;
          padding: 0 11px;
          border-radius: var(--deck-keycap-radius, 9px);
          border: 1px solid var(--deck-line-soft, #d1cdc0);
          border-bottom: 2.5px solid var(--deck-line, #c6c1b3);
          background: var(--deck-elev, #faf9f3);
          color: var(--deck-ink, #181a1f);
          font-family: inherit;
          font-size: 11.5px;
          font-weight: 700;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          cursor: pointer;
          white-space: nowrap;
          transition: transform 150ms cubic-bezier(0.34, 1.38, 0.64, 1), border-color 140ms ease, opacity 140ms ease, box-shadow 140ms ease;
        }
        .deck-back-btn.standby {
          opacity: 0.72;
        }
        .deck-back-btn.ready {
          opacity: 0.96;
          border-bottom-color: var(--deck-teal, #74b8ae);
        }
        .deck-back-btn.active {
          opacity: 1;
          border-color: var(--deck-accent, #b93a32);
          border-bottom-color: var(--deck-accent, #b93a32);
          background: var(--deck-active-bg, var(--deck-elev, #faf9f3));
          box-shadow: 0 0 0 2px rgba(185, 58, 50, 0.16);
        }
        .deck-back-btn:hover {
          opacity: 1;
          transform: translateY(-1px);
          border-color: var(--deck-accent, #b93a32);
          border-bottom-color: var(--deck-accent, #b93a32);
        }
        .deck-back-btn:active {
          transform: translateY(1px) scale(0.975);
          border-bottom-width: 1px;
          transition-duration: 75ms;
        }
        .deck-back-btn svg {
          width: 13px;
          height: 13px;
          flex-shrink: 0;
          transition: transform 150ms cubic-bezier(0.34, 1.38, 0.64, 1);
        }
        .deck-back-btn:hover svg {
          transform: translateX(-2px);
        }
        .utility-cluster {
          display: flex;
          align-items: center;
          gap: 6px;
          padding-left: 10px;
          border-left: 1px dashed var(--deck-line, #c6c1b3);
          flex-shrink: 0;
        }
        .util-btn {
          -webkit-app-region: no-drag;
          height: 33px;
          border-radius: var(--deck-keycap-radius, 9px);
          border: 1px solid var(--deck-line-soft, #d1cdc0);
          border-bottom: 2.5px solid var(--deck-line, #c6c1b3);
          background: var(--deck-elev, #faf9f3);
          color: var(--deck-ink, #181a1f);
          font-family: inherit;
          font-size: 11.5px;
          font-weight: 700;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 0 10px;
          cursor: pointer;
          white-space: nowrap;
          transition: transform 150ms cubic-bezier(0.34, 1.38, 0.64, 1), border-color 140ms ease, box-shadow 140ms ease;
        }
        .util-btn:hover {
          transform: translateY(-1px);
          border-color: var(--deck-accent);
          border-bottom-color: var(--deck-accent);
        }
        .util-btn:active {
          transform: translateY(1px) scale(0.975);
          border-bottom-width: 1px;
          transition-duration: 75ms;
        }
        .util-btn.phase {
          border-bottom-color: var(--deck-ochre, #e59a38);
        }
        .util-btn.polarity {
          border-bottom-color: var(--deck-accent, #b93a32);
          font-family: 'IBM Plex Mono', 'Noto Sans SC', monospace;
          font-size: 11px;
        }
        .util-btn.settings {
          border-bottom-color: var(--deck-teal, #74b8ae);
        }
        .util-btn.bypass {
          background: var(--deck-bypass-bg, var(--deck-chrome, #16181c));
          color: var(--deck-chrome-ink, #f4f2ea);
          border-color: var(--deck-bypass-border, rgba(244, 242, 234, 0.2));
          border-bottom-color: var(--deck-accent);
          font-family: 'Share Tech Mono', 'IBM Plex Mono', monospace;
          font-size: 10px;
        }
        .stream-led {
          position: relative;
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: var(--deck-led-idle, var(--deck-teal, #74b8ae));
          box-shadow: 0 0 6px var(--deck-led-idle, var(--deck-teal, #74b8ae));
          flex-shrink: 0;
        }
        .stream-led::after {
          content: "";
          position: absolute;
          inset: -4px;
          border-radius: 50%;
          border: 1px solid var(--deck-led-idle, var(--deck-teal, #74b8ae));
          opacity: 0.4;
          animation: deckHalo 2.6s ease-out infinite;
        }
        .stream-led.busy {
          background: var(--deck-ochre, #e59a38);
          box-shadow: 0 0 8px var(--deck-ochre, #e59a38);
          animation: deckPulse 0.85s ease-in-out infinite alternate;
        }
        .stream-led.busy::after {
          border-color: var(--deck-ochre, #e59a38);
          animation-duration: 1.05s;
        }
        @keyframes deckPulse {
          from { opacity: 0.45; transform: scale(0.9); }
          to { opacity: 1; transform: scale(1.2); }
        }
        @keyframes deckHalo {
          0% { transform: scale(0.75); opacity: 0.72; }
          100% { transform: scale(1.85); opacity: 0; }
        }
        :host([data-motion="off"]) .stream-led,
        :host([data-motion="off"]) .stream-led::after {
          animation: none !important;
        }
        :host([data-motion="off"]) .keycap,
        :host([data-motion="off"]) .keycap::after,
        :host([data-motion="off"]) .deck-back-btn,
        :host([data-motion="off"]) .deck-back-btn svg,
        :host([data-motion="off"]) .deck-ssh-badge,
        :host([data-motion="off"]) .util-btn {
          transition: none !important;
        }
        @media (prefers-reduced-motion: reduce) {
          .stream-led, .stream-led::after { animation: none !important; }
          .keycap, .keycap::after, .deck-back-btn, .deck-back-btn svg, .deck-ssh-badge, .util-btn { transition: none !important; }
        }
      </style>
      <div class="deck">
        <div class="deck-back-wrap">
          <button type="button" class="deck-back-btn standby" id="deck-back-btn" title="返回上一界面 / 对话">
            <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M10.5 3.5L6 8L10.5 12.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
              <path d="M6.5 8H13.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
            </svg>
            <span>返回</span>
          </button>
        </div>
        <div class="deck-ssh-wrap" id="deck-ssh-wrap" hidden>
          <button type="button" class="deck-ssh-badge" id="deck-ssh-badge" title="点击复制当前 SSH 主机名">
            <span class="ssh-dot" aria-hidden="true"></span>
            <span class="ssh-tag" id="deck-ssh-tag">SSH</span>
            <span class="ssh-host" id="deck-ssh-host"></span>
          </button>
        </div>
        <div class="keycap-rail-wrap" id="keycap-rail-wrap">
          <div class="rail-fade rail-fade-left" aria-hidden="true"></div>
          <div class="keycap-rail" id="keycap-rail"></div>
          <div class="rail-fade rail-fade-right" aria-hidden="true"></div>
        </div>
        <div class="utility-cluster">
          <div class="stream-led" id="stream-led" title="Telemetry Link"></div>
          <button type="button" class="util-btn phase" id="deck-phase-btn" title="切换孤星阶段 (Alt+Shift+P)">
            <span id="deck-phase-label">月牙白</span>
          </button>
          <button type="button" class="util-btn polarity" id="deck-polarity-btn" title="一键切换深浅模式 (Alt+Shift+T)">
            <span id="deck-polarity-label">☾ 深色</span>
          </button>
          <button type="button" class="util-btn settings" id="deck-settings-btn" title="打开 Antigravity 设置">
            <span>⚙ 设置</span>
          </button>
          <button type="button" class="util-btn bypass" id="deck-bypass-btn" title="一键还原原版视图 (Alt+Shift+A)">
            <span>BYPASS</span>
          </button>
        </div>
      </div>
    `;

    shadow.getElementById('deck-back-btn')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      triggerBackNavigation(callbacks);
    });
    shadow.getElementById('deck-ssh-badge')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      callbacks.onKeyClick();
      const hostValue = lastDeckSshHost;
      if (!hostValue) return;
      try {
        void navigator.clipboard?.writeText?.(hostValue)?.catch?.(() => {});
      } catch {
        // Ignore clipboard denial in restricted contexts
      }
      const badgeEl = shadow.getElementById('deck-ssh-badge');
      const tagEl = shadow.getElementById('deck-ssh-tag');
      if (badgeEl) badgeEl.classList.add('copied');
      if (tagEl) tagEl.textContent = 'COPIED';
      if (sshCopyResetTimer) {
        window.clearTimeout(sshCopyResetTimer);
      }
      sshCopyResetTimer = window.setTimeout(() => {
        sshCopyResetTimer = 0;
        const liveHost = document.getElementById(COMMAND_DECK_HOST_ID)?.shadowRoot;
        liveHost?.getElementById('deck-ssh-badge')?.classList.remove('copied');
        const liveTag = liveHost?.getElementById('deck-ssh-tag');
        if (liveTag) liveTag.textContent = 'SSH';
      }, 1400);
    });
    shadow.getElementById('deck-phase-btn')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      callbacks.onCyclePhase();
    });
    shadow.getElementById('deck-polarity-btn')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (callbacks.onTogglePolarity) {
        callbacks.onTogglePolarity();
      } else {
        callbacks.onCyclePhase();
      }
    });
    shadow.getElementById('deck-settings-btn')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      rememberActiveConversation();
      subviewEntered = true;
      const target = queryFirst(HOST_SELECTORS.settingsButton);
      callbacks.onViewSwitch?.('settings');
      proxyNativeClick(target, callbacks.onKeyClick);
    });
    shadow.getElementById('deck-bypass-btn')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      callbacks.onToggleEnabled();
    });

    const railEl = shadow.getElementById('keycap-rail');
    const railWrapEl = shadow.getElementById('keycap-rail-wrap');
    if (railEl) {
      commandDeckCleanup?.();
      commandDeckCleanup = null;

      let isDragging = false;
      let didDrag = false;
      let startX = 0;
      let startScrollLeft = 0;
      let touchDragging = false;
      let touchDidDrag = false;
      let touchStartX = 0;
      let touchStartScrollLeft = 0;

      const onMouseDown = (e: MouseEvent) => {
        if (typeof e.button === 'number' && e.button !== 0) return;
        isDragging = true;
        didDrag = false;
        startX = e.clientX || 0;
        startScrollLeft = railEl.scrollLeft || 0;
      };

      const onMouseMove = (e: MouseEvent) => {
        if (!isDragging) return;
        const dx = (e.clientX || 0) - startX;
        if (!didDrag && Math.abs(dx) > 5) {
          didDrag = true;
          railEl.classList.add('dragging');
        }
        if (didDrag) {
          e.preventDefault?.();
          const maxScroll = Math.max(0, (railEl.scrollWidth || 0) - (railEl.clientWidth || 0));
          const nextLeft = startScrollLeft - dx;
          railEl.scrollLeft = maxScroll > 0 ? Math.max(0, Math.min(maxScroll, nextLeft)) : Math.max(0, nextLeft);
          updateRailOverflow(railEl, railWrapEl);
        }
      };

      const onMouseUp = () => {
        if (!isDragging) return;
        isDragging = false;
        railEl.classList.remove('dragging');
        if (didDrag) {
          suppressRailClickUntil = Date.now() + 200;
          didDrag = false;
        }
      };

      const onDragStart = (e: Event) => {
        e.preventDefault?.();
      };

      const onTouchStart = (e: TouchEvent) => {
        const t = e.touches?.[0];
        if (!t) return;
        touchDragging = true;
        touchDidDrag = false;
        touchStartX = t.clientX || 0;
        touchStartScrollLeft = railEl.scrollLeft || 0;
      };

      const onTouchMove = (e: TouchEvent) => {
        if (!touchDragging) return;
        const t = e.touches?.[0];
        if (!t) return;
        const dx = (t.clientX || 0) - touchStartX;
        if (!touchDidDrag && Math.abs(dx) > 5) {
          touchDidDrag = true;
          railEl.classList.add('dragging');
        }
        if (touchDidDrag) {
          const maxScroll = Math.max(0, (railEl.scrollWidth || 0) - (railEl.clientWidth || 0));
          const nextLeft = touchStartScrollLeft - dx;
          railEl.scrollLeft = maxScroll > 0 ? Math.max(0, Math.min(maxScroll, nextLeft)) : Math.max(0, nextLeft);
          updateRailOverflow(railEl, railWrapEl);
        }
      };

      const onTouchEnd = () => {
        if (!touchDragging) return;
        touchDragging = false;
        railEl.classList.remove('dragging');
        if (touchDidDrag) {
          suppressRailClickUntil = Date.now() + 200;
          touchDidDrag = false;
        }
      };

      const onWheel = (e: WheelEvent) => {
        const maxScroll = Math.max(0, (railEl.scrollWidth || 0) - (railEl.clientWidth || 0));
        if (maxScroll <= 1) return;
        const dx = e.deltaX || 0;
        const dy = e.deltaY || 0;
        const delta = Math.abs(dx) > Math.abs(dy) ? dx : dy;
        if (delta !== 0) {
          e.preventDefault?.();
          railEl.scrollLeft = Math.max(0, Math.min(maxScroll, (railEl.scrollLeft || 0) + delta));
          updateRailOverflow(railEl, railWrapEl);
        }
      };

      const onSyncOverflow = () => {
        updateRailOverflow(railEl, railWrapEl);
      };

      railEl.addEventListener('mousedown', onMouseDown);
      railEl.addEventListener('dragstart', onDragStart);
      railEl.addEventListener('touchstart', onTouchStart, { passive: true });
      railEl.addEventListener('touchmove', onTouchMove, { passive: true });
      railEl.addEventListener('touchend', onTouchEnd);
      railEl.addEventListener('touchcancel', onTouchEnd);
      railEl.addEventListener('wheel', onWheel, { passive: false });
      railEl.addEventListener('scroll', onSyncOverflow, { passive: true });

      window.addEventListener?.('mousemove', onMouseMove);
      window.addEventListener?.('mouseup', onMouseUp);
      window.addEventListener?.('blur', onMouseUp);
      window.addEventListener?.('resize', onSyncOverflow);

      const resizeObs =
        typeof ResizeObserver !== 'undefined'
          ? new ResizeObserver(() => updateRailOverflow(railEl, railWrapEl))
          : null;
      resizeObs?.observe(railEl);

      commandDeckCleanup = () => {
        window.removeEventListener?.('mousemove', onMouseMove);
        window.removeEventListener?.('mouseup', onMouseUp);
        window.removeEventListener?.('blur', onMouseUp);
        window.removeEventListener?.('resize', onSyncOverflow);
        resizeObs?.disconnect();
      };
    }

    document.body.appendChild(host);
    lastDeckSignature = '';
    lastDeckThemeId = '';
    lastDeckStreamState = '';
    lastDeckPhaseText = '';
    lastDeckBackState = '';
    lastDeckSshHost = '';
  } else {
    shadow = host.shadowRoot!;
  }

  syncHostMotionAttr(host);
  if (lastDeckThemeId !== preset.id) {
    lastDeckThemeId = preset.id;
    applyDeckThemeVars(host, preset);
  }

  const normalizedSshHost = typeof sshHost === 'string' && sshHost.trim() ? sshHost.trim() : '';
  if (normalizedSshHost !== lastDeckSshHost) {
    lastDeckSshHost = normalizedSshHost;
    const sshWrap = shadow.getElementById('deck-ssh-wrap') as HTMLElement | null;
    const sshBadge = shadow.getElementById('deck-ssh-badge') as HTMLElement | null;
    const sshTagEl = shadow.getElementById('deck-ssh-tag');
    const sshHostEl = shadow.getElementById('deck-ssh-host');
    if (sshCopyResetTimer) {
      window.clearTimeout(sshCopyResetTimer);
      sshCopyResetTimer = 0;
    }
    if (sshBadge) {
      sshBadge.classList.remove('copied');
      sshBadge.title = normalizedSshHost
        ? `当前 SSH 远程主机：${normalizedSshHost}（点击复制）`
        : '点击复制当前 SSH 主机名';
    }
    if (sshTagEl) sshTagEl.textContent = 'SSH';
    if (sshHostEl) sshHostEl.textContent = normalizedSshHost;
    if (sshWrap) sshWrap.hidden = !normalizedSshHost;
  }

  const nextStreamClass = streaming ? 'stream-led busy' : 'stream-led';
  if (nextStreamClass !== lastDeckStreamState) {
    lastDeckStreamState = nextStreamClass;
    const ledEl = shadow.getElementById('stream-led');
    if (ledEl) ledEl.className = nextStreamClass;
  }

  const nextPhaseText = `${preset.code.split(' ')[0]} · ${preset.short}`;
  if (nextPhaseText !== lastDeckPhaseText) {
    lastDeckPhaseText = nextPhaseText;
    const phaseLabel = shadow.getElementById('deck-phase-label');
    if (phaseLabel) phaseLabel.textContent = nextPhaseText;
    const polarityLabel = shadow.getElementById('deck-polarity-label');
    if (polarityLabel) {
      polarityLabel.textContent = preset.polarity === 'dark' ? '☀ 浅色' : '☾ 深色';
    }
  }

  const items = collectModuleTabs();
  rememberActiveConversation();

  const hasComposer = Boolean(document.querySelector('.surface-composer'));
  const hasActiveModule = items.some((x) => x.isActive);
  const hostInSubview = hasActiveModule || !hasComposer;
  if (wasInHostSubview && !hostInSubview) {
    subviewEntered = false;
  }
  wasInHostSubview = hostInSubview;
  const inSubview = subviewEntered || hostInSubview;
  const hasNativeBack = Boolean(findNativeBackButton());
  const nextBackState = inSubview ? 'active' : hasNativeBack ? 'ready' : 'standby';
  if (nextBackState !== lastDeckBackState) {
    lastDeckBackState = nextBackState;
    const backBtn = shadow.getElementById('deck-back-btn');
    if (backBtn) {
      backBtn.className = `deck-back-btn ${nextBackState}`;
    }
  }

  const rail = shadow.getElementById('keycap-rail');
  const railWrap = shadow.getElementById('keycap-rail-wrap');
  const sig = `${preset.id}:${items.map((x) => `${x.isActive ? '1' : '0'}:${x.label}`).join('|')}`;
  if (sig === lastDeckSignature) {
    return;
  }
  lastDeckSignature = sig;

  if (!rail) return;
  const prevScrollLeft = rail.scrollLeft || 0;
  rail.textContent = '';

  items.forEach((item, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'keycap' + (item.isActive ? ' active' : '');
    btn.title = item.label;
    btn.setAttribute('draggable', 'false');

    const fnSpan = document.createElement('span');
    fnSpan.className = 'fn-code';
    fnSpan.textContent = `F${idx + 1}`;
    btn.appendChild(fnSpan);

    const iconWrap = document.createElement('span');
    iconWrap.className = 'key-icon';
    if (item.iconImgSrc) {
      const img = document.createElement('img');
      img.src = item.iconImgSrc;
      img.alt = '';
      iconWrap.appendChild(img);
      btn.appendChild(iconWrap);
    } else if (item.iconSvg) {
      const cloned = item.iconSvg.cloneNode(true) as SVGElement;
      cloned.removeAttribute('class');
      iconWrap.appendChild(cloned);
      btn.appendChild(iconWrap);
    }

    const txtSpan = document.createElement('span');
    txtSpan.textContent = item.label;
    btn.appendChild(txtSpan);

    btn.addEventListener('click', (e) => {
      if (Date.now() < suppressRailClickUntil) {
        e?.preventDefault?.();
        e?.stopPropagation?.();
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      rememberActiveConversation();
      subviewEntered = true;
      let liveTarget: HTMLElement | null = item.el;
      if (!liveTarget.isConnected) {
        const refreshed = collectModuleTabs().find((entry) => entry.label === item.label);
        liveTarget = refreshed ? refreshed.el : null;
        if (!liveTarget) {
          const sidebarToggle = document.querySelector<HTMLElement>('[data-testid="sidebar-toggle"]');
          if (sidebarToggle) {
            sidebarToggle.click();
            const retry = () => {
              const target = collectModuleTabs().find((entry) => entry.label === item.label)?.el || null;
              proxyNativeClick(target, callbacks.onKeyClick);
            };
            if (typeof requestAnimationFrame === 'function') requestAnimationFrame(retry);
            else window.setTimeout(retry, 60);
            callbacks.onViewSwitch?.('subview');
            return;
          }
        }
      }
      callbacks.onViewSwitch?.('subview');
      proxyNativeClick(liveTarget, callbacks.onKeyClick);
    });

    rail.appendChild(btn);
  });

  rail.scrollLeft = prevScrollLeft;
  updateRailOverflow(rail, railWrap);
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => updateRailOverflow(rail, railWrap));
  }
}

export function syncLoginHud(
  enabled: boolean,
  preset: PhasePreset,
  callbacks: Pick<VintageDecksCallbacks, 'onCyclePhase' | 'onTogglePolarity' | 'onToggleEnabled'>
): void {
  const isLoginView = document.documentElement.getAttribute('data-astra-view') === 'login';
  if (!enabled || !isLoginView || !document.body) {
    document.getElementById(LOGIN_HUD_HOST_ID)?.remove();
    lastLoginHudThemeId = '';
    lastLoginHudPhaseText = '';
    return;
  }

  let host = document.getElementById(LOGIN_HUD_HOST_ID);
  let shadow: ShadowRoot;

  if (!host) {
    host = document.createElement('div');
    host.id = LOGIN_HUD_HOST_ID;
    host.className = 'notranslate';
    host.style.cssText = [
      'position:fixed',
      'top:14px',
      'left:16px',
      'z-index:25',
      'display:block',
      '-webkit-app-region:no-drag',
    ].join(';');

    shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        :host {
          display: block;
          font-family: 'Space Grotesk', 'Archivo', 'Noto Sans SC', 'Microsoft YaHei UI', sans-serif;
          -webkit-app-region: no-drag;
          user-select: none;
        }
        .login-hud {
          position: relative;
          height: 44px;
          box-sizing: border-box;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 4px 10px 0;
          border-radius: var(--deck-radius, 12px);
          border: 1.5px solid var(--deck-line, #c6c1b3);
          background: var(--deck-bg, #e6e3d8);
          color: var(--deck-ink, #181a1f);
          box-shadow:
            inset 0 1px 0 var(--deck-specular, rgba(255, 255, 255, 0.55)),
            inset 0 -1px 0 var(--deck-inset-bot, rgba(22, 24, 28, 0.14)),
            var(--deck-shadow, 0 6px 18px rgba(14, 16, 20, 0.09));
          overflow: hidden;
        }
        .login-hud::before {
          content: "";
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          height: 3px;
          background: var(--deck-stripe, linear-gradient(90deg, var(--deck-accent) 0 34%, var(--deck-ochre) 34% 67%, var(--deck-teal) 67% 100%));
        }
        .crest {
          width: 24px;
          height: 24px;
          border-radius: var(--deck-keycap-radius, 7px);
          background: var(--deck-launch-bg, var(--deck-chrome, #16181c));
          color: var(--deck-chrome-ink, #f4f2ea);
          border: 1px solid var(--deck-launch-border, rgba(244, 242, 234, 0.16));
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 3px;
          box-sizing: border-box;
        }
        .crest svg {
          width: 100%;
          height: 100%;
        }
        .hud-btn {
          -webkit-app-region: no-drag;
          height: 29px;
          padding: 0 9px;
          border-radius: var(--deck-keycap-radius, 8px);
          border: 1px solid var(--deck-line-soft, #d1cdc0);
          border-bottom: 2px solid var(--deck-line, #c6c1b3);
          background: var(--deck-elev, #faf9f3);
          color: var(--deck-ink, #181a1f);
          font-family: inherit;
          font-size: 11px;
          font-weight: 700;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          cursor: pointer;
          white-space: nowrap;
          transition: transform 150ms cubic-bezier(0.34, 1.38, 0.64, 1), border-color 140ms ease, background-color 140ms ease;
        }
        .hud-btn:hover {
          transform: translateY(-1px);
          border-color: var(--deck-accent);
          border-bottom-color: var(--deck-accent);
        }
        .hud-btn:active {
          transform: translateY(1px) scale(0.975);
          border-bottom-width: 1px;
          transition-duration: 75ms;
        }
        .hud-btn:focus-visible {
          outline: 2px solid var(--deck-accent, #b93a32);
          outline-offset: 2px;
        }
        :host([data-motion="off"]) .hud-btn {
          transition: none !important;
        }
        @media (prefers-reduced-motion: reduce) {
          .hud-btn { transition: none !important; }
        }
        .hud-btn.phase {
          border-bottom-color: var(--deck-ochre, #e59a38);
        }
        .hud-btn.polarity {
          border-bottom-color: var(--deck-accent, #b93a32);
          font-family: 'IBM Plex Mono', 'Noto Sans SC', monospace;
          font-size: 10.5px;
        }
        .hud-btn.bypass {
          background: var(--deck-bypass-bg, var(--deck-chrome, #16181c));
          color: var(--deck-chrome-ink, #f4f2ea);
          border-color: var(--deck-bypass-border, rgba(244, 242, 234, 0.2));
          border-bottom-color: var(--deck-accent);
          font-family: 'Share Tech Mono', 'IBM Plex Mono', monospace;
          font-size: 9.5px;
        }
      </style>
      <div class="login-hud">
        <div class="crest" title="Rhine Lab // Ad Astra">${RHINE_INFINITY_SVG}</div>
        <button type="button" class="hud-btn phase" id="login-phase-btn" title="切换孤星阶段 (Alt+Shift+P)">
          <span id="login-phase-label">RL-01 · 特里蒙</span>
        </button>
        <button type="button" class="hud-btn polarity" id="login-polarity-btn" title="一键切换深浅模式 (Alt+Shift+T)">
          <span id="login-polarity-label">☾ 深色</span>
        </button>
        <button type="button" class="hud-btn bypass" id="login-bypass-btn" title="一键还原原版视图 (Alt+Shift+A)">
          <span>BYPASS</span>
        </button>
      </div>
    `;

    shadow.getElementById('login-phase-btn')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      callbacks.onCyclePhase();
    });
    shadow.getElementById('login-polarity-btn')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (callbacks.onTogglePolarity) {
        callbacks.onTogglePolarity();
      } else {
        callbacks.onCyclePhase();
      }
    });
    shadow.getElementById('login-bypass-btn')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      callbacks.onToggleEnabled();
    });

    document.body.appendChild(host);
    lastLoginHudThemeId = '';
    lastLoginHudPhaseText = '';
  } else {
    shadow = host.shadowRoot!;
  }

  syncHostMotionAttr(host);
  if (lastLoginHudThemeId !== preset.id) {
    lastLoginHudThemeId = preset.id;
    applyDeckThemeVars(host, preset);
  }

  const nextText = `${preset.code.split(' ')[0]} · ${preset.short}`;
  if (nextText !== lastLoginHudPhaseText) {
    lastLoginHudPhaseText = nextText;
    const phaseLabel = shadow.getElementById('login-phase-label');
    if (phaseLabel) phaseLabel.textContent = nextText;
    const polLabel = shadow.getElementById('login-polarity-label');
    if (polLabel) polLabel.textContent = preset.polarity === 'dark' ? '☀ 浅色' : '☾ 深色';
  }
}

export function syncVintageDecks(
  enabled: boolean,
  streaming: boolean,
  preset: PhasePreset,
  callbacks: VintageDecksCallbacks,
  sshHost?: string | null
): void {
  const hasWorkstation = Boolean(document.querySelector('[data-astra-shell="workstation"]'));
  if (!enabled || !hasWorkstation || !document.body) {
    commandDeckCleanup?.();
    commandDeckCleanup = null;
    if (sshCopyResetTimer) {
      window.clearTimeout(sshCopyResetTimer);
      sshCopyResetTimer = 0;
    }
    suppressRailClickUntil = 0;
    document.getElementById(COMMAND_DECK_HOST_ID)?.remove();
    document.getElementById(UTILITY_POD_HOST_ID)?.remove();
    lastDeckSignature = '';
    lastPodSignature = '';
    lastDeckThemeId = '';
    lastPodThemeId = '';
    lastDeckStreamState = '';
    lastDeckPhaseText = '';
    lastDeckBackState = '';
    lastDeckSshHost = '';
    subviewEntered = false;
    wasInHostSubview = false;
    cachedNativeBackBtn = null;
    lastBackBtnScanTs = 0;
    cachedModuleTabs = [];
    return;
  }

  mountLaunchPod(preset, callbacks);
  mountCommandDeck(streaming, preset, callbacks, sshHost ?? null);
}
