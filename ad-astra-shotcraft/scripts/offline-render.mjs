import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SHOTCRAFT_DIR = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(SHOTCRAFT_DIR, '..');
const PLAYGROUND_DIR = path.join(REPO_ROOT, 'packages', 'playground');
const CLIPS_DIR = path.join(SHOTCRAFT_DIR, 'public', 'clips');
const TEXTURES_DIR = path.join(SHOTCRAFT_DIR, 'public', 'textures');

const PHASES = ['lunar', 'starfield', 'rhine', 'stasis', 'monochrome', 'cathode'];
const FPS = 30;
const STEP_MS = 1000 / FPS;

fs.mkdirSync(CLIPS_DIR, { recursive: true });
fs.mkdirSync(TEXTURES_DIR, { recursive: true });

function findExecutable(candidates) {
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  return null;
}

const CHROME_PATH = findExecutable([
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
]);

if (!CHROME_PATH) {
  throw new Error('Could not find Chrome or Edge executable for playwright-core');
}

function resolveFfmpeg() {
  // Prefer PATH (caller refreshes PATH or Winget links)
  const localAppData = process.env.LOCALAPPDATA || '';
  const wingetDir = path.join(localAppData, 'Microsoft', 'WinGet', 'Links', 'ffmpeg.exe');
  if (fs.existsSync(wingetDir)) return wingetDir;
  return 'ffmpeg';
}

const FFMPEG_BIN = resolveFfmpeg();

async function waitForServer(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Retry until Vite binds
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for Vite server at ${url}`);
}

function startViteServer() {
  const viteProc = spawn(
    process.platform === 'win32' ? 'npx.cmd' : 'npx',
    ['vite', '--port', '4179', '--strictPort', '--host', '127.0.0.1'],
    {
      cwd: PLAYGROUND_DIR,
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: process.platform === 'win32',
    }
  );
  viteProc.stdout?.on('data', () => {});
  viteProc.stderr?.on('data', (d) => {
    const msg = d.toString().trim();
    if (msg && !msg.includes('ExperimentalWarning')) {
      console.error(`[vite] ${msg}`);
    }
  });
  return viteProc;
}

function spawnFfmpegEncoder(outMp4Path) {
  const ff = spawn(
    FFMPEG_BIN,
    [
      '-y',
      '-f', 'image2pipe',
      '-vcodec', 'png',
      '-r', String(FPS),
      '-i', 'pipe:0',
      '-vf', 'scale=1920:1080:flags=lanczos,format=yuv420p',
      '-c:v', 'libx264',
      '-crf', '15',
      '-preset', 'medium',
      '-movflags', '+faststart',
      outMp4Path,
    ],
    { stdio: ['pipe', 'ignore', 'pipe'] }
  );
  let stderr = '';
  ff.stderr.on('data', (chunk) => {
    stderr += chunk.toString();
  });
  return {
    proc: ff,
    writeFrame(buf) {
      return new Promise((resolve, reject) => {
        if (!ff.stdin.writable) {
          reject(new Error(`ffmpeg stdin closed for ${outMp4Path}: ${stderr}`));
          return;
        }
        const ok = ff.stdin.write(buf, (err) => {
          if (err) reject(err);
        });
        if (ok) {
          resolve();
        } else {
          ff.stdin.once('drain', resolve);
        }
      });
    },
    finish() {
      return new Promise((resolve, reject) => {
        ff.on('close', (code) => {
          if (code === 0) resolve();
          else reject(new Error(`ffmpeg exited with ${code} for ${outMp4Path}\n${stderr.slice(-800)}`));
        });
        ff.stdin.end();
      });
    },
  };
}

function saveJpgFromPngBuffer(pngBuffer, outJpgPath) {
  return new Promise((resolve, reject) => {
    const ff = spawn(
      FFMPEG_BIN,
      [
        '-y',
        '-f', 'image2pipe',
        '-vcodec', 'png',
        '-i', 'pipe:0',
        '-vf', 'scale=1920:1080:flags=lanczos',
        '-q:v', '2',
        outJpgPath,
      ],
      { stdio: ['pipe', 'ignore', 'pipe'] }
    );
    let err = '';
    ff.stderr.on('data', (c) => { err += c.toString(); });
    ff.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg jpg failed (${code}): ${err}`));
    });
    ff.stdin.end(pngBuffer);
  });
}

