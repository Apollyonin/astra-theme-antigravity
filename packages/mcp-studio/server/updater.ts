import { ensureAutoInjectOnStartup, lock as acquireLock } from './auto-inject.js';
import { extractStudio } from './studio-archive.js';
import { verifyReleaseManifestSignature } from './release-signature.js';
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
  | 'BUSY'
  | 'NO_BUNDLE_ASSET'
  | 'UNTRUSTED_URL'
  | 'DOWNLOAD_FAILED'
  | 'SIGNATURE_MISSING'
  | 'SIGNATURE_INVALID'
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
  updatedPaths?: string[];
  errorCode?: InstallErrorCode;
  errorMessage?: string;
}

interface ManifestPayload {
  schemaVersion: number;
  version: string;
  bundleName?: string;
  bundleSha256: string;
  bundleSize?: number;
  studioSha256?: string;
  studioSize?: number;
  studioName?: string;
  mandatory?: boolean;
  minSupportedVersion?: string;
  mandatoryReason?: string;
  files: Record<string, string>;
  signature?: string;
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

const REQUIRED_OVERLAY_FILES = ['overlay.js', 'overlay.css', 'ad-astra-main.js'];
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
  const active = path.resolve(process.argv[1] || '.', '../..');
  const metadata = path.join(active, 'plugin.json');
  if (fs.existsSync(metadata) && JSON.parse(fs.readFileSync(metadata, 'utf8')).name === 'ad-astra-studio') {
    return active;
  }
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
  const signal = AbortSignal.timeout(45000);
  try {
    let url = rawUrl;
    for (let hop = 0; hop <= 5; hop++) {
      const res = await fetch(url, {
        headers: {
          'User-Agent': `ad-astra-studio/${STUDIO_VERSION}`,
          Accept: 'application/octet-stream, application/json',
        },
        redirect: 'manual',
        signal,
      });
      const location = res.headers.get('location');
      if (location && [301, 302, 303, 307, 308].includes(res.status)) {
        await res.body?.cancel();
        url = new URL(location, url).href;
        if (!isAllowedGithubDownloadUrl(url)) throw new UpdaterError('UNTRUSTED_URL', 'Untrusted redirect');
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status} downloading ${rawUrl}`);
      if (!res.body) throw new Error('Empty download');
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      while (true) {
        const { value, done } = await reader.read();
        if (done) return Buffer.concat(chunks);
        size += value.length;
        if (size > 32 * 1024 * 1024) {
          await reader.cancel();
          throw new Error('Release asset exceeds 32 MiB');
        }
        chunks.push(value);
      }
    }
    throw new Error('Too many redirects');
  } catch (err) {
    if (err instanceof UpdaterError) throw err;
    throw new UpdaterError('DOWNLOAD_FAILED', err instanceof Error ? err.message : String(err));
  }
}

export function applyVerifiedBundle(
  manifestBuf: Buffer,
  bundleBuf: Buffer,
  releaseUrl = REPO_URL,
  studioBuf?: Buffer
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

  // Trust gate: the manifest must be signed by the pinned release key before any
  // hash, version or archive content is trusted. The signed payload covers the
  // manifest version plus the hashes of every artifact that will be installed.
  const signature = verifyReleaseManifestSignature(manifest);
  if (signature.status !== 'verified') {
    const missing = signature.status === 'missing';
    return {
      ...baseFail,
      errorCode: missing ? 'SIGNATURE_MISSING' : 'SIGNATURE_INVALID',
      errorMessage: `Release manifest signature ${missing ? 'missing' : 'invalid'} (${signature.reason}); refusing to install`,
      message: missing
        ? 'Release manifest is not signed; refusing to install'
        : 'Release manifest signature verification failed; refusing to install',
    };
  }

  const actualBundleSha = sha256Buf(bundleBuf);
  if (actualBundleSha !== manifest.bundleSha256.toLowerCase() ||
      (manifest.bundleSize !== undefined && bundleBuf.length !== manifest.bundleSize)) {
    return {
      ...baseFail,
      errorCode: 'CHECKSUM_MISMATCH',
      errorMessage: `Bundle SHA-256 mismatch (expected ${manifest.bundleSha256.slice(0, 12)}, got ${actualBundleSha.slice(0, 12)})`,
      message: 'Bundle SHA-256 verification failed',
    };
  }

  let bundle: BundlePayload;
  try {
    const uncompressed = zlib.gunzipSync(bundleBuf, { maxOutputLength: 64 * 1024 * 1024 });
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
      if (!rawBuf.length || rawBuf.toString('base64') !== entry.base64 ||
          (entry.size !== undefined && entry.size !== rawBuf.length)) {
        return { ...baseFail, errorCode: 'INVALID_BUNDLE', errorMessage: 'Invalid file: ' + rel,
          message: 'Invalid file: ' + rel };
      }
      const actualSha = sha256Buf(rawBuf);
      const manifestSha = manifest.files[`${sectionName}/${rel}`];
      if (actualSha !== entry.sha256.toLowerCase() || typeof manifestSha !== 'string' || actualSha !== manifestSha.toLowerCase()) {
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

  try {
    const metadata = JSON.parse(pluginMap.get('plugin.json')!.buf.toString());
    if (metadata.name !== 'ad-astra-studio' || metadata.version !== bundle.version) {
      throw new Error('Plugin metadata does not match release');
    }
    if (studioBuf) {
      if (manifest.studioSha256 !== undefined && sha256Buf(studioBuf) !== manifest.studioSha256.toLowerCase()) {
        return { ...baseFail, errorCode: 'CHECKSUM_MISMATCH', message: 'Studio SHA-256 mismatch',
          errorMessage: 'Studio SHA-256 mismatch' };
      }
      if (manifest.studioSize !== undefined && studioBuf.length !== manifest.studioSize) {
        throw new Error('Studio archive size mismatch');
      }
      const studio = extractStudio(studioBuf, bundle.version);
      for (const rel of ['dist/server.mjs', 'dist/studio.html']) {
        if (!studio.get(rel)?.equals(pluginMap.get(rel)!.buf)) throw new Error('Studio archive mismatch: ' + rel);
      }
      // Market installs also carry offline repair assets. Refresh only authenticated extras.
      if (manifest.studioSha256) {
        for (const rel of ['package.json', 'agy-market.json', 'packages/deployer/ad-astra-main.js',
          'packages/deployer/apply_astra.ps1', 'packages/deployer/patch_asar.py',
          'packages/deployer/macos_offline_build.py',
          'packages/host-overlay/dist/overlay.js', 'packages/host-overlay/dist/overlay.css']) {
          const buf = studio.get(rel);
          if (buf) pluginMap.set(rel, { buf, sha256: sha256Buf(buf) });
        }
      }
    }
  } catch (err) {
    return { ...baseFail, errorCode: 'INVALID_BUNDLE', message: String(err), errorMessage: String(err) };
  }

  const homeDir = getAdAstraHome();
  const assetsDir = path.join(homeDir, 'assets');
  const deployFile = path.join(homeDir, 'deploy.json');
  const pluginDir = getPluginDir();

  let backupDir = '';
  const written: Array<{ target: string; backup: string }> = [];
  function install(target: string, relativeBackup: string, data: Buffer | string) {
    const root = relativeBackup.startsWith('plugin' + path.sep) ? pluginDir : homeDir;
    for (let item = target; item !== root; item = path.dirname(item)) {
      if (fs.lstatSync(item, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error('Linked path: ' + item);
    }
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
      errorMessage: failed.length ? 'Rollback incomplete: ' + failed.join(', ') + '. Backup: ' + backupDir : msg,
      message: (failed.length ? "Rollback failed for " + failed.join(", ") + ". " : "") + `Atomic update write failed: ${msg}`,
    };
  }

  let runtimeAfter = readRuntimeStatus();
  if (!runtimeAfter.asarPatched || overlayMap.has('ad-astra-main.js')) {
    ensureAutoInjectOnStartup();
    runtimeAfter = readRuntimeStatus();
  }
  const zh = readConfig().locale !== 'en';
  let message: string;
  if (runtimeAfter.asarPatched) {
    message = `Installed Ad Astra v${bundle.version} (overlay assets & Studio plugin). Reload or restart Antigravity to activate.`;
  } else if (runtimeAfter.asarReadOnly) {
    message = zh
      ? `已安装 Ad Astra v${bundle.version} 的外置资源与 Studio 插件。macOS 官方 .app 为只读，Ad Astra 不会改写已签名应用包；请用 packages/deployer/macos_offline_build.py 在用户目录构建并启动签名副本。`
      : `Installed Ad Astra v${bundle.version} (overlay assets & Studio plugin). The macOS .app bundle is read-only, so Ad Astra will not rewrite the signed application; build and launch a signed copy in your home directory with packages/deployer/macos_offline_build.py.`;
  } else {
    message = `Installed Ad Astra v${bundle.version} (overlay assets & Studio plugin), mount status: ${runtimeAfter.autoInjectStatus?.message}.`;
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
    updatedPaths: written.map(item => item.target),
    backupDir,
    releaseUrl,
    message,
  };
}

interface InstallOptions {
  force?: boolean;
  channel?: UpdateChannel;
  targetVersion?: string;
}

export async function installLatestUpdate(options: InstallOptions = {}) {
  const channel = options.channel ?? readConfig().updateChannel ?? 'stable';
  const runtime = readRuntimeStatus();
  let releaseUrl = REPO_URL + '/releases';
  const base = {
    previousVersion: STUDIO_VERSION, installedVersion: STUDIO_VERSION,
    overlayUpdated: false, pluginUpdated: false, asarPatched: runtime.asarPatched,
    needsAsarPatch: !runtime.asarPatched, restartRequired: false, backupDir: '',
  };
  const result = (value: InstallUpdateResult) => ({
    ...value, channel, needsRestart: value.restartRequired, needsReload: value.restartRequired,
    updatedPaths: value.updatedPaths ?? [], error: value.errorMessage ?? null,
  });
  const fail = (errorCode: InstallErrorCode, message: string) =>
    result({ ...base, ok: false, releaseUrl, errorCode, errorMessage: message, message });

  const home = getAdAstraHome();
  const lock = path.join(home, 'install-update.lock');
  let owned = false;
  let stage: string | undefined;
  try {
    fs.mkdirSync(home, { recursive: true });
    owned = acquireLock(lock);
    if (!owned) return fail('BUSY', 'An update is already in progress');
    stage = fs.mkdtempSync(path.join(home, '.update-'));
    const local = process.env.AD_ASTRA_TEST_LOCAL_RELEASE_DIR?.trim();
    const check = local ? undefined : await checkForUpdates(runtime.updatedAt, channel);
    if (check) {
      if (check.releaseTag) releaseUrl = REPO_URL + '/releases/tag/' + encodeURIComponent(check.releaseTag);
      if (check.status === 'error') return fail('DOWNLOAD_FAILED', check.errorMessage || 'Release check failed');
      if (options.targetVersion && (options.targetVersion !== check.latestVersion || check.status !== 'update_available')) {
        return fail('INVALID_BUNDLE', 'Release changed. Check for updates again.');
      }
      if (check.status === 'up_to_date' && !options.force) {
        return result({ ...base, ok: true, releaseUrl, message: 'Already up to date' });
      }
      if (!check.canDirectInstall) return fail('NO_BUNDLE_ASSET', 'Release assets are unavailable');
    }
    const download = async (name: string, url?: string) => {
      const data = local ? fs.readFileSync(path.join(local, name)) : await fetchVerifiedGithubBytes(url!);
      const file = path.join(stage!, name);
      fs.writeFileSync(file, data, { flag: 'wx' });
      return fs.readFileSync(file);
    };
    const manifest = await download('ad-astra-manifest.json', check?.manifestAssetUrl);
    const meta: ManifestPayload = JSON.parse(manifest.toString());
    const version = check?.latestVersion ?? options.targetVersion ?? meta.version;
    const name = 'ad-astra-runtime-v' + version + '.json.gz';
    const studioName = 'ad-astra-studio.tar.gz';
    if (!/^\d+\.\d+\.\d+(?:\.\d+)?$/.test(version) || meta.version !== version ||
        meta.bundleName !== name || (check && check.bundleAssetName !== name) ||
        (meta.studioName !== undefined && meta.studioName !== studioName)) {
      return fail('INVALID_BUNDLE', 'Manifest does not match the selected release');
    }
    const bundle = await download(name, check?.bundleAssetUrl);
    const studio = await download(studioName, check?.studioAssetUrl);
    return result(applyVerifiedBundle(manifest, bundle, releaseUrl, studio));
  } catch (err) {
    const code = err instanceof UpdaterError ? err.code : err instanceof SyntaxError ? 'INVALID_BUNDLE' : 'WRITE_FAILED';
    return fail(code, err instanceof Error ? err.message : String(err));
  } finally {
    // Cleanup must not turn a committed installation into a reported failure.
    if (stage) try { fs.rmSync(stage, { recursive: true, force: true }); } catch {}
    if (owned) try { fs.unlinkSync(lock); } catch {}
  }
}
