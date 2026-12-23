"use client";

import { useId, useState, useSyncExternalStore, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Mail,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { cn } from "cn";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CardsView } from "@/components/cards";
import { DashboardView } from "@/components/dashboard";
import { ThemeToggle } from "@/components/theme-toggle";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CARD_COLORS, billsDueIn, dateKey, debts, knownPeople, nextBill, type Card, type SimpleDate } from "@/lib/cards";
import { formatEditable, formatMoney, parseMoney, round2 } from "@/lib/money";
import {
  MONTHS,
  clonePlan,
  clampDay,
  commitmentLabel,
  daysInMonth,
  emptyPlan,
  hasContent,
  installmentShare,
  monthKey,
  monthPhrase,
  movement,
  shiftMonth,
  summarize,
  forgetLocalLedger,
  loadLocalLedger,
  seedLedger,
  todayInSaoPaulo,
  type Entry,
  type Ledger,
  type MonthPlan,
  type Movement,
  type Summary,
} from "@/lib/plan";
import { forgetDek } from "@/lib/crypto/vault";
import { createClient } from "@/lib/supabase/client";
import { useLedger, type SaveStatus } from "@/lib/sync";

const noSubscription = () => () => {};

type Cursor = { year: number; month: number };

export function Planner({
  initialToday,
  initialLedger,
  userId,
  email,
  dek,
}: {
  initialToday: SimpleDate;
  initialLedger: Ledger | null;
  userId: string;
  email: string;
  dek: CryptoKey;
}) {
  const { ledger, update: updateLedger, status, retry } = useLedger(
    initialLedger ?? seedLedger(),
    userId,
    dek,
  );
  const hasLocal = useSyncExternalStore(
    noSubscription,
    () => initialLedger === null && loadLocalLedger() !== null,
    () => false,
  );
  const [importDismissed, setImportDismissed] = useState(false);
  const [today, setToday] = useState(initialToday);
  const [cursor, setCursor] = useState<Cursor>({
    year: initialToday.year,
    month: initialToday.month,
  });
  const [menu, setMenu] = useState<"month" | "cards" | "panel">("month");
  const [personFilter, setPersonFilter] = useState("all");

  function goToToday() {
    const now = todayInSaoPaulo(new Date());
    setToday(now);
    setCursor({ year: now.year, month: now.month });
  }
  const [dialog, setDialog] = useState<null | "income" | "expense">(null);
  const [confirm, setConfirm] = useState<null | "copy" | "clear">(null);

  const key = monthKey(cursor.year, cursor.month);
  const plan = ledger.months[key] ?? emptyPlan();
  const monthBills = billsDueIn(ledger.cards, ledger.purchases, ledger.months, cursor.year, cursor.month, today);
  const owed = debts(ledger.purchases);
  const openCards = ledger.cards.map((card) => {
    const bill = nextBill(card, ledger.purchases, ledger.months, today);
    return { card, bill };
  });
  const viewingCurrent = cursor.year === today.year && cursor.month === today.month;
  const upcomingBills = viewingCurrent
    ? openCards
        .map((item) => item.bill)
        .filter(
          (bill) =>
            bill.total > 0 &&
            !monthBills.some((monthBill) => monthBill.card.id === bill.card.id && monthBill.key === bill.key),
        )
    : [];
  const bills = [...monthBills, ...upcomingBills];
  const summary = summarize(plan, bills);
  const flow = movement(plan, cursor.year, cursor.month, monthBills);
  const cardDebt = openCards.reduce((sum, item) => sum + item.bill.total, 0);
  const monthPurchases = ledger.purchases
    .filter((purchase) => purchase.date.startsWith(key) && purchase.person.trim() === "")
    .sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1));
  const monthPurchaseTotal = round2(monthPurchases.reduce((sum, purchase) => sum + purchase.amount, 0));
  const monthLentTotal = round2(
    ledger.purchases
      .filter((purchase) => purchase.date.startsWith(key) && purchase.person.trim() !== "")
      .reduce((sum, purchase) => sum + purchase.amount, 0),
  );
  const personalSpend = round2(summary.fixed + monthPurchaseTotal);
  const people = knownPeople(ledger.purchases, ledger.payables ?? []);
  const maxDay = daysInMonth(cursor.year, cursor.month);
  const previous = shiftMonth(cursor.year, cursor.month, -1);
  const previousPlan = ledger.months[monthKey(previous.year, previous.month)];
  const canCopy = previousPlan ? hasContent(previousPlan) : false;

  function commit(next: MonthPlan) {
    updateLedger((current) => ({
      ...current,
      months: { ...current.months, [key]: next },
    }));
  }

  function updateEntry(kind: "incomes" | "expenses", id: string, patch: Partial<Entry>) {
    commit({
      ...plan,
      [kind]: plan[kind].map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)),
    });
  }

  function removeEntry(kind: "incomes" | "expenses", id: string) {
    const target = plan[kind].find((entry) => entry.id === id);
    if (kind === "expenses" && target?.seriesId) {
      updateLedger((current) => {
        const months = { ...current.months };
        for (const [monthId, monthPlan] of Object.entries(months)) {
          if (monthId < key) continue;
          months[monthId] = {
            ...monthPlan,
            expenses: monthPlan.expenses.filter((entry) => entry.seriesId !== target.seriesId),
          };
        }
        return { ...current, months };
      });
      return;
    }
    commit({
      ...plan,
      [kind]: plan[kind].filter((entry) => entry.id !== id),
    });
  }

  function addEntry(kind: "incomes" | "expenses", entry: Entry) {
    commit({ ...plan, [kind]: [...plan[kind], entry] });
  }

  function addExpense(draft: {
    name: string;
    total: number;
    day: number;
    cardId?: string;
    installments: number;
  }) {
    const count = Math.max(1, Math.round(draft.installments));
    if (draft.cardId && count > 1) {
      const day = clampDay(draft.day, cursor.year, cursor.month);
      updateLedger((current) => ({
        ...current,
        purchases: [
          ...current.purchases,
          {
            id: crypto.randomUUID(),
            cardId: draft.cardId!,
            description: draft.name,
            amount: draft.total,
            installments: count,
            date: dateKey({ year: cursor.year, month: cursor.month, day }),
            person: "",
            settled: false,
          },
        ],
      }));
      return;
    }

    const seriesId = count > 1 ? crypto.randomUUID() : undefined;
    updateLedger((current) => {
      const months = { ...current.months };
      const base = months[key] ?? emptyPlan();
      for (let index = 0; index < count; index += 1) {
        const point = shiftMonth(cursor.year, cursor.month, index);
        const monthId = monthKey(point.year, point.month);
        let monthPlan = months[monthId] ?? emptyPlan();
        if (index > 0 && !hasContent(monthPlan)) {
          monthPlan = {
            incomes: base.incomes.map((entry) => ({ ...entry, id: crypto.randomUUID() })),
            expenses: base.expenses
              .filter((entry) => (entry.installments ?? 1) <= 1)
              .map((entry) => ({ ...entry, id: crypto.randomUUID() })),
            reserve: base.reserve,
          };
        }
        const entry: Entry = {
          id: crypto.randomUUID(),
          name: draft.name,
          amount: installmentShare(draft.total, count, index),
          day: clampDay(draft.day, point.year, point.month),
          ...(draft.cardId ? { cardId: draft.cardId } : {}),
          ...(seriesId ? { seriesId, installment: index + 1, installments: count } : {}),
        };
        months[monthId] = { ...monthPlan, expenses: [...monthPlan.expenses, entry] };
      }
      return { ...current, months };
    });
  }

  function copyPrevious() {
    if (!previousPlan) return;
    const brought = clonePlan(previousPlan);
    commit({
      ...brought,
      expenses: [
        ...brought.expenses,
        ...plan.expenses.filter((entry) => (entry.installments ?? 1) > 1),
      ],
    });
    setConfirm(null);
  }

  function clearMonth() {
    commit(emptyPlan());
    setConfirm(null);
  }

  return (
    <div className="min-h-full bg-paper text-ink">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-3 py-4 sm:gap-5 sm:px-8 sm:py-8">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="grid size-10 place-items-center rounded-2xl bg-forest text-white sm:size-12">
              <Mail className="size-4 sm:size-5" aria-hidden />
            </div>
            <div>
              <p className="text-base font-semibold leading-tight tracking-tight sm:text-lg">Próximo Mês</p>
              <p className="text-xs text-mist sm:text-sm">Seu dinheiro, sem surpresa</p>
            </div>
          </div>
          <div className={cn("flex items-center gap-2", menu === "cards" && "hidden")}>
            <MonthSwitcher
              cursor={cursor}
              today={today}
              canCopy={canCopy}
              previous={previous}
              onPick={setCursor}
              onCopy={() => (hasContent(plan) ? setConfirm("copy") : copyPrevious())}
              onClear={() => setConfirm("clear")}
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Ir para o mês atual"
              className="size-11 rounded-full border-line bg-surface text-forest hover:bg-surface"
              onClick={goToToday}
            >
              <RotateCcw />
            </Button>
          </div>
        </header>

        {status === "error" ? (
          <p role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-clay">
            Não consegui salvar a última mudança. Confira a internet.
            <button type="button" className="font-medium underline underline-offset-2" onClick={retry}>
              Tentar de novo
            </button>
          </p>
        ) : null}

        {hasLocal && !importDismissed ? (
          <div className="flex flex-col gap-3 rounded-[28px] border border-line bg-surface p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold">Achei números salvos neste navegador</p>
              <p className="text-sm text-mist">
                São da versão sem login. Dá pra trazer tudo pra sua conta, com cartões e lançamentos.
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-10 rounded-full"
                onClick={() => setImportDismissed(true)}
              >
                Agora não
              </Button>
              <Button
                type="button"
                className="h-10 rounded-full"
                onClick={() => {
                  const local = loadLocalLedger();
                  if (local) updateLedger(() => local);
                  forgetLocalLedger();
                  setImportDismissed(true);
                }}
              >
                Trazer pra minha conta
              </Button>
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex h-12 w-full rounded-full border border-line bg-surface p-1 sm:w-fit">
            <button
              type="button"
              onClick={() => setMenu("month")}
              className={cn(
                "flex h-full flex-1 items-center justify-center gap-2 rounded-full px-3 text-sm sm:flex-none sm:px-5",
                menu === "month" ? "bg-forest text-white" : "text-ink",
              )}
            >
              <Calendar className="size-4" aria-hidden />
              Mês
            </button>
            <button
              type="button"
              onClick={() => setMenu("panel")}
              className={cn(
                "flex h-full flex-1 items-center justify-center gap-2 rounded-full px-3 text-sm sm:flex-none sm:px-5",
                menu === "panel" ? "bg-forest text-white" : "text-ink",
              )}
            >
              <LayoutDashboard className="size-4" aria-hidden />
              Painel
            </button>
            <button
              type="button"
              onClick={() => setMenu("cards")}
              className={cn(
                "flex h-full flex-1 items-center justify-center gap-2 rounded-full px-3 text-sm sm:flex-none sm:px-5",
                menu === "cards" ? "bg-forest text-white" : "text-ink",
              )}
            >
              <CreditCard className="size-4" aria-hidden />
              Cartões
            </button>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <AccountMenu email={email} status={status} />
          </div>
        </div>

        {menu === "month" ? (
          <div className="flex flex-col gap-4 pb-24 text-base sm:gap-5 sm:pb-6">
            <MonthHero
              summary={summary}
              personalSpend={personalSpend}
              expenseCount={plan.expenses.length + monthPurchases.length}
              cardDebt={cardDebt}
              cardLines={openCards
                .filter((item) => item.bill.total > 0)
                .map((item) => `${item.card.name} ${formatMoney(item.bill.total)}, vence dia ${item.bill.due.day}`)}
              owed={owed.reduce((sum, debt) => sum + debt.total, 0)}
              iOweTotal={ledger.payables
                .filter((item) => !item.settled)
                .reduce((sum, item) => sum + item.amount, 0)}
              onReserve={(reserve) => commit({ ...plan, reserve })}
            />

            <div className="grid items-stretch gap-4 lg:grid-cols-2">
              <EntryList
                title="O que entra"
                total={summary.income}
                empty="Nada entra ainda. Toca em + Renda."
                dayLabel="Dia"
                entries={plan.incomes}
                maxDay={maxDay}
                onAdd={() => setDialog("income")}
                addLabel="+ Renda"
                onChange={(id, patch) => updateEntry("incomes", id, patch)}
                onDelete={(id) => removeEntry("incomes", id)}
              />
              <EntryList
                title="O que sai"
                total={summary.fixed}
                empty="Nenhum gasto ainda. Toca em + Gasto."
                dayLabel="Dia"
                entries={plan.expenses}
                cards={ledger.cards}
                maxDay={maxDay}
                onAdd={() => setDialog("expense")}
                addLabel="+ Gasto"
                onChange={(id, patch) => updateEntry("expenses", id, patch)}
                onDelete={(id) => removeEntry("expenses", id)}
              />
            </div>

            {monthPurchases.length > 0 || monthLentTotal > 0 ? (
              <section className="rounded-[24px] border border-line bg-surface p-4">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="text-lg font-semibold tracking-tight">Meus gastos no cartão</h2>
                  <p className="text-lg font-semibold tabular-nums">{formatMoney(monthPurchaseTotal)}</p>
                </div>
                <p className="mt-1 text-sm text-mist">
                  Só o que é seu neste mês. O que foi emprestado fica de fora.
                </p>
                {monthPurchases.length > 0 ? (
                  <ul className="mt-3 divide-y divide-line border-t border-line">
                    {monthPurchases.map((purchase) => {
                      const card = ledger.cards.find((item) => item.id === purchase.cardId);
                      const date = purchase.date.slice(8);
                      return (
                        <li key={purchase.id} className="flex items-center justify-between gap-3 py-3">
                          <div className="min-w-0">
                            <p className="truncate font-medium">{purchase.description}</p>
                            <p className="text-sm text-mist">
                              {Number(date)} {MONTHS[cursor.month - 1].slice(0, 3)} · {card?.name ?? "Cartão"}
                            </p>
                          </div>
                          <p className="font-semibold tabular-nums">{formatMoney(purchase.amount)}</p>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm text-mist">Nenhum gasto seu no cartão neste mês.</p>
                )}
                {monthLentTotal > 0 ? (
                  <p className="mt-3 text-sm text-mist">
                    Emprestado neste mês: {formatMoney(monthLentTotal)}. Isso entra na fatura, mas não nos seus gastos.
                  </p>
                ) : null}
              </section>
            ) : null}

            <section className="rounded-[24px] border border-line bg-surface p-4">
              <h2 className="text-lg font-semibold tracking-tight">Faturas dos cartões</h2>
              <p className="mt-1 text-sm text-mist">
                O que ainda está em aberto. Compras e pessoas ficam no menu Cartões.
              </p>
              {openCards.some((item) => item.bill.total > 0) ? (
                <ul className="mt-3 flex flex-col gap-2">
                  {openCards
                    .filter((item) => item.bill.total > 0)
                    .map((item) => (
                      <li key={item.card.id} className="flex items-center justify-between gap-3 rounded-2xl bg-soft px-3 py-3">
                        <div>
                          <p className="font-medium">{item.card.name}</p>
                          <p className="text-sm text-mist">
                            Vence dia {item.bill.due.day} de {MONTHS[item.bill.due.month - 1]}
                          </p>
                        </div>
                        <p className="font-semibold tabular-nums">{formatMoney(item.bill.total)}</p>
                      </li>
                    ))}
                </ul>
              ) : (
                <p className="mt-3 text-sm text-mist">Nenhuma fatura em aberto.</p>
              )}
            </section>

            <Timeline flow={flow} />

            <QuickAddBar
              onIncome={() => setDialog("income")}
              onExpense={() => setDialog("expense")}
            />
          </div>
        ) : menu === "panel" ? (
          <DashboardView ledger={ledger} year={cursor.year} month={cursor.month} today={today} />
        ) : (
          <div className="flex flex-col gap-4 pb-8 text-base">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">Cartões e pessoas</h1>
              <p className="mt-1 text-sm text-mist">
                Quanto você deve em cada cartão, as compras e quem te deve ou quem você deve.
              </p>
            </div>
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" aria-label="Filtrar por pessoa">
              {[["all", "Tudo"], ["mine", "Meus"], ...people.map((person) => [person, person])].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPersonFilter(key)}
                  className={cn(
                    "shrink-0 rounded-full px-3.5 py-2 text-sm font-medium",
                    personFilter === key ? "bg-forest text-white" : "border border-line bg-surface text-ink",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <CardsView
              ledger={ledger}
              today={today}
              onUpdate={updateLedger}
              embedded
              personFilter={personFilter}
            />
          </div>
        )}

        <p className="pb-4 text-sm text-mist">
          Os números ficam salvos na sua conta. Abre igual no celular e no computador.
        </p>
      </div>

      {dialog ? (
        <EntryDialog
          kind={dialog}
          cards={dialog === "expense" ? ledger.cards : []}
          maxDay={maxDay}
          onClose={() => setDialog(null)}
          onAdd={(entry) => {
            addEntry("incomes", entry);
            setDialog(null);
          }}
          onAddExpense={(draft) => {
            addExpense(draft);
            setDialog(null);
          }}
        />
      ) : null}

      {confirm ? (
        <ConfirmDialog
          title={confirm === "copy" ? "Trazer o mês anterior?" : "Limpar este mês?"}
          description={
            confirm === "copy"
              ? `Isso substitui o que está em ${monthPhrase(cursor.year, cursor.month)} pelos números de ${monthPhrase(previous.year, previous.month)}.`
              : `Rendas, gastos e a reserva de ${monthPhrase(cursor.year, cursor.month)} saem. Os outros meses ficam.`
          }
          confirmLabel={confirm === "copy" ? "Trazer" : "Limpar"}
          destructive={confirm === "clear"}
          onClose={() => setConfirm(null)}
          onConfirm={confirm === "copy" ? copyPrevious : clearMonth}
        />
      ) : null}
    </div>
  );
}

function AccountMenu({ email, status }: { email: string; status: SaveStatus }) {
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);

  async function signOut() {
    setLeaving(true);
    forgetDek();
    await createClient().auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="flex items-center gap-3 text-sm">
      <span
        role="status"
        className={cn("text-mist", status === "error" && "text-clay")}
      >
        {status === "saving" ? "Salvando…" : status === "error" ? "Não salvou" : "Salvo"}
      </span>
      <Popover>
        <PopoverTrigger
          render={
            <Button
              variant="outline"
              className="h-10 max-w-[14rem] rounded-full border-line bg-surface px-4 text-ink hover:bg-surface"
            />
          }
        >
          <span className="truncate">{email}</span>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-64 rounded-2xl p-3">
          <p className="px-1 text-xs text-mist">Conectado como</p>
          <p className="truncate px-1 font-medium">{email}</p>
          <Button
            type="button"
            variant="outline"
            className="mt-3 h-10 w-full rounded-full text-clay hover:text-clay"
            disabled={leaving || status === "saving"}
            onClick={signOut}
          >
            <LogOut aria-hidden />
            {leaving ? "Saindo…" : "Sair"}
          </Button>
        </PopoverContent>
      </Popover>
    </div>
  );
}

function MonthSwitcher({
  cursor,
  today,
  canCopy,
  previous,
  onPick,
  onCopy,
  onClear,
}: {
  cursor: Cursor;
  today: Cursor;
  canCopy: boolean;
  previous: Cursor;
  onPick: (cursor: Cursor) => void;
  onCopy: () => void;
  onClear: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(cursor.year);

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setYear(cursor.year);
      }}
    >
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            className="h-11 rounded-full border-line bg-surface px-4 text-base font-medium text-ink shadow-sm hover:bg-surface"
          />
        }
      >
        <Calendar className="text-forest" aria-hidden />
        <span>{monthPhrase(cursor.year, cursor.month).replace(/^./, (c) => c.toUpperCase())}</span>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 rounded-2xl p-3">
        <div className="mb-2 flex items-center justify-between">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Ano anterior"
            onClick={() => setYear((value) => value - 1)}
          >
            <ChevronLeft />
          </Button>
          <p className="text-sm font-semibold">{year}</p>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Próximo ano"
            onClick={() => setYear((value) => value + 1)}
          >
            <ChevronRight />
          </Button>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {MONTHS.map((name, index) => {
            const month = index + 1;
            const selected = cursor.year === year && cursor.month === month;
            const isToday = today.year === year && today.month === month;
            return (
              <button
                key={name}
                type="button"
                onClick={() => {
                  onPick({ year, month });
                  setOpen(false);
                }}
                className={cn(
                  "rounded-xl px-2 py-2 text-sm capitalize",
                  selected ? "bg-forest text-white" : "hover:bg-mint",
                  isToday && !selected && "ring-1 ring-forest/30",
                )}
              >
                {name.slice(0, 3)}
              </button>
            );
          })}
        </div>
        <div className="mt-3 grid gap-1 border-t border-line pt-2">
          <button
            type="button"
            className="rounded-xl px-2 py-2 text-left text-sm hover:bg-mint disabled:cursor-not-allowed disabled:opacity-40"
            disabled={!canCopy}
            onClick={() => {
              setOpen(false);
              onCopy();
            }}
          >
            Trazer {monthPhrase(previous.year, previous.month)}
          </button>
          <button
            type="button"
            className="rounded-xl px-2 py-2 text-left text-sm font-medium text-clay hover:bg-danger-soft"
            onClick={() => {
              setOpen(false);
              onClear();
            }}
          >
            Limpar este mês
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function MonthHero({
  summary,
  personalSpend,
  expenseCount,
  cardDebt,
  cardLines,
  owed,
  iOweTotal,
  onReserve,
}: {
  summary: Summary;
  personalSpend: number;
  expenseCount: number;
  cardDebt: number;
  cardLines: string[];
  owed: number;
  iOweTotal: number;
  onReserve: (reserve: number) => void;
}) {
  const short = summary.free < 0;
  return (
    <section
      className={cn(
        "rounded-[24px] px-4 py-4 text-white sm:px-5 sm:py-5",
        short ? "bg-clay" : "bg-forest",
      )}
    >
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-sm text-white/75">Livre pro próximo mês</p>
          <p className="mt-1 text-[2.2rem] font-semibold leading-none tracking-tight tabular-nums sm:text-[2.6rem]">
            {formatMoney(summary.free)}
          </p>
        </div>
        <div className="text-right text-sm text-white/75">
          <p>Entra {formatMoney(summary.income)}</p>
          <p className="mt-0.5">Sai {formatMoney(summary.fixed + summary.cards + summary.reserve)}</p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <HeroChip
          label="Gastos"
          value={formatMoney(personalSpend)}
          hint={commitmentLabel(expenseCount)}
        />
        <HeroChip
          label="Devendo nos cartões"
          value={formatMoney(cardDebt)}
          hint={cardLines.length === 0 ? "Nada em aberto" : `${cardLines.length} cartão${cardLines.length > 1 ? "s" : ""}`}
        />
        <div className="rounded-2xl bg-white/10 px-2.5 py-2">
          <p className="text-[11px] text-white/70">Reserva</p>
          <InlineAmount
            value={summary.reserve}
            allowZero
            display="always"
            className="mt-0.5 text-base font-semibold text-white"
            onCommit={onReserve}
          />
        </div>
      </div>
      <p className="mt-3 text-sm text-white/85">
        {cardLines.length > 0
          ? `Você deve ${formatMoney(cardDebt)}: ${cardLines.join(" · ")}`
          : "Nenhum cartão com fatura em aberto."}
      </p>
      {owed > 0 || iOweTotal > 0 ? (
        <p className="mt-1 text-sm text-white/75">
          {owed > 0 ? `Te devem ${formatMoney(owed)}` : null}
          {owed > 0 && iOweTotal > 0 ? " · " : null}
          {iOweTotal > 0 ? `Você deve ${formatMoney(iOweTotal)}` : null}
        </p>
      ) : null}
    </section>
  );
}

function HeroChip({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-2xl bg-white/10 px-2.5 py-2">
      <p className="text-[11px] text-white/70">{label}</p>
      <p className="mt-0.5 text-base font-semibold tabular-nums">{value}</p>
      <p className="mt-0.5 truncate text-[11px] text-white/60">{hint}</p>
    </div>
  );
}

function QuickAddBar({ onIncome, onExpense }: { onIncome: () => void; onExpense: () => void }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/95 px-4 py-3 backdrop-blur sm:hidden">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-2">
        <Button type="button" className="h-12 rounded-2xl text-base" onClick={onIncome}>
          <Plus aria-hidden />
          Renda
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-12 rounded-2xl border-forest bg-surface text-base text-forest"
          onClick={onExpense}
        >
          <Plus aria-hidden />
          Gasto
        </Button>
      </div>
    </div>
  );
}

function EntryList({
  title,
  total,
  empty,
  addLabel,
  dayLabel,
  entries,
  cards = [],
  maxDay,
  onAdd,
  onChange,
  onDelete,
}: {
  title: string;
  total: number;
  empty: string;
  addLabel: string;
  dayLabel: string;
  entries: Entry[];
  cards?: Card[];
  maxDay: number;
  onAdd: () => void;
  onChange: (id: string, patch: Partial<Entry>) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <section className="flex h-full flex-col rounded-[24px] border border-line bg-surface">
      <div className="flex items-center justify-between gap-3 border-b border-line px-3 py-3 sm:px-4">
        <div className="min-w-0">
          <h2 className="text-base font-semibold tracking-tight">{title}</h2>
          <p className="text-sm tabular-nums text-mist">{formatMoney(total)}</p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="hidden h-9 rounded-full px-3 sm:inline-flex"
          onClick={onAdd}
        >
          {addLabel}
        </Button>
      </div>
      {entries.length === 0 ? (
        <p className="px-3 py-6 text-sm text-mist sm:px-4">{empty}</p>
      ) : (
        <ul className="divide-y divide-line">
          {entries.map((entry) => (
            <li key={entry.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 px-3 py-2.5 sm:px-4">
              <div className="min-w-0 space-y-1.5">
                <InlineName value={entry.name} onCommit={(name) => onChange(entry.id, { name })} />
                <div className="flex flex-wrap items-center gap-2">
                  {cards.length > 0 ? (
                    <PaySelect
                      cards={cards}
                      value={entry.cardId}
                      onChange={(cardId) => onChange(entry.id, { cardId })}
                    />
                  ) : null}
                  {(entry.installments ?? 1) > 1 ? (
                    <span className="text-[12px] text-mist">
                      Parcela {entry.installment} de {entry.installments}
                    </span>
                  ) : null}
                  {cards.some((card) => card.id === entry.cardId) ? (
                    <span className="text-[12px] text-mist">
                      Fatura dia {cards.find((card) => card.id === entry.cardId)?.dueDay}
                    </span>
                  ) : (
                    <DayInput
                      label={dayLabel}
                      day={entry.day}
                      max={maxDay}
                      onChange={(day) => onChange(entry.id, { day })}
                    />
                  )}
                </div>
              </div>
              <div className="flex items-start gap-1">
                <InlineAmount
                  value={entry.amount}
                  onCommit={(amount) => onChange(entry.id, { amount })}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Excluir ${entry.name}`}
                  className="size-9 text-mist hover:bg-transparent hover:text-clay"
                  onClick={() => onDelete(entry.id)}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const NO_CARD = "none";

function PaySelect({
  cards,
  value,
  onChange,
}: {
  cards: Card[];
  value?: string;
  onChange: (cardId: string | undefined) => void;
}) {
  const current = cards.some((card) => card.id === value) ? value! : NO_CARD;
  const items = [
    { value: NO_CARD, label: "Pix ou débito" },
    ...cards.map((card) => ({ value: card.id, label: card.name })),
  ];
  return (
    <Select
      items={items}
      value={current}
      onValueChange={(next) => onChange(next && next !== NO_CARD ? String(next) : undefined)}
    >
      <SelectTrigger aria-label="Pago com" className="h-10 max-w-32 min-w-0 rounded-2xl border-line bg-soft sm:max-w-none sm:min-w-36">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.value !== NO_CARD ? (
              <span
                className="size-2.5 rounded-full"
                style={{ background: CARD_COLORS[cards.find((card) => card.id === item.value)!.color].bg }}
                aria-hidden
              />
            ) : null}
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function Timeline({ flow }: { flow: Movement }) {
  if (flow.beats.length === 0) return null;
  return (
    <section className="rounded-[24px] border border-line bg-surface">
      <div className="px-3 py-3 sm:px-4">
        <h2 className="text-base font-semibold tracking-tight">Linha do mês</h2>
        <p className="text-sm text-mist">Se o dinheiro entra antes do compromisso vencer.</p>
      </div>
        <ul className="divide-y divide-line border-t border-line">
          {flow.beats.map((beat) => (
            <li
              key={beat.id}
              className={cn(
                "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-3 py-2.5 sm:px-4",
                beat.balance < 0 && "bg-danger-soft",
              )}
            >
              <span className="grid size-8 place-items-center rounded-full bg-mint text-xs font-semibold text-forest tabular-nums">
                {beat.day}
              </span>
              <span className="min-w-0 truncate text-sm font-medium">{beat.name}</span>
              <span
                className={cn(
                  "text-sm font-semibold tabular-nums",
                  beat.kind === "income" ? "text-leaf" : "text-ink",
                )}
              >
                {beat.kind === "income" ? "+" : "−"}
                {formatMoney(beat.amount, "auto")}
              </span>
            </li>
          ))}
        </ul>
    </section>
  );
}

function InlineName({ value, onCommit }: { value: string; onCommit: (name: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  function open() {
    setDraft(value);
    setEditing(true);
  }

  function commit() {
    const next = draft.trim().slice(0, 60);
    if (next) onCommit(next);
    setEditing(false);
  }

  if (editing) {
    return (
      <input
        autoFocus
        value={draft}
        aria-label="Nome"
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape") setEditing(false);
        }}
        className="h-10 w-full rounded-xl border border-input bg-surface px-3 text-base font-medium outline-none focus:border-forest sm:max-w-xs"
      />
    );
  }

  return (
    <button
      type="button"
      onClick={open}
      className="w-fit max-w-full truncate text-left font-medium hover:underline"
    >
      {value}
    </button>
  );
}

function InlineAmount({
  value,
  onCommit,
  allowZero = false,
  display = "auto",
  className,
}: {
  value: number;
  onCommit: (amount: number) => void;
  allowZero?: boolean;
  display?: "auto" | "always";
  className?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  function open() {
    setDraft(formatEditable(value));
    setEditing(true);
  }

  function commit() {
    const parsed = parseMoney(draft);
    const valid = parsed !== null && (allowZero ? parsed >= 0 : parsed > 0);
    if (valid && parsed !== null) onCommit(parsed);
    setEditing(false);
  }

  if (editing) {
    return (
      <input
        autoFocus
        value={draft}
        inputMode="decimal"
        aria-label="Valor"
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape") setEditing(false);
        }}
        className={cn(
          "h-10 w-28 rounded-xl border border-input bg-surface px-2 text-right font-semibold tabular-nums outline-none focus:border-forest",
          className,
        )}
      />
    );
  }

  return (
    <button
      type="button"
      onClick={open}
      className={cn("text-right font-semibold tabular-nums hover:underline", className)}
    >
      {formatMoney(value, display)}
    </button>
  );
}

function DayInput({
  label,
  day,
  max,
  onChange,
}: {
  label: string;
  day: number;
  max: number;
  onChange: (day: number) => void;
}) {
  const shown = Math.min(Math.max(1, day), max);
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(String(shown));

  return (
    <label className="flex items-center gap-1.5 text-[12px] text-mist">
      <span>dia</span>
      <input
        inputMode="numeric"
        aria-label={label}
        value={focused ? draft : String(shown)}
        onFocus={() => {
          setDraft(String(shown));
          setFocused(true);
        }}
        onChange={(event) => setDraft(event.target.value.replace(/\D/g, "").slice(0, 2))}
        onBlur={() => {
          setFocused(false);
          const next = Number(draft);
          if (Number.isInteger(next) && next >= 1) onChange(Math.min(max, next));
        }}
        className="no-spin h-9 w-11 rounded-xl border border-line bg-soft text-center text-sm font-medium text-ink outline-none focus:border-forest"
      />
    </label>
  );
}

const PARCEL_CHOICES = [1, 2, 3, 4, 5, 6, 10, 12];

function EntryDialog({
  kind,
  cards,
  maxDay,
  onClose,
  onAdd,
  onAddExpense,
}: {
  kind: "income" | "expense";
  cards: Card[];
  maxDay: number;
  onClose: () => void;
  onAdd: (entry: Entry) => void;
  onAddExpense: (draft: {
    name: string;
    total: number;
    day: number;
    cardId?: string;
    installments: number;
  }) => void;
}) {
  const formId = useId();
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [day, setDay] = useState(kind === "income" ? "5" : "10");
  const [cardId, setCardId] = useState<string | undefined>(undefined);
  const [installments, setInstallments] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const income = kind === "income";
  const onCard = cards.some((card) => card.id === cardId);
  const parsed = parseMoney(amount);
  const needsDay = income || !onCard || installments > 1;

  function submit(event: FormEvent) {
    event.preventDefault();
    const dayNumber = Number(day);
    if (!name.trim()) {
      setError("Diz o nome.");
      return;
    }
    if (parsed === null || parsed <= 0) {
      setError("O valor precisa ser maior que zero.");
      return;
    }
    if (needsDay && (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > maxDay)) {
      setError(`O dia fica entre 1 e ${maxDay}.`);
      return;
    }
    if (!income) {
      onAddExpense({
        name: name.trim().slice(0, 60),
        total: parsed,
        day: needsDay ? dayNumber : Math.min(maxDay, Math.max(1, dayNumber || 1)),
        ...(onCard ? { cardId } : {}),
        installments,
      });
      return;
    }
    onAdd({
      id: crypto.randomUUID(),
      name: name.trim().slice(0, 60),
      amount: parsed,
      day: dayNumber,
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-3xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{income ? "Nova renda" : "Novo gasto"}</DialogTitle>
          <DialogDescription>
            {income
              ? "O que você espera receber neste mês, e em que dia."
              : "O que sai neste mês. Se for parcelado, as próximas parcelas entram nos meses seguintes."}
          </DialogDescription>
        </DialogHeader>
        <form id={formId} onSubmit={submit} className="grid gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor={`${formId}-amount`}>{!income && installments > 1 ? "Valor total" : "Valor"}</Label>
              <Input
                id={`${formId}-amount`}
                autoFocus
                inputMode="decimal"
                value={amount}
                autoComplete="off"
                placeholder="0,00"
                className="h-12 text-lg"
                onChange={(event) => setAmount(event.target.value)}
              />
            </div>
            {needsDay ? (
              <div className="grid gap-2">
                <Label htmlFor={`${formId}-day`}>Dia</Label>
                <Input
                  id={`${formId}-day`}
                  inputMode="numeric"
                  value={day}
                  autoComplete="off"
                  className="h-12 text-lg"
                  onChange={(event) => setDay(event.target.value.replace(/\D/g, "").slice(0, 2))}
                />
              </div>
            ) : (
              <div className="grid gap-2">
                <Label>Pago com</Label>
                <PaySelect cards={cards} value={cardId} onChange={setCardId} />
              </div>
            )}
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${formId}-name`}>Nome</Label>
            <Input
              id={`${formId}-name`}
              value={name}
              maxLength={60}
              autoComplete="off"
              placeholder={income ? "Renda principal" : "Aluguel"}
              className="h-11"
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          {!income && needsDay && cards.length > 0 ? (
            <div className="grid gap-2">
              <Label>Pago com</Label>
              <PaySelect cards={cards} value={cardId} onChange={setCardId} />
            </div>
          ) : null}
          {!income ? (
            <div className="grid gap-2">
              <Label>Parcelas</Label>
              <div className="flex flex-wrap gap-2">
                {PARCEL_CHOICES.map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setInstallments(count)}
                    className={cn(
                      "h-9 rounded-full border px-3 text-sm font-medium",
                      installments === count
                        ? "border-forest bg-forest text-white"
                        : "border-line bg-surface text-ink",
                    )}
                  >
                    {count}x
                  </button>
                ))}
              </div>
              {installments > 1 && parsed ? (
                <p className="text-sm text-mist">
                  {installments}x de {formatMoney(installmentShare(parsed, installments, 0))}
                </p>
              ) : null}
            </div>
          ) : null}
          {onCard ? (
            <p className="text-sm text-mist">
              {installments > 1
                ? `O parcelamento entra nas faturas do ${cards.find((card) => card.id === cardId)?.name}.`
                : `Entra na fatura do ${cards.find((card) => card.id === cardId)?.name}, dia ${cards.find((card) => card.id === cardId)?.dueDay}.`}
            </p>
          ) : null}
          {error ? (
            <p role="alert" className="text-sm text-clay">
              {error}
            </p>
          ) : null}
          <Button type="submit" className="h-12 rounded-full text-base">
            Adicionar
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ConfirmDialog({
  title,
  description,
  confirmLabel,
  destructive,
  onClose,
  onConfirm,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="rounded-3xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" className="rounded-full" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant={destructive ? "destructive" : "default"}
            className={cn("rounded-full", destructive && "bg-clay text-white hover:bg-clay/90")}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
