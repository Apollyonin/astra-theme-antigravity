import type { PhaseId } from '@ad-astra/design-tokens';

type ShowcaseMode = 'datapack' | 'prism';

interface ShowcaseApi {
  mode: ShowcaseMode;
  setPhase: (phaseId: PhaseId, withShockwave?: boolean) => void;
  setPopover: (open: boolean) => void;
  setDockOpen: (open: boolean) => void;
  setStreaming: (streaming: boolean) => void;
  setPointer: (nx: number, ny: number) => void;
  getPhase: () => PhaseId;
}

const PHASE_LABELS: Record<PhaseId, string> = {
  lunar: 'RL-01 TRIMOUNT // 特里蒙穹顶',
  starfield: 'RL-02 AD ASTRA // 星荚破穹',
  rhine: 'RL-03 PIONEER // 先驱计划',
  stasis: 'RL-04 ARC-01 // 能量井',
  monochrome: 'RL-05 PRESERVER // 保存者',
  cathode: 'RL-06 FRISTON // 弗里斯顿',
};

const params = new URLSearchParams(window.location.search);
const mode: ShowcaseMode = params.get('mode') === 'prism' ? 'prism' : 'datapack';
const initialPhase = (params.get('phase') as PhaseId | null) ?? 'starfield';
const skipBoot = params.get('skipBoot') !== '0';

if (skipBoot) {
  try {
    window.sessionStorage.setItem('adastra-engine:booted:v3', '1');
  } catch {
    // Ignore storage error
  }
}

let pulseShadow: ShadowRoot | null = null;
let capsuleShadow: ShadowRoot | null = null;
let prismDockHost: HTMLElement | null = null;
let prismTriggerBtn: HTMLButtonElement | null = null;

