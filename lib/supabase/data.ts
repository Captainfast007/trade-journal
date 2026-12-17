import type { SupabaseClient } from "@supabase/supabase-js"
import { defaultTags } from "@/lib/seed"
import type {
  Currency,
  DailyJournal,
  DemoAccount,
  Direction,
  JournalSnapshot,
  PeriodReview,
  PeriodType,
  Playbook,
  Tag,
  TagKind,
  Trade,
} from "@/lib/types"

type Row = Record<string, unknown>

function num(value: unknown, fallback = 0): number {
  const parsed = typeof value === "number" ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

function numOrNull(value: unknown): number | null {
  if (value == null || value === "") return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function text(value: unknown): string {
  return typeof value === "string" ? value : ""
}

async function userId(supabase: SupabaseClient): Promise<string> {
  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) throw new Error("You need to be signed in.")
  return data.user.id
}

function mapAccount(row: Row): DemoAccount {
  return {
    id: text(row.id),
    name: text(row.name),
    market: text(row.market),
    currency: row.currency === "USD" ? "USD" : "INR",
    startingBalance: num(row.starting_balance),
    riskPerTradePct: num(row.risk_per_trade_pct),
    archived: Boolean(row.archived),
    createdAt: text(row.created_at),
    updatedAt: text(row.updated_at),
  }
}

function mapPlaybook(row: Row): Playbook {
  const checklist = Array.isArray(row.checklist) ? row.checklist : []
  return {
    id: text(row.id),
    name: text(row.name),
    description: text(row.description),
    marketFocus: text(row.market_focus),
    entryRules: text(row.entry_rules),
    exitRules: text(row.exit_rules),
    riskRules: text(row.risk_rules),
    checklist: checklist
      .map((item) => {
        const record = item as Row
        return { id: text(record.id), label: text(record.label) }
      })
      .filter((item) => item.id && item.label),
    archived: Boolean(row.archived),
    createdAt: text(row.created_at),
    updatedAt: text(row.updated_at),
  }
}

function mapTrade(row: Row, tagIds: string[]): Trade {
  const checklist = Array.isArray(row.checklist) ? row.checklist : []
  return {
    id: text(row.id),
    accountId: text(row.account_id),
    playbookId: row.playbook_id ? text(row.playbook_id) : null,
    symbol: text(row.symbol),
    direction: row.direction === "short" ? "short" : "long",
    entryAt: text(row.entry_at),
    exitAt: row.exit_at ? text(row.exit_at) : null,
    entryPrice: num(row.entry_price),
    exitPrice: numOrNull(row.exit_price),
    stopLoss: numOrNull(row.stop_loss),
    takeProfit: numOrNull(row.take_profit),
    quantity: num(row.quantity),
    fees: num(row.fees),
    notes: text(row.notes),
    checklist: checklist.map((item) => {
      const record = item as Row
      return { id: text(record.id), label: text(record.label), checked: Boolean(record.checked) }
    }),
    tagIds,
    chartPath: row.chart_path ? text(row.chart_path) : null,
    chartDataUrl: null,
    createdAt: text(row.created_at),
    updatedAt: text(row.updated_at),
  }
}

function mapJournal(row: Row): DailyJournal {
  return {
    id: text(row.id),
    journalDate: text(row.journal_date).slice(0, 10),
    preMarketPlan: text(row.pre_market_plan),
    postMarketReview: text(row.post_market_review),
    disciplineRating: row.discipline_rating == null ? null : num(row.discipline_rating),
    createdAt: text(row.created_at),
    updatedAt: text(row.updated_at),
  }
}

function mapReview(row: Row): PeriodReview {
  return {
    id: text(row.id),
    periodType: row.period_type === "weekly" ? "weekly" : "monthly",
    periodStart: text(row.period_start).slice(0, 10),
    accountId: row.account_id ? text(row.account_id) : null,
    wentWell: text(row.went_well),
    wentWrong: text(row.went_wrong),
    rulesNext: text(row.rules_next),
    createdAt: text(row.created_at),
    updatedAt: text(row.updated_at),
  }
}

function mapTag(row: Row): Tag {
  const kind: TagKind =
    row.kind === "mistake" || row.kind === "execution" ? row.kind : "emotion"
  return { id: text(row.id), name: text(row.name), kind }
}

async function rows(supabase: SupabaseClient, table: string): Promise<Row[]> {
  const { data, error } = await supabase.from(table).select("*")
  if (error) throw new Error(error.message)
  return (data ?? []) as Row[]
}

export async function loadWorkspace(supabase: SupabaseClient): Promise<{
  snapshot: JournalSnapshot
  email: string | null
  userId: string
}> {
  const { data: userData, error: userError } = await supabase.auth.getUser()
  if (userError || !userData.user) throw new Error("You need to be signed in.")
  const uid = userData.user.id

  let tagRows = await rows(supabase, "tags")
  if (tagRows.length === 0) {
    const seed = defaultTags().map((tag) => ({
      id: crypto.randomUUID(),
      user_id: uid,
      name: tag.name,
      kind: tag.kind,
    }))
    const { error } = await supabase.from("tags").insert(seed)
    if (error) throw new Error(error.message)
    tagRows = await rows(supabase, "tags")
  }

  const [accountRows, playbookRows, tradeRows, linkRows, journalRows, reviewRows, suggestionRows] =
    await Promise.all([
      rows(supabase, "demo_accounts"),
      rows(supabase, "playbooks"),
      rows(supabase, "trades"),
      rows(supabase, "trade_tags"),
      rows(supabase, "daily_journals"),
      rows(supabase, "period_reviews"),
      rows(supabase, "suggestions"),
    ])

  const tagsByTrade = new Map<string, string[]>()
  for (const link of linkRows) {
    const tradeId = text(link.trade_id)
    const tagId = text(link.tag_id)
    tagsByTrade.set(tradeId, [...(tagsByTrade.get(tradeId) ?? []), tagId])
  }

  const snapshot: JournalSnapshot = {
    accounts: accountRows.map(mapAccount),
    playbooks: playbookRows.map(mapPlaybook),
    trades: tradeRows.map((row) => mapTrade(row, tagsByTrade.get(text(row.id)) ?? [])),
    tags: tagRows.map(mapTag),
    journals: journalRows.map(mapJournal),
    reviews: reviewRows.map(mapReview),
    dismissedSuggestionIds: suggestionRows
      .filter((row) => row.dismissed_at)
      .map((row) => text(row.rule_key))
      .filter(Boolean),
  }

  return { snapshot, email: userData.user.email ?? null, userId: uid }
}

export async function saveAccount(supabase: SupabaseClient, account: DemoAccount) {
  const uid = await userId(supabase)
  const { error } = await supabase.from("demo_accounts").upsert({
    id: account.id,
    user_id: uid,
    name: account.name,
    market: account.market,
    currency: account.currency satisfies Currency,
    starting_balance: account.startingBalance,
    risk_per_trade_pct: account.riskPerTradePct,
    archived: account.archived,
  })
  if (error) throw new Error(error.message)
}

export async function savePlaybook(supabase: SupabaseClient, playbook: Playbook) {
  const uid = await userId(supabase)
  const { error } = await supabase.from("playbooks").upsert({
    id: playbook.id,
    user_id: uid,
    name: playbook.name,
    description: playbook.description,
    market_focus: playbook.marketFocus,
    entry_rules: playbook.entryRules,
    exit_rules: playbook.exitRules,
    risk_rules: playbook.riskRules,
    checklist: playbook.checklist,
    archived: playbook.archived,
  })
  if (error) throw new Error(error.message)
}

export async function saveTrade(
  supabase: SupabaseClient,
  trade: Trade,
  chartFile?: File | null
): Promise<Trade> {
  const uid = await userId(supabase)
  let chartPath = trade.chartPath
  if (chartFile) {
    const safeName = chartFile.name.replace(/[^\w.\-]+/g, "_")
    chartPath = `${uid}/${trade.id}/${safeName}`
    const { error } = await supabase.storage.from("trade-charts").upload(chartPath, chartFile, {
      upsert: true,
      contentType: chartFile.type || "image/png",
    })
    if (error) throw new Error(error.message)
  }
  const { error } = await supabase.from("trades").upsert({
    id: trade.id,
    user_id: uid,
    account_id: trade.accountId,
    playbook_id: trade.playbookId,
    symbol: trade.symbol,
    direction: trade.direction satisfies Direction,
    entry_at: trade.entryAt,
    exit_at: trade.exitAt,
    entry_price: trade.entryPrice,
    exit_price: trade.exitPrice,
    stop_loss: trade.stopLoss,
    take_profit: trade.takeProfit,
    quantity: trade.quantity,
    fees: trade.fees,
    notes: trade.notes,
    checklist: trade.checklist,
    chart_path: chartPath,
  })
  if (error) throw new Error(error.message)

  const { error: deleteError } = await supabase.from("trade_tags").delete().eq("trade_id", trade.id)
  if (deleteError) throw new Error(deleteError.message)
  if (trade.tagIds.length) {
    const { error: linkError } = await supabase.from("trade_tags").insert(
      trade.tagIds.map((tagId) => ({ trade_id: trade.id, tag_id: tagId, user_id: uid }))
    )
    if (linkError) throw new Error(linkError.message)
  }
  return { ...trade, chartPath, chartDataUrl: null }
}

export async function saveJournal(supabase: SupabaseClient, journal: DailyJournal) {
  const uid = await userId(supabase)
  const { error } = await supabase.from("daily_journals").upsert({
    id: journal.id,
    user_id: uid,
    journal_date: journal.journalDate,
    pre_market_plan: journal.preMarketPlan,
    post_market_review: journal.postMarketReview,
    discipline_rating: journal.disciplineRating,
  })
  if (error) throw new Error(error.message)
}

export async function saveReview(supabase: SupabaseClient, review: PeriodReview) {
  const uid = await userId(supabase)
  const { error } = await supabase.from("period_reviews").upsert({
    id: review.id,
    user_id: uid,
    period_type: review.periodType satisfies PeriodType,
    period_start: review.periodStart,
    account_id: review.accountId,
    went_well: review.wentWell,
    went_wrong: review.wentWrong,
    rules_next: review.rulesNext,
  })
  if (error) throw new Error(error.message)
}

export async function dismissSuggestion(
  supabase: SupabaseClient,
  input: { ruleKey: string; title: string; body: string; tradeIds: string[]; accountId: string | null }
) {
  const uid = await userId(supabase)
  const { error } = await supabase.from("suggestions").upsert(
    {
      user_id: uid,
      rule_key: input.ruleKey,
      severity: "info",
      title: input.title,
      body: input.body,
      period_type: "custom",
      account_id: input.accountId === "all" ? null : input.accountId,
      trade_ids: input.tradeIds,
      metrics: {},
      dismissed_at: new Date().toISOString(),
    },
    { onConflict: "user_id,rule_key" }
  )
  if (error) throw new Error(error.message)
}

export async function chartSignedUrl(supabase: SupabaseClient, path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from("trade-charts").createSignedUrl(path, 60 * 60)
  if (error) return null
  return data.signedUrl
}
