interface ElementSummary {
  tag: string;
  role: string | null;
  tid: string | null;
  cls: string;
  pos: string;
  disp: string;
  dir: string;
  gridCols: string;
  tf: string;
  ov: string;
  z: string;
  rect: [number, number, number, number];
}

function summarizeEl(el: Element | null): ElementSummary | null {
  if (!(el instanceof HTMLElement)) return null;
  const s = window.getComputedStyle(el);
  const r = el.getBoundingClientRect();
  return {
    tag: el.tagName,
    role: el.getAttribute('role'),
    tid: el.getAttribute('data-testid'),
    cls: String(el.className || '').slice(0, 80),
    pos: s.position,
    disp: s.display,
    dir: s.flexDirection,
    gridCols: s.gridTemplateColumns === 'none' ? 'none' : s.gridTemplateColumns.slice(0, 60),
    tf: s.transform === 'none' ? 'none' : s.transform.slice(0, 48),
    ov: `${s.overflowX}/${s.overflowY}`,
    z: s.zIndex,
    rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
  };
}

function dumpAncestorPath(el: Element | null, limit = 12): ElementSummary[] {
  const out: ElementSummary[] = [];
  let cur: Element | null = el;
  while (cur && cur !== document.documentElement && out.length < limit) {
    const info = summarizeEl(cur);
    if (info) out.push(info);
    cur = cur.parentElement;
  }
  return out;
}

function isSettingsButton(el: Element): boolean {
  const txt = (el.textContent || '').trim();
  const aria = (el.getAttribute('aria-label') || '').trim();
  return txt === '设置' || txt === 'Settings' || aria.includes('Settings') || aria.includes('设置');
}

function findSettingsNode(nav: HTMLElement | null): HTMLElement | null {
  if (!nav) return null;
  const all = nav.querySelectorAll('button, a, [role="button"]');
  for (let i = all.length - 1; i >= 0; i -= 1) {
    const el = all[i];
    if (el instanceof HTMLElement && isSettingsButton(el)) return el;
  }
  return null;
}

