"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signIn, signUp, type FormState } from "./actions";

function Field(props: { label: string; name: string; type?: string; autoComplete?: string; defaultValue?: string; hint?: string; minLength?: number }) {
  const id = `f-${props.name}`;
  return (
    <div className="sn-field">
      <label className="sn-field__label" htmlFor={id}>{props.label}</label>
      <input
        className="sn-input"
        id={id}
        name={props.name}
        type={props.type ?? "text"}
        autoComplete={props.autoComplete}
        defaultValue={props.defaultValue}
        minLength={props.minLength}
        required
      />
      {props.hint && <span className="sn-field__hint">{props.hint}</span>}
    </div>
  );
}

const LINK_MESSAGES: Record<string, { text: string; ok?: boolean }> = {
  link: { text: "Die link werkt niet. Log in, of meld je opnieuw aan als je nog geen account hebt." },
  verlopen: { text: "Die link is verlopen. Log in met je e-mailadres en wachtwoord, of meld je opnieuw aan." },
  bevestigd: { text: "Je e-mailadres is bevestigd. Log nu in.", ok: true },
};

export function SignInForm({ notice }: { notice?: string }) {
  const msg = notice ? LINK_MESSAGES[notice] : undefined;
  const [state, action, pending] = useActionState<FormState, FormData>(signIn, {});
  return (
    <form action={action} className="sn-stack">
      {msg && !state.error && (
        <p className={`sn-notice ${msg.ok ? "sn-notice--ok" : "sn-notice--error"}`} role={msg.ok ? "status" : "alert"}>
          {msg.text}
        </p>
      )}
      {state.error && <p className="sn-notice sn-notice--error" role="alert">{state.error}</p>}
      <Field label="E-mailadres" name="email" type="email" autoComplete="email" defaultValue={state.email} />
      <Field label="Wachtwoord" name="password" type="password" autoComplete="current-password" />
      <button className="sn-btn sn-btn--primary sn-btn--block" disabled={pending}>
        {pending ? "Bezig met inloggen…" : "Log in"}
      </button>
      <p className="sn-body-s sn-muted">Nog geen account? <Link href="/aanmelden">Probeer 14 dagen gratis</Link></p>
    </form>
  );
}

export function SignUpForm({ plan, inviteToken }: { plan: "freelancer" | "agency"; inviteToken?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(signUp, {});
  if (state.sent) {
    return (
      <div className="sn-stack" role="status">
        <p className="sn-notice sn-notice--ok">
          Check je mail. We stuurden een link naar {state.email}. Klik erop en je proefperiode begint.
        </p>
        <Link href="/inloggen" className="sn-btn sn-btn--secondary sn-btn--block">Naar inloggen</Link>
      </div>
    );
  }
  return (
    <form action={action} className="sn-stack">
      {state.error && <p className="sn-notice sn-notice--error" role="alert">{state.error}</p>}
      <input type="hidden" name="plan" value={plan} />
      {inviteToken && <input type="hidden" name="invite_token" value={inviteToken} />}
      <Field label="Je naam" name="full_name" autoComplete="name" />
      {!inviteToken && (
        <Field label="Naam van je bureau" name="agency_name" autoComplete="organization" hint="Freelancer? Vul dan je eigen bedrijfsnaam in." />
      )}
      <Field label="E-mailadres" name="email" type="email" autoComplete="email" defaultValue={state.email} />
      <Field label="Wachtwoord" name="password" type="password" autoComplete="new-password" minLength={8} hint="Minstens 8 tekens." />
      <button className="sn-btn sn-btn--primary sn-btn--block" disabled={pending}>
        {pending ? "Account maken…" : inviteToken ? "Maak je account" : "Start je 14 dagen gratis"}
      </button>
      <p className="sn-body-s sn-muted">Geen creditcard nodig. Al een account? <Link href="/inloggen">Log in</Link></p>
    </form>
  );
}
