(() => {
  'use strict';

  const STATE_KEY = 'astra-engine:state:v1';
  const BOOT_SESSION_KEY = 'astra-engine:booted:v1';
  const START_TS = Date.now();

  const FALLBACK_PRESETS = [
    {
      id: 'lonetrail',
      code: 'RL-LT // 01',
      name: '孤星 · 朱红轨道',
      short: '孤星',
      dot: '#e04f1f',
      epigraph: '从来没有人质疑日升月落',
      titlebar: { light: ['#e2dfd3', '#14171a'], dark: ['#080b0f', '#ebe8de'] }
    },
    {
      id: 'energy',
      code: 'RL-EN // 02',
      name: '能源科 · 琥珀裂变',
      short: '能源',
      dot: '#c97a10',
      epigraph: '群星的引力终将跨越地平线',
      titlebar: { light: ['#e5dfd2', '#171512'], dark: ['#090a0d', '#ede7d8'] }
    },
    {
      id: 'ecology',
      code: 'RL-EC // 03',
      name: '生态科 · 穹顶冷翠',
      short: '生态',
      dot: '#1f7a5c',
      epigraph: '也没有人质疑万物生长',
      titlebar: { light: ['#dde3dc', '#131a16'], dark: ['#080d0b', '#e3ebe5'] }
    },
    {
      id: 'structural',
      code: 'RL-ST // 04',
      name: '结构科 · 钛灰银翼',
      short: '结构',
      dot: '#385c82',
      epigraph: '以精密尺度丈量高空与穹顶',
      titlebar: { light: ['#dfe2e6', '#13171d'], dark: ['#080b10', '#e4e8ee'] }
    }
  ];

  const PRESETS = (typeof ASTRA_PRESETS !== 'undefined' && Array.isArray(ASTRA_PRESETS) && ASTRA_PRESETS.length)
    ? ASTRA_PRESETS
    : FALLBACK_PRESETS;
  const PRESET_MAP = new Map(PRESETS.map((p) => [p.id, p]));

  const DEFAULT_CFG = {
    enabled: true,
    preset: PRESETS[0].id,
    polarity: 'auto', // 'auto' | 'dark' | 'light'
    hud: true,
    bootOnStart: true,
    sound: false
  };

  let cfg = loadConfig();
  let lastTitleBarKey = '';
  let manualActivity = null; // null | 'nominal' | 'active'
  let tickTimer = 0;
  let beamTimer = 0;
  let pctTimer = 0;
  let bootTimers = [];
  let audioCtx = null;
  let observersBound = false;

  function loadConfig() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (!raw) return Object.assign({}, DEFAULT_CFG);
      const parsed = JSON.parse(raw);
      return {
        enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
        preset: PRESET_MAP.has(parsed.preset) ? parsed.preset : PRESETS[0].id,
        polarity: ['auto', 'dark', 'light'].includes(parsed.polarity) ? parsed.polarity : 'auto',
        hud: typeof parsed.hud === 'boolean' ? parsed.hud : true,
        bootOnStart: typeof parsed.bootOnStart === 'boolean' ? parsed.bootOnStart : true,
        sound: typeof parsed.sound === 'boolean' ? parsed.sound : false
      };
    } catch (_) {
      return Object.assign({}, DEFAULT_CFG);
    }
  }

  function saveConfig() {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(cfg));
    } catch (_) {}
  }

  function isHostDarkMode() {
    const b = document.body;
    const h = document.documentElement;
    return !!(
      (b && (b.classList.contains('theme-dark') || b.classList.contains('dark'))) ||
      (h && (h.classList.contains('dark') || h.getAttribute('data-theme') === 'dark'))
    );
  }

  function isEffectiveDark() {
    if (cfg.polarity === 'dark') return true;
    if (cfg.polarity === 'light') return false;
    return isHostDarkMode();
  }

  function isPrefersReducedMotion() {
    try {
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (_) {
      return false;
    }
  }

  function formatMET(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const h = String(Math.floor(total / 3600)).padStart(2, '0');
    const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
    const s = String(total % 60).padStart(2, '0');
    return 'T+' + h + ':' + m + ':' + s;
  }

  function playRelaySound(kind) {
    if (!cfg.sound) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') void audioCtx.resume();
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = kind === 'boot' ? 'triangle' : 'square';
      if (kind === 'boot') {
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(640, now + 0.14);
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.23);
      } else {
        osc.frequency.setValueAtTime(kind === 'on' ? 780 : 520, now);
        gain.gain.setValueAtTime(0.03, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.05);
      }
    } catch (_) {}
  }

  function syncTitleBarOverlay() {
    if (!cfg.enabled) return;
    const api = window.electronNative && typeof window.electronNative.setTitleBarOverlay === 'function'
      ? window.electronNative
      : null;
    if (!api) return;
    const preset = PRESET_MAP.get(cfg.preset) || PRESETS[0];
    const dark = isEffectiveDark();
    const key = preset.id + ':' + (dark ? 'd' : 'l');
    if (key === lastTitleBarKey) return;
    lastTitleBarKey = key;
    const pair = (preset.titlebar || PRESETS[0].titlebar)[dark ? 'dark' : 'light'];
    try {
      void api.setTitleBarOverlay({ color: pair[0], symbolColor: pair[1] });
    } catch (_) {}
  }

  function clearBootTimers() {
    while (bootTimers.length) {
      window.clearTimeout(bootTimers.pop());
    }
    if (pctTimer) {
      window.clearInterval(pctTimer);
      pctTimer = 0;
    }
  }

  function mountHudLayer() {
    if (!cfg.enabled || !cfg.hud || !document.body) {
      unmountHudLayer();
      return;
    }
    if (document.getElementById('astra-hud-layer')) return;
    const preset = PRESET_MAP.get(cfg.preset) || PRESETS[0];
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
      '<div class="astra-hud-fiducial bl">' + preset.code + ' // ASTRA ENGINE</div>' +
      '<div class="astra-hud-fiducial br">ALT 408.2 KM // INCL 51.6° +</div>' +
      '<div class="astra-hud-ruler"></div>';
    document.body.appendChild(hud);
  }

  function unmountHudLayer() {
    const hud = document.getElementById('astra-hud-layer');
    if (hud) hud.remove();
  }

  function updateHudCode() {
    const bl = document.querySelector('#astra-hud-layer .astra-hud-fiducial.bl');
    if (!bl) return;
    const preset = PRESET_MAP.get(cfg.preset) || PRESETS[0];
    bl.textContent = preset.code + ' // ASTRA ENGINE';
  }

  function detectComposerStreaming() {
    if (manualActivity) return manualActivity === 'active';
    const composer = document.querySelector('.surface-composer');
    if (!composer) return false;
    return !!composer.querySelector('button[aria-label*="Stop"], button[aria-label*="停止"], button[data-testid="input-stop-button"]');
  }

  function mountTelemetryPill() {
    const bar = document.querySelector('[data-testid="title-menu-bar"]');
    if (!bar) return;
    let pill = document.getElementById('astra-telemetry-pill');
    if (!pill) {
      pill = document.createElement('div');
      pill.id = 'astra-telemetry-pill';
      pill.className = 'notranslate';
      pill.title = '打开 ASTRA 飞控控制台 (Alt+Shift+A 开关引擎)';
      pill.innerHTML =
        '<span class="astra-tp-led" aria-hidden="true"></span>' +
        '<span class="astra-tp-code">ASTRA</span>' +
        '<span class="astra-tp-sep">//</span>' +
        '<span class="astra-tp-clock">T+00:00:00</span>' +
        '<button type="button" class="astra-tp-boot" title="重播孤星启动序列 (Alt+Shift+B)">▶ BOOT</button>';
      pill.addEventListener('click', (e) => {
        if (e.target instanceof Element && e.target.closest('.astra-tp-boot')) return;
        e.stopPropagation();
        toggleControlPanel(pill);
      });
      const bootBtn = pill.querySelector('.astra-tp-boot');
      if (bootBtn) {
        bootBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!cfg.enabled) {
            setEnabled(true, true);
          }
          playBootSplash();
        });
      }
    }
    if (pill.parentElement !== bar) {
      bar.appendChild(pill);
    }
    refreshPillView();
  }

  function refreshPillView() {
    const pill = document.getElementById('astra-telemetry-pill');
    if (!pill) return;
    const preset = PRESET_MAP.get(cfg.preset) || PRESETS[0];
    const streaming = cfg.enabled && detectComposerStreaming();
    pill.setAttribute('data-enabled', cfg.enabled ? 'on' : 'off');
    pill.setAttribute('data-state', streaming ? 'active' : 'nominal');
    const codeEl = pill.querySelector('.astra-tp-code');
    if (codeEl) {
      codeEl.textContent = cfg.enabled ? ('ASTRA·' + preset.short) : 'ASTRA·OFF';
    }
    const clockEl = pill.querySelector('.astra-tp-clock');
    if (clockEl) {
      clockEl.textContent = formatMET(Date.now() - START_TS);
    }
  }

  function renderControlPanel() {
    const panel = document.getElementById('astra-control-panel');
    if (!panel) return;
    const powerBtn = panel.querySelector('#astra-cp-power');
    if (powerBtn) {
      powerBtn.classList.toggle('on', cfg.enabled);
      powerBtn.textContent = cfg.enabled ? 'ENGINE: ON' : 'ENGINE: OFF';
    }
    panel.querySelectorAll('.astra-cp-preset').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-preset') === cfg.preset);
    });
    panel.querySelectorAll('.astra-cp-seg button').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-pol') === cfg.polarity);
    });
    const hudBtn = panel.querySelector('#astra-cp-hud');
    if (hudBtn) {
      hudBtn.classList.toggle('active', cfg.hud);
      hudBtn.textContent = 'HUD ' + (cfg.hud ? 'ON' : 'OFF');
    }
    const bootBtn = panel.querySelector('#astra-cp-bootcfg');
    if (bootBtn) {
      bootBtn.classList.toggle('active', cfg.bootOnStart);
      bootBtn.textContent = 'BOOT ' + (cfg.bootOnStart ? 'ON' : 'OFF');
    }
    const sndBtn = panel.querySelector('#astra-cp-sound');
    if (sndBtn) {
      sndBtn.classList.toggle('active', cfg.sound);
      sndBtn.textContent = 'SFX ' + (cfg.sound ? 'ON' : 'OFF');
    }
  }

  function ensureControlPanel() {
    let panel = document.getElementById('astra-control-panel');
    if (panel) return panel;
    if (!document.body) return null;

    panel = document.createElement('div');
    panel.id = 'astra-control-panel';
    panel.className = 'notranslate';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'ASTRA Flight Control');

    const presetButtons = PRESETS.map((p) =>
      '<button type="button" class="astra-cp-preset" data-preset="' + p.id + '">' +
        '<span class="astra-cp-pcode"><span class="astra-cp-pdot" style="background:' + p.dot + '"></span>' + p.code + '</span>' +
        '<span class="astra-cp-pname">' + p.name + '</span>' +
      '</button>'
    ).join('');

    panel.innerHTML =
      '<div class="astra-cp-head">' +
        '<div class="astra-cp-title-wrap">' +
          '<span class="astra-cp-kicker">RHINE LAB // STANDALONE ENGINE v1.0</span>' +
          '<span class="astra-cp-title">ASTRA FLIGHT CONTROL</span>' +
        '</div>' +
        '<button type="button" class="astra-cp-power" id="astra-cp-power">ENGINE: ON</button>' +
      '</div>' +
      '<div>' +
        '<div class="astra-cp-sec-label">DEPARTMENT PRESET (Alt+Shift+P)</div>' +
        '<div class="astra-cp-presets">' + presetButtons + '</div>' +
      '</div>' +
      '<div>' +
        '<div class="astra-cp-sec-label">POLARITY MODE</div>' +
        '<div class="astra-cp-seg">' +
          '<button type="button" data-pol="auto">AUTO</button>' +
          '<button type="button" data-pol="dark">DARK</button>' +
          '<button type="button" data-pol="light">LIGHT</button>' +
        '</div>' +
      '</div>' +
      '<div>' +
        '<div class="astra-cp-sec-label">SUBSYSTEMS</div>' +
        '<div class="astra-cp-toggles">' +
          '<button type="button" class="astra-cp-tgl" id="astra-cp-hud">HUD ON</button>' +
          '<button type="button" class="astra-cp-tgl" id="astra-cp-bootcfg">BOOT ON</button>' +
          '<button type="button" class="astra-cp-tgl" id="astra-cp-sound">SFX OFF</button>' +
        '</div>' +
      '</div>' +
      '<div class="astra-cp-foot">' +
        '<button type="button" class="astra-cp-replay" id="astra-cp-replay">▶ REPLAY BOOT (Alt+Shift+B)</button>' +
        '<span class="astra-cp-hotkey">Alt+Shift+A</span>' +
      '</div>';

    document.body.appendChild(panel);

    panel.querySelector('#astra-cp-power').addEventListener('click', () => {
      setEnabled(!cfg.enabled, true);
      playRelaySound(cfg.enabled ? 'on' : 'off');
    });

    panel.querySelectorAll('.astra-cp-preset').forEach((btn) => {
      btn.addEventListener('click', () => {
        setPreset(btn.getAttribute('data-preset'));
        playRelaySound('on');
      });
    });

    panel.querySelectorAll('.astra-cp-seg button').forEach((btn) => {
      btn.addEventListener('click', () => {
        setPolarity(btn.getAttribute('data-pol'));
        playRelaySound('on');
      });
    });

    panel.querySelector('#astra-cp-hud').addEventListener('click', () => {
      setHud(!cfg.hud);
      playRelaySound(cfg.hud ? 'on' : 'off');
    });

    panel.querySelector('#astra-cp-bootcfg').addEventListener('click', () => {
      cfg.bootOnStart = !cfg.bootOnStart;
      saveConfig();
      renderControlPanel();
      playRelaySound(cfg.bootOnStart ? 'on' : 'off');
    });

    panel.querySelector('#astra-cp-sound').addEventListener('click', () => {
      cfg.sound = !cfg.sound;
      saveConfig();
      renderControlPanel();
      playRelaySound('on');
    });

    panel.querySelector('#astra-cp-replay').addEventListener('click', () => {
      closeControlPanel();
      if (!cfg.enabled) setEnabled(true, false);
      playBootSplash();
    });

    renderControlPanel();
    return panel;
  }

  function positionControlPanel(panel, anchor) {
    const rect = anchor.getBoundingClientRect();
    const w = 320;
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, rect.right - w));
    const top = Math.min(window.innerHeight - 360, rect.bottom + 8);
    panel.style.left = left + 'px';
    panel.style.top = Math.max(36, top) + 'px';
  }

  function toggleControlPanel(anchor) {
    const panel = ensureControlPanel();
    if (!panel) return;
    const open = !panel.classList.contains('open');
    if (open) {
      renderControlPanel();
      positionControlPanel(panel, anchor || document.getElementById('astra-telemetry-pill') || document.body);
      panel.classList.add('open');
    } else {
      panel.classList.remove('open');
    }
  }

  function closeControlPanel() {
    const panel = document.getElementById('astra-control-panel');
    if (panel) panel.classList.remove('open');
  }

  function playSwitchBeam() {
    if (!cfg.enabled || isPrefersReducedMotion() || !document.body) return;
    const prev = document.getElementById('astra-switch-beam');
    if (prev) prev.remove();
    if (beamTimer) window.clearTimeout(beamTimer);

    const beam = document.createElement('div');
    beam.id = 'astra-switch-beam';
    beam.className = 'notranslate';
    beam.setAttribute('aria-hidden', 'true');
    document.body.appendChild(beam);
    beamTimer = window.setTimeout(() => {
      beam.remove();
      beamTimer = 0;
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
    bootTimers.push(window.setTimeout(() => {
      if (root.parentElement) root.remove();
    }, 660));
  }

  function playBootSplash() {
    if (!document.body) return;
    clearBootTimers();
    const prev = document.getElementById('astra-splash-root');
    if (prev) prev.remove();
    try { sessionStorage.setItem(BOOT_SESSION_KEY, '1'); } catch (_) {}

    const preset = PRESET_MAP.get(cfg.preset) || PRESETS[0];
    playRelaySound('boot');

    const root = document.createElement('div');
    root.id = 'astra-splash-root';
    root.className = 'notranslate';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'ASTRA Lone Trail Boot Sequence');
    root.innerHTML =
      '<div class="astra-curtain astra-curtain-top"></div>' +
      '<div class="astra-curtain astra-curtain-bot"></div>' +
      '<div class="astra-splash-scan" aria-hidden="true"></div>' +
      '<div class="astra-splash-corner tl"><strong>' + preset.code + '</strong><br>28.5729°N 80.6490°W</div>' +
      '<div class="astra-splash-corner tr">ASTRA STANDALONE ENGINE<br><strong>v1.0 // ' + preset.short + '</strong></div>' +
      '<div class="astra-splash-corner bl">RHINE LAB TELEMETRY ARCHITECTURE</div>' +
      '<button type="button" class="astra-splash-skip">[ SKIP // ESC ]</button>' +
      '<div class="astra-splash-stage">' +
        '<svg class="astra-splash-svg" viewBox="0 0 180 180" fill="none" aria-hidden="true">' +
          '<circle class="astra-draw-ring" cx="90" cy="90" r="76" stroke="#4b9cd3" stroke-width="1.2" stroke-dasharray="5 5"/>' +
          '<circle class="astra-draw-ring" cx="90" cy="90" r="56" stroke="#ebe8de" stroke-opacity="0.45" stroke-width="1"/>' +
          '<ellipse class="astra-draw-ellipse" cx="90" cy="90" rx="72" ry="28" transform="rotate(-26 90 90)" stroke="' + preset.dot + '" stroke-width="1.6"/>' +
          '<ellipse class="astra-draw-ellipse" cx="90" cy="90" rx="64" ry="22" transform="rotate(32 90 90)" stroke="#eab348" stroke-width="1" stroke-opacity="0.75"/>' +
          '<line class="astra-draw-axis" x1="12" y1="90" x2="168" y2="90" stroke="#ebe8de" stroke-opacity="0.28" stroke-width="0.9"/>' +
          '<line class="astra-draw-axis" x1="90" y1="12" x2="90" y2="168" stroke="#ebe8de" stroke-opacity="0.28" stroke-width="0.9"/>' +
          '<circle cx="90" cy="90" r="5" fill="' + preset.dot + '"/>' +
          '<circle cx="151" cy="60" r="3.5" fill="#4b9cd3"/>' +
        '</svg>' +
        '<div class="astra-splash-brand">' +
          '<div class="astra-splash-kicker">MISSION CONTROL // ' + preset.name + '</div>' +
          '<div class="astra-splash-title">ASTR<span>A</span></div>' +
          '<div class="astra-splash-epigraph">' + preset.epigraph + '</div>' +
        '</div>' +
        '<div class="astra-splash-logs">' +
          '<div class="astra-log-line"><span class="astra-log-tag">[OK]</span><span class="astra-log-msg">STANDALONE THEME CORE</span><span class="astra-log-val">MOUNTED</span></div>' +
          '<div class="astra-log-line"><span class="astra-log-tag">[OK]</span><span class="astra-log-msg">GYROSCOPIC DRAFTING GRID</span><span class="astra-log-val">CALIBRATED</span></div>' +
          '<div class="astra-log-line"><span class="astra-log-tag">[OK]</span><span class="astra-log-msg">PRESET // ' + preset.code + '</span><span class="astra-log-val">LOCKED</span></div>' +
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
      bootTimers.push(window.setTimeout(() => dismissBootSplash(true), 320));
      return;
    }

    const t0 = Date.now();
    const duration = 1550;
    pctTimer = window.setInterval(() => {
      const p = Math.min(100, Math.floor(((Date.now() - t0 - 250) / duration) * 100));
      if (pctEl) pctEl.textContent = String(Math.max(0, p)).padStart(3, '0') + '%';
      if (p >= 100 && pctTimer) {
        window.clearInterval(pctTimer);
        pctTimer = 0;
      }
    }, 45);

    bootTimers.push(window.setTimeout(() => dismissBootSplash(false), 2450));
  }

  function applyRootAttributes() {
    const h = document.documentElement;
    if (!h) return;
    h.setAttribute('data-astra-engine', cfg.enabled ? 'on' : 'off');
    h.setAttribute('data-astra-preset', cfg.preset);
    if (isEffectiveDark()) {
      h.setAttribute('data-astra-dark', '1');
    } else {
      h.removeAttribute('data-astra-dark');
    }
  }

  function syncRuntime(withBeam) {
    applyRootAttributes();
    mountTelemetryPill();
    mountHudLayer();
    updateHudCode();
    refreshPillView();
    renderControlPanel();
    syncTitleBarOverlay();
    if (withBeam && cfg.enabled) {
      playSwitchBeam();
    }
    if (!cfg.enabled) {
      dismissBootSplash(true);
      const beam = document.getElementById('astra-switch-beam');
      if (beam) beam.remove();
    }
  }

  function setEnabled(next, withBeam) {
    cfg.enabled = !!next;
    saveConfig();
    syncRuntime(!!withBeam);
    return cfg.enabled;
  }

  function setPreset(presetId) {
    if (!PRESET_MAP.has(presetId)) return cfg.preset;
    cfg.preset = presetId;
    if (!cfg.enabled) cfg.enabled = true;
    saveConfig();
    syncRuntime(true);
    return cfg.preset;
  }

  function setPolarity(pol) {
    if (!['auto', 'dark', 'light'].includes(pol)) return cfg.polarity;
    cfg.polarity = pol;
    saveConfig();
    syncRuntime(false);
    return cfg.polarity;
  }

  function setHud(on) {
    cfg.hud = !!on;
    saveConfig();
    syncRuntime(false);
    return cfg.hud;
  }

  function bindObservers() {
    if (observersBound) return;
    observersBound = true;

    const darkObs = new MutationObserver(() => {
      if (cfg.polarity === 'auto') {
        applyRootAttributes();
        syncTitleBarOverlay();
      }
    });
    darkObs.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
    if (document.body) {
      darkObs.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    }

    document.addEventListener('pointerdown', (e) => {
      if (e.target instanceof Element && e.target.closest('#astra-control-panel, #astra-telemetry-pill')) return;
      closeControlPanel();
    }, true);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (document.getElementById('astra-splash-root')) {
          e.preventDefault();
          dismissBootSplash(false);
          return;
        }
        const panel = document.getElementById('astra-control-panel');
        if (panel && panel.classList.contains('open')) {
          e.preventDefault();
          closeControlPanel();
          return;
        }
      }
      if (e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey) {
        const k = String(e.key || '').toUpperCase();
        if (k === 'A') {
          e.preventDefault();
          setEnabled(!cfg.enabled, true);
          playRelaySound(cfg.enabled ? 'on' : 'off');
        } else if (k === 'B') {
          e.preventDefault();
          if (!cfg.enabled) setEnabled(true, false);
          playBootSplash();
        } else if (k === 'P') {
          e.preventDefault();
          const idx = PRESETS.findIndex((x) => x.id === cfg.preset);
          const next = PRESETS[(idx + 1) % PRESETS.length];
          setPreset(next.id);
          playRelaySound('on');
        }
      }
    }, true);

    document.addEventListener('visibilitychange', () => {
      document.documentElement.classList.toggle('astra-paused', document.hidden);
    });
  }

  function startTicker() {
    if (tickTimer) return;
    tickTimer = window.setInterval(() => {
      const bar = document.querySelector('[data-testid="title-menu-bar"]');
      if (bar && !document.getElementById('astra-telemetry-pill')) {
        mountTelemetryPill();
      } else {
        refreshPillView();
      }
    }, 1000);
  }

  function init() {
    bindObservers();
    syncRuntime(false);
    startTicker();

    let alreadyBooted = false;
    try { alreadyBooted = sessionStorage.getItem(BOOT_SESSION_KEY) === '1'; } catch (_) {}
    if (cfg.enabled && cfg.bootOnStart && !alreadyBooted) {
      playBootSplash();
    }
    window.setTimeout(() => { lastTitleBarKey = ''; syncTitleBarOverlay(); }, 700);
  }

  window.__ASTRA_ENGINE__ = {
    version: '1.0.0',
    enable: () => setEnabled(true, true),
    disable: () => setEnabled(false, false),
    toggle: () => setEnabled(!cfg.enabled, true),
    setPreset,
    setPolarity,
    setHud,
    setSound: (on) => { cfg.sound = !!on; saveConfig(); renderControlPanel(); return cfg.sound; },
    setBootOnStart: (on) => { cfg.bootOnStart = !!on; saveConfig(); renderControlPanel(); return cfg.bootOnStart; },
    replayBoot: playBootSplash,
    dismissBoot: () => dismissBootSplash(false),
    setActivityState: (s) => { manualActivity = (s === 'active' || s === 'nominal') ? s : null; refreshPillView(); },
    openConsole: () => toggleControlPanel(document.getElementById('astra-telemetry-pill')),
    closeConsole: closeControlPanel,
    getState: () => Object.assign({}, cfg),
    listPresets: () => PRESETS.map((p) => Object.assign({}, p))
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
