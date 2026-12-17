"use client"

import { useMemo, useState } from "react"
import { LoadingBlock } from "@/components/shell"
import { StrategyTable } from "@/components/strategy-table"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import { filterTrades, scopedAccounts, strategyStats } from "@/lib/analytics"
import { useJournal } from "@/lib/store"
import type { Playbook } from "@/lib/types"

export default function PlaybookPage() {
  const journal = useJournal()
  const [editing, setEditing] = useState<Playbook | null>(null)
  const [creating, setCreating] = useState(false)
  const rows = useMemo(() => {
    if (!journal.today) return []
    const accounts = scopedAccounts(journal.accounts, journal.selectedAccountId)
    const { inRange, before } = filterTrades(journal.trades, {
      accountIds: accounts.map((account) => account.id),
      start: null,
      end: null,
    })
    return strategyStats(journal.playbooks, accounts, inRange, before)
  }, [journal.today, journal.accounts, journal.selectedAccountId, journal.trades, journal.playbooks])

  if (!journal.ready) return <LoadingBlock />
  const accountName =
    journal.selectedAccountId === "all"
      ? "all active accounts"
      : journal.accounts.find((account) => account.id === journal.selectedAccountId)?.name

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-medium tracking-tight">Playbook</h1>
          <p className="text-sm text-muted-foreground">
            Strategy rules and a full KPI comparison for {accountName}. Change the account in the top bar to rescope every row.
          </p>
        </div>
        <Button onClick={() => setCreating(true)}>New strategy</Button>
      </div>
      <StrategyTable rows={rows} />
      <div className="grid gap-3 md:grid-cols-3">
        {journal.playbooks
          .filter((playbook) => !playbook.archived)
          .map((playbook) => (
            <div
              key={playbook.id}
              role="button"
              tabIndex={0}
              onClick={() => setEditing(playbook)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault()
                  setEditing(playbook)
                }
              }}
              className="rounded-xl border border-border p-4 text-left hover:bg-muted/40"
            >
              <div className="font-medium">{playbook.name}</div>
              <p className="mt-1 line-clamp-3 text-sm text-muted-foreground">{playbook.description}</p>
              <div className="mt-3 text-xs text-muted-foreground">{playbook.checklist.length} checklist items</div>
            </div>
          ))}
      </div>
      <PlaybookForm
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

function PlaybookForm({
  open,
  initial,
  onClose,
}: {
  open: boolean
  initial: Playbook | null
  onClose: () => void
}) {
  const journal = useJournal()
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [marketFocus, setMarketFocus] = useState("")
  const [entryRules, setEntryRules] = useState("")
  const [exitRules, setExitRules] = useState("")
  const [riskRules, setRiskRules] = useState("")
  const [items, setItems] = useState<string[]>([""])
  const [error, setError] = useState<string | null>(null)
  const [formKey, setFormKey] = useState("")
  const key = `${open}:${initial?.id ?? "new"}`
  if (open && formKey !== key) {
    setFormKey(key)
    setName(initial?.name ?? "")
    setDescription(initial?.description ?? "")
    setMarketFocus(initial?.marketFocus ?? "")
    setEntryRules(initial?.entryRules ?? "")
    setExitRules(initial?.exitRules ?? "")
    setRiskRules(initial?.riskRules ?? "")
    setItems(initial?.checklist.map((item) => item.label) ?? [""])
    setError(null)
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!name.trim()) return setError("Name is required.")
    const checklist = items
      .map((label) => label.trim())
      .filter(Boolean)
      .map((label, index) => ({
        id: initial?.checklist[index]?.id ?? crypto.randomUUID(),
        label,
      }))
    const now = new Date().toISOString()
    try {
      await journal.savePlaybook({
        id: initial?.id ?? crypto.randomUUID(),
        name: name.trim(),
        description: description.trim(),
        marketFocus: marketFocus.trim(),
        entryRules: entryRules.trim(),
        exitRules: exitRules.trim(),
        riskRules: riskRules.trim(),
        checklist,
        archived: initial?.archived ?? false,
        createdAt: initial?.createdAt ?? now,
        updatedAt: now,
      })
      onClose()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the playbook.")
    }
  }

  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{initial ? "Edit strategy" : "New strategy"}</SheetTitle>
        </SheetHeader>
        <form onSubmit={submit} className="flex flex-col gap-3 px-4 pb-6">
          <label className="text-xs text-muted-foreground">
            Name
            <Input className="mt-1" value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <label className="text-xs text-muted-foreground">
            Description
            <Textarea className="mt-1" value={description} onChange={(event) => setDescription(event.target.value)} />
          </label>
          <label className="text-xs text-muted-foreground">
            Market focus
            <Input className="mt-1" value={marketFocus} onChange={(event) => setMarketFocus(event.target.value)} />
          </label>
          <label className="text-xs text-muted-foreground">
            Entry rules
            <Textarea className="mt-1" value={entryRules} onChange={(event) => setEntryRules(event.target.value)} />
          </label>
          <label className="text-xs text-muted-foreground">
            Exit rules
            <Textarea className="mt-1" value={exitRules} onChange={(event) => setExitRules(event.target.value)} />
          </label>
          <label className="text-xs text-muted-foreground">
            Risk rules
            <Textarea className="mt-1" value={riskRules} onChange={(event) => setRiskRules(event.target.value)} />
          </label>
          <div className="flex flex-col gap-2">
            <div className="text-xs text-muted-foreground">Checklist</div>
            {items.map((item, index) => (
              <Input
                key={index}
                value={item}
                placeholder={`Item ${index + 1}`}
                onChange={(event) => setItems(items.map((value, itemIndex) => (itemIndex === index ? event.target.value : value)))}
              />
            ))}
            <Button type="button" variant="outline" onClick={() => setItems([...items, ""])}>
              Add checklist item
            </Button>
          </div>
          {initial ? (
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                void journal
                  .savePlaybook({ ...initial, archived: !initial.archived, updatedAt: new Date().toISOString() })
                  .then(onClose)
              }
            >
              {initial.archived ? "Restore strategy" : "Archive strategy"}
            </Button>
          ) : null}
          {error ? <p className="text-sm text-rose-500">{error}</p> : null}
          <Button type="submit">{initial ? "Save strategy" : "Create strategy"}</Button>
        </form>
      </SheetContent>
    </Sheet>
  )
}
