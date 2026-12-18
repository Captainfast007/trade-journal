"use client"

import { useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import { LoadingBlock } from "@/components/shell"
import { TradeTable } from "@/components/trade-table"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { formatDisplayDate, sessionDate } from "@/lib/dates"
import { useJournal } from "@/lib/store"
import { netPnl, outcome } from "@/lib/trade-math"
import { formatMoney } from "@/lib/format"
import type { DailyJournal } from "@/lib/types"

export function JournalSpace() {
  const journal = useJournal()
  const params = useSearchParams()
  const idFilter = params.get("ids")
  const ids = idFilter ? idFilter.split(",").filter(Boolean) : null
  const [tab, setTab] = useState<"log" | "daily">(ids ? "log" : "log")
  const [symbol, setSymbol] = useState("")
  const [direction, setDirection] = useState<"all" | "long" | "short">("all")
  const [result, setResult] = useState<"all" | "win" | "loss" | "breakeven" | "open">("all")
  const [tagId, setTagId] = useState("all")
  const [date, setDate] = useState<string | null>(null)

  const accountIds = new Set(
    (journal.selectedAccountId === "all"
      ? journal.accounts.filter((account) => !account.archived)
      : journal.accounts.filter((account) => account.id === journal.selectedAccountId)
    ).map((account) => account.id)
  )

  const filtered = useMemo(() => {
    return journal.trades.filter((trade) => {
      if (ids && !ids.includes(trade.id)) return false
      if (!ids && !accountIds.has(trade.accountId)) return false
      if (symbol && !trade.symbol.toLowerCase().includes(symbol.toLowerCase())) return false
      if (direction !== "all" && trade.direction !== direction) return false
      if (result !== "all" && outcome(trade) !== result) return false
      if (tagId !== "all" && !trade.tagIds.includes(tagId)) return false
      return true
    })
  }, [journal.trades, ids, accountIds, symbol, direction, result, tagId])

  const dates = useMemo(() => {
    const set = new Set<string>()
    for (const trade of journal.trades) {
      if (!accountIds.has(trade.accountId)) continue
      const day = sessionDate(trade.exitAt ?? trade.entryAt)
      if (day) set.add(day)
    }
    for (const entry of journal.journals) set.add(entry.journalDate)
    return [...set].sort((a, b) => (a < b ? 1 : -1))
  }, [journal.trades, journal.journals, accountIds])

  const activeDate = date ?? dates[0] ?? null

  if (!journal.ready) return <LoadingBlock />

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-medium tracking-tight">Journal space</h1>
          <p className="text-sm text-muted-foreground">Every ticket, plus the note you wrote around that session.</p>
        </div>
        <Button className="bg-emerald-600 text-white hover:bg-emerald-500" onClick={() => journal.openTradeDrawer()}>
          Log trade
        </Button>
      </div>
      <div className="flex gap-1 rounded-lg border border-border p-0.5 w-fit">
        <Button size="sm" variant={tab === "log" ? "secondary" : "ghost"} onClick={() => setTab("log")}>
          Trade log
        </Button>
        <Button size="sm" variant={tab === "daily" ? "secondary" : "ghost"} onClick={() => setTab("daily")}>
          Daily journal
        </Button>
      </div>
      {tab === "log" ? (
        <>
          {ids ? (
            <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
              <span>Showing {ids.length} {ids.length === 1 ? "trade" : "trades"} cited by a suggestion.</span>
              <Link href="/journal" className="text-xs underline">
                Clear
              </Link>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Input
              className="w-40"
              placeholder="Symbol"
              value={symbol}
              onChange={(event) => setSymbol(event.target.value)}
            />
            <select className="h-8 rounded-lg border border-border bg-transparent px-2 text-sm" value={direction} onChange={(event) => setDirection(event.target.value as typeof direction)}>
              <option value="all">Both sides</option>
              <option value="long">Long</option>
              <option value="short">Short</option>
            </select>
            <select className="h-8 rounded-lg border border-border bg-transparent px-2 text-sm" value={result} onChange={(event) => setResult(event.target.value as typeof result)}>
              <option value="all">Any result</option>
              <option value="win">Wins</option>
              <option value="loss">Losses</option>
              <option value="breakeven">Breakeven</option>
              <option value="open">Open</option>
            </select>
            <select className="h-8 rounded-lg border border-border bg-transparent px-2 text-sm" value={tagId} onChange={(event) => setTagId(event.target.value)}>
              <option value="all">Any tag</option>
              {journal.tags.map((tag) => (
                <option key={tag.id} value={tag.id}>
                  {tag.name}
                </option>
              ))}
            </select>
          </div>
          <TradeTable
            trades={filtered}
            accounts={journal.accounts}
            playbooks={journal.playbooks}
            tags={journal.tags}
            onOpen={(tradeId) => journal.openTradeDrawer({ tradeId })}
          />
        </>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
          <div className="flex max-h-[32rem] flex-col gap-1 overflow-auto">
            {dates.map((day) => (
              <button
                key={day}
                type="button"
                onClick={() => setDate(day)}
                className={`rounded-lg px-3 py-2 text-left text-sm ${day === activeDate ? "bg-muted" : "hover:bg-muted/50"}`}
              >
                {formatDisplayDate(day)}
              </button>
            ))}
            <Button
              variant="outline"
              onClick={() => {
                const today = journal.today
                if (!today) return
                setDate(today)
              }}
            >
              Today
            </Button>
          </div>
          {activeDate ? (
            <DailyEditor
              date={activeDate}
              existing={journal.journals.find((entry) => entry.journalDate === activeDate) ?? null}
            />
          ) : (
            <p className="text-sm text-muted-foreground">No sessions yet.</p>
          )}
        </div>
      )}
    </div>
  )
}

function DailyEditor({ date, existing }: { date: string; existing: DailyJournal | null }) {
  const journal = useJournal()
  const [plan, setPlan] = useState(existing?.preMarketPlan ?? "")
  const [review, setReview] = useState(existing?.postMarketReview ?? "")
  const [rating, setRating] = useState<number | null>(existing?.disciplineRating ?? null)
  const [seen, setSeen] = useState(existing ? `${existing.id}:${existing.updatedAt}` : date)
  const token = existing ? `${existing.id}:${existing.updatedAt}` : date
  if (token !== seen) {
    setSeen(token)
    setPlan(existing?.preMarketPlan ?? "")
    setReview(existing?.postMarketReview ?? "")
    setRating(existing?.disciplineRating ?? null)
  }
  const dayTrades = journal.trades.filter((trade) => sessionDate(trade.exitAt ?? trade.entryAt) === date)

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-medium">{formatDisplayDate(date)}</h2>
        <p className="text-sm text-muted-foreground">
          {dayTrades.length} {dayTrades.length === 1 ? "trade" : "trades"} paired with this note.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        {dayTrades.map((trade) => {
          const account = journal.accounts.find((item) => item.id === trade.accountId)
          const pnl = netPnl(trade)
          return (
            <button
              key={trade.id}
              type="button"
              className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-left text-sm"
              onClick={() => journal.openTradeDrawer({ tradeId: trade.id })}
            >
              <span>
                {trade.symbol} <span className="text-muted-foreground">{trade.direction}</span>
              </span>
              <span className="num">
                {pnl == null || !account ? "Open" : formatMoney(pnl, account.currency, true)}
              </span>
            </button>
          )
        })}
      </div>
      <label className="text-xs text-muted-foreground">
        Pre-market plan
        <Textarea className="mt-1" rows={4} value={plan} onChange={(event) => setPlan(event.target.value)} />
      </label>
      <label className="text-xs text-muted-foreground">
        Post-market review
        <Textarea className="mt-1" rows={4} value={review} onChange={(event) => setReview(event.target.value)} />
      </label>
      <div>
        <div className="text-xs text-muted-foreground">Discipline</div>
        <div className="mt-1 flex gap-1">
          {[1, 2, 3, 4, 5].map((value) => (
            <Button key={value} type="button" size="sm" variant={rating === value ? "secondary" : "outline"} onClick={() => setRating(value)}>
              {value}
            </Button>
          ))}
        </div>
      </div>
      <Button
        className="w-fit"
        onClick={() => {
          const now = new Date().toISOString()
          void journal.saveJournal({
            id: existing?.id ?? crypto.randomUUID(),
            journalDate: date,
            preMarketPlan: plan,
            postMarketReview: review,
            disciplineRating: rating,
            createdAt: existing?.createdAt ?? now,
            updatedAt: now,
          })
        }}
      >
        Save daily note
      </Button>
    </div>
  )
}
