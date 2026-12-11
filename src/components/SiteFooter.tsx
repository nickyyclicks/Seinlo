/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { Logo } from "./Logo";

export function SiteFooter() {
  return (
    <footer className="sn-footer">
      <div className="sn-wrap">
        <div className="sn-footer__grid">
          <div className="sn-footer__col">
            <Logo />
            <p className="sn-body-s sn-muted" style={{ maxWidth: 320 }}>
              Seinlo vertelt Nederlandse bureaus en freelancers welke bedrijven nu marketinghulp nodig hebben.
            </p>
            <img className="sn-footer__strip" src="/brand/strip.svg" alt="" width={380} height={30} />
          </div>
          <nav className="sn-footer__col" aria-label="Product">
            <h2>Product</h2>
            <Link href="/hoe-het-werkt">Hoe het werkt</Link>
            <Link href="/signalen">Signalen</Link>
            <Link href="/websitecheck">Websitecheck</Link>
            <Link href="/prijzen">Prijzen</Link>
          </nav>
          <nav className="sn-footer__col" aria-label="Seinlo">
            <h2>Seinlo</h2>
            <Link href="/verantwoord">Verantwoord</Link>
            <Link href="/inloggen">Inloggen</Link>
            <Link href="/aanmelden">Probeer 14 dagen gratis</Link>
          </nav>
        </div>
        <div className="sn-footer__base">
          <span>Gemaakt in Groningen</span>
          <span>Gehost in de EU</span>
          <span>Alleen openbare bedrijfsgegevens</span>
        </div>
      </div>
    </footer>
  );
}
