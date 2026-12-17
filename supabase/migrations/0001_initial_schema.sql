-- Meridian trade journal, initial schema.
-- Definitions match lib/trade-math.ts and lib/analytics.ts:
--   long P&L  = (exit - entry) * quantity - fees
--   short P&L = (entry - exit) * quantity - fees
--   R         = net P&L / (|entry - stop| * quantity)
--   win rate  = wins / closed trades (breakeven counts as not a win)
--   profit factor = gross profit / gross loss (null when there is no gross loss)
--   streaks are chronological by exit_at, id; a breakeven breaks a streak
--   max drawdown walks realized equity from the account starting balance
--
-- Client-generated uuid primary keys are intentional: the app assigns ids
-- before insert so demo mode and Supabase mode share one model. Tables are
-- personal-scale, so random uuid v4 fragmentation is not a concern here.
-- pg_uuidv7 is not required.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.demo_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  market text not null,
  currency text not null,
  starting_balance numeric not null,
  risk_per_trade_pct numeric not null default 1,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint demo_accounts_name_not_blank check (char_length(btrim(name)) > 0),
  constraint demo_accounts_currency_check check (currency in ('INR', 'USD')),
  constraint demo_accounts_balance_positive check (starting_balance > 0),
  constraint demo_accounts_risk_check check (risk_per_trade_pct >= 0 and risk_per_trade_pct <= 100)
);

create table public.playbooks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  description text not null default '',
  market_focus text not null default '',
  entry_rules text not null default '',
  exit_rules text not null default '',
  risk_rules text not null default '',
  checklist jsonb not null default '[]'::jsonb,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint playbooks_name_not_blank check (char_length(btrim(name)) > 0),
  constraint playbooks_checklist_array check (jsonb_typeof(checklist) = 'array')
);

create table public.trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id uuid not null references public.demo_accounts (id) on delete cascade,
  playbook_id uuid references public.playbooks (id) on delete set null,
  symbol text not null,
  direction text not null,
  entry_at timestamptz not null,
  exit_at timestamptz,
  entry_price numeric not null,
  exit_price numeric,
  stop_loss numeric,
  take_profit numeric,
  quantity numeric not null,
  fees numeric not null default 0,
  notes text not null default '',
  checklist jsonb not null default '[]'::jsonb,
  chart_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint trades_symbol_not_blank check (char_length(btrim(symbol)) > 0),
  constraint trades_direction_check check (direction in ('long', 'short')),
  constraint trades_entry_price_positive check (entry_price > 0),
  constraint trades_exit_price_positive check (exit_price is null or exit_price > 0),
  constraint trades_stop_positive check (stop_loss is null or stop_loss > 0),
  constraint trades_target_positive check (take_profit is null or take_profit > 0),
  constraint trades_quantity_positive check (quantity > 0),
  constraint trades_fees_nonnegative check (fees >= 0),
  constraint trades_exit_after_entry check (exit_at is null or exit_at >= entry_at),
  constraint trades_checklist_array check (jsonb_typeof(checklist) = 'array')
);

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  kind text not null,
  created_at timestamptz not null default now(),
  constraint tags_name_not_blank check (char_length(btrim(name)) > 0),
  constraint tags_kind_check check (kind in ('emotion', 'mistake', 'execution')),
  constraint tags_user_name_unique unique (user_id, name)
);

create table public.trade_tags (
  trade_id uuid not null references public.trades (id) on delete cascade,
  tag_id uuid not null references public.tags (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (trade_id, tag_id)
);

create table public.daily_journals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  journal_date date not null,
  pre_market_plan text not null default '',
  post_market_review text not null default '',
  discipline_rating smallint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint daily_journals_rating_check check (
    discipline_rating is null or (discipline_rating between 1 and 5)
  ),
  constraint daily_journals_user_date_unique unique (user_id, journal_date)
);

