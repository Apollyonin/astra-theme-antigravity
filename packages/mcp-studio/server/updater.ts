import { ensureAutoInjectOnStartup } from './auto-inject.js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import type { UpdateChannel } from '@ad-astra/design-tokens';
import { getAdAstraHome, readConfig, readRuntimeStatus } from './config-store.js';
import {
  checkForUpdates,
  isAllowedGithubDownloadUrl,
  REPO_URL,
  STUDIO_VERSION,
} from './update-checker.js';

export type InstallErrorCode =
  | 'NO_BUNDLE_ASSET'
  | 'UNTRUSTED_URL'
  | 'DOWNLOAD_FAILED'
  | 'CHECKSUM_MISMATCH'
  | 'INVALID_BUNDLE'
  | 'WRITE_FAILED';

export interface InstallUpdateResult {
  ok: boolean;
  previousVersion: string;
  installedVersion: string;
  overlayUpdated: boolean;
  pluginUpdated: boolean;
  asarPatched: boolean;
  needsAsarPatch: boolean;
  restartRequired: boolean;
  backupDir: string;
  releaseUrl: string;
  message: string;
  errorCode?: InstallErrorCode;
  errorMessage?: string;
}

interface ManifestPayload {
  schemaVersion: number;
  version: string;
  bundleName?: string;
  bundleSha256: string;
  bundleSize?: number;
  mandatory?: boolean;
  minSupportedVersion?: string;
  mandatoryReason?: string;
  files: Record<string, string>;
}

interface BundleFileEntry {
  sha256: string;
  size?: number;
  base64: string;
}

interface BundlePayload {
  schemaVersion: number;
  version: string;
  files: {
    overlay?: Record<string, BundleFileEntry>;
    plugin?: Record<string, BundleFileEntry>;
  };
}

const ALLOWED_OVERLAY_FILES = new Set(['overlay.js', 'overlay.css', 'ad-astra-main.js']);
const ALLOWED_PLUGIN_FILES = new Set([
  'plugin.json',
  'mcp_config.json',
  'README.md',
  'assets/logo.svg',
  'skills/ad-astra/SKILL.md',
  'dist/server.mjs',
  'dist/studio.html',
]);

const REQUIRED_OVERLAY_FILES = ['overlay.js', 'overlay.css'];
const REQUIRED_PLUGIN_FILES = ['plugin.json', 'dist/server.mjs', 'dist/studio.html'];

class UpdaterError extends Error {
  readonly code: InstallErrorCode;

  constructor(code: InstallErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

export function getPluginDir(): string {
  const override = process.env.AD_ASTRA_PLUGIN_DIR?.trim();
  if (override) return path.resolve(override);
  return path.join(os.homedir(), '.gemini', 'config', 'plugins', 'ad-astra-studio');
}

function sha256Buf(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function isSafeRelativeFile(rel: string, allowlist: ReadonlySet<string>): boolean {
  if (!rel || rel.startsWith('/') || rel.startsWith('\\') || rel.includes('..')) {
    return false;
  }
  return allowlist.has(rel);
}

function writeFileAtomic(filePath: string, data: Buffer | string): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = filePath + '.' + crypto.randomUUID();
  try {
    fs.writeFileSync(tmp, data, { flag: 'wx' });
    fs.renameSync(tmp, filePath);
  } finally { fs.rmSync(tmp, { force: true }); }
}

function copyTree(srcDir: string, destDir: string): void {
  if (!fs.existsSync(srcDir)) return;
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === 'backups') continue;
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyTree(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      writeFileAtomic(destPath, fs.readFileSync(srcPath));
    }
  }
}

function createBackup(homeDir: string, assetsDir: string, deployFile: string, pluginDir: string): string {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupDir = path.join(homeDir, 'backups', `pre-v${STUDIO_VERSION}-${stamp}`);
  fs.mkdirSync(path.dirname(backupDir), { recursive: true });
  fs.mkdirSync(backupDir);
  const main = path.join(homeDir, 'ad-astra-main.js');
  if (fs.existsSync(main)) writeFileAtomic(path.join(backupDir, 'ad-astra-main.js'), fs.readFileSync(main));
  copyTree(assetsDir, path.join(backupDir, 'assets'));
  if (fs.existsSync(deployFile)) {
    writeFileAtomic(path.join(backupDir, 'deploy.json'), fs.readFileSync(deployFile));
  }
  copyTree(pluginDir, path.join(backupDir, 'plugin'));
  return backupDir;
}

