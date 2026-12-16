import { Suspense } from "react";
import { connection } from "next/server";

import { Planner } from "@/components/planner";
import { todayInSaoPaulo } from "@/lib/plan";

async function CurrentMonth() {
  await connection();
  return <Planner initialToday={todayInSaoPaulo(new Date())} />;
}

export default function Home() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#f1f5f0]" />}>
      <CurrentMonth />
    </Suspense>
  );
}
