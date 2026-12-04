# Pockitry — Technical Architecture

> **Architecture Goal:** Fast, 100% offline-capable, zero-login mobile web app (PWA) that stores all financial data locally on the user's device and can be installed directly or packaged as a native mobile app.

---

## 1. Tech Stack

| Layer | Choice | Why |
| :--- | :--- | :--- |
| **UI Framework** | **React 19 + TypeScript** | Type-safe component architecture, strict data modeling for currency/dates |
| **Build Tool** | **Vite** | Instant HMR, fast production bundles, seamless PWA plugin integration |
| **Styling** | **Tailwind CSS v4** | Utility-first styling mapped directly to `DESIGN.md` CSS custom properties |
| **Local Database** | **Dexie.js (IndexedDB)** | Structured, fast, offline-only on-device database with reactive queries (`useLiveQuery`) |
| **Preferences** | **localStorage** | Lightweight synchronous read for theme (`light`/`dark`), currency, and onboarding flags |
| **Icons** | **Lucide React** | Crisp, lightweight, tree-shakeable SVG icons |
| **PWA / App Install** | **vite-plugin-pwa** | Generates Web App Manifest + Workbox Service Worker for offline use & "Add to Home Screen" |
| **Native Packaging (Optional)** | **Capacitor (future step)** | Wraps the exact same `dist/` build into Android (`.apk`/`.aab`) and iOS (`.ipa`) |

---

## 2. Privacy & Storage Architecture (No Login, No Cloud)

```
┌───────────────────────────────────────────────────────────┐
│                    User's Phone / Browser                 │
│                                                           │
│  ┌─────────────────┐      ┌────────────────────────────┐  │
│  │   React UI      │◄────►│  Dexie.js (IndexedDB)      │  │
│  │  (Mobile Shell) │      │  - transactions            │  │
│  └────────┬────────┘      │  - categories              │  │
│           │               │  - budgets                 │  │
│           │               │  - goals                   │  │
│           ▼               └────────────────────────────┘  │
│  ┌─────────────────┐      ┌────────────────────────────┐  │
│  │  localStorage   │      │  Local Backup (.json/.csv) │  │
│  │  - theme        │      │  Export / Import by user   │  │
│  │  - currency     │      └────────────────────────────┘  │
│  └─────────────────┘                                      │
│                                                           │
│  Service Worker (Workbox) -> Caches app shell offline     │
└───────────────────────────────────────────────────────────┘
         ▲
         │  ZERO network calls for user data.
         │  NO authentication, NO backend, NO analytics SDKs.
```

### Persistence Safeguards
1. Request persistent storage via `navigator.storage.persist()` when supported so the browser doesn't evict IndexedDB data under storage pressure.
2. Provide manual **JSON Backup Export & Import** so users can back up to their phone's Files app / iCloud Drive / Google Drive on their own terms.

---

## 3. Data Schema (IndexedDB via Dexie.js)

### `transactions`
```ts
export interface Transaction {
  id?: number;
  type: 'expense' | 'income';
  amount: number;         // Stored in minor/decimal units (e.g. 12.50)
  categoryId: string;     // References Category.id
  note: string;           // Merchant or description
  date: string;           // ISO date string (YYYY-MM-DD)
  createdAt: number;      // Unix timestamp (ms)
}
```

### `categories`
```ts
export interface Category {
  id: string;             // e.g. 'food', 'transport', 'salary'
  name: string;
  type: 'expense' | 'income';
  icon: string;           // Lucide icon key
  color: string;          // Hex color token
  isDefault: boolean;
}
```

### `budgets`
```ts
export interface Budget {
  id?: number;
  categoryId: string;     // 'overall' or Category.id
  limit: number;          // Monthly limit amount
  month: string;          // 'YYYY-MM'
}
```

### `goals`
```ts
export interface SavingsGoal {
  id?: number;
  name: string;
  targetAmount: number;
  currentAmount: number;
  color: string;
  deadline?: string;      // Optional ISO date
  createdAt: number;
}
```

---

## 4. Folder Structure

```text
Pockitry/
├── public/
│   ├── icons/                  # PWA app icons (192x192, 512x512, maskable)
│   └── favicon.svg
├── src/
│   ├── app/
│   │   ├── App.tsx             # Root shell, theme provider, tab router
│   │   └── MobileShell.tsx     # Centered mobile frame on desktop + bottom nav
│   ├── db/
│   │   ├── database.ts         # Dexie instance & schema
│   │   ├── seed.ts             # Default categories seeded on first launch
│   │   └── backup.ts           # JSON export/import & CSV export utilities
│   ├── features/
│   │   ├── dashboard/          # Home tab (Hero balance, quick stats, recent)
│   │   ├── transactions/       # Ledger list, search/filter, Add/Edit sheet
│   │   ├── budgets/            # Category budgets & savings goals
│   │   ├── insights/           # Charts & spending breakdown
│   │   └── settings/           # Currency, theme, categories, backup/restore
│   ├── components/
│   │   └── ui/                 # Reusable primitives (Card, Button, Sheet, Badge)
│   ├── hooks/                  # useCurrency, useTheme, useMonthFilter
│   ├── utils/                  # formatCurrency, date helpers
│   ├── index.css               # Tailwind v4 + DESIGN.md CSS tokens & fonts
│   └── main.tsx                # Entry point + storage persistence request
├── PLAN.md
├── DESIGN.md
├── ARCHITECTURE.md
└── README.md
```

---

## 5. WebView & Downloadable App Strategy

1. **PWA (Immediate):**
   - `vite-plugin-pwa` registers a Service Worker with `autoUpdate` and full offline asset caching.
   - `manifest.webmanifest` defines `display: "standalone"`, `orientation: "portrait"`, theme colors, and app icons so users on Android Chrome or iOS Safari can tap **"Install App" / "Add to Home Screen"**.
2. **Native Mobile Packaging (Next Step with Capacitor):**
   - Because Pockitry has no backend dependencies and uses a mobile-first viewport, adding `@capacitor/core`, `@capacitor/android`, and `@capacitor/ios` later will package `dist/` directly into an installable APK/IPA with zero UI rewrites.