async function openDeterministicPage(browser, mode, initialPhase) {
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1.5,
  });
  const page = await context.newPage();

  await page.addInitScript(() => {
    window.__AD_ASTRA_OFFLINE__ = true;
    try {
      window.sessionStorage.setItem('adastra-engine:booted:v3', '1');
    } catch {}
  });

  await page.clock.install({ time: new Date('2026-12-09T12:00:00Z') });
  const targetUrl = `http://127.0.0.1:4179/showcase.html?mode=${mode}&phase=${initialPhase}&skipBoot=1`;
  await page.goto(targetUrl, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.clock.pauseAt(Date.now() + 120);

  // Wait until __SHOWCASE__ is registered
  await page.waitForFunction(() => Boolean(window.__SHOWCASE__));
  return { context, page };
}

async function renderClip({
  browser,
  mode,
  initialPhase,
  totalFrames,
  outMp4,
  stillFrame = -1,
  outJpg = null,
  onFrame,
}) {
  const { context, page } = await openDeterministicPage(browser, mode, initialPhase);
  const encoder = spawnFfmpegEncoder(outMp4);
  let elapsedMs = 0;

  try {
    for (let f = 0; f < totalFrames; f += 1) {
      if (onFrame) {
        await onFrame(page, f);
      }

      // Advance deterministic virtual clock by one 30fps tick
      await page.clock.runFor(Math.round(STEP_MS));
      elapsedMs += STEP_MS;

      // Lockstep sync CSS/WAAPI animations to deterministic frame clock
      await page.evaluate((tMs) => {
        const anims = document.getAnimations({ subtree: true });
        for (const a of anims) {
          try {
            if (typeof a.__scBaseMs !== 'number') {
              a.__scBaseMs = tMs;
            }
            a.pause();
            a.currentTime = Math.max(0, tMs - a.__scBaseMs);
          } catch {}
        }
      }, elapsedMs);

      const png = await page.screenshot({ type: 'png', animations: 'allow' });
      await encoder.writeFrame(png);

      if (f === stillFrame && outJpg) {
        await saveJpgFromPngBuffer(png, outJpg);
      }
    }
    await encoder.finish();

    // Verify interop assertions before closing page
    const sanity = await page.evaluate(() => {
      const dockAttr = document.querySelector('.surface-composer-card')?.getAttribute('data-astra-bottom-dock');
      const prismAttr = document.documentElement.getAttribute('data-ag-cs-style');
      const pulseRoot = document.querySelector('#ag-pulse-status-bar')?.shadowRoot;
      const prismRoot = document.querySelector('[data-testid="ag-prism-dock-host"]')?.shadowRoot;
      return {
        dockAttr,
        prismAttr,
        hasPulseCompatStyle: Boolean(pulseRoot?.getElementById('adastra-pulse-compat')),
        hasPrismCompatStyle: Boolean(prismRoot?.getElementById('adastra-prism-dock-compat')),
      };
    });
    console.log(`[ok] ${path.basename(outMp4)} (${totalFrames}f) sanity=${JSON.stringify(sanity)}`);
  } finally {
    await context.close();
  }
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const smokeOnly = args.has('--smoke');

  console.log(`[offline-render] Chrome: ${CHROME_PATH}`);
  console.log(`[offline-render] FFmpeg: ${FFMPEG_BIN}`);
  const viteProc = startViteServer();
  let browser;

  try {
    await waitForServer('http://127.0.0.1:4179/showcase.html');
    browser = await chromium.launch({
      executablePath: CHROME_PATH,
      headless: true,
      args: [
        '--disable-gpu-vsync',
        '--force-color-profile=srgb',
        '--disable-background-timer-throttling',
        '--disable-renderer-backgrounding',
      ],
    });

    const phaseIndices = smokeOnly ? [1] : [0, 1, 2, 3, 4, 5];

    // 1. Mode A: DataPack per-phase clips (105f = 3.5s each) + high-res stills
    for (const idx of phaseIndices) {
      const phaseId = PHASES[idx];
      const n = idx + 1;
      await renderClip({
        browser,
        mode: 'datapack',
        initialPhase: phaseId,
        totalFrames: 105,
        stillFrame: 52,
        outMp4: path.join(CLIPS_DIR, `v2_dp_${n}.mp4`),
        outJpg: path.join(TEXTURES_DIR, `v2_dp_${n}.jpg`),
        onFrame: async (page, f) => {
          const nx = Math.sin((f / 105) * Math.PI * 2) * 0.55;
          const ny = Math.cos((f / 105) * Math.PI * 2) * 0.35;
          await page.evaluate(
            ({ fx, fy, pop }) => {
              window.__SHOWCASE__?.setPointer(fx, fy);
              window.__SHOWCASE__?.setPopover(pop);
            },
            { fx: nx, fy: ny, pop: f >= 24 && f <= 88 }
          );
        },
      });
    }

    // 2. Mode B: Obsidian Prism (standalone, NO DataPack) per-phase clips (105f = 3.5s each)
    for (const idx of phaseIndices) {
      const phaseId = PHASES[idx];
      const n = idx + 1;
      await renderClip({
        browser,
        mode: 'prism',
        initialPhase: phaseId,
        totalFrames: 105,
        stillFrame: 48,
        outMp4: path.join(CLIPS_DIR, `v2_prism_${n}.mp4`),
        outJpg: path.join(TEXTURES_DIR, `v2_prism_${n}.jpg`),
        onFrame: async (page, f) => {
          const nx = Math.sin((f / 105) * Math.PI * 2) * 0.6;
          const ny = Math.cos((f / 105) * Math.PI * 2) * 0.4;
          await page.evaluate(
            ({ fx, fy }) => {
              window.__SHOWCASE__?.setPointer(fx, fy);
              window.__SHOWCASE__?.setDockOpen(true);
            },
            { fx: nx, fy: ny }
          );
        },
      });
    }

    if (!smokeOnly) {
      // 3. Mode A full 6-phase cycle clip (240f = 8.0s, 40f per phase + live shockwaves)
      await renderClip({
        browser,
        mode: 'datapack',
        initialPhase: 'lunar',
        totalFrames: 240,
        stillFrame: 56,
        outMp4: path.join(CLIPS_DIR, 'v2_dp_cycle.mp4'),
        outJpg: path.join(TEXTURES_DIR, 'v2_dp_cycle_hero.jpg'),
        onFrame: async (page, f) => {
          if (f > 0 && f % 40 === 0) {
            const nextPhase = PHASES[Math.min(5, Math.floor(f / 40))];
            await page.evaluate((id) => window.__SHOWCASE__?.setPhase(id, true), nextPhase);
          }
          const inStarfieldPop = f >= 48 && f <= 76;
          const inStasisPop = f >= 128 && f <= 156;
          const nx = Math.sin((f / 120) * Math.PI * 2) * 0.5;
          const ny = Math.cos((f / 120) * Math.PI * 2) * 0.3;
          await page.evaluate(
            ({ pop, fx, fy }) => {
              window.__SHOWCASE__?.setPopover(pop);
              window.__SHOWCASE__?.setPointer(fx, fy);
            },
            { pop: inStarfieldPop || inStasisPop, fx: nx, fy: ny }
          );
        },
      });

      // 4. Mode B full 6-phase cycle clip (240f = 8.0s, 40f per phase + live shockwaves)
      await renderClip({
        browser,
        mode: 'prism',
        initialPhase: 'lunar',
        totalFrames: 240,
        stillFrame: 56,
        outMp4: path.join(CLIPS_DIR, 'v2_prism_cycle.mp4'),
        outJpg: path.join(TEXTURES_DIR, 'v2_prism_cycle_hero.jpg'),
        onFrame: async (page, f) => {
          if (f > 0 && f % 40 === 0) {
            const nextPhase = PHASES[Math.min(5, Math.floor(f / 40))];
            await page.evaluate((id) => window.__SHOWCASE__?.setPhase(id, true), nextPhase);
          }
          const nx = Math.sin((f / 120) * Math.PI * 2) * 0.55;
          const ny = Math.cos((f / 120) * Math.PI * 2) * 0.35;
          await page.evaluate(
            ({ fx, fy }) => {
              window.__SHOWCASE__?.setDockOpen(true);
              window.__SHOWCASE__?.setPointer(fx, fy);
            },
            { fx: nx, fy: ny }
          );
        },
      });
    }

    console.log('[offline-render] All clips & stills rendered successfully.');
  } finally {
    if (browser) await browser.close();
    if (viteProc && !viteProc.killed) {
      if (process.platform === 'win32') {
        spawn('taskkill', ['/pid', String(viteProc.pid), '/T', '/F'], { stdio: 'ignore' });
      } else {
        viteProc.kill('SIGTERM');
      }
    }
  }
}

main().catch((err) => {
  console.error('[offline-render] FATAL:', err);
  process.exit(1);
});
