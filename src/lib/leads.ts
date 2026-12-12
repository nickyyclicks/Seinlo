import "server-only";
import type { CompanyProfile } from "@/lib/discovery/read-company";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SignalType } from "@/components/SignalBadge";
import type { DetailSignal, EvidenceLink, FieldChange, LeadEvent, FeedbackReason, LeadListItem, LeadStatus, LostReason } from "./leads-shared";

// Loads an agency's leads and a single lead's company profile. Always with the logged-in user's
// database client, so the security rules decide what is visible: only the agency's own leads, and
// never test companies.

const SHOWN: SignalType[] = ["job", "speed", "seo", "grow", "tender"];
const MAX_LEADS = 2000;

type CompanyCols = { id: string; name: string; municipality: string | null; city: string | null };

export async function listLeads(db: SupabaseClient, agencyId: string): Promise<LeadListItem[]> {
  const { data, error } = await db
    .from("leads")
    .select("id, company_id, score, reason, status, signal_ids, shortlisted_on, status_changed_at, assigned_to, deal_value_cents, company:companies(id, name, municipality, city)")
    .eq("agency_id", agencyId)
    .order("score", { ascending: false })
    .limit(MAX_LEADS);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown as {
    id: string; company_id: string; score: number; reason: string; status: LeadStatus; signal_ids: string[]; shortlisted_on: string;
    status_changed_at: string; assigned_to: string | null; deal_value_cents: number | null; company: CompanyCols | null;
  }[];
  const types = await signalTypes(db, rows.flatMap((r) => r.signal_ids));
  return rows.filter((r) => r.company).map((r) => ({
    id: r.id,
    companyId: r.company_id,
    score: r.score,
    reason: r.reason,
    status: r.status,
    name: r.company!.name,
    place: r.company!.municipality ?? r.company!.city ?? "",
    signals: [...new Set(r.signal_ids.map((id) => types.get(id)).filter((t): t is SignalType => !!t && SHOWN.includes(t)))],
    shortlistedOn: r.shortlisted_on,
    statusChangedAt: r.status_changed_at,
    assignedTo: r.assigned_to,
    dealValueCents: r.deal_value_cents,
  }));
}

async function signalTypes(db: SupabaseClient, ids: string[]) {
  const map = new Map<string, SignalType>();
  const unique = [...new Set(ids)];
  for (let i = 0; i < unique.length; i += 300) {
    const { data } = await db.from("signals").select("id, type").in("id", unique.slice(i, i + 300));
    for (const s of (data ?? []) as { id: string; type: SignalType }[]) map.set(s.id, s.type);
  }
  return map;
}

export type LeadDetail = {
  lead: {
    id: string; score: number; reason: string; status: LeadStatus; feedback: 1 | -1 | null; notes: string; dealValueCents: number | null; lostReason: LostReason | null; feedbackReason: FeedbackReason | null;
    assignedTo: string | null; createdAt: string; why: { label: string; points: number; max: number; lines: string[] }[] | null; scoredAt: string | null;
  };
  company: {
    id: string; name: string; legalForm: string | null; street: string | null; houseNumber: string | null; postcode: string | null;
    place: string; province: string | null; sectors: string[]; sizeBand: string | null; website: string | null;
    doNotContact: boolean; needsReverification: boolean; fetchedAt: string;
    // Where each fact came from: field -> source id (website, pdok, seinlo, ...).
    fieldSources: Record<string, string>;
    // Ids that other sources use for this company. kvk: only ever one the company shows on its own website.
    identifiers: { kind: string; value: string; source: string }[];
    // What the company's own website says about it (services, social media, technologies, contact routes).
    profile: (CompanyProfile & { checkedAt: string }) | null;
    // When Seinlo last checked the website for signals (for the "check again" button, once a week).
    websiteCheckedAt: string | null;
  };
  signals: DetailSignal[];
  changes: FieldChange[];
  events: LeadEvent[];
  team: { id: string; name: string }[];
};

