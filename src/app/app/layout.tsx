import { getSession, trialDaysLeft } from "@/lib/session";
import { PhoneTop, SideNav, TabBar, type NavAgency } from "./AppNav";

export const metadata = { title: "Seinlo" };
export const dynamic = "force-dynamic";

const PLAN_NAMES = { freelancer: "Freelancer", agency: "Bureau" } as const;

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { agency } = await getSession();
  let nav: NavAgency | null = null;
  if (agency) {
    const days = trialDaysLeft(agency.trial_ends_at);
    nav = {
      name: agency.name,
      initials: initialsOf(agency.name),
      status: agency.plan === "trial"
        ? days > 0 ? `Proefperiode, nog ${days} ${days === 1 ? "dag" : "dagen"}` : "Proefperiode afgelopen"
        : `Abonnement ${PLAN_NAMES[agency.plan]}`,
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
