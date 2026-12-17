"use client";

import type { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, LayoutDashboard, PiggyBank, Receipt, Wallet } from "lucide-react";
import { cn } from "cn";

import { formatMoney } from "@/lib/money";
import { buildDashboard, type Activity, type SpendBucket } from "@/lib/dashboard";
import type { Ledger } from "@/lib/plan";
import type { SimpleDate } from "@/lib/cards";

const BUCKET_TONE: Record<SpendBucket["kind"], string> = {
  fixed: "bg-forest",
  card: "bg-amber",
  reserve: "bg-leaf",
};

const KIND_LABEL: Record<Activity["kind"], string> = {
  income: "Entrada",
  fixed: "Fixo",
  purchase: "Cartão",
  bill: "Fatura",
};

export function DashboardView({
  ledger,
  year,
  month,
  today,
}: {
  ledger: Ledger;
  year: number;
  month: number;
  today: SimpleDate;
}) {
  const snap = buildDashboard(ledger, year, month, today);
  const maxBar = Math.max(1, ...snap.history.map((bar) => Math.max(bar.spent, bar.income)));
  const bucketTotal = Math.max(1, snap.buckets.reduce((sum, bucket) => sum + bucket.amount, 0));
  const empty =
    snap.income <= 0 && snap.spent <= 0 && snap.activities.length === 0;

  return (
    <div className="flex flex-col gap-6 text-base">
      <section>
        <p className="text-[13px] font-semibold tracking-[0.16em] text-leaf">DASHBOARD DE GASTOS</p>
        <h1 className="mt-3 max-w-[20em] text-[2.35rem] font-semibold leading-[1.12] tracking-[-0.03em] sm:text-[3.15rem]">
          Onde o dinheiro do mês está indo.
        </h1>
        <p className="mt-3 max-w-xl text-sm text-mist">
          Resumo de {snap.phrase}: o que já está combinado, o que foi no cartão e o que ainda sobra.
        </p>
      </section>

      {empty ? (
        <div className="rounded-[28px] border border-dashed border-line bg-white px-6 py-14 text-center">
          <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-mint text-forest">
            <LayoutDashboard className="size-5" aria-hidden />
          </div>
          <p className="mt-4 font-semibold">Ainda não tem movimento neste mês</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-mist">
            Adiciona rendas e gastos na aba Mês, ou lança compras na aba Cartões. O dashboard monta sozinho.
          </p>
        </div>
      ) : (
        <>
          <section className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.9fr)_minmax(0,0.9fr)]">
            <article className="rounded-[28px] bg-forest px-6 py-6 text-white shadow-[0_18px_40px_rgba(27,70,54,0.18)]">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm text-white/70">Total comprometido</p>
                  <p className="mt-2 text-[2.4rem] font-semibold tracking-[-0.03em]">
                    {formatMoney(snap.spent)}
                  </p>
                  <p className="mt-2 text-sm text-white/70">
                    Fixos, faturas e reserva de {snap.phrase}
                  </p>
                </div>
                <div className="grid size-11 place-items-center rounded-2xl bg-white/12">
                  <Wallet className="size-5" aria-hidden />
                </div>
              </div>
              <div className="mt-8 flex items-center justify-between gap-3 border-t border-white/15 pt-4 text-sm">
                <span className="text-white/70">Livre pro próximo mês</span>
                <span
                  className={cn(
                    "inline-flex items-center gap-1 font-medium",
                    snap.free < 0 ? "text-[#ffb4a8]" : "text-[#9be7b5]",
                  )}
                >
                  {snap.free < 0 ? (
                    <ArrowDownRight className="size-4" aria-hidden />
                  ) : (
                    <ArrowUpRight className="size-4" aria-hidden />
                  )}
                  {formatMoney(snap.free)}
                </span>
              </div>
            </article>

            <MetricTile
              label="Gastos fixos"
              value={formatMoney(snap.fixed)}
              hint={snap.income > 0 ? `${Math.round((snap.fixed / snap.income) * 100)}% da renda` : "Sem renda neste mês"}
              icon={<Receipt className="size-5" aria-hidden />}
            />
            <MetricTile
              label="Faturas e reserva"
              value={formatMoney(snap.cards + snap.reserve)}
              hint={
                snap.cards > 0 && snap.reserve > 0
                  ? `${formatMoney(snap.cards)} no cartão · ${formatMoney(snap.reserve)} reserva`
                  : snap.cards > 0
                    ? "Só faturas deste mês"
                    : "Só reserva planejada"
              }
              icon={<PiggyBank className="size-5" aria-hidden />}
            />
          </section>

          <section className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
            <article className="rounded-[28px] border border-line bg-white p-6">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-[13px] font-semibold tracking-[0.14em] text-leaf">FLUXO</p>
                  <h2 className="mt-1 text-xl font-semibold tracking-tight">Últimos 6 meses</h2>
                  <p className="mt-1 text-sm text-mist">Barras escuras = comprometido. Claras = renda.</p>
                </div>
                <p className="text-sm text-mist">
                  Este mês · <span className="font-medium text-ink">{formatMoney(snap.spent)}</span>
                </p>
              </div>
              <div className="mt-8 flex h-48 items-end gap-2 sm:gap-3">
                {snap.history.map((bar) => {
                  const spentHeight = Math.max(4, Math.round((bar.spent / maxBar) * 100));
                  const incomeHeight = Math.max(4, Math.round((bar.income / maxBar) * 100));
                  const current = bar.year === year && bar.month === month;
                  return (
                    <div key={bar.key} className="flex min-w-0 flex-1 flex-col items-center gap-2">
                      <div className="flex h-40 w-full items-end justify-center gap-1">
                        <div
                          className={cn(
                            "w-[38%] rounded-t-md transition-all",
                            current ? "bg-forest" : "bg-forest/55",
                          )}
                          style={{ height: `${spentHeight}%` }}
                          title={`Comprometido: ${formatMoney(bar.spent)}`}
                        />
                        <div
                          className={cn(
                            "w-[38%] rounded-t-md transition-all",
                            current ? "bg-leaf" : "bg-mint",
                          )}
                          style={{ height: `${incomeHeight}%` }}
                          title={`Renda: ${formatMoney(bar.income)}`}
                        />
                      </div>
                      <span className={cn("text-xs capitalize", current ? "font-semibold text-ink" : "text-mist")}>
                        {bar.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </article>

            <article className="rounded-[28px] border border-line bg-white p-6">
              <p className="text-[13px] font-semibold tracking-[0.14em] text-leaf">COMPOSIÇÃO</p>
              <h2 className="mt-1 text-xl font-semibold tracking-tight">Pra onde foi</h2>
              {snap.buckets.length === 0 ? (
                <p className="mt-8 text-sm text-mist">Nenhum gasto neste mês ainda.</p>
              ) : (
                <ul className="mt-6 space-y-4">
                  {snap.buckets.map((bucket) => {
                    const share = Math.round((bucket.amount / bucketTotal) * 100);
                    return (
                      <li key={bucket.id}>
                        <div className="flex items-center justify-between gap-3 text-sm">
                          <span className="font-medium">{bucket.label}</span>
                          <span className="text-mist">
                            {formatMoney(bucket.amount)} · {share}%
                          </span>
                        </div>
                        <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-mint">
                          <div
                            className={cn("h-full rounded-full", BUCKET_TONE[bucket.kind])}
                            style={{ width: `${Math.max(4, share)}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </article>
          </section>

          <section className="rounded-[28px] border border-line bg-white p-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[13px] font-semibold tracking-[0.14em] text-leaf">ATIVIDADES</p>
                <h2 className="mt-1 text-xl font-semibold tracking-tight">Movimentos do mês</h2>
              </div>
              <p className="text-sm text-mist">{snap.activities.length} lançamentos</p>
            </div>
            {snap.activities.length === 0 ? (
              <p className="mt-6 text-sm text-mist">Nada listado ainda neste mês.</p>
            ) : (
              <ul className="mt-5 divide-y divide-line">
                {snap.activities.map((item) => (
                  <li
                    key={item.id}
                    className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-3.5 sm:gap-4"
                  >
                    <span className="grid size-10 place-items-center rounded-2xl bg-mint text-xs font-semibold text-forest">
                      {String(item.day).padStart(2, "0")}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-medium">{item.title}</p>
                      <p className="truncate text-sm text-mist">
                        {KIND_LABEL[item.kind]} · {item.detail}
                      </p>
                    </div>
                    <p
                      className={cn(
                        "text-right font-medium tabular-nums",
                        item.kind === "income" ? "text-leaf" : "text-ink",
                      )}
                    >
                      {item.kind === "income" ? "+" : "−"}
                      {formatMoney(item.amount)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function MetricTile({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: string;
  hint: string;
  icon: ReactNode;
}) {
  return (
    <article className="rounded-[28px] border border-line bg-white px-6 py-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-mist">{label}</p>
          <p className="mt-2 text-[1.85rem] font-semibold tracking-[-0.03em]">{value}</p>
        </div>
        <div className="grid size-11 place-items-center rounded-2xl bg-mint text-forest">{icon}</div>
      </div>
      <p className="mt-6 border-t border-line pt-4 text-sm text-mist">{hint}</p>
    </article>
  );
}
