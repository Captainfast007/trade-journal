import type { Currency } from "@/lib/types"

export function formatMoney(
  value: number,
  currency: Currency,
  withSign = false
): string {
  const abs = Math.abs(value)
  const formatted = new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(abs)
  if (value < 0) return `-${formatted}`
  if (withSign && value > 0) return `+${formatted}`
  return formatted
}

export function formatPct(value: number | null | undefined, withSign = false): string {
  if (value == null || !Number.isFinite(value)) return "—"
  const body = `${Math.abs(value).toFixed(2)}%`
  if (value < 0) return `-${body}`
  if (withSign && value > 0) return `+${body}`
  return body
}

export function formatR(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—"
  const body = `${Math.abs(value).toFixed(2)}R`
  if (value < 0) return `-${body}`
  if (value > 0) return `+${body}`
  return body
}

export function formatNumber(value: number | null | undefined, digits = 2): string {
  if (value == null || !Number.isFinite(value)) return "—"
  return value.toFixed(digits)
}

export function formatProfitFactor(value: number | null | undefined): string {
  if (value == null) return "—"
  if (!Number.isFinite(value)) return "∞"
  return value.toFixed(2)
}

export function toneClass(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value) || value === 0) {
    return "text-muted-foreground"
  }
  return value > 0
    ? "text-emerald-600 dark:text-emerald-400"
    : "text-rose-600 dark:text-rose-400"
}

export function signedClass(value: number | null | undefined): string {
  return `num ${toneClass(value)}`
}
