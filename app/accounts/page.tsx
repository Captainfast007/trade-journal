"use client"

import { useMemo, useState } from "react"
import { EquityChart } from "@/components/equity-chart"
import { LoadingBlock } from "@/components/shell"
import { TradeTable } from "@/components/trade-table"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { buildBooks, filterTrades, summarize } from "@/lib/analytics"
import { formatPct } from "@/lib/format"
import { Money, Pct, ProfitFactor } from "@/components/money"
import { useJournal } from "@/lib/store"
import type { Currency, DemoAccount } from "@/lib/types"

export default function AccountsPage() {
  const journal = useJournal()
  const [showArchived, setShowArchived] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editing, setEditing] = useState<DemoAccount | null>(null)
  const [creating, setCreating] = useState(false)

  const visible = journal.accounts.filter((account) => showArchived || !account.archived)
  const selected =
    visible.find((account) => account.id === selectedId) ??
    visible.find((account) => account.id === journal.selectedAccountId) ??
    visible[0] ??
    null

  const detail = useMemo(() => {
    if (!selected) return null
    const { inRange, before } = filterTrades(journal.trades, {
      accountIds: [selected.id],
      start: null,
      end: null,
    })
    const books = buildBooks([selected], inRange, before)
    return { trades: inRange, book: books[0], kpis: summarize(inRange) }
  }, [selected, journal.trades])

  if (!journal.ready) return <LoadingBlock />

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-medium tracking-tight">Demo accounts</h1>
          <p className="text-sm text-muted-foreground">
            Paper books with their own currency, starting capital, and risk budget.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => setShowArchived((value) => !value)}>
            {showArchived ? "Hide archived" : "Show archived"}
          </Button>
          <Button onClick={() => setCreating(true)}>New account</Button>
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {visible.map((account) => {
          const { inRange } = filterTrades(journal.trades, {
            accountIds: [account.id],
            start: null,
            end: null,
          })
          const kpis = summarize(inRange)
          const active = selected?.id === account.id
          return (
            <div
              key={account.id}
              role="button"
              tabIndex={0}
              onClick={() => setSelectedId(account.id)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault()
                  setSelectedId(account.id)
                }
              }}
              className="text-left"
            >
              <Card className={`h-full border shadow-none ring-0 ${active ? "border-foreground/40" : "border-border"}`}>
                <div className="flex flex-col gap-2 px-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-medium">{account.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {account.market} · {account.currency}
                        {account.archived ? " · archived" : ""}
                      </div>
                    </div>
                    <span className="num text-xs text-muted-foreground">{account.riskPerTradePct}% risk</span>
                  </div>
                  <div className="num text-lg">
                    <Money value={account.startingBalance + kpis.netPnl} currency={account.currency} />
                  </div>
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>
                      P&L <Money value={kpis.netPnl} currency={account.currency} sign />
                    </span>
                    <span>{kpis.open} open</span>
                  </div>
                </div>
              </Card>
            </div>
          )
        })}
      </div>
      {selected && detail?.book ? (
        <Card className="border border-border shadow-none ring-0">
          <div className="flex flex-wrap items-start justify-between gap-3 px-4">
            <div>
              <h2 className="text-lg font-medium">{selected.name}</h2>
              <p className="text-sm text-muted-foreground">
                Started at <Money value={selected.startingBalance} currency={selected.currency} /> · risk{" "}
                {selected.riskPerTradePct}% per trade
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setEditing(selected)}>
                Edit
              </Button>
              <Button
                variant="outline"
                onClick={() =>
                  void journal.saveAccount({
                    ...selected,
                    archived: !selected.archived,
                    updatedAt: new Date().toISOString(),
                  })
                }
              >
                {selected.archived ? "Restore" : "Archive"}
              </Button>
              <Button
                className="bg-emerald-600 text-white hover:bg-emerald-500"
                onClick={() => journal.openTradeDrawer({ accountId: selected.id })}
              >
                Log trade
              </Button>
            </div>
          </div>
          <div className="grid gap-3 px-4 sm:grid-cols-2 lg:grid-cols-4">
            <Mini label="Equity" value={<Money value={detail.book.currentEquity} currency={selected.currency} />} />
            <Mini label="Net P&L" value={<Money value={detail.kpis.netPnl} currency={selected.currency} sign />} />
            <Mini label="Return" value={<Pct value={detail.book.returnPct} sign />} />
            <Mini label="Win rate" value={<span className="num">{formatPct(detail.kpis.winRate == null ? null : detail.kpis.winRate * 100)}</span>} />
            <Mini label="Profit factor" value={<ProfitFactor value={detail.kpis.profitFactor} />} />
            <Mini label="Max drawdown" value={<span className="num text-rose-500">{formatPct(detail.book.maxDrawdownPct)}</span>} />
            <Mini label="Max losing streak" value={<span className="num">{detail.kpis.maxLosingStreak}</span>} />
            <Mini label="Open / closed" value={<span className="num">{detail.kpis.open} / {detail.kpis.closed}</span>} />
          </div>
          <div className="px-2 pb-2">
            <EquityChart points={detail.book.equity} currency={selected.currency} />
          </div>
          <div className="px-4 pb-4">
            <h3 className="mb-2 text-sm font-medium">Recent trades</h3>
            <TradeTable
              trades={[...detail.trades].sort((a, b) => (a.exitAt ?? a.entryAt) < (b.exitAt ?? b.entryAt) ? 1 : -1).slice(0, 8)}
              accounts={journal.accounts}
              playbooks={journal.playbooks}
              tags={journal.tags}
              onOpen={(tradeId) => journal.openTradeDrawer({ tradeId })}
            />
          </div>
        </Card>
      ) : (
        <p className="text-sm text-muted-foreground">Create a demo account to start logging trades.</p>
      )}
      <AccountForm
        open={creating || editing != null}
        initial={editing}
        onClose={() => {
          setCreating(false)
          setEditing(null)
        }}
      />
    </div>
  )
}

