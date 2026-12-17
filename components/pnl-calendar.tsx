"use client"

import { useMemo, useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { addDays, formatDisplayDate, monthLabel, sessionDate, shiftMonth, weekdayIndex } from "@/lib/dates"
import { formatMoney } from "@/lib/format"
import { netPnl } from "@/lib/trade-math"
import type { DemoAccount, Trade } from "@/lib/types"
import { cn } from "@/lib/utils"

const HEADERS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

export function PnlCalendar({
  trades,
  accounts,
  currency,
  initialMonth,
  onOpenTrade,
}: {
  trades: Trade[]
  accounts: DemoAccount[]
  currency: "INR" | "USD"
  initialMonth: string
  onOpenTrade: (tradeId: string) => void
}) {
  const [month, setMonth] = useState(initialMonth.slice(0, 7) + "-01")
  const [day, setDay] = useState<string | null>(null)
  const accountIds = useMemo(
    () => new Set(accounts.filter((account) => account.currency === currency).map((account) => account.id)),
    [accounts, currency]
  )

  const byDay = useMemo(() => {
    const map = new Map<string, { pnl: number; count: number; realized: number; trades: Trade[] }>()
    for (const trade of trades) {
      if (!accountIds.has(trade.accountId)) continue
      const date = sessionDate(trade.exitAt ?? trade.entryAt)
      if (!date || !date.startsWith(month.slice(0, 7))) continue
      const current = map.get(date) ?? { pnl: 0, count: 0, realized: 0, trades: [] }
      const pnl = netPnl(trade)
      current.trades.push(trade)
      current.count += 1
      if (pnl != null) {
        current.pnl += pnl
        current.realized += 1
      }
      map.set(date, current)
    }
    return map
  }, [trades, accountIds, month])

  const maxAbs = Math.max(1, ...[...byDay.values()].map((value) => Math.abs(value.pnl)))
  const firstWeekday = (weekdayIndex(month) + 6) % 7
  const cells: Array<string | null> = [...Array(firstWeekday).fill(null)]
  let cursor = month
  const monthKey = month.slice(0, 7)
  while (cursor.slice(0, 7) === monthKey) {
    cells.push(cursor)
    cursor = addDays(cursor, 1)
  }
  while (cells.length % 7 !== 0) cells.push(null)

  const selected = day ? byDay.get(day) : undefined

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-medium">Monthly P&L</h3>
          <p className="text-xs text-muted-foreground">{currency === "INR" ? "Rupee book" : "Dollar book"}</p>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon-sm" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month">
            <ChevronLeft />
          </Button>
          <span className="num min-w-32 text-center text-sm">{monthLabel(month)}</span>
          <Button variant="ghost" size="icon-sm" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Next month">
            <ChevronRight />
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1 text-[11px] text-muted-foreground">
        {HEADERS.map((label) => (
          <div key={label} className="px-1 py-1 text-center">
            {label}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((date, index) => {
          if (!date) return <div key={`empty-${index}`} className="h-16 rounded-md" />
          const cell = byDay.get(date)
          const pnl = cell?.pnl ?? 0
          const intensity = cell && pnl !== 0 ? 0.18 + (Math.abs(pnl) / maxAbs) * 0.72 : 0
          const background =
            !cell || pnl === 0
              ? "transparent"
              : pnl > 0
                ? `rgba(16, 185, 129, ${intensity})`
                : `rgba(244, 63, 94, ${intensity})`
          return (
            <button
              key={date}
              type="button"
              onClick={() => cell && setDay(date)}
              disabled={!cell}
              className={cn(
                "flex h-16 flex-col items-start justify-between rounded-md border border-border/80 px-1.5 py-1 text-left",
                cell && "hover:border-foreground/30"
              )}
              style={{ background }}
            >
              <span className="num text-[11px] text-muted-foreground">{Number(date.slice(8))}</span>
              {cell ? (
                <span className="num text-[10px] leading-tight">
                  {cell.realized === 0 ? "Open" : formatMoney(pnl, currency, true).replace(".00", "")}
                  <span className="block text-muted-foreground">
                    {cell.count} {cell.count === 1 ? "trade" : "trades"}
                  </span>
                </span>
              ) : null}
            </button>
          )
        })}
      </div>
      <Dialog open={day != null} onOpenChange={(open) => !open && setDay(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{day ? formatDisplayDate(day) : "Day"}</DialogTitle>
          </DialogHeader>
          <div className="flex max-h-80 flex-col gap-2 overflow-auto">
            {selected?.trades.map((trade) => {
              const pnl = netPnl(trade)
              const account = accounts.find((item) => item.id === trade.accountId)
              return (
                <button
                  key={trade.id}
                  type="button"
                  className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-left hover:bg-muted/50"
                  onClick={() => {
                    setDay(null)
                    onOpenTrade(trade.id)
                  }}
                >
                  <span>
                    <span className="font-medium">{trade.symbol}</span>
                    <span className="ml-2 text-xs uppercase text-muted-foreground">{trade.direction}</span>
                  </span>
                  <span className={cn("num text-sm", pnl == null ? "text-muted-foreground" : pnl > 0 ? "text-emerald-500" : pnl < 0 ? "text-rose-500" : "")}>
                    {pnl == null || !account ? "Open" : formatMoney(pnl, account.currency, true)}
                  </span>
                </button>
              )
            })}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
