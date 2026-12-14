import type { PhasePalette } from '@ad-astra/design-tokens';

export interface CssomSweepReport {
  scannedSheets: number;
  overriddenVars: string[];
  skippedNonColorVars: string[];
}

const IGNORE_VAR_RX =
  /^--(?:_|(?:astra|adastra|ag|dock|ces|prism|p2|diff|git|syntax|token|hljs|shiki|monaco|editor|ansi|terminal|tw)-)/i;

const PRISM_STYLE_ID_RX = /^(?:ag-prism-|ag-cs-|ag-codex-)/i;

function isIgnoredStyleSheet(sheet: CSSStyleSheet & { ownerNode?: Element | null }): boolean {
  const ownerId = sheet?.ownerNode ? String((sheet.ownerNode as Element).id || '') : '';
  return ownerId === OVERRIDE_STYLE_ID || PRISM_STYLE_ID_RX.test(ownerId);
}

const NON_COLOR_PROP_RX =
  /(radius|width|height|size|spacing|gap|padding|margin|weight|family|duration|delay|z-index|index|opacity|scale|blur|shadow|font|leading|tracking|line-height|aspect|columns|rows|offset|top|left|right|bottom|inset|transform|transition|timing|ease|clamp|order|flex|grid|scroll|min-|max-|ratio|count|step|depth|position|clip|overflow|cursor|display|speed|rate|percent)/i;

const DISCOVER_VAR_RX =
  /(bg|background|surface|canvas|sidebar|card|popover|modal|dialog|panel|border|divider|line|text|foreground|ink|muted|primary|accent|brand|ring|hover|selected|active|secondary|input|titlebar|header|toolbar|chrome|window|frame|shell|subtle|elevated)/i;

