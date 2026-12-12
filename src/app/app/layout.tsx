import { getSession, trialDaysLeft } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { euros } from "@/lib/dashboard";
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
    // The count next to Vandaag: companies from the latest search that are still new.
    const { data: run } = await db.from("discovery_runs").select("id").eq("agency_id", agency.id).eq("status", "succeeded")
      .order("started_at", { ascending: false }).limit(1).maybeSingle();
    const [today, won] = await Promise.all([
      run ? db.from("leads").select("id", { count: "exact", head: true }).eq("discovery_run_id", run.id).eq("status", "new") : Promise.resolve({ count: 0 }),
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
