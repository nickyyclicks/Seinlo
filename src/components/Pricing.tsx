"use client";

import Link from "next/link";
import { useState } from "react";
import { PLANS } from "@/lib/plans";

export function Pricing() {
  const [yearly, setYearly] = useState(false);
  return (
    <>
      <div className="sn-seg" role="group" aria-label="Betaalperiode">
        <button type="button" aria-pressed={!yearly} onClick={() => setYearly(false)}>Per maand</button>
        <button type="button" aria-pressed={yearly} onClick={() => setYearly(true)}>Per jaar</button>
      </div>
      <div className="sn-plans">
        {PLANS.map((plan) => (
          <article key={plan.id} className={`sn-card sn-plan${plan.highlight ? " sn-card--highlight" : ""}`}>
            <div className="sn-plan__head">
              <h3 className="sn-heading">{plan.name}</h3>
              {plan.highlight && (
                <span className="sn-badge sn-badge--grow">
                  <span className="sn-badge__shape" aria-hidden="true" />
                  Meest gekozen
                </span>
              )}
            </div>
            <p className="sn-body">
              <span className="sn-plan__price">€ {yearly ? plan.yearly : plan.monthly}</span>{" "}
              <span className="sn-muted">{yearly ? "per jaar" : "per maand"}</span>
            </p>
            <ul>
              {plan.features.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            <Link
              href={`/aanmelden?plan=${plan.id}`}
              className={`sn-btn sn-btn--block ${plan.highlight ? "sn-btn--primary" : "sn-btn--secondary"}`}
            >
              Probeer {plan.name}
            </Link>
          </article>
        ))}
      </div>
    </>
  );
}
