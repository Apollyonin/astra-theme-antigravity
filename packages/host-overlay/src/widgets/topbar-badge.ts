import type { PhasePreset } from '@ad-astra/design-tokens';
import { getTitleMenuBar } from '../dom-adapters/host-adapter';

const BADGE_HOST_ID = 'adastra-topbar-badge-host';

export interface TopbarBadgeCallbacks {
  onCyclePhase: () => void;
  onToggleEnabled: () => void;
}

let lastRenderKey = '';
let lastPositionKey = '';
let lastMeasuredBarKey = '';

function positionBadgeHost(host: HTMLElement, bar: HTMLElement | null, enabled: boolean): void {
  const modeKey = `${window.innerWidth}:${bar ? bar.children?.length ?? 0 : 'float'}:${enabled ? '1' : '0'}`;
  if (modeKey === lastMeasuredBarKey && lastPositionKey) return;
  lastMeasuredBarKey = modeKey;

  let left = 264;
  let top = 3;

  if (bar) {
    let lastRight = 252;
    let items = bar.querySelectorAll('[data-testid="title-menu-bar-item"]');
    const isFallback = items.length === 0;
    if (isFallback) {
      items = bar.querySelectorAll('button');
    }
    let maxRight = 0;
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (!(item instanceof HTMLElement)) continue;
      const r = item.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0 || r.top >= 48) continue;
      if (isFallback && r.right > window.innerWidth - 240) continue;
      if (r.right > maxRight) {
        maxRight = r.right;
      }
    }
    if (maxRight > 0) {
      lastRight = maxRight;
    }
    left = Math.max(220, Math.min(Math.max(220, window.innerWidth - 440), Math.round(lastRight + 12)));
    top = 3;
  } else {
    // Antigravity 2.39.0 floating topbar (only shown when Ad Astra is BYPASSED so user can re-enable)
    let minRightClusterLeft = window.innerWidth - 280;
    const rightCandidates = document.querySelectorAll(
      'button, [role="button"], #ag-prism-theme-toggle, [data-testid="ag-prism-dock-trigger"]'
    );
    for (let i = 0; i < rightCandidates.length; i += 1) {
      const el = rightCandidates[i];
      if (!(el instanceof HTMLElement) || el.id === BADGE_HOST_ID || host.contains(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0 || r.top >= 48 || r.left < window.innerWidth * 0.55) continue;
      if (r.left < minRightClusterLeft) {
        minRightClusterLeft = r.left;
      }
    }
    const measuredW = Math.round(host.getBoundingClientRect().width || 0);
    const badgeWidth = measuredW >= 120 ? measuredW : 244;
    left = Math.max(
      220,
      Math.min(window.innerWidth - badgeWidth - 16, Math.round(minRightClusterLeft - badgeWidth - 14))
    );
    top = 12;
  }

  const posKey = `${left}:${top}`;
  if (posKey === lastPositionKey) return;
  lastPositionKey = posKey;

  host.style.left = `${left}px`;
  host.style.top = `${top}px`;
}

export function resetTopbarBadgeCache(): void {
  lastRenderKey = '';
  lastPositionKey = '';
  lastMeasuredBarKey = '';
}

