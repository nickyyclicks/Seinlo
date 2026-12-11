import Link from "next/link";
import { formatDate, getSession } from "@/lib/session";

export default async function TodayPage() {
  const { fullName, agency } = await getSession();
  const firstName = fullName.split(" ")[0];
  return (
    <>
      <h1 className="sn-display-l">Goedemorgen{firstName ? `, ${firstName}` : ""}</h1>
      <section className="sn-card sn-empty">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="sn-empty__art" src="/brand/empty-waiting.svg" alt="" />
        <h2 className="sn-empty__title">Nog geen leads</h2>
        <p className="sn-empty__text">
          Seinlo leert eerst wat je aanbiedt. Daarna verschijnen hier elke ochtend de bedrijven die nu hulp nodig hebben.
          {agency?.plan === "trial" && ` Je proefperiode loopt tot ${formatDate(agency.trial_ends_at)}.`}
        </p>
        <Link href="/app/profiel" className="sn-btn sn-btn--secondary">Bekijk je account</Link>
      </section>
    </>
  );
}
