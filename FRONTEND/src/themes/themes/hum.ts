/**
 * Hallmark · Hum — Playful Vibrant
 * 
 * Cream paper, multi-accent (pear-yellow + sky-cyan + coral-red).
 * Plus Jakarta Sans, rounded surfaces, lifting shadows.
 * 
 * Axes:
 *   paper=light (warm cream ~95°) · display=rounded-sans · accent=multi
 * 
 * Spec: .agents/skills/hallmark/references/themes/hum.md
 */

import type { ThemeConfig } from '../types';

export const humTheme: ThemeConfig = {
  id: 'hum',
  className: 'theme-hum',
  displayName: 'Hum — Canlı ve Oyunsu',
  description: 'Sıcak ve canlı tema. Krem zemin, çoklu vurgu renkleri, yuvarlatılmış yüzeyler.',
  genre: 'playful',
  paperBand: 'light',

  colors: {
    paper:       'oklch(98% 0.008 90)',     // güneşli sıcak krem
    paper2:      'oklch(94.5% 0.014 90)',   // canlı krem yüzey
    ink:         'oklch(19% 0.016 250)',    // derin koyu mürekkep
    ink2:        'oklch(34% 0.014 250)',
    muted:       'oklch(52% 0.012 250)',
    accent:      'oklch(54% 0.22 245)',     // canlı elektrik mavi (yüksek kontrast CTA)
    accentDeep:  'oklch(44% 0.23 245)',     // koyu elektrik mavi hover
    accent2:     'oklch(64% 0.21 28)',      // canlı mercan-turuncu (ikincil vurgu)
    glow:        'oklch(54% 0.22 245 / 0.24)',
    paperEmit:   'oklch(54% 0.22 245 / 0.06)',
    rule:        'oklch(19% 0.016 250 / 0.12)',
    rule2:       'oklch(19% 0.016 250 / 0.06)',
    ruleBlueprint: 'oklch(54% 0.22 245 / 0.06)',
    focusRing:   'oklch(54% 0.22 245)',
  },

  typography: {
    fontDisplay: "'Plus Jakarta Sans', 'Open Runde', 'Geist', ui-sans-serif, system-ui, sans-serif",
    fontBody:    "'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
    fontMono:    "'JetBrains Mono', 'Fira Mono', ui-monospace, monospace",
  },

  radius: {
    sm:   '8px',
    md:   '12px',
    lg:   '20px',    // generous radii — Hum signature
    xl:   '28px',
    pill: '9999px',
  },

  motion: {
    durFast:   '130ms',
    durBase:   '220ms',
    durSlow:   '380ms',
    durReveal: '300ms',
    easeSoft:  'cubic-bezier(0.25, 0.46, 0.45, 0.94)',
    easeOut:   'cubic-bezier(0.16, 1, 0.3, 1)',
    easeInOut: 'cubic-bezier(0.65, 0, 0.35, 1)',
    enabled:   true,
  },

  shadows: {
    card:  '0 4px 24px -4px oklch(20% 0.012 250 / 0.10)', // soft lifting shadow
    hover: '0 8px 32px -4px oklch(20% 0.012 250 / 0.14)',
  },
};
