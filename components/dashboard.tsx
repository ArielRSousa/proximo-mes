"use client";

import { useMemo, useState, type ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, LayoutDashboard, PiggyBank, Receipt, Wallet } from "lucide-react";
import { cn } from "cn";

import { formatMoney } from "@/lib/money";
import {
  buildDashboard,
  type Activity,
  type DashboardFilter,
  type SpendBucket,
} from "@/lib/dashboard";
import type { Ledger } from "@/lib/plan";
import { knownPeople, type SimpleDate } from "@/lib/cards";

const BUCKET_TONE: Record<SpendBucket["kind"], string> = {
  fixed: "bg-forest",
  card: "bg-amber",
  reserve: "bg-leaf",
  lent: "bg-sand",
  owe: "bg-clay",
};

const KIND_LABEL: Record<Activity["kind"], string> = {
  income: "Entrada",
  fixed: "Fixo",
  purchase: "Cartão",
  bill: "Fatura",
  payable: "Dívida",
};

function filterKey(filter: DashboardFilter): string {
  return filter.kind === "person" ? `person:${filter.name}` : filter.kind;
}

function parseFilter(key: string, people: string[]): DashboardFilter {
  if (key === "mine") return { kind: "mine" };
  if (key.startsWith("person:")) {
    const name = key.slice("person:".length);
    if (people.some((person) => person.toLocaleLowerCase("pt-BR") === name.toLocaleLowerCase("pt-BR"))) {
      return { kind: "person", name: people.find((person) => person.toLocaleLowerCase("pt-BR") === name.toLocaleLowerCase("pt-BR"))! };
    }
  }
  return { kind: "all" };
}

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
  const people = useMemo(
    () => knownPeople(ledger.purchases, ledger.payables ?? []),
    [ledger.purchases, ledger.payables],
  );
  const [selected, setSelected] = useState("all");
  const filter = parseFilter(selected, people);
  const snap = buildDashboard(ledger, year, month, today, filter);
  const maxBar = Math.max(1, ...snap.history.map((bar) => Math.max(bar.spent, bar.income)));
  const bucketTotal = Math.max(1, snap.buckets.reduce((sum, bucket) => sum + bucket.amount, 0));
  const empty = snap.spent <= 0 && snap.income <= 0 && snap.activities.length === 0;
  const personView = filter.kind === "person";
  const mineView = filter.kind === "mine";

  const chips: { key: string; label: string }[] = [
    { key: "all", label: "Tudo" },
    { key: "mine", label: "Meus" },
    ...people.map((person) => ({ key: `person:${person}`, label: person })),
  ];

  return (
    <div className="flex flex-col gap-5 text-base sm:gap-6">
      <section>
        <p className="text-[13px] font-semibold tracking-[0.16em] text-leaf">DASHBOARD DE GASTOS</p>
        <h1 className="mt-3 max-w-[20em] text-[2rem] font-semibold leading-[1.12] tracking-[-0.03em] sm:text-[3.15rem]">
          {personView
            ? `O que ${filter.name} usou do teu limite.`
            : mineView
              ? "Só o que é teu neste mês."
              : "Onde o dinheiro do mês está indo."}
        </h1>
        <p className="mt-2 max-w-xl text-sm text-mist">
          {personView
            ? `Filtro em ${snap.phrase}: lançamentos no cartão marcados pra ${filter.name}.`
            : mineView
              ? `Filtro em ${snap.phrase}: fixos, reserva e compras sem pessoa.`
              : `Resumo de ${snap.phrase}: fixos, faturas, reserva e o que foi emprestado.`}
        </p>
        <div className="-mx-1 mt-4 flex gap-2 overflow-x-auto px-1 pb-1">
          {chips.map((chip) => {
            const active = filterKey(filter) === chip.key || (chip.key === "all" && filter.kind === "all");
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => setSelected(chip.key)}
                className={cn(
                  "shrink-0 rounded-full px-3.5 py-2 text-sm font-medium transition-colors",
                  active ? "bg-forest text-white" : "border border-line bg-surface text-ink hover:bg-mint",
                )}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </section>

      {empty ? (
        <div className="rounded-[28px] border border-dashed border-line bg-surface px-6 py-14 text-center">
          <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-mint text-forest">
            <LayoutDashboard className="size-5" aria-hidden />
          </div>
          <p className="mt-4 font-semibold">
            {personView
              ? `Nada de ${filter.name} neste mês`
              : mineView
                ? "Nenhum gasto teu neste mês"
                : "Ainda não tem movimento neste mês"}
          </p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-mist">
            {personView
              ? "Lança na aba Cartões e marca o nome da pessoa."
              : "Adiciona na aba Mês ou lança compras tuas na aba Cartões."}
          </p>
        </div>
      ) : (
        <>
          <section className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.9fr)_minmax(0,0.9fr)]">
            <article className="rounded-[28px] bg-forest px-6 py-6 text-white shadow-[0_18px_40px_rgba(27,70,54,0.18)]">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm text-white/70">
                    {personView ? `Total de ${filter.name}` : mineView ? "Total teu" : "Total comprometido"}
                  </p>
                  <p className="mt-2 text-[2.4rem] font-semibold tracking-[-0.03em]">
                    {formatMoney(snap.spent)}
                  </p>
                  <p className="mt-2 text-sm text-white/70">
                    {personView
                      ? `No cartão em ${snap.phrase}`
                      : mineView
                        ? `Fixos, teus no cartão e reserva · ${snap.phrase}`
                        : `Fixos, faturas e reserva de ${snap.phrase}`}
                  </p>
                </div>
                <div className="grid size-11 place-items-center rounded-2xl bg-white/12">
                  <Wallet className="size-5" aria-hidden />
                </div>
              </div>
              {!personView ? (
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
              ) : (
                <div className="mt-8 border-t border-white/15 pt-4 text-sm text-white/75">
                  Só o que foi lançado no nome dessa pessoa.
                </div>
              )}
            </article>

            {personView ? (
              <>
                <MetricTile
                  label="Lançamentos"
                  value={String(snap.activities.length)}
                  hint={snap.activities.length === 1 ? "1 compra neste mês" : `${snap.activities.length} compras neste mês`}
                  icon={<Receipt className="size-5" aria-hidden />}
                />
                <MetricTile
                  label="No cartão"
                  value={formatMoney(snap.cards)}
                  hint={`Marcados pra ${filter.name}`}
                  icon={<PiggyBank className="size-5" aria-hidden />}
                />
              </>
            ) : (
              <>
                <MetricTile
                  label="Gastos fixos"
                  value={formatMoney(snap.fixed)}
                  hint={
                    snap.income > 0
                      ? `${Math.round((snap.fixed / snap.income) * 100)}% da renda`
                      : "Sem renda neste mês"
                  }
                  icon={<Receipt className="size-5" aria-hidden />}
                />
                <MetricTile
                  label={mineView ? "Cartão e reserva" : "Faturas e reserva"}
                  value={formatMoney(snap.cards + snap.reserve)}
                  hint={
                    snap.cards > 0 && snap.reserve > 0
                      ? `${formatMoney(snap.cards)} no cartão · ${formatMoney(snap.reserve)} reserva`
                      : snap.cards > 0
                        ? mineView
                          ? "Só o que tu lançou no cartão"
                          : "Só faturas deste mês"
                        : "Só reserva planejada"
                  }
                  icon={<PiggyBank className="size-5" aria-hidden />}
                />
              </>
            )}
          </section>

          <section className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
            <article className="rounded-[28px] border border-line bg-surface p-6">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-[13px] font-semibold tracking-[0.14em] text-leaf">FLUXO</p>
                  <h2 className="mt-1 text-xl font-semibold tracking-tight">Últimos 6 meses</h2>
                  <p className="mt-1 text-sm text-mist">
                    {personView
                      ? "Barras = o que essa pessoa usou."
                      : mineView
                        ? "Escuras = teu comprometido. Claras = renda."
                        : "Barras escuras = comprometido. Claras = renda."}
                  </p>
                </div>
                <p className="text-sm text-mist">
                  Este mês · <span className="font-medium text-ink">{formatMoney(snap.spent)}</span>
                </p>
              </div>
              <div className="mt-8 flex h-48 items-end gap-2 sm:gap-3">
                {snap.history.map((bar) => {
                  const spentHeight = Math.max(4, Math.round((bar.spent / maxBar) * 100));
                  const incomeHeight = Math.max(
                    personView ? 0 : 4,
                    Math.round((bar.income / maxBar) * 100),
                  );
                  const current = bar.year === year && bar.month === month;
                  return (
                    <div key={bar.key} className="flex min-w-0 flex-1 flex-col items-center gap-2">
                      <div className="flex h-40 w-full items-end justify-center gap-1">
                        <div
                          className={cn(
                            "rounded-t-md transition-all",
                            personView ? "w-[55%]" : "w-[38%]",
                            current ? "bg-forest" : "bg-forest/55",
                          )}
                          style={{ height: `${spentHeight}%` }}
                          title={`Gasto: ${formatMoney(bar.spent)}`}
                        />
                        {personView ? null : (
                          <div
                            className={cn(
                              "w-[38%] rounded-t-md transition-all",
                              current ? "bg-leaf" : "bg-mint",
                            )}
                            style={{ height: `${incomeHeight}%` }}
                            title={`Renda: ${formatMoney(bar.income)}`}
                          />
                        )}
                      </div>
                      <span
                        className={cn(
                          "text-xs capitalize",
                          current ? "font-semibold text-ink" : "text-mist",
                        )}
                      >
                        {bar.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </article>

            <article className="rounded-[28px] border border-line bg-surface p-6">
              <p className="text-[13px] font-semibold tracking-[0.14em] text-leaf">COMPOSIÇÃO</p>
              <h2 className="mt-1 text-xl font-semibold tracking-tight">Pra onde foi</h2>
              {snap.buckets.length === 0 ? (
                <p className="mt-8 text-sm text-mist">Nenhum gasto neste filtro.</p>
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

          <section className="rounded-[28px] border border-line bg-surface p-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[13px] font-semibold tracking-[0.14em] text-leaf">ATIVIDADES</p>
                <h2 className="mt-1 text-xl font-semibold tracking-tight">
                  {personView ? `Movimentos de ${filter.name}` : "Movimentos do mês"}
                </h2>
              </div>
              <p className="text-sm text-mist">{snap.activities.length} lançamentos</p>
            </div>
            {snap.activities.length === 0 ? (
              <p className="mt-6 text-sm text-mist">Nada listado neste filtro.</p>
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
    <article className="rounded-[28px] border border-line bg-surface px-6 py-6">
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
