import { ensureAutoInjectOnStartup, parseSwapArgs, runPendingSwap } from './auto-inject.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ErrorCode,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  McpError,
  ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import {
  ActionSchema,
  ConfigPatchSchema,
  getSnapshot,
  readConfig,
  readRuntimeStatus,
  triggerAction,
  updateConfig,
} from './config-store.js';
import { checkForUpdates, STUDIO_VERSION } from './update-checker.js';
import { installLatestUpdate } from './updater.js';
import { installDataDisplayPack } from './companions.js';

const APP_URI = 'ui://ad-astra/studio.html';
const SERVER_INFO = { name: 'ad-astra-studio', version: STUDIO_VERSION };

const META_PANE = {
  ui: { resourceUri: APP_URI },
  'com.google.antigravity/ui': {
    entrypoints: [
      { type: 'aux_pane', title: 'Ad Astra Studio' },
      { type: 'global', title: 'Ad Astra Studio' },
    ],
  },
};

const META_APP_ONLY = {
  ui: { visibility: ['app'] },
};

const TOOLS = [
  {
    name: 'open_flight_control',
    title: 'Ad Astra Studio',
    description:
      'Open the Ad Astra // LONE TRAIL Flight Control Studio panel (Side Pane or Global View) to inspect and configure Lone Trail phases, schedule, motion medallions, layout density, and custom epigraphs.',
    inputSchema: {
      type: 'object',
      properties: {
        focusSection: {
          type: 'string',
          enum: ['phases', 'medallions', 'schedule', 'telemetry', 'typography', 'epigraph', 'status'],
          description: 'Optional studio section to highlight on open.',
        },
      },
      additionalProperties: false,
    },
    _meta: META_PANE,
  },
  {
    name: 'ad_astra_get_status',
    title: 'Ad Astra Status',
    description:
      'Read the current Ad Astra configuration (active phase, ONLINE/BYPASS state, schedule, density, motion) and Track A deployment status.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'ad_astra_get_config',
    title: 'Get Ad Astra Config (App Only)',
    description: 'App-only tool that returns the full Ad Astra config snapshot.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    _meta: META_APP_ONLY,
  },
  {
    name: 'ad_astra_update_config',
    title: 'Update Ad Astra Config (App Only)',
    description: 'App-only tool that atomically updates config.json and increments revision.',
    inputSchema: {
      type: 'object',
      properties: {
        enabled: { type: 'boolean' },
        preset: { type: 'string', enum: ['lunar', 'starfield', 'rhine', 'stasis', 'monochrome', 'cathode'] },
        motion: { type: 'boolean' },
        bootOnStart: { type: 'boolean' },
        sound: { type: 'boolean' },
        density: { type: 'string', enum: ['compact', 'standard', 'spacious'] },
        homeStyle: { type: 'string', enum: ['ad-astra', 'obsidian-prism'] },
        constellation: { type: 'boolean' },
        lowPower: { type: 'boolean' },
        locale: { type: 'string', enum: ['zh', 'en'] },
        updateChannel: { type: 'string', enum: ['stable', 'beta'] },
        schedule: {
          type: 'object',
          properties: {
            enabled: { type: 'boolean' },
            dayPreset: { type: 'string', enum: ['lunar', 'starfield', 'rhine', 'stasis', 'monochrome', 'cathode'] },
            nightPreset: { type: 'string', enum: ['lunar', 'starfield', 'rhine', 'stasis', 'monochrome', 'cathode'] },
            dayStartHour: { type: 'number' },
            nightStartHour: { type: 'number' },
          },
        },
        telemetry: {
          type: 'object',
          properties: {
            unifyEnabled: { type: 'boolean' },
            pulseSpeed: { type: 'boolean' },
            pulseCache: { type: 'boolean' },
            pulseContext: { type: 'boolean' },
            pulseQuota: { type: 'boolean' },
            capsuleQuota: { type: 'boolean' },
            capsuleContext: { type: 'boolean' },
          },
        },
        customEpigraphs: {
          type: 'object',
          additionalProperties: { type: 'string' },
        },
        typography: {
          type: 'object',
          properties: {
            latinFont: { type: 'string' },
            cjkFont: { type: 'string' },
            headingFont: { type: 'string' },
            customLatin: { type: 'string' },
            customCjk: { type: 'string' },
            hudBespoke: { type: 'boolean' },
            ceremonialSerif: { type: 'boolean' },
          },
          additionalProperties: false,
        },
      },
      additionalProperties: true,
    },
    _meta: META_APP_ONLY,
  },
  {
    name: 'ad_astra_trigger_action',
    title: 'Trigger Ad Astra Action (App Only)',
    description: 'App-only tool to trigger replay_boot, test_shockwave, or reset_defaults.',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['replay_boot', 'test_shockwave', 'reset_defaults'] },
      },
      required: ['action'],
      additionalProperties: false,
    },
    _meta: META_APP_ONLY,
  },
  {
    name: 'ad_astra_ensure_auto_inject',
    title: 'Ensure Ad Astra Mount (App Only)',
    description: 'Verify, install or stage the Ad Astra overlay mount.',
    inputSchema: { type: 'object', properties: {
      force: { type: 'boolean', description: 'Rebuild an existing mount from its verified pristine baseline.' },
    }, additionalProperties: false },
    _meta: META_APP_ONLY,
  },
  {
    name: 'ad_astra_check_updates',
    title: 'Check Ad Astra Updates (App Only)',
    description:
      'App-only tool that checks GitHub releases/branch commits for newer Ad Astra versions on the selected channel.',
    inputSchema: {
      type: 'object',
      properties: {
        channel: {
          type: 'string',
          enum: ['stable', 'beta'],
          description: 'Release channel: stable (main) or beta (pre-release).',
        },
      },
      additionalProperties: false,
    },
    _meta: META_APP_ONLY,
  },
  {
    name: 'ad_astra_install_update',
    title: 'Install Ad Astra Update (App Only)',
    description:
      'App-only tool that downloads the verified prebuilt runtime bundle from GitHub Releases, checks SHA-256 integrity, backs up existing files, and atomically deploys overlay assets and the Studio plugin.',
    inputSchema: {
      type: 'object',
      properties: {
        force: { type: 'boolean' },
        targetVersion: { type: 'string' },
        channel: {
          type: 'string',
          enum: ['stable', 'beta'],
          description: 'Release channel: stable (main) or beta (pre-release).',
        },
      },
      additionalProperties: false,
    },
    _meta: META_APP_ONLY,
  },
  {
    name: 'ad_astra_install_data_display_pack',
    title: 'Install & Adapt Data Display Optimization Pack (App Only)',
    description:
      'App-only tool that downloads and installs AGY Capsule and Antigrative Dashboard from their official GitHub releases and automatically enables Ad Astra telemetry fusion.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    _meta: META_APP_ONLY,
  },
];

