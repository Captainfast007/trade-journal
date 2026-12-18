"use client"

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { formatIsoDate } from "@/lib/dates"
import { buildSeed, STORAGE_KEY } from "@/lib/seed"
import { createClient } from "@/lib/supabase/client"
import {
  chartSignedUrl,
  dismissSuggestion,
  loadWorkspace,
  saveAccount,
  saveJournal,
  savePlaybook,
  saveReview,
  saveTrade,
} from "@/lib/supabase/data"
import { isSupabaseConfigured } from "@/lib/supabase/env"
import type {
  DailyJournal,
  DemoAccount,
  JournalSnapshot,
  PeriodReview,
  Playbook,
  Trade,
} from "@/lib/types"

const sessionCharts = new Map<string, string>()

type DrawerState = {
  open: boolean
  tradeId: string | null
  accountId: string | null
}

type Store = {
  ready: boolean
  mode: "demo" | "supabase"
  email: string | null
  error: string | null
  today: string | null
  accounts: DemoAccount[]
  playbooks: Playbook[]
  trades: Trade[]
  tags: JournalSnapshot["tags"]
  journals: DailyJournal[]
  reviews: PeriodReview[]
  dismissedSuggestionIds: string[]
  selectedAccountId: string | "all"
  drawer: DrawerState
  setSelectedAccountId: (id: string | "all") => void
  saveAccount: (account: DemoAccount) => Promise<void>
  savePlaybook: (playbook: Playbook) => Promise<void>
  saveTrade: (trade: Trade, chartFile?: File | null) => Promise<void>
  saveJournal: (journal: DailyJournal) => Promise<void>
  saveReview: (review: PeriodReview) => Promise<void>
  dismissSuggestion: (input: {
    id: string
    title: string
    detail: string
    tradeIds: string[]
  }) => Promise<void>
  resetDemo: () => void
  signOut: () => Promise<void>
  reload: () => void
  /** True while a manual refresh is re-fetching the latest data. */
  refreshing: boolean
  /**
   * Re-fetches the latest trades, accounts, playbooks, journals and reviews without
   * unmounting the current view. Resolves true on success, false on failure.
   * Concurrent calls share the in-flight refresh.
   */
  refresh: () => Promise<boolean>
  openTradeDrawer: (options?: { tradeId?: string | null; accountId?: string | null }) => void
  closeTradeDrawer: () => void
  chartPreview: (trade: Trade) => string | null
  resolveChartUrl: (trade: Trade) => Promise<string | null>
}

const JournalContext = createContext<Store | null>(null)

const emptySnapshot = (): JournalSnapshot => ({
  accounts: [],
  playbooks: [],
  trades: [],
  tags: [],
  journals: [],
  reviews: [],
  dismissedSuggestionIds: [],
})

function readLocal(): { snapshot: JournalSnapshot; selectedAccountId: string | "all" } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { snapshot: buildSeed(), selectedAccountId: "all" }
    const parsed = JSON.parse(raw) as JournalSnapshot & { selectedAccountId?: string }
    if (!parsed.accounts?.length || !parsed.trades?.length || !parsed.playbooks?.length) {
      return { snapshot: buildSeed(), selectedAccountId: "all" }
    }
    return {
      snapshot: {
        accounts: parsed.accounts,
        playbooks: parsed.playbooks,
        trades: parsed.trades,
        tags: parsed.tags ?? [],
        journals: parsed.journals ?? [],
        reviews: parsed.reviews ?? [],
        dismissedSuggestionIds: parsed.dismissedSuggestionIds ?? [],
      },
      selectedAccountId: parsed.selectedAccountId ?? "all",
    }
  } catch {
    return { snapshot: buildSeed(), selectedAccountId: "all" }
  }
}

