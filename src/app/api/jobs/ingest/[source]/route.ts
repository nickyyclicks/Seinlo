import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { runIngestion } from "@/lib/data/ingest";
import { DISCOVERY_SOURCES, isDiscoverySource } from "@/lib/data/sources";
import { jobAuthorised } from "@/lib/job-auth";

// Starts an import from one discovery source, for example POST /api/jobs/ingest/osm with
// { "gemeente": "Groningen", "sectors": ["bakkerijen"], "max": 100 }.
// Called by a scheduled job (later) or by hand, never by the browser: it needs
// "Authorization: Bearer <CRON_SECRET>". On a local development server it also accepts calls from
// the same computer without the secret, so imports can be tried before scheduling.

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const Limits = z.object({
  max: z.number().int().min(1).max(500).optional(),
  refreshDays: z.number().int().min(0).max(365).optional(),
});

export async function POST(req: NextRequest, ctx: { params: Promise<{ source: string }> }) {
  if (!jobAuthorised(req)) return NextResponse.json({ error: "Niet toegestaan." }, { status: 401 });
  const { source } = await ctx.params;
  if (!isDiscoverySource(source)) return NextResponse.json({ error: `Onbekende bron "${source}".` }, { status: 404 });

  const body = await req.json().catch(() => ({}));
  const def = DISCOVERY_SOURCES[source];
  const query = def.query.safeParse(body);
  const limits = Limits.safeParse(body);
  if (!query.success) return NextResponse.json({ error: query.error.issues[0].message }, { status: 400 });
  if (!limits.success) return NextResponse.json({ error: limits.error.issues[0].message }, { status: 400 });

  try {
    const report = await runIngestion(def.create(), query.data, { maxFetches: limits.data.max, refreshDays: limits.data.refreshDays });
    const nothing = !report.created && !report.updated && !report.unchanged;
    return NextResponse.json(report, { status: report.errors.length && nothing ? 502 : 200 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Import mislukt." }, { status: 500 });
  }
}
