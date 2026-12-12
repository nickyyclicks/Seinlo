"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Columns3, Gauge, ListChecks, Sun, TrendingUp, User } from "lucide-react";
import { Logo } from "@/components/Logo";

// Only pages that exist are listed. Overzicht and Volgen are added in their own phases.
const ITEMS = [
  { href: "/app", label: "Vandaag", Icon: Sun },
  { href: "/app/leads", label: "Leads", Icon: ListChecks },
  { href: "/app/pijplijn", label: "Pijplijn", Icon: Columns3 },
  { href: "/app/websitechecks", label: "Checks", Icon: Gauge },
  { href: "/app/resultaten", label: "Resultaten", Icon: TrendingUp },
  { href: "/app/profiel", label: "Profiel", Icon: User },
];

export type NavAgency = { name: string; initials: string; status: string; todayCount: number; won: string | null };

function useCurrent() {
  const path = usePathname();
  // Vandaag only on its own page; the others also while one of their sub-pages is open (a lead).
  return (href: string) => (path === href || (href !== "/app" && path.startsWith(`${href}/`)) ? "page" : undefined);
}

export function SideNav({ agency }: { agency: NavAgency | null }) {
  const current = useCurrent();
  return (
    <nav className="sn-sidenav" aria-label="App">
      <Link href="/app" className="sn-sidenav__logo" aria-label="Seinlo, naar Vandaag"><Logo /></Link>
      {ITEMS.map(({ href, label, Icon }) => (
        <Link key={href} href={href} className="sn-sidenav__item" aria-current={current(href)}>
          <Icon strokeWidth={2} aria-hidden="true" />
          {label}
          {href === "/app" && agency && agency.todayCount > 0 && <span className="sn-sidenav__count" aria-label={`${agency.todayCount} nieuw`}>{agency.todayCount}</span>}
        </Link>
      ))}
      {agency?.won && (
        <Link href="/app/resultaten" className="sn-win sn-sidenav__win">
          <p className="sn-body-s">Verdiend met Seinlo</p>
          <span className="sn-win__amount">{agency.won}</span>
        </Link>
      )}
      {agency && (
        <Link href="/app/profiel" className="sn-sidenav__foot sn-sidenav__agency">
          <span className="sn-avatar" aria-hidden="true">{agency.initials}</span>
          <span className="sn-sidenav__agency-text">
            <span className="sn-sidenav__agency-name">{agency.name}</span>
            <span className="sn-sidenav__agency-status">{agency.status}</span>
          </span>
        </Link>
      )}
    </nav>
  );
}

// On phones the side navigation is replaced by a small top line with the logo and a bottom bar.
export function PhoneTop() {
  return (
    <div className="sn-app__phonetop">
      <Link href="/app" className="sn-sidenav__logo" aria-label="Seinlo, naar Vandaag"><Logo /></Link>
    </div>
  );
}

export function TabBar() {
  const current = useCurrent();
  return (
    <div className="sn-app__tabbar">
      <nav className="sn-tabbar" aria-label="App">
        {ITEMS.map(({ href, label, Icon }) => (
          <Link key={href} href={href} className="sn-tab" aria-current={current(href)}>
            <Icon strokeWidth={2} aria-hidden="true" />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
