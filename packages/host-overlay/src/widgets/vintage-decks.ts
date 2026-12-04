import { RHINE_INFINITY_SVG, type PhasePreset } from '@ad-astra/design-tokens';
import { HOST_SELECTORS, queryFirst } from '../dom-adapters/selectors';

const COMMAND_DECK_HOST_ID = 'adastra-command-deck-host';
const UTILITY_POD_HOST_ID = 'adastra-utility-pod-host';

export interface VintageDecksCallbacks {
  onCyclePhase: () => void;
  onToggleEnabled: () => void;
  onKeyClick: () => void;
}

interface NativeNavItem {
  el: HTMLElement;
  label: string;
  isNewChat: boolean;
  isActive: boolean;
  iconSvg: SVGElement | null;
  iconImgSrc: string | null;
}

let lastDeckSignature = '';
let lastPodSignature = '';

function applyDeckThemeVars(host: HTMLElement, preset: PhasePreset): void {
  const p = preset.palette;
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
}

function collectNativeNavItems(): NativeNavItem[] {
  const container =
    queryFirst(HOST_SELECTORS.sidebarNavItems) ||
    queryFirst(HOST_SELECTORS.newChatButton)?.parentElement;
  if (!container) return [];

  const candidates = container.querySelectorAll('a, button');
  const items: NativeNavItem[] = [];
  const seenLabels = new Set<string>();

  for (let i = 0; i < candidates.length; i += 1) {
    const el = candidates[i];
    if (!(el instanceof HTMLElement)) continue;
    const isNewChat = el.getAttribute('data-testid') === 'new-conversation-button';
    const rawText = (el.textContent || '').replace(/\s+/g, ' ').trim();
    const label = rawText || (el.getAttribute('aria-label') || '').trim();
    if (!label) continue;

    const dedupeKey = `${isNewChat ? 'new:' : ''}${label}`;
    if (seenLabels.has(dedupeKey)) continue;
    seenLabels.add(dedupeKey);

    const img = el.querySelector('img');
    const svg = el.querySelector('svg');
    const isActive =
      el.getAttribute('aria-selected') === 'true' ||
      el.getAttribute('data-selected') === 'true' ||
      el.getAttribute('aria-current') === 'page' ||
      el.classList.contains('bg-sidebar-secondary');

    items.push({
      el,
      label,
      isNewChat,
      isActive,
      iconSvg: svg instanceof SVGElement ? svg : null,
      iconImgSrc: img instanceof HTMLImageElement && img.src ? img.src : null,
    });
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

function mountCommandDeck(
  streaming: boolean,
  preset: PhasePreset,
  callbacks: VintageDecksCallbacks
): void {
  let host = document.getElementById(COMMAND_DECK_HOST_ID);
  let shadow: ShadowRoot;

  if (!host) {
    host = document.createElement('div');
    host.id = COMMAND_DECK_HOST_ID;
    host.className = 'notranslate';
    host.style.cssText = [
      'position:fixed',
      'top:var(--astra-deck-top, 70px)',
      'left:12px',
      'right:calc(var(--astra-archive-width, 256px) + 16px)',
      'height:52px',
      'z-index:230',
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
          gap: 8px;
          padding: 0 10px;
          border-radius: 14px;
          border: 1.5px solid var(--deck-line, #c6c1b3);
          background: var(--deck-bg, #e6e3d8);
          color: var(--deck-ink, #181a1f);
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.55),
            inset 0 -1px 0 rgba(22, 24, 28, 0.14),
            0 6px 18px rgba(14, 16, 20, 0.10);
          overflow: hidden;
        }
        .deck::after {
          content: "";
          position: absolute;
          left: 14px;
          right: 14px;
          bottom: 0;
          height: 2.5px;
          border-radius: 2px 2px 0 0;
          background: linear-gradient(90deg, var(--deck-accent) 0 34%, var(--deck-ochre) 34% 67%, var(--deck-teal) 67% 100%);
          opacity: 0.92;
        }
        .brand-plate {
          display: flex;
          align-items: center;
          gap: 8px;
          padding-right: 10px;
          margin-right: 2px;
          border-right: 1px dashed var(--deck-line, #c6c1b3);
          flex-shrink: 0;
        }
        .logo-well {
          width: 30px;
          height: 30px;
          border-radius: 8px;
          background: var(--deck-chrome, #16181c);
          color: var(--deck-chrome-ink, #f4f2ea);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 4px;
          box-sizing: border-box;
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16);
        }
        .logo-well svg { width: 100%; height: 100%; }
        .brand-meta {
          display: flex;
          flex-direction: column;
          line-height: 1.05;
        }
        .brand-title {
          font-size: 13px;
          font-weight: 700;
          letter-spacing: 0.06em;
          color: var(--deck-ink);
        }
        .brand-sub {
          margin-top: 2px;
          font-family: 'Share Tech Mono', 'IBM Plex Mono', monospace;
          font-size: 9px;
          letter-spacing: 0.12em;
          color: var(--deck-ink2);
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
          padding: 2px 0;
        }
        .keycap-rail::-webkit-scrollbar { display: none; }
        .keycap {
          -webkit-app-region: no-drag;
          position: relative;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          height: 34px;
          padding: 0 12px;
          border-radius: 9px;
          border: 1px solid var(--deck-line-soft, #d1cdc0);
          border-bottom: 3px solid var(--deck-line, #c6c1b3);
          background: var(--deck-elev, #faf9f3);
          color: var(--deck-ink, #181a1f);
          font-family: 'Archivo', 'Noto Sans SC', 'Microsoft YaHei UI', sans-serif;
          font-size: 12px;
          font-weight: 600;
          white-space: nowrap;
          flex-shrink: 0;
          cursor: pointer;
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.5);
          transition: transform 0.12s ease, border-color 0.15s ease, box-shadow 0.15s ease;
        }
        .keycap:hover {
          transform: translateY(-1px);
          border-color: var(--deck-accent);
          border-bottom-color: var(--deck-accent);
        }
        .keycap:active {
          transform: translateY(1px);
          border-bottom-width: 1px;
        }
        .keycap.primary {
          background: var(--deck-chrome, #16181c);
          color: var(--deck-chrome-ink, #f4f2ea);
          border-color: rgba(244, 242, 234, 0.18);
          border-bottom: 3px solid var(--deck-accent, #b93a32);
          font-weight: 700;
        }
        .keycap.primary:hover {
          border-bottom-color: var(--deck-ochre, #e59a38);
        }
        .keycap.active {
          border-color: var(--deck-teal, #74b8ae);
          border-bottom-color: var(--deck-teal, #74b8ae);
          box-shadow: 0 0 0 2px rgba(116, 184, 174, 0.22);
        }
        .fn-code {
          font-family: 'Share Tech Mono', 'IBM Plex Mono', monospace;
          font-size: 9.5px;
          opacity: 0.72;
          letter-spacing: 0.04em;
        }
        .keycap.primary .fn-code {
          color: var(--deck-ochre, #e59a38);
          opacity: 1;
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
        .stream-led {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          flex-shrink: 0;
          background: var(--deck-teal, #74b8ae);
          box-shadow: 0 0 6px var(--deck-teal, #74b8ae);
          margin-left: 2px;
        }
        .stream-led.busy {
          background: var(--deck-ochre, #e59a38);
          box-shadow: 0 0 8px var(--deck-ochre, #e59a38);
          animation: deckPulse 0.9s ease-in-out infinite alternate;
        }
        @keyframes deckPulse {
          from { opacity: 0.45; transform: scale(0.9); }
          to { opacity: 1; transform: scale(1.18); }
        }
      </style>
      <div class="deck">
        <div class="brand-plate">
          <div class="logo-well">${RHINE_INFINITY_SVG}</div>
          <div class="brand-meta">
            <span class="brand-title">AD ASTRA</span>
            <span class="brand-sub" id="deck-sub-code">MK-IV TERMINAL</span>
          </div>
        </div>
        <div class="keycap-rail" id="keycap-rail"></div>
        <div class="stream-led" id="stream-led" title="Telemetry Link"></div>
      </div>
    `;
    document.body.appendChild(host);
    lastDeckSignature = '';
  } else {
    shadow = host.shadowRoot!;
  }

  applyDeckThemeVars(host, preset);

  const subEl = shadow.getElementById('deck-sub-code');
  if (subEl) subEl.textContent = `${preset.id.toUpperCase()} // MK-IV`;

  const ledEl = shadow.getElementById('stream-led');
  if (ledEl) {
    ledEl.className = streaming ? 'stream-led busy' : 'stream-led';
  }

  const items = collectNativeNavItems();
  const sig = `${preset.id}:${items.map((x) => `${x.isNewChat ? '1' : '0'}:${x.isActive ? '1' : '0'}:${x.label}`).join('|')}`;
  if (sig === lastDeckSignature) return;
  lastDeckSignature = sig;

  const rail = shadow.getElementById('keycap-rail');
  if (!rail) return;
  rail.textContent = '';

  items.forEach((item, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'keycap' + (item.isNewChat ? ' primary' : '') + (item.isActive ? ' active' : '');
    btn.title = item.label;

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
      e.preventDefault();
      e.stopPropagation();
      proxyNativeClick(item.el, callbacks.onKeyClick);
    });

    rail.appendChild(btn);
  });
}

function mountUtilityPod(
  streaming: boolean,
  preset: PhasePreset,
  callbacks: VintageDecksCallbacks
): void {
  let host = document.getElementById(UTILITY_POD_HOST_ID);
  let shadow: ShadowRoot;

  if (!host) {
    host = document.createElement('div');
    host.id = UTILITY_POD_HOST_ID;
    host.className = 'notranslate';
    host.style.cssText = [
      'position:fixed',
      'top:var(--astra-deck-top, 70px)',
      'right:10px',
      'width:calc(var(--astra-archive-width, 256px) - 16px)',
      'height:52px',
      'z-index:231',
      'display:block',
      '-webkit-app-region:no-drag',
    ].join(';');

    shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        :host {
          display: block;
          font-family: 'Archivo', 'Noto Sans SC', 'Microsoft YaHei UI', sans-serif;
          -webkit-app-region: no-drag;
          user-select: none;
        }
        .pod {
          position: relative;
          height: 52px;
          box-sizing: border-box;
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 0 8px;
          border-radius: 14px;
          border: 1.5px solid var(--deck-line, #c6c1b3);
          background: var(--deck-bg, #e6e3d8);
          color: var(--deck-ink, #181a1f);
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.55),
            inset 0 -1px 0 rgba(22, 24, 28, 0.14),
            0 6px 18px rgba(14, 16, 20, 0.10);
        }
        .pod-btn {
          -webkit-app-region: no-drag;
          height: 34px;
          border-radius: 9px;
          border: 1px solid var(--deck-line-soft, #d1cdc0);
          border-bottom: 3px solid var(--deck-line, #c6c1b3);
          background: var(--deck-elev, #faf9f3);
          color: var(--deck-ink, #181a1f);
          font-family: inherit;
          font-size: 11.5px;
          font-weight: 700;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          padding: 0 9px;
          cursor: pointer;
          white-space: nowrap;
          transition: transform 0.12s ease, border-color 0.15s ease;
        }
        .pod-btn:hover {
          transform: translateY(-1px);
          border-color: var(--deck-accent);
          border-bottom-color: var(--deck-accent);
        }
        .pod-btn:active {
          transform: translateY(1px);
          border-bottom-width: 1px;
        }
        .pod-btn.phase {
          flex: 1;
          min-width: 0;
          border-bottom-color: var(--deck-ochre, #e59a38);
          overflow: hidden;
        }
        .pod-btn.settings {
          border-bottom-color: var(--deck-teal, #74b8ae);
        }
        .pod-btn.power {
          background: var(--deck-chrome, #16181c);
          color: var(--deck-chrome-ink, #f4f2ea);
          border-color: rgba(244, 242, 234, 0.2);
          border-bottom-color: var(--deck-accent);
          padding: 0 8px;
          font-family: 'Share Tech Mono', 'IBM Plex Mono', monospace;
          font-size: 10px;
        }
        .dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          flex-shrink: 0;
          background: var(--deck-accent, #b93a32);
        }
        .dot.busy {
          background: var(--deck-ochre, #e59a38);
        }
      </style>
      <div class="pod">
        <button type="button" class="pod-btn phase" id="pod-phase-btn" title="切换孤星阶段 (Alt+Shift+P)">
          <span class="dot" id="pod-dot"></span>
          <span id="pod-phase-label">月牙白</span>
        </button>
        <button type="button" class="pod-btn settings" id="pod-settings-btn" title="打开 Antigravity 设置">
          <span>⚙ 设置</span>
        </button>
        <button type="button" class="pod-btn power" id="pod-bypass-btn" title="切换原版视图 (Alt+Shift+A)">
          <span>BYPASS</span>
        </button>
      </div>
    `;

    shadow.getElementById('pod-phase-btn')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      callbacks.onCyclePhase();
    });
    shadow.getElementById('pod-settings-btn')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const target = queryFirst(HOST_SELECTORS.settingsButton);
      proxyNativeClick(target, callbacks.onKeyClick);
    });
    shadow.getElementById('pod-bypass-btn')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      callbacks.onToggleEnabled();
    });

    document.body.appendChild(host);
    lastPodSignature = '';
  } else {
    shadow = host.shadowRoot!;
  }

  applyDeckThemeVars(host, preset);

  const podSig = `${preset.id}:${streaming ? '1' : '0'}`;
  if (podSig === lastPodSignature) return;
  lastPodSignature = podSig;

  const phaseLabel = shadow.getElementById('pod-phase-label');
  if (phaseLabel) phaseLabel.textContent = preset.short;

  const dot = shadow.getElementById('pod-dot');
  if (dot) dot.className = streaming ? 'dot busy' : 'dot';
}

export function syncVintageDecks(
  enabled: boolean,
  streaming: boolean,
  preset: PhasePreset,
  callbacks: VintageDecksCallbacks
): void {
  const hasWorkstation = Boolean(document.querySelector('[data-astra-shell="workstation"]'));
  if (!enabled || !hasWorkstation || !document.body) {
    document.getElementById(COMMAND_DECK_HOST_ID)?.remove();
    document.getElementById(UTILITY_POD_HOST_ID)?.remove();
    lastDeckSignature = '';
    lastPodSignature = '';
    return;
  }

  mountCommandDeck(streaming, preset, callbacks);
  mountUtilityPod(streaming, preset, callbacks);
}
