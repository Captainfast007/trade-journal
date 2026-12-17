import { Money, Pct, ProfitFactor, RValue } from "@/components/money"
import { Card } from "@/components/ui/card"
import { formatPct } from "@/lib/format"
import type { CurrencyBook, KpiSet } from "@/lib/analytics"

function Stack({
  books,
  render,
}: {
  books: CurrencyBook[]
  render: (book: CurrencyBook) => React.ReactNode
}) {
  if (!books.length) return <span className="text-muted-foreground">—</span>
  return (
    <span className="flex flex-col gap-0.5">
      {books.map((book) => (
        <span key={book.currency}>{render(book)}</span>
      ))}
    </span>
  )
}

export function KpiStrip({ books, combined }: { books: CurrencyBook[]; combined: KpiSet }) {
  const items: { label: string; value: React.ReactNode; hint?: string }[] = [
    {
      label: "Net P&L",
      value: (
        <Stack books={books} render={(book) => <Money value={book.kpis.netPnl} currency={book.currency} sign />} />
      ),
    },
    {
      label: "Return",
      hint: "on starting capital",
      value: <Stack books={books} render={(book) => <Pct value={book.returnPct} sign />} />,
    },
    {
      label: "Win rate",
      hint: combined.closed ? `${combined.wins}W ${combined.losses}L ${combined.breakeven}BE` : "No closed trades",
      value: <span className="num">{formatPct(combined.winRate == null ? null : combined.winRate * 100)}</span>,
    },
    {
      label: "Profit factor",
      value: (
        <Stack books={books} render={(book) => <ProfitFactor value={book.kpis.profitFactor} />} />
      ),
    },
    {
      label: "Expectancy",
      hint: combined.expectancyR == null ? undefined : "per trade, and in R",
      value: (
        <span className="flex flex-col gap-0.5">
          <Stack books={books} render={(book) => <Money value={book.kpis.expectancy ?? 0} currency={book.currency} sign />} />
          <RValue value={combined.expectancyR} />
        </span>
      ),
    },
    {
      label: "Avg R",
      hint: combined.rSample ? `${combined.rSample} trades with a stop` : "Needs a stop",
      value: <RValue value={combined.avgR} />,
    },
    {
      label: "Max drawdown",
      value: <Stack books={books} render={(book) => <span className="num text-rose-500">{formatPct(book.maxDrawdownPct)}</span>} />,
    },
    {
      label: "Max losing streak",
      hint: combined.maxWinningStreak ? `best winning streak ${combined.maxWinningStreak}` : undefined,
      value: <span className="num">{combined.maxLosingStreak}</span>,
    },
  ]

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((item) => (
        <Card key={item.label} className="border border-border shadow-none ring-0">
          <div className="flex flex-col gap-1 px-4">
            <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              {item.label}
            </span>
            <span className="text-xl leading-tight font-medium">{item.value}</span>
            {item.hint ? <span className="text-[11px] text-muted-foreground">{item.hint}</span> : null}
          </div>
        </Card>
      ))}
    </div>
  )
}
