# OreLedger — plan and decisions

Private ERP for the ED's tin shed (mineral separation). For the ED's personal use.
Owner of the build: Engr. Tochukwu. Repo: `Swizel-Tech/OreLedger`. Hosting: Vercel. Database: Supabase.

## How the shed works

Every truckload becomes a **lot** (`LOT-2026-0001`). It is weighed in (gross, tare, net kg,
ore type, optional grade) and then separated. Each mineral that comes out is weighed and its
grade noted, along with the tailings. For example, 700 kg of iron ore in might give 80 kg of tin,
70 kg of copper and 520 kg of tailings.

A lot settles in one of three ways:

| Who brought it | Settlement | Money | Outputs go to |
|---|---|---|---|
| Customer | **Separation fee** | Customer pays a **flat fee** | Customer collects them |
| Customer | **Company buy-out** | Company pays the customer per kg. The separation cost is **absorbed**, so there is no fee | Company stock |
| The ED (own purchase) | **Own** | Purchase cost recorded (price, supplier, site, transport) | Company stock |

The ED can **resell** company stock (sales).

**Investors** put money in for a fixed return or a profit share, with payouts **weekly or monthly**.
Each investment is **tied to specific lots**.

**Invoices** are created in the app and downloaded as PDF: separation fee invoices, buy-out
settlement statements, sales invoices, investor statements and free-form invoices.

## Decisions (3 Dec 2026)

- Separation fee: flat fee per lot. The default is set in Settings and can be changed per lot.
- Buy-outs: the company absorbs the separation cost, so the fee is 0 and the database enforces this.
- Minerals: a flexible list, because what comes out varies. The input ore and each output are
  recorded by weight. Starting list: mixed ore, iron ore, tin (cassiterite), columbite, tantalite,
  ilmenite, rutile, zircon, monazite, copper, lead, zinc, wolframite, and tailings (waste).
- Grade: recorded for every output. Whether it affects the price is the ED's call on each deal.
- Investments: fixed rate or profit share, paid weekly, monthly or at maturity, linked to lots.
- Name: "OreLedger" until the ED chooses one (`config/app.ts`).

## Controls built in

- **Weight check.** Minerals plus tailings out are compared with net kg in. A lot is flagged
  when the difference is beyond the tolerance (default 5%, set in Settings).
- **Recovery %** per lot (minerals out ÷ net in).
- **No hard deletes.** Records are voided with a reason, and everything goes into the audit log.
- **Prices are frozen** on each transaction.
- Access is limited to listed users only, with roles (owner / admin / clerk) ready for later.
- Photos of the weighbridge ticket, number plate and receipts can be attached (private storage).
- Tables are plain and well named, ready to migrate to Handswell's in-house ERP.

## Build phases

| Phase | Scope | Status |
|---|---|---|
| 0. Setup | Repo, Supabase, Vercel, login, layout, light/dark mode, settings, full database schema | ✅ Built |
| 1. Lots | Contacts, weigh-in, separation outputs, weight check, stock | Next |
| 2. Money | Separation invoices, buy-out settlements, ED purchases, sales, payments, PDF invoices | |
| 3. Investors | Investments linked to lots, dividend schedules, investor statements | |
| 4. Overview | Live dashboard, expenses, reports, final polish, handover to the ED | |

## Open questions for the ED

- The app's name and logo.
- The business name, RC number and bank details for invoice headers (Settings page).
- Fixed-rate investments: is the rate per week, per month, per year or for the whole term?
  The schema supports all four.
