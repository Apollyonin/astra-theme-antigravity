import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { getSnapshot, updateConfig, type StudioSnapshot } from './config-store.js';
import { STUDIO_VERSION } from './update-checker.js';

const execFileAsync = promisify(execFile);

const TRUSTED_GITHUB_CDN_HOSTS = new Set([
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'github-releases.githubusercontent.com',
  'codeload.github.com',
]);

const ALLOWED_REPOS = new Set([
  'Lumidarin/agy-capsule',
  'ATtacK030130/antigrative-dashboard',
]);

export interface CompanionInstallItemResult {
  id: 'agy-capsule' | 'antigravity-pulse';
  name: string;
  ok: boolean;
  version: string;
  sourceUrl: string;
  message: string;
}

export interface DataDisplayPackInstallResult {
  ok: boolean;
  adapted: boolean;
  restartRequired: boolean;
  capsule: CompanionInstallItemResult;
  dashboard: CompanionInstallItemResult;
  snapshot: StudioSnapshot;
  message: string;
}

interface GithubReleaseAsset {
  name?: string;
  browser_download_url?: string;
}

interface GithubReleasePayload {
  tag_name?: string;
  html_url?: string;
  assets?: GithubReleaseAsset[];
}

function isAllowedCompanionUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (host === 'api.github.com') {
      return [...ALLOWED_REPOS].some((repo) => parsed.pathname.startsWith(`/repos/${repo}/`));
    }
    if (host === 'github.com') {
      return [...ALLOWED_REPOS].some((repo) => parsed.pathname.startsWith(`/${repo}/`));
    }
    return TRUSTED_GITHUB_CDN_HOSTS.has(host);
  } catch {
    return false;
  }
}

