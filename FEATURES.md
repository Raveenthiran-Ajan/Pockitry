# Pockitry - Complete Feature Specification

> **App Name:** Pockitry  
> **Tagline:** *Track Smart. Spend Better.*  
> **Version:** `1.0.2`  
> **Storage:** 100% On-Device (IndexedDB via Dexie v3 + localStorage, Zero Login, Zero Cloud)  
> **Default Currency:** LKR (`Rs.`) - configurable in Settings  

---

## 1. Dashboard (Home)
- [x] Display total available balance (syncs with Goals & optional Assets; Loans kept separate)
- [x] Display total income, total expenses, monthly savings, and savings rate
- [x] Show `Added to Goals` and `In Investments` summary rows on hero card
- [x] Show recent transactions
- [x] Monthly income vs. expense chart (6M bar/area)
- [x] Expense category breakdown
- [x] Quick actions to add **Expense** or **Income** (opens locked slide-up bottom sheet)
- [x] Floating `+` button on Home and Ledger only (with Expense/Income lock on Ledger sub-tabs)

## 2. Income & Expense Management
- [x] Add, edit, and delete income & expenses via true slide-up bottom sheet
- [x] Select category, enter amount, pick date, and add optional description
- [x] Create, edit, and delete custom categories with icons and colors

## 3. Plan Tab (`Budgets | Goals | Assets | Loans`)
Smooth 4-way sliding segmented tabs with a sticky floating `+` button that adapts to the active section.

### Monthly Budgets
- [x] Set monthly overall budget and category-wise budgets
- [x] Track spending against budgets, remaining balance, and usage percentage
- [x] Configurable warning threshold and exceeded alerts

### Savings Goals
- [x] Create, edit, and delete savings goals with target amount & optional deadline
- [x] Add or withdraw money against Available Balance
- [x] Display completion percentage and progress bar

### Assets / Investments (`Shares | Gold | Land | FD | Other`)
- [x] Asset type chip picker with color-coded badges and adaptive unit labels
- [x] Buy details (unit value, quantity, auto-calculated/editable invested amount, buy date)
- [x] Optional Sale details (value, quantity, auto-calculated/editable sold amount, sale date)
- [x] Automatic **Profit / Loss** and **Return %** calculation (supports Holding, Partial Sale, Full Sale)
- [x] Portfolio summary (`Total Invested`, `Total Sold`, `Realized Profit / Loss`, `Return %`)
- [x] Filter pills (`All | Holding | Sold`)
- [x] Optional **Sync Assets with Balance** toggle in Settings (never distorts monthly Income/Expense charts)

### Loans & Debts (`Borrowed | Lent`)
- [x] Track money **Borrowed** (`You Owe`) and **Lent** (`Owed to You`)
- [x] Record repayments with quick **`+ Record Payment`** bottom sheet (capped at remaining balance)
- [x] Progress bars, `Settled` badge, optional due date, and notes
- [x] Kept separate from Available Balance so debt never inflates spending money
- [x] Upcoming (<=7 days) and overdue due-date reminders

## 4. Transaction History (Ledger)
- [x] Display all transactions with sliding `All | Expense | Income` tabs
- [x] Filter by category and date range
- [x] Search transactions and sort by newest / oldest
- [x] View, edit, and delete transaction details

## 5. Reports, Insights & Exports
- [x] Sticky period switcher (`Daily | Weekly | Monthly | Yearly | Custom`)
- [x] Period summary, category-wise spending donut, monthly trend chart, and savings summary
- [x] **Export CSV** & **Export PDF** for the exact selected period/range (shows selected range at top of exported report)
- [x] PDF & CSV exports include **Budgets**, **Savings Goals**, **Assets / Investments** (with asset type), and **Loans & Debts**
- [x] Neutral export buttons that turn green on tap and auto-clear feedback after 3.2s

## 6. Notifications & Reminders
- [x] Budget limit warnings & budget exceeded alerts
- [x] Savings goal progress reminders
- [x] Loan due-date reminders (<=7 days or overdue)
- [x] Completed period financial summaries (weekly / monthly / yearly)
- [x] **Outside-app notifications:** Android `AlarmManager` daily background receiver (`BOOT_COMPLETED` aware) and PWA Service Worker notifications
- [x] **Enable & Test Outside-App Alert** button in Settings

## 7. Backup & Data Management
- [x] 100% on-device storage (Dexie v3: `transactions`, `categories`, `budgets`, `goals`, `investments`, `loans`)
- [x] Simplified 3-button **Backup & Data** section (`Backup Data`, `Restore Data`, `Clear All Data`)
- [x] Green **`Backed Up!`** confirmation state & filename banner
- [x] Animated uploading/restoring progress bar (`0% -> 100%`) + **`Data Restored`** system notification
- [x] Clear all local data with confirmation

## 8. Settings
- [x] Select default currency (`LKR` default + 27 searchable currencies) & toggle currency symbol
- [x] Appearance switcher (`Light | Dark | System`) with smooth sliding pill
- [x] Date format (`DD/MM/YYYY`, `MM/DD/YYYY`, `YYYY-MM-DD`, `MMM D, YYYY`)
- [x] **Plan & Categories:** budget warning threshold, **Sync Assets with Balance** toggle, Manage Categories
- [x] Notification preference toggles (including `Loan due-date reminders`)
- [x] User Guide & FAQs bottom sheet and version info (`v1.0.2`)
