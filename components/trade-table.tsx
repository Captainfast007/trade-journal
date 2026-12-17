"use client"

import { useMemo, useState } from "react"
import { flexRender, type SortingState } from "@tanstack/react-table"
import {
  getCoreRowModel,
  getSortedRowModel,
  useLegacyTable as useReactTable,
  type LegacyColumnDef as ColumnDef,
} from "@tanstack/react-table/legacy"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatDisplayDateTime } from "@/lib/dates"
import { formatMoney, formatR, toneClass } from "@/lib/format"
import { netPnl, outcome, rMultiple } from "@/lib/trade-math"
import type { DemoAccount, Playbook, Tag, Trade } from "@/lib/types"
import { cn } from "@/lib/utils"

export function TradeTable({
  trades,
  accounts,
  playbooks,
  tags,
  onOpen,
}: {
  trades: Trade[]
  accounts: DemoAccount[]
  playbooks: Playbook[]
  tags: Tag[]
  onOpen: (tradeId: string) => void
}) {
  const [sorting, setSorting] = useState<SortingState>([{ id: "when", desc: true }])
  const columns = useMemo<ColumnDef<Trade>[]>(
    () => [
      {
        id: "when",
        header: "When",
        accessorFn: (trade) => Date.parse(trade.exitAt ?? trade.entryAt),
        cell: ({ row }) => (
          <span className="num text-xs">{formatDisplayDateTime(row.original.exitAt ?? row.original.entryAt)}</span>
        ),
      },
      {
        accessorKey: "symbol",
        header: "Symbol",
        cell: ({ row }) => <span className="font-medium">{row.original.symbol}</span>,
      },
      {
        accessorKey: "direction",
        header: "Side",
        cell: ({ row }) => (
          <span className={row.original.direction === "long" ? "text-emerald-500" : "text-rose-500"}>
            {row.original.direction === "long" ? "Long" : "Short"}
          </span>
        ),
      },
      {
        id: "account",
        header: "Account",
        accessorFn: (trade) => accounts.find((account) => account.id === trade.accountId)?.name ?? "",
      },
      {
        id: "playbook",
        header: "Strategy",
        accessorFn: (trade) => playbooks.find((playbook) => playbook.id === trade.playbookId)?.name ?? "—",
      },
      {
        id: "pnl",
        header: "Net P&L",
        accessorFn: (trade) => netPnl(trade) ?? Number.NEGATIVE_INFINITY,
        cell: ({ row }) => {
          const pnl = netPnl(row.original)
          const account = accounts.find((item) => item.id === row.original.accountId)
          if (pnl == null || !account) return <span className="text-muted-foreground">Open</span>
          return <span className={cn("num", toneClass(pnl))}>{formatMoney(pnl, account.currency, true)}</span>
        },
      },
      {
        id: "r",
        header: "R",
        accessorFn: (trade) => rMultiple(trade) ?? Number.NEGATIVE_INFINITY,
        cell: ({ row }) => {
          const value = rMultiple(row.original)
          return <span className={cn("num", toneClass(value))}>{outcome(row.original) === "open" ? "—" : formatR(value)}</span>
        },
      },
      {
        id: "tags",
        header: "Tags",
        enableSorting: false,
        cell: ({ row }) => (
          <span className="flex max-w-56 flex-wrap gap-1">
            {row.original.tagIds.slice(0, 3).map((id) => {
              const tag = tags.find((item) => item.id === id)
              return tag ? (
                <Badge key={id} variant="outline">
                  {tag.name}
                </Badge>
              ) : null
            })}
          </span>
        ),
      },
    ],
    [accounts, playbooks, tags]
  )

  const table = useReactTable({
    data: trades,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  })

  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id}>
              {group.headers.map((header) => (
                <TableHead key={header.id}>
                  {header.isPlaceholder ? null : header.column.getCanSort() ? (
                    <button
                      type="button"
                      className="inline-flex items-center gap-1"
                      onClick={header.column.getToggleSortingHandler()}
                    >
                      {flexRender(header.column.columnDef.header, header.getContext())}
                      <span className="text-[10px] text-muted-foreground">
                        {{ asc: "↑", desc: "↓" }[header.column.getIsSorted() as string] ?? ""}
                      </span>
                    </button>
                  ) : (
                    flexRender(header.column.columnDef.header, header.getContext())
                  )}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.length ? (
            table.getRowModel().rows.map((row) => (
              <TableRow key={row.id} className="cursor-pointer" onClick={() => onOpen(row.original.id)}>
                {row.getVisibleCells().map((cell) => (
                  <TableCell key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>
                ))}
              </TableRow>
            ))
          ) : (
            <TableRow>
              <TableCell colSpan={columns.length} className="h-24 text-center text-muted-foreground">
                No trades in this view.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  )
}