function resolveStudioHtmlPath(): string {
  const envHtml = process.env.AD_ASTRA_STUDIO_HTML?.trim();
  if (envHtml && fs.existsSync(envHtml)) {
    return path.resolve(envHtml);
  }
  const here = path.dirname(fileURLToPath(import.meta.url));
  const sibling = path.join(here, 'studio.html');
  if (fs.existsSync(sibling)) return sibling;
  return path.resolve(here, '..', 'dist', 'studio.html');
}

function formatSummaryText(snapshot: ReturnType<typeof getSnapshot>): string {
  const { config, runtimeStatus } = snapshot;
  return [
    `Ad Astra Studio Status (rev #${config.revision}):`,
    `- Engine: ${config.enabled ? 'ONLINE' : 'BYPASS'}`,
    `- Phase: ${config.preset}`,
    `- Schedule: ${config.schedule.enabled ? `ON (${config.schedule.dayStartHour}:00 ${config.schedule.dayPreset} / ${config.schedule.nightStartHour}:00 ${config.schedule.nightPreset})` : 'OFF'}`,
    `- Motion: ${config.motion ? 'ON' : 'OFF'} | Boot: ${config.bootOnStart ? 'ON' : 'OFF'} | Sound: ${config.sound ? 'ON' : 'OFF'} | Power: ${config.lowPower ? 'ECO' : 'FULL'}`,
    `- Home style: ${config.homeStyle ?? 'ad-astra'}`,
    `- Density: ${config.density} | Constellation: ${config.constellation ? 'ON' : 'OFF'}`,
    `- Track A Deploy Synced: ${runtimeStatus.deploySynced} | ASAR Patched: ${runtimeStatus.asarPatched} (${runtimeStatus.antigravityVersion})`,
  ].join('\n');
}

const server = new Server(SERVER_INFO, {
  capabilities: {
    tools: {},
    resources: {},
  },
});

server.setRequestHandler(ListResourcesRequestSchema, async () => ({
  resources: [
    {
      uri: APP_URI,
      name: 'Ad Astra Flight Control Studio',
      description: 'Interactive NASA-Punk Flight Control Studio UI for Ad Astra // LONE TRAIL',
      mimeType: 'text/html;profile=mcp-app',
      _meta: {
        ui: {
          prefersBorder: false,
        },
      },
    },
  ],
}));

