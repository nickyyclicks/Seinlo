"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type FormState = { error?: string; sent?: boolean; email?: string };

const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

export async function signIn(_: FormState, fd: FormData): Promise<FormState> {
  const email = text(fd, "email");
  const password = String(fd.get("password") ?? "");
  if (!email || !password) return { error: "Vul je e-mailadres en wachtwoord in.", email };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.code === "email_not_confirmed") return { error: "Bevestig eerst je e-mailadres via de link in je mail.", email };
    return { error: "Dat e-mailadres en wachtwoord horen niet bij elkaar.", email };
  }
  redirect("/app");
}

export async function signUp(_: FormState, fd: FormData): Promise<FormState> {
  const email = text(fd, "email");
  const password = String(fd.get("password") ?? "");
  const fullName = text(fd, "full_name");
  const agencyName = text(fd, "agency_name");
  const plan = text(fd, "plan") === "freelancer" ? "freelancer" : "agency";
  const inviteToken = text(fd, "invite_token");

  if (!fullName || (!agencyName && !inviteToken) || !email) return { error: "Vul alle velden in.", email };
  if (password.length < 8) return { error: "Kies een wachtwoord van minstens 8 tekens.", email };

  const origin = (await headers()).get("origin") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "";
  const supabase = await createClient();
  if (inviteToken) {
    const { data: invite } = await supabase.rpc("invite_info", { p_token: inviteToken });
    if (!invite?.length) return { error: "Deze uitnodiging is verlopen of al gebruikt. Vraag een nieuwe link.", email };
  }
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: inviteToken ? { full_name: fullName, invite_token: inviteToken } : { full_name: fullName, agency_name: agencyName, plan },
      emailRedirectTo: `${origin}/auth/confirm`,
    },
  });
  if (error) {
    if (error.code === "user_already_exists") return { error: "Er is al een account met dit e-mailadres. Log in.", email };
    if (error.code === "weak_password") return { error: "Dit wachtwoord is te zwak. Kies een langer wachtwoord.", email };
    return { error: "Aanmelden lukte niet. Probeer het zo nog eens.", email };
  }
  if (data.session) redirect("/app");
  return { sent: true, email };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
