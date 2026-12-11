import Link from "next/link";
import { Logo } from "@/components/Logo";
import { SignInForm } from "../AuthForms";

export const metadata = { title: "Inloggen bij Seinlo" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ fout?: string }> }) {
  const { fout } = await searchParams;
  return (
    <main className="sn-auth">
      <div className="sn-auth__card">
        <Link href="/" aria-label="Seinlo, naar de homepage"><Logo /></Link>
        <h1 className="sn-display-l">Welkom terug</h1>
        <SignInForm linkError={fout === "link"} />
      </div>
    </main>
  );
}
