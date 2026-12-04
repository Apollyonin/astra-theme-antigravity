import { isPrefersReducedMotion } from './canvas-fx';

let waveTimer = 0;

export function clearPhaseWave(): void {
  if (waveTimer) {
    window.clearTimeout(waveTimer);
    waveTimer = 0;
  }
  document.getElementById('adastra-phase-wave')?.remove();
}

export function playPhaseWave(enabled: boolean, motion: boolean): void {
  if (!enabled || !motion || isPrefersReducedMotion() || !document.body) return;
  clearPhaseWave();

  const wave = document.createElement('div');
  wave.id = 'adastra-phase-wave';
  wave.className = 'notranslate';
  wave.setAttribute('aria-hidden', 'true');
  wave.innerHTML = '<div class="adastra-pw-ring"></div><div class="adastra-pw-beam"></div>';
  document.body.appendChild(wave);

  waveTimer = window.setTimeout(() => {
    wave.remove();
    waveTimer = 0;
  }, 640);
}
