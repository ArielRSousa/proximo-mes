"use client";

import { useId, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDownRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Mail,
  Plus,
  Receipt,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CardsView } from "@/components/cards";
import { DashboardView } from "@/components/dashboard";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CARD_COLORS, billsDueIn, debts, type Bill, type Card, type SimpleDate } from "@/lib/cards";
import { formatEditable, formatMoney, parseMoney } from "@/lib/money";
import {
  MONTHS,
  clonePlan,
  commitmentLabel,
  daysInMonth,
  emptyPlan,
  hasContent,
  incomeShareLabel,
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
import { createClient } from "@/lib/supabase/client";
import { useLedger, type SaveStatus } from "@/lib/sync";

const noSubscription = () => () => {};

type Cursor = { year: number; month: number };

export function Planner({
  initialToday,
  initialLedger,
  userId,
  email,
}: {
  initialToday: SimpleDate;
  initialLedger: Ledger | null;
  userId: string;
  email: string;
}) {
  const { ledger, update: updateLedger, status, retry } = useLedger(
    initialLedger ?? seedLedger(),
    userId,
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
  const [tab, setTab] = useState<"month" | "cards" | "dashboard">("month");

  function goToToday() {
    const now = todayInSaoPaulo(new Date());
    setToday(now);
    setCursor({ year: now.year, month: now.month });
  }
  const [dialog, setDialog] = useState<null | "income" | "expense">(null);
  const [confirm, setConfirm] = useState<null | "copy" | "clear">(null);

  const key = monthKey(cursor.year, cursor.month);
  const plan = ledger.months[key] ?? emptyPlan();
  const bills = billsDueIn(ledger.cards, ledger.purchases, ledger.months, cursor.year, cursor.month, today);
  const summary = summarize(plan, bills);
  const flow = movement(plan, cursor.year, cursor.month, bills);
  const owed = debts(ledger.purchases);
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
    commit({
      ...plan,
      [kind]: plan[kind].filter((entry) => entry.id !== id),
    });
  }

  function addEntry(kind: "incomes" | "expenses", entry: Entry) {
    commit({ ...plan, [kind]: [...plan[kind], entry] });
  }

  function copyPrevious() {
    if (!previousPlan) return;
    commit(clonePlan(previousPlan));
    setConfirm(null);
  }

  function clearMonth() {
    commit(emptyPlan());
    setConfirm(null);
  }

  return (
    <div className="min-h-full bg-paper text-ink">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-8 sm:py-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="grid size-12 place-items-center rounded-2xl bg-forest text-white">
              <Mail className="size-5" aria-hidden />
            </div>
            <div>
              <p className="text-lg font-semibold leading-tight tracking-tight">Próximo Mês</p>
              <p className="text-sm text-mist">Seu dinheiro, sem surpresa</p>
            </div>
          </div>
          <div className={cn("flex items-center gap-2", tab === "cards" && "hidden")}>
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
              className="size-11 rounded-full border-line bg-white text-forest hover:bg-white"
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
          <div className="flex flex-col gap-3 rounded-[28px] border border-line bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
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

        <Tabs
          value={tab}
          onValueChange={(value) => setTab(value as "month" | "cards" | "dashboard")}
          className="gap-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList className="h-12 w-full rounded-full border border-line bg-white p-1 sm:w-fit">
            <TabsTrigger
              value="month"
              className="h-full flex-1 rounded-full px-3 text-sm data-active:bg-forest data-active:text-white sm:flex-none sm:px-5 sm:text-[15px]"
            >
              <Calendar className="hidden size-4 sm:block" aria-hidden />
              Mês
            </TabsTrigger>
            <TabsTrigger
              value="dashboard"
              className="h-full flex-1 rounded-full px-3 text-sm data-active:bg-forest data-active:text-white sm:flex-none sm:px-5 sm:text-[15px]"
            >
              <LayoutDashboard className="hidden size-4 sm:block" aria-hidden />
              Gastos
            </TabsTrigger>
            <TabsTrigger
              value="cards"
              className="h-full flex-1 rounded-full px-3 text-sm data-active:bg-forest data-active:text-white sm:flex-none sm:px-5 sm:text-[15px]"
            >
              <CreditCard className="hidden size-4 sm:block" aria-hidden />
              Cartões
            </TabsTrigger>
          </TabsList>
          <AccountMenu email={email} status={status} />
          </div>

          <TabsContent value="month" className="flex flex-col gap-6 text-base">
        <section>
          <p className="text-[13px] font-semibold tracking-[0.16em] text-leaf">VISÃO DO MÊS</p>
          <h1 className="mt-3 max-w-[18em] text-[2.35rem] font-semibold leading-[1.12] tracking-[-0.03em] sm:text-[3.15rem]">
            Quanto sobra depois do que já está combinado.
          </h1>
        </section>

        <EntryCard
          title="Minhas rendas"
          totalLabel="Total previsto"
          total={summary.income}
          empty="Nenhuma renda neste mês. Adicione o que você espera receber."
          addLabel="Adicionar renda"
          dayLabel="Recebo"
          icon={<CircleDollarSign className="size-5" aria-hidden />}
          entries={plan.incomes}
          maxDay={maxDay}
          onAdd={() => setDialog("income")}
          onChange={(id, patch) => updateEntry("incomes", id, patch)}
          onDelete={(id) => removeEntry("incomes", id)}
        />

        <SummaryCards
          summary={summary}
          count={plan.expenses.length}
          onReserve={(reserve) => commit({ ...plan, reserve })}
        />

        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,0.9fr)]">
          <EntryCard
            title="Gastos fixos"
            totalLabel="Já combinado"
            total={summary.fixed}
            empty="Nada combinado ainda. Aluguel, internet, escola — o que sai todo mês."
            addLabel="Adicionar gasto"
            dayLabel="Vence"
            icon={<Receipt className="size-5" aria-hidden />}
            entries={plan.expenses}
            cards={ledger.cards}
            maxDay={maxDay}
            onAdd={() => setDialog("expense")}
            onChange={(id, patch) => updateEntry("expenses", id, patch)}
            onDelete={(id) => removeEntry("expenses", id)}
          />
          <Reading
            year={cursor.year}
            month={cursor.month}
            plan={plan}
            summary={summary}
            flow={flow}
            bills={bills}
            owed={owed.reduce((sum, debt) => sum + debt.total, 0)}
          />
        </div>

        <Timeline flow={flow} summary={summary} />
          </TabsContent>

          <TabsContent value="dashboard" className="text-base">
            <DashboardView ledger={ledger} year={cursor.year} month={cursor.month} today={today} />
          </TabsContent>

          <TabsContent value="cards" className="text-base">
            <CardsView ledger={ledger} today={today} onUpdate={updateLedger} />
          </TabsContent>
        </Tabs>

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
            addEntry(dialog === "income" ? "incomes" : "expenses", entry);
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
              className="h-10 max-w-[14rem] rounded-full border-line bg-white px-4 text-ink hover:bg-white"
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
            className="h-11 rounded-full border-line bg-white px-4 text-base font-medium text-ink shadow-sm hover:bg-white"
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
            className="rounded-xl px-2 py-2 text-left text-sm font-medium text-clay hover:bg-[#f8ece8]"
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

function EntryCard({
  title,
  totalLabel,
  total,
  empty,
  addLabel,
  dayLabel,
  icon,
  entries,
  cards = [],
  maxDay,
  onAdd,
  onChange,
  onDelete,
}: {
  title: string;
  totalLabel: string;
  total: number;
  empty: string;
  addLabel: string;
  dayLabel: string;
  icon: ReactNode;
  entries: Entry[];
  cards?: Card[];
  maxDay: number;
  onAdd: () => void;
  onChange: (id: string, patch: Partial<Entry>) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <section className="rounded-[28px] border border-line bg-white p-4 shadow-[0_10px_40px_rgba(23,48,40,0.04)] sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-full bg-mint text-forest">{icon}</div>
          <div>
            <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
            <p className="text-sm text-mist">
              {totalLabel}: <strong className="font-semibold text-ink">{formatMoney(total)}</strong>
            </p>
          </div>
        </div>
        <Button type="button" className="h-10 rounded-full px-4" onClick={onAdd}>
          <Plus aria-hidden />
          {addLabel}
        </Button>
      </div>
      {entries.length === 0 ? (
        <p className="mt-5 border-t border-line px-1 py-5 text-sm text-mist">{empty}</p>
      ) : (
        <ul className="mt-4 divide-y divide-line border-t border-line">
          {entries.map((entry) => (
            <li
              key={entry.id}
              className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <InlineName
                value={entry.name}
                onCommit={(name) => onChange(entry.id, { name })}
              />
              <div className="flex flex-wrap items-center justify-end gap-3 sm:flex-nowrap sm:gap-4">
                {cards.length > 0 ? (
                  <PaySelect
                    cards={cards}
                    value={entry.cardId}
                    onChange={(cardId) => onChange(entry.id, { cardId })}
                  />
                ) : null}
                {cards.some((card) => card.id === entry.cardId) ? (
                  <span className="text-right text-[13px] leading-tight text-mist">
                    Na fatura
                    <br />
                    dia {cards.find((card) => card.id === entry.cardId)?.dueDay}
                  </span>
                ) : (
                  <DayInput
                    label={dayLabel}
                    day={entry.day}
                    max={maxDay}
                    onChange={(day) => onChange(entry.id, { day })}
                  />
                )}
                <InlineAmount
                  value={entry.amount}
                  onCommit={(amount) => onChange(entry.id, { amount })}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Excluir ${entry.name}`}
                  className="size-11 text-mist hover:bg-transparent hover:text-clay"
                  onClick={() => onDelete(entry.id)}
                >
                  <Trash2 />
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
      <SelectTrigger aria-label="Pago com" className="h-10 max-w-32 min-w-0 rounded-2xl border-[#e4ece7] bg-[#f6f8f6] sm:max-w-none sm:min-w-36">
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

function SummaryCards({
  summary,
  count,
  onReserve,
}: {
  summary: Summary;
  count: number;
  onReserve: (reserve: number) => void;
}) {
  const short = summary.free < 0;
  return (
    <div className="grid gap-4 md:grid-cols-3">
      <article
        className={cn(
          "rounded-[28px] p-6 text-white shadow-[0_10px_40px_rgba(23,48,40,0.06)]",
          short ? "bg-clay" : "bg-forest",
        )}
      >
        <p className="text-sm text-white/80">Livre para o próximo mês</p>
        <p className="mt-8 text-[2.4rem] leading-none font-semibold tracking-tight tabular-nums sm:text-[2.7rem]">
          {formatMoney(summary.free)}
        </p>
        <p className="mt-8 flex items-center gap-1.5 text-sm text-white/75">
          {short ? null : <ArrowDownRight className="size-4" aria-hidden />}
          {summary.cards > 0
            ? short
              ? "Passou dos fixos, faturas e reserva"
              : "Já descontando fixos, faturas e reserva"
            : short
              ? "Passou dos fixos e da reserva"
              : "Já descontando fixos e reserva"}
        </p>
      </article>
      <article className="rounded-[28px] border border-line bg-white p-6 shadow-[0_10px_40px_rgba(23,48,40,0.04)]">
        <p className="text-sm text-mist">Gastos fixos</p>
        <p className="mt-8 text-[2.4rem] leading-none font-semibold tracking-tight tabular-nums sm:text-[2.7rem]">
          {formatMoney(summary.fixed)}
        </p>
        <p className="mt-8 flex items-center justify-between gap-3 text-sm">
          <span className="text-mist">{commitmentLabel(count)}</span>
          <span className="font-medium text-amber">{incomeShareLabel(summary)}</span>
        </p>
      </article>
      <article className="rounded-[28px] border border-line bg-white p-6 shadow-[0_10px_40px_rgba(23,48,40,0.04)]">
        <p className="text-sm text-mist">Reserva planejada</p>
        <div className="mt-8">
          <InlineAmount
            value={summary.reserve}
            allowZero
            display="always"
            className="text-[2.4rem] leading-none font-semibold tracking-tight sm:text-[2.7rem]"
            onCommit={onReserve}
          />
        </div>
        <div
          className="mt-8 h-2 overflow-hidden rounded-full bg-[#e7ece8]"
          role="meter"
          aria-label="Reserva em relação à renda"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(summary.reserveShare * 100)}
        >
          <div
            className="h-full rounded-full bg-sand"
            style={{ width: `${summary.reserveShare * 100}%` }}
          />
        </div>
      </article>
    </div>
  );
}

function Reading({
  year,
  month,
  plan,
  summary,
  flow,
  bills,
  owed,
}: {
  year: number;
  month: number;
  plan: MonthPlan;
  summary: Summary;
  flow: Movement;
  bills: Bill[];
  owed: number;
}) {
  const when = monthPhrase(year, month);
  const lines: string[] = [];
  if (!hasContent(plan) && bills.length === 0) {
    lines.push(
      `${when.charAt(0).toUpperCase()}${when.slice(1)} ainda está em branco. Coloque o que entra, o que já está combinado e quanto quer separar.`,
    );
  } else {
    lines.push(
      summary.income > 0
        ? `Em ${when} entram ${formatMoney(summary.income)}.`
        : `Em ${when} ainda não há renda.`,
    );
    if (plan.expenses.length === 0) {
      lines.push("Nenhum gasto fixo combinado.");
    } else if (plan.expenses.length === 1) {
      lines.push(`O compromisso leva ${formatMoney(summary.fixed)}.`);
    } else {
      lines.push(`Os ${plan.expenses.length} compromissos levam ${formatMoney(summary.fixed)}.`);
    }
    if (bills.length === 1) {
      lines.push(
        `A fatura do ${bills[0].card.name} leva ${formatMoney(bills[0].total)} no dia ${bills[0].due.day}.`,
      );
    } else if (bills.length > 1) {
      lines.push(`As ${bills.length} faturas de cartão levam ${formatMoney(summary.cards)}.`);
    }
    if (summary.reserve > 0) {
      lines.push(`A reserva separa ${formatMoney(summary.reserve)} antes de contar o que sobra.`);
    }
    const dip = flow.beats.find((beat) => beat.balance < 0);
    if (dip) {
      lines.push(
        `No dia ${dip.day} o saldo fica negativo: ${dip.name} chega antes da renda e o mês vai a ${formatMoney(dip.balance)}.`,
      );
    }
  }
  if (owed > 0) {
    lines.push(`Fora isso, te devem ${formatMoney(owed)} do que você emprestou no cartão.`);
  }

  return (
    <aside
      className={cn(
        "flex flex-col rounded-[28px] p-6 text-white shadow-[0_10px_40px_rgba(23,48,40,0.06)]",
        summary.free < 0 ? "bg-clay" : "bg-forest",
      )}
    >
      <p className="text-sm text-white/75">Leitura do mês</p>
      <div className="mt-4 space-y-3 text-[15px] leading-relaxed text-white/90">
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
      <p className="mt-auto pt-8 text-3xl font-semibold tracking-tight tabular-nums">
        {formatMoney(summary.free)}
      </p>
      <p className="mt-2 text-sm text-white/70">
        {summary.free < 0 ? "faltam para fechar o mês" : "livres depois do combinado"}
      </p>
    </aside>
  );
}

function Timeline({ flow, summary }: { flow: Movement; summary: Summary }) {
  return (
    <section className="rounded-[28px] border border-line bg-white p-4 shadow-[0_10px_40px_rgba(23,48,40,0.04)] sm:p-5">
      <h2 className="text-lg font-semibold tracking-tight">Quando entra e quando sai</h2>
      <p className="mt-1 text-sm text-mist">
        O saldo segue a ordem dos dias. No mesmo dia, a renda entra antes do gasto. A reserva fica
        de fora dessa conta e só entra no que sobra no fim.
      </p>
      {flow.beats.length === 0 ? (
        <p className="mt-5 text-sm text-mist">
          Quando cada renda e cada gasto tiverem um dia, o mês aparece aqui em ordem.
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-line">
          {flow.beats.map((beat) => (
            <li
              key={beat.id}
              className={cn(
                "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-3",
                beat.balance < 0 && "rounded-2xl bg-[#f8ece8] px-2",
              )}
            >
              <span className="grid size-10 place-items-center rounded-full bg-mint text-sm font-semibold text-forest tabular-nums">
                {beat.day}
              </span>
              <span className="min-w-0">
                <span className="block truncate font-medium">{beat.name}</span>
                <span className="text-sm text-mist">
                  {beat.kind === "income" ? "Entra" : beat.kind === "card" ? "Fatura do cartão" : "Sai"}
                </span>
              </span>
              <span className="text-right">
                <span
                  className={cn(
                    "block font-semibold tabular-nums",
                    beat.kind === "income" ? "text-forest" : "text-ink",
                  )}
                >
                  {beat.kind === "income" ? "+" : "−"} {formatMoney(beat.amount, "auto")}
                </span>
                <span
                  className={cn(
                    "block text-sm tabular-nums",
                    beat.balance < 0 ? "font-medium text-clay" : "text-mist",
                  )}
                >
                  saldo {formatMoney(beat.balance)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {flow.beats.length > 0 ? (
        <p className="mt-3 border-t border-line pt-3 text-sm text-mist">
          Depois da reserva de {formatMoney(summary.reserve)},{" "}
          {summary.free < 0
            ? `faltam ${formatMoney(Math.abs(summary.free))}.`
            : `sobram ${formatMoney(summary.free)}.`}
        </p>
      ) : null}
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
        className="h-10 w-full rounded-xl border border-[#d5e3da] bg-white px-3 text-base font-medium outline-none focus:border-forest sm:max-w-xs"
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
          "h-10 w-28 rounded-xl border border-[#d5e3da] bg-white px-2 text-right font-semibold tabular-nums outline-none focus:border-forest",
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
    <label className="flex items-center gap-2 text-[13px] leading-tight text-mist">
      <span className="text-right">
        {label}
        <br />
        dia
      </span>
      <input
        inputMode="numeric"
        aria-label={`${label} dia`}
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
        className="no-spin h-10 w-12 rounded-2xl border border-[#e4ece7] bg-[#f6f8f6] text-center text-sm font-medium text-ink outline-none focus:border-forest"
      />
    </label>
  );
}

function EntryDialog({
  kind,
  cards,
  maxDay,
  onClose,
  onAdd,
}: {
  kind: "income" | "expense";
  cards: Card[];
  maxDay: number;
  onClose: () => void;
  onAdd: (entry: Entry) => void;
}) {
  const formId = useId();
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [day, setDay] = useState(kind === "income" ? "5" : "10");
  const [cardId, setCardId] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const income = kind === "income";
  const onCard = cards.some((card) => card.id === cardId);

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = parseMoney(amount);
    const dayNumber = Number(day);
    if (!name.trim()) {
      setError("Diz o nome.");
      return;
    }
    if (parsed === null || parsed <= 0) {
      setError("O valor precisa ser maior que zero.");
      return;
    }
    if (!onCard && (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > maxDay)) {
      setError(`O dia fica entre 1 e ${maxDay}.`);
      return;
    }
    onAdd({
      id: crypto.randomUUID(),
      name: name.trim().slice(0, 60),
      amount: parsed,
      day: onCard ? Math.min(maxDay, Math.max(1, dayNumber || 1)) : dayNumber,
      ...(onCard ? { cardId } : {}),
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="rounded-3xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{income ? "Nova renda" : "Novo gasto fixo"}</DialogTitle>
          <DialogDescription>
            {income
              ? "O que você espera receber neste mês, e em que dia."
              : "O que já está combinado para sair neste mês, e em que dia."}
          </DialogDescription>
        </DialogHeader>
        <form id={formId} onSubmit={submit} className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor={`${formId}-name`}>Nome</Label>
            <Input
              id={`${formId}-name`}
              autoFocus
              value={name}
              maxLength={60}
              autoComplete="off"
              placeholder={income ? "Renda principal" : "Aluguel"}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          {cards.length > 0 ? (
            <div className="grid gap-2">
              <Label>Pago com</Label>
              <PaySelect cards={cards} value={cardId} onChange={setCardId} />
              {onCard ? (
                <p className="text-sm text-mist">
                  Entra na fatura do {cards.find((card) => card.id === cardId)?.name}, que vence dia{" "}
                  {cards.find((card) => card.id === cardId)?.dueDay}.
                </p>
              ) : null}
            </div>
          ) : null}
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor={`${formId}-amount`}>Valor</Label>
              <Input
                id={`${formId}-amount`}
                inputMode="decimal"
                value={amount}
                autoComplete="off"
                placeholder="0,00"
                onChange={(event) => setAmount(event.target.value)}
              />
            </div>
            {onCard ? null : (
              <div className="grid gap-2">
                <Label htmlFor={`${formId}-day`}>Dia</Label>
                <Input
                  id={`${formId}-day`}
                  inputMode="numeric"
                  value={day}
                  autoComplete="off"
                  onChange={(event) => setDay(event.target.value.replace(/\D/g, "").slice(0, 2))}
                />
              </div>
            )}
          </div>
          {error ? (
            <p role="alert" className="text-sm text-clay">
              {error}
            </p>
          ) : null}
          <Button type="submit" className="h-10 rounded-full">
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
