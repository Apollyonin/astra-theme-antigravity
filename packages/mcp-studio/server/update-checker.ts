export const STUDIO_VERSION = '4.4.1';
export const GITHUB_REPO = 'Apollyonin/astra-theme-antigravity';
export const REPO_URL = `https://github.com/${GITHUB_REPO}`;

export interface UpdateCheckResult {
  status: 'up_to_date' | 'update_available' | 'error';
  currentVersion: string;
  latestVersion: string;
  latestCommitSha: string;
  latestCommitMessage: string;
  publishedAt: string;
  releaseUrl: string;
  repoUrl: string;
  checkedAt: string;
  bundleAssetName?: string;
  bundleAssetUrl?: string;
  bundleAssetSize?: number;
  manifestAssetUrl?: string;
  canDirectInstall?: boolean;
  errorCode?: 'NETWORK_ERROR' | 'RATE_LIMITED' | 'TIMEOUT';
  errorMessage?: string;
}

const ALLOWED_DOWNLOAD_HOSTS = new Set([
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'github-releases.githubusercontent.com',
]);

export function isAllowedGithubDownloadUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (host === 'github.com') {
      return parsed.pathname.startsWith(`/${GITHUB_REPO}/releases/download/`);
    }
    return ALLOWED_DOWNLOAD_HOSTS.has(host);
  } catch {
    return false;
  }
}

const REQUEST_HEADERS = {
  Accept: 'application/vnd.github+json',
  'User-Agent': `ad-astra-studio/${STUDIO_VERSION}`,
};

export function parseSemver(raw: string): [number, number, number] | null {
  const m = raw.trim().match(/v?(\d+)\.(\d+)(?:\.(\d+))?/i);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), m[3] !== undefined ? Number(m[3]) : 0];
}

export function compareSemver(
  a: [number, number, number],
  b: [number, number, number]
): number {
  for (let i = 0; i < 3; i += 1) {
    if (a[i] !== b[i]) return a[i] > b[i] ? 1 : -1;
  }
  return 0;
}

function normalizeVersionLabel(raw: string): string {
  const parsed = parseSemver(raw);
  if (!parsed) return raw.trim() || STUDIO_VERSION;
  return `${parsed[0]}.${parsed[1]}.${parsed[2]}`;
}

