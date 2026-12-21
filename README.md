# Shop Loyalty Points Platform

A full-stack multi-shop loyalty points web application built from [Shop loyalty points platform.pdf](./Shop%20loyalty%20points%20platform.pdf) using **Next.js (App Router)**, **Supabase (PostgreSQL + RLS)**, **local SQLite fallback**, **`html5-qrcode`**, and **MSG91 SMS OTP**.

## Features Implemented

- **4 Role-Separated Portals**
  - **Customer (`/customer`)**: Mobile OTP sign-up/login with India DPDP consent, personal random-ID QR code (never embeds mobile number), separate point wallets per shop, progress toward rewards, transaction history, and redemption OTP approval.
  - **Cashier (`/cashier`)**: Automatically locked to their assigned shop, live camera QR scanning via `html5-qrcode`, mobile-number lookup fallback (for customers without a phone), bill entry with idempotency keys (safe on double-taps/slow internet), unique bill enforcement per shop, and OTP-verified reward redemption.
  - **Shop Owner (`/owner`)**: Strictly scoped to their own shop — analytics KPIs, earning rate (`₹/point`) & expiry period rules, multi-reward catalog management, cashier account creation/deactivation, append-only bill cancellation, audit logs, and CSV export.
  - **Platform Admin (`/admin`)**: Global analytics, shop onboarding (with initial reward & optional owner account), shop activation/pausing, cross-shop transaction & audit log filtering, bill cancellation, manual points expiry sweep, CSV export, and pre-launch compliance checklist.

## Quick Start (Works Immediately Locally)

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. By default (when Supabase/MSG91 keys are not set), the app runs with a persistent local SQLite database (`.data/loyalty.db`) pre-seeded with 5 shops and Dev OTP mode enabled so you can test every flow end-to-end immediately.

### Pre-Seeded Demo Accounts (Local Mode)

| Role | Login | Credentials |
| :--- | :--- | :--- |
| **Customer (Asha)** | Mobile OTP | `9000000001` (OTP shown on screen in dev mode) |
| **Customer (Ravi)** | Mobile OTP | `9000000002` |
| **Chai Corner Cashier** | Staff Login | `cashier.chai@loyalty.local` / `password123` |
| **Fresh Mart Cashier** | Staff Login | `cashier.fresh@loyalty.local` / `password123` |
| **Chai Corner Owner** | Staff Login | `owner.chai@loyalty.local` / `password123` |
| **Fresh Mart Owner** | Staff Login | `owner.fresh@loyalty.local` / `password123` |
| **Platform Admin** | Staff Login | `admin@loyalty.local` / `password123` |

## Production Setup (Supabase + MSG91 + Vercel)

1. **Create a Supabase project** and run the SQL migration and seed files in the Supabase SQL Editor:
   - [`supabase/migrations/001_initial_schema.sql`](./supabase/migrations/001_initial_schema.sql) — Creates tables, partial unique bill index, append-only delete guard trigger, atomic `FOR UPDATE` RPC functions (`earn_points_rpc`, `redeem_points_rpc`, `cancel_bill_rpc`), and Row-Level Security policies.
   - [`supabase/seed.sql`](./supabase/seed.sql) — Seeds the 5 initial shops and rewards.
2. **Configure environment variables** (copy `.env.example` to `.env.local` or set in Vercel):
   - `SESSION_SECRET` — Strong 32+ character random secret.
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   - `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID`, `MSG91_SENDER_ID`
   - Set `NEXT_PUBLIC_DEV_OTP_MODE=false` in production so OTP codes are delivered exclusively via SMS.
3. **Deploy to Vercel**: Connect the repository to Vercel and deploy (`npm run build`).
4. **Enable Backups & Restore Drill**: Enable automated daily backups (or PITR) in Supabase and perform a test restore to a staging project before pilot launch.

## Automated Acceptance Tests

Run all automated tests (covering all 6 acceptance tests from the specification plus expiry, phone-less lookup, and CSV sanitization):

```bash
npm test
npm run typecheck
npm run build
```
