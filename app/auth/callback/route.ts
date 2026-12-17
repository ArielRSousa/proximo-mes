import type { NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";

// Relative Location keeps the browser on the host it used, which behind a proxy may differ from request.url.
function redirectTo(path: string) {
  return new Response(null, { status: 307, headers: { Location: path } });
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const viaGoogle = request.nextUrl.searchParams.get("via") === "google";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return redirectTo("/");
  }

  return redirectTo(`/login?erro=${viaGoogle ? "google" : "link"}`);
}
