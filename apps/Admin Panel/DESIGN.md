# Canonical Design Document

Use `DESIGN.md` as the canonical design system specification for this Admin Panel style.

The document includes:
- foundation tokens
- component and interaction rules
- SaaS adaptation guidance
- implementation and QA checklists

If you need to apply this style to a new dashboard, start from `DESIGN.md`.
---
name: Admin Panel SaaS Design Language
version: 1.0
source_app: Admin Panel
style_intent: "Premium operational dashboard: dark-nav and light-workspace with restrained gold emphasis."
---

# Design.md

This document captures the Admin Panel visual system and interaction model so it can be reused across any SaaS dashboard (finance, CRM, HR, ops, support, analytics).

## 1) Design Principles

1. **Operational clarity first**  
   Surfaces prioritize scanability, status legibility, and quick action over decoration.
2. **Premium but restrained**  
   Navy provides structural authority; gold is reserved for key attention and primary actions.
3. **Action in context**  
   Tables, drawers, and modals minimize route churn and keep users in their current workflow.
4. **Consistent interaction grammar**  
   Focus, hover, disabled, loading, and destructive states behave the same across modules.

## 2) Foundation Tokens

### 2.1 Color roles

#### Brand
- `navy-900` `#102a43` to `navy-950` `#0a1929`: structure, dark chrome, strong text.
- `gold-500` `#eab308` and custom accent `#fdc425`: primary emphasis and prestige accent.

#### Surface stack
- App background: `#f7f9fb`
- Card/container surfaces: `#ffffff`
- Soft elevated surfaces: `surface.low #eff4ff`, `surface.container #e5eeff`

#### Semantic
- Success: emerald family
- Error: red family
- Warning: amber family
- Info/system: blue or slate family
- Secondary categorization: violet family

#### Border and outlines
- Default borders: `slate-100`/`slate-200`
- Hover border raise: `slate-300`
- Muted outline token: `outline-muted #d3c5ac`

### 2.2 Typography roles

- **Primary body font:** Inter
- **Display/headings font:** Sora (`font-display`)
- **Hierarchy pattern:**
  - Hero title: 24-28px, bold, display
  - Page title: 24-30px, semibold/bold, display
  - Section title: 14-16px, semibold
  - Body: 14px default
  - Meta/micro labels: 10-12px uppercase with wide tracking

### 2.3 Spacing and sizing

- Base rhythm follows Tailwind 4px/8px increments.
- App shell constants:
  - Sidebar width: `280px`
  - Topbar height: `72px`
  - Main content padding: `32px` (`p-8`)
- Typical card paddings:
  - Compact: `p-4`
  - Standard: `p-5`
  - Hero/section: `p-6` to `p-7`

### 2.4 Radius and shape

- Inputs/buttons: `rounded-lg`
- Cards/dropdowns: `rounded-xl`
- Hero containers/modals: `rounded-2xl`
- Chips/avatars/status pills: `rounded-full`

### 2.5 Elevation

- `shadow-card`: default elevated surface
- `shadow-card-hover`: interactive hover lift
- `shadow-modal`: overlays, flyouts, dialogs, drawers

### 2.6 Motion

- Duration: mostly `100ms` to `300ms`
- Property scope: `transition-colors`, `transition-shadow`, `transition-all`
- Functional animation only:
  - `animate-spin` for loading
  - `animate-pulse` for skeleton loading
  - Slide/fade transitions for drawers and overlays

## 3) Layout System

## App shell anatomy

- Persistent dark sidebar for IA + section switching.
- Sticky white topbar for global search, notifications, and profile menu.
- Scrollable content rail with max width guard (`max-w-[1400px]`) and centered alignment.

## Responsive behavior

- Desktop: fixed sidebar + topbar, content scrolls independently.
- Mobile: sidebar becomes overlay drawer with scrim.
- Data-heavy controls maintain horizontal scroll instead of wrapping into unreadable stacks.

## Navigation and IA model

- Sidebar groups: Overview, Operations, People, Commerce, Growth, Insights, System.
- Gold left rail and icon-color emphasis identify active route.
- Topbar search acts as cross-module jump (members, courts, bookings, payments).

## 4) Component Patterns

## Primitive specs

### Button
- Variants: `primary`, `secondary`, `ghost`, `danger`, `outline`, `gold`
- Sizes: `sm`, `md`, `lg`
- Primary/gold = gold background + navy text
- Disabled state always reduces opacity and pointer affordance

### Input/Select/Textarea
- White field, `slate-200` border
- Gold-tinted focus ring and border shift
- Error = red border + light red background
- Optional icons and password visibility controls

### Badge
- Pill badges with semantic background/text pairs
- Domain-level status badge wrappers map business statuses to visual semantics

### Card
- White, soft border, `shadow-card`, `rounded-xl`
- Optional hover-lift behavior and accent bars for emphasized cards

## Composite patterns

### Page Header
- Two modes:
  - standard title/subtitle/actions
  - elevated hero card with gradient accent bar and optional icon tile

### Search and Filter Bar
- Left: inline search
- Middle: filter chips/dropdowns with active count
- Right: contextual controls (date pickers, actions)
- Includes clear-all semantics for active filters

### Data Table
- Uppercase small header labels
- Sort affordances on sortable columns
- Hover row state, optional row click
- Built-in empty and loading skeleton states

