export type SignalType = "new" | "job" | "speed" | "grow" | "tender";

export const SIGNAL_LABELS: Record<SignalType, string> = {
  new: "Nieuw bedrijf",
  job: "Vacature",
  speed: "Trage site",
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
