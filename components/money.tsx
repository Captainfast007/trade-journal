import { formatMoney, formatPct, formatProfitFactor, formatR, signedClass } from "@/lib/format"
import type { Currency } from "@/lib/types"
import { cn } from "@/lib/utils"

export function Money({
  value,
  currency,
  sign = false,
  className,
}: {
  value: number
  currency: Currency
  sign?: boolean
  className?: string
}) {
  return <span className={cn(signedClass(sign ? value : value < 0 ? value : 0), className)}>{formatMoney(value, currency, sign)}</span>
}

export function Signed({
  value,
  children,
  className,
}: {
  value: number | null | undefined
  children: React.ReactNode
  className?: string
}) {
  return <span className={cn(signedClass(value), className)}>{children}</span>
}

export function Pct({ value, sign = false }: { value: number | null | undefined; sign?: boolean }) {
  return <span className={signedClass(sign ? value : 0)}>{formatPct(value, sign)}</span>
}

export function RValue({ value }: { value: number | null | undefined }) {
  return <span className={signedClass(value)}>{formatR(value)}</span>
}

export function ProfitFactor({ value }: { value: number | null | undefined }) {
  const tone = value == null ? null : !Number.isFinite(value) ? 1 : value - 1
  return <span className={signedClass(tone)}>{formatProfitFactor(value)}</span>
}
