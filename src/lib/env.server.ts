import "server-only";

// Secret settings. These are only read on the server and never sent to the browser.
// Each phase that needs one calls requireEnv(), so a missing key gives a clear error
// in the server log instead of a silent failure.
type SecretName =
  | "SUPABASE_SECRET_KEY" // Supabase secret key (sb_secret_…): background jobs and server writes
  | "GEMINI_API_KEY" // free website check for visitors (Phase 4)
  | "ANTHROPIC_API_KEY" // Claude for logged-in users: onboarding (Phase 2) and later scoring
  | "KVK_API_KEY" // KVK company data (Phase 3). Without it the free KVK test environment is used
  | "MOLLIE_API_KEY" // payments (Phase 8)
  | "CRON_SECRET"; // protects the endpoints that scheduled jobs call

export function requireEnv(name: SecretName): string {
  const value = process.env[name];
  if (!value) throw new Error(`Instelling ${name} ontbreekt. Zet hem in .env.local (lokaal) of in Hostinger.`);
  return value;
}

export function hasEnv(name: SecretName): boolean {
  return Boolean(process.env[name]);
}
