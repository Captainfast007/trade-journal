import { inDateWindow, rangeBounds, sessionDate } from "@/lib/dates"
import type { Currency, DateRangeKey, DemoAccount, Playbook, Trade } from "@/lib/types"
import {
  checklistAdherence,
  closedTrades,
  isClosed,
  netPnl,
  outcome,
  rMultiple,
  sortByExit,
} from "@/lib/trade-math"

export type EquityPoint = {
  key: string
  label: string
  equity: number
  pnl: number | null
  tradeId: string | null
  drawdownPct: number
}

export type KpiSet = {
  total: number
  closed: number
  open: number
  wins: number
  losses: number
  breakeven: number
  netPnl: number
  grossProfit: number
  grossLoss: number
  winRate: number | null
  profitFactor: number | null
  expectancy: number | null
  expectancyR: number | null
  avgR: number | null
  payoffRatio: number | null
  maxWinningStreak: number
  maxLosingStreak: number
  worstLossIds: string[]
  bestWinIds: string[]
  checklistAdherence: number | null
  bestTradeId: string | null
  worstTradeId: string | null
  rSample: number
}

export type CurrencyBook = {
  currency: Currency
  accountIds: string[]
  startingEquity: number
  currentEquity: number
  returnPct: number | null
  maxDrawdownPct: number
  equity: EquityPoint[]
  kpis: KpiSet
}

export function emptyKpis(): KpiSet {
  return {
    total: 0,
    closed: 0,
    open: 0,
    wins: 0,
    losses: 0,
    breakeven: 0,
    netPnl: 0,
    grossProfit: 0,
    grossLoss: 0,
    winRate: null,
    profitFactor: null,
    expectancy: null,
    expectancyR: null,
    avgR: null,
    payoffRatio: null,
    maxWinningStreak: 0,
    maxLosingStreak: 0,
    worstLossIds: [],
    bestWinIds: [],
    checklistAdherence: null,
    bestTradeId: null,
    worstTradeId: null,
    rSample: 0,
  }
}

