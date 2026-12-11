import "server-only";
import { createHash } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { AuditResult } from "./build";
import type { Screenshots } from "./run";

// The public website check page: anyone with the link can open it, without logging in.
// The link is a long random code, so it cannot be guessed. The page is loaded by the server.

export type PublicAudit = {
  id: string;
  agencyId: string;
  url: string;
  companyName: string | null;
  createdAt: string;
  result: AuditResult;
  screenshots: Screenshots;
  agency: { name: string; color: string | null; logo: string | null; email: string | null; phone: string | null; website: string | null };
};

const TOKEN = /^[a-f0-9]{64}$/;

export async function loadPublicAudit(token: string): Promise<PublicAudit | null> {
  if (!TOKEN.test(token)) return null;
  const db = createAdminClient();
  const { data: a } = await db.from("audits").select("id, agency_id, url, company_name, created_at, results, screenshots").eq("public_token", token).maybeSingle();
  if (!a || (a.results as AuditResult | null)?.version !== 1) return null;
  const [{ data: agency }, { data: profile }] = await Promise.all([
    db.from("agencies").select("name").eq("id", a.agency_id).maybeSingle(),
    db.from("agency_profiles").select("brand_color, logo_data, contact_email, contact_phone, website").eq("agency_id", a.agency_id).maybeSingle(),
  ]);
  const shots = (a.screenshots ?? {}) as Partial<Screenshots>;
  return {
    id: a.id as string,
    agencyId: a.agency_id as string,
    url: a.url as string,
    companyName: (a.company_name as string | null) ?? null,
    createdAt: a.created_at as string,
    result: a.results as AuditResult,
    screenshots: { mobile: shots.mobile ?? null, desktop: shots.desktop ?? null },
    agency: {
      name: (agency?.name as string | undefined) ?? "",
      color: (profile?.brand_color as string | null) ?? null,
      logo: (profile?.logo_data as string | null) ?? null,
      email: (profile?.contact_email as string | null) ?? null,
      phone: (profile?.contact_phone as string | null) ?? null,
      website: (profile?.website as string | null) ?? null,
    },
  };
}

// Link previews (WhatsApp, Slack, LinkedIn, mail scanners) and bots open links too. Those are not
// people reading the check, so they are not counted.
const NOT_A_PERSON = /bot|crawl|spider|slurp|preview|fetch|scan|facebookexternalhit|whatsapp|slack|telegram|discord|linkedin|skype|embedly|pinterest|vkshare|curl|wget|python|java\/|go-http|axios|node|headless|lighthouse|inspectiontool|bingpreview|outlook|microsoft office|ms-office|teams|google-safety|proofpoint|mimecast|barracuda/i;

export function isPerson(userAgent: string) {
  return userAgent.length > 20 && !NOT_A_PERSON.test(userAgent);
}

// Is the person looking a member of the agency that made the check? Their own views do not count.
export async function viewerIsMember(agencyId: string): Promise<boolean> {
  try {
    const { data } = await (await createClient()).auth.getUser();
    if (!data.user) return false;
    const { count } = await createAdminClient().from("agency_members").select("user_id", { count: "exact", head: true }).eq("agency_id", agencyId).eq("user_id", data.user.id);
    return (count ?? 0) > 0;
  } catch {
    return false;
  }
}

// Records one view. No IP address is stored: only a one-way code made from the IP address, the
// browser and the day, so the same visitor reloading the page within half an hour counts once.
export async function recordView(auditId: string, ip: string, userAgent: string, now = new Date()) {
  const pepper = process.env.SUPABASE_SECRET_KEY ?? "seinlo";
  const visitor = createHash("sha256").update(`${pepper}|${auditId}|${ip}|${userAgent}|${now.toISOString().slice(0, 10)}`).digest("hex").slice(0, 32);
  const db = createAdminClient();
  const since = new Date(now.getTime() - 30 * 60 * 1000).toISOString();
  const { count } = await db.from("audit_views").select("id", { count: "exact", head: true }).eq("audit_id", auditId).eq("visitor_hash", visitor).gte("viewed_at", since);
  if ((count ?? 0) > 0) return;
  await db.from("audit_views").insert({ audit_id: auditId, visitor_hash: visitor });
}
