import type { DateRangeKey } from "@/lib/types"

export function sessionDate(iso: string | null | undefined): string | null {
  if (!iso) return null
  return iso.slice(0, 10)
}

export function weekdayIndex(isoDate: string): number {
  const [year, month, day] = isoDate.split("-").map(Number)
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay()
}

export const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const

export function formatIsoDate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

export function addDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number)
  const utc = new Date(Date.UTC(year, month - 1, day))
  utc.setUTCDate(utc.getUTCDate() + days)
  return utc.toISOString().slice(0, 10)
}

export function startOfWeek(isoDate: string): string {
  const diff = weekdayIndex(isoDate) === 0 ? -6 : 1 - weekdayIndex(isoDate)
  return addDays(isoDate, diff)
}

export function startOfMonth(isoDate: string): string {
  return `${isoDate.slice(0, 7)}-01`
}

export function endOfMonth(isoDate: string): string {
  const [year, month] = isoDate.split("-").map(Number)
  const utc = new Date(Date.UTC(year, month, 0))
  return utc.toISOString().slice(0, 10)
}

export function rangeBounds(
  range: DateRangeKey,
  today: string
): { start: string | null; end: string } {
  if (range === "ALL") return { start: null, end: today }
  if (range === "YTD") return { start: `${today.slice(0, 4)}-01-01`, end: today }
  const lookback = range === "7D" ? 6 : range === "30D" ? 29 : 89
  return { start: addDays(today, -lookback), end: today }
}

export function inDateWindow(
  iso: string | null,
  start: string | null,
  end: string | null
): boolean {
  const day = sessionDate(iso)
  if (!day) return false
  if (start && day < start) return false
  if (end && day > end) return false
  return true
}

export function formatDisplayDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number)
  const utc = new Date(Date.UTC(year, month - 1, day))
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(utc)
}

export function formatDisplayDateTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date)
}

export function monthLabel(isoDate: string): string {
  const [year, month] = isoDate.split("-").map(Number)
  const utc = new Date(Date.UTC(year, month - 1, 1))
  return new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(utc)
}

export function shiftMonth(isoMonthStart: string, delta: number): string {
  const [year, month] = isoMonthStart.split("-").map(Number)
  const utc = new Date(Date.UTC(year, month - 1 + delta, 1))
  return utc.toISOString().slice(0, 10)
}

export function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return ""
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso.slice(0, 16)
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function fromDatetimeLocalValue(value: string): string | null {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toISOString()
}