server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  if (request.params.uri !== APP_URI) {
    throw new McpError(ErrorCode.InvalidParams, `Unknown resource URI: ${request.params.uri}`);
  }
  const htmlPath = resolveStudioHtmlPath();
  if (!fs.existsSync(htmlPath)) {
    throw new McpError(
      ErrorCode.InternalError,
      `Studio HTML bundle not found at ${htmlPath}. Build @ad-astra/mcp-studio first.`
    );
  }
  const html = fs.readFileSync(htmlPath, 'utf8');
  return {
    contents: [
      {
        uri: APP_URI,
        mimeType: 'text/html;profile=mcp-app',
        text: html,
        _meta: {
          ui: {
            prefersBorder: false,
          },
        },
      },
    ],
  };
});

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: TOOLS,
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: rawArgs } = request.params;
  const args = (rawArgs && typeof rawArgs === 'object' ? rawArgs : {}) as Record<string, unknown>;

  if (name === 'open_flight_control' || name === 'ad_astra_get_status' || name === 'ad_astra_get_config') {
    const snapshot = getSnapshot();
    return {
      content: [{ type: 'text', text: formatSummaryText(snapshot) }],
      structuredContent: {
        ...snapshot,
        focusSection: typeof args.focusSection === 'string' ? args.focusSection : undefined,
      },
    };
  }

  if (name === 'ad_astra_update_config') {
    const parsed = ConfigPatchSchema.safeParse(args);
    if (!parsed.success) {
      throw new McpError(ErrorCode.InvalidParams, `Invalid config patch: ${parsed.error.message}`);
    }
    const snapshot = updateConfig(parsed.data);
    return {
      content: [{ type: 'text', text: formatSummaryText(snapshot) }],
      structuredContent: snapshot,
    };
  }

  if (name === 'ad_astra_trigger_action') {
    const parsed = ActionSchema.safeParse(args.action);
    if (!parsed.success) {
      throw new McpError(ErrorCode.InvalidParams, `Invalid action: ${parsed.error.message}`);
    }
    const snapshot = triggerAction(parsed.data);
    return {
      content: [{ type: 'text', text: `Triggered ${parsed.data} (rev #${snapshot.config.revision}).` }],
      structuredContent: snapshot,
    };
  }

  if (name === 'ad_astra_ensure_auto_inject') {
    const result = ensureAutoInjectOnStartup({ force: args.force === true });
    if (readConfig().locale !== 'en') {
      if (result.state === 'staged_pending_restart') {
        const tries = result.attempts ? `（已尝试 ${result.attempts} 次）` : '';
        result.message = `已暂存校验补丁${tries}，关闭 Antigravity 后会立即自动替换，再次打开即可生效。`;
      }
      if (result.state === 'applied_now') result.message = '已完成无损注入，重启 Antigravity 生效。';
      if (result.state === 'patched') result.message = '已校验 ASAR，挂载模块与当前版本一致。';
      if (result.state === 'macos_read_only') {
        result.message =
          'macOS 官方 .app 为只读：Ad Astra 不会改写已签名应用包（否则会破坏 ASAR 完整性与代码签名）。请使用 packages/deployer/macos_offline_build.py 在用户目录生成并签名一份全新副本，再从副本启动。';
      }
    }
    return { content: [{ type: 'text', text: result.message }], structuredContent: result };
  }

  if (name === 'ad_astra_check_updates') {
    const channel =
      args.channel === 'beta' || args.channel === 'stable'
        ? args.channel
        : (readConfig().updateChannel ?? 'stable');
    const result = await checkForUpdates(readRuntimeStatus().updatedAt, channel);
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(result),
        },
      ],
      structuredContent: result,
    };
  }

  if (name === 'ad_astra_install_update') {
    const force = typeof args.force === 'boolean' ? args.force : false;
    const channel =
      args.channel === 'beta' || args.channel === 'stable'
        ? args.channel
        : (readConfig().updateChannel ?? 'stable');
    const result = await installLatestUpdate({ force, channel, targetVersion: typeof args.targetVersion === 'string' ? args.targetVersion : undefined });
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(result),
        },
      ],
      structuredContent: result,
    };
  }

  if (name === 'ad_astra_install_data_display_pack') {
    const result = await installDataDisplayPack();
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(result),
        },
      ],
      structuredContent: result,
    };
  }

  throw new McpError(ErrorCode.MethodNotFound, `Unknown tool: ${name}`);
});

if (process.argv[2] === '--ad-astra-swap') {
  await runPendingSwap(parseSwapArgs(process.argv.slice(2))).catch(() => { process.exitCode = 1; });
} else {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  setTimeout(() => {
    try { ensureAutoInjectOnStartup(); }
    catch (err) { console.error('[ad-astra] startup check failed', err); }
  }, 1500).unref();
}
