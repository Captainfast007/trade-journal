"use client"

import { useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { createClient } from "@/lib/supabase/client"
import { isSupabaseConfigured } from "@/lib/supabase/env"

export default function SignupPage() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const configured = isSupabaseConfigured()

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)
    setMessage(null)
    const { data, error: signUpError } = await createClient().auth.signUp({ email, password })
    setPending(false)
    if (signUpError) {
      setError(signUpError.message)
      return
    }
    if (!data.session) {
      setMessage("Check your email to confirm the account, then sign in.")
      return
    }
    // Same full navigation as sign-in: a session created here must not reuse a
    // provider that already stored the signed-out failure.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- intentional full navigation
    window.location.assign("/")
  }

  return (
    <main className="mx-auto flex min-h-svh max-w-sm flex-col justify-center gap-6 px-4">
      <div>
        <h1 className="text-2xl font-medium">Create account</h1>
        <p className="text-sm text-muted-foreground">Your trades stay private to this login.</p>
      </div>
      {configured ? (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <Input type="email" required placeholder="Email" value={email} onChange={(event) => setEmail(event.target.value)} />
          <Input type="password" required minLength={6} placeholder="Password" value={password} onChange={(event) => setPassword(event.target.value)} />
          {error ? <p className="text-sm text-rose-500">{error}</p> : null}
          {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}
          <Button type="submit" disabled={pending}>{pending ? "Creating…" : "Sign up"}</Button>
          <Link href="/login" className="text-center text-sm text-muted-foreground underline">
            Already have an account
          </Link>
        </form>
      ) : (
        <div className="rounded-xl border border-border p-4 text-sm text-muted-foreground">
          Add Supabase keys to enable sign-up. The demo works without them.
          <Link href="/" className="mt-3 block text-foreground underline">
            Open the demo
          </Link>
        </div>
      )}
    </main>
  )
}
