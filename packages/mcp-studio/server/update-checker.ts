import type { UpdateChannel } from '@ad-astra/design-tokens';
import { verifyReleaseManifestSignature } from './release-signature.js';

export type { UpdateChannel };
export const STUDIO_VERSION = '1.3.1.7';
export const MANDATORY_BASELINE_VERSION = '1.2.1';
export const GITHUB_REPO = 'Apollyonin/astra-theme-antigravity';
export const REPO_URL = `https://github.com/${GITHUB_REPO}`;

export interface UpdateCheckResult {
  status: 'up_to_date' | 'update_available' | 'error';
  channel: UpdateChannel;
  currentVersion: string;
  latestVersion: string;
  releaseTag?: string;
  isPrerelease?: boolean;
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
  studioAssetUrl?: string;
  canDirectInstall?: boolean;
  mandatory?: boolean;
  minSupportedVersion?: string;
  mandatoryReason?: string;
  /**
   * True only when the release manifest asset carries a valid Ed25519 signature
   * from the pinned release key and that manifest targets `latestVersion`.
   * Legacy releases without a signature still report `update_available`; the
   * installer itself refuses unsigned manifests.
   */
  signatureVerified?: boolean;
  errorCode?: 'NETWORK_ERROR' | 'RATE_LIMITED' | 'TIMEOUT';
  errorMessage?: string;
}

interface GithubReleaseAsset {
  name?: string;
  browser_download_url?: string;
  size?: number;
}

