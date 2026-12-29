# PennyWise – Every Rupee Counts

Full-stack expense tracker: **React + Vite + TypeScript + Tailwind** (client) and **Express + Prisma + SQLite + JWT + Zod** (server).

## Quick start (Node 20+)

```bash
npm run setup      # installs root, server and client deps (also runs prisma generate)
npm run dev        # API on :4000, web app on http://localhost:5173
npm test           # API integration tests against a throwaway database
```

The SQLite database (`server/dev.db`) is created automatically on first start from
`server/prisma/migrations/0001_init/migration.sql`. You can also run `cd server && npx prisma migrate deploy` — same result.
Copy `server/.env.example` to `server/.env` and set a long random `JWT_SECRET` before any real use.

## What works in this delivery

| Area | Status |
|---|---|
| Register / login / logout, bcrypt (cost 12), JWT, protected routes | Done, tested |
| Per-user data isolation (every query scoped to the logged-in user) | Done, tested |
| Dashboard: total balance, income, expenses, monthly savings, savings rate, highest category, budget utilisation, recent transactions, month switcher | Done, tested |
| Explicit demo-data loader for empty accounts (sample transactions are labeled) | Done, tested |
| Remember last successful account email after logout; never store the password | Done |
| Transactions: add, edit, delete, search, filter (type, category, method, dates), pagination | Done, tested |
| Server-side Zod validation (empty fields, zero/negative amounts, >2 decimals, bad dates, bad categories, weak passwords) | Done, tested |
| Money stored as integer paise (never floats) | Done, tested |
| Settings: dark/light mode, profile name, currency (INR/USD/EUR/GBP), password change, category management | Done |
| Monthly and per-category budgets, progress, remaining balance, 70/90/100% threshold alerts | Done |
| Analytics: monthly income/expense, category chart, spending trend, average daily spend, insights | Done |
| Savings goals: create, track progress, add/withdraw savings, completion notifications | Done |
| Recurring income/expenses: weekly/monthly/yearly, settle due payment once, advance due date, reminders | Done |
| Monthly calendar with daily totals and transaction detail | Done |
| Monthly/yearly reports and CSV export | Done |
| No-spend current and longest streak | Done |
| Notifications: budget alerts, recurring reminders, goal milestones, mark read | Done |
| PDF export | Not included |

Analytics, reports and calendar are calculated from each user's saved transactions. The dashboard and related financial views refresh after successful data changes, including changes made in another open tab. Demo data is only added after the user explicitly chooses “Load sample data”; each entry is labeled `[Sample]`. No paid AI service is used. Recurring transactions are only posted when the user explicitly marks a due item complete.

## API areas

Authenticated endpoints are available under `/api`: `/analytics`, `/budgets`, `/goals`, `/recurring`, `/calendar`, `/reports`, and `/notifications`, in addition to `/auth`, `/transactions`, `/dashboard`, `/categories`, and `/settings`.

## Notes
- Changing currency changes display only; amounts are not converted.
- The JWT and last successful login email are kept in `localStorage`; passwords are never stored in the browser, and all financial records live in SQLite.
- Prisma `Int` is 32-bit, so a single amount is capped at about ₹2.1 crore.
- Transaction dates are stored as `YYYY-MM-DD` text to avoid timezone shifts.

## Layout
```
server/  prisma/ (schema + migration)  src/routes  src/lib  src/test.ts
client/  src/pages  src/components  src/context  src/lib
```
