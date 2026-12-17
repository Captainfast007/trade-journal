export type Currency = "INR" | "USD"
export type Direction = "long" | "short"
export type TagKind = "emotion" | "mistake" | "execution"
export type DateRangeKey = "7D" | "30D" | "90D" | "YTD" | "ALL"
export type PeriodType = "weekly" | "monthly"

export type DemoAccount = {
  id: string
  name: string
  market: string
  currency: Currency
  startingBalance: number
  riskPerTradePct: number
  archived: boolean
  createdAt: string
  updatedAt: string
}

export type ChecklistTemplateItem = {
  id: string
  label: string
}

export type ChecklistResult = {
  id: string
  label: string
  checked: boolean
}

export type Playbook = {
  id: string
  name: string
  description: string
  marketFocus: string
  entryRules: string
  exitRules: string
  riskRules: string
  checklist: ChecklistTemplateItem[]
  archived: boolean
  createdAt: string
  updatedAt: string
}

export type Tag = {
  id: string
  name: string
  kind: TagKind
}

export type Trade = {
  id: string
  accountId: string
  playbookId: string | null
  symbol: string
  direction: Direction
  entryAt: string
  exitAt: string | null
  entryPrice: number
  exitPrice: number | null
  stopLoss: number | null
  takeProfit: number | null
  quantity: number
  fees: number
  notes: string
  checklist: ChecklistResult[]
  tagIds: string[]
  chartPath: string | null
  chartDataUrl: string | null
  createdAt: string
  updatedAt: string
}

export type DailyJournal = {
  id: string
  journalDate: string
  preMarketPlan: string
  postMarketReview: string
  disciplineRating: number | null
  createdAt: string
  updatedAt: string
}

export type PeriodReview = {
  id: string
  periodType: PeriodType
  periodStart: string
  accountId: string | null
  wentWell: string
  wentWrong: string
  rulesNext: string
  createdAt: string
  updatedAt: string
}

export type SuggestionRecord = {
  id: string
  ruleKey: string
  severity: "info" | "warning" | "critical"
  title: string
  body: string
  periodType: PeriodType | "custom"
  periodStart: string | null
  periodEnd: string | null
  accountId: string | null
  tradeIds: string[]
  metrics: Record<string, number | string | null>
  dismissedAt: string | null
}

export type JournalSnapshot = {
  accounts: DemoAccount[]
  playbooks: Playbook[]
  trades: Trade[]
  tags: Tag[]
  journals: DailyJournal[]
  reviews: PeriodReview[]
  dismissedSuggestionIds: string[]
}
