---
name: palcalc — Paldeck Nocturne Atlas
description: Midnight-indigo Palworld 1:N breeding lineage and common-bridge calculator design system with zero-DevTools engine telemetry.
colors:
  surface-canvas: "#0b101c"
  surface-rail: "#111829"
  surface-panel: "#162033"
  surface-raised: "#1d2940"
  surface-bridge: "#232333"
  surface-input: "#0d1422"
  ink-primary: "#f1f5f9"
  ink-secondary: "#b4c2d6"
  ink-muted: "#8496b0"
  ink-inverse: "#090e1a"
  border-subtle: "#222f47"
  border-default: "#314261"
  border-strong: "#4a6085"
  border-focus: "#38bdf8"
  accent-bridge: "#f59e0b"
  accent-bridge-hover: "#fbbf24"
  accent-bridge-active: "#d97706"
  accent-bridge-tint: "#2a2010"
  accent-signal: "#38bdf8"
  accent-signal-hover: "#7dd3fc"
  accent-signal-tint: "#102a3e"
  status-ok: "#10b981"
  status-running: "#38bdf8"
  status-warn: "#f59e0b"
  status-error: "#f43f5e"
  el-neutral: "#cbd5e1"
  el-fire: "#fb923c"
  el-water: "#38bdf8"
  el-grass: "#4ade80"
  el-electric: "#facc15"
  el-ice: "#67e8f9"
  el-ground: "#d99b52"
  el-dark: "#c084fc"
  el-dragon: "#a78bfa"
typography:
  display:
    fontFamily: "Noto Sans KR, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Noto Sans KR, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.35
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Noto Sans KR, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 700
    lineHeight: 1.4
  body:
    fontFamily: "Noto Sans KR, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Noto Sans KR, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.4
  mono-data:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.4
    fontFeature: "tnum"
rounded:
  xs: "4px"
  sm: "6px"
  md: "10px"
  lg: "12px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  2xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.accent-bridge}"
    textColor: "{colors.ink-inverse}"
    typography: "{typography.title}"
    rounded: "{rounded.sm}"
    padding: "0 16px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.accent-bridge-hover}"
    textColor: "{colors.ink-inverse}"
  button-secondary:
    backgroundColor: "{colors.surface-panel}"
    textColor: "{colors.ink-primary}"
    typography: "{typography.title}"
    rounded: "{rounded.sm}"
    padding: "0 16px"
    height: "40px"
  input-search:
    backgroundColor: "{colors.surface-input}"
    textColor: "{colors.ink-primary}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "0 32px 0 36px"
    height: "36px"
  pal-token-row:
    backgroundColor: "{colors.surface-canvas}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.sm}"
    padding: "6px 8px"
  lineage-bridge-node:
    backgroundColor: "{colors.surface-bridge}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.md}"
    padding: "10px"
    width: "196px"
---

# Design System: palcalc — Paldeck Nocturne Atlas

## Overview

**Creative North Star: "Paldeck Nocturne Atlas"**

`palcalc` is a solo-player Operate tool built for dual-monitor Palworld breeding sessions. The interface draws from creature-dex field guides and nocturnal lineage charts: deep midnight-indigo surfaces keep eye strain low alongside the game window, while high-contrast typography, 9 authored elemental emblems, and a single amber beacon color surface common intermediate bridge Pals (`M`) immediately inside complex 1:N breeding graphs.

Rather than decorating every list row with heavy boxes or hiding runtime behavior in browser DevTools, the system pairs borderless icon-first compact lists (`PalAvatar` + `PalToken` row density + `AccordionSection`) with an always-visible `DiagnosticBar` that streams engine phase, elapsed milliseconds, dataset provenance, unreachable target reasons, and recovery actions directly in the UI.

**Key Characteristics:**

- Midnight-indigo tonal surface hierarchy (`#0B101C` canvas, `#111829` rail, `#162033` panel, `#1D2940` raised hover, `#232333` bridge highlight).
- Strict accent discipline reserving Pal-Sphere Amber (`#F59E0B`) for primary CTA, Steiner common-bridge hubs, and saved-step KPIs.
- Icon-first borderless compact rows paired with collapsible accordion headers for dense target and partner lists.
- Always-on zero-DevTools observability via live status lamps, phase progression, unreachable diagnosis, and explicit synthetic/real dataset labeling.

## Colors

The palette anchors on cool midnight-indigo neutrals with two functional accents (Pal-Sphere Amber for optimization savings and actions, Pal-Cyan for active selection and focus) plus 4 semantic telemetry states and 9 Palworld element hues.

### Primary

- **Pal-Sphere Amber** (`#F59E0B`): Primary recalculation CTA, Steiner common-bridge node 2px border and savings badge, active Pareto tab underline, and saved-step KPI highlights.

### Secondary

- **Pal-Cyan Signal** (`#38BDF8`): Active selection borders, origin Pal slot framing, selected DAG edge tags, active filter chips, segmented control active state, and `:focus-visible` outlines.

