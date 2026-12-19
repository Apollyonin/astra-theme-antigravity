import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

function assertRegularFile(file, label) {
  let stat;
  try {
    stat = fs.lstatSync(file);
  } catch {
    throw new Error(`Missing ${label}: ${file}`);
  }
  if (stat.isSymbolicLink()) {
    throw new Error(`Refusing symlinked ${label}: ${file}`);
  }
  if (!stat.isFile()) {
    throw new Error(`${label} is not a regular file: ${file}`);
  }
}

function assertNoSymlinks(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) {
      throw new Error(`Staged release contains a symlink: ${full}`);
    }
    if (entry.isDirectory()) assertNoSymlinks(full);
  }
}

const studioPkg = JSON.parse(
  fs.readFileSync(path.join(repoRoot, "packages", "mcp-studio", "package.json"), "utf8")
);
const rootPkg = JSON.parse(fs.readFileSync(path.join(repoRoot, "package.json"), "utf8"));
const agyMarket = JSON.parse(fs.readFileSync(path.join(repoRoot, "agy-market.json"), "utf8"));

const pkgVersion = String(studioPkg.version);
const version = pkgVersion.replace(/-beta\.(\d+)$/, ".$1");
const rootVersion = String(rootPkg.version).replace(/-beta\.(\d+)$/, ".$1");
if (rootVersion !== version) {
  throw new Error(
    `Version mismatch: root package.json=${rootPkg.version}, mcp-studio=${studioPkg.version}`
  );
}
const serverSrc = path.join(repoRoot, "packages", "mcp-studio", "dist", "server.mjs");
const studioHtmlSrc = path.join(repoRoot, "packages", "mcp-studio", "dist", "studio.html");
const overlayJsSrc = path.join(repoRoot, "packages", "host-overlay", "dist", "overlay.js");
const overlayCssSrc = path.join(repoRoot, "packages", "host-overlay", "dist", "overlay.css");

for (const reqFile of [serverSrc, studioHtmlSrc, overlayJsSrc, overlayCssSrc]) {
  assertRegularFile(reqFile, "built artifact (run `npm run build` first)");
}

const PLUGIN_JSON = {
  name: "ad-astra-studio",
  displayName: "Ad Astra Studio",
  version,
  description:
    "Ad Astra // LONE TRAIL Flight Control Studio MCP App for Antigravity: switch four orbital phases, circadian schedules, medallion FX, layout density, and custom epigraphs (Official Safe Mode, zero proxy).",
  logo: "assets/logo.svg",
  suggestedPrompts: [
    "打开 Ad Astra Studio 控制台，切换孤星四阶段视觉与昼夜自动日程",
    "检查当前 Ad Astra 主题配置、布局密度与 Track A 同步状态",
    "为当前阶段自定义启动词并重播 Ad Astra 5 阶段序幕动画",
  ],
  author: "Apollyonin",
  homepage: "https://github.com/Apollyonin/astra-theme-antigravity",
  repository: "https://github.com/Apollyonin/astra-theme-antigravity",
};

const MCP_CONFIG_JSON = {
  mcpServers: {
    "ad-astra": {
      command: "node",
      args: ["${PLUGIN_ROOT}/dist/server.mjs"],
    },
  },
};

const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none">
  <rect x="12" y="12" width="104" height="104" rx="18" fill="#16181C" stroke="#E59A38" stroke-width="2.5"/>
  <circle cx="64" cy="60" r="34" stroke="#74B8AE" stroke-opacity="0.45" stroke-width="1.6" stroke-dasharray="5 4"/>
  <ellipse cx="64" cy="60" rx="40" ry="15" transform="rotate(-22 64 60)" stroke="#B93A32" stroke-width="2.2"/>
  <path d="M48 68c-4.4 0-8-3.6-8-8s3.6-8 8-8c5.6 0 9.6 5.6 13.3 8 3.7 2.4 7.7 8 13.3 8 4.4 0 8-3.6 8-8s-3.6-8-8-8c-5.6 0-9.6 5.6-13.3 8-3.7 2.4-7.7 8-13.3 8z" stroke="#F4F2EA" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
  <line x1="44.5" y1="60" x2="51.5" y2="60" stroke="#F4F2EA" stroke-width="2.2" stroke-linecap="round"/>
  <line x1="48" y1="56.5" x2="48" y2="63.5" stroke="#F4F2EA" stroke-width="2.2" stroke-linecap="round"/>
  <line x1="71.5" y1="60" x2="78.5" y2="60" stroke="#F4F2EA" stroke-width="2.2" stroke-linecap="round"/>
  <rect x="28" y="96" width="24" height="4" fill="#B93A32"/>
  <rect x="52" y="96" width="24" height="4" fill="#E59A38"/>
  <rect x="76" y="96" width="24" height="4" fill="#74B8AE"/>
