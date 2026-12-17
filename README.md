<div align="center">
  <img src="public/favicon.svg" alt="MoneyFlow Logo" width="72" height="72" />
  <h1>MoneyFlow</h1>
  <p><strong>Your money, in balance.</strong></p>
  <p>
    A calm, modern personal finance application for tracking multi-currency wallets,
    transactions, monthly budgets, savings jars, subscriptions, and financial analytics.
  </p>
</div>

---

## ✨ Features

- **Dashboard & Overview:** Real-time balance summary, monthly cash flow, budget vs. actual progress, and savings jars overview.
- **Transactions & Transfers:** Record expenses, income, and wallet-to-wallet transfers across `UZS`, `USD`, and `EUR` with search, filtering, sorting, and date range selection.
- **Wallets:** Manage cash, bank cards, savings accounts, and other wallets with custom colors, icons, and initial balances.
- **Monthly Budgets:** Set per-category monthly spending limits and monitor progress in real time.
- **Savings Jars:** Create savings goals with target amounts, target dates, and deposit/withdraw tracking.
- **Subscriptions & Bills:** Track recurring payments (`weekly`, `monthly`, `quarterly`, `yearly`) and upcoming due dates.
- **Analytics & Insights:** Interactive charts powered by Recharts, category breakdowns, and CSV export.
- **Multi-Language & Theme:** Full support for **English**, **Oʻzbekcha (Uzbek)**, and **Русский (Russian)**, plus Dark & Light mode.
- **Polished UX:**
  - Custom theme-matched `Select`, `DatePicker`, `MonthPicker`, and comma-formatted `NumberInput` controls.
  - Sticky collapsible sidebar with **`Ctrl + B`** (`Cmd + B` on macOS) keyboard shortcut.
- **Authentication & AI:** Firebase Authentication and Google Gemini AI integration.

---

## 🛠 Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, Recharts |
| **Backend** | Node.js, Express, `tsx`, Zod |
| **Database** | PostgreSQL, Drizzle ORM (`drizzle-orm`, `drizzle-kit`, `pg`) |
| **Auth & AI** | Firebase Auth (`firebase`, `firebase-admin`), Google Gemini (`@google/genai`) |

---

## 📁 Project Structure

```text
├── public/
│   └── favicon.svg          # MoneyFlow SVG logo & favicon
├── src/
│   ├── components/
│   │   ├── FormControls.tsx # CustomSelect, FormattedNumberInput, CustomDatePicker, CustomMonthPicker
│   │   ├── Modals.tsx       # Transaction, Budget, Savings Goal, Wallet, Category & Subscription modals
│   │   ├── MoneyFlowLogo.tsx# Reusable SVG brand logo
│   │   ├── Sidebar.tsx      # Sticky navigation sidebar with Ctrl+B toggle
│   │   └── TopBar.tsx       # Top header bar & quick actions
│   ├── context/             # FinanceContext state management
│   ├── db/                  # Drizzle ORM schema, pool & repository
│   ├── pages/               # Dashboard, Transactions, Analytics, Budgets, Savings, Categories, Wallets, Subscriptions, Settings
│   ├── server/              # Express API app & tests
│   └── utils/               # Currency/date formatting, calculations & i18n (EN/UZ/RU)
├── server.ts                # Express + Vite dev/prod entry point
├── .env.example             # Environment variables template
└── package.json
```

---

## 🚀 Getting Started

### Prerequisites

- **Node.js** (v18+ recommended)
- **PostgreSQL** (required when persisting data to the database)

### 1. Clone the repository

```bash
git clone https://github.com/Shaxriyor1227/Money-Flow.git
cd Money-Flow
```

### 2. Install dependencies

```bash
npm install --legacy-peer-deps
```

### 3. Configure environment variables

Copy `.env.example` to `.env` and fill in your values:

```env
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
APP_URL="http://localhost:3000"
DEMO_DATA_ENABLED="false"
VITE_DEMO_DATA_ENABLED="false"

# Optional / Production PostgreSQL connection
SQL_HOST="localhost"
SQL_USER="postgres"
SQL_PASSWORD="your_password"
SQL_DB_NAME="moneyflow"
```

### 4. Run in development mode

```bash
npm run dev
```

The server will start at `http://localhost:3000`.

---

## 📜 Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Express + Vite development server (`tsx server.ts`) |
| `npm run build` | Build production frontend bundle into `dist/` |
| `npm start` | Start server (`tsx server.ts`; set `NODE_ENV=production` to serve `dist/`) |
| `npm run preview` | Preview Vite production build |
| `npm run lint` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run clean` | Remove `dist/` and `server.js` |

---

## ☁️ Production Deployment

1. **PostgreSQL Database:** Provision a Postgres instance (e.g., Neon, Supabase, Railway, or Render) and set `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, and `SQL_DB_NAME`. Push the schema with Drizzle Kit.
2. **Firebase:** Add your production domain to **Firebase Console → Authentication → Settings → Authorized domains** and configure `firebase-admin` credentials.
3. **Environment Variables:** Set `NODE_ENV=production`, `APP_URL`, `GEMINI_API_KEY`, and your `SQL_*` variables on your hosting provider.
4. **Build & Start:** Run `npm run build` and start the server with `NODE_ENV=production npm start`.
