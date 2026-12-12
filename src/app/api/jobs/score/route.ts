import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { jobAuthorised } from "@/lib/job-auth";
import { runScoring } from "@/lib/scoring/engine";

// Scores companies with open signals for every onboarded agency and fills today's shortlist.
// Body (all optional): { "agencyId": "...", "includeTest": false }
// With includeTest the test companies (fictional data) are scored too; those scores never become leads.

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const Body = z.object({ agencyId: z.string().uuid().optional(), includeTest: z.boolean().optional() });

export async function POST(req: NextRequest) {
  if (!jobAuthorised(req)) return NextResponse.json({ error: "Niet toegestaan." }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  try {
    return NextResponse.json(await runScoring(parsed.data));
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Scoren mislukt." }, { status: 500 });
  }
}
