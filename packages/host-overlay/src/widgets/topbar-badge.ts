import type { PhasePreset } from '@ad-astra/design-tokens';
import { getTitleMenuBar } from '../dom-adapters/host-adapter';

const BADGE_HOST_ID = 'adastra-topbar-badge-host';

export interface TopbarBadgeCallbacks {
  onCyclePhase: () => void;
  onToggleEnabled: () => void;
}

export function mountOrUpdateTopbarBadge(
  enabled: boolean,
  streaming: boolean,
  preset: PhasePreset,
  callbacks: TopbarBadgeCallbacks
): void {
  const bar = getTitleMenuBar();
  if (!bar) return;

  let host = document.getElementById(BADGE_HOST_ID);
  if (!host) {
    host = document.createElement('div');
    host.id = BADGE_HOST_ID;
    host.className = 'notranslate';
    host.style.display = 'inline-flex';
    host.style.alignItems = 'center';
    host.style.flexShrink = '0';

    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        :host {
          display: inline-flex;
          align-items: center;
          flex-shrink: 0;
          -webkit-app-region: no-drag;
        }
        button {
          -webkit-app-region: no-drag;
          position: relative;
          display: inline-flex;
          align-items: center;
          gap: 7px;
          height: 24px;
          margin-left: 6px;
          padding: 0 10px 0 7px;
          border-radius: 3px;
          border: 1px solid rgba(244, 242, 234, 0.16);
          background: #16181c;
          color: #f4f2ea;
          font-family: 'Bahnschrift', 'MiSans', 'Noto Sans SC', sans-serif;
          font-size: 11.5px;
          font-weight: 700;
          letter-spacing: 0.05em;
          line-height: 1;
          white-space: nowrap;
          user-select: none;
          cursor: pointer;
          overflow: hidden;
          transition: transform 0.14s ease, border-color 0.16s ease, box-shadow 0.16s ease;
        }
        button::after {
          content: "";
          position: absolute;
          left: 0;
          right: 0;
          bottom: 0;
          height: 2px;
          background: linear-gradient(90deg, var(--badge-accent, #b93a32) 0 34%, var(--badge-ochre, #e59a38) 34% 67%, var(--badge-teal, #74b8ae) 67% 100%);
        }
        button:hover {
          border-color: var(--badge-ochre, #e59a38);
          box-shadow: 0 2px 10px rgba(185, 58, 50, 0.25);
        }
        button[data-enabled="off"] {
          background: rgba(128, 128, 128, 0.16);
          color: #a1a1aa;
          border-color: rgba(128, 128, 128, 0.28);
        }
        button[data-enabled="off"]::after {
          opacity: 0.25;
        }
        .orbit {
          width: 15px;
          height: 15px;
          flex-shrink: 0;
          color: var(--badge-ochre, #e59a38);
        }
        .ring {
          transform-origin: 12px 12px;
        }
        button[data-streaming="1"] .ring {
          animation: adastraBadgeSpin 2.4s linear infinite;
        }
        @keyframes adastraBadgeSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @media (prefers-reduced-motion: reduce) {
          button[data-streaming="1"] .ring {
            animation: none;
          }
        }
        .brand {
          font-weight: 700;
          letter-spacing: 0.06em;
        }
        .phase {
          font-family: 'Cascadia Mono', Consolas, monospace;
          font-size: 10px;
          font-weight: 600;
          opacity: 0.78;
          padding-left: 5px;
          border-left: 1px solid rgba(244, 242, 234, 0.18);
        }
        .dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: #b93a32;
          flex-shrink: 0;
        }
      </style>
      <button type="button" part="button">
        <svg class="orbit" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle class="ring" cx="12" cy="12" r="9.5" stroke="currentColor" stroke-width="1.4" stroke-dasharray="4 3"/>
          <circle class="core" cx="12" cy="12" r="3" fill="#b93a32"/>
        </svg>
        <span class="brand">Ad Astra</span>
        <span class="phase">月牙白</span>
        <span class="dot"></span>
      </button>
    `;

    const btn = shadow.querySelector('button');
    if (btn) {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.altKey) {
          callbacks.onToggleEnabled();
        } else {
          callbacks.onCyclePhase();
        }
      });
      btn.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        callbacks.onToggleEnabled();
      });
    }
  }

  if (host.parentElement !== bar) {
    bar.appendChild(host);
  }

  const shadow = host.shadowRoot;
  if (!shadow) return;
  const btn = shadow.querySelector('button');
  if (!btn) return;

  btn.setAttribute('data-enabled', enabled ? 'on' : 'off');
  btn.setAttribute('data-streaming', streaming && enabled ? '1' : '0');
  btn.title =
    '左键：切换孤星阶段 (Alt+Shift+P)｜右键 / Alt+左键：开启或旁路 (Alt+Shift+A)｜完整控制请从右侧 + 或左侧栏打开 Ad Astra Studio';

  btn.style.setProperty('--badge-accent', preset.palette.accent);
  btn.style.setProperty('--badge-ochre', preset.palette.ochre);
  btn.style.setProperty('--badge-teal', preset.palette.teal);

  const phaseEl = shadow.querySelector('.phase');
  const dotEl = shadow.querySelector('.dot') as HTMLElement | null;
  const coreEl = shadow.querySelector('.core');

  if (phaseEl) phaseEl.textContent = enabled ? preset.short : 'BYPASS';
  if (dotEl) dotEl.style.background = enabled ? preset.dot : '#71717a';
  if (coreEl) coreEl.setAttribute('fill', enabled ? preset.palette.accent : '#71717a');
}
