# Pockitry — Design System & Visual Identity

> **Personality:** Modern, friendly, trustworthy  
> **Aesthetic Direction:** Calm Fintech — clean editorial hierarchy, generous breathing room, crisp tabular numbers, and a refined Emerald & Warm Slate palette.

---

## 1. Color Palette (Premium Fintech Tokens)

Pockitry uses a **Deep Emerald** primary brand color paired with **Warm Slate** neutrals and **Warm Amber** accents. Emerald communicates financial growth, calm, and trust; warm neutrals prevent the UI from feeling sterile.

### Light Mode (Default)
| Token | Hex | Usage |
| :--- | :--- | :--- |
| `--bg-canvas` | `#F6F8F7` | Main app background (soft warm alabaster) |
| `--bg-surface` | `#FFFFFF` | Cards, bottom sheets, list containers |
| `--bg-surface-muted` | `#EEF2F1` | Input backgrounds, segmented control tracks, chips |
| `--text-primary` | `#0F172A` | Headings, primary amounts, key labels |
| `--text-secondary` | `#475569` | Subtitles, metadata, secondary labels |
| `--text-muted` | `#94A3B8` | Placeholders, disabled text, timestamps |
| `--border-subtle` | `#E2E8F0` | Hairline card borders & dividers |
| `--brand-primary` | `#0F766E` | Primary CTA buttons, active tab, hero accents (Deep Teal-Emerald) |
| `--brand-primary-hover` | `#0D9488` | Hover/pressed state for primary actions |
| `--brand-soft` | `#CCFBF1` | Soft tinted badges & active pill backgrounds |
| `--accent-gold` | `#D97706` | Savings goals, premium highlights, streaks |

### Dark Mode (Obsidian Slate)
| Token | Hex | Usage |
| :--- | :--- | :--- |
| `--bg-canvas` | `#090D16` | Main app background (deep obsidian) |
| `--bg-surface` | `#111827` | Cards, bottom sheets, navigation bar |
| `--bg-surface-muted` | `#1E293B` | Input fields, chips, subtle hover states |
| `--text-primary` | `#F8FAFC` | Headings, primary amounts |
| `--text-secondary` | `#94A3B8` | Subtitles, secondary labels |
| `--text-muted` | `#64748B` | Placeholders, timestamps |
| `--border-subtle` | `#1E293B` | Subtle card borders & dividers |
| `--brand-primary` | `#14B8A6` | Primary CTA buttons, active states (Luminous Teal) |
| `--brand-primary-hover` | `#2DD4BF` | Hover/pressed state |
| `--brand-soft` | `#134E4A` | Soft tinted badges |
| `--accent-gold` | `#F59E0B` | Savings goals, highlights |

### Semantic Status Colors
| Meaning | Light Hex | Dark Hex | Usage |
| :--- | :--- | :--- | :--- |
| **Income / Positive** | `#059669` | `#34D399` | Income amounts, under-budget indicators |
| **Expense / Negative** | `#E11D48` | `#FB7185` | Expense amounts, over-budget alerts |
| **Warning** | `#D97706` | `#FBBF24` | Approaching budget limit (75%–99%) |
| **Info** | `#0284C7` | `#38BDF8` | Neutral tips, backup notices |

### Category Accent Palette
1. **Food & Dining:** `#F97316` (Warm Orange)
2. **Transport:** `#0284C7` (Sky Blue)
3. **Housing & Bills:** `#7C3AED` (Royal Violet)
4. **Shopping:** `#EC4899` (Rose Pink)
5. **Health & Wellness:** `#10B981` (Emerald)
6. **Entertainment:** `#EAB308` (Amber Yellow)
7. **Education & Work:** `#6366F1` (Indigo)
8. **Savings & Goals:** `#0F766E` (Brand Teal)

---

## 2. Typography

### Font Families
- **Display & Headings:** `'Plus Jakarta Sans', system-ui, -apple-system, sans-serif`  
  *Friendly geometric proportions with modern authority.*
- **Body & UI:** `'Inter', system-ui, -apple-system, sans-serif`  
  *High legibility at small mobile sizes.*
- **Financial Figures:** `font-variant-numeric: tabular-nums;` applied to all currency values, percentages, and dates so numbers align cleanly in lists and charts.

### Type Scale
| Role | Size / Line Height | Weight | Tracking |
| :--- | :--- | :--- | :--- |
| **Hero Balance** | `32px / 38px` | `700` (Bold) | `-0.025em` |
| **Page Title (H1)** | `24px / 30px` | `700` (Bold) | `-0.02em` |
| **Section Title (H2)** | `18px / 24px` | `600` (SemiBold) | `-0.01em` |
| **Card Title (H3)** | `15px / 20px` | `600` (SemiBold) | `0em` |
| **Body** | `14px / 20px` | `400` / `500` | `0em` |
| **Caption / Meta** | `12px / 16px` | `500` (Medium) | `0.01em` |
| **Amount Row** | `15px / 20px` | `600` (SemiBold) | `tabular-nums` |

---

## 3. Layout, Spacing & Elevation

### Mobile-First Viewport
- **Mobile:** `100%` width, `100dvh` height, respecting `env(safe-area-inset-top)` and `env(safe-area-inset-bottom)`.
- **Desktop / Tablet Webview:** Centered app container (`max-width: 430px`, `min-height: 100dvh` or framed `844px` height on large screens) with subtle border/shadow so it always preserves the mobile app experience.
- **Horizontal Padding:** `16px` (`px-4`) standard screen gutter.
- **Card Padding:** `16px` (`p-4`) standard, `20px` (`p-5`) for hero balance card.

### Border Radius
- **Hero / Major Cards:** `24px` (`rounded-3xl`)
- **Standard Cards / Sheets:** `16px` (`rounded-2xl`)
- **Buttons & Inputs:** `12px` (`rounded-xl`)
- **Category Icons / Chips:** `12px` (`rounded-xl`) or `9999px` (`rounded-full`)

### Elevation & Shadows (Light Mode)
- **Card Shadow:** `0 2px 10px -2px rgba(15, 23, 42, 0.05), 0 1px 3px 0 rgba(15, 23, 42, 0.03)`
- **Floating Action Button (FAB):** `0 10px 25px -5px rgba(15, 118, 110, 0.35)`
- **Bottom Nav Bar:** `backdrop-filter: blur(16px)` with `1px solid var(--border-subtle)` top border.

---

## 4. Interaction, Motion & Accessibility

- **Touch Targets:** Minimum `44px × 44px` for every interactive button, tab, and row action.
- **Tap Feedback:** Subtle scale (`active:scale-[0.98]`) and `150ms cubic-bezier(0.2, 0.8, 0.2, 1)` transitions.
- **Icons:** Consistent `lucide-react` stroke icons (`1.75px` stroke width), never raw emojis for core UI controls.
- **Contrast:** All text/background combinations meet WCAG 2.1 AA (`>= 4.5:1` for body text, `>= 3:1` for large text/icons).
- **Reduced Motion:** Respect `@media (prefers-reduced-motion: reduce)` by disabling non-essential transitions.
