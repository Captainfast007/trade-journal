import { createServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"
import { supabaseKey, supabaseUrl } from "@/lib/supabase/env"

export async function createClient() {
  const url = supabaseUrl()
  const key = supabaseKey()
  if (!url || !key) {
    throw new Error("Supabase environment variables are not configured.")
  }
  const cookieStore = await cookies()
  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet, _headers) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options)
          })
        } catch {
          // Server Components cannot always write cookies. The proxy refreshes the session.
        }
      },
    },
  })
}