function Mini({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border px-3 py-2">
      <div className="text-[11px] tracking-wide text-muted-foreground uppercase">{label}</div>
      <div className="text-sm font-medium">{value}</div>
    </div>
  )
}

function AccountForm({
  open,
  initial,
  onClose,
}: {
  open: boolean
  initial: DemoAccount | null
  onClose: () => void
}) {
  const journal = useJournal()
  const [name, setName] = useState("")
  const [market, setMarket] = useState("")
  const [currency, setCurrency] = useState<Currency>("INR")
  const [balance, setBalance] = useState("")
  const [risk, setRisk] = useState("1")
  const [error, setError] = useState<string | null>(null)
  const [formKey, setFormKey] = useState("")

  const key = `${open}:${initial?.id ?? "new"}`
  if (open && formKey !== key) {
    setFormKey(key)
    setName(initial?.name ?? "")
    setMarket(initial?.market ?? "")
    setCurrency(initial?.currency ?? "INR")
    setBalance(initial ? String(initial.startingBalance) : "")
    setRisk(initial ? String(initial.riskPerTradePct) : "1")
    setError(null)
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const startingBalance = Number(balance)
    const riskPerTradePct = Number(risk)
    if (!name.trim() || !market.trim()) return setError("Name and market are required.")
    if (!Number.isFinite(startingBalance) || startingBalance <= 0) return setError("Starting balance must be positive.")
    if (!Number.isFinite(riskPerTradePct) || riskPerTradePct < 0 || riskPerTradePct > 100) {
      return setError("Risk per trade must be between 0 and 100.")
    }
    const now = new Date().toISOString()
    try {
      await journal.saveAccount({
        id: initial?.id ?? crypto.randomUUID(),
        name: name.trim(),
        market: market.trim(),
        currency,
        startingBalance,
        riskPerTradePct,
        archived: initial?.archived ?? false,
        createdAt: initial?.createdAt ?? now,
        updatedAt: now,
      })
      onClose()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the account.")
    }
  }

  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent side="right" className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{initial ? "Edit account" : "New demo account"}</SheetTitle>
        </SheetHeader>
        <form onSubmit={submit} className="flex flex-col gap-3 px-4 pb-6">
          <label className="text-xs text-muted-foreground">
            Name
            <Input className="mt-1" value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <label className="text-xs text-muted-foreground">
            Market / type
            <Input className="mt-1" value={market} onChange={(event) => setMarket(event.target.value)} placeholder="NSE intraday" />
          </label>
          <label className="text-xs text-muted-foreground">
            Currency
            <select className="mt-1 h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm" value={currency} onChange={(event) => setCurrency(event.target.value as Currency)}>
              <option value="INR">INR ₹</option>
              <option value="USD">USD $</option>
            </select>
          </label>
          <label className="text-xs text-muted-foreground">
            Starting balance
            <Input className="mt-1" inputMode="decimal" value={balance} onChange={(event) => setBalance(event.target.value)} />
          </label>
          <label className="text-xs text-muted-foreground">
            Risk per trade %
            <Input className="mt-1" inputMode="decimal" value={risk} onChange={(event) => setRisk(event.target.value)} />
          </label>
          {error ? <p className="text-sm text-rose-500">{error}</p> : null}
          <Button type="submit">{initial ? "Save account" : "Create account"}</Button>
        </form>
      </SheetContent>
    </Sheet>
  )
}
