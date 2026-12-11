import Link from "next/link";
import { Logo } from "@/components/Logo";
import { PLANS } from "@/lib/plans";
import { SignUpForm } from "../AuthForms";

export const metadata = { title: "Probeer Seinlo 14 dagen gratis" };

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ plan?: string }> }) {
  const { plan } = await searchParams;
  const chosen = plan === "freelancer" ? "freelancer" : "agency";
  const planName = PLANS.find((p) => p.id === chosen)!.name;
  return (
    <main className="sn-auth">
      <div className="sn-auth__card">
        <Link href="/" aria-label="Seinlo, naar de homepage"><Logo /></Link>
        <div className="sn-stack sn-stack--s">
          <h1 className="sn-display-l">Probeer Seinlo 14 dagen gratis</h1>
          <p className="sn-body sn-muted">
            Je probeert {planName}. <Link href={`/aanmelden?plan=${chosen === "agency" ? "freelancer" : "agency"}`}>
              Liever {chosen === "agency" ? "Freelancer" : "Bureau"}?
            </Link>
          </p>
        </div>
        <SignUpForm plan={chosen} />
      </div>
    </main>
  );
}