create table public.period_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  period_type text not null,
  period_start date not null,
  account_id uuid references public.demo_accounts (id) on delete cascade,
  went_well text not null default '',
  went_wrong text not null default '',
  rules_next text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint period_reviews_type_check check (period_type in ('weekly', 'monthly'))
);

create unique index period_reviews_scope_uidx
  on public.period_reviews (
    user_id,
    period_type,
    period_start,
    (coalesce(account_id, '00000000-0000-0000-0000-000000000000'::uuid))
  );

create table public.suggestions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  rule_key text not null,
  severity text not null,
  title text not null,
  body text not null,
  period_type text not null default 'custom',
  period_start date,
  period_end date,
  account_id uuid references public.demo_accounts (id) on delete cascade,
  trade_ids uuid[] not null default '{}',
  metrics jsonb not null default '{}'::jsonb,
  dismissed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint suggestions_severity_check check (severity in ('info', 'warning', 'critical')),
  constraint suggestions_period_check check (period_type in ('weekly', 'monthly', 'custom')),
  constraint suggestions_rule_key_not_blank check (char_length(btrim(rule_key)) > 0),
  constraint suggestions_user_rule_unique unique (user_id, rule_key)
);

-- ---------------------------------------------------------------------------
-- Indexes (RLS columns, foreign keys, and the journal's read paths)
-- ---------------------------------------------------------------------------

create index demo_accounts_user_id_idx on public.demo_accounts (user_id);
create index playbooks_user_id_idx on public.playbooks (user_id);
create index trades_user_id_idx on public.trades (user_id);
create index trades_account_id_idx on public.trades (account_id);
create index trades_playbook_id_idx on public.trades (playbook_id);
create index trades_user_account_exit_idx on public.trades (user_id, account_id, exit_at);
create index trades_user_playbook_idx on public.trades (user_id, playbook_id);
create index trades_open_idx on public.trades (user_id, account_id) where exit_at is null;
create index tags_user_id_idx on public.tags (user_id);
create index trade_tags_trade_id_idx on public.trade_tags (trade_id);
create index trade_tags_tag_id_idx on public.trade_tags (tag_id);
create index trade_tags_user_id_idx on public.trade_tags (user_id);
create index daily_journals_user_date_idx on public.daily_journals (user_id, journal_date);
create index period_reviews_user_idx on public.period_reviews (user_id, period_type, period_start);
create index suggestions_user_idx on public.suggestions (user_id, period_start);

-- ---------------------------------------------------------------------------
-- updated_at
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = pg_catalog.now();
  return new;
end;
$$;

create trigger demo_accounts_set_updated_at
  before update on public.demo_accounts
  for each row execute function public.set_updated_at();

create trigger playbooks_set_updated_at
  before update on public.playbooks
  for each row execute function public.set_updated_at();

create trigger trades_set_updated_at
  before update on public.trades
  for each row execute function public.set_updated_at();

create trigger daily_journals_set_updated_at
  before update on public.daily_journals
  for each row execute function public.set_updated_at();

create trigger period_reviews_set_updated_at
  before update on public.period_reviews
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row level security. Owner policies only. auth.uid() is wrapped in a
-- subquery so the planner evaluates it once per statement.
-- FORCE applies RLS to the table owner. Superusers and BYPASSRLS (service_role)
-- still bypass, which is how the SQL editor and service key keep working.
-- ---------------------------------------------------------------------------

alter table public.demo_accounts enable row level security;
alter table public.playbooks enable row level security;
alter table public.trades enable row level security;
alter table public.tags enable row level security;
alter table public.trade_tags enable row level security;
alter table public.daily_journals enable row level security;
alter table public.period_reviews enable row level security;
alter table public.suggestions enable row level security;

alter table public.demo_accounts force row level security;
alter table public.playbooks force row level security;
alter table public.trades force row level security;
alter table public.tags force row level security;
alter table public.trade_tags force row level security;
alter table public.daily_journals force row level security;
alter table public.period_reviews force row level security;
alter table public.suggestions force row level security;

create policy demo_accounts_owner on public.demo_accounts
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy playbooks_owner on public.playbooks
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy trades_owner on public.trades
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy tags_owner on public.tags
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy trade_tags_owner on public.trade_tags
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.trades
      where trades.id = trade_id
        and trades.user_id = (select auth.uid())
    )
  );