### Modal and Drawer
- Both lock body scroll on open
- Modal for create/edit flows; drawer for read-detail and quick actions
- Shared hierarchy: title, subtitle, content body, optional footer actions

### Empty State
- Icon + concise message + optional action CTA

## 5) Interaction and UX Rules

1. **Read first, then act**  
   KPI strips and status chips appear before dense data controls.
2. **Filter before form**  
   List pages provide search and filters above tables, then deep edit via modal/drawer.
3. **Feedback always visible**  
   Status badges, inline validation, loading indicators, and toast confirmations are standard.
4. **Destructive intent is explicit**  
   Cancel/delete actions use red variants and confirm dialogs.
5. **Gold is scarce**  
   Reserve gold for primary CTA, key highlights, and active prestige accents only.

## 6) Page Template Recipes

## Template A: Executive dashboard

- Hero summary card (greeting/time/context)
- KPI stat-card grid
- Charts row (trend + distribution/utilization)
- Bottom row (recent activity table + alerts/upcoming)

## Template A-prime: Compact executive dashboard

- Single-row toolbar (greeting, period selector, primary actions)
- Quick links bar to key modules and report shortcuts
- Primary KPI row (4 metrics); secondary metrics behind collapsible "More metrics"
- Charts row at reduced height (~180px)
- Bottom row: recent activity table + tabbed alerts/upcoming card

Reference: `src/pages/dashboard/DashboardPage.tsx`, `src/components/ui/QuickLinksBar.tsx`

## Template D: Reports module

- Slim page header with breadcrumb trail on detail pages
- Sticky horizontal sub-nav (`ReportsSubNav`) across all `/reports/*` routes
- Sticky toolbar: date presets (hub) or filter chips + chart/table toggle (detail)
- Collapsible advanced filters with session persistence
- KPI strip (compact) + single chart slot (tabbed when multiple views)

Reference: `src/components/reports/ReportsPageShell.tsx`, `src/pages/reports/ReportsHubPage.tsx`

## Template B: Data management module

- Hero/page header with module context and CTA
- Stats strip (optional)
- Search/filter bar
- Data table
- Row detail in drawer, edit/create in modal, destructive confirmation dialog

## Template C: Settings/configuration

- Hero header with save/discard actions
- 2-column section cards
- Each section has icon, subtitle, grouped controls
- Sticky/final action area mirrors top actions

## 7) SaaS Adaptation Layer

## What stays fixed

- Shell structure (sidebar + topbar + content container)
- Interaction grammar (states, overlays, confirmation behavior)
- Token role model (brand, surface, semantic, elevation tiers)
- Component taxonomy (primitives and composites)

## What can be themed

- Brand hue pair (replace navy/gold with another anchor pair)
- Iconography metaphors by domain
- Module naming and IA group labels
- Chart palette ordering while preserving contrast ratios

## Mapping guide

- Keep role names stable (`brand.primary`, `surface.base`, `state.success`) and remap only values.
- Do not bind business meaning directly to a raw color token; always map through semantic roles.

## Anti-patterns

- Overusing gold as secondary text/accent everywhere
- Introducing multiple card shadow styles beyond defined tiers
- Mixing unrelated radius scales in the same workflow
- Replacing drawers/modals with full-route edits for every minor action

## 8) Implementation Checklist

## Adoption checklist

- [ ] Define token map for color, type, spacing, radius, elevation, motion.
- [ ] Implement primitive components with required variants and states.
- [ ] Implement page shell and navigation behavior.
- [ ] Standardize list modules to search/filter/table + drawer/modal pattern.
- [ ] Add semantic status mapping utility for domain entities.
- [ ] Enforce focus, disabled, loading, and destructive styles consistently.

## QA checklist

- [ ] Active navigation and current context are always obvious.
- [ ] Primary CTA is visually singular on each panel.
- [ ] Form validation is visible without ambiguity.
- [ ] Empty/loading/error states exist for all key views.
- [ ] Responsive behavior preserves action usability on mobile/tablet.
- [ ] Typography hierarchy is consistent with display/body roles.

## 9) Validation Against Current Admin Panel

This specification is verified against representative implementations:

- **Shell and IA:** `src/components/layout/AppShell.tsx`, `src/components/layout/Sidebar.tsx`, `src/components/layout/Topbar.tsx`
- **Foundations and states:** `tailwind.config.js`, `src/index.css`, `src/utils/statusColors.ts`
- **Primitive system:** `src/components/ui/Button.tsx`, `src/components/ui/Input.tsx`, `src/components/ui/Card.tsx`, `src/components/ui/Badge.tsx`
- **Composite patterns:** `src/components/ui/SearchAndFilterBar.tsx`, `src/components/ui/DataTable.tsx`, `src/components/ui/Modal.tsx`, `src/components/ui/Drawer.tsx`
- **Template A / A-prime (dashboard):** `src/pages/dashboard/DashboardPage.tsx`
- **Template D (reports):** `src/components/reports/ReportsPageShell.tsx`, `src/pages/reports/`
- **Template B (data management):** `src/pages/bookings/BookingsPage.tsx`, `src/pages/payments/PaymentsPage.tsx`
- **Template C (settings):** `src/pages/settings/SettingsPage.tsx`