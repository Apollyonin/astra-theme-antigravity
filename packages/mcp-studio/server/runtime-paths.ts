import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function getAdAstraHome(): string {
  const override = process.env.AD_ASTRA_HOME?.trim();
  if (override) return path.resolve(override);
  return path.join(os.homedir(), '.gemini', 'antigravity', 'ad-astra');
}

export function findInstalledInstallDir(): string | null {
  const envDir = process.env.ANTIGRAVITY_INSTALL_DIR?.trim();
  const candidates: string[] = [];
  if (envDir) {
    const dir = path.resolve(envDir);
    return fs.existsSync(path.join(dir, 'resources', 'app.asar')) ? dir : null;
  }
  const localApp = process.env.LOCALAPPDATA?.trim() || path.join(os.homedir(), 'AppData', 'Local');
  const progFiles = process.env.ProgramFiles?.trim();
  candidates.push(
    path.join(localApp, 'Programs', 'antigravity'),
    path.join(localApp, 'Programs', 'Antigravity')
  );
  if (progFiles) {
    candidates.push(path.join(progFiles, 'Antigravity'));
  }
  if (process.platform === 'darwin') {
    candidates.push('/Applications/Antigravity.app/Contents');
  }
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'resources', 'app.asar'))) {
      return dir;
    }
  }
  return null;
}

