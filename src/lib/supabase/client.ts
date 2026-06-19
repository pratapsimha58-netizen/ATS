import { createBrowserClient } from '@supabase/ssr'

export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) {
    // Return a no-op proxy during SSR prerender when env vars are not yet set
    if (typeof window === 'undefined') {
      return { auth: { signInWithOAuth: async () => {}, signOut: async () => {}, getUser: async () => ({ data: { user: null } }) } } as any
    }
    throw new Error('Missing Supabase environment variables')
  }
  return createBrowserClient(url, key)
}
