export type PhasePreset = {
  id: 'lunar' | 'starfield' | 'rhine' | 'stasis' | 'monochrome' | 'cathode';
  code: string;
  enName: string;
  zhName: string;
  polarity: 'LIGHT' | 'DARK';
  epigraph: string;
  bg: string;
  bg2: string;
  ink: string;
  ink2: string;
  accent: string;
  ochre: string;
  teal: string;
  line: string;
  stageAccent: string; // contrast-safe on #111317 dark canvas
  clipBoot: string;
  clipFx: string;
  texBoot: string;
  texFx: string;
};

export const PHASES: PhasePreset[] = [
  {
    id: 'lunar',
    code: 'RL-01',
    enName: 'TRIMOUNT',
    zhName: '特里蒙穹顶 · 白昼',
    polarity: 'LIGHT',
    epigraph: '从来没有人质疑日升月落，也没有人质疑万物生长。',
    bg: '#f3f1e8',
    bg2: '#eae7dc',
    ink: '#181a1f',
    ink2: '#3b4048',
    accent: '#b93a32',
    ochre: '#e59a38',
    teal: '#74b8ae',
    line: '#d1cdc0',
    stageAccent: '#d6493f',
    clipBoot: 'clips/boot_1.mp4',
    clipFx: 'clips/fx_1.mp4',
    texBoot: 'textures/boot_1.jpg',
    texFx: 'textures/fx_1.jpg',
  },
  {
    id: 'starfield',
    code: 'RL-02',
    enName: 'AD ASTRA',
    zhName: '星荚破穹 · 孤星',
    polarity: 'DARK',
    epigraph: '正因为触不可及，天空才是湎于幻想之人的归宿。',
    bg: '#111317',
    bg2: '#171a20',
    ink: '#f4f2ea',
    ink2: '#a8aeb8',
    accent: '#d6493f',
    ochre: '#ebb04c',
    teal: '#7ec5ba',
    line: '#2a2f3a',
    stageAccent: '#d6493f',
    clipBoot: 'clips/boot_2.mp4',
    clipFx: 'clips/fx_2.mp4',
    texBoot: 'textures/boot_2.jpg',
    texFx: 'textures/fx_2.jpg',
  },
  {
    id: 'rhine',
    code: 'RL-03',
    enName: 'PIONEER',
    zhName: '先驱计划 · 莱茵卷宗',
    polarity: 'LIGHT',
    epigraph: '科学是真切地看向每一个人。',
    bg: '#f2ecdf',
    bg2: '#e8e0d0',
    ink: '#1e1c1a',
    ink2: '#5e574e',
    accent: '#e0641e',
    ochre: '#f09c46',
    teal: '#b8421a',
    line: '#d1c6b2',
    stageAccent: '#f09c46',
    clipBoot: 'clips/boot_3.mp4',
    clipFx: 'clips/fx_3.mp4',
    texBoot: 'textures/boot_3.jpg',
    texFx: 'textures/fx_3.jpg',
  },
  {
    id: 'stasis',
    code: 'RL-04',
    enName: 'ARC-01',
    zhName: '能量井 · 静止大厅',
    polarity: 'DARK',
    epigraph: 'Per aspera ad astra · 循此苦旅，以达天际',
    bg: '#161615',
    bg2: '#1f1e1c',
    ink: '#f2ece0',
    ink2: '#ada69a',
    accent: '#eb7626',
    ochre: '#f4a853',
    teal: '#c2491d',
    line: '#383530',
    stageAccent: '#eb7626',
    clipBoot: 'clips/boot_4.mp4',
    clipFx: 'clips/fx_4.mp4',
    texBoot: 'textures/boot_4.jpg',
    texFx: 'textures/fx_4.jpg',
  },
  {
    id: 'monochrome',
    code: 'RL-05',
    enName: 'PRESERVER',
    zhName: '保存者 · 旧日显像',
    polarity: 'LIGHT',
    epigraph: '一万三千年的光阴，只在单色显像管里留下一道坐标。',
    bg: '#f6f6f6',
    bg2: '#ebebeb',
    ink: '#141414',
    ink2: '#454545',
    accent: '#181818',
    ochre: '#5c5c5c',
    teal: '#9a9a9a',
    line: '#cccccc',
    stageAccent: '#d8d8d8', // Contrast guard on dark canvas
    clipBoot: 'clips/boot_5.mp4',
    clipFx: 'clips/fx_5.mp4',
    texBoot: 'textures/boot_5.jpg',
    texFx: 'textures/fx_5.jpg',
  },
  {
    id: 'cathode',
    code: 'RL-06',
    enName: 'FRISTON',
    zhName: '弗里斯顿 · 石棺终端',
    polarity: 'DARK',
    epigraph: '祝你们好运，新世界的旅人们。',
    bg: '#131313',
    bg2: '#1b1b1b',
    ink: '#f0f0f0',
    ink2: '#a6a6a6',
    accent: '#e6e6e6',
    ochre: '#9e9e9e',
    teal: '#5c5c5c',
    line: '#333333',
    stageAccent: '#e6e6e6',
    clipBoot: 'clips/boot_6.mp4',
    clipFx: 'clips/fx_6.mp4',
    texBoot: 'textures/boot_6.jpg',
    texFx: 'textures/fx_6.jpg',
  },
];

export const PALETTE = {
  paper: '#f3f1e8',
  paperWarm: '#eae7dc',
  ink: '#181a1f',
  inkSoft: '#3b4048',
  dark: '#111317',
  darkCard: '#171a20',
  darkLine: '#2a2f3a',
  cream: '#f4f2ea',
  muted: '#a8aeb8',
  crimson: '#d6493f',
  crimsonDeep: '#b93a32',
  ochre: '#ebb04c',
  oxide: '#eb7626',
  teal: '#7ec5ba',
} as const;

export const REPO_URL = 'https://github.com/Apollyonin/astra-theme-antigravity';
export const REPO_SHORT = 'GITHUB.COM/APOLLYONIN/ASTRA-THEME-ANTIGRAVITY';

export const FONT_STACK = {
  display: '"AdAstraArchivo", "AdAstraSpace", "PingFang SC", "Microsoft YaHei", sans-serif',
  sans: '"AdAstraSpace", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif',
  mono: '"AdAstraMono", "AdAstraShare", "IBM Plex Mono", ui-monospace, monospace',
} as const;
