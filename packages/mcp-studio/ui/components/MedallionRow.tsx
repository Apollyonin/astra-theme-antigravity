import { memo, type CSSProperties } from 'react';
import type { AstraConfig } from '@ad-astra/design-tokens';
import { MEDALLION_CHANNELS } from '../data/studioData';
import type { StudioStrings } from '../i18n/translations';

export interface MedallionRowProps {
  readonly config: AstraConfig;
  readonly highlighted: boolean;
  readonly saving: boolean;
  readonly t: StudioStrings;
  readonly onToggleChannel: (key: 'motion' | 'bootOnStart' | 'sound') => void;
  readonly onToggleLowPower: () => void;
  readonly onReplayBoot: () => void;
}

export const MedallionRow = memo(function MedallionRow({
  config,
  highlighted,
  saving,
  t,
  onToggleChannel,
  onToggleLowPower,
  onReplayBoot,
}: Readonly<MedallionRowProps>) {
  const isLowPower = Boolean(config.lowPower);
  return (
    <section className={`studio-block ${highlighted ? 'highlighted' : ''}`}>
      <div className="block-head">
        <div className="block-title-wrap">
          <span className="block-marker amber" />
          <h2 className="block-title">{t.medallionSectionTitle}</h2>
        </div>
        <span className="block-readout">{t.medallionSectionReadout}</span>
      </div>

      <div className="medallion-strip">
        {MEDALLION_CHANNELS.map((ch, idx) => {
          const isReplay = ch.key === 'replay';
          const isActive = isReplay ? false : Boolean(config[ch.key]);
          const stateLabel = isReplay
            ? t.medallionStateReady
            : isActive
              ? t.medallionStateEngaged
              : t.medallionStateStandby;

          return (
            <button
              key={ch.key}
              type="button"
              disabled={saving}
              data-active={isActive ? 'true' : 'false'}
              style={{ '--stagger-i': idx } as CSSProperties}
              className={`medallion-card ${isActive ? 'active' : ''}`}
              onClick={() => {
                if (isReplay) onReplayBoot();
                else onToggleChannel(ch.key);
              }}
            >
              <span className="medallion-disc">
                <span className="medallion-orbit" aria-hidden="true" />
                <span className="medallion-sym">{ch.symbol}</span>
              </span>
              <span className="medallion-name">{t.medallionLabels[ch.key]}</span>
              <span className={`medallion-state ${isActive ? 'active' : ''}`}>{stateLabel}</span>
            </button>
          );
        })}
      </div>

      <div className={`toggle-well low-power-well ${isLowPower ? 'active' : ''}`}>
        <div className="low-power-meta">
          <div className="low-power-title-row">
            <span className="well-title">{t.lowPowerTitle}</span>
            <span className={`low-power-badge ${isLowPower ? 'active' : ''}`}>
              [{isLowPower ? t.lowPowerBadgeOn : t.lowPowerBadgeOff}]
            </span>
          </div>
          <div className="well-sub">{t.lowPowerSub}</div>
        </div>
        <button
          type="button"
          id="studio-low-power-toggle"
          aria-label={t.lowPowerTitle}
          aria-pressed={isLowPower}
          className={`pill-toggle ${isLowPower ? 'on' : ''}`}
          disabled={saving}
          onClick={onToggleLowPower}
        >
          <span className="pill-knob" />
        </button>
      </div>
    </section>
  );
});
