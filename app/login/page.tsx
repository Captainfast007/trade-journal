"use client"

import { useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { createClient } from "@/lib/supabase/client"
import { isSupabaseConfigured } from "@/lib/supabase/env"

export default function LoginPage() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const configured = isSupabaseConfigured()

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)
    const { error: signInError } = await createClient().auth.signInWithPassword({ email, password })
    setPending(false)
    if (signInError) {
      setError(signInError.message)
      return
    }
    // Full document load. router.push() does not remount the root provider, so a
    // workspace that failed while signed out would stay empty.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- intentional full navigation
    window.location.assign("/")
  }

  return (
    <main className="mx-auto flex min-h-svh max-w-sm flex-col justify-center gap-6 px-4">
      <div>
        <h1 className="text-2xl font-medium">Sign in</h1>
        <p className="text-sm text-muted-foreground">Meridian keeps each journal behind your Supabase account.</p>
      </div>
      {configured ? (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <Input type="email" required placeholder="Email" value={email} onChange={(event) => setEmail(event.target.value)} />
          <Input type="password" required placeholder="Password" value={password} onChange={(event) => setPassword(event.target.value)} />
          {error ? <p className="text-sm text-rose-500">{error}</p> : null}
          <Button type="submit" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</Button>
          <Link href="/signup" className="text-center text-sm text-muted-foreground underline">
            Create an account
          </Link>
        </form>
      ) : (
        <div className="rounded-xl border border-border p-4 text-sm text-muted-foreground">
          Supabase is not configured, so the app is in interactive demo mode.
          <Link href="/" className="mt-3 block text-foreground underline">
            Open the demo
          </Link>
        </div>
      )}
    </main>
  )
}
