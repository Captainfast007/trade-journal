# Meridian

A dark-first trade journal for demo accounts. It tracks playbooks, realized P&L, strategy KPIs (profit factor, streaks, drawdown, expectancy), a monthly calendar, weekly and monthly reviews, and a rule-based suggestions engine.

The interface is a Next.js app. With Supabase configured it uses Auth, Postgres (row level security), and Storage. Without those environment variables it runs as an interactive demo stored in `localStorage`, preloaded with three accounts and about six weeks of trades.

## Demo mode

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). No account is required. Use **Reset demo** in the sidebar to restore the sample book:

- NIFTY 200 Momentum, ₹10,00,000
- NIFTY Intraday ORB, ₹5,00,000
- FX Majors, $10,000

## Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. In the SQL editor, run [`supabase/migrations/0001_initial_schema.sql`](supabase/migrations/0001_initial_schema.sql). The script creates the tables, RLS policies, `account_overview`, `strategy_kpis`, and the private `trade-charts` bucket.
3. Copy `.env.example` to `.env.local` and set:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_or_publishable_key
```

`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` is also accepted and takes precedence when both are set. Do not put the service role key in either variable. Both are public in the browser.

4. In Authentication, enable email/password. Add `http://localhost:3000/auth/callback` (and your Vercel URL) to the redirect allow list.
5. Restart `npm run dev`, then sign up. Each table is scoped to `auth.uid()`.

Chart screenshots upload to `trade-charts/{user id}/{trade id}/{filename}`. In demo mode, screenshots up to 350KB stay in this browser; larger files preview for the session only.

### Useful queries

```sql
select * from public.account_overview;
select * from public.strategy_kpis(null);
select * from public.strategy_kpis('account-uuid');
```

`strategy_kpis` returns one row per playbook and currency. Profit factor is null when there is no gross loss (the app shows that as ∞).

## Vercel

Import the repository, set the same `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (or the publishable key) for Production, and deploy. If the variables are omitted, the deployment stays in demo mode.

## Scripts

```bash
npm run dev
npm run build
npx tsc --noEmit
npx tsx scripts/verify-analytics.ts
```

## P&L definitions

- Long: `(exit − entry) × quantity − fees`
- Short: `(entry − exit) × quantity − fees`
- R-multiple: net P&L ÷ (`|entry − stop| × quantity`)
- Win rate: wins ÷ closed trades
- Profit factor: gross profit ÷ gross loss
- Return: period net P&L ÷ the account starting balance
- Max drawdown: peak-to-trough on realized equity, starting from capital already earned before the selected window
- Losing and winning streaks walk closed trades by exit time. A breakeven trade breaks a streak.

Quantity is the value of a 1.0 price move in the account currency. For NIFTY futures that is the point value (for example 75). For a USD-quoted FX pair it is the number of base units.
