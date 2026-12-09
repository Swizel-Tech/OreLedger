# Wendish Global Limited — tin shed ERP (OreLedger) — plan and decisions

Private ERP for the ED's tin shed (mineral separation), run as **Wendish Global Limited**.
For the ED's personal use. Codebase / repo name: OreLedger.
Owner of the build: Engr. Tochukwu. Repo: `Swizel-Tech/OreLedger`. Hosting: Vercel. Database: Supabase.

## How the shed works

Every truckload becomes a **lot** (`LOT-2026-0001`). It is weighed in (gross, tare, net kg,
ore type, optional grade noted at intake) and then, unless sold raw, separated. Each mineral
that comes out is weighed, along with the tailings. There is **no testing after separation**.
For example, 700 kg of iron ore in might give 80 kg of tin, 70 kg of copper and 520 kg of tailings.

**Separation fee = rate per tonne × net tonnes put through separation.** The default rate is
set in Settings and can be changed or waived per lot.

A lot settles in one of four ways:

| Who brought it | Settlement | Money | Ore / outputs go to |
|---|---|---|---|
| Customer | **Separation fee** | Customer pays the separation fee | Customer collects the outputs |
| Customer | **Company buy-out** | Company pays per kg for the separated minerals, **minus the separation fee** | Company stock |
| Customer | **Raw buy-out** | Company pays per kg for the ore as delivered. No separation, no fee | Company stock (as the raw ore) |
| The ED (own purchase) | **Own** | Purchase cost recorded (price, supplier, site, transport). No fee | Company stock |

The ED can **resell** company stock (sales).

**Investors**: terms stay **flexible**: fixed return or profit share, paid weekly, monthly or at
maturity. Each investment is **tied to specific lots** and **every investment gets an invoice**.

**Invoices** are created in the app and downloaded as PDF: separation fee invoices, buy-out
settlement statements (minerals bought minus the fee), raw ore purchase statements, sales
invoices, investment invoices, investor statements and free-form invoices.

## Decisions (3 Dec 2026, updated after the ED's answers)

- Company name: **Wendish Global Limited**.
- Separation fee: charged **per tonne** (net tonnes in). The database calculates it.
- Buy-outs: the separation fee is **deducted** from the payout. The ED can waive it per lot.
- Raw buy-outs: customers can sell ore without separation.
- No grade testing after separation. Grade is only noted at intake.
- Investments: flexible terms, with an invoice for every investment.
- Wording: the company's own ore and holdings are called **Wendish stock** (not "the ED's own ore").
- Times are logged: arrival time at weigh-in, the moment a lot is marked separated, when each output is weighed, and an activity list on every lot.
- "Other" on the ore and mineral pick-lists lets a new name be typed; it joins the list from then on.
- Weights are shown in tonnes first, with kg underneath.
- Dashboard: monthly intake target (set in Settings), clean weight streak and milestones.
- Minerals: a flexible list, because what comes out varies. The input ore and each output are
  recorded by weight. Starting list: mixed ore, iron ore, tin (cassiterite), columbite, tantalite,
  ilmenite, rutile, zircon, monazite, copper, lead, zinc, wolframite, and tailings (waste).

## Controls built in

- **Weight check.** Minerals plus tailings out are compared with net kg in. A lot is flagged
  when the difference is beyond the tolerance (default 5%, set in Settings).
- **Recovery %** per lot (minerals out ÷ net in).
- **Settlement summary** per lot: what the customer owes, or what the company owes them net of the fee.
- **No hard deletes.** Records are voided with a reason, and everything goes into the audit log.
- **Prices are frozen** on each transaction.
- Access is limited to listed users only, with roles (owner / admin / clerk) ready for later.
- Photos of the weighbridge ticket, number plate and receipts can be attached (private storage).
- Tables are plain and well named, ready to migrate to Handswell's in-house ERP.

## Build phases

| Phase | Scope | Status |
|---|---|---|
| 0. Setup | Repo, Supabase, Vercel, login, layout, light/dark mode, settings, full database schema | ✅ Built |
| 1. Lots | Contacts, weigh-in, separation outputs, weight check, stock | ✅ Built (4 Dec 2026) |
| 2. Money | Invoices and settlement statements with PDF, payments, ore purchases, sales, email alerts | ✅ Built (4 Dec 2026) |
| 3. Investors | Investments linked to lots, dividend schedules, investor statements | Next |
| 4. Overview | Live dashboard, expenses, reports, final polish, handover to the ED | |