export function summarize(trades: Trade[]): KpiSet {
  const kpis = emptyKpis()
  kpis.total = trades.length
  const closed = closedTrades(trades)
  kpis.closed = closed.length
  kpis.open = trades.filter((trade) => !isClosed(trade)).length

  let best: { id: string; pnl: number } | null = null
  let worst: { id: string; pnl: number } | null = null
  const rValues: number[] = []
  const winRs: number[] = []
  const lossRs: number[] = []
  const winPnls: number[] = []
  const lossPnls: number[] = []
  const adherence: number[] = []

  let winStreak = 0
  let lossStreak = 0
  let winIds: string[] = []
  let lossIds: string[] = []

  for (const trade of closed) {
    const pnl = netPnl(trade) ?? 0
    const result = outcome(trade)
    kpis.netPnl += pnl
    if (pnl > 0) {
      kpis.grossProfit += pnl
      kpis.wins += 1
      winPnls.push(pnl)
    } else if (pnl < 0) {
      kpis.grossLoss += Math.abs(pnl)
      kpis.losses += 1
      lossPnls.push(Math.abs(pnl))
    } else {
      kpis.breakeven += 1
    }
    if (!best || pnl > best.pnl) best = { id: trade.id, pnl }
    if (!worst || pnl < worst.pnl) worst = { id: trade.id, pnl }

    const r = rMultiple(trade)
    if (r != null) {
      rValues.push(r)
      if (result === "win") winRs.push(r)
      if (result === "loss") lossRs.push(Math.abs(r))
    }
    const check = checklistAdherence(trade)
    if (check != null) adherence.push(check)

    if (result === "win") {
      winStreak += 1
      winIds.push(trade.id)
      lossStreak = 0
      lossIds = []
      if (winStreak > kpis.maxWinningStreak) {
        kpis.maxWinningStreak = winStreak
        kpis.bestWinIds = [...winIds]
      }
    } else if (result === "loss") {
      lossStreak += 1
      lossIds.push(trade.id)
      winStreak = 0
      winIds = []
      if (lossStreak > kpis.maxLosingStreak) {
        kpis.maxLosingStreak = lossStreak
        kpis.worstLossIds = [...lossIds]
      }
    } else {
      winStreak = 0
      lossStreak = 0
      winIds = []
      lossIds = []
    }
  }

  if (kpis.closed > 0) {
    kpis.winRate = kpis.wins / kpis.closed
    kpis.expectancy = kpis.netPnl / kpis.closed
  }
  if (kpis.grossLoss > 0) kpis.profitFactor = kpis.grossProfit / kpis.grossLoss
  else if (kpis.grossProfit > 0) kpis.profitFactor = Number.POSITIVE_INFINITY
  if (winPnls.length && lossPnls.length) {
    const avgWin = winPnls.reduce((sum, value) => sum + value, 0) / winPnls.length
    const avgLoss = lossPnls.reduce((sum, value) => sum + value, 0) / lossPnls.length
    kpis.payoffRatio = avgLoss === 0 ? null : avgWin / avgLoss
  }
  if (rValues.length) {
    kpis.avgR = rValues.reduce((sum, value) => sum + value, 0) / rValues.length
    kpis.rSample = rValues.length
  }
  if (kpis.closed > 0 && (winRs.length || lossRs.length)) {
    const avgWinR = winRs.length ? winRs.reduce((sum, value) => sum + value, 0) / winRs.length : 0
    const avgLossR = lossRs.length
      ? lossRs.reduce((sum, value) => sum + value, 0) / lossRs.length
      : 0
    kpis.expectancyR = (kpis.wins / kpis.closed) * avgWinR - (kpis.losses / kpis.closed) * avgLossR
  }
  if (adherence.length) {
    kpis.checklistAdherence =
      adherence.reduce((sum, value) => sum + value, 0) / adherence.length
  }
  kpis.bestTradeId = best?.id ?? null
  kpis.worstTradeId = worst?.id ?? null
  return kpis
}

export function equityCurve(trades: Trade[], startingEquity: number): EquityPoint[] {
  const points: EquityPoint[] = [
    {
      key: "start",
      label: "Start",
      equity: startingEquity,
      pnl: null,
      tradeId: null,
      drawdownPct: 0,
    },
  ]
  let equity = startingEquity
  let peak = startingEquity
  for (const trade of closedTrades(trades)) {
    const pnl = netPnl(trade) ?? 0
    equity += pnl
    peak = Math.max(peak, equity)
    const drawdownPct = peak > 0 ? ((peak - equity) / peak) * 100 : 0
    points.push({
      key: trade.id,
      label: sessionDate(trade.exitAt) ?? "",
      equity,
      pnl,
      tradeId: trade.id,
      drawdownPct,
    })
  }
  return points
}

export function maxDrawdownPct(points: EquityPoint[]): number {
  return points.reduce((max, point) => Math.max(max, point.drawdownPct), 0)
}

export function scopedAccounts(
  accounts: DemoAccount[],
  accountId: string | "all"
): DemoAccount[] {
  if (accountId === "all") return accounts.filter((account) => !account.archived)
  return accounts.filter((account) => account.id === accountId)
}

export function filterTrades(
  trades: Trade[],
  options: {
    accountIds: string[]
    playbookId?: string | "all"
    start: string | null
    end: string | null
    tradeIds?: string[]
  }
): { inRange: Trade[]; before: Trade[] } {
  const allowed = new Set(options.accountIds)
  const inRange: Trade[] = []
  const before: Trade[] = []
  for (const trade of trades) {
    if (!allowed.has(trade.accountId)) continue
    if (options.playbookId && options.playbookId !== "all" && trade.playbookId !== options.playbookId) {
      continue
    }
    if (options.tradeIds && !options.tradeIds.includes(trade.id)) continue
    const stamp = trade.exitAt ?? trade.entryAt
    if (options.start && sessionDate(stamp)! < options.start) {
      if (isClosed(trade)) before.push(trade)
      continue
    }
    if (!inDateWindow(stamp, options.start, options.end)) continue
    inRange.push(trade)
  }
  return { inRange, before }
}

