# OreLedger — Wendish Global Limited tin shed ERP

Private ERP for the ED's tin shed (Wendish Global Limited): truckloads (lots), mineral separation,
separation fees per tonne, company buy-outs of separated minerals or raw ore, the ED's own ore
purchases, stock, sales, invoices with PDF download, and investors tied to specific lots.

The repo is called OreLedger; the app shows "Wendish Global" (`name` in `config/app.ts`).
The business name printed on invoices is set separately, on the Settings page.

The full plan and build phases are in [`docs/PLAN.md`](docs/PLAN.md).

## Stack

Next.js 16 (App Router, TypeScript) · Tailwind CSS 4 · Supabase (Postgres, Auth, Storage) · Vercel

## First-time setup

### 1. Install

```bash
npm install
```

### 2. Create the Supabase project

1. Go to [supabase.com](https://supabase.com) and create a new project.
2. Open **SQL Editor**, paste the whole of
   `supabase/migrations/20261203000000_initial_schema.sql` and run it.
3. Go to **Authentication → Sign In / Providers** and turn **off** "Allow new users to sign up".
   Only people you create can sign in.

### 3. Create the ED's login and give it access

1. **Authentication → Users → Add user**: enter the email and a strong password, and tick
   "Auto confirm user".
2. In **SQL Editor**, run this with the same email:

```sql
insert into app_users (user_id, full_name, role)
select id, 'ED', 'owner' from auth.users where email = 'ed@example.com';
```

A login that is **not** in `app_users` can sign in but sees no data at all.
Repeat this for your own admin login, with role `'admin'`.

### 4. Environment variables

```bash
cp .env.example .env.local
```

Fill in both values from **Project Settings → API** (the project URL and the publishable key;
older projects call it the "anon" key). Never commit `.env.local`.

### 5. Run it

```bash
npm run dev
```

Open http://localhost:3000. The dashboard has a setup checklist that turns green as each step
is done.

## Deploying to Vercel

1. In Vercel, choose **Add New → Project** and import `Swizel-Tech/OreLedger`.
2. Under **Environment Variables**, add `NEXT_PUBLIC_SUPABASE_URL` and
   `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
3. Deploy. From then on, every push to `main` updates the live site, and every other branch
   gets its own preview link.
4. In Supabase, go to **Authentication → URL Configuration** and set the **Site URL** to the
   Vercel address.

If you change an environment variable later, redeploy, because `NEXT_PUBLIC_` values are
baked in at build time.

## Database files

Run every file in `supabase/migrations/` once, in name order, in the Supabase SQL editor:

1. `20261203000000_initial_schema.sql`: tables, rules and views
2. `20261204000000_data_api_grants.sql`: lets the signed-in app reach the tables
3. `20261204120000_times_and_targets.sql`: arrival times and the monthly target
4. `20261204150000_phase2_money.sql`: invoices, payments, purchases and sales

## Email alerts (optional)

Alerts are sent through [Resend](https://resend.com). Without it the app works normally and
alerts show only in the bell.

1. Create a Resend account and an API key.
2. In Vercel, add `RESEND_API_KEY` under Settings → Environment Variables, then redeploy.
3. In the app, open Settings and enter the address alerts should go to.
4. To send to anyone other than the Resend account's own email, verify a domain in Resend and
   set `ALERT_FROM_EMAIL`, for example `Wendish ERP <alerts@yourdomain.com>`.

`NEXT_PUBLIC_SITE_URL` (optional) sets the address used in email links and link previews. On
Vercel the production address is used automatically.

## How the code is organised

```
app/
  (app)/          signed-in pages: dashboard, lots, stock, invoices, investors, settings…
  login/          sign-in page
  auth/signout/   sign-out endpoint
components/       shared UI (app shell, theme toggle, page header)
config/app.ts     app name, owner label, sidebar menu
lib/supabase/     Supabase clients for the browser and the server
proxy.ts          runs before every page: refreshes the session, sends signed-out visitors to /login
supabase/migrations/  database schema (tables, rules, views)
docs/PLAN.md      plan, decisions and build phases
```

## Data rules (enforced by the database)

- **Nothing is deleted.** Records are voided with a reason. The API has no delete permission.
- **Every change is logged** in `audit_log`, with who made it and when.
- **Only users in `app_users`** can read or write anything (row-level security).
- **Prices are stored on each transaction**, so later price changes never alter past records.
- **Separation fee is calculated, not typed:** rate per tonne × net tonnes, zero on raw buy-outs and the ED's own ore, or when waived.
- **Buy-out payouts are net of the separation fee** (`lot_settlement_summary` view).
- **Automatic numbering:** `LOT-2026-0001`, `PUR-…`, `SAL-…`, `INV-…` (invoices), `INVST-…` (investments).

## Changing the database

Add a new file in `supabase/migrations/` named `YYYYMMDDHHMMSS_what_it_does.sql`, then run it
in the SQL editor. Never edit a migration that has already been run.
