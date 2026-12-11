import { type EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { publicOrigin } from "@/lib/url";

// The link in the confirmation e-mail lands here. Two kinds of links are supported:
// 1. Supabase's default link (PKCE): Supabase verifies the e-mail, then redirects here with ?code=...
//    or, when the link is expired or invalid, with ?error=...&error_code=...
// 2. A custom template link with ?token_hash=...&type=email (usable once custom SMTP is set up).
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const code = searchParams.get("code");
  const errorCode = searchParams.get("error_code") ?? searchParams.get("error");

  const go = (path: string, fout?: string) => {
    const url = new URL(path, publicOrigin(request));
    if (fout) url.searchParams.set("fout", fout);
    return NextResponse.redirect(url);
  };

  if (errorCode) return go("/inloggen", errorCode === "otp_expired" ? "verlopen" : "link");

  const supabase = await createClient();

  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    return error ? go("/inloggen", "link") : go("/app");
  }

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    // With the default link Supabase has already confirmed the e-mail before redirecting here.
    // Exchange fails when the link is opened in another browser (the PKCE code verifier cookie is missing):
    // the account is confirmed, the user just needs to log in.
    return error ? go("/inloggen", "bevestigd") : go("/app");
  }

  return go("/inloggen", "link");
}