create policy daily_journals_owner on public.daily_journals
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy period_reviews_owner on public.period_reviews
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy suggestions_owner on public.suggestions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Metrics. security_invoker so the caller's RLS applies to the base tables.
-- ---------------------------------------------------------------------------

create or replace view public.trade_metrics
with (security_invoker = true) as
select
  base.id,
  base.user_id,
  base.account_id,
  base.playbook_id,
  base.symbol,
  base.direction,
  base.entry_at,
  base.exit_at,
  base.entry_price,
  base.exit_price,
  base.stop_loss,
  base.take_profit,
  base.quantity,
  base.fees,
  base.notes,
  base.checklist,
  base.chart_path,
  base.net_pnl,
  base.risk_amount,
  base.checklist_adherence,
  case
    when base.net_pnl is null then 'open'
    when base.net_pnl > 0 then 'win'
    when base.net_pnl < 0 then 'loss'
    else 'breakeven'
  end as outcome,
  case
    when base.net_pnl is null or base.risk_amount is null or base.risk_amount = 0 then null
    else base.net_pnl / base.risk_amount
  end as r_multiple
from (
  select
    t.id,
    t.user_id,
    t.account_id,
    t.playbook_id,
    t.symbol,
    t.direction,
    t.entry_at,
    t.exit_at,
    t.entry_price,
    t.exit_price,
    t.stop_loss,
    t.take_profit,
    t.quantity,
    t.fees,
    t.notes,
    t.checklist,
    t.chart_path,
    case
      when t.exit_price is null or t.exit_at is null then null
      when t.direction = 'long' then (t.exit_price - t.entry_price) * t.quantity - t.fees
      else (t.entry_price - t.exit_price) * t.quantity - t.fees
    end as net_pnl,
    case
      when t.stop_loss is null or t.entry_price = t.stop_loss then null
      else abs(t.entry_price - t.stop_loss) * t.quantity
    end as risk_amount,
    case
      when jsonb_typeof(t.checklist) = 'array' and jsonb_array_length(t.checklist) > 0 then (
        select
          count(*) filter (where coalesce((item ->> 'checked')::boolean, false))::numeric
          / jsonb_array_length(t.checklist)
        from jsonb_array_elements(t.checklist) as item
      )
      else null
    end as checklist_adherence
  from public.trades as t
) as base;