### Tertiary

- **Semantic Telemetry Trio** (`#10B981` Ready, `#F59E0B` Partial/Warn, `#F43F5E` Error/Unreachable): Used strictly in `DiagnosticBar`, `StatusLamp`, unreachable target rows, and worker error recovery panels.
- **Palworld 9-Element Spectrum** (`neutral`, `fire`, `water`, `grass`, `electric`, `ice`, `ground`, `dark`, `dragon`): Paired foreground, deep tinted fill, and muted border tokens for `ElementBadge` and `PalAvatar` fallbacks.

### Neutral

- **Nocturne Canvas** (`#0B101C`): Base page ground and DAG dot-matrix backdrop.
- **Paldeck Rail** (`#111829`): Top `DiagnosticBar` and 336px left input rail.
- **Panel Slate** (`#162033`): Data tables, partner panels, and expanded diagnostic drawers.
- **Raised Slate** (`#1D2940`): Hover states and active navigation chips.
- **Bridge Slate** (`#232333`): Warm amber-tinted surface reserved for Steiner common-bridge nodes.
- **Input Abyss** (`#0D1422`): Search fields, segmented control wells, and standalone Pal slots.
- **Ink Ramp** (`#F1F5F9` primary, `#B4C2D6` secondary, `#8496B0` muted, `#090E1A` inverse on amber): Maintained at 4.5:1 or higher contrast across dark surfaces.

### Named Rules

**The Bridge Amber Reserve Rule.** Pal-Sphere Amber (`#F59E0B`) occupies at most 10% of the viewport and is restricted to the primary CTA, active tab indicator, Steiner common-bridge nodes, and step-savings metrics.

**The Borderless List Rhythm Rule.** Dense target lists and 2-column partner grids omit resting item borders and rely on `PalAvatar` alignment, typography weight, and subtle hover surface shifts (`#1D2940`) to prevent visual noise.

## Typography

**Display & Body Font:** Self-hosted `Noto Sans KR` (`400`, `500`, `700`) via `@fontsource/noto-sans-kr` with `system-ui, -apple-system, sans-serif` fallback.
**Data / Telemetry Mono Font:** Self-hosted `JetBrains Mono` (`500`, `600`) via `@fontsource/jetbrains-mono` with `ui-monospace, monospace` fallback.

**Character:** A disciplined Operate type stack where `Noto Sans KR` handles all Korean and Latin headings, controls, and copy, while `JetBrains Mono` with `tabular-nums` aligns dex numbers (`#111`), `CombiRank` values, depth steps, and `ms` latency metrics cleanly across rows.

### Hierarchy

- **Display** (`700`, `1.25rem` / `20px`, `1.3` line-height, `-0.02em`): Catalog page title and major view headers.
- **Headline** (`700`, `1.125rem` / `18px`, `1.35` line-height, `-0.02em`): Workspace active plan `<h1>` heading.
- **Title** (`700`, `0.8125rem` to `0.875rem` / `13px` to `14px`, `1.4` line-height): Panel headings, accordion titles, Pal names, and buttons.
- **Body** (`400`, `0.875rem` / `14px`, `1.5` line-height, `65-75ch` max prose measure): Descriptions, error explanations, and recovery guidance.
- **Label & Telemetry** (`500` to `600`, `0.75rem` / `12px`, `1.4` line-height): Form labels, secondary Pal metadata, diagnostic hints, and table headers (`11px` absolute floor for compact monospace badges only).

### Named Rules

**The Tabular Telemetry Rule.** Monospace typography is used exclusively for data and measurements (dex numbers, `CombiRank`, depth counts, `ms` timings, error codes) with `font-variant-numeric: tabular-nums`, never as decorative prose styling.

## Layout

- **Desktop Shell (`>= 1024px`)**: Fixed-height `52px` top `DiagnosticBar` above a 2-column grid (`336px` left control rail + fluid right Pareto workspace).
- **Workspace Rhythm**: Pareto mode `Tabs` and KPI chips sit above the centered `920px` interactive SVG DAG stage (`.dag-grid-bg`), followed by a `1.15fr / 0.85fr` lower split for Common-Bridge Hub Ranking (`DataTable`) and Selected Edge Partner Candidates (2-column compact `PalToken` grid).
- **Mobile & Tablet (`< 1024px`)**: The left rail collapses into a compact summary bar with a toggle button and keeps the primary amber CTA visible so the workspace occupies over 50% of the `390x844` first viewport. Below `768px`, the `920px` horizontal SVG DAG switches to a vertical lineage stepper with zero horizontal clipping.
- **Spacing Scale**: `4px` (`xs`), `8px` (`sm`), `12px` (`md`), `16px` (`lg`), `20px` (`xl`), `24px` (`2xl`).

## Elevation & Depth

Surfaces are flat by default and establish hierarchy through tonal indigo steps and `1px` crisp structural borders (`#222F47` subtle, `#314261` default, `#4A6085` strong). Resting cards never use drop shadows or zero-offset colored halos.

