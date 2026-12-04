import type { AstraConfig } from '@ad-astra/design-tokens';
import type { AstraStateStore } from './state';

export interface DeployBootstrapMeta {
  version?: string;
  overlayDistDir?: string;
  source?: string;
  injectedAt?: string;
}

export interface AdAstraBootstrapPayload {
  config?: Partial<AstraConfig>;
  deployMeta?: DeployBootstrapMeta;
}

export interface ExternalApplyOutcome {
  phaseChanged: boolean;
  commandToRun: 'replay_boot' | 'test_shockwave' | null;
}

export class ConfigBridge {
  private lastHandledCommandId = '';
  private deployMeta: DeployBootstrapMeta = {};

  public hydrateFromBootstrap(store: AstraStateStore): void {
    const win = window as unknown as { __AD_ASTRA_BOOTSTRAP__?: AdAstraBootstrapPayload };
    const payload = win.__AD_ASTRA_BOOTSTRAP__;
    if (!payload || typeof payload !== 'object') return;

    if (payload.deployMeta && typeof payload.deployMeta === 'object') {
      this.deployMeta = { ...payload.deployMeta };
    }
    if (payload.config && typeof payload.config === 'object') {
      store.applyExternalConfig(payload.config);
      const cmd = payload.config.pendingCommand;
      if (cmd?.id) {
        this.lastHandledCommandId = cmd.id;
      }
    }
  }

  public getDeployMeta(): DeployBootstrapMeta {
    return { ...this.deployMeta };
  }

  public applyExternalConfig(
    store: AstraStateStore,
    next: Partial<AstraConfig>
  ): ExternalApplyOutcome {
    const prevEffective = store.getActivePreset().id;
    const prevEnabled = store.getConfig().enabled;

    store.applyExternalConfig(next);

    const nextEffective = store.getActivePreset().id;
    const nextEnabled = store.getConfig().enabled;
    const phaseChanged =
      (nextEnabled && !prevEnabled) || (nextEnabled && nextEffective !== prevEffective);

    let commandToRun: ExternalApplyOutcome['commandToRun'] = null;
    const cmd = next.pendingCommand as
      | { id?: string; type?: string; issuedAt?: number }
      | null
      | undefined;

    if (
      cmd &&
      typeof cmd.id === 'string' &&
      cmd.id &&
      cmd.id !== this.lastHandledCommandId &&
      typeof cmd.issuedAt === 'number' &&
      Date.now() - cmd.issuedAt < 15_000
    ) {
      this.lastHandledCommandId = cmd.id;
      if (cmd.type === 'replay_boot' || cmd.type === 'test_shockwave') {
        commandToRun = cmd.type;
      }
    }

    return { phaseChanged, commandToRun };
  }
}
