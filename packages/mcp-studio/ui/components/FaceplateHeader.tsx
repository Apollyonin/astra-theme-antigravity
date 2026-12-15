import { memo, useEffect, useState } from 'react';
import { NASALIZATION_STUDIO_SVG, type StudioLocale } from '@ad-astra/design-tokens';
import type { StudioStrings } from '../i18n/translations';

function formatMet(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = String(Math.floor(total / 3600)).padStart(2, '0');
  const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `T+${h}:${m}:${s}`;
}

function MissionClock() {
  const [startTs] = useState(() => Date.now());
  const [met, setMet] = useState('T+00:00:00');

  useEffect(() => {
    const timer = window.setInterval(() => {
      setMet(formatMet(Date.now() - startTs));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [startTs]);

  return <>{met}</>;
}

export interface FaceplateHeaderProps {
  readonly enabled: boolean;
  readonly revision: number;
  readonly saving: boolean;
  readonly locale: StudioLocale;
  readonly t: StudioStrings;
  readonly onSelectLocale: (locale: StudioLocale) => void;
  readonly onToggleEnabled: () => void;
}

export const FaceplateHeader = memo(function FaceplateHeader({
  enabled,
  revision,
  saving,
  locale,
  t,
  onSelectLocale,
  onToggleEnabled,
}: Readonly<FaceplateHeaderProps>) {
  return (
    <header className="faceplate-header">
      <div className="faceplate-orbit-bg" aria-hidden="true">
        <svg viewBox="0 0 400 400" fill="none">
          <circle cx="200" cy="200" r="70" stroke="#F3F1E8" strokeDasharray="3 5" strokeWidth="0.75" />
          <circle cx="200" cy="200" r="115" stroke="#F3F1E8" strokeWidth="0.75" />
          <circle cx="200" cy="200" r="165" stroke="#F3F1E8" strokeDasharray="6 4" strokeWidth="0.75" />
          <line x1="0" y1="200" x2="400" y2="200" stroke="#F3F1E8" strokeWidth="0.5" />
          <line x1="200" y1="0" x2="200" y2="400" stroke="#F3F1E8" strokeWidth="0.5" />
        </svg>
      </div>

      <div className="faceplate-inner">
        <div className="faceplate-brand">
          <div className="faceplate-emblem" aria-hidden="true">
            <svg viewBox="0 0 32 32" fill="none">
              <path
                d="M9.5 21C6.46243 21 4 18.5376 4 15.5C4 12.4624 6.46243 10 9.5 10C13.5 10 18.5 21 22.5 21C25.5376 21 28 18.5376 28 15.5C28 12.4624 25.5376 10 22.5 10C18.5 10 13.5 21 9.5 21Z"
                stroke="currentColor"
                strokeLinecap="round"
                strokeWidth="2"
              />
              <circle cx="9.5" cy="15.5" fill="#B93A32" r="1.6" />
              <circle cx="22.5" cy="15.5" fill="#74B8AE" r="1.6" />
            </svg>
          </div>
          <div>
            <div className="faceplate-title-row">
              <h1
                className="faceplate-title faceplate-wordmark"
                aria-label="Ad Astra"
                dangerouslySetInnerHTML={{ __html: NASALIZATION_STUDIO_SVG }}
              />
              <span className="faceplate-tag">{t.mcpBadge}</span>
            </div>
            <p className="faceplate-sub">{t.subtitle}</p>
          </div>
        </div>

        <div className="faceplate-controls">
          <div className="lang-seg" role="group" aria-label={t.langAriaLabel}>
            <button
              type="button"
              className={`lang-btn ${locale === 'zh' ? 'active' : ''}`}
              aria-pressed={locale === 'zh'}
              disabled={saving}
              onClick={() => onSelectLocale('zh')}
            >
              中文
            </button>
            <button
              type="button"
              className={`lang-btn ${locale === 'en' ? 'active' : ''}`}
              aria-pressed={locale === 'en'}
              disabled={saving}
              onClick={() => onSelectLocale('en')}
            >
              EN
            </button>
          </div>

          <div className="telemetry-pill">
            <span className="telemetry-dot" />
            <span>REV #{revision} · <MissionClock /></span>
          </div>
          <button
            type="button"
            aria-pressed={enabled}
            className={`rams-switch ${enabled ? 'on' : ''}`}
            disabled={saving}
            onClick={onToggleEnabled}
          >
            <span className="rams-prefix">{t.pwrPrefix}</span>
            <span className="rams-state">{enabled ? t.stateOnline : t.stateBypass}</span>
            <span className="rams-led" />
          </button>
        </div>
      </div>

      <div className="cassette-bar-3">
        <span className="seg-1" />
        <span className="seg-2" />
        <span className="seg-3" />
      </div>
    </header>
  );
});