async function fetchGithubBuffer(rawUrl: string, accept = 'application/octet-stream, application/json'): Promise<Buffer> {
  if (!isAllowedCompanionUrl(rawUrl)) {
    throw new Error(`Untrusted URL blocked: ${rawUrl}`);
  }
  const res = await fetch(rawUrl, {
    headers: {
      'User-Agent': `ad-astra-studio/${STUDIO_VERSION}`,
      Accept: accept,
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(45000),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${rawUrl}`);
  }
  if (res.url && !isAllowedCompanionUrl(res.url)) {
    throw new Error(`Redirect landed on untrusted host: ${res.url}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

async function fetchLatestGithubRelease(repo: string): Promise<GithubReleasePayload | null> {
  try {
    const buf = await fetchGithubBuffer(
      `https://api.github.com/repos/${repo}/releases/latest`,
      'application/vnd.github+json'
    );
    return JSON.parse(buf.toString('utf8')) as GithubReleasePayload;
  } catch {
    return null;
  }
}

async function runCommand(cmd: string, args: string[], cwd: string): Promise<string> {
  const { stdout, stderr } = await execFileAsync(cmd, args, {
    cwd,
    timeout: 90000,
    windowsHide: true,
    maxBuffer: 4 * 1024 * 1024,
  });
  return `${stdout || ''}\n${stderr || ''}`.trim();
}

async function extractZipArchive(zipPath: string, destDir: string): Promise<void> {
  fs.mkdirSync(destDir, { recursive: true });
  const pyBins = process.platform === 'win32' ? ['python', 'py'] : ['python3', 'python'];
  for (const bin of pyBins) {
    const args =
      bin === 'py'
        ? ['-3', '-m', 'zipfile', '-e', zipPath, destDir]
        : ['-m', 'zipfile', '-e', zipPath, destDir];
    try {
      await runCommand(bin, args, destDir);
      return;
    } catch {
      // Try next extractor
    }
  }
  if (process.platform === 'win32') {
    await runCommand(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${destDir.replace(/'/g, "''")}' -Force`,
      ],
      destDir
    );
    return;
  }
  await runCommand('unzip', ['-o', zipPath, '-d', destDir], destDir);
}

function findFileUpToDepth(rootDir: string, fileName: string, maxDepth = 3): string | null {
  const queue: Array<{ dir: string; depth: number }> = [{ dir: rootDir, depth: 0 }];
  while (queue.length > 0) {
    const item = queue.shift()!;
    const candidate = path.join(item.dir, fileName);
    if (fs.existsSync(candidate)) return item.dir;
    if (item.depth >= maxDepth) continue;
    for (const entry of fs.readdirSync(item.dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        queue.push({ dir: path.join(item.dir, entry.name), depth: item.depth + 1 });
      }
    }
  }
  return null;
}

function readInstalledPluginVersion(pluginId: string): string {
  try {
    const p = path.join(os.homedir(), '.gemini', 'config', 'plugins', pluginId, 'plugin.json');
    if (!fs.existsSync(p)) return '';
    const parsed = JSON.parse(fs.readFileSync(p, 'utf8')) as { version?: unknown };
    return typeof parsed.version === 'string' ? parsed.version.trim() : '';
  } catch {
    return '';
  }
}

async function installAgyCapsule(workDir: string): Promise<CompanionInstallItemResult> {
  const repo = 'Lumidarin/agy-capsule';
  const rel = await fetchLatestGithubRelease(repo);
  const tag = rel?.tag_name?.trim() || '';
  const zipUrl = tag
    ? `https://github.com/${repo}/archive/refs/tags/${encodeURIComponent(tag)}.zip`
    : `https://github.com/${repo}/archive/refs/heads/main.zip`;
  const sourceUrl = rel?.html_url || `https://github.com/${repo}/releases/latest`;

  try {
    const zipBuf = await fetchGithubBuffer(zipUrl);
    const zipPath = path.join(workDir, 'agy-capsule.zip');
    const extractDir = path.join(workDir, 'agy-capsule-src');
    fs.writeFileSync(zipPath, zipBuf);
    await extractZipArchive(zipPath, extractDir);

    const repoRoot =
      findFileUpToDepth(extractDir, path.join('scripts', 'manage-plugin.ps1')) ||
      findFileUpToDepth(extractDir, 'install.sh') ||
      findFileUpToDepth(extractDir, 'plugin.json');
    if (!repoRoot) {
      throw new Error('Could not locate agy-capsule installer inside downloaded archive');
    }

    if (process.platform === 'win32') {
      const psScript = path.join(repoRoot, 'scripts', 'manage-plugin.ps1');
      if (fs.existsSync(psScript)) {
        await runCommand(
          'powershell.exe',
          ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', psScript, '-Action', 'install'],
          repoRoot
        );
      } else {
        throw new Error('Missing scripts/manage-plugin.ps1 in agy-capsule archive');
      }
    } else {
      const shScript = path.join(repoRoot, 'install.sh');
      await runCommand('sh', [shScript], repoRoot);
    }

    const installedVer = readInstalledPluginVersion('agy-capsule') || tag.replace(/^v/i, '');
    return {
      id: 'agy-capsule',
      name: 'AGY Capsule',
      ok: true,
      version: installedVer,
      sourceUrl,
      message: `AGY Capsule v${installedVer || 'latest'} installed`,
    };
  } catch (err) {
    return {
      id: 'agy-capsule',
      name: 'AGY Capsule',
      ok: false,
      version: readInstalledPluginVersion('agy-capsule'),
      sourceUrl,
      message: err instanceof Error ? err.message : String(err),
    };
  }
}

async function installAntigrativeDashboard(workDir: string): Promise<CompanionInstallItemResult> {
  const repo = 'ATtacK030130/antigrative-dashboard';
  const rel = await fetchLatestGithubRelease(repo);
  const tag = rel?.tag_name?.trim() || '';
  const sourceUrl = rel?.html_url || `https://github.com/${repo}/releases/latest`;

  try {
    const assets = Array.isArray(rel?.assets) ? rel.assets : [];
    const zipAsset = assets.find(
      (a) =>
        typeof a.name === 'string' &&
        /^antigrative-dashboard-(?!ide-).*\.zip$/i.test(a.name) &&
        typeof a.browser_download_url === 'string'
    );
    if (!zipAsset?.browser_download_url || !zipAsset.name) {
      throw new Error('Latest release zip asset not found for Antigrative Dashboard');
    }

    const zipBuf = await fetchGithubBuffer(zipAsset.browser_download_url);
    const shaAsset = assets.find(
      (a) => a.name === `${zipAsset.name}.sha256` && typeof a.browser_download_url === 'string'
    );
    if (shaAsset?.browser_download_url) {
      const shaText = (await fetchGithubBuffer(shaAsset.browser_download_url)).toString('utf8').trim();
      const expected = shaText.split(/\s+/)[0]?.toLowerCase();
      if (expected && /^[0-9a-f]{64}$/.test(expected)) {
        const actual = crypto.createHash('sha256').update(zipBuf).digest('hex').toLowerCase();
        if (actual !== expected) {
          throw new Error(`SHA-256 mismatch for ${zipAsset.name}`);
        }
      }
    }

    const zipPath = path.join(workDir, 'antigrative-dashboard.zip');
    const extractDir = path.join(workDir, 'antigrative-dashboard-src');
    fs.writeFileSync(zipPath, zipBuf);
    await extractZipArchive(zipPath, extractDir);

    const repoRoot = findFileUpToDepth(extractDir, 'manage.py');
    if (!repoRoot) {
      throw new Error('Could not locate manage.py inside downloaded Antigrative Dashboard archive');
    }

    const pyCandidates =
      process.platform === 'win32'
        ? [
            { cmd: 'python', args: ['manage.py', 'install'] },
            { cmd: 'py', args: ['-3', 'manage.py', 'install'] },
          ]
        : [
            { cmd: 'python3', args: ['manage.py', 'install'] },
            { cmd: 'python', args: ['manage.py', 'install'] },
          ];

    let installed = false;
    let lastErr: unknown = null;
    for (const candidate of pyCandidates) {
      try {
        await runCommand(candidate.cmd, candidate.args, repoRoot);
        installed = true;
        break;
      } catch (err) {
        lastErr = err;
      }
    }
    if (!installed) {
      throw lastErr instanceof Error ? lastErr : new Error(String(lastErr || 'Failed to run manage.py install'));
    }

    const installedVer = readInstalledPluginVersion('antigravity-pulse') || tag.replace(/^v/i, '');
    return {
      id: 'antigravity-pulse',
      name: 'Antigrative Dashboard',
      ok: true,
      version: installedVer,
      sourceUrl,
      message: `Antigrative Dashboard v${installedVer || 'latest'} installed`,
    };
  } catch (err) {
    return {
      id: 'antigravity-pulse',
      name: 'Antigrative Dashboard',
      ok: false,
      version: readInstalledPluginVersion('antigravity-pulse'),
      sourceUrl,
      message: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function installDataDisplayPack(): Promise<DataDisplayPackInstallResult> {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'adastra-data-pack-'));
  try {
    const capsule = await installAgyCapsule(tempRoot);
    const dashboard = await installAntigrativeDashboard(tempRoot);

    let adapted = false;
    let snapshot = getSnapshot();
    if (capsule.ok || dashboard.ok) {
      snapshot = updateConfig({
        telemetry: {
          unifyEnabled: true,
          pulseSpeed: true,
          pulseCache: true,
          pulseContext: true,
          pulseQuota: false,
          capsuleQuota: true,
          capsuleContext: false,
        },
      });
      adapted = true;
    }

    const ok = capsule.ok && dashboard.ok;
    const summaryParts = [
      `${capsule.name}: ${capsule.ok ? `OK (v${capsule.version || 'latest'})` : `FAILED (${capsule.message})`}`,
      `${dashboard.name}: ${dashboard.ok ? `OK (v${dashboard.version || 'latest'})` : `FAILED (${dashboard.message})`}`,
    ];
    return {
      ok,
      adapted,
      restartRequired: capsule.ok || dashboard.ok,
      capsule,
      dashboard,
      snapshot,
      message: summaryParts.join(' | '),
    };
  } finally {
    try {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    } catch {
      // Ignore cleanup failure
    }
  }
}