export function captureLayoutSnapshot(): string {
  const nav =
    document.querySelector('div[role="navigation"].bg-sidebar') ||
    document.querySelector('div[role="navigation"]');
  const mainEl = document.querySelector('main');
  const newChat = document.querySelector('a[data-testid="new-conversation-button"]');
  const convRow = document.querySelector('div[data-testid="conversation-row-sidebar"]');
  const composer = document.querySelector('.surface-composer');
  const auxTabs = document.querySelector('.agy-aux-tabs, .aux-tabs');
  const settingsBtn = findSettingsNode(nav instanceof HTMLElement ? nav : null);

  const landmarksRaw = document.querySelectorAll(
    'header, nav, main, aside, [role="navigation"], [role="main"], [role="complementary"], [data-testid="title-bar"], .titlebar'
  );
  const landmarks: ElementSummary[] = [];
  for (let i = 0; i < landmarksRaw.length && landmarks.length < 12; i += 1) {
    const info = summarizeEl(landmarksRaw[i]);
    if (info) landmarks.push(info);
  }

  const navChildrenSource =
    nav instanceof HTMLElement && nav.children.length === 1 && nav.firstElementChild
      ? nav.firstElementChild
      : nav;
  const navDirectChildren: Array<
    ElementSummary & {
      hasNewChat: boolean;
      hasConvRow: boolean;
      hasSettings: boolean;
      btnCount: number;
    }
  > = [];
  if (navChildrenSource) {
    for (let i = 0; i < navChildrenSource.children.length; i += 1) {
      const child = navChildrenSource.children[i];
      const base = summarizeEl(child);
      if (!base) continue;
      navDirectChildren.push({
        ...base,
        hasNewChat: Boolean(child.querySelector('a[data-testid="new-conversation-button"]')),
        hasConvRow: Boolean(child.querySelector('div[data-testid="conversation-row-sidebar"]')),
        hasSettings:
          isSettingsButton(child) ||
          Array.from(child.querySelectorAll('button, a, [role="button"]')).some(isSettingsButton),
        btnCount: child.querySelectorAll('button, a').length,
      });
    }
  }

  const convRowChildren: Array<{ tag: string; cls: string; bg: string; color: string }> = [];
  if (convRow instanceof HTMLElement) {
    const inner = convRow.querySelectorAll('div, span, a, button');
    for (let i = 0; i < inner.length && convRowChildren.length < 8; i += 1) {
      const node = inner[i];
      const st = window.getComputedStyle(node);
      convRowChildren.push({
        tag: node.tagName,
        cls: String(node.className || '').slice(0, 80),
        bg: st.backgroundColor,
        color: st.color,
      });
    }
  }

  const topLeftControls: Array<{ tag: string; tid: string | null; cls: string; rect: [number, number, number, number] }> = [];
  const allBtns = document.querySelectorAll('button, a[role="button"]');
  for (let i = 0; i < allBtns.length && topLeftControls.length < 12; i += 1) {
    const b = allBtns[i];
    if (!(b instanceof HTMLElement)) continue;
    const r = b.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && r.top < 90 && r.left < 320) {
      topLeftControls.push({
        tag: b.tagName,
        tid: b.getAttribute('data-testid'),
        cls: String(b.className || '').slice(0, 60),
        rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
      });
    }
  }

  const tagged: Array<ElementSummary & { shell: string | null; mod: string | null }> = [];
  document.querySelectorAll('[data-astra-shell], [data-astra-module]').forEach((el) => {
    const base = summarizeEl(el);
    if (base) {
      tagged.push({
        ...base,
        shell: el.getAttribute('data-astra-shell'),
        mod: el.getAttribute('data-astra-module'),
      });
    }
  });

  const rootEl = document.getElementById('root');
  const crtMonitors = document.querySelectorAll('[data-astra-module="crt-monitor"]').length;
  const dialogs: ElementSummary[] = [];
  document.querySelectorAll('[role="dialog"], [data-radix-popper-content-wrapper]').forEach((el) => {
    if (dialogs.length >= 6) return;
    const info = summarizeEl(el);
    if (info && (info.rect[2] > 0 || info.rect[3] > 0)) dialogs.push(info);
  });

  return JSON.stringify(
    {
      schema: 'ad-astra-layout-snapshot-v1',
      viewport: [window.innerWidth, window.innerHeight],
      astraEngine: document.documentElement.getAttribute('data-astra-engine'),
      hasMain: Boolean(mainEl),
      rootChildCount: rootEl ? rootEl.children.length : -1,
      crtMonitorCount: crtMonitors,
      dialogs,
      landmarks,
      navDirectChildren,
      convRowChildren,
      topLeftControls,
      tagged,
      paths: {
        nav: dumpAncestorPath(nav, 10),
        newChat: dumpAncestorPath(newChat, 7),
        convRow: dumpAncestorPath(convRow, 7),
        composer: dumpAncestorPath(composer, 8),
        settings: dumpAncestorPath(settingsBtn, 7),
        auxTabs: dumpAncestorPath(auxTabs, 6),
      },
    },
    null,
    2
  );
}

function showSnapshotToast(text: string): void {
  if (!document.body) return;
  document.getElementById('adastra-snap-toast')?.remove();
  const toast = document.createElement('div');
  toast.id = 'adastra-snap-toast';
  toast.textContent = text;
  toast.style.cssText = [
    'position:fixed',
    'right:18px',
    'bottom:38px',
    'z-index:9999999',
    'padding:10px 16px',
    'border-radius:10px',
    'background:#16181c',
    'color:#f4f2ea',
    'border:1px solid rgba(244,242,234,0.22)',
    'border-left:4px solid #e59a38',
    'font-family:monospace',
    'font-size:12px',
    'font-weight:700',
    'letter-spacing:0.06em',
    'box-shadow:0 12px 28px rgba(0,0,0,0.35)',
    'pointer-events:none',
  ].join(';');
  document.body.appendChild(toast);
  window.setTimeout(() => toast.remove(), 3500);
}

export async function copyLayoutSnapshotToClipboard(): Promise<boolean> {
  const payload = captureLayoutSnapshot();
  let copied = false;

  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(payload);
      copied = true;
    }
  } catch {
    copied = false;
  }

  if (!copied && document.body) {
    try {
      const ta = document.createElement('textarea');
      ta.value = payload;
      ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0;';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      copied = document.execCommand('copy');
      ta.remove();
    } catch {
      copied = false;
    }
  }

  showSnapshotToast(
    copied
      ? 'AD ASTRA // LAYOUT SNAPSHOT COPIED — 请直接 Ctrl+V 粘贴到对话'
      : 'AD ASTRA // SNAPSHOT CAPTURED (剪贴板受限，请重试或告知)'
  );
  return copied;
}
