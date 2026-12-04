import type { PhaseId } from '@ad-astra/design-tokens';
import { resolveEffectivePresetId, type AstraStateStore } from './state';

export class ScheduleWatcher {
  private timerId = 0;
  private lastEffectivePreset: PhaseId | null = null;
  private onVisibilityChange: (() => void) | null = null;

  public start(store: AstraStateStore, onPhaseChanged: (nextPreset: PhaseId) => void): void {
    this.stop();
    this.lastEffectivePreset = resolveEffectivePresetId(store.getConfig());

    const evaluate = (): void => {
      const cfg = store.getConfig();
      if (!cfg.enabled || !cfg.schedule?.enabled) {
        this.lastEffectivePreset = resolveEffectivePresetId(cfg);
        return;
      }
      const next = resolveEffectivePresetId(cfg);
      if (this.lastEffectivePreset && next !== this.lastEffectivePreset) {
        this.lastEffectivePreset = next;
        store.clearManualPresetOverride();
        onPhaseChanged(next);
      } else {
        this.lastEffectivePreset = next;
      }
    };

    this.timerId = window.setInterval(evaluate, 30_000);
    this.onVisibilityChange = () => {
      if (!document.hidden) evaluate();
    };
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  public syncBaseline(store: AstraStateStore): void {
    this.lastEffectivePreset = resolveEffectivePresetId(store.getConfig());
  }

  public stop(): void {
    if (this.timerId) {
      window.clearInterval(this.timerId);
      this.timerId = 0;
    }
    if (this.onVisibilityChange) {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
      this.onVisibilityChange = null;
    }
  }
}
