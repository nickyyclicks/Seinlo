import "server-only";
import { createClient } from "@supabase/supabase-js";
import { requireEnv } from "@/lib/env.server";
import { supabaseEnv } from "./env";

// Server-only client with full database access (bypasses Row Level Security).
// Use it only in background jobs and trusted server code, never with user-chosen agency ids
// unless membership has been checked first.
export function createAdminClient() {
  const env = supabaseEnv();
  if (!env) throw new Error("Supabase is niet ingesteld.");
  return createClient(env.url, requireEnv("SUPABASE_SECRET_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
