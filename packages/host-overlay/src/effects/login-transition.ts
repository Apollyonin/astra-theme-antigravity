import type { PhasePreset } from '@ad-astra/design-tokens';

export type LoginTransitionPhase =
  | 'login-enter'
  | 'auth-prepare'
  | 'loading-enter'
  | 'workstation-enter';

export const LOGIN_CURTAIN_ID = 'adastra-login-curtain';

let curtainTimer = 0;
let animAttrTimer = 0;

interface PhaseCopy {
  kicker: string;
  title: string;
}

function resolveCurtainCopy(phase: LoginTransitionPhase, preset: PhasePreset): PhaseCopy {
  const isOrange = preset.id === 'rhine' || preset.id === 'stasis';
  const isCrt = preset.id === 'monochrome' || preset.id === 'cathode';

  if (phase === 'login-enter') {
    if (isOrange) {
      return {
        kicker: preset.code,
        title: preset.id === 'rhine' ? 'DOSSIER ACCESS CALIBRATION' : 'STASIS GATEWAY INITIALIZED',
      };
    }
    if (isCrt) {
      return {
        kicker: preset.id === 'monochrome' ? 'CH-05 // PRESERVER 525i' : 'CH-06 // FRISTON 525i',
        title: 'CRT RASTER ALIGNMENT',
      };
    }
    return {
      kicker: preset.code,
      title: 'ORBITAL AUTH TERMINAL READY',
    };
  }

  if (phase === 'auth-prepare') {
    if (isCrt) {
      return {
        kicker: 'HANDSHAKE // 525i CARRIER',
        title: 'VERIFYING IDENTITY LINK...',
      };
    }
    return {
      kicker: 'HANDSHAKE // AUTH',
      title: 'VERIFYING IDENTITY LINK...',
    };
  }

  if (phase === 'loading-enter') {
    if (isOrange) {
      return {
        kicker: 'SURVEY // TELEMETRY SYNC',
        title: 'PREPARING WORKSTATION...',
      };
    }
    if (isCrt) {
      return {
        kicker: 'SIGNAL // BUFFER LOCK',
        title: 'SYNCHRONIZING ARCHIVE...',
      };
    }
    return {
      kicker: 'UPLINK // LOADING',
      title: 'PREPARING WORKSTATION TELEMETRY...',
    };
  }

  if (isCrt) {
    return {
      kicker: 'SIGNAL LOCK // 525i',
      title: 'TERMINAL ONLINE',
    };
  }
  return {
    kicker: 'UPLINK ESTABLISHED',
    title: 'WORKSTATION ONLINE',
  };
}

function buildCurtainReticleSvg(): string {
  return `
    <svg class="adastra-lc-reticle" viewBox="0 0 180 180" fill="none" aria-hidden="true">
      <circle cx="90" cy="90" r="76" stroke="currentColor" stroke-width="1" stroke-dasharray="6 4" opacity="0.55"/>
      <circle cx="90" cy="90" r="56" stroke="currentColor" stroke-width="1.2" opacity="0.82"/>
      <circle cx="90" cy="90" r="34" stroke="currentColor" stroke-width="0.9" stroke-dasharray="3 3" opacity="0.5"/>
      <line x1="6" y1="90" x2="30" y2="90" stroke="currentColor" stroke-width="1.2"/>
      <line x1="150" y1="90" x2="174" y2="90" stroke="currentColor" stroke-width="1.2"/>
      <line x1="90" y1="6" x2="90" y2="30" stroke="currentColor" stroke-width="1.2"/>
      <line x1="90" y1="150" x2="90" y2="174" stroke="currentColor" stroke-width="1.2"/>
    </svg>
  `;
}

export function clearLoginTransition(): void {
  if (curtainTimer) {
    window.clearTimeout(curtainTimer);
    curtainTimer = 0;
  }
  if (animAttrTimer) {
    window.clearTimeout(animAttrTimer);
    animAttrTimer = 0;
  }
  document.documentElement.removeAttribute('data-astra-login-anim');
  document.getElementById(LOGIN_CURTAIN_ID)?.remove();
}

export function playLoginTransition(
  phase: LoginTransitionPhase,
  preset: PhasePreset,
  enabled: boolean,
  motion: boolean
): void {
  if (!enabled || !motion || !document.body) return;

  if (curtainTimer) {
    window.clearTimeout(curtainTimer);
    curtainTimer = 0;
  }
  if (animAttrTimer) {
    window.clearTimeout(animAttrTimer);
    animAttrTimer = 0;
  }
  document.getElementById(LOGIN_CURTAIN_ID)?.remove();

  const durationMs =
    phase === 'auth-prepare'
      ? 1400
      : phase === 'loading-enter'
        ? 1600
        : 1550;

  if (phase === 'login-enter') {
    document.documentElement.setAttribute('data-astra-login-anim', 'enter');
    animAttrTimer = window.setTimeout(() => {
      animAttrTimer = 0;
      document.documentElement.removeAttribute('data-astra-login-anim');
    }, 1600);
  }

  const copy = resolveCurtainCopy(phase, preset);
  const curtain = document.createElement('div');
  curtain.id = LOGIN_CURTAIN_ID;
  curtain.className = 'notranslate';
  curtain.setAttribute('role', 'presentation');
  curtain.setAttribute('aria-hidden', 'true');
  curtain.setAttribute('data-phase', phase);
  curtain.setAttribute('data-preset', preset.id);
  curtain.setAttribute('data-polarity', preset.polarity);
  curtain.style.setProperty('--adastra-lc-dur', `${durationMs}ms`);

  curtain.innerHTML = `
    <div class="adastra-lc-veil"></div>
    <div class="adastra-lc-beam"></div>
    <div class="adastra-lc-center">
      ${buildCurtainReticleSvg()}
      <div class="adastra-lc-rule"></div>
      <div class="adastra-lc-badge">
        <span class="adastra-lc-kicker">${copy.kicker}</span>
        <span class="adastra-lc-title">${copy.title}</span>
      </div>
    </div>
  `;

  document.body.appendChild(curtain);
  curtainTimer = window.setTimeout(() => {
    curtainTimer = 0;
    curtain.remove();
  }, durationMs + 80);
}
