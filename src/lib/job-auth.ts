import type { NextRequest } from "next/server";

// Background jobs are started by a scheduler (later) or by hand, never from the browser:
// they need "Authorization: Bearer <CRON_SECRET>". A local development server also accepts calls
// from the same computer without the secret, so jobs can be tried before scheduling.
export function jobAuthorised(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") === `Bearer ${secret}`) return true;
  const host = req.nextUrl.hostname;
  return process.env.NODE_ENV === "development" && (host === "localhost" || host === "127.0.0.1");
}