export function mountOrUpdateTopbarBadge(
  enabled: boolean,
  streaming: boolean,
  preset: PhasePreset,
  callbacks: TopbarBadgeCallbacks
): void {
  if (!document.body) return;
  const bar = getTitleMenuBar();

  let host = document.getElementById(BADGE_HOST_ID);
  if (!host) {
    host = document.createElement('div');
    host.id = BADGE_HOST_ID;
    host.className = 'notranslate';
    host.style.cssText = [
      'position:fixed',
      'top:3px',
      'left:264px',
      'z-index:9995',
      'display:inline-flex',
      'align-items:center',
      'flex-shrink:0',
      '-webkit-app-region:no-drag',
    ].join(';');

    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        :host {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          flex-shrink: 0;
          -webkit-app-region: no-drag;
        }
        .capsule {
          -webkit-app-region: no-drag;
          position: relative;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          height: 24px;
          padding: 0 9px;
          border-radius: 6px;
          border: 1px solid var(--badge-line, #d1cdc0);
          background: var(--badge-elev, #faf9f3);
          color: var(--badge-ink, #181a1f);
          font-family: 'Space Grotesk', 'Bahnschrift', 'Noto Sans SC', sans-serif;
          font-size: 10.5px;
          font-weight: 700;
          letter-spacing: 0.08em;
          line-height: 1;
          white-space: nowrap;
          user-select: none;
          cursor: pointer;
          overflow: hidden;
          transition: border-color 0.16s ease, transform 0.12s ease;
        }
        .capsule::after {
          content: "";
          position: absolute;
          left: 0;
          right: 0;
          bottom: 0;
          height: 2px;
          background: linear-gradient(90deg, var(--badge-accent, #b93a32) 0 34%, var(--badge-ochre, #e59a38) 34% 67%, var(--badge-teal, #74b8ae) 67% 100%);
        }
        .capsule:hover {
          border-color: var(--badge-accent, #b93a32);
        }
        .capsule:active {
          transform: translateY(1px);
        }
        .capsule[data-enabled="off"] {
          background: rgba(24, 26, 31, 0.86);
          color: #f4f2ea;
          border-color: rgba(229, 154, 56, 0.55);
          backdrop-filter: blur(10px);
          -webkit-backdrop-filter: blur(10px);
          box-shadow: 0 2px 10px rgba(0, 0, 0, 0.24);
        }
        .capsule[data-enabled="off"]::after {
          opacity: 0.5;
        }
        .reticle {
          width: 14px;
          height: 14px;
          flex-shrink: 0;
          color: var(--badge-ink, #181a1f);
        }
        .capsule[data-enabled="off"] .reticle {
          color: #e59a38;
        }
        .ring {
          transform-origin: 12px 12px;
        }
        .capsule[data-streaming="1"] .ring {
          animation: adastraBadgeSpin 2.4s linear infinite;
        }
        @keyframes adastraBadgeSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @media (prefers-reduced-motion: reduce) {
          .capsule[data-streaming="1"] .ring { animation: none; }
        }
        .status-pill {
          -webkit-app-region: no-drag;
          display: inline-flex;
          align-items: center;
          height: 24px;
          padding: 0 8px;
          border-radius: 6px;
          background: var(--badge-chrome, #16181c);
          color: var(--badge-nominal, var(--badge-teal, #74b8ae));
          border: 1px solid rgba(244, 242, 234, 0.14);
          font-family: 'IBM Plex Mono', 'Cascadia Mono', monospace;
          font-size: 10.5px;
          font-weight: 500;
          letter-spacing: 0.04em;
          white-space: nowrap;
          user-select: none;
          cursor: pointer;
        }
        .status-pill[data-polarity="dark"] {
          border-color: var(--badge-line, #2a2f3a);
        }
        .status-pill[data-streaming="1"] {
          color: var(--badge-ochre, #e59a38);
        }
        .status-pill[data-enabled="off"] {
          background: rgba(185, 58, 50, 0.88);
          color: #f4f2ea;
          border-color: rgba(229, 154, 56, 0.55);
        }
      </style>
      <button type="button" class="capsule">
        <svg class="reticle" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
          <circle class="ring" cx="12" cy="12" r="9" stroke-dasharray="3 2"/>
          <circle class="core" cx="12" cy="12" r="3"/>
          <line x1="12" y1="1" x2="12" y2="5"/>
          <line x1="12" y1="19" x2="12" y2="23"/>
        </svg>
        <span class="label">Ad Astra · LUNAR WHITE</span>
      </button>
      <button type="button" class="status-pill">[status: NOMINAL]</button>
    `;

    const capsule = shadow.querySelector('.capsule');
    const statusPill = shadow.querySelector('.status-pill');

    if (capsule) {
      capsule.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if ((e as MouseEvent).altKey || capsule.getAttribute('data-enabled') === 'off') {
          callbacks.onToggleEnabled();
        } else {
          callbacks.onCyclePhase();
        }
      });
      capsule.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        callbacks.onToggleEnabled();
      });
    }

    if (statusPill) {
      statusPill.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        callbacks.onToggleEnabled();
      });
    }

    // Always mount strictly on document.body (NEVER inside React's #root / title-menu-bar)
    document.body.appendChild(host);
    lastRenderKey = '';
    lastPositionKey = '';
  } else if (host.parentElement !== document.body) {
    document.body.appendChild(host);
  }

  // Legacy Antigravity <= 2.38 has title-menu-bar; 2.39.0 hides badge while enabled (Deck holds BYPASS),
  // but keeps it visible when bypassed so user can always restore Ad Astra over Obsidian Prism!
  const shouldShow = Boolean(bar) || !enabled;
  host.style.display = shouldShow ? 'inline-flex' : 'none';
  host.style.zIndex = '9995';
  if (!shouldShow) return;

  positionBadgeHost(host, bar, enabled);

  const renderKey = `${enabled ? '1' : '0'}:${streaming ? '1' : '0'}:${preset.id}`;
  if (renderKey === lastRenderKey) return;
  lastRenderKey = renderKey;

  const shadow = host.shadowRoot;
  if (!shadow) return;
  const capsule = shadow.querySelector('.capsule') as HTMLElement | null;
  const statusPill = shadow.querySelector('.status-pill') as HTMLElement | null;
  const labelEl = shadow.querySelector('.label');
  if (!capsule || !statusPill || !labelEl) return;

  capsule.setAttribute('data-enabled', enabled ? 'on' : 'off');
  capsule.setAttribute('data-streaming', streaming && enabled ? '1' : '0');
  capsule.setAttribute('data-polarity', preset.polarity);
  capsule.title =
    '左键：切换孤星阶段 (Alt+Shift+P)｜右键 / Alt+左键：开启或旁路 (Alt+Shift+A)｜Alt+Shift+T：深浅切换';

  capsule.style.setProperty('--badge-elev', preset.palette.elev);
  capsule.style.setProperty('--badge-line', preset.palette.line);
  capsule.style.setProperty('--badge-ink', preset.palette.ink);
  capsule.style.setProperty('--badge-accent', preset.palette.accent);
  capsule.style.setProperty('--badge-ochre', preset.palette.ochre);
  capsule.style.setProperty('--badge-teal', preset.palette.teal);

  labelEl.textContent = enabled ? `Ad Astra · ${preset.english}` : 'Ad Astra · OFF';

  statusPill.setAttribute('data-enabled', enabled ? 'on' : 'off');
  statusPill.setAttribute('data-streaming', streaming && enabled ? '1' : '0');
  statusPill.setAttribute('data-polarity', preset.polarity);
  statusPill.style.setProperty('--badge-chrome', preset.palette.chrome);
  statusPill.style.setProperty('--badge-line', preset.palette.line);
  statusPill.style.setProperty(
    '--badge-nominal',
    preset.id === 'stasis' ? preset.palette.accent : preset.palette.teal
  );
  statusPill.style.setProperty('--badge-teal', preset.palette.teal);
  statusPill.style.setProperty('--badge-ochre', preset.palette.ochre);
  statusPill.title = enabled ? '点击旁路 Ad Astra (Alt+Shift+A)' : '点击恢复启用 Ad Astra (Alt+Shift+A)';
  statusPill.textContent = !enabled
    ? '[启用 Ad Astra]'
    : streaming
      ? '[status: STREAMING]'
      : '[status: NOMINAL]';
}
