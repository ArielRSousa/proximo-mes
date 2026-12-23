"use client";

import { useMemo } from "react";
import { cn } from "cn";

import { formatMoney } from "@/lib/money";
import { buildBi, buildDashboard } from "@/lib/dashboard";
import type { Ledger } from "@/lib/plan";
import type { SimpleDate } from "@/lib/cards";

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
  const bi = useMemo(() => buildBi(ledger, year, month, today), [ledger, year, month, today]);
  const snap = useMemo(() => buildDashboard(ledger, year, month, today), [ledger, year, month, today]);
  const maxHistory = Math.max(1, ...bi.history.map((bar) => Math.max(bar.spent, bar.income)));
  const maxOutlook = Math.max(1, ...bi.outlook.map((bar) => Math.max(bar.free, bar.committed, 0)));
  const maxLent = Math.max(1, ...bi.people.map((person) => person.lent));
  const bucketTotal = Math.max(1, snap.buckets.reduce((sum, bucket) => sum + bucket.amount, 0));

  return (
    <div className="flex flex-col gap-4 pb-28 text-base sm:gap-5 sm:pb-8">
      <section>
        <h1 className="text-2xl font-semibold tracking-tight">Painel</h1>
        <p className="mt-1 text-sm text-mist">
          Gastos dos últimos meses, dívidas, empréstimos e quando o mês fica mais folgado.
        </p>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Gastou neste mês"
          value={formatMoney(bi.spentMonth)}
          hint={`Gastos e compras suas no cartão. Entrou ${formatMoney(bi.incomeMonth)}`}
        />
        <Kpi label="Livre neste mês" value={formatMoney(bi.freeMonth)} hint="Depois de gastos, faturas, reserva e o que você deve" tone={bi.freeMonth < 0 ? "bad" : "good"} />
        <Kpi label="Devendo nos cartões" value={formatMoney(bi.cardDebt)} hint="Limite ainda ocupado" />
        <Kpi label="Te devem" value={formatMoney(bi.theyOwe)} hint="O que ainda não voltou" />
      </section>

      <section className="rounded-[28px] bg-forest px-5 py-5 text-white sm:px-6">
        <p className="text-sm text-white/70">Quando fica mais livre</p>
        {bi.freer ? (
          <>
            <p className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
              Em {bi.freer.phrase}
            </p>
            <p className="mt-2 text-sm text-white/80">
              Sobram {formatMoney(bi.freer.free)}, {formatMoney(bi.freer.gain)} a mais do que neste mês.
              A conta usa a renda, os gastos do mês, as parcelas que ainda vão cair e as dívidas com data.
            </p>
          </>
        ) : (
          <>
            <p className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Este mês já é o mais folgado</p>
            <p className="mt-2 text-sm text-white/80">
              Nos próximos meses o que sobra não passa o valor de agora, com o que já está lançado.
            </p>
          </>
        )}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <article className="rounded-[28px] border border-line bg-surface p-4 sm:p-5">
          <h2 className="text-lg font-semibold tracking-tight">Últimos 12 meses</h2>
          <p className="mt-1 text-sm text-mist">Barra escura é gasto e compra no cartão. Barra clara é renda.</p>
          <div className="mt-5 flex h-44 items-end gap-1.5 overflow-x-auto pb-1">
            {bi.history.map((bar) => {
              const current = bar.year === year && bar.month === month;
              return (
                <div key={bar.key} className="flex w-9 shrink-0 flex-col items-center gap-2 sm:w-auto sm:min-w-8 sm:flex-1">
                  <div className="flex h-32 w-full items-end justify-center gap-0.5">
                    <div
                      className={cn("w-[42%] rounded-t-md", current ? "bg-forest" : "bg-forest/50")}
                      style={{ height: bar.spent > 0 ? `${Math.max(4, Math.round((bar.spent / maxHistory) * 100))}%` : "0%" }}
                      title={`Gasto ${formatMoney(bar.spent)}`}
                    />
                    <div
                      className={cn("w-[42%] rounded-t-md", current ? "bg-leaf" : "bg-mint")}
                      style={{ height: bar.income > 0 ? `${Math.max(4, Math.round((bar.income / maxHistory) * 100))}%` : "0%" }}
                      title={`Renda ${formatMoney(bar.income)}`}
                    />
                  </div>
                  <span className={cn("text-[11px] capitalize", current ? "font-semibold text-ink" : "text-mist")}>
                    {bar.label}
                  </span>
                </div>
              );
            })}
          </div>
        </article>

        <article className="rounded-[28px] border border-line bg-surface p-4 sm:p-5">
          <h2 className="text-lg font-semibold tracking-tight">Próximos 6 meses</h2>
          <p className="mt-1 text-sm text-mist">Quanto sobra depois do que já está comprometido.</p>
          <div className="mt-5 flex h-44 items-end gap-2">
            {bi.outlook.map((bar) => {
              const height = Math.max(6, Math.round((Math.max(0, bar.free) / maxOutlook) * 100));
              const best = bi.freer?.phrase === bar.phrase;
              return (
                <div key={bar.key} className="flex min-w-0 flex-1 flex-col items-center gap-2">
                  <p className="text-[10px] tabular-nums text-mist sm:text-[10px]">
                    <span className="sm:hidden">{Math.round(bar.free)}</span>
                    <span className="hidden sm:inline">{formatMoney(bar.free)}</span>
                  </p>
                  <div className="flex h-28 w-full items-end">
                    <div
                      className={cn("w-full rounded-t-lg", best ? "bg-leaf" : bar.free < 0 ? "bg-clay" : "bg-forest")}
                      style={{ height: `${bar.free < 0 ? 12 : height}%` }}
                      title={`${bar.phrase}: livre ${formatMoney(bar.free)}`}
                    />
                  </div>
                  <span className={cn("text-xs capitalize", best ? "font-semibold text-ink" : "text-mist")}>{bar.label}</span>
                </div>
              );
            })}
          </div>
        </article>
      </section>

      <section className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <article className="rounded-[28px] border border-line bg-surface p-4 sm:p-5">
          <h2 className="text-lg font-semibold tracking-tight">Pra onde foi neste mês</h2>
          {snap.buckets.length === 0 ? (
            <p className="mt-4 text-sm text-mist">Ainda não tem gasto neste mês.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {snap.buckets.map((bucket) => {
                const share = Math.round((bucket.amount / bucketTotal) * 100);
                return (
                  <li key={bucket.id}>
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span>{bucket.label}</span>
                      <span className="tabular-nums text-mist">{formatMoney(bucket.amount)}</span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-mint">
                      <div className="h-full rounded-full bg-forest" style={{ width: `${Math.max(4, share)}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </article>

        <article className="rounded-[28px] border border-line bg-surface p-4 sm:p-5">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">Empréstimos no último ano</h2>
              <p className="mt-1 text-sm text-mist">Compras no cartão marcadas no nome de outra pessoa.</p>
            </div>
            <p className="text-sm font-semibold tabular-nums">
              {formatMoney(bi.lentYear)}
              {bi.openLent > 0 ? <span className="block text-right font-normal text-mist">ainda aberto {formatMoney(bi.openLent)}</span> : null}
            </p>
          </div>
          {bi.people.length === 0 ? (
            <p className="mt-4 text-sm text-mist">Nenhum empréstimo de limite nos últimos 12 meses.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {bi.people.map((person) => (
                <li key={person.name}>
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="font-medium">{person.name}</span>
                    <span className="tabular-nums text-mist">
                      {formatMoney(person.lent)}
                      {person.open > 0 ? ` · ainda deve ${formatMoney(person.open)}` : " · quitado"}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-mint">
                    <div
                      className="h-full rounded-full bg-forest"
                      style={{ width: `${Math.max(4, Math.round((person.lent / maxLent) * 100))}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </article>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <article className="rounded-[28px] border border-line bg-surface p-4 sm:p-5">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">Quem ainda te deve</h2>
              <p className="mt-1 text-sm text-mist">Só o que ainda não foi marcado como pago.</p>
            </div>
            <p className="text-sm font-semibold tabular-nums">{formatMoney(bi.theyOwe)}</p>
          </div>
          {bi.openPeople.length === 0 ? (
            <p className="mt-4 text-sm text-mist">Ninguém está te devendo agora.</p>
          ) : (
            <ul className="mt-4 grid gap-2">
              {bi.openPeople.map((person) => (
                <li key={person.name} className="flex items-center justify-between gap-3 rounded-2xl bg-soft px-3 py-3">
                  <span className="font-medium">{person.name}</span>
                  <span className="font-semibold tabular-nums">{formatMoney(person.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="rounded-[28px] border border-line bg-surface p-4 sm:p-5">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">O que você ainda deve</h2>
              <p className="mt-1 text-sm text-mist">Cartões e dívidas com outras pessoas.</p>
            </div>
            <p className="text-sm font-semibold tabular-nums">{formatMoney(bi.cardDebt + bi.youOwe)}</p>
          </div>
          {bi.cardDebts.length === 0 && bi.owePeople.length === 0 ? (
            <p className="mt-4 text-sm text-mist">Nada em aberto agora.</p>
          ) : (
            <ul className="mt-4 grid gap-2">
              {bi.cardDebts.map((card) => (
                <li key={card.name} className="flex items-center justify-between gap-3 rounded-2xl bg-soft px-3 py-3">
                  <span>
                    <span className="font-medium">{card.name}</span>
                    <span className="mt-0.5 block text-sm text-mist">Cartão</span>
                  </span>
                  <span className="font-semibold tabular-nums">{formatMoney(card.amount)}</span>
                </li>
              ))}
              {bi.owePeople.map((person) => (
                <li key={person.name} className="flex items-center justify-between gap-3 rounded-2xl bg-soft px-3 py-3">
                  <span>
                    <span className="font-medium">{person.name}</span>
                    <span className="mt-0.5 block text-sm text-mist">Você deve</span>
                  </span>
                  <span className="font-semibold tabular-nums">{formatMoney(person.amount)}</span>
                </li>
              ))}
            </ul>
          )}
          {bi.outlook.some((item) => item.carried) ? (
            <p className="mt-4 text-sm text-mist">
              Nos meses ainda sem plano, o painel repete a renda e os gastos do último mês preenchido.
            </p>
          ) : null}
        </article>
      </section>
    </div>
  );
}

function Kpi({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint: string;
  tone?: "good" | "bad";
}) {
  return (
    <article className="rounded-[24px] border border-line bg-surface p-4">
      <p className="text-sm text-mist">{label}</p>
      <p className={cn("mt-2 text-2xl font-semibold tracking-tight tabular-nums", tone === "bad" && "text-clay", tone === "good" && "text-forest")}>
        {value}
      </p>
      <p className="mt-2 text-sm text-mist">{hint}</p>
    </article>
  );
}