create or replace view public.account_overview
with (security_invoker = true) as
with closed as (
  select *
  from public.trade_metrics
  where net_pnl is not null
),
agg as (
  select
    account_id,
    count(*)::bigint as closed_trades,
    count(*) filter (where outcome = 'win')::bigint as wins,
    count(*) filter (where outcome = 'loss')::bigint as losses,
    count(*) filter (where outcome = 'breakeven')::bigint as breakeven,
    coalesce(sum(net_pnl), 0) as net_pnl,
    coalesce(sum(net_pnl) filter (where net_pnl > 0), 0) as gross_profit,
    coalesce(abs(sum(net_pnl) filter (where net_pnl < 0)), 0) as gross_loss,
    avg(net_pnl) as expectancy,
    avg(r_multiple) as avg_r,
    avg(r_multiple) filter (where outcome = 'win') as avg_win_r,
    avg(abs(r_multiple)) filter (where outcome = 'loss') as avg_loss_r,
    avg(net_pnl) filter (where outcome = 'win') as avg_win,
    avg(abs(net_pnl)) filter (where outcome = 'loss') as avg_loss,
    avg(checklist_adherence) as checklist_adherence
  from closed
  group by account_id
),
opens as (
  select account_id, count(*)::bigint as open_trades
  from public.trade_metrics
  where outcome = 'open'
  group by account_id
),
islands as (
  select account_id, outcome, count(*)::integer as streak
  from (
    select
      account_id,
      outcome,
      row_number() over (partition by account_id order by exit_at, id)
        - row_number() over (partition by account_id, outcome order by exit_at, id) as grp
    from closed
  ) sequenced
  group by account_id, outcome, grp
),
streaks as (
  select
    account_id,
    coalesce(max(streak) filter (where outcome = 'loss'), 0)::integer as max_losing_streak,
    coalesce(max(streak) filter (where outcome = 'win'), 0)::integer as max_winning_streak
  from islands
  group by account_id
),
equity_steps as (
  select
    c.account_id,
    c.exit_at,
    c.id,
    a.starting_balance + sum(c.net_pnl) over (
      partition by c.account_id
      order by c.exit_at, c.id
    ) as equity
  from closed as c
  join public.demo_accounts as a on a.id = c.account_id
),
peaks as (
  select
    account_id,
    equity,
    max(equity) over (partition by account_id order by exit_at, id) as peak
  from equity_steps
),
drawdowns as (
  select
    account_id,
    coalesce(max(case when peak > 0 then (peak - equity) / peak * 100 else 0 end), 0) as max_drawdown_pct
  from peaks
  group by account_id
)
select
  a.id as account_id,
  a.user_id,
  a.name,
  a.market,
  a.currency,
  a.starting_balance,
  a.risk_per_trade_pct,
  a.archived,
  coalesce(opens.open_trades, 0) as open_trades,
  coalesce(agg.closed_trades, 0) as closed_trades,
  coalesce(agg.wins, 0) as wins,
  coalesce(agg.losses, 0) as losses,
  coalesce(agg.breakeven, 0) as breakeven,
  coalesce(agg.net_pnl, 0) as net_pnl,
  a.starting_balance + coalesce(agg.net_pnl, 0) as current_equity,
  case
    when a.starting_balance > 0 then coalesce(agg.net_pnl, 0) / a.starting_balance * 100
    else null
  end as net_return_pct,
  case
    when coalesce(agg.closed_trades, 0) = 0 then null
    else agg.wins::numeric / agg.closed_trades
  end as win_rate,
  case
    when coalesce(agg.gross_loss, 0) = 0 then null
    else agg.gross_profit / agg.gross_loss
  end as profit_factor,
  agg.gross_profit,
  agg.gross_loss,
  agg.expectancy,
  case
    when coalesce(agg.closed_trades, 0) = 0 then null
    else (agg.wins::numeric / agg.closed_trades) * coalesce(agg.avg_win_r, 0)
      - (agg.losses::numeric / agg.closed_trades) * coalesce(agg.avg_loss_r, 0)
  end as expectancy_r,
  agg.avg_r,
  case
    when agg.avg_win is null or agg.avg_loss is null or agg.avg_loss = 0 then null
    else agg.avg_win / agg.avg_loss
  end as payoff_ratio,
  coalesce(drawdowns.max_drawdown_pct, 0) as max_drawdown_pct,
  coalesce(streaks.max_losing_streak, 0) as max_losing_streak,
  coalesce(streaks.max_winning_streak, 0) as max_winning_streak,
  agg.checklist_adherence
from public.demo_accounts as a
left join agg on agg.account_id = a.id
left join opens on opens.account_id = a.id
left join streaks on streaks.account_id = a.id
left join drawdowns on drawdowns.account_id = a.id;