function mountDataPackStage(): void {
  // Strictly guarantee zero Obsidian Prism markers
  const docEl = document.documentElement;
  docEl.removeAttribute('data-ag-prism');
  docEl.removeAttribute('data-ag-cs-style');
  docEl.removeAttribute('data-ag-cs-palette');
  docEl.removeAttribute('data-ag-cs-theme');
  document.getElementById('ag-prism-overlay-portal')?.remove();
  document.getElementById('sc-conv-aura-host')?.setAttribute('hidden', 'true');

  const card = document.getElementById('sc-composer-card');
  if (!card) return;

  // 1. Mount AGY Capsule host ([data-agy-capsule-main]) with open Shadow DOM
  const capsuleHost = document.createElement('div');
  capsuleHost.id = 'agy-capsule-host';
  capsuleHost.setAttribute('data-agy-capsule-main', '');
  capsuleShadow = capsuleHost.attachShadow({ mode: 'open' });
  capsuleShadow.innerHTML = `
    <style>
      :host { display: inline-flex; align-items: center; }
      #deck-metrics-strip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        position: relative;
        white-space: nowrap;
        font-family: var(--astra-font-ui, 'Space Grotesk', 'Noto Sans SC', system-ui, sans-serif);
        font-size: 11px;
        font-variant-numeric: tabular-nums;
      }
      .dk-pill {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 2px 8px;
        border: 1px solid var(--border, rgba(128,128,128,0.28));
        background: var(--secondary, rgba(128,128,128,0.08));
        color: var(--foreground, inherit);
        cursor: default;
      }
      .dk-q-pair {
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }
      .dk-svg {
        width: 12px;
        height: 12px;
        flex-shrink: 0;
      }
      .dk-lbl {
        opacity: 0.76;
        font-size: 10.5px;
      }
      .dk-val {
        font-weight: 600;
      }
      .dk-dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: var(--astra-teal, #7ec5ba);
        display: inline-block;
      }
    </style>
    <div id="deck-metrics-strip">
      <div class="dk-pill dk-q-pair" title="5-Hour & Weekly Quota">
        <svg class="dk-svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
          <circle cx="8" cy="8" r="6"></circle>
          <path d="M8 4.5v3.8l2.5 1.5"></path>
        </svg>
        <span class="dk-lbl">5H</span>
        <span class="dk-val">82%</span>
        <span class="dk-lbl">· 3h14m</span>
      </div>
      <div class="dk-pill dk-q-pair" title="Weekly Quota Remaining">
        <span class="dk-lbl">周配额</span>
        <span class="dk-val">91%</span>
      </div>
      <div class="dk-pill dk-q-pair" title="Active Streak">
        <span class="dk-dot"></span>
        <span class="dk-val">14d</span>
      </div>
    </div>
  `;
  card.appendChild(capsuleHost);

  // 2. Mount Antigrative Dashboard ([data-ag-pulse-bar="true"]) with open Shadow DOM
  const pulseHost = document.createElement('div');
  pulseHost.id = 'ag-pulse-status-bar';
  pulseHost.setAttribute('data-ag-pulse-bar', 'true');
  pulseShadow = pulseHost.attachShadow({ mode: 'open' });
  pulseShadow.innerHTML = `
    <style>
      :host {
        display: block;
        position: relative;
        overflow: visible;
        font-family: var(--pulse-font, 'Space Grotesk', 'Noto Sans SC', system-ui, sans-serif);
      }
      .bar {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 6px;
        height: 26px;
        width: 100%;
        font-size: 11px;
        color: var(--pulse-foreground);
      }
      .dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: var(--pulse-success, #7ec5ba);
        box-shadow: 0 0 6px var(--pulse-success, #7ec5ba);
        margin-right: 2px;
      }
      .chip {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 2px 8px;
        height: 22px;
        border: 1px solid var(--pulse-border, rgba(128,128,128,0.28));
        background: var(--pulse-control, rgba(128,128,128,0.06));
        color: var(--pulse-chip, inherit);
        font: inherit;
        font-size: 11px;
        font-variant-numeric: tabular-nums;
        cursor: pointer;
      }
      .chip .dim {
        color: var(--pulse-muted);
      }
      .ctx-ring {
        width: 12px;
        height: 12px;
        display: inline-block;
      }
      #speed-card {
        position: absolute;
        right: 0;
        bottom: 122px;
        width: 344px;
        padding: 12px 14px;
        border: 1px solid var(--pulse-border);
        background: var(--pulse-card);
        color: var(--pulse-foreground);
        z-index: 60;
        font-family: var(--pulse-font, 'Space Grotesk', 'Noto Sans SC', sans-serif);
      }
      #speed-card[hidden] {
        display: none;
      }
      .speed-head {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        padding-bottom: 8px;
        margin-bottom: 10px;
        border-bottom: 1px solid var(--pulse-separator);
      }
      .speed-hero-label {
        font-size: 11px;
        color: var(--pulse-muted);
        letter-spacing: 0.06em;
        text-transform: uppercase;
      }
      .speed-rate-row {
        display: flex;
        align-items: baseline;
        gap: 6px;
        margin-top: 2px;
      }
      #latest-rate {
        font-size: 24px;
        font-weight: 700;
        font-family: var(--pulse-font-mono, monospace);
      }
      .speed-unit {
        font-size: 11px;
        color: var(--pulse-muted);
      }
      .stats-grid {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 8px;
        margin: 0;
      }
      .stats-grid > div {
        padding: 7px 8px;
        border: 1px solid var(--pulse-border);
        background: var(--pulse-control);
      }
      .stats-grid dt {
        margin: 0 0 2px;
        font-size: 10px;
        color: var(--pulse-muted);
      }
      .stats-grid dd {
        margin: 0;
        font-size: 12.5px;
        font-weight: 700;
        font-family: var(--pulse-font-mono, monospace);
      }
    </style>
    <div class="bar" part="bar">
      <span class="dot" title="Telemetry Connected"></span>
      <button class="chip" part="chip" data-card="speed" type="button" aria-expanded="false">
        <span class="dim">输出</span>
        <strong>84.6</strong>
        <span class="unit">tok/s</span>
      </button>
      <button class="chip" part="chip" data-card="cache" type="button" aria-expanded="false">
        <span class="dim">缓存命中</span>
        <strong>96.4%</strong>
        <span class="dim">· 1.28M</span>
      </button>
      <button class="chip" part="chip" data-card="context" type="button" aria-expanded="false">
        <svg class="ctx-ring" viewBox="0 0 16 16">
          <circle cx="8" cy="8" r="5.5" fill="none" stroke="var(--pulse-ring-track, rgba(128,128,128,0.25))" stroke-width="2"></circle>
          <circle cx="8" cy="8" r="5.5" fill="none" stroke="var(--pulse-accent, #d6493f)" stroke-width="2" stroke-dasharray="34.5" stroke-dashoffset="24" stroke-linecap="round" transform="rotate(-90 8 8)"></circle>
        </svg>
        <span class="dim">Ctx</span>
        <strong>28%</strong>
        <span class="dim">142K/512K</span>
      </button>
    </div>
    <div id="speed-card" part="card" hidden>
      <div class="speed-head">
        <div>
          <div class="speed-hero-label">Antigrative Dashboard // 实时链路遥测</div>
          <div class="speed-rate-row">
            <strong id="latest-rate">84.6</strong>
            <span class="speed-unit">tok/s</span>
          </div>
        </div>
        <span class="speed-unit">首字 0.42s</span>
      </div>
      <dl class="stats-grid">
        <div><dt>峰值速率</dt><dd>118.4/s</dd></div>
        <div><dt>Prompt 缓存</dt><dd>96.4%</dd></div>
        <div><dt>上下文占用</dt><dd>142K</dd></div>
      </dl>
    </div>
  `;
  card.appendChild(pulseHost);
}

