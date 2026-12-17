import { dashboardScope } from "../lib/analytics"
import { buildSeed } from "../lib/seed"
import { buildSuggestions } from "../lib/suggestions"
import { netPnl } from "../lib/trade-math"

const seed = buildSeed()
const today = "2026-12-13"
const scope = dashboardScope({
  accounts: seed.accounts,
  playbooks: seed.playbooks,
  trades: seed.trades,
  accountId: "all",
  playbookId: "all",
  range: "ALL",
  today,
})

const suggestions = buildSuggestions({
  trades: scope.inRange,
  accounts: scope.accounts,
  playbooks: seed.playbooks,
  tags: seed.tags,
  strategies: scope.strategies,
  scopeKey: "all:ALL",
  accountId: "all",
})

const failures: string[] = []
function expect(condition: boolean, message: string) {
  if (!condition) failures.push(message)
}

expect(seed.trades.length >= 30, `expected >= 30 trades, got ${seed.trades.length}`)
expect(seed.accounts.length === 3, "expected 3 accounts")
expect(seed.playbooks.length === 3, "expected 3 playbooks")

const orb = scope.strategies.find((row) => row.playbook.name.includes("Opening-Range"))
const momentum = scope.strategies.find((row) => row.playbook.name.includes("Momentum"))
expect(Boolean(orb && orb.kpis.maxLosingStreak >= 3), `ORB losing streak ${orb?.kpis.maxLosingStreak}`)
expect(Boolean(momentum && (momentum.kpis.profitFactor ?? 0) > 1.5), `momentum PF ${momentum?.kpis.profitFactor}`)
expect(scope.combined.maxLosingStreak >= 3, `book streak ${scope.combined.maxLosingStreak}`)
expect(scope.combined.open >= 1, "expected an open trade")

const ids = new Set(suggestions.map((item) => item.id.split(":")[0]))
for (const rule of ["weekday-worst", "checklist", "tilt", "mistake", "strategy"]) {
  expect(ids.has(rule), `missing suggestion ${rule}; have ${[...ids].join(", ")}`)
}

const closedPnl = seed.trades.map((trade) => netPnl(trade)).filter((value): value is number => value != null)
expect(closedPnl.some((value) => value > 0) && closedPnl.some((value) => value < 0), "expected wins and losses")

if (failures.length) {
  console.error(failures.join("\n"))
  console.error("\nSuggestions:")
  for (const item of suggestions) console.error(`- [${item.severity}] ${item.title}`)
  process.exit(1)
}

console.log(`trades ${seed.trades.length}`)
console.log(`suggestions ${suggestions.map((item) => item.id.split(":")[0]).join(", ")}`)
console.log(`ORB streak ${orb?.kpis.maxLosingStreak} PF ${orb?.kpis.profitFactor?.toFixed(2)}`)
console.log(`Momentum PF ${momentum?.kpis.profitFactor?.toFixed(2)} net ${momentum?.kpis.netPnl.toFixed(0)}`)
console.log("analytics ok")
