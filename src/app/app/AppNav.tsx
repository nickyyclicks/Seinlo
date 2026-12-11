"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sun, User } from "lucide-react";
import { Logo } from "@/components/Logo";

// Only pages that exist are listed. Pijplijn, Overzicht and Volgen are added in their own phases.
const ITEMS = [
  { href: "/app", label: "Vandaag", Icon: Sun },
  { href: "/app/profiel", label: "Profiel", Icon: User },
];

export function SideNav() {
  const path = usePathname();
  return (
    <nav className="sn-sidenav" aria-label="App">
      <Link href="/app" className="sn-sidenav__logo" aria-label="Seinlo, naar Vandaag"><Logo /></Link>
      {ITEMS.map(({ href, label, Icon }) => (
        <Link key={href} href={href} className="sn-sidenav__item" aria-current={path === href ? "page" : undefined}>
          <Icon strokeWidth={2} aria-hidden="true" />
          {label}
        </Link>
      ))}
    </nav>
  );
}

export function TabBar() {
  const path = usePathname();
  return (
    <div className="sn-app__tabbar">
      <nav className="sn-tabbar" aria-label="App">
        {ITEMS.map(({ href, label, Icon }) => (
          <Link key={href} href={href} className="sn-tab" aria-current={path === href ? "page" : undefined}>
            <Icon strokeWidth={2} aria-hidden="true" />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