const COLOR_VALUE_RX =
  /^(#[0-9a-f]{3,8}|rgba?\(|hsla?\(|oklch\(|oklab\(|lab\(|lch\(|color-mix\(|light-dark\(|transparent$|currentcolor$|var\(--)/i;

const OVERRIDE_STYLE_ID = 'adastra-host-override';

interface CachedSheetEntry {
  len: number;
  discovered: string[];
  skipped: string[];
}

const sheetCache = new WeakMap<CSSStyleSheet, CachedSheetEntry>();

let cachedSheetSig = '';
let cachedScannedSheets = 0;
let cachedDiscovered: string[] = [];
let cachedSkipped: string[] = [];
let lastOverrideCss = '';

function isColorLikeValue(rawValue: string): boolean {
  const trimmed = rawValue.trim();
  if (!trimmed) return false;
  if (!COLOR_VALUE_RX.test(trimmed)) return false;
  if (/^var\(--/i.test(trimmed) && NON_COLOR_PROP_RX.test(trimmed)) {
    return false;
  }
  return true;
}

const DIFF_VAR_DOMAIN_RX = /(diff|diffs|dirty-diff|editorgutter)/i;
const DIFF_VAR_ACTION_RX = /(add|added|addition|insert|inserted|del|deleted|deletion|remove|removed|modified|modify|change|changed)/i;
const DIFF_VAR_EXCLUDE_RX = /^--(astra|adastra|syntax|token|hljs|shiki|ansi|terminal|tw)-/i;
const DIFF_VAR_TEXT_ONLY_RX = /(foreground|text|ink|icon|badge|stat|count)/i;

function isDiffLineColorVar(name: string): boolean {
  if (DIFF_VAR_EXCLUDE_RX.test(name)) return false;
  if (!DIFF_VAR_DOMAIN_RX.test(name)) return false;
  if (!DIFF_VAR_ACTION_RX.test(name)) return false;
  if (
    DIFF_VAR_TEXT_ONLY_RX.test(name) &&
    !/(insertedtext|removedtext|bg|background)/i.test(name)
  ) {
    return false;
  }
  return true;
}

function mapDiffLineVar(name: string, isDark: boolean): string | null {
  const k = name.toLowerCase();
  const isAdd = /(add|added|addition|insert|inserted)/.test(k);
  const isDel = /(del|deleted|deletion|remove|removed)/.test(k);
  const isMod = !isAdd && !isDel && /(modified|modify|change|changed)/.test(k);
  const isChar = /(char|word|emphasis|insertedtext|removedtext|inline)/.test(k);
  const isGutterOrBorder = /(gutter|number|border|overview)/.test(k) && !/(background|bg)/.test(k);
  const isGutterBg = /gutter/.test(k) && /(background|bg)/.test(k);

  if (isAdd) {
    if (isChar) return isDark ? 'rgba(102, 168, 156, 0.185)' : 'rgba(76, 138, 126, 0.155)';
    if (isGutterOrBorder) return isDark ? 'rgba(102, 168, 156, 0.30)' : 'rgba(76, 138, 126, 0.28)';
    if (isGutterBg) return isDark ? 'rgba(102, 168, 156, 0.06)' : 'rgba(76, 138, 126, 0.05)';
    return isDark ? 'rgba(102, 168, 156, 0.095)' : 'rgba(76, 138, 126, 0.08)';
  }
  if (isDel) {
    if (isChar) return isDark ? 'rgba(196, 98, 90, 0.175)' : 'rgba(172, 86, 78, 0.145)';
    if (isGutterOrBorder) return isDark ? 'rgba(196, 98, 90, 0.28)' : 'rgba(172, 86, 78, 0.26)';
    if (isGutterBg) return isDark ? 'rgba(196, 98, 90, 0.055)' : 'rgba(172, 86, 78, 0.045)';
    return isDark ? 'rgba(196, 98, 90, 0.09)' : 'rgba(172, 86, 78, 0.072)';
  }
  if (isMod) {
    if (isGutterOrBorder) return isDark ? 'rgba(212, 158, 82, 0.28)' : 'rgba(190, 140, 66, 0.28)';
    return isDark ? 'rgba(212, 158, 82, 0.085)' : 'rgba(190, 140, 66, 0.075)';
  }
  return null;
}

export function mapHostVarToPalette(name: string, pal: PhasePalette, isDark = false): string | null {
  if (isDiffLineColorVar(name)) {
    return mapDiffLineVar(name, isDark);
  }
  const k = name.toLowerCase();
  const accentLower = pal.accent.toLowerCase();
  const accentInk =
    accentLower === '#74b8ae' ||
    accentLower === '#3ee6d8' ||
    accentLower === '#eb7626' ||
    accentLower === '#e6e6e6'
      ? '#0e1217'
      : '#f4f2ea';
  if (/ring|focus/.test(k)) return `${pal.accent}55`;
  if (/hover/.test(k)) return isDark ? `${pal.accent}24` : `${pal.accent}1a`;
  if (/selected|active/.test(k) && !/foreground|text|ink/.test(k)) {
    return isDark ? `${pal.accent}33` : `${pal.accent}24`;
  }
  if (/sidebar/.test(k) && /foreground|text|ink/.test(k)) return pal.ink;
  if (/sidebar/.test(k) && /border/.test(k)) return pal.line;
  if (/sidebar/.test(k) && /primary|accent/.test(k)) return pal.accent;
  if (/sidebar/.test(k) && /secondary/.test(k)) return pal.rowActiveBg;
  if (/sidebar/.test(k)) return pal.side;
  if (/popover|dialog|modal|tooltip|menu/.test(k) && !/foreground|text|border/.test(k)) return pal.pop;
  if (/card|elevated|elev/.test(k) && !/foreground|text|border/.test(k)) return pal.elev;
  if (/primary|brand|accent/.test(k) && /foreground|text|ink|fg|on-/.test(k)) return accentInk;
  if (/primary|brand|accent/.test(k)) return pal.accent;
  if (/secondary|muted/.test(k) && /foreground|text|ink/.test(k)) return pal.ink2;
  if (/secondary|muted/.test(k)) return pal.bg2;
  if (/border|divider|line|stroke|input/.test(k)) return pal.line;
  if (/titlebar|header|toolbar|chrome/.test(k)) {
    return /foreground|text|ink/.test(k) ? pal.ink : pal.side;
  }
  if (/foreground|text|ink/.test(k)) return /muted|secondary|subtle|dim/.test(k) ? pal.ink2 : pal.ink;
  if (/bg|background|surface|canvas|panel|window|frame|shell/.test(k)) {
    return /2|alt|subtle|secondary/.test(k) ? pal.bg2 : pal.bg;
  }
  return null;
}

function walkRuleList(
  rules: CSSRuleList,
  discovered: Set<string>,
  skipped: Set<string>,
  depth = 0
): void {
  if (!rules || depth > 6) return;
  for (let j = 0; j < rules.length; j += 1) {
    const rule = rules[j] as CSSStyleRule & { cssRules?: CSSRuleList };
    if (!rule) continue;

    if (rule.style) {
      const st = rule.style;
      for (let k = 0; k < st.length; k += 1) {
        const prop = st[k];
        if (!prop || !prop.startsWith('--')) continue;
        if (isDiffLineColorVar(prop)) {
          if (NON_COLOR_PROP_RX.test(prop)) {
            skipped.add(prop);
            continue;
          }
          const rawVal = st.getPropertyValue(prop);
          if (!isColorLikeValue(rawVal)) {
            skipped.add(prop);
            continue;
          }
          discovered.add(prop);
          continue;
        }
        if (IGNORE_VAR_RX.test(prop)) continue;
        if (!DISCOVER_VAR_RX.test(prop)) continue;

        if (NON_COLOR_PROP_RX.test(prop)) {
          skipped.add(prop);
          continue;
        }

        const rawVal = st.getPropertyValue(prop);
        if (!isColorLikeValue(rawVal)) {
          skipped.add(prop);
          continue;
        }

        discovered.add(prop);
      }
    }

    if ('cssRules' in rule && rule.cssRules) {
      try {
        walkRuleList(rule.cssRules, discovered, skipped, depth + 1);
      } catch {
        // Ignore restricted nested rules
      }
    }
  }
}

export function scanAndOverrideHostVars(
  enabled: boolean,
  palette: PhasePalette,
  isDark = false
): CssomSweepReport {
  const existing = document.getElementById(OVERRIDE_STYLE_ID);
  if (!enabled) {
    existing?.remove();
    lastOverrideCss = '';
    return { scannedSheets: 0, overriddenVars: [], skippedNonColorVars: [] };
  }

  let scannedSheets = 0;
  let discoveredList = cachedDiscovered;
  let skippedList = cachedSkipped;

  try {
    const sheets = document.styleSheets;
    const lengths: number[] = [];
    for (let i = 0; i < sheets.length; i += 1) {
      const sheet = sheets[i] as CSSStyleSheet & { ownerNode?: Element | null };
      if (isIgnoredStyleSheet(sheet)) {
        continue;
      }
      try {
        const rules = sheet.cssRules;
        if (rules) lengths.push(rules.length);
      } catch {
        // Ignore restricted cross-origin stylesheets
      }
    }
    const sheetSig = `${sheets.length}:${lengths.join(',')}`;
    if (sheetSig !== cachedSheetSig || cachedDiscovered.length === 0) {
      const discovered = new Set<string>();
      const skipped = new Set<string>();
      for (let i = 0; i < sheets.length; i += 1) {
        const sheet = sheets[i] as CSSStyleSheet & { ownerNode?: Element | null };
        if (isIgnoredStyleSheet(sheet)) {
          continue;
        }
        let rules: CSSRuleList;
        try {
          rules = sheet.cssRules;
        } catch {
          continue;
        }
        if (!rules) continue;
        scannedSheets += 1;
        const cached = sheetCache.get(sheet);
        if (cached && cached.len === rules.length) {
          for (let j = 0; j < cached.discovered.length; j += 1) discovered.add(cached.discovered[j]);
          for (let j = 0; j < cached.skipped.length; j += 1) skipped.add(cached.skipped[j]);
        } else {
          const sheetDisc = new Set<string>();
          const sheetSkip = new Set<string>();
          walkRuleList(rules, sheetDisc, sheetSkip, 0);
          const discArr = Array.from(sheetDisc);
          const skipArr = Array.from(sheetSkip);
          sheetCache.set(sheet, { len: rules.length, discovered: discArr, skipped: skipArr });
          for (let j = 0; j < discArr.length; j += 1) discovered.add(discArr[j]);
          for (let j = 0; j < skipArr.length; j += 1) skipped.add(skipArr[j]);
        }
      }
      cachedSheetSig = sheetSig;
      cachedScannedSheets = scannedSheets;
      cachedDiscovered = Array.from(discovered);
      cachedSkipped = Array.from(skipped);
      discoveredList = cachedDiscovered;
      skippedList = cachedSkipped;
    } else {
      scannedSheets = cachedScannedSheets;
    }
  } catch {
    // Silent fallback
  }

  const decls: string[] = [];
  const overriddenVars: string[] = [];

  for (let i = 0; i < discoveredList.length; i += 1) {
    const prop = discoveredList[i];
    const val = mapHostVarToPalette(prop, palette, isDark);
    if (val) {
      decls.push(`  ${prop}: ${val} !important;`);
      overriddenVars.push(prop);
    }
  }

  let styleEl = existing as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = OVERRIDE_STYLE_ID;
    (document.head || document.documentElement).appendChild(styleEl);
    lastOverrideCss = '';
  }

  const nextCss =
    decls.length === 0
      ? ''
      : [
          'html[data-astra-engine="on"],',
          'html[data-astra-engine="on"] body,',
          'html[data-astra-engine="on"] #root,',
          'html[data-astra-engine="on"] .dark,',
          'html[data-astra-engine="on"] .light,',
          'html[data-astra-engine="on"] .theme-dark,',
          'html[data-astra-engine="on"] .theme-light,',
          'html[data-astra-engine="on"] [data-theme] {',
          ...decls,
          '}',
        ].join('\n');

  if (nextCss !== lastOverrideCss) {
    lastOverrideCss = nextCss;
    styleEl.textContent = nextCss;
  }

  return {
    scannedSheets,
    overriddenVars,
    skippedNonColorVars: [...skippedList],
  };
}
