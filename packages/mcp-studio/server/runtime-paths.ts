import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function getAdAstraHome(): string {
  const override = process.env.AD_ASTRA_HOME?.trim();
  if (override) return path.resolve(override);
  return path.join(os.homedir(), '.gemini', 'antigravity', 'ad-astra');
}

export interface InstallLayout {
  /** Directory containing Resources: "Contents" on macOS, the install root on Windows. */
  installDir: string;
  resourcesDir: string;
  asarPath: string;
  /** Nearest .app bundle ancestor, or null for a plain install directory. */
  appBundle: string | null;
  /** Signed macOS .app bundles are never written by Ad Astra. */
  readOnly: boolean;
}

function ciChild(parent: string, name: string): string | null {
  const direct = path.join(parent, name);
  if (fs.existsSync(direct)) return direct;
  try {
    const target = name.toLowerCase();
    for (const entry of fs.readdirSync(parent, { withFileTypes: true })) {
      if (entry.name.toLowerCase() === target) return path.join(parent, entry.name);
    }
  } catch {
    // Unreadable or missing parent: the caller reports "not found".
  }
  return null;
}

function appBundleAncestor(target: string): string | null {
  for (let current = path.resolve(target); ; current = path.dirname(current)) {
    if (path.basename(current).toLowerCase().endsWith('.app')) return current;
    if (path.dirname(current) === current) return null;
  }
}

function realpathOrNull(target: string): string | null {
  try {
    return fs.realpathSync(target);
  } catch {
    return null;
  }
}

/**
 * Read-only when the logical path, the resources directory, the archive or any
 * of their realpaths resolves into a `.app` bundle. This prevents a custom or
 * symlinked install path from redirecting writes into a signed bundle. On macOS
 * regular install writes are disabled outright; the supported route is a signed
 * copy in the user directory built by macos_offline_build.py.
 */
function readOnlyLayout(installDir: string, resourcesDir: string, asarPath: string): {
  appBundle: string | null;
  readOnly: boolean;
} {
  const probes = [
    installDir,
    resourcesDir,
    asarPath,
    realpathOrNull(installDir),
    realpathOrNull(resourcesDir),
    realpathOrNull(asarPath),
  ];
  let appBundle: string | null = null;
  for (const probe of probes) {
    if (!probe) continue;
    appBundle = appBundleAncestor(probe);
    if (appBundle) break;
  }
  return {
    appBundle,
    readOnly: appBundle !== null || process.platform === 'darwin',
  };
}

/**
 * Resolve any of .app, Contents, Resources, install root or app.asar paths.
 * Directory names are matched case-insensitively so both the official macOS
 * "Contents/Resources" casing and older lowercase Windows paths resolve.
 */
export function resolveInstallLayout(input: string): InstallLayout | null {
  const root = path.resolve(input);
  const base = path.basename(root).toLowerCase();
  let resources: string | null = null;
  let installDir = root;

  if (base === 'app.asar') {
    resources = path.dirname(root);
    installDir = path.dirname(resources);
  } else if (base.endsWith('.app')) {
    const contents = ciChild(root, 'Contents');
    if (contents) {
      installDir = contents;
      resources = ciChild(contents, 'Resources');
    }
  } else if (base === 'contents') {
    installDir = root;
    resources = ciChild(root, 'Resources');
  } else if (base === 'resources') {
    resources = root;
    installDir = path.dirname(root);
  } else {
    resources = ciChild(root, 'resources');
    if (!resources) {
      const contents = ciChild(root, 'Contents');
      if (contents) {
        installDir = contents;
        resources = ciChild(contents, 'Resources');
      }
    }
  }

  if (!resources) return null;
  const asarPath = ciChild(resources, 'app.asar') ?? path.join(resources, 'app.asar');
  const { appBundle, readOnly } = readOnlyLayout(installDir, resources, asarPath);
  return {
    installDir,
    resourcesDir: resources,
    asarPath,
    appBundle,
    readOnly,
  };
}

export function isReadOnlyAsarPath(asarPath: string): boolean {
  return resolveInstallLayout(asarPath)?.readOnly === true;
}

/** Layout of the running Electron app (used when Studio runs inside a signed copy). */
function layoutFromExecutable(): InstallLayout | null {
  if (process.platform !== 'darwin') return null;
  let current = path.dirname(process.execPath);
  for (let depth = 0; depth < 6; depth += 1) {
    const layout = resolveInstallLayout(current);
    if (layout && fs.existsSync(layout.asarPath)) return layout;
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return null;
}

export function findInstalledLayout(): InstallLayout | null {
  const envDir = process.env.ANTIGRAVITY_INSTALL_DIR?.trim();
  if (envDir) {
    const layout = resolveInstallLayout(envDir);
    return layout && fs.existsSync(layout.asarPath) ? layout : null;
  }

  const running = layoutFromExecutable();
  if (running) return running;

  const localApp = process.env.LOCALAPPDATA?.trim() || path.join(os.homedir(), 'AppData', 'Local');
  const progFiles = process.env.ProgramFiles?.trim();
  const candidates: string[] = [
    path.join(localApp, 'Programs', 'antigravity'),
    path.join(localApp, 'Programs', 'Antigravity'),
  ];
  if (progFiles) {
    candidates.push(path.join(progFiles, 'Antigravity'));
  }
  if (process.platform === 'darwin') {
    candidates.push('/Applications/Antigravity.app', path.join(os.homedir(), 'Applications', 'Antigravity.app'));
  }
  for (const dir of candidates) {
    const layout = resolveInstallLayout(dir);
    if (layout && fs.existsSync(layout.asarPath)) return layout;
  }
  return null;
}

export function findInstalledInstallDir(): string | null {
  return findInstalledLayout()?.installDir ?? null;
}
