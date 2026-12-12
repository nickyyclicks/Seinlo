import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { requireEnv } from "@/lib/env.server";

// Claude is the only AI provider in Seinlo (paid API, not used for training). The free website check for
// visitors will use Claude too: free Gemini may not be offered to users in the EU.
export const CLAUDE_MODEL = "claude-opus-5-5";

let client: Anthropic | null = null;
export function claude(): Anthropic {
  client ??= new Anthropic({ apiKey: requireEnv("ANTHROPIC_API_KEY"), maxRetries: 2, timeout: 120_000 });
  return client;
}
