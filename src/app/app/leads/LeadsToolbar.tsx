"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { SORTS, STATUS_LABELS, STATUSES, filterHref, type LeadFilters } from "@/lib/leads-shared";

// Search box, status and sort. Works as a plain form without JavaScript; with JavaScript the list
// updates while you type, without reloading the page.
export function LeadsToolbar({ filters }: { filters: LeadFilters }) {
  const router = useRouter();
  const [q, setQ] = useState(filters.q);
  const [pending, start] = useTransition();
  const first = useRef(true);

  const go = (change: Partial<LeadFilters>) => start(() => router.replace(filterHref("/app/leads", filters, change), { scroll: false }));

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const t = setTimeout(() => { if (q.trim() !== filters.q) go({ q: q.trim() }); }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  return (
    <form className="sn-toolbar" role="search" action="/app/leads" onSubmit={(e) => { e.preventDefault(); go({ q: q.trim() }); }} aria-busy={pending}>
      <label className="sn-toolbar__search">
        <span className="sn-visually-hidden">Zoek op bedrijf, plaats of reden</span>
        <Search strokeWidth={2} aria-hidden="true" />
        <input className="sn-input" type="search" name="q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Zoek op bedrijf, plaats of reden" maxLength={80} />
      </label>
      <label className="sn-toolbar__select">
        <span className="sn-visually-hidden">Status</span>
        <select className="sn-input" name="status" value={filters.status} onChange={(e) => go({ status: e.target.value as LeadFilters["status"] })}>
          <option value="open">Open leads</option>
          {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          <option value="all">Alle leads</option>
        </select>
      </label>
      <label className="sn-toolbar__select">
        <span className="sn-visually-hidden">Sorteren</span>
        <select className="sn-input" name="sort" value={filters.sort} onChange={(e) => go({ sort: e.target.value as LeadFilters["sort"] })}>
          {Object.entries(SORTS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
      </label>
      <noscript><button className="sn-btn sn-btn--secondary sn-btn--small" type="submit">Zoeken</button></noscript>
    </form>
  );
}