### Shadow Vocabulary

- **Overlay Elevation** (`box-shadow: 0 12px 28px rgba(3, 7, 18, 0.55)`): Reserved strictly for floating overlays or popovers without competing borders.

### Named Rules

**The Flat-By-Default Rule.** Resting panels use tonal background steps and a single `1px` border (or `2px` solid amber for Steiner common-bridge nodes). Zero-offset colored glow rings and border-plus-shadow ghost cards are prohibited.

## Shapes

- **Compact Controls & Badges**: Crisp `4px` (`xs`) for telemetry lamps, element badges, and edge pills; `6px` (`sm`) for buttons, inputs, segmented controls, and Pal rows.
- **Nodes & Structural Containers**: `10px` (`md`) for `LineageNode` cards; `12px` (`lg`) for workspace panels and DAG containers.
- **Filter Chips**: Full pill (`9999px`) reserved strictly for toggleable/removable filter chips.
- **Avatars**: Frameless portrait sprite slot (`PalAvatar`) when `iconUrl` is available, falling back to a clean circular elemental emblem with a secondary-element indicator dot for dual-type Pals.

## Components

### Buttons

Tactile, flat high-contrast actions with `150ms` color transitions and built-in `loading` spinner preserving layout width.

- **Shape:** `6px` radius (`sm`), height `32px` (`sm`) or `40px` (`md`).
- **Primary:** `#F59E0B` fill, `#090E1A` bold ink, hover `#FBBF24`, active `#D97706`.
- **Secondary / Ghost / Danger:** `#162033` bordered slate, transparent ghost, and `#2D0D19` rose-tinted error retry button.

### PalAvatar & PalToken

Core creature-dex identity unit built for both standalone slots (`density="card"`) and dense borderless lists (`density="row"`).

- **Avatar:** `24px` (`sm`), `32px` (`md`), `40px` (`lg`) frameless sprite slot with automatic `ElementIcon` fallback on missing or failed image load.
- **Variants:** `origin` (cyan border), `bridge` (`2px` amber border on `#232333`), `target` and `partner` (borderless matte row with hover `#1D2940`), `unreachable` (rose background `#2D0D19` and `#881337` border).

### AccordionSection

Collapsible section header featuring a left chevron, bold Korean title, quiet monospace count (`3/4`), and optional right quick action (`초기화`, `복원`) with zero eyebrows above the title.

### DiagnosticBar

Always-visible `52px` top telemetry bar housing brand navigation, live `StatusLamp` pills (`ok`, `running`, `warn`, `error`), linear progress bar during worker execution, and an expandable 3-column inline diagnostic drawer (phase pipeline, unreachable target diagnosis with recovery hints, runtime error card with retry action).

### LineageNode & LineageEdgeButton

Interactive DAG primitives rendered on the `.dag-grid-bg` dot-matrix field. `LineageNode` distinguishes `origin`, `bridge` (amber `2px` border + savings badge), `intermediate`, and `target`. `LineageEdgeButton` marks solid normal-formula transitions (cyan) vs dashed special combinations (amber) and opens partner candidates on click.

### Inputs, SegmentedControl, Tabs & DataTable

- **SearchInput:** `#0D1422` field, leading `SearchIcon`, clear button, accessible `error` alert and `hint` copy.
- **SegmentedControl:** `radiogroup` depth-slack selector (`최단 +0` / `여유 +1` / `여유 +2`) with `#38BDF8` active segment.
- **Tabs:** Wrapping-safe Pareto switcher with `2px` `#F59E0B` active bottom underline and tabular count badges.
- **DataTable:** Sticky header, right-aligned `tabular-nums` columns, amber highlight on top bridge row, plus built-in `TableSkeleton`, empty-state guidance, and error retry states.

## Do's and Don'ts

### Do:

- **Do** keep Pal-Sphere Amber (`#F59E0B`) under 10% of the screen for primary CTA, common-bridge hubs, and step-savings metrics.
- **Do** surface engine phase, elapsed `ms`, dataset provenance (explicitly marking synthetic fixtures), unreachable reasons, and worker errors in `DiagnosticBar` without requiring DevTools.
- **Do** use `PalAvatar` with `density="row"` borderless compact rows and `AccordionSection` for target and partner lists.
- **Do** theme browser surfaces (`::selection`, `caret-color`, dark scrollbars, `:focus-visible` cyan ring) and honor `prefers-reduced-motion`.

### Don't:

- **Don't** place kickers or eyebrows above headings (`ORIGIN A`, `DEPTH 0` micro-labels above titles are banned).
- **Don't** use one-sided colored border stripes (`border-left: 4px solid ...`) on rounded boxes; express elements through `PalAvatar` and `ElementBadge`.
- **Don't** apply zero-offset colored glow halos (`box-shadow: 0 0 0 4px ...`), gradient text, unicode emoji icons, or nested bordered cards.
- **Don't** render functional UI copy below `11px` or body/hint prose below `12px`.