async function fetchVerifiedGithubBytes(rawUrl: string): Promise<Buffer> {
  if (!isAllowedGithubDownloadUrl(rawUrl)) {
    throw new UpdaterError('UNTRUSTED_URL', `Refused untrusted download URL: ${rawUrl}`);
  }
  let res: Response;
  try {
    res = await fetch(rawUrl, {
      headers: {
        'User-Agent': `ad-astra-studio/${STUDIO_VERSION}`,
        Accept: 'application/octet-stream, application/json',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(45000),
    });
  } catch (err) {
    throw new UpdaterError('DOWNLOAD_FAILED', err instanceof Error ? err.message : String(err));
  }
  if (!res.ok) {
    throw new UpdaterError('DOWNLOAD_FAILED', `HTTP ${res.status} downloading ${rawUrl}`);
  }
  if (res.url && !isAllowedGithubDownloadUrl(res.url)) {
    throw new UpdaterError('UNTRUSTED_URL', `Redirect landed on untrusted host: ${res.url}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

export function applyVerifiedBundle(
  manifestBuf: Buffer,
  bundleBuf: Buffer,
  releaseUrl = REPO_URL
): InstallUpdateResult {
  const runtimeBefore = readRuntimeStatus();
  const baseFail: Omit<InstallUpdateResult, 'errorCode' | 'errorMessage' | 'message'> = {
    ok: false,
    previousVersion: STUDIO_VERSION,
    installedVersion: STUDIO_VERSION,
    overlayUpdated: false,
    pluginUpdated: false,
    asarPatched: runtimeBefore.asarPatched,
    needsAsarPatch: !runtimeBefore.asarPatched,
    restartRequired: false,
    backupDir: '',
    releaseUrl,
  };

  let manifest: ManifestPayload;
  try {
    manifest = JSON.parse(manifestBuf.toString('utf8')) as ManifestPayload;
  } catch (err) {
    return {
      ...baseFail,
      errorCode: 'INVALID_BUNDLE',
      errorMessage: `Malformed manifest JSON: ${err instanceof Error ? err.message : String(err)}`,
      message: 'Malformed manifest JSON',
    };
  }

  if (
    !manifest ||
    manifest.schemaVersion !== 1 ||
    typeof manifest.version !== 'string' ||
    !manifest.version.trim() ||
    typeof manifest.bundleSha256 !== 'string' ||
    !manifest.files ||
    typeof manifest.files !== 'object'
  ) {
    return {
      ...baseFail,
      errorCode: 'INVALID_BUNDLE',
      errorMessage: 'Manifest missing required fields (schemaVersion/version/bundleSha256/files)',
      message: 'Invalid release manifest',
    };
  }

  const actualBundleSha = sha256Buf(bundleBuf);
  if (actualBundleSha !== manifest.bundleSha256.toLowerCase()) {
    return {
      ...baseFail,
      errorCode: 'CHECKSUM_MISMATCH',
      errorMessage: `Bundle SHA-256 mismatch (expected ${manifest.bundleSha256.slice(0, 12)}, got ${actualBundleSha.slice(0, 12)})`,
      message: 'Bundle SHA-256 verification failed',
    };
  }

  let bundle: BundlePayload;
  try {
    const uncompressed = zlib.gunzipSync(bundleBuf);
    bundle = JSON.parse(uncompressed.toString('utf8')) as BundlePayload;
  } catch (err) {
    return {
      ...baseFail,
      errorCode: 'INVALID_BUNDLE',
      errorMessage: `Failed to decompress/parse bundle: ${err instanceof Error ? err.message : String(err)}`,
      message: 'Corrupted runtime bundle archive',
    };
  }

  if (
    !bundle ||
    bundle.schemaVersion !== 1 ||
    bundle.version !== manifest.version ||
    !bundle.files ||
    typeof bundle.files !== 'object'
  ) {
    return {
      ...baseFail,
      errorCode: 'INVALID_BUNDLE',
      errorMessage: 'Bundle schemaVersion or version does not match manifest',
      message: 'Invalid bundle metadata',
    };
  }

  const overlayMap = new Map<string, { buf: Buffer; sha256: string }>();
  const pluginMap = new Map<string, { buf: Buffer; sha256: string }>();

  const decodeSection = (
    sectionName: 'overlay' | 'plugin',
    entries: Record<string, BundleFileEntry> | undefined,
    allowlist: ReadonlySet<string>,
    outMap: Map<string, { buf: Buffer; sha256: string }>
  ): InstallUpdateResult | null => {
    if (!entries || typeof entries !== 'object') {
      return {
        ...baseFail,
        errorCode: 'INVALID_BUNDLE',
        errorMessage: `Bundle missing files.${sectionName} section`,
        message: `Missing bundle ${sectionName} section`,
      };
    }

    for (const [rel, entry] of Object.entries(entries)) {
      if (!isSafeRelativeFile(rel, allowlist)) {
        return {
          ...baseFail,
          errorCode: 'INVALID_BUNDLE',
          errorMessage: `Disallowed ${sectionName} path in bundle: ${rel}`,
          message: `Disallowed path in bundle: ${rel}`,
        };
      }
      if (!entry || typeof entry.base64 !== 'string' || typeof entry.sha256 !== 'string') {
        return {
          ...baseFail,
          errorCode: 'INVALID_BUNDLE',
          errorMessage: `Invalid file entry in bundle for ${sectionName}/${rel}`,
          message: `Invalid file entry: ${rel}`,
        };
      }
      const rawBuf = Buffer.from(entry.base64, 'base64');
      const actualSha = sha256Buf(rawBuf);
      const manifestSha = manifest.files[`${sectionName}/${rel}`];
      if (actualSha !== entry.sha256.toLowerCase() || !manifestSha || actualSha !== manifestSha.toLowerCase()) {
        return {
          ...baseFail,
          errorCode: 'CHECKSUM_MISMATCH',
          errorMessage: `Checksum mismatch for ${sectionName}/${rel}`,
          message: `File SHA-256 verification failed: ${rel}`,
        };
      }
      outMap.set(rel, { buf: rawBuf, sha256: actualSha });
    }
    return null;
  };

  const overlayErr = decodeSection('overlay', bundle.files.overlay, ALLOWED_OVERLAY_FILES, overlayMap);
  if (overlayErr) return overlayErr;

  const pluginErr = decodeSection('plugin', bundle.files.plugin, ALLOWED_PLUGIN_FILES, pluginMap);
  if (pluginErr) return pluginErr;

  for (const req of REQUIRED_OVERLAY_FILES) {
    if (!overlayMap.has(req)) {
      return {
        ...baseFail,
        errorCode: 'INVALID_BUNDLE',
        errorMessage: `Missing required overlay file: ${req}`,
        message: `Missing required file: ${req}`,
      };
    }
  }
  for (const req of REQUIRED_PLUGIN_FILES) {
    if (!pluginMap.has(req)) {
      return {
        ...baseFail,
        errorCode: 'INVALID_BUNDLE',
        errorMessage: `Missing required plugin file: ${req}`,
        message: `Missing required file: ${req}`,
      };
    }
  }

  const homeDir = getAdAstraHome();
  const assetsDir = path.join(homeDir, 'assets');
  const deployFile = path.join(homeDir, 'deploy.json');
  const pluginDir = getPluginDir();

  let backupDir = '';
  const written: Array<{ target: string; backup: string }> = [];
  function install(target: string, relativeBackup: string, data: Buffer | string) {
    writeFileAtomic(target, data);
    written.push({ target, backup: path.join(backupDir, relativeBackup) });
  }
  try {
    backupDir = createBackup(homeDir, assetsDir, deployFile, pluginDir);

    for (const [rel, item] of overlayMap.entries()) {
      if (rel === 'ad-astra-main.js') install(path.join(homeDir, rel), rel, item.buf);
      else install(path.join(assetsDir, rel), path.join('assets', rel), item.buf);
    }

    const deployPayload = {
      schemaVersion: 1,
      overlayDistDir: assetsDir,
      fallbackAssetsDir: assetsDir,
      overlayJsSha256: overlayMap.get('overlay.js')?.sha256 || '',
      overlayCssSha256: overlayMap.get('overlay.css')?.sha256 || '',
      version: bundle.version,
      mainJsSynced: overlayMap.has('ad-astra-main.js'),
      installedVersion: bundle.version,
      source: 'studio-auto-updater',
      updatedAt: new Date().toISOString(),
    };
    install(deployFile, 'deploy.json', JSON.stringify(deployPayload, null, 2) + '\n');

    for (const [rel, item] of pluginMap.entries()) {
      install(path.join(pluginDir, rel), path.join('plugin', rel), item.buf);
    }
  } catch (err) {
    const failed: string[] = [];
    for (const { target, backup } of written.reverse()) {
      try {
        if (fs.existsSync(backup)) writeFileAtomic(target, fs.readFileSync(backup));
        else fs.rmSync(target, { force: true });
      } catch { failed.push(target); }
    }
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ...baseFail,
      backupDir,
      errorCode: 'WRITE_FAILED',
      errorMessage: msg,
      message: (failed.length ? "Rollback failed for " + failed.join(", ") + ". " : "") + `Atomic update write failed: ${msg}`,
    };
  }

  let runtimeAfter = readRuntimeStatus();
  if (!runtimeAfter.asarPatched || overlayMap.has('ad-astra-main.js')) {
    ensureAutoInjectOnStartup();
    runtimeAfter = readRuntimeStatus();
  }
  return {
    ok: true,
    previousVersion: STUDIO_VERSION,
    installedVersion: bundle.version,
    overlayUpdated: true,
    pluginUpdated: true,
    asarPatched: runtimeAfter.asarPatched,
    needsAsarPatch: !runtimeAfter.asarPatched,
    restartRequired: true,
    backupDir,
    releaseUrl,
    message: runtimeAfter.asarPatched
      ? `Installed Ad Astra v${bundle.version} (overlay assets & Studio plugin). Reload or restart Antigravity to activate.`
      : `Installed Ad Astra v${bundle.version} (overlay assets & Studio plugin), mount status: ${runtimeAfter.autoInjectStatus?.message}.`,
  };
}

export async function installLatestUpdate(options?: {
  force?: boolean;
  channel?: UpdateChannel;
}): Promise<InstallUpdateResult> {
  const runtime = readRuntimeStatus();
  const channel: UpdateChannel =
    options?.channel === 'beta' || options?.channel === 'stable'
      ? options.channel
      : (readConfig().updateChannel ?? 'stable');
  const baseFail: Omit<InstallUpdateResult, 'errorCode' | 'errorMessage' | 'message'> = {
    ok: false,
    previousVersion: STUDIO_VERSION,
    installedVersion: STUDIO_VERSION,
    overlayUpdated: false,
    pluginUpdated: false,
    asarPatched: runtime.asarPatched,
    needsAsarPatch: !runtime.asarPatched,
    restartRequired: false,
    backupDir: '',
    releaseUrl: REPO_URL,
  };

  const testReleaseDir = process.env.AD_ASTRA_TEST_LOCAL_RELEASE_DIR?.trim();
  if (testReleaseDir) {
    const manifestPath = path.join(testReleaseDir, 'ad-astra-manifest.json');
    if (!fs.existsSync(manifestPath)) {
      return {
        ...baseFail,
        errorCode: 'NO_BUNDLE_ASSET',
        errorMessage: `Local test manifest not found: ${manifestPath}`,
        message: 'Local test manifest not found',
      };
    }
    const manifestBuf = fs.readFileSync(manifestPath);
    let parsedName = '';
    try {
      const m = JSON.parse(manifestBuf.toString('utf8')) as { bundleName?: string };
      parsedName = typeof m.bundleName === 'string' ? m.bundleName : '';
    } catch {
      parsedName = '';
    }
    const bundlePath = path.join(testReleaseDir, parsedName);
    if (!parsedName || !fs.existsSync(bundlePath)) {
      return {
        ...baseFail,
        errorCode: 'NO_BUNDLE_ASSET',
        errorMessage: `Local test bundle not found: ${bundlePath}`,
        message: 'Local test bundle not found',
      };
    }
    const bundleBuf = fs.readFileSync(bundlePath);
    return applyVerifiedBundle(manifestBuf, bundleBuf, REPO_URL);
  }

  const check = await checkForUpdates(runtime.updatedAt, channel);
  if (check.status === 'error') {
    return {
      ...baseFail,
      releaseUrl: check.releaseUrl,
      errorCode: 'DOWNLOAD_FAILED',
      errorMessage: check.errorMessage || check.errorCode || 'Release check failed',
      message: check.errorMessage || 'Failed to query GitHub Release',
    };
  }

  if (check.status === 'up_to_date' && !options?.force) {
    return {
      ok: true,
      previousVersion: STUDIO_VERSION,
      installedVersion: STUDIO_VERSION,
      overlayUpdated: false,
      pluginUpdated: false,
      asarPatched: runtime.asarPatched,
      needsAsarPatch: !runtime.asarPatched,
      restartRequired: false,
      backupDir: '',
      releaseUrl: check.releaseUrl,
      message: `Already up to date on v${STUDIO_VERSION}.`,
    };
  }

  if (!check.canDirectInstall || !check.bundleAssetUrl || !check.manifestAssetUrl) {
    return {
      ...baseFail,
      releaseUrl: check.releaseUrl,
      errorCode: 'NO_BUNDLE_ASSET',
      errorMessage: `Release v${check.latestVersion} does not include prebuilt runtime bundle assets.`,
      message: 'Prebuilt bundle asset not found on release',
    };
  }

  try {
    const [manifestBuf, bundleBuf] = await Promise.all([
      fetchVerifiedGithubBytes(check.manifestAssetUrl),
      fetchVerifiedGithubBytes(check.bundleAssetUrl),
    ]);
    return applyVerifiedBundle(manifestBuf, bundleBuf, check.releaseUrl);
  } catch (err) {
    if (err instanceof UpdaterError) {
      return {
        ...baseFail,
        releaseUrl: check.releaseUrl,
        errorCode: err.code,
        errorMessage: err.message,
        message: err.message,
      };
    }
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ...baseFail,
      releaseUrl: check.releaseUrl,
      errorCode: 'DOWNLOAD_FAILED',
      errorMessage: msg,
      message: msg,
    };
  }
}
