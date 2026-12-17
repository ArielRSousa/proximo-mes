import { Suspense } from "react";
import type { Metadata } from "next";
import { io } from "next/cache";
import { redirect } from "next/navigation";

import { LoginPanel } from "@/components/login-panel";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Entrar · Próximo Mês",
};

async function LoginGate({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  await io();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (data?.claims) redirect("/");
  const { erro } = await searchParams;
  return <LoginPanel failure={erro === "link" || erro === "google" ? erro : null} />;
}

export default function LoginPage({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#f1f5f0]" />}>
      <LoginGate searchParams={searchParams} />
    </Suspense>
  );
}
