"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { LoadingBlock } from "@/components/shell"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import { buildBooks, filterTrades, findTrade, scopedAccounts, strategyStats, summarize } from "@/lib/analytics"
import {
  addDays,
  endOfMonth,
  formatDisplayDate,
  monthLabel,
  startOfMonth,
  startOfWeek,
} from "@/lib/dates"
import { formatMoney, formatPct } from "@/lib/format"
import { Money, Pct, ProfitFactor } from "@/components/money"
import { buildSuggestions, mistakeBreakdown } from "@/lib/suggestions"
import { useJournal } from "@/lib/store"
import { netPnl } from "@/lib/trade-math"
import type { PeriodType } from "@/lib/types"

export default function ReviewsPage() {
  const journal = useJournal()
  const [periodType, setPeriodType] = useState<PeriodType>("weekly")
  const [anchor, setAnchor] = useState<string | null>(null)
  const today = journal.today
  const start = anchor ?? (today ? (periodType === "weekly" ? startOfWeek(today) : startOfMonth(today)) : null)
  const end = start ? (periodType === "weekly" ? addDays(start, 6) : endOfMonth(start)) : null

  const view = useMemo(() => {
    if (!start || !end) return null
    const accounts = scopedAccounts(journal.accounts, journal.selectedAccountId)
    const { inRange, before } = filterTrades(journal.trades, {
      accountIds: accounts.map((account) => account.id),
      start,
      end,
    })
    const books = buildBooks(accounts, inRange, before)
    const strategies = strategyStats(journal.playbooks, accounts, inRange, before).filter(
      (row) => row.kpis.closed > 0
    )
    const combined = summarize(inRange)
    const suggestions = buildSuggestions({
      trades: inRange,
      accounts,
      playbooks: journal.playbooks,
      tags: journal.tags,
      strategies,
      scopeKey: `${journal.selectedAccountId}:${periodType}:${start}`,
      accountId: journal.selectedAccountId,
    }).filter((item) => !journal.dismissedSuggestionIds.includes(item.id))
    return { accounts, inRange, books, strategies, combined, suggestions }
  }, [
    start,
    end,
    journal.accounts,
    journal.selectedAccountId,
    journal.trades,
    journal.playbooks,
    journal.tags,
    journal.dismissedSuggestionIds,
    periodType,
  ])

  if (!journal.ready || !view || !start || !end) return <LoadingBlock />

  const accountId = journal.selectedAccountId === "all" ? null : journal.selectedAccountId
  const saved = journal.reviews.find(
    (review) =>
      review.periodType === periodType && review.periodStart === start && review.accountId === accountId
  )
  const best = findTrade(view.inRange, view.combined.bestTradeId)
  const worst = findTrade(view.inRange, view.combined.worstTradeId)
  const mistakes = mistakeBreakdown(view.inRange, journal.tags, view.accounts)
  const ranked = [...view.strategies].filter((row) => row.kpis.closed > 0)
  const byReturn = (row: (typeof ranked)[number]) => row.books[0]?.returnPct ?? 0
  const bestStrategy = [...ranked].sort((a, b) => byReturn(b) - byReturn(a))[0]
  const worstStrategy = [...ranked].sort((a, b) => byReturn(a) - byReturn(b))[0]

  function shift(direction: -1 | 1) {
    if (!start) return
    if (periodType === "weekly") setAnchor(addDays(start, direction * 7))
    else {
      const [year, month] = start.split("-").map(Number)
      const utc = new Date(Date.UTC(year, month - 1 + direction, 1))
      setAnchor(utc.toISOString().slice(0, 10))
    }
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-medium tracking-tight">Reviews</h1>
          <p className="text-sm text-muted-foreground">
            A scorecard for the period, your notes, and suggestions computed from the trades inside it.
          </p>
        </div>
        <div className="flex gap-1 rounded-lg border border-border p-0.5">
          <Button size="sm" variant={periodType === "weekly" ? "secondary" : "ghost"} onClick={() => { setPeriodType("weekly"); setAnchor(null) }}>
            Weekly
          </Button>
          <Button size="sm" variant={periodType === "monthly" ? "secondary" : "ghost"} onClick={() => { setPeriodType("monthly"); setAnchor(null) }}>
            Monthly
          </Button>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => shift(-1)}>Previous</Button>
        <div className="num min-w-48 text-center text-sm">
          {periodType === "weekly"
            ? `${formatDisplayDate(start)} – ${formatDisplayDate(end)}`
            : monthLabel(start)}
        </div>
        <Button variant="outline" size="sm" onClick={() => shift(1)}>Next</Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Score label="Net P&L" value={<span className="flex flex-col">{view.books.map((book) => <Money key={book.currency} value={book.kpis.netPnl} currency={book.currency} sign />)}</span>} />
        <Score label="Return" value={<span className="flex flex-col">{view.books.map((book) => <Pct key={book.currency} value={book.returnPct} sign />)}</span>} />
        <Score label="Win rate" value={<span className="num">{formatPct(view.combined.winRate == null ? null : view.combined.winRate * 100)}</span>} />
        <Score label="Profit factor" value={<span className="flex flex-col">{view.books.map((book) => <ProfitFactor key={book.currency} value={book.kpis.profitFactor} />)}</span>} />
        <Score label="Max losing streak" value={<span className="num">{view.combined.maxLosingStreak}</span>} />
        <Score label="Checklist" value={<span className="num">{formatPct(view.combined.checklistAdherence == null ? null : view.combined.checklistAdherence * 100)}</span>} />
        <Score label="Best trade" value={<TradeName trade={best} accounts={journal.accounts} />} />
        <Score label="Worst trade" value={<TradeName trade={worst} accounts={journal.accounts} />} />
        <Score label="Best strategy" value={<span>{bestStrategy?.playbook.name ?? "—"}</span>} />
        <Score label="Worst strategy" value={<span>{worstStrategy && worstStrategy !== bestStrategy ? worstStrategy.playbook.name : "—"}</span>} />
      </div>
      <Card className="border border-border shadow-none ring-0">
        <div className="px-4">
          <h2 className="text-sm font-medium">Mistake cost</h2>
          <div className="mt-3 flex flex-col gap-4">
            {mistakes.length === 0 ? (
              <p className="text-sm text-muted-foreground">No losing trades carried a mistake tag in this period.</p>
            ) : (
              (["INR", "USD"] as const).map((currency) => {
                const rows = mistakes.filter((row) => row.currency === currency)
                if (!rows.length) return null
                const maxCost = Math.max(...rows.map((row) => row.cost))
                return (
                  <div key={currency} className="flex flex-col gap-2">
                    <div className="text-[11px] tracking-wide text-muted-foreground uppercase">{currency}</div>
                    {rows.map((row) => (
                      <div key={`${row.tag.id}-${currency}`} className="grid grid-cols-[140px_1fr_auto] items-center gap-3 text-sm">
                        <span>{row.tag.name}</span>
                        <span className="h-2 rounded-full bg-rose-500/70" style={{ width: `${Math.max(8, (row.cost / maxCost) * 100)}%` }} />
                        <span className="num text-rose-500">{formatMoney(-row.cost, currency, true)}</span>
                      </div>
                    ))}
                  </div>
                )
              })
            )}
          </div>
        </div>
      </Card>
      <Reflection
        key={`${periodType}:${start}:${accountId ?? "all"}:${saved?.updatedAt ?? ""}`}
        initial={saved ?? null}
        onSave={(wentWell, wentWrong, rulesNext) => {
          const now = new Date().toISOString()
          void journal.saveReview({
            id: saved?.id ?? crypto.randomUUID(),
            periodType,
            periodStart: start,
            accountId,
            wentWell,
            wentWrong,
            rulesNext,
            createdAt: saved?.createdAt ?? now,
            updatedAt: now,
          })
        }}
        nextLabel={periodType === "weekly" ? "Rules for next week" : "Rules for next month"}
      />
      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium">Suggestions</h2>
        {view.suggestions.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing in this window crossed a rule. Widen the period or log more trades.</p>
        ) : (
          view.suggestions.map((suggestion) => (
            <Card key={suggestion.id} className="border border-border shadow-none ring-0">
              <div className="flex flex-col gap-2 px-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-medium">{suggestion.title}</h3>
                  <span className={`text-[11px] tracking-wide uppercase ${suggestion.severity === "critical" ? "text-rose-500" : suggestion.severity === "warning" ? "text-amber-500" : "text-emerald-500"}`}>
                    {suggestion.severity}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">{suggestion.detail}</p>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" render={<Link href={suggestion.href} />}>
                    View trades
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      void journal.dismissSuggestion({
                        id: suggestion.id,
                        title: suggestion.title,
                        detail: suggestion.detail,
                        tradeIds: suggestion.tradeIds,
                      })
                    }
                  >
                    Dismiss
                  </Button>
                </div>
              </div>
            </Card>
          ))
        )}
      </section>
    </div>
  )
}

