import { memo, useMemo } from 'react';
import {
  CJK_FONT_OPTIONS,
  DEFAULT_TYPOGRAPHY_CONFIG,
  HEADING_FONT_OPTIONS,
  LATIN_FONT_OPTIONS,
  NASALIZATION_AD_ASTRA_SVG,
  resolveTypographyStacks,
  type HeadingFontId,
  type StudioLocale,
  type TypographyConfig,
} from '@ad-astra/design-tokens';
import type { StudioStrings } from '../i18n/translations';

export interface TypographyDeckProps {
  readonly value?: TypographyConfig;
  readonly highlighted: boolean;
  readonly saving: boolean;
  readonly locale: StudioLocale;
  readonly t: StudioStrings;
  readonly onChange: (next: Partial<TypographyConfig>) => void;
  readonly onReset: () => void;
}

export const TypographyDeck = memo(function TypographyDeck({
  value,
  highlighted,
  saving,
  locale,
  t,
  onChange,
  onReset,
}: Readonly<TypographyDeckProps>) {
  const cfg: TypographyConfig = {
    ...DEFAULT_TYPOGRAPHY_CONFIG,
    ...(value ?? {}),
    headingFont: value?.headingFont ?? DEFAULT_TYPOGRAPHY_CONFIG.headingFont ?? 'saira',
    ceremonialSerif: value?.ceremonialSerif ?? DEFAULT_TYPOGRAPHY_CONFIG.ceremonialSerif ?? true,
  };

  const resolved = useMemo(() => resolveTypographyStacks(cfg), [
    cfg.latinFont,
    cfg.cjkFont,
    cfg.headingFont,
    cfg.customLatin,
    cfg.customCjk,
    cfg.hudBespoke,
    cfg.ceremonialSerif,
  ]);

  return (
    <section
      className={`deck-card typography-deck ${highlighted ? 'highlighted' : ''}`}
      data-section="typography"
    >
      <div className="deck-head">
        <div>
          <div className="deck-kicker">{t.typographyKicker}</div>
          <h3 className="deck-title">{t.typographyTitle}</h3>
        </div>
        <div className="typography-head-actions">
          <span className="deck-badge">[{t.typographyBadge}]</span>
          <button
            type="button"
            className="typography-reset-btn"
            disabled={saving}
            onClick={onReset}
          >
            {t.typographyReset}
          </button>
        </div>
      </div>

      {/* Bilingual EN / CJK Split Selectors */}
      <div className="typography-split-grid">
        <label className="typography-field">
          <span className="typography-field-label">{t.latinFontLabel}</span>
          <select
            className="typography-select"
            value={cfg.latinFont}
            disabled={saving}
            onChange={(e) =>
              onChange({ latinFont: e.target.value as TypographyConfig['latinFont'] })
            }
          >
            {LATIN_FONT_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>
                {locale === 'zh' ? o.labelZh : o.label}
              </option>
            ))}
          </select>
          {cfg.latinFont === 'custom' && (
            <input
              type="text"
              className="typography-input"
              value={cfg.customLatin ?? ''}
              disabled={saving}
              placeholder={t.customLatinPlaceholder}
              onChange={(e) => onChange({ customLatin: e.target.value })}
            />
          )}
        </label>

        <label className="typography-field">
          <span className="typography-field-label">{t.cjkFontLabel}</span>
          <select
            className="typography-select"
            value={cfg.cjkFont}
            disabled={saving}
            onChange={(e) => onChange({ cjkFont: e.target.value as TypographyConfig['cjkFont'] })}
          >
            {CJK_FONT_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>
                {locale === 'zh' ? o.labelZh : o.label}
              </option>
            ))}
          </select>
          {cfg.cjkFont === 'custom' && (
            <input
              type="text"
              className="typography-input"
              value={cfg.customCjk ?? ''}
              disabled={saving}
              placeholder={t.customCjkPlaceholder}
              onChange={(e) => onChange({ customCjk: e.target.value })}
            />
          )}
        </label>
      </div>

      {/* Tier 2 Heading / Nav / Badge Selector */}
      <div className="typography-heading-block">
        <span className="typography-field-label">{t.headingFontLabel}</span>
        <div className="typography-seg-row" role="group" aria-label={t.headingFontLabel}>
          {HEADING_FONT_OPTIONS.map((opt) => {
            const active = (cfg.headingFont ?? 'saira') === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                disabled={saving}
                className={`typography-seg-btn ${active ? 'active' : ''}`}
                style={{ fontFamily: opt.stack }}
                onClick={() => onChange({ headingFont: opt.id as HeadingFontId })}
              >
                {locale === 'zh' ? opt.labelZh : opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tier 4 Bespoke HUD & Tier 5 Ceremonial Serif Switches */}
      <div className="typography-toggles">
        <div className="toggle-well">
          <div>
            <div className="well-title">{t.hudBespokeLabel}</div>
            <div className="well-sub">{t.hudBespokeSub}</div>
          </div>
          <button
            type="button"
            aria-label={t.hudBespokeLabel}
            aria-pressed={cfg.hudBespoke}
            className={`pill-toggle ${cfg.hudBespoke ? 'on' : ''}`}
            disabled={saving}
            onClick={() => onChange({ hudBespoke: !cfg.hudBespoke })}
          >
            <span className="pill-knob" />
          </button>
        </div>

        <div className="toggle-well">
          <div>
            <div className="well-title">{t.ceremonialSerifLabel}</div>
            <div className="well-sub">{t.ceremonialSerifSub}</div>
          </div>
          <button
            type="button"
            aria-label={t.ceremonialSerifLabel}
            aria-pressed={Boolean(cfg.ceremonialSerif)}
            className={`pill-toggle ${cfg.ceremonialSerif ? 'on' : ''}`}
            disabled={saving}
            onClick={() => onChange({ ceremonialSerif: !cfg.ceremonialSerif })}
          >
            <span className="pill-knob" />
          </button>
        </div>
      </div>

      {/* Live 5-Tier Specimen Preview */}
      <div className="typography-specimen">
        <div className="typography-specimen-bar">
          <span>{t.typographyPreviewLabel}</span>
          <span className="typography-specimen-badge" style={{ fontFamily: resolved.stamp }}>
            LUN-01 // 31°N · 121°E
          </span>
        </div>

        <div className="typography-specimen-hero">
          <div
            className="typography-specimen-logo"
            aria-hidden="true"
            dangerouslySetInnerHTML={{ __html: NASALIZATION_AD_ASTRA_SVG }}
          />
          <span className="typography-specimen-editable-logo" style={{ fontFamily: resolved.logo }}>
            LONE TRAIL
          </span>
        </div>

        <div className="typography-specimen-nav" style={{ fontFamily: resolved.display }}>
          <span>ORBITAL TELEMETRY // 导航栏与状态徽章</span>
          <span className="typography-specimen-pill">NOMINAL · 24.8 MS</span>
        </div>

        <p className="typography-specimen-body" style={{ fontFamily: resolved.ui }}>
          {locale === 'zh'
            ? '中英文分离生效：Latin UI labels 清晰锐利，12px–14px 高密度中文控件笔画舒展不糊。'
            : 'Independent EN + CJK stacking: crisp Latin UI labels paired cleanly with 12–14px 中文 controls.'}
        </p>

        <div className="typography-specimen-mono" style={{ fontFamily: resolved.mono }}>
          <span>CODE / LOG · 0123456789 · 1lI0O · Alt+Shift+P</span>
        </div>

        <blockquote className="typography-specimen-epigraph" style={{ fontFamily: resolved.serif }}>
          「天空是我的归宿，星辰是我的坐标。」
        </blockquote>
      </div>
    </section>
  );
});
