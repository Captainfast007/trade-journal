"use client"

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { formatDisplayDate } from "@/lib/dates"
import { formatMoney } from "@/lib/format"
import type { EquityPoint } from "@/lib/analytics"
import type { Currency } from "@/lib/types"

export function EquityChart({
  points,
  currency,
}: {
  points: EquityPoint[]
  currency: Currency
}) {
  const rising = points.length < 2 || points[points.length - 1].equity >= points[0].equity
  const color = rising ? "#34d399" : "#fb7185"
  const equities = points.map((point) => point.equity)
  const low = Math.min(...equities)
  const high = Math.max(...equities)
  const pad = Math.max((high - low) * 0.2, Math.abs(high) * 0.002, 1)
  const data = points.map((point, index) => ({
    ...point,
    label: index === 0 ? "Start" : formatDisplayDate(point.label),
  }))

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={`equity-${currency}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.35} />
              <stop offset="100%" stopColor={color} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            minTickGap={28}
          />
          <YAxis
            tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            width={92}
            domain={[low - pad, high + pad]}
            tickFormatter={(value: number) =>
              formatMoney(value, currency).replace(/\.00$/, "")
            }
          />
          <Tooltip
            cursor={{ stroke: "var(--border)" }}
            contentStyle={{
              background: "var(--popover)",
              border: "1px solid var(--border)",
              borderRadius: 10,
              color: "var(--popover-foreground)",
              fontSize: 12,
            }}
            formatter={(value) => [formatMoney(Number(value), currency), "Equity"]}
          />
          <Area
            type="monotone"
            dataKey="equity"
            stroke={color}
            strokeWidth={2}
            fill={`url(#equity-${currency})`}
            dot={false}
            activeDot={{ r: 4, strokeWidth: 0 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