create or replace function public.strategy_kpis(p_account_id uuid default null)
returns table (
  playbook_id uuid,
  playbook_name text,
  currency text,
  total_trades bigint,
  wins bigint,
  losses bigint,
  breakeven bigint,
  open_trades bigint,
  net_pnl numeric,
  net_return_pct numeric,
  win_rate numeric,
  profit_factor numeric,
  gross_profit numeric,
  gross_loss numeric,
  max_losing_streak integer,
  max_winning_streak integer,
  expectancy numeric,
  expectancy_r numeric,
  avg_r numeric,
  payoff_ratio numeric,
  max_drawdown_pct numeric,
  checklist_adherence numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  with scoped as (
    select m.*, a.currency, a.starting_balance, p.name as playbook_name
    from public.trade_metrics as m
    join public.demo_accounts as a on a.id = m.account_id
    join public.playbooks as p on p.id = m.playbook_id
    where m.playbook_id is not null
      and (p_account_id is null or m.account_id = p_account_id)
  ),
  closed as (
    select * from scoped where net_pnl is not null
  ),
  bases as (
    select playbook_id, currency, sum(starting_balance) as starting_balance
    from (
      select distinct playbook_id, account_id, currency, starting_balance
      from scoped
    ) distinct_accounts
    group by playbook_id, currency
  ),
  agg as (
    select
      playbook_id,
      playbook_name,
      currency,
      count(*)::bigint as closed_trades,
      count(*) filter (where outcome = 'win')::bigint as wins,
      count(*) filter (where outcome = 'loss')::bigint as losses,
      count(*) filter (where outcome = 'breakeven')::bigint as breakeven,
      coalesce(sum(net_pnl), 0) as net_pnl,
      coalesce(sum(net_pnl) filter (where net_pnl > 0), 0) as gross_profit,
      coalesce(abs(sum(net_pnl) filter (where net_pnl < 0)), 0) as gross_loss,
      avg(net_pnl) as expectancy,
      avg(r_multiple) as avg_r,
      avg(r_multiple) filter (where outcome = 'win') as avg_win_r,
      avg(abs(r_multiple)) filter (where outcome = 'loss') as avg_loss_r,
      avg(net_pnl) filter (where outcome = 'win') as avg_win,
      avg(abs(net_pnl)) filter (where outcome = 'loss') as avg_loss,
      avg(checklist_adherence) as checklist_adherence
    from closed
    group by playbook_id, playbook_name, currency
  ),
  opens as (
    select playbook_id, currency, count(*)::bigint as open_trades
    from scoped
    where outcome = 'open'
    group by playbook_id, currency
  ),
  islands as (
    select playbook_id, currency, outcome, count(*)::integer as streak
    from (
      select
        playbook_id,
        currency,
        outcome,
        row_number() over (partition by playbook_id, currency order by exit_at, id)
          - row_number() over (partition by playbook_id, currency, outcome order by exit_at, id) as grp
      from closed
    ) sequenced
    group by playbook_id, currency, outcome, grp
  ),
  streaks as (
    select
      playbook_id,
      currency,
      coalesce(max(streak) filter (where outcome = 'loss'), 0)::integer as max_losing_streak,
      coalesce(max(streak) filter (where outcome = 'win'), 0)::integer as max_winning_streak
    from islands
    group by playbook_id, currency
  ),
  equity_steps as (
    select
      c.playbook_id,
      c.currency,
      c.exit_at,
      c.id,
      b.starting_balance + sum(c.net_pnl) over (
        partition by c.playbook_id, c.currency
        order by c.exit_at, c.id
      ) as equity
    from closed as c
    join bases as b
      on b.playbook_id = c.playbook_id
     and b.currency = c.currency
  ),
  peaks as (
    select
      playbook_id,
      currency,
      equity,
      max(equity) over (
        partition by playbook_id, currency
        order by exit_at, id
      ) as peak
    from equity_steps
  ),
  drawdowns as (
    select
      playbook_id,
      currency,
      coalesce(max(case when peak > 0 then (peak - equity) / peak * 100 else 0 end), 0) as max_drawdown_pct
    from peaks
    group by playbook_id, currency
  )
  select
    agg.playbook_id,
    agg.playbook_name,
    agg.currency,
    agg.closed_trades + coalesce(opens.open_trades, 0) as total_trades,
    agg.wins,
    agg.losses,
    agg.breakeven,
    coalesce(opens.open_trades, 0) as open_trades,
    agg.net_pnl,
    case
      when bases.starting_balance > 0 then agg.net_pnl / bases.starting_balance * 100
      else null
    end as net_return_pct,
    case when agg.closed_trades = 0 then null else agg.wins::numeric / agg.closed_trades end as win_rate,
    case when agg.gross_loss = 0 then null else agg.gross_profit / agg.gross_loss end as profit_factor,
    agg.gross_profit,
    agg.gross_loss,
    coalesce(streaks.max_losing_streak, 0) as max_losing_streak,
    coalesce(streaks.max_winning_streak, 0) as max_winning_streak,
    agg.expectancy,
    case
      when agg.closed_trades = 0 then null
      else (agg.wins::numeric / agg.closed_trades) * coalesce(agg.avg_win_r, 0)
        - (agg.losses::numeric / agg.closed_trades) * coalesce(agg.avg_loss_r, 0)
    end as expectancy_r,
    agg.avg_r,
    case
      when agg.avg_win is null or agg.avg_loss is null or agg.avg_loss = 0 then null
      else agg.avg_win / agg.avg_loss
    end as payoff_ratio,
    coalesce(drawdowns.max_drawdown_pct, 0) as max_drawdown_pct,
    agg.checklist_adherence
  from agg
  join bases
    on bases.playbook_id = agg.playbook_id
   and bases.currency = agg.currency
  left join opens
    on opens.playbook_id = agg.playbook_id
   and opens.currency = agg.currency
  left join streaks
    on streaks.playbook_id = agg.playbook_id
   and streaks.currency = agg.currency
  left join drawdowns
    on drawdowns.playbook_id = agg.playbook_id
   and drawdowns.currency = agg.currency;
$$;

comment on function public.strategy_kpis(uuid) is
  'Per-playbook KPIs for the signed-in user. Pass an account id to scope one demo account. Profit factor is null when gross loss is zero.';

-- ---------------------------------------------------------------------------
-- Privileges. RLS still decides which rows are visible.
-- ---------------------------------------------------------------------------

revoke all on table public.demo_accounts from anon, public;
revoke all on table public.playbooks from anon, public;
revoke all on table public.trades from anon, public;
revoke all on table public.tags from anon, public;
revoke all on table public.trade_tags from anon, public;
revoke all on table public.daily_journals from anon, public;
revoke all on table public.period_reviews from anon, public;
revoke all on table public.suggestions from anon, public;

grant select, insert, update, delete on table public.demo_accounts to authenticated;
grant select, insert, update, delete on table public.playbooks to authenticated;
grant select, insert, update, delete on table public.trades to authenticated;
grant select, insert, update, delete on table public.tags to authenticated;
grant select, insert, update, delete on table public.trade_tags to authenticated;
grant select, insert, update, delete on table public.daily_journals to authenticated;
grant select, insert, update, delete on table public.period_reviews to authenticated;
grant select, insert, update, delete on table public.suggestions to authenticated;

revoke all on table public.trade_metrics from anon, public;
revoke all on table public.account_overview from anon, public;
grant select on table public.trade_metrics to authenticated;
grant select on table public.account_overview to authenticated;

revoke all on function public.strategy_kpis(uuid) from public, anon;
grant execute on function public.strategy_kpis(uuid) to authenticated;

revoke all on function public.set_updated_at() from public, anon;

-- ---------------------------------------------------------------------------
-- Storage: private trade-charts bucket, one folder per auth user.
-- Upsert needs insert + select + update. Delete is included so a user can
-- replace a screenshot.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'trade-charts',
  'trade-charts',
  false,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy trade_charts_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'trade-charts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy trade_charts_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'trade-charts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and storage.extension(name) in ('png', 'jpg', 'jpeg', 'webp')
  );

create policy trade_charts_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'trade-charts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'trade-charts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and storage.extension(name) in ('png', 'jpg', 'jpeg', 'webp')
  );

create policy trade_charts_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'trade-charts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
