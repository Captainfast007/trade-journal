"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  BookOpen,
  ChevronLeft,
  LayoutDashboard,
  Lightbulb,
  Menu,
  Moon,
  NotebookPen,
  Plus,
  RefreshCw,
  RotateCcw,
  Sun,
  Wallet,
} from "lucide-react"
import { useTheme } from "next-themes"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { SIDEBAR_KEY } from "@/lib/seed"
import { useJournal } from "@/lib/store"
import { cn } from "@/lib/utils"
import { TradeDrawer } from "@/components/trade-drawer"

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/accounts", label: "Demo Accounts", icon: Wallet },
  { href: "/playbook", label: "Playbook", icon: BookOpen },
  { href: "/journal", label: "Journal Space", icon: NotebookPen },
  { href: "/reviews", label: "Reviews & Suggestions", icon: Lightbulb },
]

function NavLinks({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname()
  return (
    <nav className="flex flex-col gap-1">
      {NAV.map((item) => {
        const active = item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(`${item.href}/`)
        const Icon = item.icon
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            title={item.label}
            className={cn(
              "flex h-9 items-center gap-2 rounded-lg px-2.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground",
              active && "bg-muted text-foreground",
              collapsed && "justify-center px-0"
            )}
          >
            <Icon className="size-4 shrink-0" />
            {collapsed ? <span className="sr-only">{item.label}</span> : item.label}
          </Link>
        )
      })}
    </nav>
  )
}

function AccountSwitcher() {
  const { accounts, selectedAccountId, setSelectedAccountId } = useJournal()
  const active = accounts.filter((account) => !account.archived)
  return (
    <label className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
      <span className="hidden sm:inline">Account</span>
      <select
        aria-label="Demo account"
        className="h-8 max-w-[240px] truncate rounded-lg border border-border bg-transparent px-2.5 text-sm text-foreground"
        value={active.some((account) => account.id === selectedAccountId) ? selectedAccountId : "all"}
        onChange={(event) => setSelectedAccountId(event.target.value)}
      >
        <option value="all">All accounts</option>
        {active.map((account) => (
          <option key={account.id} value={account.id}>
            {account.name} · {account.currency}
          </option>
        ))}
      </select>
    </label>
  )
}

function RefreshButton() {
  const { refresh, refreshing, ready } = useJournal()
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label="Refresh data"
      title="Refresh data"
      aria-busy={refreshing}
      disabled={!ready || refreshing}
      onClick={() => void refresh()}
    >
      <RefreshCw className={cn(refreshing && "animate-spin")} />
    </Button>
  )
}

function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()
  const dark = resolvedTheme !== "light"
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Toggle color theme"
      onClick={() => setTheme(dark ? "light" : "dark")}
    >
      {dark ? <Sun /> : <Moon />}
    </Button>
  )
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const { mode, email, error, openTradeDrawer, resetDemo, signOut, reload, ready } = useJournal()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)

  useEffect(() => {
    setCollapsed(localStorage.getItem(SIDEBAR_KEY) === "1")
  }, [])

  if (pathname === "/login" || pathname === "/signup") return <>{children}</>

  return (
    <div className="flex min-h-full bg-background">
      <aside
        className={cn(
          "sticky top-0 hidden h-svh shrink-0 flex-col border-r border-border bg-sidebar md:flex",
          collapsed ? "w-16" : "w-60"
        )}
      >
        <div className={cn("flex h-14 items-center gap-2 border-b border-border px-3", collapsed && "justify-center")}>
          <span className="grid size-7 place-items-center rounded-md bg-foreground text-background">
            <svg viewBox="0 0 16 16" className="size-4" aria-hidden>
              <path d="M2 12 L6 8 L9 10 L14 4" fill="none" stroke="currentColor" strokeWidth="1.6" />
            </svg>
          </span>
          {collapsed ? null : (
            <div className="leading-tight">
              <div className="text-sm font-medium">Meridian</div>
              <div className="text-[11px] text-muted-foreground">Trade journal</div>
            </div>
          )}
        </div>
        <div className="flex-1 p-2">
          <NavLinks collapsed={collapsed} />
        </div>
        <div className="border-t border-border p-2">
          {mode === "demo" ? (
            <Button
              variant="ghost"
              className={cn("w-full justify-start", collapsed && "justify-center px-0")}
              onClick={() => setConfirmReset(true)}
            >
              <RotateCcw />
              {collapsed ? <span className="sr-only">Reset demo</span> : "Reset demo"}
            </Button>
          ) : (
            <Button
              variant="ghost"
              className={cn("w-full justify-start", collapsed && "justify-center px-0")}
              onClick={() => void signOut()}
            >
              {collapsed ? "Out" : email ?? "Sign out"}
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            className="mt-1"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => {
              const next = !collapsed
              setCollapsed(next)
              localStorage.setItem(SIDEBAR_KEY, next ? "1" : "0")
            }}
          >
            <ChevronLeft className={cn("transition-transform", collapsed && "rotate-180")} />
          </Button>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-background/90 px-3 backdrop-blur md:px-5">
          <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation">
            <Menu />
          </Button>
          <AccountSwitcher />
          <div className="ml-auto flex items-center gap-2">
            <RefreshButton />
            <ThemeToggle />
            <Button
              className="bg-emerald-600 text-white hover:bg-emerald-500"
              onClick={() => openTradeDrawer()}
              disabled={!ready || Boolean(error)}
            >
              <Plus />
              Log trade
            </Button>
          </div>
        </header>
        {error ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 border-b border-rose-500/30 bg-rose-500/10 px-4 py-2 text-sm text-rose-700 dark:text-rose-200"
          >
            <span>{error}</span>
            <Button type="button" variant="outline" size="sm" onClick={() => reload()}>
              Retry
            </Button>
          </div>
        ) : mode === "demo" ? (
          <div className="flex items-center justify-between gap-3 border-b border-border bg-muted/40 px-4 py-1.5 text-xs text-muted-foreground">
            <span>Interactive demo. Trades, accounts, and notes stay in this browser until you connect Supabase.</span>
          </div>
        ) : null}
        <main className="flex-1 px-3 py-5 md:px-6">{error ? null : children}</main>
      </div>
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-72 sm:max-w-xs">
          <SheetHeader>
            <SheetTitle>Meridian</SheetTitle>
          </SheetHeader>
          <div className="px-3">
            <NavLinks onNavigate={() => setMobileOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>
      <Sheet open={confirmReset} onOpenChange={setConfirmReset}>
        <SheetContent side="right">
          <SheetHeader>
            <SheetTitle>Reset demo data?</SheetTitle>
          </SheetHeader>
          <p className="px-4 text-sm text-muted-foreground">
            This restores the sample accounts, playbooks, and trades. Anything you added in this browser is removed.
          </p>
          <div className="mt-auto flex gap-2 p-4">
            <Button variant="outline" className="flex-1" onClick={() => setConfirmReset(false)}>
              Cancel
            </Button>
            <Button
              className="flex-1"
              onClick={() => {
                resetDemo()
                setConfirmReset(false)
              }}
            >
              Reset
            </Button>
          </div>
        </SheetContent>
      </Sheet>
      <TradeDrawer />
    </div>
  )
}

export function LoadingBlock({ label = "Loading journal" }: { label?: string }) {
  return (
    <div className="flex min-h-40 items-center text-sm text-muted-foreground">{label}…</div>
  )
}
