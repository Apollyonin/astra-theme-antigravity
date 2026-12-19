import type { PhasePreset } from '@ad-astra/design-tokens';
import { isPrefersReducedMotion } from './canvas-fx';

let waveTimer = 0;

export type PhaseWaveFamily = 'orbital' | 'survey' | 'crt';

export function resolvePhaseWaveFamily(presetId?: PhasePreset['id']): PhaseWaveFamily {
  if (presetId === 'rhine' || presetId === 'stasis') return 'survey';
  if (presetId === 'monochrome' || presetId === 'cathode') return 'crt';
  return 'orbital';
}

export function clearPhaseWave(): void {
  if (waveTimer) {
    window.clearTimeout(waveTimer);
    waveTimer = 0;
  }
  document.getElementById('adastra-phase-wave')?.remove();
}

function buildSurveyReticleSvg(): string {
  return (
    '<svg class="adastra-pw-reticle" viewBox="0 0 180 180" fill="none" aria-hidden="true">' +
    '<circle cx="90" cy="90" r="74" stroke="currentColor" stroke-width="1.2" stroke-dasharray="8 5" opacity="0.65"/>' +
    '<circle cx="90" cy="90" r="52" stroke="currentColor" stroke-width="1.6" opacity="0.9"/>' +
    '<circle cx="90" cy="90" r="28" stroke="currentColor" stroke-width="1" stroke-dasharray="3 3" opacity="0.6"/>' +
    '<line x1="6" y1="90" x2="34" y2="90" stroke="currentColor" stroke-width="1.5"/>' +
    '<line x1="146" y1="90" x2="174" y2="90" stroke="currentColor" stroke-width="1.5"/>' +
    '<line x1="90" y1="6" x2="90" y2="34" stroke="currentColor" stroke-width="1.5"/>' +
    '<line x1="90" y1="146" x2="90" y2="174" stroke="currentColor" stroke-width="1.5"/>' +
    '</svg>'
  );
}

export function playPhaseWave(
  enabled: boolean,
  motion: boolean,
  preset?: PhasePreset
): void {
  clearPhaseWave();
  if (!enabled || !motion || isPrefersReducedMotion() || !document.body) return;

  const id = preset?.id || 'lunar';
  const family = resolvePhaseWaveFamily(id);

  const wave = document.createElement('div');
  wave.id = 'adastra-phase-wave';
  wave.className = 'notranslate';
  wave.setAttribute('role', 'presentation');
  wave.setAttribute('aria-hidden', 'true');
  wave.setAttribute('data-preset', id);
  wave.setAttribute('data-family', family);

  if (family === 'survey') {
    wave.innerHTML =
      '<div class="adastra-pw-ring"></div>' +
      buildSurveyReticleSvg() +
      '<div class="adastra-pw-beam"></div>';
  } else if (family === 'crt') {
    const channelTag = id === 'cathode' ? 'CH-06 // FRISTON 525i' : 'CH-05 // PRESERVER 525i';
    wave.innerHTML =
      '<div class="adastra-pw-crt-flash"></div>' +
      '<div class="adastra-pw-crt-band"></div>' +
      `<div class="adastra-pw-osd">${channelTag}</div>`;
  } else {
    wave.innerHTML =
      '<div class="adastra-pw-ring"></div>' +
      '<div class="adastra-pw-ring adastra-pw-ring-2"></div>' +
      '<div class="adastra-pw-beam"></div>';
  }

  document.body.appendChild(wave);

  // The delayed second ring outlasts the first. Let the actual last frame
  // retire the effect even if the host was busy before the first paint.
  wave.querySelector('.adastra-pw-ring-2, .adastra-pw-reticle, .adastra-pw-osd')
    ?.addEventListener('animationend', () => {
      if (wave.isConnected) clearPhaseWave();
    }, { once: true });
  waveTimer = window.setTimeout(() => {
    wave.remove();
    waveTimer = 0;
  }, 1500);
}
