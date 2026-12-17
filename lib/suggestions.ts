import { WEEKDAY_LABELS, formatDisplayDate, sessionDate, weekdayIndex } from "@/lib/dates"
import { formatMoney, formatPct, formatProfitFactor, formatR } from "@/lib/format"
import type { Currency, DemoAccount, Playbook, Tag, Trade } from "@/lib/types"
import type { CurrencyBook, StrategyStat } from "@/lib/analytics"
import {
  checklistAdherence,
  closedTrades,
  netPnl,
  outcome,
} from "@/lib/trade-math"

export type Suggestion = {
  id: string
  severity: "info" | "warning" | "critical"
  title: string
  detail: string
  href: string
  tradeIds: string[]
}

type EngineInput = {
  trades: Trade[]
  accounts: DemoAccount[]
  playbooks: Playbook[]
  tags: Tag[]
  strategies: StrategyStat[]
  scopeKey: string
  accountId: string | "all"
}

function href(ids: string[]): string {
  if (!ids.length) return "/journal"
  return `/journal?ids=${ids.join(",")}`
}

function moneyByCurrency(trades: Trade[], accounts: DemoAccount[]): string {
  const books = new Map<Currency, number>()
  for (const trade of trades) {
    const account = accounts.find((item) => item.id === trade.accountId)
    if (!account) continue
    books.set(account.currency, (books.get(account.currency) ?? 0) + (netPnl(trade) ?? 0))
  }
  return [...books.entries()]
    .map(([currency, value]) => formatMoney(value, currency, true))
    .join(" · ")
}

function winRate(trades: Trade[]): number | null {
  const closed = closedTrades(trades)
  if (!closed.length) return null
  return closed.filter((trade) => outcome(trade) === "win").length / closed.length
}

