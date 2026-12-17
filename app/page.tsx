"use client"

import { useMemo, useState } from "react"
import { EquityChart } from "@/components/equity-chart"
import { KpiStrip } from "@/components/kpi-strip"
import { LoadingBlock } from "@/components/shell"
import { PnlCalendar } from "@/components/pnl-calendar"
import { StrategyTable } from "@/components/strategy-table"
import { TradeTable } from "@/components/trade-table"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { buildBooks, filterTrades, scopedAccounts, strategyStats, summarize } from "@/lib/analytics"
import { rangeBounds } from "@/lib/dates"
import { sortRecent } from "@/lib/analytics"
import { useJournal } from "@/lib/store"
import type { Currency, DateRangeKey } from "@/lib/types"

const RANGES: DateRangeKey[] = ["7D", "30D", "90D", "YTD", "ALL"]

export default function DashboardPage() {
  const journal = useJournal()
  const [range, setRange] = useState<DateRangeKey>("90D")
  const [playbookId, setPlaybookId] = useState<string>("all")
  const [pickedCurrency, setPickedCurrency] = useState<Currency | null>(null)

  const view = useMemo(() => {
    if (!journal.today) return null
    const accounts = scopedAccounts(journal.accounts, journal.selectedAccountId)
    const bounds = rangeBounds(range, journal.today)
    const { inRange, before } = filterTrades(journal.trades, {
      accountIds: accounts.map((account) => account.id),
      playbookId,
      start: bounds.start,
      end: bounds.end,
    })
    const books = buildBooks(accounts, inRange, before)
    return {
      accounts,
      inRange,
      books,
      strategies: strategyStats(journal.playbooks, accounts, inRange, before),
      combined: summarize(inRange),
    }
  }, [journal.today, journal.accounts, journal.selectedAccountId, journal.trades, journal.playbooks, range, playbookId])

  if (!journal.ready || !view) return <LoadingBlock />

  const currency =
    view.books.find((book) => book.currency === pickedCurrency)?.currency ?? view.books[0]?.currency
  const book = view.books.find((item) => item.currency === currency)

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-medium tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Realized results for the account, strategy, and window selected below.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select
          className="h-8 rounded-lg border border-border bg-transparent px-2.5 text-sm"
          value={journal.selectedAccountId}
          onChange={(event) => journal.setSelectedAccountId(event.target.value)}
          aria-label="Demo account"
        >
          <option value="all">All accounts</option>
          {journal.accounts
            .filter((account) => !account.archived)
            .map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
        </select>
        <select
          className="h-8 rounded-lg border border-border bg-transparent px-2.5 text-sm"
          value={playbookId}
          onChange={(event) => setPlaybookId(event.target.value)}
          aria-label="Playbook"
        >
          <option value="all">All strategies</option>
          {journal.playbooks
            .filter((playbook) => !playbook.archived)
            .map((playbook) => (
              <option key={playbook.id} value={playbook.id}>
                {playbook.name}
              </option>
            ))}
        </select>
        <div className="flex rounded-lg border border-border p-0.5">
          {RANGES.map((key) => (
            <Button
              key={key}
              type="button"
              size="sm"
              variant={range === key ? "secondary" : "ghost"}
              onClick={() => setRange(key)}
            >
              {key === "ALL" ? "All" : key}
            </Button>
          ))}
        </div>
      </div>
      <KpiStrip books={view.books} combined={view.combined} />
      <div className="grid gap-4 xl:grid-cols-5">
        <Card className="border border-border shadow-none ring-0 xl:col-span-3">
          <div className="flex items-center justify-between px-4">
            <div>
              <h2 className="text-sm font-medium">Equity curve</h2>
              <p className="text-xs text-muted-foreground">Realized equity inside this window</p>
            </div>
            {view.books.length > 1 ? (
              <div className="flex gap-1">
                {view.books.map((item) => (
                  <Button
                    key={item.currency}
                    size="sm"
                    variant={item.currency === currency ? "secondary" : "ghost"}
                    onClick={() => setPickedCurrency(item.currency)}
                  >
                    {item.currency}
                  </Button>
                ))}
              </div>
            ) : null}
          </div>
          <div className="px-2 pb-3">
            {book ? <EquityChart points={book.equity} currency={book.currency} /> : <p className="px-2 py-10 text-sm text-muted-foreground">No account in this filter.</p>}
          </div>
        </Card>
        <Card className="border border-border shadow-none ring-0 xl:col-span-2">
          <div className="px-4 pb-4">
            {book && journal.today ? (
              <PnlCalendar
                trades={view.inRange}
                accounts={view.accounts}
                currency={book.currency}
                initialMonth={journal.today}
                onOpenTrade={(tradeId) => journal.openTradeDrawer({ tradeId })}
              />
            ) : null}
          </div>
        </Card>
      </div>
      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium">Strategy performance</h2>
        <StrategyTable rows={view.strategies} compact />
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium">Recent trades</h2>
        <TradeTable
          trades={sortRecent(view.inRange).slice(0, 8)}
          accounts={journal.accounts}
          playbooks={journal.playbooks}
          tags={journal.tags}
          onOpen={(tradeId) => journal.openTradeDrawer({ tradeId })}
        />
      </section>
    </div>
  )
}
