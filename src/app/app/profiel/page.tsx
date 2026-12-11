import { signOut } from "@/app/(auth)/actions";
import { PLANS } from "@/lib/plans";
import { formatDate, getSession, trialDaysLeft } from "@/lib/session";

export const metadata = { title: "Profiel | Seinlo" };

export default async function ProfilePage() {
  const { user, fullName, role, agency } = await getSession();
  const planName = agency ? PLANS.find((p) => p.id === agency.chosen_plan)?.name : undefined;
  const initials = fullName.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  return (
    <>
      <h1 className="sn-display-l">Profiel</h1>
      <section className="sn-list">
        <div className="sn-row">
          <span className="sn-avatar sn-avatar--l">{initials}</span>
          <div className="sn-row__main">
            <p className="sn-row__title">{fullName}</p>
            <p className="sn-row__sub">{user.email}</p>
          </div>
        </div>
        <div className="sn-row">
          <div className="sn-row__main">
            <p className="sn-row__title">{agency?.name ?? "Geen bureau gevonden"}</p>
            <p className="sn-row__sub">{role === "owner" ? "Eigenaar" : "Teamlid"}</p>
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
      <form action={signOut}>
        <button className="sn-btn sn-btn--secondary">Uitloggen</button>
      </form>
    </>
  );
}
