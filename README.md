# Digital Money Lending & Payment Tracking System (LedgerFlow)

A modern, full-stack digital ledger application built to replace manual money-lending and repayment registers with dynamic balance tracking, immutable transaction logs, individual customer ledgers, and exportable reports.

## Tech Stack

- **Frontend:** React.js (Vite), Tailwind CSS, Lucide React, Axios, React Router, SheetJS (`xlsx`)
- **Backend:** Node.js, Express.js, JWT Authentication, Bcryptjs
- **Database:** MongoDB, Mongoose

## Project Structure

```text
Ledger/
├── backend/
│   ├── config/          # MongoDB connection & default admin seeder
│   ├── controllers/     # Auth, Customer, Transaction, Dashboard & Report logic
│   ├── middleware/      # JWT auth protection & centralized error handling
│   ├── models/          # Mongoose schemas (Admin, Customer, Counter, Transaction)
│   ├── routes/          # Express REST API routes
│   ├── tests/           # Integration & concurrency test suite
│   ├── utils/           # Currency helpers & per-customer concurrency mutex
│   ├── app.js           # Express app setup
│   └── server.js        # Server entry point
└── frontend/
    └── src/
        ├── assets/      # INR currency & date formatters
        ├── components/  # Reusable modals, cards, badges, forms, alerts
        ├── hooks/       # Auth & Toast context hooks
        ├── layouts/     # Responsive admin sidebar & header layout
        ├── pages/       # Dashboard, Customers, Ledger, Lending, Repayment, History, Reports
        └── services/    # Axios API client & service wrappers
```

## Setup & Running Locally

### 1. Start MongoDB

Ensure MongoDB is running locally on `mongodb://127.0.0.1:27017` (standalone or replica set).

### 2. Backend Setup

```bash
cd backend
cp .env.example .env   # Adjust secrets/MONGO_URI if needed
npm install
npm run dev            # Runs on http://localhost:5000
```

On first startup, the backend automatically seeds the initial administrator account from `.env`:
- **Email:** `admin@ledger.local`
- **Password:** `Admin@1234`

### 3. Frontend Setup

```bash
cd frontend
npm install
npm run dev            # Runs on http://localhost:5173 (proxies /api to :5000)
```

### 4. Run Backend Integration Tests

```bash
cd backend
npm test
```

## Key Business Rules Implemented

- **Dynamic Balance Formula:** `Outstanding Balance = Total Money Lent - Total Money Repaid` computed directly from immutable `Transaction` records.
- **Overpayment Prevention & Concurrency Safety:** Repayment amounts exceeding the customer's outstanding balance are rejected, and concurrent transactions for the same customer are serialized using an in-process mutex combined with MongoDB document write-locking / ACID transactions (when running on a replica set).
- **Chronological Customer Ledger:** Displays every lending and repayment entry with an accurate running balance column and date-range filtering with carried-forward opening balances.
- **Reports Export:** Download customer-wise outstanding balances and portfolio totals as CSV or Excel (`.xlsx`).
