import type { DensityId, PhaseId, StudioLocale } from '@ad-astra/design-tokens';

export interface StudioStrings {
  // Header
  subtitle: string;
  mcpBadge: string;
  pwrPrefix: string;
  stateOnline: string;
  stateBypass: string;
  langAriaLabel: string;
  // Notices
  noticeInitializing: string;
  noticeSyncing: string;
  noticeReadySynced: string;
  noticeLinkEstablished: string;
  noticePreviewMode: string;
  noticeWriting: string;
  noticeApplied: string;
  noticeExecuting: string;
  noticeDispatched: string;
  noticeReloaded: string;
  noticeSummarySent: string;
  noticeCheckingUpdates: string;
  noticeUpToDate: string;
  noticeUpdateAvailable: string;
  noticeMandatoryUpdate: string;
  noticeUpdateFailed: string;
  noticeLocalOnlyUpdate: string;
  noticeInstallingUpdate: string;
  noticeUpdateInstalled: string;
  noticeUpdateInstalledNeedsAsar: string;
  noticeUpdateInstallFailed: string;
  noticeUpdatePromptSent: string;
  noticeServerRestartRequired: string;
  updatePromptHeader: string;
  noticeReplayBootLabel: string;
  noticeShockwaveLabel: string;
  noticeResetDefaultsLabel: string;
  noticeSaveEpigraphLabel: string;
  noticeRestoreEpigraphLabel: string;
  homeTitle: string;
  homeAstra: string;
  homePrism: string;
  homeAstraHint: string;
  homePrismHint: string;
  homeNative: string;
  noticeConstellationLabel: string;
  noticeScheduleToggleLabel: string;
  noticeDayPresetLabel: string;
  noticeDayHourLabel: string;
  noticeNightPresetLabel: string;
  noticeNightHourLabel: string;
  noticeDensityPrefix: string;
  // Phase Selector
  phaseSectionTitle: string;
  phaseActivePrefix: string;
  phaseTiers: Record<PhaseId, string>;
  phaseSwatchTags: Record<PhaseId, string>;
  polarityLight: string;
  polarityDark: string;
  // Medallions
  medallionSectionTitle: string;
  medallionSectionReadout: string;
  medallionLabels: {
    motion: string;
    bootOnStart: string;
    sound: string;
    replay: string;
  };
  medallionStateEngaged: string;
  medallionStateStandby: string;
  medallionStateReady: string;
  lowPowerTitle: string;
  lowPowerSub: string;
  lowPowerBadgeOn: string;
  lowPowerBadgeOff: string;
  noticeLowPowerLabel: string;
  // Schedule & Density
  scheduleKicker: string;
  scheduleTitle: string;
  scheduleAuto: string;
  scheduleManual: string;
  scheduleSwitchTitle: string;
  scheduleSwitchSub: string;
  dayPhaseLabel: string;
  nightPhaseLabel: string;
  geometryKicker: string;
  geometryTitle: string;
  densityFieldLabel: string;
  densityLabels: Record<DensityId, string>;
  constellationTitle: string;
  constellationSub: string;
  shockwaveCta: string;
  // Epigraph
  epigraphTitle: string;
  typographyKicker: string;
  typographyTitle: string;
  typographyBadge: string;
  latinFontLabel: string;
  cjkFontLabel: string;
  headingFontLabel: string;
  customLatinPlaceholder: string;
  customCjkPlaceholder: string;
  hudBespokeLabel: string;
  hudBespokeSub: string;
  ceremonialSerifLabel: string;
  ceremonialSerifSub: string;
  typographyPreviewLabel: string;
  typographyReset: string;
  epigraphTargetPrefix: string;
  epigraphFieldLabel: string;
  epigraphRestore: string;
  epigraphSave: string;
  // Telemetry Fusion & Companion Ecosystem
  telemetrySectionTitle: string;
  telemetrySectionReadout: string;
  telemetryUnifyTitle: string;
  telemetryUnifySub: string;
  noticeTelemetryLabel: string;
  telemetryPulseGroupLabel: string;
  telemetryCapsuleGroupLabel: string;
  telemetryModules: {
    pulseSpeed: string;
    pulseCache: string;
    pulseContext: string;
    pulseQuota: string;
    capsuleQuota: string;
    capsuleContext: string;
  };
  companionSectionLabel: string;
  companionInstalledBadge: string;
  companionMissingBadge: string;
  companionNativeApiBadge: string;
  companionFallbackApiBadge: string;
  companionOpenRepoBtn: string;
  companionOpenReleaseBtn: string;
  companionAskAiInstallBtn: string;
  companionAskAiUpdateBtn: string;
  noticeCompanionOpened: string;
  noticeCompanionCopied: string;
  noticeCompanionPromptSent: string;
  // Data Display Pack (Unified Optional Download)
  dataPackTitle: string;
  dataPackSub: string;
  dataPackAuthorLabel: string;
  dataPackRepoLabel: string;
  dataPackBiliLabel: string;
  dataPackInstallBtn: string;
  dataPackUpdateBtn: string;
  dataPackUpgradeBtn: string;
  dataPackInstallingBtn: string;
  dataPackReadyBadge: string;
  dataPackPartialBadge: string;
  dataPackNotInstalledBadge: string;
  dataPackRestartNote: string;
  dataPackFallbackAiBtn: string;
  noticeDataPackInstalling: string;
  noticeDataPackInstalled: string;
  noticeDataPackFailed: string;
  // Author Homepage & Bottom Expandable Credits
  authorHomeBtn: string;
  authorHomeTitle: string;
  creditsToggleExpand: string;
  creditsToggleCollapse: string;
  creditsTitle: string;
  creditsSubtitle: string;
  creditsBiliLabel: string;
  creditsGitHubLabel: string;
  creditsEntries: ReadonlyArray<{
    id: string;
    name: string;
    author: string;
    biliUrl?: string;
    repoUrl: string;
    note: string;
  }>;
  // Telemetry & Update Checker
  antigravityVerLabel: string;
  overlayAssetsLabel: string;
  assetsSynced: string;
  assetsPending: string;
  injectAsar: string;
  reinjectAsar: string;
  injectingAsar: string;
  asarStaged: string;
  asarMissing: string;
  asarMacosReadOnly: string;
  asarLabel: string;
  asarPatched: string;
  asarUnpatched: string;
  configPathLabel: string;
  studioVersionLabel: string;
  updateIdle: string;
  updateChecking: string;
  updateUpToDate: string;
  updateAvailable: string;
  updateMandatoryBadge: string;
  mandatoryBaselineBadge: string;
  mandatoryBaselineTitle: string;
  mandatoryBannerTitle: string;
  mandatoryBannerDefaultReason: string;
  mandatoryInstallBtn: string;
  updateError: string;
  updateCheckBtn: string;
  updateInstallBtn: string;
  updateRetry: string;
  updateInstalling: string;
  updateInstalledBadge: string;
  updateInstallErrorBadge: string;
  updateAskAiBtn: string;
  updateAskAiPatchBtn: string;
  updateCopyRepoBtn: string;
  updateCopiedRepoBtn: string;
  updateChannelAriaLabel: string;
  updateChannelStable: string;
  updateChannelBeta: string;
  noticeUpdateChannelLabel: string;
  starRepoBtn: string;
  starRepoTitle: string;
  noticeStarOpened: string;
  noticeStarCopiedFallback: string;
  reloadConfigBtn: string;
  resetDefaultsBtn: string;
  sendSummaryBtn: string;
  // Chat telemetry summary
  summaryHeader: string;
}

