import { COMPANY_SIZES, type ProfileInput } from "@/lib/agency-profile";

// The search Seinlo runs for an agency, written out as one sentence. Used while the profile is
// edited (onboarding) and at the top of Vandaag, so both say the same thing in the same words.
export function SearchSentence({ profile, className }: { profile: Pick<ProfileInput, "ideal_sizes" | "ideal_sectors" | "whole_country" | "provinces" | "services">; className?: string }) {
  const sizes = COMPANY_SIZES.filter((s) => profile.ideal_sizes.includes(s.id)).map((s) => s.label.toLowerCase());
  const region = profile.whole_country ? ["heel Nederland"] : profile.provinces;
  const slot = (items: string[], empty: string) =>
    items.length ? <mark className="sn-q">{joinNl(items)}</mark> : <mark className="sn-q sn-q--empty">{empty}</mark>;
  return (
    <p className={className}>
      {sizes.length ? <mark className="sn-q">{capitalize(joinNl(sizes))}</mark> : "Bedrijven"}{" "}
      {profile.ideal_sectors.length > 0 && <>in {slot(profile.ideal_sectors, "")} </>}
      in {slot(region, "welke regio?")} die nu hulp kunnen gebruiken bij {slot(profile.services, "welke diensten?")}.
    </p>
  );
}

const capitalize = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function joinNl(items: string[]) {
  if (items.length <= 1) return items.join("");
  if (items.length > 4) return `${items.slice(0, 3).join(", ")} en nog ${items.length - 3}`;
  return `${items.slice(0, -1).join(", ")} en ${items[items.length - 1]}`;
}