## How the money side works (Phase 2)

- **One document per lot**, created from the lot's page: an invoice when the customer pays the
  separation fee, a settlement statement when Wendish buys the minerals (their value minus the
  fee), or a purchase statement when Wendish buys the raw ore.
- **Sales** take minerals out of Wendish stock and create the sales invoice in one step. A sale
  cannot exceed what is on hand.
- **Ore purchases** record what Wendish paid for its own ore (price, transport, other costs) and
  are weighed in as a lot from the purchase page.
- **Payments** are recorded against an invoice or a purchase. The database refuses a payment
  that is larger than the balance or goes the wrong way, and sets the invoice to part paid or
  paid by itself.
- **Nothing is deleted**: invoices, payments and purchases are voided with a reason.
- **Notifications**: the bell shows what needs attention and recent activity. Email alerts go
  out through Resend once `RESEND_API_KEY` is set and an alert address is saved in Settings.

## Open questions for the ED

- The logo for Wendish Global Limited.
- Is the separation fee based on net tonnes **in** (current setting), or on tonnes of minerals **out**?
- The business name, RC number and bank details for invoice headers (Settings page).
- Fixed-rate investments: is the rate per week, per month, per year or for the whole term?
  The schema supports all four.

## Added on 4 December 2026 (after Phase 2)

- **Receipts.** Every payment gets a receipt number (RCT-2026-0001). Money in prints as a Receipt, money out as a Payment voucher: `/payments/[id]/receipt`.
- **Salaries & wages** (`/payroll`). Permanent staff on a monthly salary with pay history, and a daily register for labourers (who, what for, how much, time logged).
- **Team & access** (`/team`). The owner and admins create staff sign-ins and switch sections on or off per person. Investors, payroll, expenses and settings are also locked in the database (row level security), not only hidden in the menu. Needs `SUPABASE_SECRET_KEY` on the server to create sign-ins.
- **Database file:** `supabase/migrations/20261205000000_receipts_payroll_access.sql`.

## Phases 3 and 4, added on 5 December 2026

- **Investors** (`/investors`). An investment records the investor, the amount, the dates, what it pays (a fixed rate, or a share of profit) and how often. Saving it creates the investor's invoice. Fixed-rate payout dates and amounts are worked out by `lib/investments.ts`; profit-share payouts are entered by hand when the profit is known. Paying a payout or handing back principal prints a voucher. Each investment has a statement PDF.
- **Invoice to anyone.** A free-form invoice can be made out to a contact, a member of staff or a typed name, and can be money in (invoice) or money out (payment request).
- **Expenses** (`/expenses`). Running costs by kind, optionally tied to a lot.
- **Reports** (`/reports`). Money in and out for any dates, counted on the day money moved, with investors kept apart, stock, what is still owed, and one searchable ledger that downloads as a CSV for Excel.
- **Search** on every list page filters what is loaded on the page.
- **Database files:** `20261206000000_business_details.sql`, `20261207000000_invoice_anyone_paid_by.sql`, `20261208000000_investors_expenses_reports.sql`.

### Not built yet
- Photo uploads for weighbridge tickets and receipts.
- Profit per lot (needs the ED's rule for sharing overheads across lots).
- Payment vouchers for salaries and daily labour.
- Email alerts need a Resend key and a verified sending domain.

## Added on 9 December 2026

- **Wording:** "Lots" are now called **Goods in**, and one truckload is a **delivery**. Reference numbers still read LOT-2026-0001, and the code and database tables keep the name `lots`.
- **Weigh-in in tonnes** (with a kilograms switch for small loads). Separated minerals stay in kilograms.
- **Goods price per tonne** for Wendish stock, and **costs on a delivery** (transport, loading, road fees, levies, other). Costs are saved as expenses tied to the delivery.
- **Separation flow:** Start separation first, then enter what came out. A "decide later" delivery gets its settlement choice on its own page.
- **Part buy:** on a "Wendish buys" delivery each mineral is either bought (enters stock) or handed back. If the fee is more than what was bought, the customer is invoiced the difference.
- **Flexible investments:** nothing fixed at the start; the actual profit is recorded at the end. Money received from an investor is recorded on the investment page and gives a receipt.
- **Amounts show commas as they are typed.**
- **Separation history** downloads as a CSV from Goods in, from a delivery and from Reports.
- **Database file:** `20261209000000_goods_costs_partial_buy.sql`.
- **`supabase/maintenance/clear_test_data.sql`** wipes all test records (not an update file; run once, on purpose).
