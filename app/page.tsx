import { Suspense } from "react";
import { io } from "next/cache";
import { redirect } from "next/navigation";

import { Planner } from "@/components/planner";
import { parseLedger, todayInSaoPaulo } from "@/lib/plan";
import { createClient } from "@/lib/supabase/server";

async function SignedInPlanner() {
  await io();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) redirect("/login");

  const { data: row, error } = await supabase
    .from("ledgers")
    .select("data")
    .eq("user_id", claims.sub)
    .maybeSingle();
  if (error) throw new Error("Não consegui carregar seus números.");

  return (
    <Planner
      initialToday={todayInSaoPaulo(new Date())}
      initialLedger={row ? parseLedger(row.data) : null}
      userId={claims.sub}
      email={typeof claims.email === "string" ? claims.email : ""}
    />
  );
}

export default function Home() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#f1f5f0]" />}>
      <SignedInPlanner />
    </Suspense>
  );
}
