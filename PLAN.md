# Pockitry — Product Plan & Roadmap

> **Tagline:** *Track Smart. Spend Better.*  
> **Category:** Personal Finance & Budget Tracker  
> **Personality:** Modern, friendly, trustworthy  

---

## 1. Vision & Core Principles

**Pockitry** is a mobile-first, privacy-first personal finance and budget tracker designed to feel calm, effortless, and trustworthy. Unlike cloud-based finance apps that require accounts, bank logins, or subscriptions, Pockitry runs **100% locally on your device**:

- **Zero Login / Zero Account:** Open the app and start tracking immediately.
- **On-Device Storage Only:** All transactions, budgets, and preferences live in the phone's local storage (IndexedDB). No servers, no cloud sync, no tracking.
- **Installable App + Webview:** Built as a React Progressive Web App (PWA) with a native-feeling mobile shell, installable directly to iOS/Android home screens or desktop, and ready to wrap with Capacitor for App Store / Play Store distribution.
- **User-Controlled Backups:** One-tap local JSON backup export/restore and CSV export so users always own their data.

---

## 2. Target Experience (Mobile-First App View)

- **Mobile-only layout shell:** Full-screen native-like experience on mobile devices; centered `430px` mobile app frame on larger desktop viewports so webview previews match the phone experience.
- **Thumb-friendly navigation:** Fixed bottom navigation bar (4 core tabs + prominent `+` Quick Add action).
- **Speed of entry:** Logging an expense should take **under 5 seconds** (amount keypad -> category -> save).

---

## 3. Core Screens & Features

### Tab 1: Home (Dashboard)
- Greeting & current month selector
- **Net Balance / Safe-to-Spend Hero Card** (Income vs. Expenses vs. Remaining Budget)
- **Quick Add Expense / Income** floating action button
- **Budget Health Snapshot** (top 3 active category budgets with progress bars)
- **Recent Transactions** (last 5 entries with quick tap to edit/delete)

### Tab 2: Transactions (Ledger)
- Searchable, filterable list grouped by date (*Today, Yesterday, Earlier*)
- Filter by type (All / Expense / Income), category, or month
- Swipe or tap actions to edit/delete transactions
- Recurring expense/income tagging (optional)

### Tab 3: Budgets & Goals
- Monthly overall spending limit + per-category budgets (Food, Transport, Housing, Shopping, Health, etc.)
- Visual status indicators:
  - **On Track** (< 75% spent)
  - **Approaching Limit** (75%–99% spent)
  - **Over Budget** (100%+ spent)
- Savings Goals (e.g., *Emergency Fund*, *Vacation*) with target amount & progress

### Tab 4: Insights (Analytics)
- Monthly Cash Flow summary (Income vs. Expense bar comparison)
- Spending Breakdown by Category (donut/ring chart + ranked list)
- Daily/Weekly spending trend

### Settings & Data Vault (Accessible from Header)
- Currency selector (USD `$`, EUR `€`, GBP `£`, INR `₹`, etc.)
- Theme toggle (Light / Dark / System)
- Manage Categories (add custom categories & colors)
- **Local Backup & Restore:** Export `.json` backup, Import `.json` backup, Export `.csv` spreadsheet
- **Danger Zone:** Clear all local data (with confirmation)

---

## 4. Phased Delivery Plan

### Phase 1: Foundation & Environment (Current)
- [x] Define `PLAN.md`, `DESIGN.md`, `ARCHITECTURE.md`, `README.md`
- [ ] Initialize React + TypeScript + Vite + Tailwind CSS + Dexie.js + PWA setup
- [ ] Configure design tokens, fonts, light/dark theme, and mobile app shell

### Phase 2: Local Database & Core Ledger
- [ ] Set up IndexedDB schema with Dexie.js (`transactions`, `categories`, `budgets`, `goals`)
- [ ] Seed default categories with icons and colors
- [ ] Build Quick Add Transaction sheet (numpad-style fast input)
- [ ] Build Home Dashboard & Transactions list with search/filters

### Phase 3: Budgets, Insights & Polish
- [ ] Build Monthly Budgets & Savings Goals management
- [ ] Build Insights charts (category breakdown & monthly cash flow)
- [ ] Add micro-interactions, empty states, and haptic-style visual feedback

### Phase 4: PWA Installability & Data Portability
- [ ] Configure offline Service Worker & App Manifest icons/splash
- [ ] Implement JSON Backup/Restore & CSV Export
- [ ] Add optional Capacitor configuration for Android/iOS native builds
- [ ] Run accessibility, contrast, and mobile viewport audits