export const STUDIO_STRINGS: Record<StudioLocale, StudioStrings> = {
  zh: {
    subtitle: '飞行控制工作台',
    mcpBadge: 'MCP // 独立面板',
    pwrPrefix: '电源',
    stateOnline: '在线',
    stateBypass: '旁路',
    langAriaLabel: '界面语言切换',
    noticeInitializing: 'MCP 工作台 // 正在初始化',
    noticeSyncing: '正在同步飞控配置数据...',
    noticeReadySynced: '控制台已就绪 // 已同步',
    noticeLinkEstablished: '连接已建立 // 就绪',
    noticePreviewMode: '桥接提示（独立预览模式）',
    noticeWriting: '正在写入',
    noticeApplied: '已应用',
    noticeExecuting: '正在执行',
    noticeDispatched: '已派发',
    noticeReloaded: '已重载 CONFIG.JSON',
    noticeSummarySent: '状态摘要已发送至对话',
    noticeCheckingUpdates: '正在连接 GitHub 检查最新版本...',
    noticeUpToDate: '版本检查完成 // 已是最新版本',
    noticeUpdateAvailable: '发现可用更新',
    noticeMandatoryUpdate: '检测到强制更新（建议立即升级）',
    noticeUpdateFailed: '检查更新失败',
    noticeLocalOnlyUpdate: '当前为独立预览模式，请在 Antigravity 中检查更新',
    noticeInstallingUpdate: '正在下载预编译包并校验 SHA-256...',
    noticeUpdateInstalled: '已部署最新版本（已自动备份旧版），重载或重启 Antigravity 即可生效',
    noticeUpdateInstalledNeedsAsar: '已更新外置资源与插件；检测到 ASAR 尚未注入，可点击「交由 AI 修复补丁」完成注入',
    noticeUpdateInstallFailed: '本地直装失败，可点击「交由 AI 协助部署」继续',
    noticeUpdatePromptSent: '部署更新指令已发送至 AI 对话',
    noticeServerRestartRequired: '检测到 Studio 后端为旧版进程，请重启 Antigravity（或在插件管理中重载 Ad Astra Studio）后重试',
    updatePromptHeader: 'Ad Astra 一键更新部署请求',
    noticeReplayBootLabel: '重播 5 阶段序幕',
    noticeShockwaveLabel: '触发冲击波自检',
    noticeResetDefaultsLabel: '恢复默认设置',
    noticeSaveEpigraphLabel: '保存自定义启动词',
    noticeRestoreEpigraphLabel: '恢复默认启动词',
    homeTitle: '新建对话页风格（覆盖优先级）',
    homeAstra: 'Ad Astra 孤星复古终端',
    homePrism: 'Obsidian Prism 棱镜主页',
    homeAstraHint: '优先显示《孤星》莱茵生命复古计算机首页并屏蔽 Prism 主页层',
    homePrismHint: '优先显示 Obsidian Prism 主页工坊与光效层',
    homeNative: '未检测到 Prism，将显示原生首页',
    noticeConstellationLabel: '轨道星座拓扑',
    noticeScheduleToggleLabel: '昼夜日程总开关',
    noticeDayPresetLabel: '日间阶段',
    noticeDayHourLabel: '日间整点',
    noticeNightPresetLabel: '夜间阶段',
    noticeNightHourLabel: '夜间整点',
    noticeDensityPrefix: '网格密度',
    phaseSectionTitle: '轨道阶段视觉选择器',
    phaseActivePrefix: '当前阶段',
    phaseTiers: {
      lunar: '阶段 01 // 特里蒙白昼',
      starfield: '阶段 02 // 破穹星海',
      rhine: '阶段 03 // 先驱调查',
      stasis: '阶段 04 // 聚焦深井',
      monochrome: '阶段 05 // 旧日显像',
      cathode: '阶段 06 // 石棺暗屏',
    },
    phaseSwatchTags: {
      lunar: '穹顶 // 孤星四色',
      starfield: '星荚 // 孤星',
      rhine: '先驱 // 同心圆环',
      stasis: '能量井 // 静止大厅',
      monochrome: '保存者 // 525i',
      cathode: '弗里斯顿 // 525i',
    },
    polarityLight: '浅色',
    polarityDark: '深色',
    medallionSectionTitle: '圆章子系统通道',
    medallionSectionReadout: '4 通道继电器',
    medallionLabels: {
      motion: '星野动效',
      bootOnStart: '启动序幕',
      sound: '继电器音效',
      replay: '重播升空',
    },
    medallionStateEngaged: '已启用',
    medallionStateStandby: '待机',
    medallionStateReady: '就绪',
    lowPowerTitle: '低功耗模式（动效转轻量动画）',
    lowPowerSub: '关闭全屏 Canvas 粒子与鼠标视差，保留轻量纯 GPU CSS 动画，显著降低 CPU/GPU 占用',
    lowPowerBadgeOn: 'ECO // 轻量动画',
    lowPowerBadgeOff: '全效动效',
    noticeLowPowerLabel: '低功耗模式',
    scheduleKicker: '模块 A // 时序',
    scheduleTitle: '昼夜自动日程',
    scheduleAuto: '自动',
    scheduleManual: '手动',
    scheduleSwitchTitle: '按本地时间自动切换阶段',
    scheduleSwitchSub: '在设定整点自动完成日间与夜间视觉相变',
    dayPhaseLabel: '日间阶段 / 起始整点',
    nightPhaseLabel: '夜间阶段 / 起始整点',
    geometryKicker: '模块 B // 几何',
    geometryTitle: '空间密度与星图',
    densityFieldLabel: '工作区网格密度',
    densityLabels: {
      compact: '紧凑',
      standard: '标准',
      spacious: '宽松',
    },
    constellationTitle: '空态轨道星座',
    constellationSub: '标尺十字浮层',
    shockwaveCta: '◎ 触发相位冲击波自检',
    
    epigraphTitle: '轨道铭文 / Epigraph',
    typographyKicker: '模块 D // 字体系统（中英文分离）',
    typographyTitle: '五级字体架构与双语替换',
    typographyBadge: 'EN + ZH SEPARATED',
    latinFontLabel: '英文字体（Latin / UI 正文与控件）',
    cjkFontLabel: '中文字体（CJK / 正文与按钮）',
    headingFontLabel: '导航栏 / 面板标题 / 状态徽章字形',
    customLatinPlaceholder: '输入英文 CSS 字体名，如 Inter, Space Grotesk',
    customCjkPlaceholder: '输入中文 CSS 字体名，如 Glow Sans SC, Noto Sans SC',
    hudBespokeLabel: '自绘 HUD 遥测徽章字体（AstraHUD WOFF2）',
    hudBespokeSub: '为阶段代码、坐标刻度与遥测徽章启用自绘八角倒角字形；静态 Logo 与启动页采用 Nasalization 风格转曲',
    ceremonialSerifLabel: '仪式感思源宋体点缀（Noto Serif SC）',
    ceremonialSerifSub: '仅用于空状态语录、启动页题记与里程碑弹窗，保留史诗反差感且不侵入高频控件',
    typographyPreviewLabel: '五级层级实时预览（中英文独立生效）',
    typographyReset: '恢复推荐默认字体方案',
    epigraphTargetPrefix: '目标阶段',
    epigraphFieldLabel: '启动序幕题铭语句',
    epigraphRestore: '恢复阶段默认',
    epigraphSave: '保存至当前阶段',
    telemetrySectionTitle: '遥测协同与扩展生态',
    telemetrySectionReadout: 'NON-INVASIVE // FUSION',
    telemetryUnifyTitle: '双插件智能统合与去重',
    telemetryUnifySub:
      '自动协同 Antigrative Dashboard 与 agy-capsule，并同步 6 套主题配色；默认由 Capsule 保留 5h/周额度，Dashboard 专注 TTFT 速率、用量与上下文窗口。关闭后，Ad Astra 运行期间将隐藏两款插件的显示栏。',
    noticeTelemetryLabel: '遥测协同配置',
    telemetryPulseGroupLabel: 'Antigrative Dashboard 模块',
    telemetryCapsuleGroupLabel: 'AGY Capsule 模块',
    telemetryModules: {
      pulseSpeed: 'TTFT 与速率',
      pulseCache: '用量与缓存',
      pulseContext: '上下文窗口',
      pulseQuota: '内置额度块',
      capsuleQuota: '5h/周额度胶囊',
      capsuleContext: '上下文/速率段',
    },
    companionSectionLabel: '推荐协同插件（跳转官方仓库或由 AI 协助安装，零捆绑）',
    companionInstalledBadge: '已安装',
    companionMissingBadge: '未安装',
    companionNativeApiBadge: 'v0.9.25+ 原生接口',
    companionFallbackApiBadge: '兼容隐藏模式 · 建议升级 v0.9.25+',
    companionOpenRepoBtn: '官方仓库',
    companionOpenReleaseBtn: '下载更新',
    companionAskAiInstallBtn: 'AI 协助安装',
    companionAskAiUpdateBtn: 'AI 协助升级',
    noticeCompanionOpened: '已打开官方仓库页面',
    noticeCompanionCopied: '已复制官方仓库地址',
    noticeCompanionPromptSent: '已将安装/升级指引发送至对话',
    dataPackTitle: '《数据显示优化》可选扩展包',
    dataPackSub:
      '包含 AGY Capsule（5h/周额度胶囊）与 Antigrative Dashboard（TTFT 速率、用量与上下文），点击后自动从双方官方仓库下载安装，并统一布局至对话框下边栏完成视觉适配',
    dataPackAuthorLabel: '原作者',
    dataPackRepoLabel: 'GitHub 仓库',
    dataPackBiliLabel: 'B站主页',
    dataPackInstallBtn: '一键下载安装并适配《数据显示优化》',
    dataPackUpdateBtn: '一键升级并重新适配《数据显示优化》',
    dataPackUpgradeBtn: '一键升级《数据显示优化》(启用 v0.9.25+ 原生接口)',
    dataPackInstallingBtn: '正在从官方仓库下载并安装适配...',
    dataPackReadyBadge: '已就绪并已适配',
    dataPackPartialBadge: '部分已安装',
    dataPackNotInstalledBadge: '未安装（可选）',
    dataPackRestartNote: '安装并适配完成，重启或重载 Antigravity 后底栏即生效',
    dataPackFallbackAiBtn: '由 AI 协助安装/升级',
    noticeDataPackInstalling: '正在自动下载并安装《数据显示优化》扩展包...',
    noticeDataPackInstalled: '《数据显示优化》安装与适配完成，重启 Antigravity 后生效',
    noticeDataPackFailed: '自动安装遇到异常，可改用 AI 协助安装或查看原仓库',
    authorHomeBtn: '作者主页 @Apollyon_33',
    authorHomeTitle: '前往 @Apollyon_33 的 B站主页',
    creditsToggleExpand: '展开致谢与作者主页',
    creditsToggleCollapse: '收起致谢',
    creditsTitle: '开源致谢、源仓库与 B 站作者主页',
    creditsSubtitle: '所有联动扩展均尊重原作者协议与源码完整性，通过外部桥接与官方接口实现零侵入协同：',
    creditsBiliLabel: 'B站主页',
    creditsGitHubLabel: '源仓库',
    creditsEntries: [
      {
        id: 'ad-astra',
        name: 'Ad Astra // LONE TRAIL',
        author: '@Apollyon_33',
        biliUrl: 'https://space.bilibili.com/38275638',
        repoUrl: 'https://github.com/Apollyonin/astra-theme-antigravity',
        note: '本项目作者主页与主题源仓库，欢迎点亮 Star 或在 B 站交流反馈。',
      },
      {
        id: 'agy-capsule',
        name: 'AGY Capsule',
        author: '@鹿介',
        biliUrl: 'https://space.bilibili.com/12052601',
        repoUrl: 'https://github.com/Lumidarin/agy-capsule',
        note: '感谢 @鹿介 提供清晰准确的 5h/周额度胶囊监控，并在 Shadow DOM 中开放稳定宿主变量以便视觉统合。',
      },
      {
        id: 'antigrative-dashboard',
        name: 'Antigrative Dashboard',
        author: '@不会起名字啊哈啊',
        biliUrl: 'https://space.bilibili.com/1677673651',
        repoUrl: 'https://github.com/ATtacK030130/antigrative-dashboard',
        note: '感谢 @不会起名字啊哈啊 提供完备的 TTFT/速率、Token 用量与上下文监控，并开放 window.antigrativeDashboard 调用接口与集成规范。',
      },
      {
        id: 'obsidian-prism',
        name: 'Obsidian Prism',
        author: '@泷MvI-ng',
        biliUrl: 'https://space.bilibili.com/263821388',
        repoUrl: 'https://github.com/RMvdesi/obsidian-prism',
        note: '感谢 @泷MvI-ng（GitHub: @RMvdesi）在 Issue #373 提供的 palette: "host" 宿主配色模式，实现双主题光学流光兼容。',
      },
    ],
    antigravityVerLabel: 'Antigravity 版本',
    overlayAssetsLabel: '主题资源',
    assetsSynced: '已同步',
    assetsPending: '待同步',
    injectAsar: '一键注入 ASAR',
    reinjectAsar: '重新校验 / 注入 ASAR',
    injectingAsar: '正在校验并注入...',
    asarStaged: '已暂存补丁 · 关闭 Antigravity 后自动生效',
    asarMissing: '未注入（Antigravity 更新后需重新注入）',
    asarMacosReadOnly: '只读 · macOS .app 不写入',
    asarLabel: 'ASAR 补丁',
    asarPatched: '已注入',
    asarUnpatched: '未注入',
    configPathLabel: '配置路径',
    studioVersionLabel: 'Studio 版本',
    updateIdle: '尚未检查',
    updateChecking: '正在检查...',
    updateUpToDate: '已是最新版本',
    updateAvailable: '发现新版本',
    updateMandatoryBadge: '强制更新',
    mandatoryBaselineBadge: '强制更新基线',
    mandatoryBaselineTitle:
      'v1.2.1 为 Antigravity 2.40.0 强制更新基线版本：适配 2.40.0 界面架构，修复内置浏览器透视、顶栏全宽拖动及 Obsidian Prism 兼容问题',
    mandatoryBannerTitle: '检测到强制更新',
    mandatoryBannerDefaultReason: '当前版本与新版 Antigravity 界面存在兼容性变更，请立即升级以确保界面与功能正常。',
    mandatoryInstallBtn: '立即强制更新',
    updateError: '检查失败',
    updateCheckBtn: '检查更新',
    updateInstallBtn: '立即更新',
    updateRetry: '重试更新',
    updateInstalling: '正在下载并安装...',
    updateInstalledBadge: '已安装 v{version}，重启或重载 Antigravity 即可生效',
    updateInstallErrorBadge: '自动更新失败',
    updateAskAiBtn: '交由 AI 协助部署',
    updateAskAiPatchBtn: '交由 AI 修复补丁',
    updateCopyRepoBtn: '复制仓库链接',
    updateCopiedRepoBtn: '已复制链接',
    updateChannelAriaLabel: '更新通道切换',
    updateChannelStable: '正式版',
    updateChannelBeta: '测试版',
    noticeUpdateChannelLabel: '更新通道',
    starRepoBtn: '若喜欢请点 Star',
    starRepoTitle: '前往 GitHub 仓库为 Ad Astra 点亮 Star',
    noticeStarOpened: '已打开 GitHub 仓库 // 感谢点亮 Star 支持',
    noticeStarCopiedFallback: '已复制 GitHub 仓库链接 // 欢迎前往点亮 Star',
    reloadConfigBtn: '重载配置',
    resetDefaultsBtn: '恢复默认',
    sendSummaryBtn: '发送状态至对话',
    summaryHeader: 'Ad Astra Studio 遥测状态',
  },
  en: {
    subtitle: 'FLIGHT CONTROL STUDIO',
    mcpBadge: 'MCP // STANDALONE',
    pwrPrefix: 'PWR',
    stateOnline: 'ONLINE',
    stateBypass: 'BYPASS',
    langAriaLabel: 'Language Switcher',
    noticeInitializing: 'MCP STUDIO // INITIALIZING',
    noticeSyncing: 'SYNCING FLIGHT CONTROL DATA...',
    noticeReadySynced: 'STUDIO READY // SYNCED',
    noticeLinkEstablished: 'LINK ESTABLISHED // READY',
    noticePreviewMode: 'BRIDGE NOTICE (Standalone preview mode)',
    noticeWriting: 'WRITING',
    noticeApplied: 'APPLIED',
    noticeExecuting: 'EXECUTING',
    noticeDispatched: 'DISPATCHED',
    noticeReloaded: 'RELOADED CONFIG.JSON',
    noticeSummarySent: 'TELEMETRY SENT TO CONVERSATION',
    noticeCheckingUpdates: 'CHECKING GITHUB FOR UPDATES...',
    noticeUpToDate: 'UP TO DATE // LATEST RELEASE',
    noticeUpdateAvailable: 'UPDATE AVAILABLE',
    noticeMandatoryUpdate: 'MANDATORY UPDATE REQUIRED',
    noticeUpdateFailed: 'UPDATE CHECK FAILED',
    noticeLocalOnlyUpdate: 'Standalone preview mode — check updates inside Antigravity',
    noticeInstallingUpdate: 'DOWNLOADING PREBUILT BUNDLE & VERIFYING SHA-256...',
    noticeUpdateInstalled: 'UPDATE DEPLOYED (BACKUP SAVED) — RELOAD OR RESTART ANTIGRAVITY',
    noticeUpdateInstalledNeedsAsar: 'ASSETS & PLUGIN UPDATED — ASAR NOT PATCHED YET; CLICK "ASK AI TO PATCH"',
    noticeUpdateInstallFailed: 'DIRECT INSTALL FAILED — USE "ASK AI TO DEPLOY" AS FALLBACK',
    noticeUpdatePromptSent: 'UPDATE DEPLOYMENT PROMPT SENT TO AI',
    noticeServerRestartRequired: 'Studio MCP server is running an older build — restart Antigravity (or reload Ad Astra Studio) and retry',
    updatePromptHeader: 'Ad Astra Update & Deploy Request',
    noticeReplayBootLabel: 'Replay 5-Stage Liftoff',
    noticeShockwaveLabel: 'Trigger Shockwave',
    noticeResetDefaultsLabel: 'Reset Defaults',
    noticeSaveEpigraphLabel: 'Save Custom Epigraph',
    noticeRestoreEpigraphLabel: 'Restore Default Epigraph',
    homeTitle: 'Home Screen Style (Override Priority)',
    homeAstra: 'Ad Astra · Lone Trail Terminal',
    homePrism: 'Obsidian Prism · Home Studio',
    homeAstraHint: 'Show the Rhine Lab terminal and hide Prism’s Home overlays.',
    homePrismHint: 'Give Home Studio, glow and ripple effects priority.',
    homeNative: 'Prism not detected. Native Home will appear.',
    noticeConstellationLabel: 'Orbital Constellation',
    noticeScheduleToggleLabel: 'Auto-Schedule Switch',
    noticeDayPresetLabel: 'Day Phase',
    noticeDayHourLabel: 'Day Start Hour',
    noticeNightPresetLabel: 'Night Phase',
    noticeNightHourLabel: 'Night Start Hour',
    noticeDensityPrefix: 'Density',
    phaseSectionTitle: 'Orbital Phase Visual Selector',
    phaseActivePrefix: 'ACTIVE',
    phaseTiers: {
      lunar: 'PHASE 01 // TRIMOUNT',
      starfield: 'PHASE 02 // LIFTOFF',
      rhine: 'PHASE 03 // PIONEER',
      stasis: 'PHASE 04 // ARC-01',
      monochrome: 'PHASE 05 // PRESERVER',
      cathode: 'PHASE 06 // FRISTON',
    },
    phaseSwatchTags: {
      lunar: 'DOME // QUAD-STRIPE',
      starfield: 'POD // AD ASTRA',
      rhine: 'SURVEY // RINGS',
      stasis: 'WELL // STASIS',
      monochrome: 'ARCHIVE // 525i',
      cathode: 'SARCOPHAGUS // 525i',
    },
    polarityLight: 'LIGHT',
    polarityDark: 'DARK',
    medallionSectionTitle: 'Medallion Subsystems Row',
    medallionSectionReadout: '4-CHANNEL RELAY',
    medallionLabels: {
      motion: 'Starfield Motion',
      bootOnStart: 'Boot Sequence',
      sound: 'Relay Audio',
      replay: 'Replay Liftoff',
    },
    medallionStateEngaged: 'ENGAGED',
    medallionStateStandby: 'STANDBY',
    medallionStateReady: 'READY',
    lowPowerTitle: 'Low-Power Mode (CSS Animations Only)',
    lowPowerSub: 'Disables fullscreen Canvas & mouse parallax while keeping lightweight GPU CSS animations to save CPU/GPU',
    lowPowerBadgeOn: 'ECO // CSS ANIM',
    lowPowerBadgeOff: 'FULL FX',
    noticeLowPowerLabel: 'Low-Power Mode',
    scheduleKicker: 'MODULE A // TEMPORAL',
    scheduleTitle: 'Circadian Auto-Schedule',
    scheduleAuto: 'AUTO',
    scheduleManual: 'MANUAL',
    scheduleSwitchTitle: 'Local-Time Phase Scheduling',
    scheduleSwitchSub: 'Automatically transition between Day and Night phases',
    dayPhaseLabel: 'DAY PHASE / HOUR',
    nightPhaseLabel: 'NIGHT PHASE / HOUR',
    geometryKicker: 'MODULE B // GEOMETRY',
    geometryTitle: 'Spatial Density & Constellation',
    densityFieldLabel: 'WORKSPACE GRID DENSITY',
    densityLabels: {
      compact: 'COMPACT',
      standard: 'STANDARD',
      spacious: 'SPACIOUS',
    },
    constellationTitle: 'Empty-State Orbital Constellation',
    constellationSub: 'RETICLE OVERLAY',
    shockwaveCta: '◎ TRIGGER SHOCKWAVE CHECK',
    
    epigraphTitle: 'Orbital Epigraph',
    typographyKicker: 'MODULE D // TYPOGRAPHY (EN / CJK SPLIT)',
    typographyTitle: 'Five-Tier Typography & Bilingual Font Deck',
    typographyBadge: 'EN + ZH SEPARATED',
    latinFontLabel: 'English / Latin Font (UI Body & Controls)',
    cjkFontLabel: 'Chinese / CJK Font (Body & Buttons)',
    headingFontLabel: 'Navigation / Panel Titles / Status Badges',
    customLatinPlaceholder: 'CSS font family, e.g. Inter, Space Grotesk',
    customCjkPlaceholder: 'CJK CSS font family, e.g. Glow Sans SC, Noto Sans SC',
    hudBespokeLabel: 'Bespoke HUD Telemetry Typeface (AstraHUD WOFF2)',
    hudBespokeSub: 'Applies custom chamfered WOFF2 glyphs to phase stamps & HUD coordinates; static Logo/Boot marks use Nasalization-outlined vector paths',
    ceremonialSerifLabel: 'Ceremonial Serif Accents (Noto Serif SC)',
    ceremonialSerifSub: 'Strictly scoped to empty-state epigraphs, boot quotes, and milestone dialogs — never high-frequency controls',
    typographyPreviewLabel: 'LIVE 5-TIER SPECIMEN (INDEPENDENT EN + ZH)',
    typographyReset: 'Restore Recommended Defaults',
    epigraphTargetPrefix: 'TARGET',
    epigraphFieldLabel: 'STARTUP EPIGRAPH SENTENCE',
    epigraphRestore: 'RESTORE PHASE DEFAULT',
    epigraphSave: 'SAVE TO ACTIVE PHASE',
    telemetrySectionTitle: 'Telemetry Fusion & Companion Ecosystem',
    telemetrySectionReadout: 'NON-INVASIVE // FUSION',
    telemetryUnifyTitle: 'Smart Telemetry Deduplication & Theme Sync',
    telemetryUnifySub:
      'Coordinates Antigrative Dashboard + agy-capsule under all 6 phases; by default Capsule keeps 5h/weekly quota while Dashboard focuses on TTFT speed, usage & context window. Switching this off hides both bars while Ad Astra is active.',
    noticeTelemetryLabel: 'Telemetry Config',
    telemetryPulseGroupLabel: 'Antigrative Dashboard Modules',
    telemetryCapsuleGroupLabel: 'AGY Capsule Modules',
    telemetryModules: {
      pulseSpeed: 'TTFT & Speed',
      pulseCache: 'Token & Cache',
      pulseContext: 'Context Window',
      pulseQuota: 'Embedded Quota',
      capsuleQuota: '5h/Weekly Quota',
      capsuleContext: 'Context & Speed',
    },
    companionSectionLabel: 'Compatible Plugins (official repos only, zero third-party bundling)',
    companionInstalledBadge: 'INSTALLED',
    companionMissingBadge: 'NOT INSTALLED',
    companionNativeApiBadge: 'v0.9.25+ NATIVE API',
    companionFallbackApiBadge: 'CSS FALLBACK · v0.9.25+ AVAIL',
    companionOpenRepoBtn: 'Official Repo',
    companionOpenReleaseBtn: 'Releases',
    companionAskAiInstallBtn: 'Ask AI Install',
    companionAskAiUpdateBtn: 'Ask AI Upgrade',
    noticeCompanionOpened: 'Opened official repository',
    noticeCompanionCopied: 'Copied official repository URL',
    noticeCompanionPromptSent: 'Sent companion install/upgrade request to chat',
    dataPackTitle: 'Data Display Optimization Pack (Optional)',
    dataPackSub:
      'Bundles installation of AGY Capsule (5h/weekly quota) + Antigrative Dashboard (TTFT speed, token usage & context window) from official repos and unifies them cleanly inside the composer bottom bar',
    dataPackAuthorLabel: 'Author',
    dataPackRepoLabel: 'GitHub Repo',
    dataPackBiliLabel: 'Bilibili',
    dataPackInstallBtn: 'Install & Adapt Data Display Pack',
    dataPackUpdateBtn: 'Upgrade & Re-Adapt Data Display Pack',
    dataPackUpgradeBtn: 'Upgrade Data Pack (Enable v0.9.25+ Native API)',
    dataPackInstallingBtn: 'Downloading & Installing from Official Repos...',
    dataPackReadyBadge: 'INSTALLED & ADAPTED',
    dataPackPartialBadge: 'PARTIAL',
    dataPackNotInstalledBadge: 'NOT INSTALLED',
    dataPackRestartNote: 'Pack installed & adapted — reload or restart Antigravity to activate',
    dataPackFallbackAiBtn: 'Ask AI to Install/Upgrade',
    noticeDataPackInstalling: 'Installing Data Display Optimization Pack...',
    noticeDataPackInstalled: 'Data Display Optimization Pack installed & adapted — restart Antigravity to take effect',
    noticeDataPackFailed: 'Auto-install hit an error — try Ask AI or inspect repo releases',
    authorHomeBtn: 'Author @Apollyon_33',
    authorHomeTitle: 'Open @Apollyon_33 Bilibili Homepage',
    creditsToggleExpand: 'Acknowledgements & Credits',
    creditsToggleCollapse: 'Hide Credits',
    creditsTitle: 'Open-Source Acknowledgements, Source Repos & Author Homepages',
    creditsSubtitle: 'All companion plugins stay unmodified and integrate strictly via official APIs and external styling bridges:',
    creditsBiliLabel: 'Bilibili',
    creditsGitHubLabel: 'GitHub',
    creditsEntries: [
      {
        id: 'ad-astra',
        name: 'Ad Astra // LONE TRAIL',
        author: '@Apollyon_33',
        biliUrl: 'https://space.bilibili.com/38275638',
        repoUrl: 'https://github.com/Apollyonin/astra-theme-antigravity',
        note: 'Theme workbench homepage & GitHub repository.',
      },
      {
        id: 'agy-capsule',
        name: 'AGY Capsule',
        author: '@鹿介',
        biliUrl: 'https://space.bilibili.com/12052601',
        repoUrl: 'https://github.com/Lumidarin/agy-capsule',
        note: 'Credits to @鹿介 for concise 5h/weekly quota capsules and stable Shadow DOM host variable inheritance.',
      },
      {
        id: 'antigrative-dashboard',
        name: 'Antigrative Dashboard',
        author: '@不会起名字啊哈啊',
        biliUrl: 'https://space.bilibili.com/1677673651',
        repoUrl: 'https://github.com/ATtacK030130/antigrative-dashboard',
        note: 'Credits to @不会起名字啊哈啊 for TTFT, token usage & context telemetry and window.antigrativeDashboard integration API.',
      },
      {
        id: 'obsidian-prism',
        name: 'Obsidian Prism',
        author: '@泷MvI-ng',
        biliUrl: 'https://space.bilibili.com/263821388',
        repoUrl: 'https://github.com/RMvdesi/obsidian-prism',
        note: 'Credits to @泷MvI-ng (@RMvdesi on GitHub) for palette: "host" compatibility added in Issue #373.',
      },
    ],
    antigravityVerLabel: 'Antigravity Version',
    overlayAssetsLabel: 'Overlay Assets',
    assetsSynced: 'SYNCED',
    assetsPending: 'PENDING',
    injectAsar: 'Inject ASAR',
    reinjectAsar: 'Re-Inject ASAR',
    injectingAsar: 'Injecting...',
    asarStaged: 'STAGED · CLOSE TO APPLY',
    asarMissing: 'NOT PATCHED',
    asarMacosReadOnly: 'READ-ONLY · macOS .APP',
    asarLabel: 'ASAR',
    asarPatched: 'PATCHED',
    asarUnpatched: 'UNPATCHED',
    configPathLabel: 'Config Path',
    studioVersionLabel: 'Studio Version',
    updateIdle: 'NOT CHECKED',
    updateChecking: 'CHECKING...',
    updateUpToDate: 'UP TO DATE',
    updateAvailable: 'UPDATE AVAILABLE',
    updateMandatoryBadge: 'MANDATORY',
    mandatoryBaselineBadge: 'MANDATORY BASELINE',
    mandatoryBaselineTitle:
      'v1.2.1 is the mandatory baseline for Antigravity 2.40.0: 2.40.0 shell adaptation, built-in browser hole-punch, full-width topbar drag & Obsidian Prism compatibility',
    mandatoryBannerTitle: 'MANDATORY UPDATE REQUIRED',
    mandatoryBannerDefaultReason:
      'This release includes required compatibility fixes for the latest Antigravity update. Please update now.',
    mandatoryInstallBtn: 'INSTALL MANDATORY UPDATE',
    updateError: 'CHECK FAILED',
    updateCheckBtn: 'Check Updates',
    updateInstallBtn: 'Update Now',
    updateRetry: 'Retry Update',
    updateInstalling: 'Downloading & Installing...',
    updateInstalledBadge: 'Installed v{version} — Restart or reload Antigravity to apply',
    updateInstallErrorBadge: 'INSTALL FAILED',
    updateAskAiBtn: 'ASK AI TO DEPLOY',
    updateAskAiPatchBtn: 'ASK AI TO PATCH',
    updateCopyRepoBtn: 'COPY REPO URL',
    updateCopiedRepoBtn: 'COPIED',
    updateChannelAriaLabel: 'Update Channel',
    updateChannelStable: 'STABLE',
    updateChannelBeta: 'BETA',
    noticeUpdateChannelLabel: 'Update Channel',
    starRepoBtn: 'LIKE IT? STAR ON GITHUB',
    starRepoTitle: 'Open GitHub repository to star Ad Astra',
    noticeStarOpened: 'OPENED GITHUB REPO // THANK YOU FOR STARRING',
    noticeStarCopiedFallback: 'COPIED GITHUB REPO URL // STAR ON GITHUB',
    reloadConfigBtn: 'RELOAD CONFIG',
    resetDefaultsBtn: 'RESET DEFAULTS',
    sendSummaryBtn: 'SEND TELEMETRY SUMMARY',
    summaryHeader: 'Ad Astra Studio Telemetry',
  },
};




