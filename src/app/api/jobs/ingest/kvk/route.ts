import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { runIngestion } from "@/lib/data/ingest";
import { kvkSource } from "@/lib/data/sources/kvk";

// Starts a KVK import. Called by a scheduled job (later) or by hand, never by the browser:
// it needs "Authorization: Bearer <CRON_SECRET>". On a local development server it also accepts
// calls from the same computer without the secret, so imports can be tried before scheduling.
//
// Body: { "plaats": "Groningen", "max": 25 }  (or "postcode" / "naam" instead of "plaats")
// Without KVK_API_KEY the KVK test environment is used and everything is stored as test data.

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const Body = z.object({
  plaats: z.string().trim().min(2).max(80).optional(),
  postcode: z.string().trim().regex(/^[1-9][0-9]{3}\s?[A-Za-z]{2}$/).optional(),
  naam: z.string().trim().min(2).max(120).optional(),
  max: z.number().int().min(1).max(500).optional(),
  refreshDays: z.number().int().min(0).max(365).optional(),
}).refine((b) => b.plaats || b.postcode || b.naam, { message: "Geef plaats, postcode of naam op." });

function authorised(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") === `Bearer ${secret}`) return true;
  const host = req.nextUrl.hostname;
  return process.env.NODE_ENV === "development" && (host === "localhost" || host === "127.0.0.1");
}

export async function POST(req: NextRequest) {
  if (!authorised(req)) return NextResponse.json({ error: "Niet toegestaan." }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  const { max, refreshDays, ...query } = parsed.data;
  try {
    const report = await runIngestion(kvkSource({ apiKey: process.env.KVK_API_KEY }), query, { maxFetches: max, refreshDays });
    return NextResponse.json(report, { status: report.errors.length && !report.created && !report.updated && !report.unchanged ? 502 : 200 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Import mislukt." }, { status: 500 });
  }
}
