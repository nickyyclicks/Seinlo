import Link from "next/link";

// Closing call to action used at the bottom of every website page.
export function CtaBlock({
  title = "Morgenochtend je eerste signalen",
  link = { href: "/prijzen", label: "Bekijk de prijzen" },
}: { title?: string; link?: { href: string; label: string } }) {
  return (
    <section className="sn-wrap sn-gap-section">
      <div className="sn-block sn-block--pulse">
        <svg className="sn-pulse__shapes" viewBox="0 0 170 220" aria-hidden="true">
          <path className="c" d="M85 20 A65 65 0 0 0 85 150 Z" />
          <path className="a" d="M85 110 A55 55 0 0 1 140 165 L140 220 L85 220 Z" />
          <circle className="b" cx="140" cy="40" r="20" />
        </svg>
        <div className="sn-stack" style={{ position: "relative", maxWidth: 560 }}>
          <h2 className="sn-display-l">{title}</h2>
          <p className="sn-lead-text">14 dagen gratis, zonder creditcard. Daarna vanaf € 29 per maand, te betalen met iDEAL of kaart.</p>
          <div className="sn-hero__actions" style={{ margin: 0, alignItems: "center" }}>
            <Link href="/aanmelden" className="sn-btn sn-btn--secondary">Probeer 14 dagen gratis</Link>
            <Link href={link.href} className="sn-more" style={{ color: "var(--ink)" }}>{link.label}</Link>
          </div>
        </div>
      </div>
    </section>
  );
}
