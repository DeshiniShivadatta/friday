import { createBrowserClient } from '@supabase/ssr'

export function createClient() {
  return createBrowserClient(
    "https://nuysdkqgphvswdvjafsz.supabase.co",
    "sb_publishable_h7hGEZixrQqKE9yVpDjZBA_uuTIgCP3"
  )
}