export function buildBooks(
  accounts: DemoAccount[],
  inRange: Trade[],
  before: Trade[]
): CurrencyBook[] {
  const currencies = [...new Set(accounts.map((account) => account.currency))]
  return currencies.map((currency) => {
    const bookAccounts = accounts.filter((account) => account.currency === currency)
    const ids = new Set(bookAccounts.map((account) => account.id))
    const startingBase = bookAccounts.reduce((sum, account) => sum + account.startingBalance, 0)
    const prior = before
      .filter((trade) => ids.has(trade.accountId))
      .reduce((sum, trade) => sum + (netPnl(trade) ?? 0), 0)
    const startingEquity = startingBase + prior
    const bookTrades = inRange.filter((trade) => ids.has(trade.accountId))
    const kpis = summarize(bookTrades)
    const equity = equityCurve(bookTrades, startingEquity)
    const currentEquity = equity[equity.length - 1]?.equity ?? startingEquity
    const returnBase = startingBase > 0 ? startingBase : null
    return {
      currency,
      accountIds: [...ids],
      startingEquity,
      currentEquity,
      returnPct: returnBase == null ? null : (kpis.netPnl / returnBase) * 100,
      maxDrawdownPct: maxDrawdownPct(equity),
      equity,
      kpis,
    }
  })
}

export type StrategyStat = {
  playbook: Playbook
  trades: Trade[]
  kpis: KpiSet
  books: CurrencyBook[]
}

export function strategyStats(
  playbooks: Playbook[],
  accounts: DemoAccount[],
  inRange: Trade[],
  before: Trade[]
): StrategyStat[] {
  return playbooks
    .filter((playbook) => !playbook.archived || inRange.some((trade) => trade.playbookId === playbook.id))
    .map((playbook) => {
      const trades = inRange.filter((trade) => trade.playbookId === playbook.id)
      const prior = before.filter((trade) => trade.playbookId === playbook.id)
      const usedAccountIds = new Set(
        [...trades, ...prior].map((trade) => trade.accountId)
      )
      const usedAccounts = accounts.filter((account) => usedAccountIds.has(account.id))
      const books = usedAccounts.length ? buildBooks(usedAccounts, trades, prior) : []
      return {
        playbook,
        trades,
        kpis: summarize(trades),
        books,
      }
    })
    .sort((a, b) => b.kpis.netPnl - a.kpis.netPnl || a.playbook.name.localeCompare(b.playbook.name))
}

export function dashboardScope(input: {
  accounts: DemoAccount[]
  playbooks: Playbook[]
  trades: Trade[]
  accountId: string | "all"
  playbookId: string | "all"
  range: DateRangeKey
  today: string
}) {
  const accounts = scopedAccounts(input.accounts, input.accountId)
  const bounds = rangeBounds(input.range, input.today)
  const { inRange, before } = filterTrades(input.trades, {
    accountIds: accounts.map((account) => account.id),
    playbookId: input.playbookId,
    start: bounds.start,
    end: bounds.end,
  })
  const books = buildBooks(accounts, inRange, before)
  const strategies = strategyStats(input.playbooks, accounts, inRange, before)
  return { accounts, bounds, inRange, before, books, strategies, combined: summarize(inRange) }
}

export function findTrade(trades: Trade[], id: string | null): Trade | null {
  if (!id) return null
  return trades.find((trade) => trade.id === id) ?? null
}

export function sortRecent(trades: Trade[]): Trade[] {
  return sortByExit(trades).reverse()
}
