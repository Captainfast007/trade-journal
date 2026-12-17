"use client"

import { useRouter } from "next/navigation"
import { formatPct } from "@/lib/format"
import type { StrategyStat } from "@/lib/analytics"
import { Money, Pct, ProfitFactor, RValue } from "@/components/money"

function moneyCell(stat: StrategyStat, pick: (book: StrategyStat["books"][number]) => number | null) {
  if (!stat.books.length) return <span className="text-muted-foreground">—</span>
  return (
    <span className="flex flex-col">
      {stat.books.map((book) => {
        const value = pick(book)
        return (
          <Money
            key={book.currency}
            value={value ?? 0}
            currency={book.currency}
            sign
          />
        )
      })}
    </span>
  )
}

export function StrategyTable({ rows, compact = false }: { rows: StrategyStat[]; compact?: boolean }) {
  const router = useRouter()
  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-[960px] text-left text-sm">
        <thead className="text-[11px] tracking-wide text-muted-foreground uppercase">
          <tr className="border-b border-border">
            {[
              "Strategy",
              "Trades",
              "W / L / BE",
              "Net P&L",
              "Return",
              "Win rate",
              "Profit factor",
              "Max lose",
              "Max win",
              "Expectancy",
              "Exp. R",
              "Avg R",
              "Payoff",
              "Max DD",
              "Checklist",
            ]
              .slice(0, compact ? 8 : 15)
              .map((label) => (
                <th key={label} className="px-3 py-2 font-medium whitespace-nowrap">
                  {label}
                </th>
              ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={15} className="px-3 py-8 text-center text-muted-foreground">
                No strategy trades in this filter.
              </td>
            </tr>
          ) : (
            rows.map((row) => {
              const cells = [
                <span key="name" className="font-medium">{row.playbook.name}</span>,
                <span key="n" className="num">{row.kpis.closed}<span className="text-muted-foreground">/{row.kpis.total}</span></span>,
                <span key="w" className="num">{row.kpis.wins} / {row.kpis.losses} / {row.kpis.breakeven}</span>,
                <span key="pnl">{moneyCell(row, (book) => book.kpis.netPnl)}</span>,
                <span key="ret" className="flex flex-col">{row.books.map((book) => <Pct key={book.currency} value={book.returnPct} sign />)}</span>,
                <span key="wr" className="num">{formatPct(row.kpis.winRate == null ? null : row.kpis.winRate * 100)}</span>,
                <ProfitFactor key="pf" value={row.books[0]?.kpis.profitFactor ?? row.kpis.profitFactor} />,
                <span key="ls" className="num">{row.kpis.maxLosingStreak}</span>,
                <span key="ws" className="num">{row.kpis.maxWinningStreak}</span>,
                <span key="ex">{moneyCell(row, (book) => book.kpis.expectancy)}</span>,
                <RValue key="er" value={row.kpis.expectancyR} />,
                <RValue key="ar" value={row.kpis.avgR} />,
                <span key="pay" className="num">{row.kpis.payoffRatio == null ? "—" : row.kpis.payoffRatio.toFixed(2)}</span>,
                <span key="dd" className="num text-rose-500">{row.books.length ? row.books.map((book) => formatPct(book.maxDrawdownPct)).join(" · ") : "—"}</span>,
                <span key="ck" className="num">{formatPct(row.kpis.checklistAdherence == null ? null : row.kpis.checklistAdherence * 100)}</span>,
              ]
              return (
                <tr
                  key={row.playbook.id}
                  className="cursor-pointer border-b border-border last:border-0 hover:bg-muted/40"
                  onClick={() => router.push(`/playbook/${row.playbook.id}`)}
                >
                  {cells.slice(0, compact ? 8 : 15).map((cell, index) => (
                    <td key={index} className="px-3 py-2.5 align-top whitespace-nowrap">
                      {cell}
                    </td>
                  ))}
                </tr>
              )
            })
          )}
        </tbody>
      </table>
    </div>
  )
}