</svg>
`;

const SKILL_MD = `---
name: ad-astra
description: Open the Ad Astra // LONE TRAIL Flight Control Studio MCP App or inspect current Lone Trail theme phase, schedule, density, and Track A sync status. Use when the user asks to open Ad Astra Studio, switch Lone Trail phases, configure circadian theme schedules, or check Ad Astra theme status.
---

# Ad Astra Studio Skill

- When the user asks to open the Ad Astra Flight Control Studio, change visual phases (\`lunar\`, \`starfield\`, \`rhine\`, \`stasis\`), configure day/night schedules, density, or custom epigraphs, call the \`open_flight_control\` tool (which opens the \`Ad Astra Studio\` panel in the side pane or global view).
- When the user only asks to inspect the current theme state or deployment status without opening UI, call \`ad_astra_get_status\`.
- Never use \`localStorage\` or external proxies; configuration changes are persisted cleanly via the MCP server to \`~/.gemini/antigravity/ad-astra/config.json\`.
`;

const wrapperName = `${PLUGIN_JSON.name}-${version}`;
const stageParent = fs.mkdtempSync(path.join(os.tmpdir(), "adastra-rel-"));
const stageDir = path.join(stageParent, wrapperName);

try {
  fs.mkdirSync(path.join(stageDir, "assets"), { recursive: true });
  fs.mkdirSync(path.join(stageDir, "skills", "ad-astra"), { recursive: true });
  fs.mkdirSync(path.join(stageDir, "dist"), { recursive: true });
  fs.mkdirSync(path.join(stageDir, "packages", "deployer"), { recursive: true });
  fs.mkdirSync(path.join(stageDir, "packages", "host-overlay", "dist"), { recursive: true });

  fs.writeFileSync(path.join(stageDir, "plugin.json"), JSON.stringify(PLUGIN_JSON, null, 2) + "\n", "utf8");
  fs.writeFileSync(path.join(stageDir, "mcp_config.json"), JSON.stringify(MCP_CONFIG_JSON, null, 2) + "\n", "utf8");
  fs.writeFileSync(
    path.join(stageDir, "package.json"),
    JSON.stringify({ name: PLUGIN_JSON.name, version: pkgVersion, private: true, type: "module" }, null, 2) + "\n",
    "utf8"
  );
  fs.writeFileSync(path.join(stageDir, "assets", "logo.svg"), LOGO_SVG, "utf8");
  fs.writeFileSync(path.join(stageDir, "skills", "ad-astra", "SKILL.md"), SKILL_MD, "utf8");

  for (const file of ["README.md", "README.en.md", "LICENSE", "agy-market.json"]) {
    assertRegularFile(path.join(repoRoot, file), `release source ${file}`);
    fs.copyFileSync(path.join(repoRoot, file), path.join(stageDir, file));
  }

  fs.copyFileSync(serverSrc, path.join(stageDir, "dist", "server.mjs"));
  fs.copyFileSync(studioHtmlSrc, path.join(stageDir, "dist", "studio.html"));

  for (const f of ["ad-astra-main.js", "apply_astra.ps1", "patch_asar.py", "macos_offline_build.py"]) {
    const source = path.join(repoRoot, "packages", "deployer", f);
    assertRegularFile(source, `deployer source ${f}`);
    fs.copyFileSync(source, path.join(stageDir, "packages", "deployer", f));
  }
  fs.copyFileSync(overlayJsSrc, path.join(stageDir, "packages", "host-overlay", "dist", "overlay.js"));
  fs.copyFileSync(overlayCssSrc, path.join(stageDir, "packages", "host-overlay", "dist", "overlay.css"));

  const releaseDir = path.join(repoRoot, "release");
  fs.mkdirSync(releaseDir, { recursive: true });
  const configuredAsset = String(agyMarket.releaseAsset || `${PLUGIN_JSON.name}.tar.gz`);
  const assetName = path.basename(configuredAsset);
  if (
    assetName !== configuredAsset ||
    assetName.startsWith(".") ||
    assetName !== "ad-astra-studio.tar.gz"
  ) {
    throw new Error(
      `Invalid agy-market.json releaseAsset (expected ad-astra-studio.tar.gz): ${configuredAsset}`
    );
  }
  const outTar = path.join(releaseDir, assetName);
  assertNoSymlinks(stageDir);
  if (fs.existsSync(outTar)) fs.unlinkSync(outTar);

  const tarRes = spawnSync("tar", ["-czf", outTar, "-C", stageParent, wrapperName], { stdio: "inherit" });
  if (tarRes.status !== 0) {
    throw new Error(`tar exited with code ${tarRes.status}`);
  }

  assertRegularFile(outTar, "release archive");
  const bytes = fs.statSync(outTar).size;
  console.log(`Built self-contained release archive: ${outTar} (${(bytes / 1024).toFixed(1)} KiB)`);
} finally {
  fs.rmSync(stageParent, { recursive: true, force: true });
}
