---
name: "Talmo Trade — Dual-Mode Trading Journal Design System"
description: "A tactile, Swiss-inspired dual-mode (light & dark) design system for a crypto trading journal and Bybit portfolio analytics workspace, modeled on Talmo's warm stone canvas, floating pill navigation, and high-contrast focal cards."
---

## Overview

Talmo Trade pairs the calm, architectural precision of the Talmo workspace with the high-stakes clarity required for live crypto trading analytics. Instead of noisy neon-on-black terminal tropes, the interface uses a warm stone-gray canvas in light mode and a deep obsidian canvas in dark mode, framing crisp card surfaces, generous whitespace, and a single high-contrast focal card for the primary account metric.

The target audience is active discretionary and systematic crypto traders (Bybit) who review daily P&L, win rate, expectancy, calendar heatmaps, and live positions. The UI should feel composed, trustworthy, and effortless to scan at a glance.

## Colors

The palette balances neutral architectural surfaces with strict semantic trading hues. Light mode uses Talmo's signature warm stone background (`#E5E5E2`) with pure white cards (`#FFFFFF`) and an obsidian-ink primary accent (`#0A0A0A`). Dark mode uses deep charcoal-obsidian (`#0E0E10`) with elevated zinc surfaces (`#18181B`) and crisp off-white primary ink (`#F4F4F5`).

- **Profit / Long:** Emerald tones (`profit`, `profit-text`, `profit-container`) communicate realized gains, positive R-multiples, and long positions.
- **Loss / Short:** Coral-red tones (`loss`, `loss-text`, `loss-container`) communicate drawdowns, negative P&L days, and short positions.
- **Neutral Surfaces:** Mode-specific `light-*` and `dark-*` tokens ensure seamless switching via the top-bar theme toggle.

```yaml
colors:
  profit: "#10B981"
  profit-deep: "#047857"
  loss: "#EF4444"
  loss-deep: "#B91C1C"
  warning: "#D97706"
  light:
    primary: "#0A0A0A"
    on-primary: "#FFFFFF"
    primary-container: "#18181B"
    on-primary-container: "#A1A1AA"
    secondary: "#52524E"
    on-secondary: "#FFFFFF"
    secondary-container: "#E5E5E2"
    on-secondary-container: "#1C1C1A"
    background: "#E5E5E2"
    on-background: "#0A0A0A"
    surface: "#FFFFFF"
    on-surface: "#0A0A0A"
    surface-container-low: "#F7F7F5"
    surface-container: "#F2F2EE"
    surface-container-high: "#E8E8E4"
    on-surface-variant: "#5C5C58"
    outline: "#71716C"
    outline-variant: "#D6D6D0"
    profit-surface: "#ECFDF5"
    on-profit-surface: "#065F46"
    loss-surface: "#FEF2F2"
    on-loss-surface: "#991B1B"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
  dark:
    primary: "#F4F4F5"
    on-primary: "#0A0A0A"
    primary-container: "#27272A"
    on-primary-container: "#E4E4E7"
    secondary: "#A1A1AA"
    on-secondary: "#18181B"
    secondary-container: "#27272A"
    on-secondary-container: "#D4D4D8"
    background: "#0E0E10"
    on-background: "#F4F4F5"
    surface: "#18181B"
    on-surface: "#F4F4F5"
    surface-container-low: "#141416"
    surface-container: "#222226"
    surface-container-high: "#2C2C31"
    on-surface-variant: "#A1A1AA"
    outline: "#71717A"
    outline-variant: "#27272A"
    profit-surface: "#064E3B"
    on-profit-surface: "#A7F3D0"
    loss-surface: "#450A0A"
    on-loss-surface: "#FECACA"
    error: "#FFB4AB"
    on-error: "#690005"
```

## Typography

**Urbanist** serves as both the `headline` and `body` family, matching the Talmo reference's clean geometric warmth and crisp legibility. **JetBrains Mono** serves as the `mono` family for timestamps, trade counts, R-multiples, and live order prices, always paired with `tabular-nums`.

```yaml
typography:
  display-lg:
    fontFamily: "Urbanist"
    fontSize: 40px
    fontWeight: 700
    lineHeight: 46px
    letterSpacing: -0.025em
  display-lg-mobile:
    fontFamily: "Urbanist"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: "Urbanist"
    fontSize: 32px
    fontWeight: 600
    lineHeight: 38px
    letterSpacing: -0.02em
  headline-md:
    fontFamily: "Urbanist"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.015em
  title-lg:
    fontFamily: "Urbanist"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.01em
  title-md:
    fontFamily: "Urbanist"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 20px
  body-lg:
    fontFamily: "Urbanist"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 22px
  body-md:
    fontFamily: "Urbanist"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 19px
  label-lg:
    fontFamily: "Urbanist"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 18px
  label-md:
    fontFamily: "Urbanist"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
  label-sm:
    fontFamily: "Urbanist"
    fontSize: 11px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.03em
  mono-md:
    fontFamily: "JetBrains Mono"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
  mono-sm:
    fontFamily: "JetBrains Mono"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 15px
```

## Layout & Spacing

The application uses a **Fixed-Max-Width Grid** (`max-w-[1360px]`) centered on the canvas with generous outer breathing room (`page-margin: 24px` on desktop, `16px` on mobile). A floating pill top bar houses the brand mark, primary view switcher (`Dashboard`, `Calendar`, `Analytics`, `Risk Profile`), quick search, live Light/Dark theme toggle, and Bybit account status pill.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 32px
  page-margin: 24px
```

## Elevation & Depth

Hierarchy relies on **tonal surface contrast** and **whisper-quiet hairline borders** rather than heavy drop shadows. In light mode, pure white cards (`#FFFFFF`) lift cleanly off the warm stone canvas (`#E5E5E2`) with a subtle `1px` border (`outline-variant`) and soft ambient shadow (`0 1px 3px rgba(10, 10, 10, 0.04)`). The primary Net P&L KPI card uses an inverted obsidian surface (`#0A0A0A`) in light mode for immediate focal anchor, mirroring Talmo's lead project card. In dark mode, elevated zinc cards (`#18181B`) separate from `#0E0E10` via `1px` `dark-outline-variant` borders.

## Shapes

Generous, tactile pill and card radii define the Talmo aesthetic: `full` (`9999px`) for navigation bars, filter chips, status pills, and primary buttons; `xl` (`20px`) for top-level dashboard cards; and `md` (`12px`) for nested summary tiles and calendar cells.

```yaml
rounded:
  sm: 6px
  DEFAULT: 10px
  md: 12px
  lg: 16px
  xl: 20px
  full: 9999px
```

## Motion & Micro-interaction

Transitions are crisp and restrained (`150ms` ease-out for hover states, pill switches, and theme polarity changes). Nothing loops purely for decoration; live Bybit connection status uses a static emerald indicator paired with clear text.

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Direct, analytical, and composed. No hype or decorative buzzwords.
- **Capitalisation:** Sentence case for section descriptions and buttons; Title Case for navigation items and card headers (`Win Rate & Performance`, `Live Positions & Limit Orders`).
- **Numbers & Formatting:** All currency, percentages, R-multiples, and timestamps use `tabular-nums`. Always format positive currency with a single `+` (`+$5,476.84`, never `++$5,476.84`) and negative currency with `-` (`-$1,009.92`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