export function buildSuggestions(input: EngineInput): Suggestion[] {
  const closed = closedTrades(input.trades)
  const suggestions: Suggestion[] = []
  const scope = input.scopeKey

  const byDay = new Map<number, Trade[]>()
  for (const trade of closed) {
    const day = sessionDate(trade.exitAt)
    if (!day) continue
    const index = weekdayIndex(day)
    byDay.set(index, [...(byDay.get(index) ?? []), trade])
  }
  const dayStats = [...byDay.entries()]
    .map(([index, trades]) => ({
      index,
      trades,
      net: trades.reduce((sum, trade) => sum + (netPnl(trade) ?? 0), 0),
      winRate: winRate(trades) ?? 0,
    }))
    .filter((day) => day.trades.length >= 3)

  const worstDay = [...dayStats].sort((a, b) => a.net - b.net)[0]
  if (worstDay && (worstDay.winRate <= 0.4 || worstDay.net < 0)) {
    const ids = worstDay.trades.map((trade) => trade.id)
    suggestions.push({
      id: `weekday-worst:${scope}:${worstDay.index}`,
      severity: worstDay.winRate <= 0.25 ? "critical" : "warning",
      title: `${WEEKDAY_LABELS[worstDay.index]} is the weak session`,
      detail: `${worstDay.trades.length} closed trades on ${WEEKDAY_LABELS[worstDay.index]} won ${formatPct(worstDay.winRate * 100)} of the time and netted ${moneyByCurrency(worstDay.trades, input.accounts)}. Cut size or stand aside on that weekday until the sample improves.`,
      href: href(ids),
      tradeIds: ids,
    })
  }
  const bestDay = [...dayStats].sort((a, b) => b.net - a.net)[0]
  if (bestDay && bestDay !== worstDay && bestDay.winRate >= 0.6 && bestDay.net > 0) {
    const ids = bestDay.trades.map((trade) => trade.id)
    suggestions.push({
      id: `weekday-best:${scope}:${bestDay.index}`,
      severity: "info",
      title: `${WEEKDAY_LABELS[bestDay.index]} is carrying the week`,
      detail: `${bestDay.trades.length} closed trades on ${WEEKDAY_LABELS[bestDay.index]} won ${formatPct(bestDay.winRate * 100)} and netted ${moneyByCurrency(bestDay.trades, input.accounts)}. Keep the same process; do not add size just because the day feels easy.`,
      href: href(ids),
      tradeIds: ids,
    })
  }

  const scored = closed.filter((trade) => checklistAdherence(trade) != null)
  const high = scored.filter((trade) => (checklistAdherence(trade) ?? 0) >= 0.8)
  const low = scored.filter((trade) => (checklistAdherence(trade) ?? 0) < 0.8)
  const highRate = winRate(high)
  const lowRate = winRate(low)
  if (high.length >= 3 && low.length >= 3 && highRate != null && lowRate != null && highRate - lowRate >= 0.15) {
    suggestions.push({
      id: `checklist:${scope}`,
      severity: "warning",
      title: "Checklist adherence separates winners from losers",
      detail: `Trades with checklist adherence of at least 80% won ${formatPct(highRate * 100)} (${high.filter((trade) => outcome(trade) === "win").length}/${high.length}). Trades under 80% won ${formatPct(lowRate * 100)} (${low.filter((trade) => outcome(trade) === "win").length}/${low.length}). Skip the entry when the list is incomplete.`,
      href: href(low.map((trade) => trade.id)),
      tradeIds: low.map((trade) => trade.id),
    })
  }

  const tiltIds: string[] = []
  let streak = 0
  for (let index = 0; index < closed.length; index += 1) {
    const trade = closed[index]
    if (outcome(trade) === "loss") streak += 1
    else streak = 0
    const next = closed[index + 1]
    if (streak >= 2 && next && outcome(next) === "loss") {
      const day = sessionDate(trade.exitAt)
      if (day && sessionDate(next.exitAt) === day) {
        tiltIds.push(next.id)
      }
    }
  }
  const uniqueTilt = [...new Set(tiltIds)]
  if (uniqueTilt.length) {
    const tiltTrades = uniqueTilt
      .map((id) => closed.find((trade) => trade.id === id))
      .filter((trade): trade is Trade => Boolean(trade))
    suggestions.push({
      id: `tilt:${scope}`,
      severity: "critical",
      title: "Same-day trades after two losses are losing",
      detail: `${uniqueTilt.length} trade${uniqueTilt.length === 1 ? "" : "s"} opened after two or more consecutive losses on the same day, and ${tiltTrades.filter((trade) => outcome(trade) === "loss").length} of them lost (${moneyByCurrency(tiltTrades, input.accounts)}). After two losses, stop for the session.`,
      href: href(uniqueTilt),
      tradeIds: uniqueTilt,
    })
  }

  const bySession = new Map<string, Trade[]>()
  for (const trade of closed) {
    const day = sessionDate(trade.exitAt)
    if (!day) continue
    bySession.set(day, [...(bySession.get(day) ?? []), trade])
  }
  const busy = [...bySession.values()].filter((trades) => trades.length >= 3).flat()
  const quiet = [...bySession.values()].filter((trades) => trades.length <= 2).flat()
  const busyRate = winRate(busy)
  const quietRate = winRate(quiet)
  if (
    busy.length >= 3 &&
    quiet.length >= 3 &&
    busyRate != null &&
    quietRate != null &&
    quietRate - busyRate >= 0.1
  ) {
    suggestions.push({
      id: `overtrade:${scope}`,
      severity: "warning",
      title: "Busy days win less often",
      detail: `Days with 3 or more closed trades won ${formatPct(busyRate * 100)} across ${busy.length} trades (${moneyByCurrency(busy, input.accounts)}). Days with 1–2 trades won ${formatPct(quietRate * 100)} across ${quiet.length} trades (${moneyByCurrency(quiet, input.accounts)}). Cap the session at two trades.`,
      href: href(busy.map((trade) => trade.id)),
      tradeIds: busy.map((trade) => trade.id),
    })
  }

  const mistakeTags = input.tags.filter((tag) => tag.kind === "mistake")
  let costliest: { tag: Tag; trades: Trade[]; currency: Currency; cost: number } | null = null
  for (const tag of mistakeTags) {
    for (const currency of ["INR", "USD"] as const) {
      const tagged = closed.filter((trade) => {
        if (!trade.tagIds.includes(tag.id) || (netPnl(trade) ?? 0) >= 0) return false
        return input.accounts.find((account) => account.id === trade.accountId)?.currency === currency
      })
      if (!tagged.length) continue
      const cost = tagged.reduce((sum, trade) => sum + Math.abs(netPnl(trade) ?? 0), 0)
      if (!costliest || cost > costliest.cost) costliest = { tag, trades: tagged, currency, cost }
    }
  }
  if (costliest) {
    suggestions.push({
      id: `mistake:${scope}:${costliest.tag.id}:${costliest.currency}`,
      severity: "warning",
      title: `${costliest.tag.name} is the expensive mistake`,
      detail: `${costliest.trades.length} losing ${costliest.currency} trade${costliest.trades.length === 1 ? "" : "s"} tagged ${costliest.tag.name} cost ${formatMoney(costliest.cost, costliest.currency)}. That is ${formatMoney(-costliest.cost, costliest.currency, true)} of realized P&L. Review those tickets before the next session.`,
      href: href(costliest.trades.map((trade) => trade.id)),
      tradeIds: costliest.trades.map((trade) => trade.id),
    })
  }

  for (const strategy of input.strategies) {
    if (strategy.kpis.closed < 3) continue
    const worstBook = [...strategy.books].sort((a, b) => b.maxDrawdownPct - a.maxDrawdownPct)[0]
    const dd = worstBook?.maxDrawdownPct ?? 0
    const streak = strategy.kpis.maxLosingStreak
    const weakPf =
      strategy.kpis.profitFactor != null &&
      Number.isFinite(strategy.kpis.profitFactor) &&
      strategy.kpis.profitFactor < 1 &&
      strategy.kpis.closed >= 5
    if (dd < 4 && streak < 3 && !weakPf) continue
    const ids = strategy.kpis.worstLossIds.length
      ? strategy.kpis.worstLossIds
      : strategy.trades.filter((trade) => outcome(trade) === "loss").map((trade) => trade.id)
    const parts = [
      `${strategy.kpis.closed} closed trades`,
      `profit factor ${formatProfitFactor(strategy.kpis.profitFactor)}`,
      `max losing streak ${streak}`,
      worstBook ? `max drawdown ${formatPct(dd)} on the ${worstBook.currency} book` : null,
    ].filter(Boolean)
    suggestions.push({
      id: `strategy:${scope}:${strategy.playbook.id}`,
      severity: dd >= 8 || streak >= 4 ? "critical" : "warning",
      title: `${strategy.playbook.name} needs a risk check`,
      detail: `${parts.join(", ")}. Pause adds until the next trade is back inside the written rules.`,
      href: `/playbook/${strategy.playbook.id}`,
      tradeIds: ids,
    })
  }

  const healthy = [...input.strategies]
    .filter(
      (strategy) =>
        strategy.kpis.closed >= 5 &&
        strategy.kpis.profitFactor != null &&
        strategy.kpis.profitFactor >= 1.5
    )
    .sort((a, b) => (b.kpis.profitFactor ?? 0) - (a.kpis.profitFactor ?? 0))[0]
  if (healthy) {
    const bookLine = healthy.books
      .map((book) => `${formatMoney(book.kpis.netPnl, book.currency, true)} (${formatPct(book.returnPct, true)})`)
      .join(" · ")
    suggestions.push({
      id: `edge:${scope}:${healthy.playbook.id}`,
      severity: "info",
      title: `${healthy.playbook.name} is the edge to protect`,
      detail: `Profit factor ${formatProfitFactor(healthy.kpis.profitFactor)}, win rate ${formatPct((healthy.kpis.winRate ?? 0) * 100)}, average R ${formatR(healthy.kpis.avgR)}, net ${bookLine || "flat"}. Keep risk fixed. Do not widen stops to "let it work" on this setup.`,
      href: `/playbook/${healthy.playbook.id}`,
      tradeIds: healthy.trades.map((trade) => trade.id),
    })
  }

  const rank = { critical: 0, warning: 1, info: 2 }
  return suggestions.sort((a, b) => rank[a.severity] - rank[b.severity] || a.title.localeCompare(b.title))
}

export function mistakeBreakdown(
  trades: Trade[],
  tags: Tag[],
  accounts: DemoAccount[]
): { tag: Tag; trades: Trade[]; cost: number; currency: Currency }[] {
  const closed = closedTrades(trades)
  const rows: { tag: Tag; trades: Trade[]; cost: number; currency: Currency }[] = []
  for (const tag of tags.filter((item) => item.kind === "mistake")) {
    for (const currency of ["INR", "USD"] as const) {
      const tagged = closed.filter((trade) => {
        if (!trade.tagIds.includes(tag.id) || (netPnl(trade) ?? 0) >= 0) return false
        return accounts.find((account) => account.id === trade.accountId)?.currency === currency
      })
      if (!tagged.length) continue
      rows.push({
        tag,
        trades: tagged,
        currency,
        cost: tagged.reduce((sum, trade) => sum + Math.abs(netPnl(trade) ?? 0), 0),
      })
    }
  }
  return rows.sort((a, b) => b.cost - a.cost)
}

export function bookLabel(books: CurrencyBook[]): string {
  return books
    .map((book) => formatMoney(book.kpis.netPnl, book.currency, true))
    .join(" · ")
}
