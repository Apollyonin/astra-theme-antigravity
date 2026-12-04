(() => {
  'use strict';

  const STATE_KEY = 'adastra-engine:state:v2';
  const BOOT_SESSION_KEY = 'adastra-engine:booted:v2';
  const START_TS = Date.now();

  const FALLBACK_PRESETS = [
    {
      id: 'lunar',
      code: 'RL-01 // TRIMOUNT',
      name: '月牙白 · 特里蒙穹顶',
      short: '月牙白',
      english: 'LUNAR WHITE',
      polarity: 'light',
      dot: '#b93a32',
      epigraph: '从来没有人质疑日升月落，也没有人质疑万物生长。',
      palette: {
        bg: '#f3f1e8', bg2: '#eae7dc', side: '#e6e3d8', elev: '#faf9f3', pop: '#f8f6ee',
        chrome: '#16181c', ink: '#181a1f', ink2: '#4b5059', ink3: '#767b84',
        line: '#d1cdc0', accent: '#b93a32', ochre: '#e59a38', teal: '#74b8ae'
      },
      titlebar: ['#16181c', '#f3f1e8']
    },
    {
      id: 'starfield',
      code: 'RL-02 // AD ASTRA',
      name: '破穹 · 孤星深空',
      short: '孤星深空',
      english: 'STARFIELD VOID',
      polarity: 'dark',
      dot: '#d6493f',
      epigraph: '正因为触不可及，天空才是湎于幻想之人的归宿。',
      palette: {
        bg: '#111317', bg2: '#171a20', side: '#0d0f13', elev: '#1b1f26', pop: '#181b22',
        chrome: '#0b0d10', ink: '#f4f2ea', ink2: '#a8aeb8', ink3: '#6e7581',
        line: '#2a2f3a', accent: '#d6493f', ochre: '#ebb04c', teal: '#7ec5ba'
      },
      titlebar: ['#0d0f13', '#f4f2ea']
    },
    {
      id: 'rhine',
      code: 'RL-03 // GI-DB',
      name: '莱茵综合调查库',
      short: '调查库',
      english: 'RHINE ARCHIVE',
      polarity: 'light',
      dot: '#c4452b',
      epigraph: '科学是真切地看向每一个人。',
      palette: {
        bg: '#eeeae0', bg2: '#e4dfd2', side: '#dfd9cb', elev: '#f7f4ec', pop: '#f5f1e8',
        chrome: '#1d1e22', ink: '#1b1b1d', ink2: '#504e49', ink3: '#7c7870',
        line: '#cbc4b4', accent: '#c4452b', ochre: '#dc902c', teal: '#589c94'
      },
      titlebar: ['#1d1e22', '#f4f2ea']
    },
    {
      id: 'stasis',
      code: 'RL-04 // ARC-01',
      name: '静止大厅 · 极夜轨道',
      short: '静止大厅',
      english: 'HALL OF STASIS',
      polarity: 'dark',
      dot: '#74b8ae',
      epigraph: 'Per aspera ad astra · 循此苦旅，以达天际',
      palette: {
        bg: '#0e1217', bg2: '#141a21', side: '#0a0d11', elev: '#182029', pop: '#151c24',
        chrome: '#090c10', ink: '#edf1f2', ink2: '#99a7b3', ink3: '#657482',
        line: '#24303c', accent: '#74b8ae', ochre: '#e59a38', teal: '#b93a32'
      },
      titlebar: ['#0a0d11', '#edf1f2']
    }
  ];

  const PRESETS = (typeof ASTRA_PRESETS !== 'undefined' && Array.isArray(ASTRA_PRESETS) && ASTRA_PRESETS.length)
    ? ASTRA_PRESETS
    : FALLBACK_PRESETS;
  const PRESET_MAP = new Map(PRESETS.map((p) => [p.id, p]));

  const DEFAULT_CFG = {
    enabled: true,
    preset: PRESETS[0].id,
    motion: true,
    bootOnStart: true,
    sound: false
  };

  let cfg = loadConfig();
  let lastTitleBarKey = '';
  let manualActivity = null; // null | 'nominal' | 'active'
  let tickTimer = 0;
  let waveTimer = 0;
  let enterTimer = 0;
  let bootTimers = [];
  let audioCtx = null;
  let observersBound = false;

  // Canvas FX state
  let fxRaf = 0;
  let fxLastFrame = 0;
  let fxParticles = [];
  let fxMeteors = [];
  let fxMouseX = 0;
  let fxMouseY = 0;
  let fxMode = '';

  const RHINE_INFINITY_SVG =
    '<svg viewBox="0 0 40 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M10 18c-3.3 0-6-2.7-6-6s2.7-6 6-6c4.2 0 7.2 4.2 10 6 2.8 1.8 5.8 6 10 6 3.3 0 6-2.7 6-6s-2.7-6-6-6c-4.2 0-7.2 4.2-10 6-2.8 1.8-5.8 6-10 6z"/>' +
      '<line x1="7.5" y1="12" x2="12.5" y2="12" stroke-width="1.6"/>' +
      '<line x1="10" y1="9.5" x2="10" y2="14.5" stroke-width="1.6"/>' +
      '<line x1="27.5" y1="12" x2="32.5" y2="12" stroke-width="1.6"/>' +
    '</svg>';

  function loadConfig() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (!raw) return Object.assign({}, DEFAULT_CFG);
      const p = JSON.parse(raw);
      return {
        enabled: typeof p.enabled === 'boolean' ? p.enabled : true,
        preset: PRESET_MAP.has(p.preset) ? p.preset : PRESETS[0].id,
        motion: typeof p.motion === 'boolean' ? p.motion : true,
        bootOnStart: typeof p.bootOnStart === 'boolean' ? p.bootOnStart : true,
        sound: typeof p.sound === 'boolean' ? p.sound : false
      };
    } catch (_) {
      return Object.assign({}, DEFAULT_CFG);
    }
  }

  function saveConfig() {
    try { localStorage.setItem(STATE_KEY, JSON.stringify(cfg)); } catch (_) {}
  }

  function getActivePreset() {
    return PRESET_MAP.get(cfg.preset) || PRESETS[0];
  }

  function isPrefersReducedMotion() {
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (_) { return false; }
  }

  function formatMET(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const h = String(Math.floor(total / 3600)).padStart(2, '0');
    const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
    const s = String(total % 60).padStart(2, '0');
    return 'T+' + h + ':' + m + ':' + s;
  }

  /* ==================== 1. CSSOM HOST VARIABLE SWEEPER ==================== */

  const IGNORE_VAR_RX = /^--(astra|adastra|diff|git|syntax|token|hljs|shiki|monaco|editor|ansi|terminal|tw)-/i;
  const DISCOVER_VAR_RX = /(bg|background|surface|canvas|sidebar|card|popover|modal|dialog|panel|border|divider|line|text|foreground|ink|muted|primary|accent|brand|ring|hover|selected|active|secondary|input)/i;

  function mapHostVarToPalette(name, pal) {
    const k = name.toLowerCase();
    if (/ring|focus/.test(k)) return pal.accent + '55';
    if (/hover/.test(k)) return pal.accent + '1a';
    if (/selected|active/.test(k) && !/foreground|text|ink/.test(k)) return pal.accent + '24';
    if (/sidebar/.test(k) && /foreground|text|ink/.test(k)) return pal.ink;
    if (/sidebar/.test(k) && /border/.test(k)) return pal.line;
    if (/sidebar/.test(k) && /primary|accent/.test(k)) return pal.accent;
    if (/sidebar/.test(k)) return pal.side;
    if (/popover|dialog|modal|tooltip|menu/.test(k) && !/foreground|text|border/.test(k)) return pal.pop;
    if (/card|elevated|elev/.test(k) && !/foreground|text|border/.test(k)) return pal.elev;
    if (/primary|brand|accent/.test(k) && /foreground|text|on-/.test(k)) return '#f4f2ea';
    if (/primary|brand|accent/.test(k)) return pal.accent;
    if (/secondary|muted/.test(k) && /foreground|text|ink/.test(k)) return pal.ink2;
    if (/secondary|muted/.test(k)) return pal.bg2;
    if (/border|divider|line|stroke|input/.test(k)) return pal.line;
    if (/foreground|text|ink/.test(k)) return /muted|secondary|subtle|dim/.test(k) ? pal.ink2 : pal.ink;
    if (/bg|background|surface|canvas|panel/.test(k)) return /2|alt|subtle|secondary/.test(k) ? pal.bg2 : pal.bg;
    return null;
  }

  function scanAndOverrideHostVars() {
    let styleEl = document.getElementById('adastra-host-override');
    if (!cfg.enabled) {
      if (styleEl) styleEl.remove();
      return;
    }

    const pal = getActivePreset().palette;
    const discovered = new Set();

    try {
      const sheets = document.styleSheets;
      for (let i = 0; i < sheets.length; i++) {
        let rules;
        try { rules = sheets[i].cssRules; } catch (_) { continue; }
        if (!rules) continue;
        for (let j = 0; j < rules.length; j++) {
          const rule = rules[j];
          if (!rule || !rule.style) continue;
          const st = rule.style;
          for (let k = 0; k < st.length; k++) {
            const prop = st[k];
            if (!prop || !prop.startsWith('--')) continue;
            if (IGNORE_VAR_RX.test(prop)) continue;
            if (DISCOVER_VAR_RX.test(prop)) discovered.add(prop);
          }
        }
      }
    } catch (_) {}

    const decls = [];
    discovered.forEach((prop) => {
      const val = mapHostVarToPalette(prop, pal);
      if (val) decls.push('  ' + prop + ': ' + val + ' !important;');
    });

    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'adastra-host-override';
      (document.head || document.documentElement).appendChild(styleEl);
    }

    if (decls.length === 0) {
      styleEl.textContent = '';
      return;
    }

    styleEl.textContent =
      'html[data-astra-engine="on"],\n' +
      'html[data-astra-engine="on"] body,\n' +
      'html[data-astra-engine="on"] #root,\n' +
      'html[data-astra-engine="on"] .dark,\n' +
      'html[data-astra-engine="on"] .light,\n' +
      'html[data-astra-engine="on"] .theme-dark,\n' +
      'html[data-astra-engine="on"] .theme-light,\n' +
      'html[data-astra-engine="on"] [data-theme] {\n' +
      decls.join('\n') +
      '\n}';
  }

  /* ==================== 2. WEB AUDIO TACTILE SFX ==================== */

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
      if (kind === 'boot') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(340, now);
        osc.frequency.exponentialRampToValueAtTime(680, now + 0.16);
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.29);
      } else {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(kind === 'phase' ? 620 : (kind === 'on' ? 840 : 480), now);
        gain.gain.setValueAtTime(0.032, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.06);
      }
    } catch (_) {}
  }

  /* ==================== 3. CANVAS STARFIELD / ZERO-G FX ==================== */

  function stopFxLoop() {
    if (fxRaf) {
      window.cancelAnimationFrame(fxRaf);
      fxRaf = 0;
    }
  }

  function seedFxParticles(w, h, dark) {
    const count = dark ? 76 : 28;
    fxParticles = [];
    for (let i = 0; i < count; i++) {
      fxParticles.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: dark ? (0.7 + Math.random() * 1.5) : (1.8 + Math.random() * 4.4),
        vx: (Math.random() - 0.5) * (dark ? 0.14 : 0.22),
        vy: dark ? -(0.04 + Math.random() * 0.12) : -(0.12 + Math.random() * 0.28),
        a: 0.2 + Math.random() * 0.55,
        phase: Math.random() * Math.PI * 2,
        depth: 0.4 + Math.random() * 0.8
      });
    }
    fxMeteors = [];
  }

  function startFxLoop() {
    stopFxLoop();
    if (!cfg.enabled || !cfg.motion || isPrefersReducedMotion() || document.hidden) return;
    const canvas = document.getElementById('adastra-fx-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w, h };
    }

    const { w: initW, h: initH } = resize();
    const preset = getActivePreset();
    const isDark = preset.polarity === 'dark';
    if (fxMode !== preset.polarity || fxParticles.length === 0) {
      fxMode = preset.polarity;
      seedFxParticles(initW, initH, isDark);
    }

    function frame(ts) {
      if (!cfg.enabled || !cfg.motion || document.hidden || isPrefersReducedMotion()) {
        fxRaf = 0;
        return;
      }
      fxRaf = window.requestAnimationFrame(frame);
      if (ts - fxLastFrame < 32) return; // ~30fps budget
      fxLastFrame = ts;

      const { w, h } = resize();
      const cur = getActivePreset();
      const dark = cur.polarity === 'dark';
      if (fxMode !== cur.polarity) {
        fxMode = cur.polarity;
        seedFxParticles(w, h, dark);
      }

      ctx.clearRect(0, 0, w, h);

      // Subtle orbital crescent horizon arc at bottom-right
      ctx.save();
      ctx.beginPath();
      ctx.arc(w * 0.78 + fxMouseX * 8, h * 1.48 + fxMouseY * 6, h * 0.86, Math.PI * 1.08, Math.PI * 1.92);
      ctx.strokeStyle = dark ? 'rgba(126, 197, 186, 0.14)' : 'rgba(22, 24, 28, 0.08)';
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.restore();

      for (let i = 0; i < fxParticles.length; i++) {
        const p = fxParticles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.phase += 0.03;
        if (p.y < -12) p.y = h + 12;
        if (p.x < -12) p.x = w + 12;
        if (p.x > w + 12) p.x = -12;

        const px = p.x + fxMouseX * 14 * p.depth;
        const py = p.y + fxMouseY * 10 * p.depth;
        const alpha = p.a * (0.65 + 0.35 * Math.sin(p.phase));

        if (dark) {
          ctx.fillStyle = (i % 7 === 0 ? 'rgba(235, 176, 76, ' : 'rgba(244, 242, 234, ') + alpha.toFixed(2) + ')';
          ctx.beginPath();
          ctx.arc(px, py, p.r, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Zero-G Rhine Lab glass droplets
          ctx.strokeStyle = (i % 5 === 0 ? 'rgba(185, 58, 50, ' : 'rgba(22, 24, 28, ') + (alpha * 0.38).toFixed(2) + ')';
          ctx.fillStyle = 'rgba(255, 255, 255, ' + (alpha * 0.45).toFixed(2) + ')';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.arc(px, py, p.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }

      // Rare subtle micro-meteor in Starfield dark modes
      if (dark && Math.random() < 0.012 && fxMeteors.length < 2) {
        fxMeteors.push({
          x: Math.random() * w * 0.8 + w * 0.1,
          y: Math.random() * h * 0.35,
          vx: 5.5 + Math.random() * 3,
          vy: 2.2 + Math.random() * 1.5,
          life: 1.0
        });
      }
      for (let m = fxMeteors.length - 1; m >= 0; m--) {
        const mt = fxMeteors[m];
        ctx.strokeStyle = 'rgba(235, 176, 76, ' + (mt.life * 0.55).toFixed(2) + ')';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(mt.x, mt.y);
        ctx.lineTo(mt.x - mt.vx * 6, mt.y - mt.vy * 6);
        ctx.stroke();
        mt.x += mt.vx;
        mt.y += mt.vy;
        mt.life -= 0.04;
        if (mt.life <= 0) fxMeteors.splice(m, 1);
      }
    }

    fxRaf = window.requestAnimationFrame(frame);
  }

  /* ==================== 4. STAGE, SIDEBAR CREST & EMPTY HERO ==================== */

  function mountStageLayer() {
    if (!cfg.enabled || !document.body) {
      unmountStageLayer();
      return;
    }
    if (!document.getElementById('adastra-stage-layer')) {
      const stage = document.createElement('div');
      stage.id = 'adastra-stage-layer';
      stage.className = 'notranslate';
      stage.setAttribute('aria-hidden', 'true');
      stage.innerHTML =
        '<canvas id="adastra-fx-canvas"></canvas>' +
        '<svg class="adastra-stage-ripples" viewBox="0 0 640 640" fill="none">' +
          '<g class="adastra-spin-slow">' +
            '<circle cx="320" cy="320" r="290" stroke="currentColor" stroke-width="1" stroke-dasharray="6 10"/>' +
            '<circle cx="320" cy="320" r="245" stroke="currentColor" stroke-width="0.9"/>' +
            '<circle cx="320" cy="320" r="200" stroke="currentColor" stroke-width="0.8" stroke-dasharray="3 7"/>' +
            '<line x1="320" y1="16" x2="320" y2="624" stroke="currentColor" stroke-width="0.7" stroke-dasharray="4 10"/>' +
            '<line x1="16" y1="320" x2="624" y2="320" stroke="currentColor" stroke-width="0.7" stroke-dasharray="4 10"/>' +
          '</g>' +
          '<g class="adastra-spin-rev">' +
            '<ellipse class="adastra-ripple-hi" cx="320" cy="320" rx="268" ry="122" transform="rotate(-26 320 320)" stroke="currentColor" stroke-width="1.2" stroke-dasharray="10 6"/>' +
            '<ellipse cx="320" cy="320" rx="196" ry="84" transform="rotate(24 320 320)" stroke="currentColor" stroke-width="1"/>' +
            '<circle class="adastra-ripple-hi" cx="508" cy="238" r="5" fill="currentColor"/>' +
          '</g>' +
        '</svg>' +
        '<div class="adastra-stage-diamond tl">:: TRIMOUNT // SECTOR 359</div>' +
        '<div class="adastra-stage-diamond tr">ORBITAL HORIZON ::</div>' +
        '<div class="adastra-cinema-ribbon">' +
          '<span>:: RHINE LAB PIONEER PROJECT // AD ASTRA ::</span>' +
          '<span class="adastra-rib-mid"><span class="adastra-rib-dots">❖</span><span id="adastra-rib-phase">LUNAR WHITE</span></span>' +
          '<span id="adastra-rib-clock">T+00:00:00</span>' +
        '</div>';
      document.body.appendChild(stage);
    }
    const phEl = document.getElementById('adastra-rib-phase');
    if (phEl) phEl.textContent = getActivePreset().english;
    startFxLoop();
  }

  function unmountStageLayer() {
    stopFxLoop();
    const stage = document.getElementById('adastra-stage-layer');
    if (stage) stage.remove();
  }

  function mountSidebarCrest() {
    const nav = document.querySelector('div[role="navigation"].bg-sidebar, div[role="navigation"][aria-label="Sidebar"]');
    if (!cfg.enabled || !nav) {
      const old = document.getElementById('adastra-sidebar-crest');
      if (old) old.remove();
      return;
    }
    if (document.getElementById('adastra-sidebar-crest')) return;

    const crest = document.createElement('div');
    crest.id = 'adastra-sidebar-crest';
    crest.className = 'notranslate';
    crest.innerHTML =
      '<div class="adastra-sc-top">' +
        '<div>' +
          '<div class="adastra-sc-kicker">RHINE LAB // PIONEER</div>' +
          '<div class="adastra-sc-title">Ad Astra</div>' +
          '<div class="adastra-sc-sub">LONE TRAIL · 孤星</div>' +
        '</div>' +
        '<div class="adastra-sc-logo">' + RHINE_INFINITY_SVG + '</div>' +
      '</div>';
    nav.insertBefore(crest, nav.firstChild);
  }

  function syncEmptyHero() {
    let hero = document.getElementById('adastra-empty-hero');
    const main = document.querySelector('main');
    if (!cfg.enabled || !main || !document.body) {
      if (hero) hero.remove();
      return;
    }
    const hasMessages = !!main.querySelector('[data-quotable="true"], [data-testid="planner-response-text"], .markdown-body');
    if (!hero) {
      hero = document.createElement('div');
      hero.id = 'adastra-empty-hero';
      hero.className = 'notranslate';
      hero.setAttribute('aria-hidden', 'true');
      hero.innerHTML =
        '<svg class="adastra-eh-rings" viewBox="0 0 160 160" fill="none">' +
          '<circle cx="80" cy="80" r="68" stroke="currentColor" stroke-opacity="0.26" stroke-width="1" stroke-dasharray="4 6"/>' +
          '<circle cx="80" cy="80" r="48" stroke="currentColor" stroke-opacity="0.4" stroke-width="1"/>' +
          '<ellipse cx="80" cy="80" rx="64" ry="24" transform="rotate(-24 80 80)" stroke="#b93a32" stroke-width="1.4"/>' +
          '<circle cx="80" cy="80" r="4" fill="#e59a38"/>' +
        '</svg>' +
        '<div class="adastra-eh-kicker">RHINE LAB PIONEER PROJECT</div>' +
        '<div class="adastra-eh-title">Ad Astra</div>' +
        '<div class="adastra-eh-stripe"></div>' +
        '<div class="adastra-eh-sub" id="adastra-eh-epigraph"></div>';
      document.body.appendChild(hero);
    }
    const ep = document.getElementById('adastra-eh-epigraph');
    if (ep) ep.textContent = getActivePreset().epigraph;
    hero.classList.toggle('hidden', hasMessages);
  }

  /* ==================== 5. TOPBAR TRIGGER & FLIGHT CONSOLE ==================== */

  function mountTopbarTrigger() {
    const bar = document.querySelector('[data-testid="title-menu-bar"]');
    if (!bar) return;
    let trig = document.getElementById('adastra-topbar-trigger');
    if (!trig) {
      trig = document.createElement('button');
      trig.id = 'adastra-topbar-trigger';
      trig.type = 'button';
      trig.className = 'notranslate';
      trig.title = '打开 Ad Astra · 孤星控制台 (Alt+Shift+P 切换阶段)';
      trig.innerHTML =
        '<svg class="adastra-trig-orbit" viewBox="0 0 24 24" fill="none">' +
          '<circle class="adastra-trig-ring" cx="12" cy="12" r="9.5" stroke="currentColor" stroke-width="1.4" stroke-dasharray="4 3"/>' +
          '<circle cx="12" cy="12" r="3" fill="#b93a32"/>' +
        '</svg>' +
        '<span class="adastra-trig-brand">Ad Astra</span>' +
        '<span class="adastra-trig-phase">月牙白</span>' +
        '<span class="adastra-trig-dot"></span>';
      trig.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleConsole(trig);
      });
    }
    if (trig.parentElement !== bar) {
      bar.appendChild(trig);
    }
    refreshTriggerView();
  }

  function refreshTriggerView() {
    const trig = document.getElementById('adastra-topbar-trigger');
    if (!trig) return;
    const preset = getActivePreset();
    trig.setAttribute('data-enabled', cfg.enabled ? 'on' : 'off');
    const ph = trig.querySelector('.adastra-trig-phase');
    const dot = trig.querySelector('.adastra-trig-dot');
    if (ph) ph.textContent = cfg.enabled ? preset.short : 'OFF';
    if (dot) dot.style.background = cfg.enabled ? preset.dot : '#71717a';

    const ribClock = document.getElementById('adastra-rib-clock');
    if (ribClock) ribClock.textContent = formatMET(Date.now() - START_TS);
    const conClock = document.getElementById('adastra-con-clock');
    if (conClock) conClock.textContent = formatMET(Date.now() - START_TS);
  }

  function ensureConsole() {
    let con = document.getElementById('adastra-console');
    if (con) return con;
    if (!document.body) return null;

    con = document.createElement('div');
    con.id = 'adastra-console';
    con.className = 'notranslate';
    con.setAttribute('role', 'dialog');
    con.setAttribute('aria-label', 'Ad Astra Flight Console');

    const pLunar = PRESET_MAP.get('lunar') || PRESETS[0];
    const pStar = PRESET_MAP.get('starfield') || PRESETS[1] || PRESETS[0];
    const pRhine = PRESET_MAP.get('rhine') || PRESETS[2] || PRESETS[0];
    const pStasis = PRESET_MAP.get('stasis') || PRESETS[3] || PRESETS[0];

    con.innerHTML =
      '<div class="adastra-con-head">' +
        '<svg class="adastra-con-head-bg" viewBox="0 0 180 180" fill="none">' +
          '<circle cx="90" cy="90" r="78" stroke="currentColor" stroke-width="1"/>' +
          '<circle cx="90" cy="90" r="56" stroke="currentColor" stroke-width="1" stroke-dasharray="4 5"/>' +
          '<circle cx="90" cy="90" r="34" stroke="currentColor" stroke-width="1"/>' +
        '</svg>' +
        '<div class="adastra-con-brand">' +
          '<div class="adastra-con-emblem">' + RHINE_INFINITY_SVG + '</div>' +
          '<div>' +
            '<div class="adastra-con-title">Ad Astra</div>' +
            '<div class="adastra-con-meta">LONE TRAIL // <span id="adastra-con-clock">T+00:00:00</span></div>' +
          '</div>' +
        '</div>' +
        '<button type="button" class="adastra-con-switch" id="adastra-con-power">' +
          '<span class="adastra-sw-led"></span>' +
          '<span id="adastra-con-power-lbl">ONLINE</span>' +
        '</button>' +
      '</div>' +
      '<div class="adastra-con-stripe"></div>' +
      '<div class="adastra-con-body">' +
        '<div>' +
          '<div class="adastra-con-sec">ORBITAL PHASE // 孤星阶段视角</div>' +
          '<div class="adastra-phase-hero-grid">' +
            '<button type="button" class="adastra-phase-card" data-preset="' + pLunar.id + '">' +
              '<div class="adastra-phase-swatch" style="background:#f3f1e8;color:#181a1f">' +
                '<div class="adastra-sw-bar"></div>' +
                '<div class="adastra-sw-line" style="background:#16181c"></div>' +
              '</div>' +
              '<div class="adastra-phase-en">' + pLunar.english + '</div>' +
              '<div class="adastra-phase-zh">' + pLunar.name + '</div>' +
            '</button>' +
            '<button type="button" class="adastra-phase-card" data-preset="' + pStar.id + '">' +
              '<div class="adastra-phase-swatch" style="background:#111317;color:#f4f2ea">' +
                '<div class="adastra-sw-bar"></div>' +
                '<div class="adastra-sw-line" style="background:#f4f2ea"></div>' +
              '</div>' +
              '<div class="adastra-phase-en">' + pStar.english + '</div>' +
              '<div class="adastra-phase-zh">' + pStar.name + '</div>' +
            '</button>' +
          '</div>' +
          '<div class="adastra-phase-sub-grid">' +
            '<button type="button" class="adastra-phase-mini" data-preset="' + pRhine.id + '">' +
              '<span class="adastra-mini-dot" style="background:' + pRhine.dot + '"></span>' +
              '<span>' + pRhine.name + '</span>' +
            '</button>' +
            '<button type="button" class="adastra-phase-mini" data-preset="' + pStasis.id + '">' +
              '<span class="adastra-mini-dot" style="background:' + pStasis.dot + '"></span>' +
              '<span>' + pStasis.name + '</span>' +
            '</button>' +
          '</div>' +
        '</div>' +
        '<div>' +
          '<div class="adastra-con-sec">MEDALLION SUBSYSTEMS</div>' +
          '<div class="adastra-medallion-row">' +
            '<button type="button" class="adastra-medallion-btn" id="adastra-med-motion">' +
              '<span class="adastra-med-disc">✦</span>' +
              '<span class="adastra-med-lbl">星图动效</span>' +
            '</button>' +
            '<button type="button" class="adastra-medallion-btn" id="adastra-med-boot">' +
              '<span class="adastra-med-disc">◎</span>' +
              '<span class="adastra-med-lbl">序幕动画</span>' +
            '</button>' +
            '<button type="button" class="adastra-medallion-btn" id="adastra-med-sound">' +
              '<span class="adastra-med-disc">♪</span>' +
              '<span class="adastra-med-lbl">机械微音</span>' +
            '</button>' +
            '<button type="button" class="adastra-medallion-btn" id="adastra-med-replay">' +
              '<span class="adastra-med-disc">▶</span>' +
              '<span class="adastra-med-lbl">重播序幕</span>' +
            '</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="adastra-con-foot">' +
        '<span>Alt+Shift+A 开关 · P 切相 · B 重播</span>' +
        '<span>v2.0</span>' +
      '</div>';

    document.body.appendChild(con);

    con.querySelector('#adastra-con-power').addEventListener('click', () => {
      setEnabled(!cfg.enabled, true);
      playRelaySound(cfg.enabled ? 'on' : 'off');
    });

    con.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setPreset(btn.getAttribute('data-preset'));
        playRelaySound('phase');
      });
    });

    con.querySelector('#adastra-med-motion').addEventListener('click', () => {
      setMotion(!cfg.motion);
      playRelaySound(cfg.motion ? 'on' : 'off');
    });

    con.querySelector('#adastra-med-boot').addEventListener('click', () => {
      cfg.bootOnStart = !cfg.bootOnStart;
      saveConfig();
      renderConsole();
      playRelaySound(cfg.bootOnStart ? 'on' : 'off');
    });

    con.querySelector('#adastra-med-sound').addEventListener('click', () => {
      cfg.sound = !cfg.sound;
      saveConfig();
      renderConsole();
      playRelaySound('on');
    });

    con.querySelector('#adastra-med-replay').addEventListener('click', () => {
      closeConsole();
      if (!cfg.enabled) setEnabled(true, false);
      playBootSplash();
    });

    renderConsole();
    return con;
  }

  function renderConsole() {
    const con = document.getElementById('adastra-console');
    if (!con) return;
    const sw = con.querySelector('#adastra-con-power');
    const swLbl = con.querySelector('#adastra-con-power-lbl');
    if (sw) sw.classList.toggle('on', cfg.enabled);
    if (swLbl) swLbl.textContent = cfg.enabled ? 'ONLINE' : 'BYPASS';

    con.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-preset') === cfg.preset);
    });
    const mMot = con.querySelector('#adastra-med-motion');
    const mBoot = con.querySelector('#adastra-med-boot');
    const mSnd = con.querySelector('#adastra-med-sound');
    if (mMot) mMot.classList.toggle('active', cfg.motion);
    if (mBoot) mBoot.classList.toggle('active', cfg.bootOnStart);
    if (mSnd) mSnd.classList.toggle('active', cfg.sound);
  }

  function toggleConsole(anchor) {
    const con = ensureConsole();
    if (!con) return;
    const open = !con.classList.contains('open');
    if (open) {
      renderConsole();
      const target = anchor || document.getElementById('adastra-topbar-trigger') || document.body;
      const rect = target.getBoundingClientRect();
      const left = Math.max(8, Math.min(window.innerWidth - 392, rect.right - 384));
      const top = Math.min(window.innerHeight - 360, rect.bottom + 8);
      con.style.left = left + 'px';
      con.style.top = Math.max(36, top) + 'px';
      con.classList.add('open');
    } else {
      con.classList.remove('open');
    }
  }

  function closeConsole() {
    const con = document.getElementById('adastra-console');
    if (con) con.classList.remove('open');
  }

  /* ==================== 6. PHASE SHOCKWAVE & 5-STAGE PV BOOT SPLASH ==================== */

  function playPhaseWave() {
    if (!cfg.enabled || !cfg.motion || isPrefersReducedMotion() || !document.body) return;
    const old = document.getElementById('adastra-phase-wave');
    if (old) old.remove();
    if (waveTimer) window.clearTimeout(waveTimer);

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

  function clearBootTimers() {
    while (bootTimers.length) window.clearTimeout(bootTimers.pop());
  }

  function triggerStaggeredReveal() {
    if (isPrefersReducedMotion() || !cfg.motion) return;
    if (enterTimer) window.clearTimeout(enterTimer);
    document.documentElement.classList.add('adastra-entering');
    enterTimer = window.setTimeout(() => {
      document.documentElement.classList.remove('adastra-entering');
      enterTimer = 0;
    }, 520);
  }

  function dismissBootSplash(immediate) {
    clearBootTimers();
    const root = document.getElementById('adastra-splash-root');
    if (!root) return;
    if (immediate || isPrefersReducedMotion()) {
      root.remove();
      return;
    }
    if (root.classList.contains('adastra-exiting')) return;
    root.classList.add('adastra-exiting');
    triggerStaggeredReveal();
    bootTimers.push(window.setTimeout(() => {
      if (root.parentElement) root.remove();
    }, 600));
  }

  function playBootSplash() {
    if (!document.body) return;
    clearBootTimers();
    const prev = document.getElementById('adastra-splash-root');
    if (prev) prev.remove();
    try { sessionStorage.setItem(BOOT_SESSION_KEY, '1'); } catch (_) {}

    const preset = getActivePreset();
    playRelaySound('boot');

    const root = document.createElement('div');
    root.id = 'adastra-splash-root';
    root.className = 'notranslate';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'Ad Astra Lone Trail Boot Sequence');
    root.innerHTML =
      '<div class="adastra-sp-bg"></div>' +
      '<div class="adastra-sp-arc" aria-hidden="true"></div>' +
      '<div class="adastra-sp-shutter top">' +
        '<span>RHINE LAB // PIONEER PROJECT</span>' +
        '<span>28.5729°N 80.6490°W // ' + preset.code + '</span>' +
      '</div>' +
      '<div class="adastra-sp-shutter bot">' +
        '<span>PER ASPERA AD ASTRA</span>' +
        '<button type="button" class="adastra-sp-skip">[ SKIP // ESC ]</button>' +
      '</div>' +
      '<div class="adastra-sp-center">' +
        '<svg class="adastra-sp-svg" viewBox="0 0 200 200" fill="none" aria-hidden="true">' +
          '<circle class="adastra-sp-draw" cx="100" cy="100" r="88" stroke="currentColor" stroke-opacity="0.24" stroke-width="1" stroke-dasharray="4 6"/>' +
          '<circle class="adastra-sp-draw" cx="100" cy="100" r="68" stroke="currentColor" stroke-opacity="0.45" stroke-width="1"/>' +
          '<circle class="adastra-sp-draw" cx="100" cy="100" r="48" stroke="currentColor" stroke-opacity="0.28" stroke-width="0.9" stroke-dasharray="2 5"/>' +
          '<ellipse class="adastra-sp-draw" cx="100" cy="100" rx="84" ry="30" transform="rotate(-24 100 100)" stroke="#b93a32" stroke-width="1.8"/>' +
          '<ellipse class="adastra-sp-draw" cx="100" cy="100" rx="74" ry="24" transform="rotate(28 100 100)" stroke="#74b8ae" stroke-width="1.2"/>' +
          '<path d="M75 108c-6.6 0-12-5.4-12-12s5.4-12 12-12c8.4 0 14.4 8.4 20 12 5.6 3.6 11.6 12 20 12 6.6 0 12-5.4 12-12s-5.4-12-12-12c-8.4 0-14.4 8.4-20 12-5.6 3.6-11.6 12-20 12z" stroke="#16181c" stroke-width="2.6" stroke-linecap="round"/>' +
          '<circle cx="171" cy="68" r="4" fill="#e59a38"/>' +
        '</svg>' +
        '<div class="adastra-sp-kicker">ARKNIGHTS // LONE TRAIL DESIGN SYSTEM</div>' +
        '<div class="adastra-sp-title">Ad Astra</div>' +
        '<div class="adastra-sp-sub">LONE TRAIL · 孤星</div>' +
        '<div class="adastra-sp-stripe"></div>' +
        '<div class="adastra-sp-epigraph">「' + preset.epigraph + '」</div>' +
        '<div class="adastra-sp-countdown"><span>LAUNCH SEQUENCE</span><strong id="adastra-sp-t">T-03</strong></div>' +
      '</div>';

    root.addEventListener('click', () => dismissBootSplash(false));
    const skipBtn = root.querySelector('.adastra-sp-skip');
    if (skipBtn) {
      skipBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        dismissBootSplash(false);
      });
    }
    document.body.appendChild(root);

    const tEl = root.querySelector('#adastra-sp-t');
    if (isPrefersReducedMotion()) {
      if (tEl) tEl.textContent = 'LIFTOFF';
      bootTimers.push(window.setTimeout(() => dismissBootSplash(true), 320));
      return;
    }

    bootTimers.push(window.setTimeout(() => { if (tEl) tEl.textContent = 'T-02'; }, 520));
    bootTimers.push(window.setTimeout(() => { if (tEl) tEl.textContent = 'T-01'; }, 1040));
    bootTimers.push(window.setTimeout(() => { if (tEl) tEl.textContent = 'LIFTOFF'; }, 1560));
    bootTimers.push(window.setTimeout(() => dismissBootSplash(false), 2380));
  }

  /* ==================== 7. ENGINE STATE SYNC & LIFECYCLE ==================== */

  function syncTitleBarOverlay() {
    if (!cfg.enabled) return;
    const api = window.electronNative && typeof window.electronNative.setTitleBarOverlay === 'function'
      ? window.electronNative
      : null;
    if (!api) return;
    const preset = getActivePreset();
    const pair = preset.titlebar || ['#16181c', '#f3f1e8'];
    const key = preset.id + ':' + pair[0] + ':' + pair[1];
    if (key === lastTitleBarKey) return;
    lastTitleBarKey = key;
    try { void api.setTitleBarOverlay({ color: pair[0], symbolColor: pair[1] }); } catch (_) {}
  }

  function applyRootAttributes() {
    const h = document.documentElement;
    if (!h) return;
    const preset = getActivePreset();
    h.setAttribute('data-astra-engine', cfg.enabled ? 'on' : 'off');
    h.setAttribute('data-astra-preset', preset.id);
    if (preset.polarity === 'dark') {
      h.setAttribute('data-astra-dark', '1');
    } else {
      h.removeAttribute('data-astra-dark');
    }
  }

  function detectStreaming() {
    if (manualActivity) return manualActivity === 'active';
    const composer = document.querySelector('.surface-composer');
    if (!composer) return false;
    return !!composer.querySelector('button[aria-label*="Stop"], button[aria-label*="停止"], button[data-testid="input-stop-button"]');
  }

  function syncStreamingAttr() {
    const streaming = cfg.enabled && detectStreaming();
    if (streaming) document.documentElement.setAttribute('data-astra-streaming', '1');
    else document.documentElement.removeAttribute('data-astra-streaming');
  }

  function syncRuntime(withWave) {
    applyRootAttributes();
    scanAndOverrideHostVars();
    mountStageLayer();
    mountSidebarCrest();
    syncEmptyHero();
    mountTopbarTrigger();
    renderConsole();
    syncTitleBarOverlay();
    syncStreamingAttr();

    if (withWave && cfg.enabled) {
      playPhaseWave();
    }
    if (!cfg.enabled) {
      dismissBootSplash(true);
      const w = document.getElementById('adastra-phase-wave');
      if (w) w.remove();
    }
  }

  function setEnabled(next, withWave) {
    cfg.enabled = !!next;
    saveConfig();
    syncRuntime(!!withWave);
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

  function setMotion(on) {
    cfg.motion = !!on;
    saveConfig();
    renderConsole();
    if (cfg.motion) startFxLoop();
    else stopFxLoop();
    return cfg.motion;
  }

  function bindEvents() {
    if (observersBound) return;
    observersBound = true;

    window.addEventListener('mousemove', (e) => {
      if (!cfg.enabled || !cfg.motion) return;
      fxMouseX = (e.clientX / Math.max(1, window.innerWidth)) - 0.5;
      fxMouseY = (e.clientY / Math.max(1, window.innerHeight)) - 0.5;
    }, { passive: true });

    document.addEventListener('pointerdown', (e) => {
      if (e.target instanceof Element && e.target.closest('#adastra-console, #adastra-topbar-trigger')) return;
      closeConsole();
    }, true);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (document.getElementById('adastra-splash-root')) {
          e.preventDefault();
          dismissBootSplash(false);
          return;
        }
        const con = document.getElementById('adastra-console');
        if (con && con.classList.contains('open')) {
          e.preventDefault();
          closeConsole();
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
          playRelaySound('phase');
        }
      }
    }, true);

    document.addEventListener('visibilitychange', () => {
      document.documentElement.classList.toggle('adastra-paused', document.hidden);
      if (document.hidden) stopFxLoop();
      else startFxLoop();
    });
  }

  function startTicker() {
    if (tickTimer) return;
    tickTimer = window.setInterval(() => {
      mountTopbarTrigger();
      mountSidebarCrest();
      syncEmptyHero();
      syncStreamingAttr();
      refreshTriggerView();
    }, 1000);
  }

  function init() {
    bindEvents();
    syncRuntime(false);
    startTicker();

    let alreadyBooted = false;
    try { alreadyBooted = sessionStorage.getItem(BOOT_SESSION_KEY) === '1'; } catch (_) {}
    if (cfg.enabled && cfg.bootOnStart && !alreadyBooted) {
      playBootSplash();
    }

    // Re-sweep dynamically loaded Antigravity stylesheets after hydration
    window.setTimeout(() => {
      scanAndOverrideHostVars();
      lastTitleBarKey = '';
      syncTitleBarOverlay();
    }, 800);
  }

  const API = {
    version: '2.0.0',
    brand: 'Ad Astra',
    enable: () => setEnabled(true, true),
    disable: () => setEnabled(false, false),
    toggle: () => setEnabled(!cfg.enabled, true),
    setPreset,
    setMotion,
    setSound: (on) => { cfg.sound = !!on; saveConfig(); renderConsole(); return cfg.sound; },
    setBootOnStart: (on) => { cfg.bootOnStart = !!on; saveConfig(); renderConsole(); return cfg.bootOnStart; },
    replayBoot: playBootSplash,
    dismissBoot: () => dismissBootSplash(false),
    setActivityState: (s) => { manualActivity = (s === 'active' || s === 'nominal') ? s : null; syncStreamingAttr(); refreshTriggerView(); },
    openConsole: () => toggleConsole(document.getElementById('adastra-topbar-trigger')),
    closeConsole,
    getState: () => Object.assign({}, cfg),
    listPresets: () => PRESETS.map((p) => Object.assign({}, p))
  };

  window.__AD_ASTRA__ = API;
  window.__ASTRA_ENGINE__ = API;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