function Score({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border px-3 py-2">
      <div className="text-[11px] tracking-wide text-muted-foreground uppercase">{label}</div>
      <div className="mt-1 text-sm font-medium">{value}</div>
    </div>
  )
}

function TradeName({
  trade,
  accounts,
}: {
  trade: ReturnType<typeof findTrade>
  accounts: { id: string; currency: "INR" | "USD" }[]
}) {
  if (!trade) return <span>—</span>
  const account = accounts.find((item) => item.id === trade.accountId)
  const pnl = netPnl(trade)
  return (
    <span>
      {trade.symbol}{" "}
      <span className="num">
        {pnl == null || !account ? "" : formatMoney(pnl, account.currency, true)}
      </span>
    </span>
  )
}

function Reflection({
  initial,
  onSave,
  nextLabel,
}: {
  initial: { wentWell: string; wentWrong: string; rulesNext: string } | null
  onSave: (wentWell: string, wentWrong: string, rulesNext: string) => void
  nextLabel: string
}) {
  const [wentWell, setWentWell] = useState(initial?.wentWell ?? "")
  const [wentWrong, setWentWrong] = useState(initial?.wentWrong ?? "")
  const [rulesNext, setRulesNext] = useState(initial?.rulesNext ?? "")
  return (
    <Card className="border border-border shadow-none ring-0">
      <div className="grid gap-3 px-4 md:grid-cols-3">
        <label className="text-xs text-muted-foreground">
          What went well
          <Textarea className="mt-1" rows={5} value={wentWell} onChange={(event) => setWentWell(event.target.value)} />
        </label>
        <label className="text-xs text-muted-foreground">
          What went wrong
          <Textarea className="mt-1" rows={5} value={wentWrong} onChange={(event) => setWentWrong(event.target.value)} />
        </label>
        <label className="text-xs text-muted-foreground">
          {nextLabel}
          <Textarea className="mt-1" rows={5} value={rulesNext} onChange={(event) => setRulesNext(event.target.value)} />
        </label>
      </div>
      <div className="px-4">
        <Button onClick={() => onSave(wentWell, wentWrong, rulesNext)}>Save reflection</Button>
      </div>
    </Card>
  )
}
