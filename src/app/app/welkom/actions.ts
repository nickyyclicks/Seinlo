"use server";

import { redirect } from "next/navigation";
import { ProfileSchema } from "@/lib/agency-profile-schema";
import { AnalysisError, analyseAgencySite, type AnalysisResult } from "@/lib/ai/analyse-agency";
import { CLAUDE_MODEL } from "@/lib/ai/claude";
import { hasEnv } from "@/lib/env.server";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { SiteError, readAgencySite } from "@/lib/web/read-site";

const ANALYSES_PER_DAY = 10;

export type AnalyseState =
  | { status: "idle" }
  | { status: "error"; message: string; website: string }
  | { status: "done"; analysisId: string; website: string; pages: { url: string; title: string }[]; result: AnalysisResult };

export async function analyseWebsite(_prev: AnalyseState, formData: FormData): Promise<AnalyseState> {
  const website = String(formData.get("website") ?? "").slice(0, 300);
  const fail = (message: string): AnalyseState => ({ status: "error", message, website });

  const { user, agency } = await getSession();
  if (!agency) return fail("Je account hoort nog niet bij een bureau.");
  if (!hasEnv("ANTHROPIC_API_KEY")) return fail("De AI-analyse is nog niet ingesteld. Vul je profiel voor nu zelf in.");

  const supabase = await createClient();
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const { count } = await supabase
    .from("agency_analyses")
    .select("id", { count: "exact", head: true })
    .eq("agency_id", agency.id)
    .gte("created_at", since);
  if ((count ?? 0) >= ANALYSES_PER_DAY) return fail("Je hebt vandaag al vaak laten analyseren. Probeer het morgen opnieuw, of vul je profiel zelf in.");

  let site;
  try {
    site = await readAgencySite(website);
  } catch (e) {
    return fail(e instanceof SiteError ? e.message : "We konden de website niet lezen. Probeer het zo nog eens.");
  }
  const pages = site.pages.map((p) => ({ url: p.url, title: p.title, chars: p.text.length }));

  let result: AnalysisResult;
  try {
    result = await analyseAgencySite(site.pages);
  } catch (e) {
    const message = e instanceof AnalysisError ? e.message : "De analyse lukte niet. Probeer het zo nog eens.";
    if (!(e instanceof AnalysisError)) console.error("analyseAgencySite", e);
    await supabase.from("agency_analyses").insert({
      agency_id: agency.id, website: site.website, pages, model: CLAUDE_MODEL, status: "failed", error: message, created_by: user.id,
    });
    return fail(message);
  }

  const { data, error } = await supabase
    .from("agency_analyses")
    .insert({ agency_id: agency.id, website: site.website, pages, result, model: CLAUDE_MODEL, status: "ok", created_by: user.id })
    .select("id")
    .single();
  if (error || !data) return fail("De analyse kon niet bewaard worden. Probeer het opnieuw.");

  return { status: "done", analysisId: data.id as string, website: site.website, pages: pages.map(({ url, title }) => ({ url, title })), result };
}

export type SaveState = { status: "idle" } | { status: "error"; message: string; field?: string };

export async function saveProfile(input: unknown): Promise<SaveState> {
  const { agency } = await getSession();
  if (!agency) return { status: "error", message: "Je account hoort nog niet bij een bureau." };

  const parsed = ProfileSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { status: "error", message: issue?.message ?? "Controleer je profiel.", field: String(issue?.path[0] ?? "") };
  }
  const p = parsed.data;

  const supabase = await createClient();
  // Only link an analysis that belongs to this agency (row level security hides others).
  if (p.analysis_id) {
    const { data } = await supabase.from("agency_analyses").select("id").eq("id", p.analysis_id).eq("agency_id", agency.id).maybeSingle();
    if (!data) p.analysis_id = null;
  }
  const { data: current } = await supabase.from("agency_profiles").select("onboarded_at").eq("agency_id", agency.id).maybeSingle();

  const dedupe = (xs: string[]) => [...new Map(xs.map((x) => [x.toLowerCase(), x])).values()];
  const { error } = await supabase
    .from("agency_profiles")
    .update({
      website: p.website || null,
      services: dedupe(p.services),
      target_audience: p.target_audience,
      positioning: p.positioning || null,
      tone: p.tone || null,
      default_formality: p.default_formality,
      ideal_clients: p.ideal_clients || null,
      ideal_sectors: dedupe(p.ideal_sectors),
      ideal_sizes: p.ideal_sizes,
      provinces: p.whole_country ? [] : p.provinces,
      whole_country: p.whole_country,
      analysis_id: p.analysis_id,
      onboarded_at: (current?.onboarded_at as string | null) ?? new Date().toISOString(),
    })
    .eq("agency_id", agency.id);
  if (error) {
    console.error("saveProfile", error);
    return { status: "error", message: "Je profiel kon niet opgeslagen worden. Probeer het opnieuw." };
  }
  redirect(current?.onboarded_at ? "/app/profiel?bureau=opgeslagen" : "/app?welkom=1");
}
