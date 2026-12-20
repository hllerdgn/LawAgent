/**
 * Hallmark · Vantage — Custom Editorial Law Theme
 *
 * Sıcak fildişi zemin, derin gece laciverti mürekkep, prestijli bronz-amber vurgu.
 * Hukuk bürosu ve editoryal AI asistanı için yüksek kontrastlı özel palet.
 *
 * Axes:
 *   paper=light (warm ivory H85) · display=classical-serif · accent=warm-bronze (H55)
 */

import type { ThemeConfig } from '../types';

export const vantageTheme: ThemeConfig = {
  id: 'vantage',
  className: 'theme-vantage',
  displayName: 'Vantage — Editoryal Hukuk Teması',
  description: 'Sıcak fildişi zemin, derin gece laciverti metin ve prestijli bronz vurgu.',
  genre: 'editorial',
  paperBand: 'light',

  colors: {
    paper:         'oklch(97.5% 0.006 85)',       // sıcak fildişi
    paper2:        'oklch(94.5% 0.009 82)',       // ikincil yüzey
    ink:           'oklch(19% 0.025 255)',        // derin gece laciverti
    ink2:          'oklch(35% 0.020 255)',        // gövde metni
    muted:         'oklch(52% 0.014 250)',        // yardımcı metin
    accent:        'oklch(52% 0.14 55)',          // prestijli bronz-amber
    accentDeep:    'oklch(42% 0.15 55)',          // hover state
    accent2:       'oklch(48% 0.11 160)',         // ikincil derin zümrüt
    glow:          'oklch(52% 0.14 55 / 0.20)',   // yumuşak bronz halo
    paperEmit:     'oklch(52% 0.14 55 / 0.04)',   // hafif sıcak yıkama
    rule:          'oklch(19% 0.025 255 / 0.12)', // ince kenarlık
    rule2:         'oklch(19% 0.025 255 / 0.06)', // çok hafif çizgi
    ruleBlueprint: 'oklch(19% 0.025 255 / 0.05)',
    focusRing:     'oklch(52% 0.14 55)',
  },

  typography: {
    fontDisplay: "'Instrument Serif', 'Playfair Display', ui-serif, Georgia, serif",
    fontBody:    "'Geist', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    fontMono:    "'JetBrains Mono', 'Fira Mono', ui-monospace, 'Courier New', monospace",
  },

  radius: {
    sm:   '4px',
    md:   '6px',
    lg:   '10px',
    xl:   '14px',
    pill: '9999px',
  },

  motion: {
    durFast:   '150ms',
    durBase:   '220ms',
    durSlow:   '400ms',
    durReveal: '320ms',
    easeSoft:  'cubic-bezier(0.25, 0.46, 0.45, 0.94)',
    easeOut:   'cubic-bezier(0.16, 1, 0.3, 1)',
    easeInOut: 'cubic-bezier(0.65, 0, 0.35, 1)',
    enabled:   true,
  },

  shadows: {
    card:  '0 18px 44px -24px oklch(19% 0.025 255 / 0.12)',
    hover: '0 24px 54px -20px oklch(19% 0.025 255 / 0.18)',
  },
};
