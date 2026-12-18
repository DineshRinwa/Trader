# Nag Funds — Bybit Trading Journal & Analytics

Full-stack trading journal, performance analytics, setups & risk profiler, and Google Drive chart storage workspace for Bybit traders.

> **Note:** User authentication is not enabled yet (planned for a future release). Run this app locally or behind private access control.

## Tech Stack

- **Frontend:** React 18, Vite, Tailwind CSS, Recharts, Lucide Icons
- **Backend:** Node.js, Express, Drizzle ORM, PostgreSQL
- **Integrations:** Bybit API (positions, orders, closed PnL), Google Drive API v3 (private chart storage)

## Setup

### 1. Environment Variables

Copy `backend/.env.example` to `backend/.env` and fill in your credentials:

```bash
cp backend/.env.example backend/.env
```

Required variables:
- `DATABASE_URL` — PostgreSQL connection string
- `BYBIT_API_KEY`, `BYBIT_API_SECRET`, `BYBIT_ENV` (`demo` or `mainnet`)
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `GOOGLE_DRIVE_FOLDER_ID`
- `CLIENT_URL` — Frontend URL (default `http://localhost:3000`)

### 2. Install Dependencies & Push Database Schema

```bash
cd backend && npm install && npx drizzle-kit push
cd ../frontend && npm install
```

### 3. Run Locally

```bash
# Terminal 1 — Backend (port 5000)
cd backend && npm run dev

# Terminal 2 — Frontend (port 3000)
cd frontend && npm run dev
```

### 4. Production Frontend Build

```bash
npm --prefix frontend run build
```
