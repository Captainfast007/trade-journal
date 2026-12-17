export function supabaseUrl(): string | undefined {
  const value = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  return value ? value : undefined
}

export function supabaseKey(): string | undefined {
  const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim()
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
  return publishable || anon || undefined
}

export function isSupabaseConfigured(): boolean {
  return Boolean(supabaseUrl() && supabaseKey())
}
