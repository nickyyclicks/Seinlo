import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { AuditReport, hostOf } from "./AuditReport";
import { isPerson, loadPublicAudit, recordView, viewerIsMember } from "@/lib/audit/public";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ token: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const audit = await loadPublicAudit((await params).token);
  if (!audit) return { title: "Websitecheck", robots: { index: false, follow: false } };
  const subject = audit.companyName ?? hostOf(audit.url);
  return {
    title: `Websitecheck ${subject}${audit.agency.name ? ` | ${audit.agency.name}` : ""}`,
    description: `Resultaten van de websitecheck van ${hostOf(audit.url)}: snelheid, mobiel gebruik en vindbaarheid.`,
    robots: { index: false, follow: false, nocache: true },
    // The link itself is the key to this page, so it is never passed on to sites linked from here.
    referrer: "no-referrer",
  };
}

export default async function PublicAuditPage({ params }: Props) {
  const audit = await loadPublicAudit((await params).token);
  if (!audit) notFound();

  // Count the view, unless it is the agency itself or a link preview.
  const h = await headers();
  const ua = h.get("user-agent") ?? "";
  const member = await viewerIsMember(audit.agencyId);
  if (!member && isPerson(ua)) {
    const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "";
    await recordView(audit.id, ip, ua).catch((e) => console.error("audit view", e));
  }
  return <AuditReport audit={audit} member={member} />;
}
