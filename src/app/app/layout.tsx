import { getSession, trialDaysLeft } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { amsterdamToday, euros } from "@/lib/dashboard";
import { PhoneTop, SideNav, TabBar, type NavAgency } from "./AppNav";

export const metadata = { title: "Seinlo" };
export const dynamic = "force-dynamic";

const PLAN_NAMES = { freelancer: "Freelancer", agency: "Bureau" } as const;

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { agency } = await getSession();
  let nav: NavAgency | null = null;
  if (agency) {
    const days = trialDaysLeft(agency.trial_ends_at);
    const db = await createClient();
    const [today, won] = await Promise.all([
      db.from("leads").select("id", { count: "exact", head: true }).eq("agency_id", agency.id).eq("shortlisted_on", amsterdamToday()),
      db.from("leads").select("deal_value_cents").eq("agency_id", agency.id).eq("status", "won"),
    ]);
    const wonCents = ((won.data ?? []) as { deal_value_cents: number | null }[]).reduce((s, r) => s + (r.deal_value_cents ?? 0), 0);
    nav = {
      name: agency.name,
      initials: initialsOf(agency.name),
      status: agency.plan === "trial"
        ? days > 0 ? `Proefperiode, nog ${days} ${days === 1 ? "dag" : "dagen"}` : "Proefperiode afgelopen"
        : `Abonnement ${PLAN_NAMES[agency.plan]}`,
      todayCount: today.count ?? 0,
      // Shown only once there is something won; an empty counter is not encouraging.
      won: wonCents > 0 ? euros(wonCents) : null,
    };
  }
  return (
    <div className="sn-app">
      <SideNav agency={nav} />
      <main className="sn-app__main">
        <PhoneTop />
        <div className="sn-app__inner">{children}</div>
      </main>
      <TabBar />
    </div>
  );
}

function initialsOf(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "?").slice(0, 2);
  return letters.toUpperCase();
}
