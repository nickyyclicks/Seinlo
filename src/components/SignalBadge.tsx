export type SignalType = "job" | "speed" | "seo" | "grow" | "tender";

export const SIGNAL_LABELS: Record<SignalType, string> = {
  job: "Vacature",
  speed: "Websiteprobleem",
  seo: "Vindbaarheid",
  grow: "Groei",
  tender: "Aanbesteding",
};

export function SignalBadge({ type }: { type: SignalType }) {
  return (
    <span className={`sn-badge sn-badge--${type}`}>
      <span className="sn-badge__shape" aria-hidden="true" />
      {SIGNAL_LABELS[type]}
    </span>
  );
}