interface GithubReleasePayload {
  tag_name?: string;
  html_url?: string;
  body?: string;
  published_at?: string;
  created_at?: string;
  prerelease?: boolean;
  draft?: boolean;
  assets?: GithubReleaseAsset[];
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

export function parseSemver(raw: string): [number, number, number, number] | null {
  const m = raw.trim().match(/v?(\d+)\.(\d+)(?:\.(\d+))?(?:(?:\.|-beta\.)(\d+))?/i);
  if (!m) return null;
  return [
    Number(m[1]),
    Number(m[2]),
    m[3] !== undefined ? Number(m[3]) : 0,
    m[4] !== undefined ? Number(m[4]) : 0,
  ];
}

export function compareSemver(
  a: [number, number, number, number],
  b: [number, number, number, number]
): number {
  for (let i = 0; i < 4; i += 1) {
    if (a[i] !== b[i]) return a[i] > b[i] ? 1 : -1;
  }
  return 0;
}

function normalizeVersionLabel(raw: string): string {
  const parsed = parseSemver(raw);
  if (!parsed) return raw.trim() || STUDIO_VERSION;
  return parsed[3] > 0
    ? `${parsed[0]}.${parsed[1]}.${parsed[2]}.${parsed[3]}`
    : `${parsed[0]}.${parsed[1]}.${parsed[2]}`;
}

function selectReleaseForChannel(
  relPayload: unknown,
  channel: UpdateChannel
): GithubReleasePayload | null {
  if (channel === 'stable') {
    return relPayload && typeof relPayload === 'object' && !Array.isArray(relPayload)
      ? (relPayload as GithubReleasePayload)
      : null;
  }
  if (!Array.isArray(relPayload)) return null;

  const published = (relPayload as GithubReleasePayload[])
    .filter((r) => r && typeof r === 'object' && r.draft !== true)
    .sort((a, b) => {
      const ta = Date.parse(a.published_at || a.created_at || '') || 0;
      const tb = Date.parse(b.published_at || b.created_at || '') || 0;
      return tb - ta;
    });

  const latestBeta = published.find(
    (r) =>
      (r.prerelease === true || /-beta\b/i.test(r.tag_name || '')) &&
      Boolean(parseSemver(r.tag_name || ''))
  );
  const newestAny = published.find((r) => Boolean(parseSemver(r.tag_name || '')));

  if (!latestBeta) return newestAny ?? null;

  const betaSemver = parseSemver(latestBeta.tag_name || '')!;
  const anySemver = newestAny ? parseSemver(newestAny.tag_name || '') : null;
  const betaTime = Date.parse(latestBeta.published_at || latestBeta.created_at || '') || 0;
  const anyTime = newestAny ? Date.parse(newestAny.published_at || newestAny.created_at || '') || 0 : 0;
  if (
    newestAny &&
    newestAny !== latestBeta &&
    !newestAny.prerelease &&
    anySemver &&
    (compareSemver(anySemver, betaSemver) > 0 || anyTime > betaTime)
  ) {
    return newestAny;
  }
  return latestBeta;
}

function extractReleaseMetadata(relObj: GithubReleasePayload | null): {
  releaseTag: string;
  releaseUrl: string;
  releaseBody: string;
  releasePublished: string;
  isPrerelease: boolean;
  bundleAssetName?: string;
  bundleAssetUrl?: string;
  bundleAssetSize?: number;
  manifestAssetUrl?: string;
  studioAssetUrl?: string;
} {
  let releaseTag = '';
  let releaseUrl = REPO_URL;
  let releaseBody = '';
  let releasePublished = '';
  let isPrerelease = false;
  let bundleAssetName: string | undefined;
  let bundleAssetUrl: string | undefined;
  let bundleAssetSize: number | undefined;
  let studioAssetUrl: string | undefined;
  let manifestAssetUrl: string | undefined;

  if (!relObj) {
    return { releaseTag, releaseUrl, releaseBody, releasePublished, isPrerelease };
  }

  releaseTag = typeof relObj.tag_name === 'string' ? relObj.tag_name : '';
  releaseBody = typeof relObj.body === 'string' ? relObj.body : '';
  isPrerelease = Boolean(relObj.prerelease);
  if (typeof relObj.html_url === 'string' && relObj.html_url) {
    releaseUrl = relObj.html_url;
  }
  if (typeof relObj.published_at === 'string') {
    releasePublished = relObj.published_at;
  }
  if (Array.isArray(relObj.assets)) {
    for (const asset of relObj.assets) {
      const name = typeof asset?.name === 'string' ? asset.name : '';
      const url = typeof asset?.browser_download_url === 'string' ? asset.browser_download_url : '';
      if (!name || !url || !isAllowedGithubDownloadUrl(url)) continue;
      if (/^ad-astra-runtime-v[\d.]+\.json\.gz$/i.test(name)) {
        bundleAssetName = name;
        bundleAssetUrl = url;
        bundleAssetSize = typeof asset.size === 'number' ? asset.size : undefined;
      } else if (/^ad-astra-manifest\.json$/i.test(name)) {
        manifestAssetUrl = url;
      } else if (name === 'ad-astra-studio.tar.gz') {
        studioAssetUrl = url;
      }
    }
  }

  return {
    releaseTag,
    releaseUrl,
    releaseBody,
    releasePublished,
    isPrerelease,
    bundleAssetName,
    bundleAssetUrl,
    bundleAssetSize,
    manifestAssetUrl,
    studioAssetUrl,
  };
}

export async function checkForUpdates(
  localUpdatedAt?: string,
  channel: UpdateChannel = 'stable'
): Promise<UpdateCheckResult> {
  const checkedAt = new Date().toISOString();
  const baseResult: UpdateCheckResult = {
    status: 'up_to_date',
    channel,
    currentVersion: STUDIO_VERSION,
    latestVersion: STUDIO_VERSION,
    latestCommitSha: '',
    latestCommitMessage: '',
    publishedAt: '',
    releaseUrl: REPO_URL,
    repoUrl: REPO_URL,
    checkedAt,
  };

  const releaseEndpoint =
    channel === 'beta'
      ? `https://api.github.com/repos/${GITHUB_REPO}/releases?per_page=20`
      : `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
  const commitEndpoint =
    channel === 'beta'
      ? `https://api.github.com/repos/${GITHUB_REPO}/commits/beta`
      : `https://api.github.com/repos/${GITHUB_REPO}/commits/main`;

  try {
    const [relRes, commitRes] = await Promise.all([
      fetch(releaseEndpoint, {
        headers: REQUEST_HEADERS,
        signal: AbortSignal.timeout(8000),
      }),
      fetch(commitEndpoint, {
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

    let releaseMeta = extractReleaseMetadata(null);
    if (relRes.ok) {
      const relJson = (await relRes.json()) as unknown;
      const selectedRel = selectReleaseForChannel(relJson, channel);
      releaseMeta = extractReleaseMetadata(selectedRel);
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
    let releaseUrl = releaseMeta.releaseUrl;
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
    const relSemver = releaseMeta.releaseTag ? parseSemver(releaseMeta.releaseTag) : null;
    const msgVerMatch = commitMsg.match(/v\d+\.\d+(?:\.\d+){0,2}/i);
    const msgSemver = msgVerMatch ? parseSemver(msgVerMatch[0]) : null;

    let latestVersion = STUDIO_VERSION;
    let updateAvailable = false;

    if (relSemver) {
      latestVersion = normalizeVersionLabel(releaseMeta.releaseTag);
      if (compareSemver(relSemver, currentSemver) > 0) {
        updateAvailable = true;
      }
    } else if (msgSemver) {
      latestVersion = normalizeVersionLabel(msgVerMatch![0]);
      if (compareSemver(msgSemver, currentSemver) > 0) {
        updateAvailable = true;
      }
    }

    if (!updateAvailable && !relSemver && !msgSemver && localUpdatedAt && commitDate) {
      const localMs = Date.parse(localUpdatedAt);
      const remoteMs = Date.parse(commitDate);
      if (Number.isFinite(localMs) && Number.isFinite(remoteMs) && remoteMs - localMs > 120_000) {
        updateAvailable = true;
      }
    }

    const mandatoryFromBody = /\[MANDATORY_UPDATE\]|\[REQUIRED_UPDATE\]|强制更新/i.test(
      releaseMeta.releaseBody
    );
    const bodyReasonMatch = releaseMeta.releaseBody.match(
      /(?:mandatory\s*reason|强制更新说明)\s*[:：]\s*(.+)/i
    );
    let mandatoryFromManifest = false;
    let mandatoryFromMinVer = false;
    let minSupportedVersion: string | undefined;
    let signatureVerified: boolean | undefined;
    let mandatoryReason: string | undefined = bodyReasonMatch?.[1]?.trim() || undefined;

    if (
      updateAvailable &&
      releaseMeta.manifestAssetUrl &&
      isAllowedGithubDownloadUrl(releaseMeta.manifestAssetUrl)
    ) {
      try {
        const manRes = await fetch(releaseMeta.manifestAssetUrl, {
          headers: {
            Accept: 'application/json',
            'User-Agent': `ad-astra-studio/${STUDIO_VERSION}`,
          },
          redirect: 'follow',
          signal: AbortSignal.timeout(4000),
        });
        if (manRes.ok && (!manRes.url || isAllowedGithubDownloadUrl(manRes.url))) {
          const manJson = (await manRes.json()) as {
            version?: unknown;
            mandatory?: unknown;
            minSupportedVersion?: unknown;
            mandatoryReason?: unknown;
            signature?: unknown;
          };
          // Display-only trust signal: an unsigned legacy manifest must not break
          // update checks. Installation independently requires a valid signature.
          signatureVerified =
            verifyReleaseManifestSignature(manJson).status === 'verified' &&
            typeof manJson.version === 'string' &&
            normalizeVersionLabel(manJson.version) === latestVersion;
          if (manJson.mandatory === true) {
            mandatoryFromManifest = true;
          }
          if (typeof manJson.minSupportedVersion === 'string' && manJson.minSupportedVersion.trim()) {
            const minSemver = parseSemver(manJson.minSupportedVersion);
            if (minSemver) {
              minSupportedVersion = normalizeVersionLabel(manJson.minSupportedVersion);
              if (compareSemver(minSemver, currentSemver) > 0) {
                mandatoryFromMinVer = true;
              }
            }
          }
          if (typeof manJson.mandatoryReason === 'string' && manJson.mandatoryReason.trim()) {
            mandatoryReason = manJson.mandatoryReason.trim();
          }
        }
      } catch {
        // Silent fallback to release body metadata
      }
    }

    const isMandatory =
      updateAvailable && (mandatoryFromManifest || mandatoryFromMinVer || mandatoryFromBody);

    return {
      status: updateAvailable ? 'update_available' : 'up_to_date',
      channel,
      currentVersion: STUDIO_VERSION,
      latestVersion,
      releaseTag: releaseMeta.releaseTag || undefined,
      isPrerelease: releaseMeta.isPrerelease,
      latestCommitSha: commitSha,
      latestCommitMessage: commitMsg,
      publishedAt: releaseMeta.releasePublished || commitDate,
      releaseUrl,
      repoUrl: REPO_URL,
      checkedAt,
      bundleAssetName: releaseMeta.bundleAssetName,
      bundleAssetUrl: releaseMeta.bundleAssetUrl,
      bundleAssetSize: releaseMeta.bundleAssetSize,
      manifestAssetUrl: releaseMeta.manifestAssetUrl,
      studioAssetUrl: releaseMeta.studioAssetUrl,
      canDirectInstall: Boolean(releaseMeta.studioAssetUrl && releaseMeta.bundleAssetUrl && releaseMeta.manifestAssetUrl),
      mandatory: isMandatory,
      minSupportedVersion,
      mandatoryReason,
      signatureVerified,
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
