import type { DensityId, PhaseId } from '@ad-astra/design-tokens';
import '@ad-astra/host-overlay';

try {
  sessionStorage.removeItem('adastra-engine:booted:v3');
} catch {
  // Ignore
}

const api = (window as unknown as { __AD_ASTRA__?: any }).__AD_ASTRA__;
let txActive = false;

function refreshHealthBanner(): void {
  const el = document.getElementById('pg-health');
  if (!el || !api) return;
  const report = api.getSweepReport();
  const cs = getComputedStyle(document.documentElement);
  const br = cs.getPropertyValue('--border-radius').trim() || 'n/a';
  const lh = cs.getPropertyValue('--line-height').trim() || 'n/a';
  el.textContent =
    `CSSOM // 接管 ${report.overriddenVars.length} 项颜色变量 · ` +
    `拦截 ${report.skippedNonColorVars.length} 项非颜色变量 · ` +
    `--border-radius=${br} · --line-height=${lh}`;
}

document.querySelectorAll<HTMLButtonElement>('[data-pg-preset]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const id = btn.getAttribute('data-pg-preset') as PhaseId | null;
    if (id && api) {
      api.setPreset(id);
      refreshHealthBanner();
    }
  });
});

document.querySelectorAll<HTMLButtonElement>('[data-pg-density]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const d = btn.getAttribute('data-pg-density') as DensityId | null;
    if (d && api) api.setDensity(d);
  });
});

document.getElementById('pg-toggle-power')?.addEventListener('click', () => {
  if (!api) return;
  api.toggle();
  refreshHealthBanner();
});

document.getElementById('pg-empty')?.addEventListener('click', () => {
  document.getElementById('preview-chat-col')?.classList.toggle('empty-hidden');
});

document.getElementById('pg-tx')?.addEventListener('click', () => {
  txActive = !txActive;
  api?.setActivityState(txActive ? 'active' : 'nominal');
});

const modal = document.getElementById('preview-settings-modal');
document.getElementById('pg-modal')?.addEventListener('click', () => {
  modal?.classList.toggle('open');
});
document.getElementById('pg-open-modal-btn')?.addEventListener('click', () => {
  modal?.classList.toggle('open');
});
document.getElementById('btn-close-modal')?.addEventListener('click', () => {
  modal?.classList.remove('open');
});

document.getElementById('pg-boot')?.addEventListener('click', () => {
  api?.replayBoot();
});

window.setTimeout(refreshHealthBanner, 900);
