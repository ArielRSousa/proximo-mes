import { Suspense } from "react";
import { io } from "next/cache";
import { redirect } from "next/navigation";

import { VaultGate } from "@/components/vault-gate";
import { todayInSaoPaulo } from "@/lib/plan";
import { createClient } from "@/lib/supabase/server";

async function SignedInVault() {
  await io();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) redirect("/login");

  const [{ data: row, error: ledgerError }, { data: vault, error: vaultError }] = await Promise.all([
    supabase.from("ledgers").select("data").eq("user_id", claims.sub).maybeSingle(),
    supabase.from("vault_keys").select("salt, wrapped_dek").eq("user_id", claims.sub).maybeSingle(),
  ]);
  if (ledgerError || vaultError) throw new Error("Não consegui carregar seus números.");

  return (
    <VaultGate
      initialToday={todayInSaoPaulo(new Date())}
      sealed={row?.data ?? null}
      vault={vault}
      userId={claims.sub}
      email={typeof claims.email === "string" ? claims.email : ""}
    />
  );
}

export default function Home() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#f1f5f0]" />}>
      <SignedInVault />
    </Suspense>
  );
}
