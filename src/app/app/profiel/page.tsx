import { headers } from "next/headers";
import { signOut } from "@/app/(auth)/actions";
import Link from "next/link";
import { COMPANY_SIZES, PROFILE_COLUMNS, profileFromRow } from "@/lib/agency-profile";
import { PLANS } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";
import { formatDate, getSession, trialDaysLeft } from "@/lib/session";
import { originFromHeaders } from "@/lib/url";
import { removeMember, revokeInvite } from "./actions";
import { CopyLink, CreateInviteButton } from "./TeamControls";
import { WritingStyleForm } from "./WritingStyleForm";
import { BrandingForm } from "./BrandingForm";
import { SharingForm } from "./SharingForm";

export const metadata = { title: "Profiel | Seinlo" };

const initialsOf = (name: string) =>
  name.split(" ").filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase() || "?";

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ bureau?: string }> }) {
  const { user, fullName, role, agency } = await getSession();
  const planName = agency ? PLANS.find((p) => p.id === agency.chosen_plan)?.name : undefined;
  const isOwner = role === "owner";

  const supabase = await createClient();
  const [{ data: members }, { data: invites }, { data: seatLimit }] = agency
    ? await Promise.all([
        supabase.from("agency_members").select("user_id, role").eq("agency_id", agency.id).order("created_at"),
        isOwner
          ? supabase
              .from("agency_invites")
              .select("id, token, expires_at")
              .eq("agency_id", agency.id)
              .is("accepted_at", null)
              .gt("expires_at", new Date().toISOString())
              .order("created_at")
          : Promise.resolve({ data: [] as { id: string; token: string; expires_at: string }[] }),
        supabase.rpc("seat_limit", { p_agency: agency.id }),
      ])
    : [{ data: [] }, { data: [] }, { data: 1 }];

  const memberIds = (members ?? []).map((m) => m.user_id as string);
  const { data: profiles } = memberIds.length
    ? await supabase.from("profiles").select("id, full_name").in("id", memberIds)
    : { data: [] };
  const nameOf = new Map((profiles ?? []).map((p) => [p.id as string, (p.full_name as string | null) ?? "Collega"]));

  const seatsUsed = (members?.length ?? 0) + (invites?.length ?? 0);
  const limit = Number(seatLimit ?? 1);
  const origin = originFromHeaders(await headers());
  const { data: profileRow } = agency
    ? await supabase.from("agency_profiles").select(PROFILE_COLUMNS).eq("agency_id", agency.id).maybeSingle()
    : { data: null };
  const bureau = profileFromRow(profileRow as Record<string, unknown> | null);
  // Asked separately, so the rest of the profile still shows if this column is not there yet.
  const { data: styleRow } = agency
    ? await supabase.from("agency_profiles").select("writing_sample").eq("agency_id", agency.id).maybeSingle()
    : { data: null };
  const { data: brandRow } = agency
    ? await supabase.from("agency_profiles").select("brand_color, logo_data, contact_email, contact_phone, share_insights").eq("agency_id", agency.id).maybeSingle()
    : { data: null };
  const saved = (await searchParams).bureau === "opgeslagen";
  const sizes = COMPANY_SIZES.filter((s) => bureau.ideal_sizes.includes(s.id)).map((s) => s.label.toLowerCase());

  return (
    <>
      <h1 className="sn-display-l">Profiel</h1>
      <section className="sn-list">
        <div className="sn-row">
          <span className="sn-avatar sn-avatar--l">{initialsOf(fullName)}</span>
          <div className="sn-row__main">
            <p className="sn-row__title">{fullName}</p>
            <p className="sn-row__sub">{user.email}</p>
          </div>
        </div>
        <div className="sn-row">
          <div className="sn-row__main">
            <p className="sn-row__title">{agency?.name ?? "Geen bureau gevonden"}</p>
            <p className="sn-row__sub">{isOwner ? "Eigenaar" : "Teamlid"}</p>
          </div>
        </div>
        {agency && (
          <div className="sn-row">
            <div className="sn-row__main">
              <p className="sn-row__title">{planName}</p>
              <p className="sn-row__sub">
                {agency.plan === "trial"
                  ? `Proefperiode, nog ${trialDaysLeft(agency.trial_ends_at)} dagen (tot ${formatDate(agency.trial_ends_at)})`
                  : "Actief abonnement"}
              </p>
            </div>
          </div>
        )}
      </section>

      {agency && (
        <section className="sn-stack">
          <div className="sn-section">
            <h2 className="sn-section__title">Bureauprofiel</h2>
            <Link href="/app/welkom" className="sn-btn sn-btn--ghost sn-btn--small">{bureau.onboarded_at ? "Bewerken" : "Invullen"}</Link>
          </div>
          {saved && <p className="sn-notice sn-notice--ok" role="status">Je bureauprofiel is opgeslagen.</p>}
          {bureau.onboarded_at ? (
            <dl className="sn-list sn-profile-facts">
              <div className="sn-row"><dt className="sn-row__sub">Diensten</dt><dd className="sn-row__title">{bureau.services.join(", ")}</dd></div>
              <div className="sn-row"><dt className="sn-row__sub">Doelgroep</dt><dd className="sn-row__title">{bureau.target_audience}</dd></div>
              {(bureau.ideal_sectors.length > 0 || sizes.length > 0) && (
                <div className="sn-row"><dt className="sn-row__sub">Ideale klant</dt><dd className="sn-row__title">{[bureau.ideal_sectors.join(", "), sizes.join(", ")].filter(Boolean).join("; ")}</dd></div>
              )}
              <div className="sn-row"><dt className="sn-row__sub">Werkgebied</dt><dd className="sn-row__title">{bureau.whole_country ? "Heel Nederland" : bureau.provinces.join(", ")}</dd></div>
            </dl>
          ) : (
            <p className="sn-body-s sn-muted">Nog niet ingevuld. Seinlo heeft dit nodig om leads voor je te zoeken.</p>
          )}
        </section>
      )}

      {agency && (
        <section className="sn-stack sn-stack--s" aria-labelledby="h-style">
          <div className="sn-section">
            <h2 id="h-style" className="sn-section__title">Schrijfstijl</h2>
          </div>
          <p className="sn-body-s sn-muted">Seinlo schrijft eerste berichten in jouw stijl. Hoe meer je hier invult, hoe meer ze klinken alsof je ze zelf schreef.</p>
          <WritingStyleForm tone={bureau.tone} sample={(styleRow?.writing_sample as string | null) ?? ""} formality={bureau.default_formality} />
        </section>
      )}

      {agency && (
        <section className="sn-stack sn-stack--s" aria-labelledby="h-brand">
          <div className="sn-section">
            <h2 id="h-brand" className="sn-section__title">Huisstijl voor websitechecks</h2>
          </div>
          <p className="sn-body-s sn-muted">Je websitechecks verschijnen in je eigen logo en kleur, met je contactgegevens eronder.</p>
          <BrandingForm
            color={(brandRow?.brand_color as string | null) ?? null}
            logo={(brandRow?.logo_data as string | null) ?? null}
            email={(brandRow?.contact_email as string | null) ?? ""}
            phone={(brandRow?.contact_phone as string | null) ?? ""}
            website={bureau.website}
            agencyName={agency.name}
          />
        </section>
      )}

      {agency && (
        <section className="sn-stack sn-stack--s" aria-labelledby="h-insights">
          <div className="sn-section">
            <h2 id="h-insights" className="sn-section__title">Anonieme marktinzichten</h2>
          </div>
          <SharingForm share={brandRow?.share_insights !== false} />
        </section>
      )}

      {agency && (
        <section className="sn-stack">
          <div className="sn-section">
            <h2 className="sn-section__title">Team</h2>
            <span className="sn-body-s sn-muted">{seatsUsed} van {limit} {limit === 1 ? "plek" : "plekken"}</span>
          </div>
          <div className="sn-list">
            {(members ?? []).map((m) => {
              const name = nameOf.get(m.user_id as string) ?? "Collega";
              return (
                <div key={m.user_id as string} className="sn-row">
                  <span className="sn-avatar">{initialsOf(name)}</span>
                  <div className="sn-row__main">
                    <p className="sn-row__title">{m.user_id === user.id ? `${name} (jij)` : name}</p>
                    <p className="sn-row__sub">{m.role === "owner" ? "Eigenaar" : "Teamlid"}</p>
                  </div>
                  {isOwner && m.role === "member" && (
                    <form action={removeMember}>
                      <input type="hidden" name="user_id" value={m.user_id as string} />
                      <button className="sn-btn sn-btn--ghost sn-btn--small">Verwijder</button>
                    </form>
                  )}
                </div>
              );
            })}
            {(invites ?? []).map((inv) => (
              <div key={inv.id} className="sn-row">
                <span className="sn-avatar">?</span>
                <div className="sn-row__main">
                  <p className="sn-row__title">Open uitnodiging</p>
                  <p className="sn-row__sub">Geldig tot {formatDate(inv.expires_at)}</p>
                </div>
                <CopyLink url={`${origin}/uitnodiging/${inv.token}`} />
                <form action={revokeInvite}>
                  <input type="hidden" name="id" value={inv.id} />
                  <button className="sn-btn sn-btn--ghost sn-btn--small">Intrekken</button>
                </form>
              </div>
            ))}
          </div>
          {isOwner &&
            (limit > 1 ? (
              <>
                <CreateInviteButton disabled={seatsUsed >= limit} />
                <p className="sn-body-s sn-muted">
                  Stuur de link zelf naar je collega. Een link werkt één keer en blijft 7 dagen geldig.
                </p>
              </>
            ) : (
              <p className="sn-body-s sn-muted">Met Freelancer werk je alleen. Met Bureau kun je 4 collega’s uitnodigen.</p>
            ))}
        </section>
      )}

      <form action={signOut}>
        <button className="sn-btn sn-btn--secondary">Uitloggen</button>
      </form>
    </>
  );
}
