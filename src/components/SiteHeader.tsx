"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { Menu } from "lucide-react";
import { Logo } from "./Logo";

export const SITE_PAGES = [
  { href: "/hoe-het-werkt", label: "Hoe het werkt" },
  { href: "/signalen", label: "Signalen" },
  { href: "/websitecheck", label: "Websitecheck" },
  { href: "/prijzen", label: "Prijzen" },
];

export function SiteHeader() {
  const path = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);
  // Close the phone menu after navigating.
  useEffect(() => {
    if (menu.current) menu.current.open = false;
  }, [path]);

  return (
    <header className="sn-topbar">
      <Link href="/" className="sn-topbar__logo" aria-label="Seinlo, naar de homepage">
        <Logo />
      </Link>
      <nav className="sn-topbar__links" aria-label="Website">
        {SITE_PAGES.map((p) => (
          <Link key={p.href} href={p.href} aria-current={path === p.href ? "page" : undefined}>
            {p.label}
          </Link>
        ))}
      </nav>
      <div className="sn-topbar__actions">
        <Link href="/inloggen" className="sn-btn sn-btn--ghost sn-btn--small">Inloggen</Link>
        <Link href="/aanmelden" className="sn-btn sn-btn--primary sn-btn--small">Probeer 14 dagen gratis</Link>
      </div>
      <details className="sn-menu" ref={menu}>
        <summary aria-label="Menu">
          <Menu strokeWidth={2} aria-hidden="true" />
        </summary>
        <nav className="sn-menu__panel" aria-label="Website">
          {SITE_PAGES.map((p) => (
            <Link key={p.href} href={p.href} aria-current={path === p.href ? "page" : undefined}>
              {p.label}
            </Link>
          ))}
          <Link href="/verantwoord" aria-current={path === "/verantwoord" ? "page" : undefined}>Verantwoord</Link>
          <Link href="/inloggen">Inloggen</Link>
          <Link href="/aanmelden" className="sn-btn sn-btn--primary sn-btn--block">Probeer 14 dagen gratis</Link>
        </nav>
      </details>
    </header>
  );
}
