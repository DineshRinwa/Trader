# Trading Pattern Performance Tracker — Frontend

Built with **React + JavaScript + Vite + Tailwind CSS**, featuring an advanced, feature-sliced and modular enterprise architecture designed for maximum code reusability.

---

## 📁 Architecture & Folder Structure

```
frontend/
├── index.html                  # HTML entry point
├── vite.config.js              # Vite configuration with @/ path alias
├── jsconfig.json               # IDE autocomplete & path resolution
├── tailwind.config.js          # Custom theme tokens (profit, loss, card, etc.)
├── postcss.config.js           # PostCSS Tailwind processing
├── package.json                # Project dependencies
└── src/
    ├── assets/                 # Static media (icons, SVGs, charts)
    │
    ├── components/             # Reusable shared UI primitives (Zero business logic)
    │   ├── ui/                 # Atomic design system: Button, Input, Card, Badge, Modal, Select
    │   ├── feedback/           # Spinner, EmptyState, AlertBanner
    │   └── layout/             # Navbar, PageContainer, AppLayout
    │
    ├── features/               # Domain-driven modular features (High cohesion)
    │   ├── dashboard/          # KpiOverview, PatternFilterBar
    │   ├── patterns/           # PatternFormModal, PatternListView
    │   ├── trades/             # TradeFormModal, TradeTable
    │   ├── calendar/           # CalendarView (Monthly P&L grid)
    │   ├── analytics/          # AnalyticsView (Recharts ComposedChart: Bar + Curve)
    │   └── risk/               # RiskProfileView (Expectancy, Drawdown, Streaks)
    │
    ├── hooks/                  # Generic reusable custom React hooks
    │   ├── useDisclosure.js    # Boolean toggle state (modals, popovers)
    │   ├── useLocalStorage.js  # Reactive local storage persistence
    │   └── useDebounce.js      # Filter / search debounce utility
    │
    ├── context/                # Shared application contexts
    │   └── FilterContext.jsx   # Global filter state driving KPIs, calendar & charts
    │
    ├── services/               # API abstraction layer
    │   ├── apiClient.js        # Generic client with mock storage fallback
    │   ├── patternService.js   # Pattern CRUD & archival operations
    │   └── tradeService.js     # Trade logging & automated calculation pipeline
    │
    ├── utils/                  # Pure utility functions (zero UI dependencies)
    │   ├── cn.js               # clsx + twMerge class merger
    │   ├── formatters.js       # Currency (+/-), Percent, R-Multiple, Date formatting
    │   ├── calculations.js     # Net P&L, Win Rate, Expectancy, Profit Factor (Decimal.js)
    │   └── storage.js          # Safe localStorage serialization
    │
    ├── constants/              # Immutable configs and domain dictionaries
    │   ├── routes.js           # Application route paths
    │   ├── patterns.js         # Pattern categories, bias, timeframes
    │   ├── timeframes.js       # 1M, 3M, 6M, 1Y lookback periods
    │   └── trade.js            # Direction and mistake tags
    │
    ├── styles/                 # Global styles and Tailwind base imports
    │   └── index.css
    ├── App.jsx                 # Application root & view orchestrator
    └── main.jsx                # DOM mounting entry
```

---

## 🔄 High Code Reuse Patterns Implemented

1. **Atomic UI Component Layer (`@/components/ui`)**:
   - `Button`, `Input`, `Select`, `Card`, `Badge`, and `Modal` accept variants, sizes, and states. Every feature imports from here instead of rewriting buttons, inputs, and modals.
2. **Formula & Calculation Engine (`@/utils/calculations.js`)**:
   - Centralized financial math powered by `Decimal.js` to ensure zero-mismatch calculations across Dashboard KPI cards, Day pages, Calendar cells, and Risk Profiles (`PL-01`, `PL-02`).
3. **Formatters (`@/utils/formatters.js`)**:
   - Unified currency with strict signs (`+` / `-`), R-multiples, and date formatters matching accessibility standard `PL-09`.
4. **Context-Driven State (`@/context/FilterContext.jsx`)**:
   - Multi-widget coordination: Selecting any pattern or timeframe updates KPI cards, Calendar grid, and Analytics simultaneously (`DSH-02`).
5. **Services Layer (`@/services`)**:
   - Decoupled API calls; easily switches from localStorage to real REST / PostgreSQL endpoints without modifying UI components.

---

## 🚀 Running the Project

```bash
cd frontend
npm run dev
```

Server starts on `http://localhost:3000`.

