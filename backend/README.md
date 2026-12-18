# Trading Pattern Performance Tracker — Backend

Modern, layered backend built with **Node.js, Express, PostgreSQL, Drizzle ORM, and Google Drive API v3**.

---

## 📁 Architecture & Folder Structure

```
backend/
├── package.json               # Dependencies & scripts
├── drizzle.config.js          # Drizzle ORM PostgreSQL configuration
├── .env.example               # Environment variables template
├── server.js                  # Express server entry point & DB connection check
└── src/
    ├── config/
    │   ├── db.js              # PostgreSQL pool & Drizzle ORM instance
    │   ├── env.js             # Environment variables loader
    │   └── googleDrive.js     # Google OAuth2 client & Drive v3 client
    ├── db/
    │   └── schema/            # Drizzle relational schemas
    │       ├── users.js       # User accounts
    │       ├── patterns.js    # Strategy & Pattern definitions (PAT-01)
    │       └── trades.js      # Closed trades with numeric precision (TRD-01)
    ├── controllers/           # HTTP Request & Response handlers
    │   ├── authController.js  # Google OAuth initiation & callback
    │   ├── patternController.js
    │   ├── tradeController.js
    │   └── driveController.js # Upload, list & stream chart images
    ├── services/              # Core business logic
    │   ├── patternService.js  # Pattern CRUD, archiving & deletion guards
    │   ├── tradeService.js    # Trade logging with auto P&L and R calculations
    │   └── googleDriveService.js # Google Drive v3 file operations
    ├── routes/                # Express API routes
    │   ├── authRoutes.js
    │   ├── patternRoutes.js
    │   ├── tradeRoutes.js
    │   ├── driveRoutes.js
    │   └── index.js           # Aggregated master router (/api/v1)
    ├── middlewares/
    │   ├── errorHandler.js    # Global error handler
    │   ├── validate.js        # Zod schema validation
    │   └── upload.js          # Multer memory storage
    └── utils/
        ├── decimalMath.js     # High-precision financial calculations
        └── naming.js          # Option A format: {date}_{timeframe}.png
```

---

## 🚀 Setup & Installation

### 1. Install Dependencies
```bash
cd backend
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```

Update your `.env` with your PostgreSQL database connection:
```env
DATABASE_URL=postgresql://username:password@localhost:5432/trading_tracker
```
*(You can also use a free cloud PostgreSQL connection string from **Supabase** or **Neon**).*

### 3. Push Database Schema to PostgreSQL
```bash
npm run db:push
```

### 4. Run Development Server
```bash
npm run dev
```
The server will start on `http://localhost:5000`.

---

## ☁️ Google Drive Free Integration (Option A)

Chart images are named following **Option A**: `{YYYY-MM-DD}_{timeframe}.png` (e.g. `2026-10-30_1h.png`).

To connect your Google Drive:
1. Open [Google Cloud Console](https://console.cloud.google.com/) (100% Free).
2. Create a project and enable **Google Drive API**.
3. Under **Credentials**, create an **OAuth 2.0 Client ID** (Web application):
   - Authorized redirect URI: `http://localhost:5000/api/v1/auth/google/callback`
4. Copy the Client ID & Secret into your `.env` file.
5. Create a folder in your Google Drive (e.g. `Trading_Charts`) and paste its ID into `GOOGLE_DRIVE_FOLDER_ID`.

