# Cosmetics Shop Management System

A full-stack **Cosmetics Retail Shop POS, Inventory, Supplier & Accounting System** built with the **MERN Stack** and an **Offline-First Progressive Web App (PWA)** architecture.

---

## Features

- **Point of Sale (POS)**
  - Fast billing with USB/Bluetooth HID barcode scanner and camera barcode/QR scanning (`html5-qrcode`)
  - Split/multi-method payments, discounts, and thermal receipt printing
  - **Offline-First PWA**: IndexedDB local catalog cache & offline sales sync queue (`Dexie`) that automatically syncs when internet connectivity returns
- **Inventory & Barcode Management**
  - Product catalog with categories, variants/brands, cost & sale prices, low-stock alerts, and expiry tracking
  - Custom barcode generation (`JsBarcode`) and printable barcode labels
- **Returns & Refunds**
  - Invoice lookup, partial/full item returns, stock restocking, and ledger adjustments
- **Suppliers & Purchases**
  - Supplier directory, purchase stock-in entries, payable balances, and payment history
- **Accounts, Daily Shifts & Expenses**
  - Cash drawer & bank/wallet account ledgers (`Account` & `AccountTransaction`)
  - Cashier shift opening/closing reconciliation (`DailyShift`)
  - Shop operational expense tracking (`Expense`)
- **Reports & Analytics**
  - Sales, profit/margin, expense, inventory valuation, and shift summaries with PDF export (`jsPDF` + `jspdf-autotable`)
- **Role-Based Access Control (RBAC)**
  - JWT authentication with `admin` and `cashier`/staff roles and customizable shop settings

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend (`client/`)** | React 19, Vite 6, Tailwind CSS 4, Zustand, React Router 7, Dexie (IndexedDB), Vite PWA, Axios, JsBarcode, html5-qrcode, jsPDF |
| **Backend (`server/`)** | Node.js, Express 4, MongoDB & Mongoose 8, JWT (`jsonwebtoken`), `bcryptjs`, Helmet, CORS, Express Rate Limit |

---

## Project Structure

```text
Cosmetics-Shop-Management/
├── client/                 # React + Vite Offline-First PWA frontend
│   ├── public/             # Static assets & PWA icon
│   ├── src/
│   │   ├── api/            # Axios API client & interceptors
│   │   ├── components/     # Layout, ProtectedRoute, Receipt & Barcode modals
│   │   ├── hooks/          # Hardware HID barcode scanner hook
│   │   ├── offline/        # Dexie IndexedDB & background sync service
│   │   ├── pages/          # POS, Products, Sales, Returns, Suppliers, Accounts, Reports, etc.
│   │   ├── store/          # Zustand state stores (Auth, POS, Settings)
│   │   └── utils/          # Formatting & helper utilities
│   └── .env.example
├── server/                 # Node.js + Express REST API
│   ├── src/
│   │   ├── config/         # Environment & MongoDB connection setup
│   │   ├── controllers/    # Route handlers
│   │   ├── middleware/     # JWT auth, RBAC & centralized error handling
│   │   ├── models/         # Mongoose schemas
│   │   ├── routes/         # Express API routes (/api/*)
│   │   ├── services/       # Sales, returns & account ledger business logic
│   │   └── utils/          # Seed script & domain helpers
│   ├── tests/              # Automated backend tests (node --test)
│   └── .env.example
└── package.json            # Root convenience scripts
```

---

## Getting Started

### Prerequisites

- **Node.js** v18+ (v20+ recommended)
- **MongoDB** (local instance or MongoDB Atlas URI)

### 1. Install Dependencies

```bash
cd server && npm install
cd ../client && npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` in both `server/` and `client/`:

**`server/.env`**
```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/cosmetics_shop?retryWrites=true&w=majority
JWT_SECRET=replace_with_a_long_random_secret_key_at_least_32_chars
JWT_EXPIRES_IN=7d
CLIENT_ORIGIN=http://localhost:5173

SEED_ADMIN_NAME=Shop Owner
SEED_ADMIN_USERNAME=admin
SEED_ADMIN_PASSWORD=ChangeMe123!
SEED_ADMIN_PHONE=0300-0000000
```

**`client/.env`**
```env
VITE_API_URL=http://localhost:5000/api
```

### 3. Seed Initial Admin Account

From the project root:

```bash
npm run seed
```

### 4. Run in Development Mode

Open two terminals from the project root:

```bash
# Terminal 1 - Start Backend API (http://localhost:5000)
npm run dev:server

# Terminal 2 - Start Frontend PWA (http://localhost:5173)
npm run dev:client
```

---

## Scripts

### Root
- `npm run dev:server` — Start Express API with file watching
- `npm run dev:client` — Start Vite React dev server
- `npm run build:client` — Build production frontend bundle into `client/dist`
- `npm run seed` — Seed default shop settings, accounts, and initial admin user

### Server (`cd server`)
- `npm test` — Run backend test suite (`node --test`)
- `npm start` — Run server in production mode