export async function checkForUpdates(localUpdatedAt?: string): Promise<UpdateCheckResult> {
  const checkedAt = new Date().toISOString();
  const baseResult: UpdateCheckResult = {
    status: 'up_to_date',
    currentVersion: STUDIO_VERSION,
    latestVersion: STUDIO_VERSION,
    latestCommitSha: '',
    latestCommitMessage: '',
    publishedAt: '',
    releaseUrl: REPO_URL,
    repoUrl: REPO_URL,
    checkedAt,
  };

  try {
    const [relRes, commitRes] = await Promise.all([
      fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
        headers: REQUEST_HEADERS,
        signal: AbortSignal.timeout(8000),
      }),
      fetch(`https://api.github.com/repos/${GITHUB_REPO}/commits/main`, {
        headers: REQUEST_HEADERS,
        signal: AbortSignal.timeout(8000),
      }),
    ]);

    if (relRes.status === 403 || relRes.status === 429 || commitRes.status === 403 || commitRes.status === 429) {
      return {
        ...baseResult,
        status: 'error',
        errorCode: 'RATE_LIMITED',
        errorMessage: `GitHub API rate limit (${relRes.status}/${commitRes.status})`,
      };
    }

    let releaseTag = '';
    let releaseUrl = REPO_URL;
    let releasePublished = '';
    let bundleAssetName: string | undefined;
    let bundleAssetUrl: string | undefined;
    let bundleAssetSize: number | undefined;
    let manifestAssetUrl: string | undefined;

    if (relRes.ok) {
      const relJson = (await relRes.json()) as {
        tag_name?: string;
        html_url?: string;
        published_at?: string;
        assets?: Array<{
          name?: string;
          browser_download_url?: string;
          size?: number;
        }>;
      };
      releaseTag = typeof relJson.tag_name === 'string' ? relJson.tag_name : '';
      if (typeof relJson.html_url === 'string' && relJson.html_url) {
        releaseUrl = relJson.html_url;
      }
      if (typeof relJson.published_at === 'string') {
        releasePublished = relJson.published_at;
      }
      if (Array.isArray(relJson.assets)) {
        for (const asset of relJson.assets) {
          const name = typeof asset?.name === 'string' ? asset.name : '';
          const url = typeof asset?.browser_download_url === 'string' ? asset.browser_download_url : '';
          if (!name || !url || !isAllowedGithubDownloadUrl(url)) continue;
          if (/^ad-astra-runtime-v[\d.]+\.json\.gz$/i.test(name)) {
            bundleAssetName = name;
            bundleAssetUrl = url;
            bundleAssetSize = typeof asset.size === 'number' ? asset.size : undefined;
          } else if (/^ad-astra-manifest\.json$/i.test(name)) {
            manifestAssetUrl = url;
          }
        }
      }
    } else if (relRes.status !== 404 && !commitRes.ok) {
      return {
        ...baseResult,
        status: 'error',
        errorCode: 'NETWORK_ERROR',
        errorMessage: `HTTP ${relRes.status} / ${commitRes.status}`,
      };
    }

    let commitSha = '';
    let commitMsg = '';
    let commitDate = '';
    if (commitRes.ok) {
      const commitJson = (await commitRes.json()) as {
        sha?: string;
        html_url?: string;
        commit?: {
          message?: string;
          committer?: { date?: string };
          author?: { date?: string };
        };
      };
      commitSha = typeof commitJson.sha === 'string' ? commitJson.sha.slice(0, 7) : '';
      const rawMsg = commitJson.commit?.message || '';
      commitMsg = rawMsg.split(/\r?\n/)[0].trim();
      commitDate =
        commitJson.commit?.committer?.date ||
        commitJson.commit?.author?.date ||
        '';
      if (releaseUrl === REPO_URL && typeof commitJson.html_url === 'string' && commitJson.html_url) {
        releaseUrl = commitJson.html_url;
      }
    } else if (!relRes.ok) {
      return {
        ...baseResult,
        status: 'error',
        errorCode: 'NETWORK_ERROR',
        errorMessage: `Commit query failed (${commitRes.status})`,
      };
    }

    const currentSemver = parseSemver(STUDIO_VERSION)!;
    const relSemver = releaseTag ? parseSemver(releaseTag) : null;
    const msgVerMatch = commitMsg.match(/v\d+\.\d+(?:\.\d+)?/i);
    const msgSemver = msgVerMatch ? parseSemver(msgVerMatch[0]) : null;

    let latestVersion = STUDIO_VERSION;
    let updateAvailable = false;

    if (relSemver) {
      latestVersion = normalizeVersionLabel(releaseTag);
      if (compareSemver(relSemver, currentSemver) > 0) {
        updateAvailable = true;
      }
    } else if (msgSemver) {
      latestVersion = normalizeVersionLabel(msgVerMatch![0]);
      if (compareSemver(msgSemver, currentSemver) > 0) {
        updateAvailable = true;
      }
    }

    if (!updateAvailable && localUpdatedAt && commitDate) {
      const localMs = Date.parse(localUpdatedAt);
      const remoteMs = Date.parse(commitDate);
      if (
        Number.isFinite(localMs) &&
        Number.isFinite(remoteMs) &&
        remoteMs - localMs > 120_000 &&
        !/v4\.2/i.test(commitMsg)
      ) {
        updateAvailable = true;
      }
    }

    return {
      status: updateAvailable ? 'update_available' : 'up_to_date',
      currentVersion: STUDIO_VERSION,
      latestVersion,
      latestCommitSha: commitSha,
      latestCommitMessage: commitMsg,
      publishedAt: releasePublished || commitDate,
      releaseUrl,
      repoUrl: REPO_URL,
      checkedAt,
      bundleAssetName,
      bundleAssetUrl,
      bundleAssetSize,
      manifestAssetUrl,
      canDirectInstall: Boolean(bundleAssetUrl && manifestAssetUrl),
    };
  } catch (err) {
    const isTimeout =
      err instanceof Error &&
      (err.name === 'TimeoutError' || err.name === 'AbortError' || /timeout/i.test(err.message));
    return {
      ...baseResult,
      status: 'error',
      errorCode: isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
      errorMessage: err instanceof Error ? err.message : String(err),
    };
  }
}
