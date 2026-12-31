import { createClient } from '@supabase/supabase-js'

// Full database access. Server only, and only after the caller's role has been checked.
// It carries no user session, unlike createServiceClient in ./server.
export function createAdminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
