import Link from "next/link";
import { Logo } from "@/components/Logo";
import { createClient } from "@/lib/supabase/server";
import { SignUpForm } from "../../AuthForms";

export const metadata = { title: "Uitnodiging voor Seinlo" };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const supabase = await createClient();
  const [{ data: invite }, { data: auth }] = await Promise.all([
    supabase.rpc("invite_info", { p_token: token }),
    supabase.auth.getUser(),
  ]);
  const agencyName: string | undefined = invite?.[0]?.agency_name;

  return (
    <main className="sn-auth">
      <div className="sn-auth__card">
        <Link href="/" aria-label="Seinlo, naar de homepage"><Logo /></Link>
        {!agencyName ? (
          <>
            <h1 className="sn-display-l">Deze uitnodiging werkt niet meer</h1>
            <p className="sn-body sn-muted">De link is verlopen of al gebruikt. Vraag degene die je uitnodigde om een nieuwe link.</p>
            <Link href="/" className="sn-btn sn-btn--secondary sn-btn--block">Naar de homepage</Link>
          </>
        ) : auth.user ? (
          <>
            <h1 className="sn-display-l">Je bent al ingelogd</h1>
            <p className="sn-body sn-muted">
              Deze uitnodiging van {agencyName} is voor een nieuw account. Log uit en open de link opnieuw om je aan te melden.
            </p>
            <Link href="/app" className="sn-btn sn-btn--secondary sn-btn--block">Naar de app</Link>
          </>
        ) : (
          <>
            <div className="sn-stack sn-stack--s">
              <h1 className="sn-display-l">Werk mee in Seinlo</h1>
              <p className="sn-body sn-muted">{agencyName} nodigt je uit. Maak een account en je ziet meteen dezelfde leads.</p>
            </div>
            <SignUpForm plan="agency" inviteToken={token} />
          </>
        )}
      </div>
    </main>
  );
}
