import type { Trade } from "@/lib/types"

export function isClosed(trade: Trade): boolean {
  return trade.exitAt != null && trade.exitPrice != null && Number.isFinite(trade.exitPrice)
}

export function netPnl(trade: Trade): number | null {
  if (!isClosed(trade) || trade.exitPrice == null) return null
  const diff =
    trade.direction === "long"
      ? trade.exitPrice - trade.entryPrice
      : trade.entryPrice - trade.exitPrice
  return diff * trade.quantity - (trade.fees || 0)
}

export function riskAmount(trade: Trade): number | null {
  if (trade.stopLoss == null || !Number.isFinite(trade.stopLoss)) return null
  const distance = Math.abs(trade.entryPrice - trade.stopLoss)
  if (distance === 0 || !Number.isFinite(trade.quantity) || trade.quantity <= 0) return null
  return distance * trade.quantity
}

export function rMultiple(trade: Trade): number | null {
  const pnl = netPnl(trade)
  const risk = riskAmount(trade)
  if (pnl == null || risk == null || risk === 0) return null
  return pnl / risk
}

export function tradeReturnPct(trade: Trade): number | null {
  const pnl = netPnl(trade)
  const notional = trade.entryPrice * trade.quantity
  if (pnl == null || !Number.isFinite(notional) || notional === 0) return null
  return (pnl / notional) * 100
}

export type Outcome = "open" | "win" | "loss" | "breakeven"

export function outcome(trade: Trade): Outcome {
  const pnl = netPnl(trade)
  if (pnl == null) return "open"
  if (pnl > 0) return "win"
  if (pnl < 0) return "loss"
  return "breakeven"
}

export function checklistAdherence(trade: Trade): number | null {
  if (!trade.checklist.length) return null
  const checked = trade.checklist.filter((item) => item.checked).length
  return checked / trade.checklist.length
}

function timestamp(iso: string): number {
  const value = Date.parse(iso)
  return Number.isNaN(value) ? 0 : value
}

export function sortByExit(trades: Trade[]): Trade[] {
  return [...trades].sort((a, b) => {
    const delta = timestamp(a.exitAt ?? a.entryAt) - timestamp(b.exitAt ?? b.entryAt)
    if (delta !== 0) return delta
    return a.id.localeCompare(b.id)
  })
}

export function closedTrades(trades: Trade[]): Trade[] {
  return sortByExit(trades.filter(isClosed))
}