function mountPrismStage(): void {
  // Strictly zero DataPack elements
  const docEl = document.documentElement;
  docEl.setAttribute('data-ag-prism', '1');
  docEl.setAttribute('data-ag-cs-style', '1');
  docEl.setAttribute('data-ag-cs-palette', 'host');
  docEl.setAttribute('data-ag-cs-theme', 'dark');

  // Update main workspace text to reflect Mode B (Obsidian Prism standalone compatibility)
  const setText = (id: string, text: string): void => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };
  setText('sc-sidebar-mode-btn', 'Obsidian Prism 面板');
  setText('sc-active-conv', 'Obsidian Prism 独立兼容适配');
  setText('sc-mode-tag', 'MODE: OBSIDIAN_PRISM_STANDALONE');
  setText('sc-directive-body', '未加载《数据显示优化》拓展包：验证 Obsidian Prism (v1.0.9+) 宿主色板透传、Prism Dock Shadow DOM 换肤、512K 上下文瓶与深浅双极自动跟随。');
  setText('sc-tool-sig', 'syncObsidianPrismInterop :: host-palette-bridge');
  setText('sc-tool-meta', '[standalone] · palette="host" · zero data-pack');
  setText('sc-resp-heading', 'Obsidian Prism 无侵入共生适配');
  setText('sc-resp-para', '在未安装任何遥测拓展包的纯正环境下，Ad Astra 自动接管棱镜光学表面、右侧 Prism Dock 抽屉及极性类名，跟随六套孤星主题无缝翻转。');
  setText('sc-code-title', 'prism-interop.ts');

  const tableBody = document.getElementById('sc-table-body');
  if (tableBody) {
    tableBody.innerHTML = `
      <tr><td>Prism Dock (Ch20)</td><td>[data-testid="ag-prism-dock-host"]</td><td>#adastra-prism-dock-compat</td><td>[SYNCED]</td></tr>
      <tr><td>Optics &amp; Context Vial</td><td>--ag-prism-* / --_sb</td><td>palette: "host" + Light/Dark</td><td>[ADAPTED]</td></tr>
    `;
  }
  const codeBlock = document.getElementById('sc-code-block');
  if (codeBlock) {
    codeBlock.innerHTML = `<span class="token keyword">export function</span> <span class="token function">syncObsidianPrismInterop</span>(enabled, preset) {
  syncPrismDockTheme(enabled, preset); <span class="token comment">// light &lt;-&gt; dark auto-follow</span>
  syncPrismDockShadowStyle(enabled, preset); <span class="token comment">// Shadow DOM token bridge</span>
}`;
  }

  // Enable subtle bottom conv-aura
  document.getElementById('sc-conv-aura-host')?.removeAttribute('hidden');

  // Topbar Prism Trigger Pill ([data-testid="ag-prism-dock-trigger"])
  const menuBar = document.getElementById('sc-title-menu-bar');
  if (menuBar) {
    prismTriggerBtn = document.createElement('button');
    prismTriggerBtn.type = 'button';
    prismTriggerBtn.setAttribute('data-testid', 'ag-prism-dock-trigger');
    prismTriggerBtn.setAttribute('data-dock-open', '1');
    prismTriggerBtn.setAttribute('aria-label', 'Obsidian Prism Dock');
    prismTriggerBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><polygon points="8,1.5 14,8 8,14.5 2,8"></polygon><line x1="8" y1="1.5" x2="8" y2="14.5"></line></svg>`;
    menuBar.appendChild(prismTriggerBtn);
  }

  // Composer Obsidian Prism widgets (Rim Glow, Pixel Mascots, Effort Bar, 512K Context Vial)
  const card = document.getElementById('sc-composer-card');
  if (card) {
    card.classList.add('sc-prism-rim-frame');
    const rim = document.createElement('div');
    rim.className = 'sc-prism-rim-glow';
    card.prepend(rim);

    // Retro pixel mascot duo (Orange + Purple companions)
    const mascots = document.createElement('div');
    mascots.className = 'sc-prism-mascots';
    mascots.innerHTML = `
      <svg class="sc-mascot-svg" viewBox="0 0 12 11" shape-rendering="crispEdges">
        <rect x="2" y="1" width="2" height="2" fill="#e67e45"/>
        <rect x="8" y="1" width="2" height="2" fill="#e67e45"/>
        <rect x="2" y="3" width="8" height="6" fill="#eb8a44"/>
        <rect x="3" y="5" width="2" height="2" fill="#181a1f"/>
        <rect x="7" y="5" width="2" height="2" fill="#181a1f"/>
        <rect x="3" y="9" width="2" height="2" fill="#c9652d"/>
        <rect x="7" y="9" width="2" height="2" fill="#c9652d"/>
      </svg>
      <svg class="sc-mascot-svg" viewBox="0 0 12 11" shape-rendering="crispEdges">
        <rect x="2" y="1" width="2" height="2" fill="#8b6fe6"/>
        <rect x="8" y="1" width="2" height="2" fill="#8b6fe6"/>
        <rect x="2" y="3" width="8" height="6" fill="#9a7ff2"/>
        <rect x="3" y="5" width="2" height="2" fill="#ffffff"/>
        <rect x="7" y="5" width="2" height="2" fill="#ffffff"/>
        <rect x="4" y="5" width="1" height="2" fill="#181a1f"/>
        <rect x="8" y="5" width="1" height="2" fill="#181a1f"/>
        <rect x="3" y="9" width="2" height="2" fill="#6f53cc"/>
        <rect x="7" y="9" width="2" height="2" fill="#6f53cc"/>
      </svg>
    `;
    card.appendChild(mascots);
  }

  const rightSlot = document.getElementById('sc-composer-right');
  const sendBtn = rightSlot?.querySelector('[data-testid="input-send-button"]');
  if (rightSlot && sendBtn) {
    const effort = document.createElement('div');
    effort.className = 'ces-ag-effort-row';
    effort.setAttribute('data-ag-orch-p', '1');
    effort.innerHTML = `
      <span>EFFORT</span>
      <span class="ag-cs-orch-track">
        <span class="sc-orch-dot is-lit"></span>
        <span class="sc-orch-dot is-lit"></span>
        <span class="sc-orch-dot is-lit"></span>
        <span class="sc-orch-dot"></span>
      </span>
      <span class="ag-cs-orch-value">HIGH</span>
    `;

    const vial = document.createElement('div');
    vial.className = 'sc-prism-vial-btn';
    vial.innerHTML = `
      <span class="sc-vial-glass"><span class="sc-vial-fluid"></span></span>
      <span>142K / 512K · 28%</span>
    `;

    rightSlot.insertBefore(effort, sendBtn);
    rightSlot.insertBefore(vial, sendBtn);
  }

  // Wire mock __agPrism + __agPrismDockStore so real Ad Astra prism-interop.ts drives updates
  const dockStoreState: { config: Record<string, unknown>; themeOverride: string; resolvedTheme: string } = {
    config: { palette: 'host', themeOverride: 'dark' },
    themeOverride: 'dark',
    resolvedTheme: 'dark',
  };
  const win = window as unknown as Record<string, unknown>;
  win.__agPrism = {
    saveSettingsBatch: (patch: Record<string, unknown>) => {
      Object.assign(dockStoreState.config, patch);
      if (typeof patch.themeOverride === 'string') {
        docEl.setAttribute('data-ag-cs-theme', patch.themeOverride);
        docEl.setAttribute('data-ag-cs-theme-override', patch.themeOverride);
      }
    },
    sync: () => undefined,
    syncHostEnhancer: () => undefined,
  };
  win.__agPrismDockStore = {
    getState: () => dockStoreState,
    syncFromShell: (payload: Record<string, unknown>) => {
      if (typeof payload.resolvedTheme === 'string') {
        dockStoreState.resolvedTheme = payload.resolvedTheme;
        dockStoreState.themeOverride = payload.resolvedTheme;
        docEl.setAttribute('data-ag-cs-theme', payload.resolvedTheme);
        docEl.setAttribute('data-ag-cs-theme-override', payload.resolvedTheme);
      }
    },
  };

  // Mount Right-Hand Prism Dock ([data-testid="ag-prism-dock-host"]) with open Shadow DOM
  const portal = document.getElementById('ag-prism-overlay-portal');
  if (portal) {
    prismDockHost = document.createElement('div');
    prismDockHost.setAttribute('data-testid', 'ag-prism-dock-host');
    prismDockHost.setAttribute('data-theme', 'dark');
    const sr = prismDockHost.attachShadow({ mode: 'open' });
    sr.innerHTML = `
      <style>
        :host { display: block; height: 100%; font-family: var(--font-sans, system-ui, sans-serif); }
        .dock-drawer {
          display: flex;
          flex-direction: column;
          width: 392px;
          height: 100%;
          box-shadow: var(--dock-shadow);
          box-sizing: border-box;
        }
        .dock-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 13px 16px 11px;
        }
        .dock-title {
          font-size: 13.5px;
          font-weight: 700;
        }
        .micro-badge {
          padding: 2px 7px;
          border-radius: 999px;
          font-size: 10px;
          font-family: var(--font-mono, monospace);
          font-weight: 600;
        }
        .dock-body {
          display: flex;
          flex: 1;
          min-height: 0;
        }
        .dock-rail {
          width: 96px;
          padding: 10px 8px;
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .rail-btn {
          padding: 7px 8px;
          border: none;
          background: transparent;
          color: var(--ink-secondary);
          font-size: 11.5px;
          text-align: left;
          cursor: pointer;
        }
        .dock-content {
          flex: 1;
          padding: 12px 14px;
          display: flex;
          flex-direction: column;
          gap: 11px;
          overflow: hidden;
        }
        .dock-card {
          padding: 11px 12px;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .dock-section-title {
          font-size: 12px;
          font-weight: 700;
        }
        .dock-section-sub {
          font-size: 11px;
          line-height: 1.45;
        }
        .seg-group {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          padding: 3px;
          gap: 3px;
        }
        .seg-btn {
          padding: 5px 6px;
          border: none;
          background: transparent;
          color: var(--ink-secondary);
          font-size: 11px;
          font-weight: 600;
          text-align: center;
        }
        .ctrl-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }
        .ctrl-label {
          font-size: 11.5px;
          font-weight: 600;
        }
        .prism-switch {
          width: 34px;
          height: 18px;
          border-radius: 999px;
          position: relative;
        }
        .prism-switch::after {
          content: "";
          position: absolute;
          top: 2px;
          right: 2px;
          width: 14px;
          height: 14px;
          border-radius: 50%;
          background: #ffffff;
        }
        .dock-notice-soft {
          padding: 8px 10px;
          font-size: 11px;
          line-height: 1.45;
        }
        .dock-btn-primary {
          padding: 8px 12px;
          font-size: 11.5px;
          font-weight: 700;
          text-align: center;
        }
      </style>
      <div class="dock-drawer">
        <div class="dock-head">
          <span class="dock-title">Obsidian Prism · v1.0.9</span>
          <span class="micro-badge">HOST PALETTE</span>
        </div>
        <div class="dock-body">
          <div class="dock-rail">
            <div class="rail-btn is-active" aria-selected="true">外观色板</div>
            <div class="rail-btn">工作区</div>
            <div class="rail-btn">光学遥测</div>
            <div class="rail-btn">壁纸引擎</div>
            <div class="rail-btn">像素桌宠</div>
            <div class="rail-btn">系统信息</div>
          </div>
          <div class="dock-content">
            <div class="dock-card">
              <div class="dock-section-title">宿主色板透传 (Ch1 / Host Sync)</div>
              <div class="dock-section-sub">自动响应 Ad Astra 六阶段色板与浅/深极性切换，无遥测插件冲突</div>
              <div class="seg-group">
                <span class="seg-btn is-active">Host</span>
                <span class="seg-btn">Obsidian</span>
                <span class="seg-btn">Alabaster</span>
              </div>
            </div>
            <div class="dock-card">
              <div class="dock-section-title">光学组件与上下文遥测</div>
              <div class="ctrl-row">
                <span class="ctrl-label">512K 上下文试剂瓶</span>
                <div class="prism-switch is-on" aria-checked="true"></div>
              </div>
              <div class="ctrl-row">
                <span class="ctrl-label">Orchestrator 力度星轨</span>
                <div class="prism-switch is-on" aria-checked="true"></div>
              </div>
              <div class="ctrl-row">
                <span class="ctrl-label">像素伴侣双桌宠</span>
                <div class="prism-switch is-on" aria-checked="true"></div>
              </div>
            </div>
            <div class="dock-notice-soft">
              已由 <strong>prism-interop.ts</strong> 自动注入 Shadow DOM 兼容令牌与棱镜流光滤镜（无拓展包模式）
            </div>
            <div class="dock-btn-primary">已与 LONE TRAIL 宿主同步</div>
          </div>
        </div>
      </div>
    `;
    portal.appendChild(prismDockHost);
  }
}

async function bootShowcase(): Promise<void> {
  if (mode === 'prism') {
    mountPrismStage();
  } else {
    mountDataPackStage();
  }

  // Import real Ad Astra runtime AFTER mock host DOM is mounted
  await import('@ad-astra/host-overlay');
  const api = (window as unknown as { __AD_ASTRA__?: any }).__AD_ASTRA__;
  if (!api) {
    throw new Error('__AD_ASTRA__ failed to initialize in showcase stage');
  }

  if (skipBoot) {
    api.dismissBoot?.();
  }

  const updateLabels = (presetId: PhaseId): void => {
    const titleEl = document.getElementById('sc-mission-title');
    if (titleEl) {
      titleEl.textContent = `${PHASE_LABELS[presetId]} · ${mode === 'prism' ? 'OBSIDIAN PRISM COMPAT' : 'DATA PACK DOCKED'}`;
    }
    const pillEl = document.getElementById('sc-phase-pill');
    if (pillEl) {
      pillEl.textContent = PHASE_LABELS[presetId].split(' // ')[0];
    }
  };

  api.setPreset(initialPhase);
  api.setActivityState('active');
  updateLabels(initialPhase);

  const showcaseApi: ShowcaseApi = {
    mode,
    setPhase: (phaseId: PhaseId, withShockwave = true) => {
      api.setPreset(phaseId);
      if (withShockwave) {
        // setPreset already invokes sync(true) -> playPhaseWave; keep deterministic streaming active
        api.setActivityState('active');
      }
      updateLabels(phaseId);
    },
    setPopover: (open: boolean) => {
      if (!pulseShadow) return;
      const card = pulseShadow.getElementById('speed-card');
      const speedChip = pulseShadow.querySelector('[data-card="speed"]');
      if (card) {
        if (open) {
          card.removeAttribute('hidden');
        } else {
          card.setAttribute('hidden', 'true');
        }
      }
      speedChip?.setAttribute('aria-expanded', open ? 'true' : 'false');
    },
    setDockOpen: (open: boolean) => {
      if (prismDockHost) {
        prismDockHost.style.display = open ? 'block' : 'none';
      }
      if (prismTriggerBtn) {
        prismTriggerBtn.setAttribute('data-dock-open', open ? '1' : '0');
      }
      if (open) {
        document.documentElement.setAttribute('data-ag-cs-style', '1');
      }
    },
    setStreaming: (streaming: boolean) => {
      api.setActivityState(streaming ? 'active' : 'nominal');
    },
    setPointer: (nx: number, ny: number) => {
      const x = Math.round(window.innerWidth * (0.5 + nx * 0.3));
      const y = Math.round(window.innerHeight * (0.5 + ny * 0.3));
      window.dispatchEvent(new MouseEvent('mousemove', { clientX: x, clientY: y }));
    },
    getPhase: (): PhaseId => {
      const st = api.getState?.();
      return (st?.preset as PhaseId) || initialPhase;
    },
  };

  (window as unknown as { __SHOWCASE__?: ShowcaseApi }).__SHOWCASE__ = showcaseApi;
}

void bootShowcase();