export async function getLeadDetail(db: SupabaseClient, agencyId: string, leadId: string): Promise<LeadDetail | null> {
  const { data: l } = await db
    .from("leads")
    .select("id, company_id, score, reason, status, feedback, notes, deal_value_cents, assigned_to, created_at, lost_reason, feedback_reason, stored:lead_scores!leads_score_id_fkey(components, computed_at)")
    .eq("agency_id", agencyId).eq("id", leadId).maybeSingle();
  if (!l) return null;
  const lead = l as unknown as {
    id: string; company_id: string; score: number; reason: string; status: LeadStatus; feedback: 1 | -1 | null; notes: string | null;
    deal_value_cents: number | null; assigned_to: string | null; created_at: string; lost_reason: LostReason | null; feedback_reason: FeedbackReason | null;
    stored: { components: { parts?: LeadDetail["lead"]["why"] }; computed_at: string } | null;
  };

  const [{ data: c }, { data: sig }, { data: ch }, { data: ev }, { data: members }, { data: idents }] = await Promise.all([
    db.from("companies").select("id, name, legal_form, street, house_number, postcode, municipality, city, province, sectors, size_band, website_domain, do_not_contact, needs_reverification, field_sources, last_seen_at").eq("id", lead.company_id).maybeSingle(),
    db.from("signals").select("id, type, summary, confidence, source_name, source_url, detected_at, last_seen_at, resolved_at, evidence").eq("company_id", lead.company_id).order("detected_at", { ascending: false }).limit(100),
    db.from("company_field_changes").select("field, old_value, new_value, changed_at, source_id").eq("company_id", lead.company_id).order("changed_at", { ascending: false }).limit(100),
    db.from("lead_events").select("kind, from_value, to_value, created_at, user_id").eq("lead_id", lead.id).order("created_at", { ascending: false }).limit(100),
    db.from("agency_members").select("user_id").eq("agency_id", agencyId).order("created_at"),
    db.from("company_identifiers").select("kind, value, source_id").eq("company_id", lead.company_id),
  ]);
  const [{ data: prof }, { data: web }] = await Promise.all([
    db.from("company_snapshots").select("data, taken_at").eq("company_id", lead.company_id).eq("kind", "profile").order("taken_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("company_snapshots").select("last_seen_at").eq("company_id", lead.company_id).eq("kind", "website").not("data->>domain", "is", null).order("last_seen_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (!c) return null; // a test company, or removed
  const ids = ((members ?? []) as { user_id: string }[]).map((m) => m.user_id);
  const { data: profiles } = ids.length ? await db.from("profiles").select("id, full_name").in("id", ids) : { data: [] };
  const nameOf = new Map(((profiles ?? []) as { id: string; full_name: string | null }[]).map((p) => [p.id, p.full_name?.trim() || ""]));
  const company = c as Record<string, unknown> & { sectors: string[] | null; field_sources: Record<string, { source?: string }> | null };
  const identifiers = ((idents ?? []) as { kind: string; value: string; source_id: string | null }[])
    .map((i) => ({ kind: i.kind, value: i.value, source: i.source_id ?? "" }));
  const fieldSources = Object.fromEntries(Object.entries(company.field_sources ?? {})
    .filter(([, v]) => v && typeof v.source === "string").map(([k, v]) => [k, v.source as string]));

  return {
    lead: {
      id: lead.id, score: lead.score, reason: lead.reason, status: lead.status, feedback: lead.feedback, notes: lead.notes ?? "",
      dealValueCents: lead.deal_value_cents, assignedTo: lead.assigned_to, createdAt: lead.created_at,
      lostReason: lead.lost_reason, feedbackReason: lead.feedback_reason,
      why: lead.stored?.components.parts ?? null, scoredAt: lead.stored?.computed_at ?? null,
    },
    company: {
      id: company.id as string, name: company.name as string, legalForm: company.legal_form as string | null,
      street: company.street as string | null, houseNumber: company.house_number as string | null, postcode: company.postcode as string | null,
      place: (company.municipality ?? company.city ?? "") as string, province: company.province as string | null,
      sectors: company.sectors ?? [], sizeBand: company.size_band as string | null, website: company.website_domain as string | null,
      doNotContact: !!company.do_not_contact, needsReverification: !!company.needs_reverification, fetchedAt: company.last_seen_at as string,
      fieldSources, identifiers,
      profile: prof ? { ...(prof.data as CompanyProfile), checkedAt: ((prof.data as { checkedAt?: string }).checkedAt ?? prof.taken_at) as string } : null,
      websiteCheckedAt: (web?.last_seen_at as string | undefined) ?? null,
    },
    signals: ((sig ?? []) as { id: string; type: SignalType; summary: string; confidence: number; source_name: string; source_url: string; detected_at: string; last_seen_at: string | null; resolved_at: string | null; evidence: unknown }[])
      .filter((s) => SHOWN.includes(s.type))
      .map((s) => ({
        id: s.id, type: s.type, summary: s.summary, confidence: Number(s.confidence ?? 0), sourceName: s.source_name, sourceUrl: s.source_url,
        detectedAt: s.detected_at, lastSeenAt: s.last_seen_at ?? s.detected_at, resolvedAt: s.resolved_at, evidence: evidenceOf(s.evidence, s.source_url),
      })),
    changes: ((ch ?? []) as { field: string; old_value: unknown; new_value: unknown; changed_at: string; source_id: string }[])
      .map((x) => ({ field: x.field, oldValue: x.old_value, newValue: x.new_value, changedAt: x.changed_at, source: x.source_id })),
    events: ((ev ?? []) as { kind: LeadEvent["kind"]; from_value: string | null; to_value: string | null; created_at: string; user_id: string | null }[])
      .map((e) => ({ kind: e.kind, from: e.from_value, to: e.to_value, at: e.created_at, who: e.user_id })),
    team: ids.map((id) => ({ id, name: nameOf.get(id) || "Collega zonder naam" })),
  };
}

// Evidence is a list of { label, value?, url? }. Older signals stored an object; those show their source.
function evidenceOf(raw: unknown, sourceUrl: string): EvidenceLink[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((e): e is Record<string, unknown> => !!e && typeof e === "object" && typeof (e as { label?: unknown }).label === "string")
    .map((e) => ({ label: String(e.label), value: typeof e.value === "string" || typeof e.value === "number" ? String(e.value) : undefined, url: safeUrl(e.url) ?? undefined }))
    .slice(0, 20)
    .map((e) => (e.url || !sourceUrl ? e : { ...e, url: safeUrl(sourceUrl) ?? undefined }));
}

// Only plain web links are ever shown as links.
function safeUrl(u: unknown): string | null {
  if (typeof u !== "string") return null;
  try { const x = new URL(u); return x.protocol === "https:" || x.protocol === "http:" ? x.toString() : null; } catch { return null; }
}
