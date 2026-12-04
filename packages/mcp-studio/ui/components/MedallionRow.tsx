import type { AstraConfig } from '@ad-astra/design-tokens';
import { MEDALLION_CHANNELS } from '../data/studioData';

export interface MedallionRowProps {
  readonly config: AstraConfig;
  readonly highlighted: boolean;
  readonly saving: boolean;
  readonly onToggleChannel: (key: 'motion' | 'bootOnStart' | 'sound') => void;
  readonly onReplayBoot: () => void;
}

export function MedallionRow({
  config,
  highlighted,
  saving,
  onToggleChannel,
  onReplayBoot,
}: Readonly<MedallionRowProps>) {
  return (
    <section className={`studio-block ${highlighted ? 'highlighted' : ''}`}>
      <div className="block-head">
        <div className="block-title-wrap">
          <span className="block-marker amber" />
          <h2 className="block-title">Medallion Subsystems Row</h2>
        </div>
        <span className="block-readout">4-CHANNEL RELAY</span>
      </div>

      <div className="medallion-strip">
        {MEDALLION_CHANNELS.map((ch) => {
          const isReplay = ch.key === 'replay';
          const isActive = isReplay ? false : Boolean(config[ch.key]);
          const stateLabel = isActive ? ch.activeStateText : ch.idleStateText;

          return (
            <button
              key={ch.key}
              type="button"
              disabled={saving}
              data-active={isActive ? 'true' : 'false'}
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
              <span className="medallion-name">{ch.label}</span>
              <span className={`medallion-state ${isActive ? 'active' : ''}`}>{stateLabel}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
