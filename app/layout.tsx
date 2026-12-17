import type { Metadata } from "next"
import type { ReactNode } from "react"
import { Geist, Geist_Mono } from "next/font/google"
import { Suspense } from "react"
import { AppShell } from "@/components/shell"
import { ThemeProvider } from "@/components/theme-provider"
import { TooltipProvider } from "@/components/ui/tooltip"
import { Toaster } from "@/components/ui/sonner"
import { ClientOnly } from "@/components/client-only"
import { JournalProvider } from "@/lib/store"
import "./globals.css"

const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
})

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
})

export const metadata: Metadata = {
  title: {
    default: "Meridian",
    template: "%s · Meridian",
  },
  description: "Demo-account trade journal with strategy KPIs, reviews, and suggestions.",
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full bg-background font-sans text-foreground">
        <ClientOnly fallback={<div className="min-h-svh bg-background" />}>
          <ThemeProvider>
            <TooltipProvider>
              <JournalProvider>
                <Suspense fallback={<div className="min-h-svh bg-background" />}>
                  <AppShell>{children}</AppShell>
                </Suspense>
              </JournalProvider>
              <Toaster />
            </TooltipProvider>
          </ThemeProvider>
        </ClientOnly>
      </body>
    </html>
  )
}
