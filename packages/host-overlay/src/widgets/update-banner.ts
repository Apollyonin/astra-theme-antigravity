export interface MandatoryUpdate {
  currentVersion: string;
  latestVersion: string;
  minSupportedVersion: string;
  mandatoryReason: string;
  releaseUrl: string;
  checkedAt: string;
  channel: 'stable';
}

declare global {
  interface Window { __AD_ASTRA_MANDATORY_UPDATE__?: MandatoryUpdate }
}

const releases = 'https://github.com/Apollyonin/astra-theme-antigravity/releases/';
const id = 'adastra-mandatory-update-banner';
const dismissedKey = 'adastra.mandatory.dismissed';
let dismissed = false;
let preview = false;

export function disposeUpdateBanner(): void {
  document.getElementById(id)?.remove();
}

export function dismissMandatoryUpdateBanner(): void {
  const banner = document.getElementById(id);
  if (!banner) return;
  if (!preview) {
    dismissed = true;
    try { sessionStorage.setItem(dismissedKey, '1'); } catch { /* Storage disabled */ }
  }
  banner.classList.add('is-closing');
  if (getComputedStyle(banner).animationName === 'none') banner.remove();
  else window.setTimeout(() => banner.remove(), 190);
}

function render(payload: MandatoryUpdate, isPreview: boolean): void {
  const url = payload.releaseUrl;
  if (payload.channel !== 'stable' || typeof url !== 'string' || !url.startsWith(releases)) return;
  if (!isPreview) {
    window.__AD_ASTRA_MANDATORY_UPDATE__ = payload;
    try { dismissed ||= sessionStorage.getItem(dismissedKey) === '1'; } catch { /* In-memory fallback */ }
    if (dismissed || document.documentElement.classList.contains('adastra-booting') || !document.body) return;
  }
  disposeUpdateBanner();
  preview = isPreview;
  const banner = document.createElement('section');
  banner.id = id;
  banner.setAttribute('role', 'region');
  banner.setAttribute('aria-labelledby', id + '-title');
  // Only static markup. All values from the release manifest are inserted as text.
  banner.innerHTML = `
    <header id="${id}-title"><i aria-hidden="true"></i>RHINE OS // 正式版强制更新基线提示 · MANDATORY BASELINE</header>
    <div class="versions"><strong></strong><span></span></div>
    <p role="status"></p>
    <p>打开 Ad Astra Studio → 检查更新 → 立即更新 / Open Studio → Check for updates → Update Now</p>
    <footer>
      <button type="button">查看正式版发布页 // OPEN RELEASE</button>
      <button type="button" aria-live="polite">复制更新链接 // COPY LINK</button>
      <button type="button">稍后 // DISMISS ×</button>
    </footer>`;
  banner.querySelector('strong')!.textContent = 'v' + payload.currentVersion + ' → >= v' + payload.minSupportedVersion;
  banner.querySelector('span')!.textContent = 'Stable v' + payload.latestVersion;
  banner.querySelector('p')!.textContent = payload.mandatoryReason || '请更新至最新正式版，以继续获得兼容性修复。';
  const [open, copy, close] = Array.from(banner.querySelectorAll('button'));
  open.onclick = () => { window.open(url, '_blank', 'noopener,noreferrer'); };
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(url);
      copy.textContent = 'COPIED ✓';
      window.setTimeout(() => { copy.textContent = '复制更新链接 // COPY LINK'; }, 1800);
    } catch {
      banner.querySelector('p')!.textContent = url;
    }
  };
  close.onclick = dismissMandatoryUpdateBanner;
  document.body.append(banner);
}

export function showMandatoryUpdateBanner(payload: MandatoryUpdate): void { render(payload, false); }
export function previewMandatoryUpdateBanner(): void {
  render({
    currentVersion: '1.1.0', latestVersion: '1.3.0', minSupportedVersion: '1.2.1',
    mandatoryReason: '预览 // 当前版本低于正式版支持基线，请更新至最新正式版。',
    releaseUrl: releases + 'latest', checkedAt: new Date().toISOString(), channel: 'stable',
  }, true);
}
