import Link from "next/link";
import { Logo } from "./Logo";

export function SiteHeader() {
  return (
    <header className="sn-topbar">
      <Link href="/" className="sn-topbar__logo" aria-label="Seinlo, naar de homepage">
        <Logo />
      </Link>
      <nav className="sn-topbar__links" aria-label="Website">
        <Link href="/#signalen">Hoe het werkt</Link>
        <Link href="/#prijzen">Prijzen</Link>
        <Link href="/#check">Gratis websitecheck</Link>
      </nav>
      <div className="sn-topbar__actions">
        <Link href="/inloggen" className="sn-btn sn-btn--ghost sn-btn--small">Inloggen</Link>
        <Link href="/aanmelden" className="sn-btn sn-btn--primary sn-btn--small">Probeer 14 dagen gratis</Link>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="sn-site-footer">
      <div className="sn-wrap sn-site-footer__row">
        <Logo />
        <span>Gemaakt in Groningen</span>
        <span>Gehost in de EU</span>
        <span>Alleen openbare bedrijfsgegevens</span>
      </div>
    </footer>
  );
}
