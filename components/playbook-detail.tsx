"use client"

import { useMemo } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { EquityChart } from "@/components/equity-chart"
import { Money, Pct, ProfitFactor, RValue } from "@/components/money"
import { LoadingBlock } from "@/components/shell"
import { TradeTable } from "@/components/trade-table"
import { Card } from "@/components/ui/card"
import { filterTrades, scopedAccounts, strategyStats } from "@/lib/analytics"
import { formatPct } from "@/lib/format"
import { useJournal } from "@/lib/store"

export function PlaybookDetail() {
  const params = useParams<{ id: string }>()
  const journal = useJournal()
  const playbook = journal.playbooks.find((item) => item.id === params.id)

  const stat = useMemo(() => {
    if (!playbook || !journal.today) return null
    const accounts = scopedAccounts(journal.accounts, journal.selectedAccountId)
    const { inRange, before } = filterTrades(journal.trades, {
      accountIds: accounts.map((account) => account.id),
      playbookId: playbook.id,
      start: null,
      end: null,
    })
    return strategyStats([playbook], accounts, inRange, before)[0] ?? null
  }, [playbook, journal.today, journal.accounts, journal.selectedAccountId, journal.trades])

  if (!journal.ready) return <LoadingBlock />
  if (!playbook || !stat) {
    return (
      <div className="text-sm text-muted-foreground">
        Strategy not found. <Link href="/playbook" className="underline">Back to the playbook</Link>
      </div>
    )
  }

  const perAccount = scopedAccounts(journal.accounts, "all")
    .map((account) => {
      const { inRange, before } = filterTrades(journal.trades, {
        accountIds: [account.id],
        playbookId: playbook.id,
        start: null,
        end: null,
      })
      const row = strategyStats([playbook], [account], inRange, before)[0]
      return row && row.kpis.total > 0 ? { account, row } : null
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item))

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-5">
      <div>
        <Link href="/playbook" className="text-xs text-muted-foreground hover:text-foreground">
          Playbook
        </Link>
        <h1 className="mt-1 text-2xl font-medium tracking-tight">{playbook.name}</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">{playbook.description}</p>
      </div>
      <div className="grid gap-3 lg:grid-cols-3">
        <Rule title="Market focus" body={playbook.marketFocus} />
        <Rule title="Entry" body={playbook.entryRules} />
        <Rule title="Exit" body={playbook.exitRules} />
      </div>
      <Card className="border border-border shadow-none ring-0">
        <div className="px-4">
          <h2 className="text-sm font-medium">Risk rules</h2>
          <p className="mt-1 text-sm text-muted-foreground">{playbook.riskRules}</p>
          <ul className="mt-3 flex flex-col gap-1 text-sm">
            {playbook.checklist.map((item) => (
              <li key={item.id} className="flex gap-2">
                <span className="text-muted-foreground">☐</span>
                {item.label}
              </li>
            ))}
          </ul>
        </div>
      </Card>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Metric label="Net P&L" value={stat.books.map((book) => <Money key={book.currency} value={book.kpis.netPnl} currency={book.currency} sign />)} />
        <Metric label="Return" value={stat.books.map((book) => <Pct key={book.currency} value={book.returnPct} sign />)} />
        <Metric label="Win rate" value={<span className="num">{formatPct(stat.kpis.winRate == null ? null : stat.kpis.winRate * 100)}</span>} />
        <Metric label="Profit factor" value={<ProfitFactor value={stat.books[0]?.kpis.profitFactor ?? stat.kpis.profitFactor} />} />
        <Metric label="Max losing streak" value={<span className="num">{stat.kpis.maxLosingStreak}</span>} />
        <Metric label="Max winning streak" value={<span className="num">{stat.kpis.maxWinningStreak}</span>} />
        <Metric label="Avg R" value={<RValue value={stat.kpis.avgR} />} />
        <Metric label="Checklist" value={<span className="num">{formatPct(stat.kpis.checklistAdherence == null ? null : stat.kpis.checklistAdherence * 100)}</span>} />
      </div>
      {stat.books[0] ? (
        <Card className="border border-border shadow-none ring-0">
          <div className="px-4">
            <h2 className="text-sm font-medium">Strategy equity</h2>
            <p className="text-xs text-muted-foreground">Starting capital of the accounts that traded this setup, plus only this strategy&apos;s P&L.</p>
          </div>
          <div className="px-2 pb-3">
            <EquityChart points={stat.books[0].equity} currency={stat.books[0].currency} />
          </div>
        </Card>
      ) : null}
      <section>
        <h2 className="mb-2 text-sm font-medium">Per account</h2>
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-sm">
            <thead className="text-left text-[11px] tracking-wide text-muted-foreground uppercase">
              <tr className="border-b border-border">
                {["Account", "Trades", "Net P&L", "Win rate", "Profit factor", "Max DD"].map((label) => (
                  <th key={label} className="px-3 py-2 font-medium">{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {perAccount.map(({ account, row }) => (
                <tr key={account.id} className="border-b border-border last:border-0">
                  <td className="px-3 py-2">{account.name}</td>
                  <td className="num px-3 py-2">{row.kpis.closed}</td>
                  <td className="px-3 py-2"><Money value={row.kpis.netPnl} currency={account.currency} sign /></td>
                  <td className="num px-3 py-2">{formatPct(row.kpis.winRate == null ? null : row.kpis.winRate * 100)}</td>
                  <td className="px-3 py-2"><ProfitFactor value={row.kpis.profitFactor} /></td>
                  <td className="num px-3 py-2">{formatPct(row.books[0]?.maxDrawdownPct ?? 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section>
        <h2 className="mb-2 text-sm font-medium">Trades</h2>
        <TradeTable
          trades={stat.trades}
          accounts={journal.accounts}
          playbooks={journal.playbooks}
          tags={journal.tags}
          onOpen={(tradeId) => journal.openTradeDrawer({ tradeId })}
        />
      </section>
    </div>
  )
}

function Rule({ title, body }: { title: string; body: string }) {
  return (
    <Card className="border border-border shadow-none ring-0">
      <div className="px-4">
        <h2 className="text-sm font-medium">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{body}</p>
      </div>
    </Card>
  )
}

function Metric({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border px-3 py-2">
      <div className="text-[11px] tracking-wide text-muted-foreground uppercase">{label}</div>
      <div className="text-sm font-medium">{value}</div>
    </div>
  )
}
