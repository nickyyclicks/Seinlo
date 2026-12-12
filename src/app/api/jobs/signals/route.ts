import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { jobAuthorised } from "@/lib/job-auth";
import { runSignalDetection } from "@/lib/signals/engine";

// Runs signal detection on a batch of companies (website checks, SEO, vacancies, growth). Not scheduled:
// Seinlo checks websites when an agency searches or presses "Controleer website opnieuw". This route is
// for checking by hand and needs CRON_SECRET.
// Body (all optional): { "max": 25, "refreshDays": 7, "companyIds": [...], "force": false, "includeTest": false }

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const Body = z.object({
  max: z.number().int().min(1).max(200).optional(),
  refreshDays: z.number().int().min(0).max(90).optional(),
  companyIds: z.array(z.string().uuid()).max(200).optional(),
  force: z.boolean().optional(),
  includeTest: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  if (!jobAuthorised(req)) return NextResponse.json({ error: "Niet toegestaan." }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  const { max, ...rest } = parsed.data;
  try {
    return NextResponse.json(await runSignalDetection({ limit: max, ...rest }));
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Signalen zoeken mislukt." }, { status: 500 });
  }
}
