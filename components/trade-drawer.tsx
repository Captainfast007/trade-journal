"use client"

import { useEffect, useMemo, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import { fromDatetimeLocalValue, toDatetimeLocalValue } from "@/lib/dates"
import { formatMoney, formatPct, formatR, toneClass } from "@/lib/format"
import { useJournal } from "@/lib/store"
import { netPnl, rMultiple, tradeReturnPct } from "@/lib/trade-math"
import type { ChecklistResult, Direction, Trade } from "@/lib/types"
import { cn } from "@/lib/utils"

const SYMBOLS = [
  "RELIANCE",
  "NIFTY",
  "BANKNIFTY",
  "HDFCBANK",
  "ICICIBANK",
  "TCS",
  "INFY",
  "SBIN",
  "LT",
  "TATAMOTORS",
  "BAJFINANCE",
  "HINDUNILVR",
  "EURUSD",
  "GBPUSD",
  "AUDUSD",
  "USDJPY",
  "GBPJPY",
]

type Draft = {
  accountId: string
  symbol: string
  direction: Direction
  entryLocal: string
  exitLocal: string
  open: boolean
  entryPrice: string
  exitPrice: string
  stopLoss: string
  takeProfit: string
  quantity: string
  fees: string
  playbookId: string
  checklist: ChecklistResult[]
  tagIds: string[]
  notes: string
}

function blank(accountId: string, when: Date): Draft {
  const local = toDatetimeLocalValue(when.toISOString())
  return {
    accountId,
    symbol: "",
    direction: "long",
    entryLocal: local,
    exitLocal: "",
    open: false,
    entryPrice: "",
    exitPrice: "",
    stopLoss: "",
    takeProfit: "",
    quantity: "",
    fees: "0",
    playbookId: "",
    checklist: [],
    tagIds: [],
    notes: "",
  }
}

function fromTrade(trade: Trade): Draft {
  return {
    accountId: trade.accountId,
    symbol: trade.symbol,
    direction: trade.direction,
    entryLocal: toDatetimeLocalValue(trade.entryAt),
    exitLocal: toDatetimeLocalValue(trade.exitAt),
    open: trade.exitAt == null || trade.exitPrice == null,
    entryPrice: String(trade.entryPrice),
    exitPrice: trade.exitPrice == null ? "" : String(trade.exitPrice),
    stopLoss: trade.stopLoss == null ? "" : String(trade.stopLoss),
    takeProfit: trade.takeProfit == null ? "" : String(trade.takeProfit),
    quantity: String(trade.quantity),
    fees: String(trade.fees ?? 0),
    playbookId: trade.playbookId ?? "",
    checklist: trade.checklist,
    tagIds: trade.tagIds,
    notes: trade.notes,
  }
}

function num(value: string): number | null {
  if (value.trim() === "") return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

export function TradeDrawer() {
  const journal = useJournal()
  const { drawer, closeTradeDrawer, accounts, playbooks, tags, trades, saveTrade, chartPreview, resolveChartUrl } =
    journal
  const editing = trades.find((trade) => trade.id === drawer.tradeId) ?? null
  const [draft, setDraft] = useState<Draft | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!drawer.open) return
    const activeAccounts = accounts.filter((account) => !account.archived)
    const accountId =
      editing?.accountId ??
      drawer.accountId ??
      (journal.selectedAccountId !== "all" ? journal.selectedAccountId : activeAccounts[0]?.id ?? "")
    setDraft(editing ? fromTrade(editing) : blank(accountId, new Date()))
    setFile(null)
    setError(null)
    setPreview(editing ? chartPreview(editing) : null)
    if (editing?.chartPath && !chartPreview(editing)) {
      void resolveChartUrl(editing).then((url) => setPreview(url))
    }
  }, [drawer.open, drawer.tradeId, drawer.accountId])

  const live = useMemo(() => {
    if (!draft) return null
    const entry = num(draft.entryPrice)
    const quantity = num(draft.quantity)
    if (entry == null || quantity == null) return null
    const probe: Trade = {
      id: "draft",
      accountId: draft.accountId,
      playbookId: draft.playbookId || null,
      symbol: draft.symbol || "—",
      direction: draft.direction,
      entryAt: fromDatetimeLocalValue(draft.entryLocal) ?? new Date(0).toISOString(),
      exitAt: draft.open ? null : fromDatetimeLocalValue(draft.exitLocal),
      entryPrice: entry,
      exitPrice: draft.open ? null : num(draft.exitPrice),
      stopLoss: num(draft.stopLoss),
      takeProfit: num(draft.takeProfit),
      quantity,
      fees: num(draft.fees) ?? 0,
      notes: "",
      checklist: [],
      tagIds: [],
      chartPath: null,
      chartDataUrl: null,
      createdAt: "",
      updatedAt: "",
    }
    return probe
  }, [draft])

  const account = accounts.find((item) => item.id === draft?.accountId)
  const pnl = live ? netPnl(live) : null
  const ret = live ? tradeReturnPct(live) : null
  const r = live ? rMultiple(live) : null

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!draft) return
    const entryPrice = num(draft.entryPrice)
    const quantity = num(draft.quantity)
    const entryAt = fromDatetimeLocalValue(draft.entryLocal)
    if (!draft.accountId) return setError("Choose a demo account.")
    if (!draft.symbol.trim()) return setError("Enter a symbol.")
    if (!entryAt) return setError("Entry time is required.")
    if (entryPrice == null || entryPrice <= 0) return setError("Entry price must be greater than zero.")
    if (quantity == null || quantity <= 0) return setError("Quantity must be greater than zero.")
    const exitPrice = draft.open ? null : num(draft.exitPrice)
    const exitAt = draft.open ? null : fromDatetimeLocalValue(draft.exitLocal)
    if (!draft.open && (exitPrice == null || exitPrice <= 0 || !exitAt)) {
      return setError("Closed trades need an exit time and exit price, or mark the trade open.")
    }
    const fees = num(draft.fees) ?? 0
    if (fees < 0) return setError("Fees cannot be negative.")
    const now = new Date().toISOString()
    const trade: Trade = {
      id: editing?.id ?? crypto.randomUUID(),
      accountId: draft.accountId,
      playbookId: draft.playbookId || null,
      symbol: draft.symbol.trim().toUpperCase(),
      direction: draft.direction,
      entryAt,
      exitAt,
      entryPrice,
      exitPrice,
      stopLoss: num(draft.stopLoss),
      takeProfit: num(draft.takeProfit),
      quantity,
      fees,
      notes: draft.notes,
      checklist: draft.checklist,
      tagIds: draft.tagIds,
      chartPath: editing?.chartPath ?? null,
      chartDataUrl: editing?.chartDataUrl ?? null,
      createdAt: editing?.createdAt ?? now,
      updatedAt: now,
    }
    setSaving(true)
    setError(null)
    try {
      await saveTrade(trade, file)
      closeTradeDrawer()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the trade.")
    } finally {
      setSaving(false)
    }
  }

  function applyPlaybook(playbookId: string) {
    const playbook = playbooks.find((item) => item.id === playbookId)
    setDraft((current) => {
      if (!current) return current
      const previous = new Map(current.checklist.map((item) => [item.id, item.checked]))
      return {
        ...current,
        playbookId,
        checklist: playbook
          ? playbook.checklist.map((item) => ({
              id: item.id,
              label: item.label,
              checked: previous.get(item.id) ?? false,
            }))
          : [],
      }
    })
  }

  return (
    <Sheet open={drawer.open} onOpenChange={(open) => !open && closeTradeDrawer()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{editing ? `Edit ${editing.symbol}` : "Log trade"}</SheetTitle>
        </SheetHeader>
        {draft ? (
          <form onSubmit={onSubmit} className="flex flex-col gap-4 px-4 pb-6">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-muted/30 p-3">
              <Stat label="Net P&L" value={pnl == null || !account ? "—" : formatMoney(pnl, account.currency, true)} tone={pnl} />
              <Stat label="Return" value={formatPct(ret, true)} tone={ret} />
              <Stat label="R-multiple" value={formatR(r)} tone={r} />
              <Stat
                label="Status"
                value={draft.open ? "Open" : pnl == null ? "—" : pnl > 0 ? "Win" : pnl < 0 ? "Loss" : "Breakeven"}
                tone={draft.open ? null : pnl}
              />
            </div>
            <Field label="Demo account">
              <select
                className={selectClass}
                value={draft.accountId}
                onChange={(event) => setDraft({ ...draft, accountId: event.target.value })}
              >
                <option value="">Select account</option>
                {accounts
                  .filter((item) => !item.archived || item.id === draft.accountId)
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} ({item.currency})
                    </option>
                  ))}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Symbol">
                <Input
                  list="meridian-symbols"
                  value={draft.symbol}
                  onChange={(event) => setDraft({ ...draft, symbol: event.target.value.toUpperCase() })}
                  placeholder="RELIANCE"
                />
                <datalist id="meridian-symbols">
                  {SYMBOLS.map((symbol) => (
                    <option key={symbol} value={symbol} />
                  ))}
                </datalist>
              </Field>
              <Field label="Direction">
                <div className="grid grid-cols-2 gap-1">
                  {(["long", "short"] as const).map((direction) => (
                    <Button
                      key={direction}
                      type="button"
                      variant={draft.direction === direction ? "default" : "outline"}
                      onClick={() => setDraft({ ...draft, direction })}
                    >
                      {direction === "long" ? "Long" : "Short"}
                    </Button>
                  ))}
                </div>
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Entry time">
                <Input
                  type="datetime-local"
                  value={draft.entryLocal}
                  onChange={(event) => setDraft({ ...draft, entryLocal: event.target.value })}
                />
              </Field>
              <Field label="Exit time">
                <Input
                  type="datetime-local"
                  disabled={draft.open}
                  value={draft.open ? "" : draft.exitLocal}
                  onChange={(event) => setDraft({ ...draft, exitLocal: event.target.value })}
                />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={draft.open}
                onCheckedChange={(checked) => setDraft({ ...draft, open: checked })}
              />
              Position is still open
            </label>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Entry price">
                <Input inputMode="decimal" value={draft.entryPrice} onChange={(event) => setDraft({ ...draft, entryPrice: event.target.value })} />
              </Field>
              <Field label="Exit price">
                <Input inputMode="decimal" disabled={draft.open} value={draft.open ? "" : draft.exitPrice} onChange={(event) => setDraft({ ...draft, exitPrice: event.target.value })} />
              </Field>
              <Field label="Stop loss">
                <Input inputMode="decimal" value={draft.stopLoss} onChange={(event) => setDraft({ ...draft, stopLoss: event.target.value })} />
              </Field>
              <Field label="Take profit">
                <Input inputMode="decimal" value={draft.takeProfit} onChange={(event) => setDraft({ ...draft, takeProfit: event.target.value })} />
              </Field>
              <Field label="Quantity / value per point" hint="P&L = price change × quantity, in the account currency. For NIFTY futures use the point value (for example 75).">
                <Input inputMode="decimal" value={draft.quantity} onChange={(event) => setDraft({ ...draft, quantity: event.target.value })} />
              </Field>
              <Field label="Fees">
                <Input inputMode="decimal" value={draft.fees} onChange={(event) => setDraft({ ...draft, fees: event.target.value })} />
              </Field>
            </div>
            <Field label="Playbook">
              <select className={selectClass} value={draft.playbookId} onChange={(event) => applyPlaybook(event.target.value)}>
                <option value="">No playbook</option>
                {playbooks
                  .filter((playbook) => !playbook.archived || playbook.id === draft.playbookId)
                  .map((playbook) => (
                    <option key={playbook.id} value={playbook.id}>
                      {playbook.name}
                    </option>
                  ))}
              </select>
            </Field>
            {draft.checklist.length ? (
              <div className="flex flex-col gap-2 rounded-xl border border-border p-3">
                <div className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Pre-trade checklist</div>
                {draft.checklist.map((item) => (
                  <label key={item.id} className="flex items-start gap-2 text-sm">
                    <Checkbox
                      checked={item.checked}
                      onCheckedChange={(checked) =>
                        setDraft({
                          ...draft,
                          checklist: draft.checklist.map((entry) =>
                            entry.id === item.id ? { ...entry, checked } : entry
                          ),
                        })
                      }
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            ) : null}
            <div className="flex flex-col gap-2">
              <div className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Tags</div>
              <div className="flex flex-wrap gap-1.5">
                {tags.map((tag) => {
                  const on = draft.tagIds.includes(tag.id)
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          tagIds: on ? draft.tagIds.filter((id) => id !== tag.id) : [...draft.tagIds, tag.id],
                        })
                      }
                    >
                      <Badge variant={on ? "default" : "outline"}>{tag.name}</Badge>
                    </button>
                  )
                })}
              </div>
            </div>
            <Field label="Notes">
              <Textarea rows={4} value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} />
            </Field>
            <Field label="TradingView screenshot" hint="PNG, JPEG, or WebP. Demo mode keeps files up to 350KB in this browser.">
              <Input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(event) => {
                  const next = event.target.files?.[0] ?? null
                  setFile(next)
                  setPreview(next ? URL.createObjectURL(next) : editing ? chartPreview(editing) : null)
                }}
              />
            </Field>
            {preview ? (
              // User-supplied chart screenshot. next/image does not accept local object URLs.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="Chart preview" className="max-h-48 w-full rounded-lg border border-border object-contain" />
            ) : null}
            {error ? <p className="text-sm text-rose-500">{error}</p> : null}
            <Button type="submit" disabled={saving} className="bg-emerald-600 text-white hover:bg-emerald-500">
              {saving ? "Saving…" : editing ? "Save changes" : "Log trade"}
            </Button>
          </form>
        ) : null}
      </SheetContent>
    </Sheet>
  )
}

function Field({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
      <span>{label}</span>
      {children}
      {hint ? <span className="font-normal leading-4">{hint}</span> : null}
    </label>
  )
}

function Stat({ label, value, tone }: { label: string; value: string; tone: number | null }) {
  return (
    <div>
      <div className="text-[11px] tracking-wide text-muted-foreground uppercase">{label}</div>
      <div className={cn("num text-base font-medium", toneClass(tone))}>{value}</div>
    </div>
  )
}

const selectClass =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
