import { createBrowserClient } from "@supabase/ssr"
import { supabaseKey, supabaseUrl } from "@/lib/supabase/env"

export function createClient() {
  const url = supabaseUrl()
  const key = supabaseKey()
  if (!url || !key) {
    throw new Error("Supabase environment variables are not configured.")
  }
  return createBrowserClient(url, key, {
    global: {
      // Always hit Supabase directly so a manual refresh never re-renders a cached response.
      fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
    },
  })
}
