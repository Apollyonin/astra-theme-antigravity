(() => {
  'use strict';

  const BOOT_SESSION_KEY = 'astra:booted:v1';
  const START_TS = Date.now();

  const state = {
    active: false,
    manualState: null, // null | 'nominal' | 'active'
    lastTheme: null,
    tickTimer: 0,
    bootTimers: [],
    beamTimer: 0,
    pctTimer: 0,
    escBound: false,
  };

  function clearBootTimers() {
    while (state.bootTimers.length) {
      window.clearTimeout(state.bootTimers.pop());
    }
    if (state.pctTimer) {
      window.clearInterval(state.pctTimer);
      state.pctTimer = 0;
    }
  }

  function formatMET(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const h = String(Math.floor(total / 3600)).padStart(2, '0');
    const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
    const s = String(total % 60).padStart(2, '0');
    return 'T+' + h + ':' + m + ':' + s;
  }

  function isPrefersReducedMotion() {
    try {
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (_) {
      return false;
    }
  }

  function detectComposerStreaming() {
    if (state.manualState) return state.manualState === 'active';
    const composer = document.querySelector('.surface-composer');
    if (!composer) return false;
    return !!composer.querySelector('button[aria-label*="Stop"], button[aria-label*="停止"], button[data-testid="input-stop-button"]');
  }

  function mountHudLayer() {
    if (document.getElementById('astra-hud-layer')) return;
    if (!document.body) return;

    const hud = document.createElement('div');
    hud.id = 'astra-hud-layer';
    hud.className = 'notranslate';
    hud.setAttribute('aria-hidden', 'true');
    hud.innerHTML =
      '<svg class="astra-hud-astrolabe" viewBox="0 0 480 480" fill="none">' +
        '<g class="astra-orbit-ccw">' +
          '<circle cx="240" cy="240" r="218" stroke="currentColor" stroke-width="1" stroke-dasharray="6 8"/>' +
          '<circle cx="240" cy="240" r="184" stroke="currentColor" stroke-width="0.9"/>' +
          '<line x1="240" y1="10" x2="240" y2="470" stroke="currentColor" stroke-width="0.7" stroke-dasharray="3 9"/>' +
          '<line x1="10" y1="240" x2="470" y2="240" stroke="currentColor" stroke-width="0.7" stroke-dasharray="3 9"/>' +
        '</g>' +
        '<g class="astra-orbit-cw">' +
          '<ellipse cx="240" cy="240" rx="205" ry="96" transform="rotate(-28 240 240)" stroke="currentColor" stroke-width="1" stroke-dasharray="10 5"/>' +
          '<ellipse class="astra-orbit-accent" cx="240" cy="240" rx="154" ry="62" transform="rotate(24 240 240)" stroke="currentColor" stroke-width="1.1"/>' +
          '<circle class="astra-orbit-accent" cx="385" cy="186" r="4.5" fill="currentColor"/>' +
          '<circle cx="240" cy="240" r="118" stroke="currentColor" stroke-width="0.8" stroke-dasharray="2 6"/>' +
        '</g>' +
        '<circle cx="240" cy="240" r="3.5" stroke="currentColor" stroke-width="1.2"/>' +
      '</svg>' +
      '<div class="astra-hud-fiducial tl">+ 01 // ORBITAL DECK</div>' +
      '<div class="astra-hud-fiducial bl">RL-ASTRA // LONE TRAIL</div>' +
      '<div class="astra-hud-fiducial br">ALT 408.2 KM // INCL 51.6° +</div>' +
      '<div class="astra-hud-ruler"></div>';
    document.body.appendChild(hud);
  }

  function unmountHudLayer() {
    const hud = document.getElementById('astra-hud-layer');
    if (hud) hud.remove();
  }

  function mountTelemetryPill() {
    const titleMenuBar = document.querySelector('[data-testid="title-menu-bar"]');
    if (!titleMenuBar) return;

    let pill = document.getElementById('astra-telemetry-pill');
    if (!pill) {
      pill = document.createElement('div');
      pill.id = 'astra-telemetry-pill';
      pill.className = 'notranslate';
      pill.setAttribute('data-state', 'nominal');
      pill.innerHTML =
        '<span class="astra-tp-led" aria-hidden="true"></span>' +
        '<span class="astra-tp-status">NOMINAL</span>' +
        '<span class="astra-tp-sep">//</span>' +
        '<span class="astra-tp-clock">T+00:00:00</span>' +
        '<button type="button" class="astra-tp-boot" title="重播孤星启动序列 (Lone Trail Boot)">▶ BOOT</button>';
      const bootBtn = pill.querySelector('.astra-tp-boot');
      if (bootBtn) {
        bootBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          playBootSplash();
        });
      }
    }

    if (pill.parentElement !== titleMenuBar) {
      titleMenuBar.appendChild(pill);
    }
    updateTelemetryTick();
  }

  function unmountTelemetryPill() {
    const pill = document.getElementById('astra-telemetry-pill');
    if (pill) pill.remove();
  }

  function updateTelemetryTick() {
    if (!state.active) return;
    // Re-attach if host React re-rendered title-menu-bar
    const existing = document.getElementById('astra-telemetry-pill');
    const titleMenuBar = document.querySelector('[data-testid="title-menu-bar"]');
    if (!existing && titleMenuBar) {
      mountTelemetryPill();
      return;
    }
    if (!existing) return;

    const streaming = detectComposerStreaming();
    const nextState = streaming ? 'active' : 'nominal';
    if (existing.getAttribute('data-state') !== nextState) {
      existing.setAttribute('data-state', nextState);
      const statusEl = existing.querySelector('.astra-tp-status');
      if (statusEl) statusEl.textContent = streaming ? 'TX ACTIVE' : 'NOMINAL';
    }
    const clockEl = existing.querySelector('.astra-tp-clock');
    if (clockEl) {
      clockEl.textContent = formatMET(Date.now() - START_TS);
    }
  }

  function startTicker() {
    if (state.tickTimer) return;
    state.tickTimer = window.setInterval(updateTelemetryTick, 1000);
  }

  function stopTicker() {
    if (state.tickTimer) {
      window.clearInterval(state.tickTimer);
      state.tickTimer = 0;
    }
  }

  function playSwitchBeam() {
    if (isPrefersReducedMotion() || !document.body) return;
    const old = document.getElementById('astra-switch-beam');
    if (old) old.remove();
    if (state.beamTimer) window.clearTimeout(state.beamTimer);

    const beam = document.createElement('div');
    beam.id = 'astra-switch-beam';
    beam.className = 'notranslate';
    beam.setAttribute('aria-hidden', 'true');
    document.body.appendChild(beam);
    state.beamTimer = window.setTimeout(() => {
      beam.remove();
      state.beamTimer = 0;
    }, 460);
  }

  function dismissBootSplash(immediate) {
    clearBootTimers();
    const root = document.getElementById('astra-splash-root');
    if (!root) return;
    if (immediate || isPrefersReducedMotion()) {
      root.remove();
      return;
    }
    if (root.classList.contains('astra-exiting')) return;
    root.classList.add('astra-exiting');
    const cleanup = window.setTimeout(() => {
      if (root.parentElement) root.remove();
    }, 660);
    state.bootTimers.push(cleanup);
  }

  function bindGlobalEsc() {
    if (state.escBound) return;
    state.escBound = true;
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && document.getElementById('astra-splash-root')) {
        e.preventDefault();
        dismissBootSplash(false);
      }
    }, true);
    document.addEventListener('visibilitychange', () => {
      document.documentElement.classList.toggle('astra-paused', document.hidden);
    });
  }

  function playBootSplash() {
    if (!document.body) return;
    clearBootTimers();
    const prev = document.getElementById('astra-splash-root');
    if (prev) prev.remove();

    try { sessionStorage.setItem(BOOT_SESSION_KEY, '1'); } catch (_) {}

    const root = document.createElement('div');
    root.id = 'astra-splash-root';
    root.className = 'notranslate';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'ASTRA Lone Trail Boot Sequence');
    root.innerHTML =
      '<div class="astra-curtain astra-curtain-top"></div>' +
      '<div class="astra-curtain astra-curtain-bot"></div>' +
      '<div class="astra-splash-scan" aria-hidden="true"></div>' +
      '<div class="astra-splash-corner tl"><strong>RL-OPTICS // SEQ 01</strong><br>28.5729°N 80.6490°W</div>' +
      '<div class="astra-splash-corner tr">ORBITAL WORKSPACE<br><strong>FAR-SIGHT BUS v0.1</strong></div>' +
      '<div class="astra-splash-corner bl">RHINE LAB TELEMETRY ARCHITECTURE</div>' +
      '<button type="button" class="astra-splash-skip">[ SKIP // ESC ]</button>' +
      '<div class="astra-splash-stage">' +
        '<svg class="astra-splash-svg" viewBox="0 0 180 180" fill="none" aria-hidden="true">' +
          '<circle class="astra-draw-ring" cx="90" cy="90" r="76" stroke="#4b9cd3" stroke-width="1.2" stroke-dasharray="5 5"/>' +
          '<circle class="astra-draw-ring" cx="90" cy="90" r="56" stroke="#ebe8de" stroke-opacity="0.45" stroke-width="1"/>' +
          '<ellipse class="astra-draw-ellipse" cx="90" cy="90" rx="72" ry="28" transform="rotate(-26 90 90)" stroke="#ff5e2b" stroke-width="1.6"/>' +
          '<ellipse class="astra-draw-ellipse" cx="90" cy="90" rx="64" ry="22" transform="rotate(32 90 90)" stroke="#eab348" stroke-width="1" stroke-opacity="0.75"/>' +
          '<line class="astra-draw-axis" x1="12" y1="90" x2="168" y2="90" stroke="#ebe8de" stroke-opacity="0.28" stroke-width="0.9"/>' +
          '<line class="astra-draw-axis" x1="90" y1="12" x2="90" y2="168" stroke="#ebe8de" stroke-opacity="0.28" stroke-width="0.9"/>' +
          '<circle cx="90" cy="90" r="5" fill="#ff5e2b"/>' +
          '<circle cx="151" cy="60" r="3.5" fill="#4b9cd3"/>' +
        '</svg>' +
        '<div class="astra-splash-brand">' +
          '<div class="astra-splash-kicker">MISSION CONTROL // LONE TRAIL</div>' +
          '<div class="astra-splash-title">ASTR<span>A</span></div>' +
          '<div class="astra-splash-epigraph">从来没有人质疑日升月落</div>' +
        '</div>' +
        '<div class="astra-splash-logs">' +
          '<div class="astra-log-line"><span class="astra-log-tag">[OK]</span><span class="astra-log-msg">RHINE-OPTICS MATRIX</span><span class="astra-log-val">LOCKED</span></div>' +
          '<div class="astra-log-line"><span class="astra-log-tag">[OK]</span><span class="astra-log-msg">GYROSCOPIC DRAFTING GRID</span><span class="astra-log-val">CALIBRATED</span></div>' +
          '<div class="astra-log-line"><span class="astra-log-tag">[OK]</span><span class="astra-log-msg">ORBITAL BUS LINK</span><span class="astra-log-val">NOMINAL</span></div>' +
          '<div class="astra-log-line"><span class="astra-log-tag">[OK]</span><span class="astra-log-msg">TELEMETRY STREAM</span><span class="astra-log-val">READY</span></div>' +
        '</div>' +
        '<div class="astra-splash-progress-wrap">' +
          '<div class="astra-splash-progress-meta"><span>IGNITION SEQUENCE</span><span id="astra-splash-pct">000%</span></div>' +
          '<div class="astra-splash-progress-track"><div class="astra-splash-progress-bar"></div></div>' +
        '</div>' +
      '</div>';

    root.addEventListener('click', (e) => {
      if (e.target instanceof Element && e.target.closest('.astra-splash-logs')) return;
      dismissBootSplash(false);
    });
    const skipBtn = root.querySelector('.astra-splash-skip');
    if (skipBtn) {
      skipBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        dismissBootSplash(false);
      });
    }

    document.body.appendChild(root);

    const pctEl = root.querySelector('#astra-splash-pct');
    if (isPrefersReducedMotion()) {
      if (pctEl) pctEl.textContent = '100%';
      state.bootTimers.push(window.setTimeout(() => dismissBootSplash(true), 320));
      return;
    }

    const t0 = Date.now();
    const duration = 1550;
    state.pctTimer = window.setInterval(() => {
      const p = Math.min(100, Math.floor(((Date.now() - t0 - 250) / duration) * 100));
      if (pctEl) pctEl.textContent = String(Math.max(0, p)).padStart(3, '0') + '%';
      if (p >= 100 && state.pctTimer) {
        window.clearInterval(state.pctTimer);
        state.pctTimer = 0;
      }
    }, 45);

    state.bootTimers.push(window.setTimeout(() => dismissBootSplash(false), 2450));
  }

  function sync(themeId) {
    bindGlobalEsc();
    const isAstra = themeId === 'astra';
    const prev = state.lastTheme;
    state.lastTheme = themeId;

    if (isAstra) {
      state.active = true;
      mountHudLayer();
      mountTelemetryPill();
      startTicker();

      let alreadyBooted = false;
      try { alreadyBooted = sessionStorage.getItem(BOOT_SESSION_KEY) === '1'; } catch (_) {}

      if (!alreadyBooted) {
        playBootSplash();
      } else if (prev !== null && prev !== 'astra') {
        playSwitchBeam();
      }
    } else {
      state.active = false;
      stopTicker();
      unmountHudLayer();
      unmountTelemetryPill();
      dismissBootSplash(true);
      const beam = document.getElementById('astra-switch-beam');
      if (beam) beam.remove();
    }
  }

  function setState(next) {
    if (next === 'active' || next === 'nominal') {
      state.manualState = next;
    } else {
      state.manualState = null;
    }
    updateTelemetryTick();
  }

  window.__AGY_ASTRA__ = {
    version: '0.1.0-preview',
    sync,
    replayBoot: playBootSplash,
    dismissBoot: () => dismissBootSplash(false),
    setState,
  };
})();