function writeLocal(snapshot: JournalSnapshot, selectedAccountId: string | "all") {
  const payload = {
    ...snapshot,
    trades: snapshot.trades.map((trade) => ({
      ...trade,
      chartDataUrl:
        trade.chartDataUrl && trade.chartDataUrl.length < 350_000 ? trade.chartDataUrl : null,
    })),
    selectedAccountId,
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
}

export function JournalProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const [snapshot, setSnapshot] = useState<JournalSnapshot>(emptySnapshot)
  const [ready, setReady] = useState(false)
  const [mode, setMode] = useState<"demo" | "supabase">("demo")
  const [email, setEmail] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [today, setToday] = useState<string | null>(null)
  const [selectedAccountId, setSelectedAccountIdState] = useState<string | "all">("all")
  const [drawer, setDrawer] = useState<DrawerState>({ open: false, tradeId: null, accountId: null })
  const [refreshing, setRefreshing] = useState(false)
  const modeRef = useRef(mode)
  const selectedRef = useRef(selectedAccountId)
  const reloadRef = useRef<() => void>(() => {})
  const refreshRef = useRef<() => Promise<boolean>>(async () => false)
  const refreshInflightRef = useRef<Promise<boolean> | null>(null)
  modeRef.current = mode
  selectedRef.current = selectedAccountId

  useEffect(() => {
    let cancelled = false
    let generation = 0
    let loadedUserId: string | null = null
    let inflightUserId: string | null = null
    let inflightUnspecified = false
    let queuedUserId: string | null = null
    let unsubscribe = () => {}

    async function boot() {
      setToday(formatIsoDate(new Date()))
      if (!isSupabaseConfigured()) {
        const local = readLocal()
        if (cancelled) return
        setSnapshot(local.snapshot)
        setSelectedAccountIdState(local.selectedAccountId)
        setMode("demo")
        setReady(true)
        refreshRef.current = async () => {
          // Demo data lives in this browser's localStorage; re-read it so edits
          // made in another tab show up.
          const local = readLocal()
          setSnapshot(local.snapshot)
          if (
            local.selectedAccountId === "all" ||
            local.snapshot.accounts.some((account) => account.id === local.selectedAccountId)
          ) {
            setSelectedAccountIdState(local.selectedAccountId)
          }
          setToday(formatIsoDate(new Date()))
          return true
        }
        return
      }

      const supabase = createClient()
      setMode("supabase")

      function applyLoaded(loaded: { snapshot: JournalSnapshot; email: string | null; userId: string }) {
        loadedUserId = loaded.userId
        inflightUserId = null
        inflightUnspecified = false
        setSnapshot(loaded.snapshot)
        setEmail(loaded.email)
        setMode("supabase")
        setError(null)
        setReady(true)
      }

      function applyError(cause: unknown) {
        loadedUserId = null
        inflightUserId = null
        inflightUnspecified = false
        setMode("supabase")
        setError(cause instanceof Error ? cause.message : "Could not load the journal.")
        setReady(true)
      }

      async function loadSupabase(targetUserId: string | null, force = false) {
        // Same-user TOKEN_REFRESHED events must not start another load: getUser()
        // can refresh the session and would otherwise loop.
        if (!force && targetUserId && targetUserId === loadedUserId) return
        const busy = inflightUnspecified || inflightUserId !== null
        if (!force && busy && (targetUserId === null || inflightUnspecified || inflightUserId === targetUserId)) {
          if (targetUserId) queuedUserId = targetUserId
          return
        }

        const request = ++generation
        const attempted = targetUserId
        inflightUnspecified = targetUserId === null
        inflightUserId = targetUserId
        queuedUserId = null
        setError(null)
        setReady(false)
        try {
          const loaded = await loadWorkspace(supabase)
          if (cancelled || request !== generation) return
          applyLoaded(loaded)
          const queued = queuedUserId
          queuedUserId = null
          if (queued && queued !== loaded.userId) void loadSupabase(queued)
        } catch (cause) {
          if (cancelled || request !== generation) return
          applyError(cause)
          const queued = queuedUserId
          queuedUserId = null
          // Chain a sign-in that arrived during this attempt, but not the same
          // user id — a refresh fired by the failed load must not retry forever.
          if (queued && queued !== attempted) void loadSupabase(queued)
        }
      }

      function clearWorkspace() {
        generation += 1
        loadedUserId = null
        inflightUserId = null
        inflightUnspecified = false
        queuedUserId = null
        setSnapshot(emptySnapshot())
        setEmail(null)
        setError(null)
        setMode("supabase")
        setSelectedAccountIdState("all")
        setDrawer({ open: false, tradeId: null, accountId: null })
        setReady(true)
      }

      reloadRef.current = () => {
        void loadSupabase(null, true)
      }

      refreshRef.current = async () => {
        // Initial boot (or a retry) is already fetching; let it finish.
        if (inflightUnspecified || inflightUserId !== null) return true
        // Bump the generation so any older in-flight load can't overwrite this result.
        const request = ++generation
        try {
          const loaded = await loadWorkspace(supabase)
          if (cancelled || request !== generation) return true
          if (loadedUserId && loaded.userId !== loadedUserId) {
            // Signed in as a different user now: fall back to the full load path.
            void loadSupabase(loaded.userId, true)
            return true
          }
          applyLoaded(loaded)
          // Drop cached chart previews so replaced chart images are re-resolved.
          sessionCharts.clear()
          return true
        } catch (cause) {
          if (cancelled || request !== generation) return true
          // Keep the current view: only surface the error banner if nothing is shown yet.
          if (loadedUserId === null) applyError(cause)
          throw cause
        }
      }

      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange((event, session) => {
        if (event === "SIGNED_OUT") {
          clearWorkspace()
          return
        }
        if (event !== "SIGNED_IN" && event !== "TOKEN_REFRESHED") return
        const nextId = session?.user?.id
        if (!nextId || nextId === loadedUserId) return
        // Leave the auth callback before getUser() / workspace queries. A nested
        // refresh from inside TOKEN_REFRESHED deadlocks the client lock.
        setTimeout(() => {
          if (!cancelled) void loadSupabase(nextId)
        }, 0)
      })
      unsubscribe = () => subscription.unsubscribe()
      await loadSupabase(null)
    }

    void boot()

    return () => {
      cancelled = true
      generation += 1
      unsubscribe()
      reloadRef.current = () => {}
      refreshRef.current = async () => false
    }
  }, [])

  function commit(next: JournalSnapshot) {
    setSnapshot(next)
    if (modeRef.current === "demo") writeLocal(next, selectedRef.current)
  }

  const value = useMemo<Store>(() => {
    return {
      ready,
      mode,
      email,
      error,
      today,
      accounts: snapshot.accounts,
      playbooks: snapshot.playbooks,
      trades: snapshot.trades,
      tags: snapshot.tags,
      journals: snapshot.journals,
      reviews: snapshot.reviews,
      dismissedSuggestionIds: snapshot.dismissedSuggestionIds,
      selectedAccountId,
      drawer,
      setSelectedAccountId: (id) => {
        setSelectedAccountIdState(id)
        selectedRef.current = id
        if (modeRef.current === "demo") writeLocal(snapshot, id)
      },
      saveAccount: async (account) => {
        if (modeRef.current === "supabase") await saveAccount(createClient(), account)
        const exists = snapshot.accounts.some((item) => item.id === account.id)
        const accounts = exists
          ? snapshot.accounts.map((item) => (item.id === account.id ? account : item))
          : [account, ...snapshot.accounts]
        commit({ ...snapshot, accounts })
        toast.success(exists ? "Account updated" : "Demo account created")
      },
      savePlaybook: async (playbook) => {
        if (modeRef.current === "supabase") await savePlaybook(createClient(), playbook)
        const exists = snapshot.playbooks.some((item) => item.id === playbook.id)
        const playbooks = exists
          ? snapshot.playbooks.map((item) => (item.id === playbook.id ? playbook : item))
          : [playbook, ...snapshot.playbooks]
        commit({ ...snapshot, playbooks })
        toast.success(exists ? "Playbook updated" : "Playbook created")
      },
      saveTrade: async (trade, chartFile) => {
        let next = trade
        if (chartFile && modeRef.current === "demo") {
          if (chartFile.size <= 350_000) {
            const dataUrl = await readFile(chartFile)
            next = { ...trade, chartDataUrl: dataUrl, chartPath: null }
          } else {
            sessionCharts.set(trade.id, URL.createObjectURL(chartFile))
            toast.message("Preview only", {
              description: "Demo mode stores screenshots up to 350KB in this browser. Larger files stay for this session.",
            })
          }
        }
        if (modeRef.current === "supabase") {
          next = await saveTrade(createClient(), trade, chartFile)
          if (chartFile) sessionCharts.set(next.id, URL.createObjectURL(chartFile))
        }
        const exists = snapshot.trades.some((item) => item.id === next.id)
        const trades = exists
          ? snapshot.trades.map((item) => (item.id === next.id ? next : item))
          : [next, ...snapshot.trades]
        commit({ ...snapshot, trades })
        toast.success(exists ? "Trade updated" : "Trade logged")
      },
      saveJournal: async (journal) => {
        if (modeRef.current === "supabase") await saveJournal(createClient(), journal)
        const exists = snapshot.journals.some((item) => item.id === journal.id)
        const journals = exists
          ? snapshot.journals.map((item) => (item.id === journal.id ? journal : item))
          : [journal, ...snapshot.journals]
        commit({ ...snapshot, journals })
        toast.success("Daily journal saved")
      },
      saveReview: async (review) => {
        if (modeRef.current === "supabase") await saveReview(createClient(), review)
        const match = snapshot.reviews.find(
          (item) =>
            item.periodType === review.periodType &&
            item.periodStart === review.periodStart &&
            item.accountId === review.accountId
        )
        const saved = match ? { ...review, id: match.id } : review
        const reviews = match
          ? snapshot.reviews.map((item) => (item.id === match.id ? saved : item))
          : [saved, ...snapshot.reviews]
        commit({ ...snapshot, reviews })
        toast.success("Review saved")
      },
      dismissSuggestion: async (input) => {
        if (snapshot.dismissedSuggestionIds.includes(input.id)) return
        if (modeRef.current === "supabase") {
          await dismissSuggestion(createClient(), {
            ruleKey: input.id,
            title: input.title,
            body: input.detail,
            tradeIds: input.tradeIds,
            accountId: selectedRef.current === "all" ? null : selectedRef.current,
          })
        }
        commit({
          ...snapshot,
          dismissedSuggestionIds: [...snapshot.dismissedSuggestionIds, input.id],
        })
      },
      resetDemo: () => {
        const fresh = buildSeed()
        sessionCharts.clear()
        setSelectedAccountIdState("all")
        selectedRef.current = "all"
        setSnapshot(fresh)
        writeLocal(fresh, "all")
        toast.success("Demo data reset")
      },
      signOut: async () => {
        if (!isSupabaseConfigured()) return
        await createClient().auth.signOut()
        router.push("/login")
        router.refresh()
      },
      reload: () => reloadRef.current(),
      refreshing,
      refresh: () => {
        if (refreshInflightRef.current) return refreshInflightRef.current
        setRefreshing(true)
        const run = (async () => {
          // Keep the spinner visible briefly so a fast refresh still reads as one.
          const minimum = new Promise((resolve) => setTimeout(resolve, 400))
          let ok = false
          try {
            ok = await refreshRef.current()
          } catch (cause) {
            ok = false
            toast.error("Couldn't refresh", {
              description: cause instanceof Error ? cause.message : "Please check your connection and try again.",
            })
          }
          await minimum
          return ok
        })()
        refreshInflightRef.current = run
        void run.finally(() => {
          refreshInflightRef.current = null
          setRefreshing(false)
        })
        return run
      },
      openTradeDrawer: (options) => {
        setDrawer({
          open: true,
          tradeId: options?.tradeId ?? null,
          accountId: options?.accountId ?? null,
        })
      },
      closeTradeDrawer: () => setDrawer({ open: false, tradeId: null, accountId: null }),
      chartPreview: (trade) => trade.chartDataUrl || sessionCharts.get(trade.id) || null,
      resolveChartUrl: async (trade) => {
        const local = trade.chartDataUrl || sessionCharts.get(trade.id)
        if (local) return local
        if (!trade.chartPath || modeRef.current !== "supabase") return null
        return chartSignedUrl(createClient(), trade.chartPath)
      },
    }
    // snapshot identity is the dependency that matters for writes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, mode, email, error, today, snapshot, selectedAccountId, drawer, refreshing, router])

  return <JournalContext.Provider value={value}>{children}</JournalContext.Provider>
}

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

export function useJournal(): Store {
  const store = useContext(JournalContext)
  if (!store) throw new Error("useJournal must be used within JournalProvider")
  return store
}
