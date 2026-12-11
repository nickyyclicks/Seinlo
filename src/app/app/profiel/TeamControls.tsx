"use client";

import { useActionState, useState } from "react";
import { Copy, Check } from "lucide-react";
import { createInvite, type TeamState } from "./actions";

export function CreateInviteButton({ disabled }: { disabled: boolean }) {
  const [state, action, pending] = useActionState<TeamState>(createInvite, {});
  return (
    <form action={action} className="sn-stack sn-stack--s">
      {state.error && <p className="sn-notice sn-notice--error" role="alert">{state.error}</p>}
      <button className="sn-btn sn-btn--secondary" disabled={disabled || pending}>
        {pending ? "Link maken…" : "Maak een uitnodigingslink"}
      </button>
    </form>
  );
}

export function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="sn-btn sn-btn--ghost sn-btn--small"
      onClick={async () => {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
      {copied ? "Gekopieerd" : "Kopieer link"}
    </button>
  );
}
