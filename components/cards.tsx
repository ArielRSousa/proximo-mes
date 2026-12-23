"use client";

import { useId, useState, type ReactNode } from "react";
import { AlarmClock, CreditCard, HandCoins, Pencil, Plus, Trash2, Zap } from "lucide-react";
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
import {
  CARD_COLORS,
  billMonthFor,
  dateKey,
  daysBetween,
  debts,
  dueLabel,
  iOwe,
  knownPeople,
  nextBill,
  parseDateKey,
  suggestedClosingDay,
  usedLimit,
  type Card,
  type CardColor,
  type Months,
  type Payable,
  type Purchase,
  type SimpleDate,
} from "@/lib/cards";
import { formatEditable, formatMoney, parseMoney, round2 } from "@/lib/money";
import { MONTHS, type Ledger } from "@/lib/plan";

type Update = (updater: (ledger: Ledger) => Ledger) => void;

const INSTALLMENT_CHOICES = [1, 2, 3, 4, 5, 6, 10, 12];

function shortDate(raw: string): string {
  const date = parseDateKey(raw);
  if (!date) return raw;
  return `${date.day} ${MONTHS[date.month - 1].slice(0, 3)}`;
}

function cardById(cards: Card[], id: string): Card | undefined {
  return cards.find((card) => card.id === id);
}

export function CardsView({
  ledger,
  today,
  onUpdate,
  embedded = false,
  personFilter = "all",
  launchOpen = false,
  onLaunchOpenChange,
}: {
  ledger: Ledger;
  today: SimpleDate;
  onUpdate: Update;
  embedded?: boolean;
  personFilter?: string;
  launchOpen?: boolean;
  onLaunchOpenChange?: (open: boolean) => void;
}) {
  const { cards, purchases, payables } = ledger;
  const [editing, setEditing] = useState<Card | "new" | null>(null);
  const [launch, setLaunch] = useState<{ cardId?: string } | null>(null);
  const [launchSeen, setLaunchSeen] = useState(launchOpen);
  if (launchOpen !== launchSeen) {
    setLaunchSeen(launchOpen);
    if (launchOpen) setLaunch((current) => current ?? {});
  }
  const [owing, setOwing] = useState(false);
  const visiblePurchases =
    personFilter === "all"
      ? purchases
      : personFilter === "mine"
        ? purchases.filter((purchase) => !purchase.person)
        : purchases.filter(
            (purchase) => purchase.person.toLocaleLowerCase("pt-BR") === personFilter.toLocaleLowerCase("pt-BR"),
          );
  const owed = debts(visiblePurchases).filter((debt) =>
    personFilter === "all" || personFilter === "mine"
      ? personFilter === "all"
      : debt.person.toLocaleLowerCase("pt-BR") === personFilter.toLocaleLowerCase("pt-BR"),
  );
  const owingGroups = iOwe(payables).filter((group) =>
    personFilter === "all" || personFilter === "mine"
      ? personFilter === "all"
      : group.person.toLocaleLowerCase("pt-BR") === personFilter.toLocaleLowerCase("pt-BR"),
  );
  const people = knownPeople(purchases, payables);

  function setPurchases(change: (list: Purchase[]) => Purchase[]) {
    onUpdate((current) => ({ ...current, purchases: change(current.purchases) }));
  }

  function setCards(change: (list: Card[]) => Card[]) {
    onUpdate((current) => ({ ...current, cards: change(current.cards) }));
  }

  function setPayables(change: (list: Payable[]) => Payable[]) {
    onUpdate((current) => ({ ...current, payables: change(current.payables ?? []) }));
  }

  function settle(ids: string[], settled: boolean) {
    setPurchases((list) =>
      list.map((purchase) => (ids.includes(purchase.id) ? { ...purchase, settled } : purchase)),
    );
  }

  function settlePayables(ids: string[], settled: boolean) {
    setPayables((list) =>
      list.map((payable) => (ids.includes(payable.id) ? { ...payable, settled } : payable)),
    );
  }

  return (
    <div className={cn("flex flex-col gap-4", embedded ? "pb-0" : "gap-6 pb-16 sm:pb-0")}>
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          {embedded ? (
            <>
              <h2 className="text-lg font-semibold tracking-tight">Cartões</h2>
              <p className="mt-1 text-sm text-mist">
                Cada cartão mostra quanto você ainda deve, o vencimento e as compras da fatura.
              </p>
            </>
          ) : (
            <>
              <p className="text-[13px] font-semibold tracking-[0.16em] text-leaf">CARTÕES</p>
              <h1 className="mt-3 max-w-[18em] text-[2.35rem] font-semibold leading-[1.12] tracking-[-0.03em] sm:text-[3.15rem]">
                Cartões, quem te deve e quem você deve.
              </h1>
            </>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-11 rounded-full border-line bg-surface px-4"
            onClick={() => setOwing(true)}
          >
            <Plus aria-hidden />
            Eu devo
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-11 rounded-full border-line bg-surface px-4"
            onClick={() => setEditing("new")}
          >
            <Plus aria-hidden />
            Novo cartão
          </Button>
          {cards.length > 0 ? (
            <Button type="button" className="h-11 rounded-full px-5" onClick={() => setLaunch({})}>
              <Zap aria-hidden />
              Lançar gasto
            </Button>
          ) : null}
        </div>
      </section>

      {cards.length === 0 ? (
        <section className="rounded-[28px] border border-dashed border-line bg-surface p-8 text-center">
          <div className="mx-auto grid size-12 place-items-center rounded-full bg-mint text-forest">
            <CreditCard className="size-5" aria-hidden />
          </div>
          <h2 className="mt-4 text-lg font-semibold">Nenhum cartão ainda</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-mist">
            Cadastre o cartão com o limite e o dia do vencimento. Depois é só lançar cada compra,
            inclusive as que você fez pra outra pessoa.
          </p>
          <Button type="button" className="mt-5 h-11 rounded-full px-5" onClick={() => setEditing("new")}>
            <Plus aria-hidden />
            Cadastrar cartão
          </Button>
        </section>
      ) : (
        <div className={cn("grid gap-4", embedded ? "grid-cols-1" : "md:grid-cols-2 xl:grid-cols-3")}>
          {cards.map((card) => (
            <CardTile
              key={card.id}
              card={card}
              purchases={purchases}
              months={ledger.months}
              today={today}
              onEdit={() => setEditing(card)}
              onLaunch={() => setLaunch({ cardId: card.id })}
              onTogglePaid={(key, paid) =>
                setCards((list) =>
                  list.map((item) =>
                    item.id === card.id
                      ? {
                          ...item,
                          paidBills: paid
                            ? [...item.paidBills.filter((bill) => bill !== key), key]
                            : item.paidBills.filter((bill) => bill !== key),
                        }
                      : item,
                  ),
                )
              }
            />
          ))}
        </div>
      )}

      {owed.length > 0 ? (
        <section className="rounded-[24px] border border-line bg-surface p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <div className="grid size-11 place-items-center rounded-full bg-warn text-amber">
              <HandCoins className="size-5" aria-hidden />
            </div>
            <div>
              <h2 className="text-lg font-semibold tracking-tight">Quem te deve</h2>
              <p className="text-sm text-mist">
                Total emprestado:{" "}
                <strong className="font-semibold text-ink">
                  {formatMoney(round2(owed.reduce((sum, debt) => sum + debt.total, 0)))}
                </strong>
              </p>
            </div>
          </div>
          <ul className="mt-4 grid gap-3 md:grid-cols-2">
            {owed.map((debt) => (
              <li key={debt.person} className="min-w-0 rounded-2xl bg-soft p-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="truncate font-semibold">{debt.person}</p>
                  <p className="font-semibold tabular-nums">{formatMoney(debt.total)}</p>
                </div>
                <ul className="mt-2 space-y-1 text-sm text-mist">
                  {debt.items.map((item) => (
                    <li key={item.id} className="flex justify-between gap-3">
                      <span className="min-w-0 truncate">
                        {item.description} · {cardById(cards, item.cardId)?.name ?? "cartão removido"} ·{" "}
                        {shortDate(item.date)}
                      </span>
                      <span className="shrink-0 tabular-nums">{formatMoney(item.amount)}</span>
                    </li>
                  ))}
                </ul>
                <Button
                  type="button"
                  variant="outline"
                  className="mt-3 h-10 w-full rounded-full border-line bg-surface"
                  onClick={() => settle(debt.items.map((item) => item.id), true)}
                >
                  {debt.person} me pagou
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="rounded-[24px] border border-line bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="grid size-11 place-items-center rounded-full bg-danger-soft text-clay">
              <HandCoins className="size-5" aria-hidden />
            </div>
            <div>
              <h2 className="text-lg font-semibold tracking-tight">Quem você deve</h2>
              <p className="text-sm text-mist">
                {owingGroups.length === 0
                  ? "Empréstimos, boletos de amigo, o que ainda falta pagar."
                  : (
                    <>
                      Total em aberto:{" "}
                      <strong className="font-semibold text-ink">
                        {formatMoney(round2(owingGroups.reduce((sum, group) => sum + group.total, 0)))}
                      </strong>
                    </>
                  )}
              </p>
            </div>
          </div>
          <Button
            type="button"
            className="h-10 rounded-full px-4"
            onClick={() => setOwing(true)}
          >
            <Plus aria-hidden />
            Adicionar
          </Button>
        </div>
        {owingGroups.length === 0 ? (
          <p className="mt-4 border-t border-line pt-4 text-sm text-mist">
            Nada em aberto. Quando pegar emprestado, anota aqui pra não esquecer.
          </p>
        ) : (
          <ul className="mt-4 grid gap-3 md:grid-cols-2">
            {owingGroups.map((group) => (
              <li key={group.person} className="min-w-0 rounded-2xl bg-soft p-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="truncate font-semibold">{group.person}</p>
                  <p className="font-semibold tabular-nums text-clay">{formatMoney(group.total)}</p>
                </div>
                <ul className="mt-2 space-y-1 text-sm text-mist">
                  {group.items.map((item) => (
                    <li key={item.id} className="flex justify-between gap-3">
                      <span className="min-w-0 truncate">
                        {item.description || "Sem descrição"} · {shortDate(item.date)}
                      </span>
                      <span className="shrink-0 tabular-nums">{formatMoney(item.amount)}</span>
                    </li>
                  ))}
                </ul>
                <Button
                  type="button"
                  variant="outline"
                  className="mt-3 h-10 w-full rounded-full border-line bg-surface"
                  onClick={() => settlePayables(group.items.map((item) => item.id), true)}
                >
                  Já paguei {group.person}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {cards.length > 0 ? (
        <PurchaseList
          cards={cards}
          purchases={visiblePurchases}
          onDelete={(id) => setPurchases((list) => list.filter((purchase) => purchase.id !== id))}
          onSettle={(id, settled) => settle([id], settled)}
        />
      ) : null}

      {cards.length > 0 && !embedded ? (
        <Button
          type="button"
          aria-label="Lançar gasto"
          className="fixed right-4 bottom-5 z-40 size-14 rounded-full shadow-lg sm:hidden"
          onClick={() => setLaunch({})}
        >
          <Zap className="size-6" aria-hidden />
        </Button>
      ) : null}

      {editing ? (
        <CardDialog
          card={editing === "new" ? null : editing}
          purchaseCount={
            editing === "new" ? 0 : purchases.filter((purchase) => purchase.cardId === editing.id).length
          }
          onClose={() => setEditing(null)}
          onSave={(card) => {
            setCards((list) =>
              list.some((item) => item.id === card.id)
                ? list.map((item) => (item.id === card.id ? card : item))
                : [...list, card],
            );
            setEditing(null);
          }}
          onDelete={(id) => {
            onUpdate((current) => ({
              ...current,
              months: Object.fromEntries(
                Object.entries(current.months).map(([key, plan]) => [
                  key,
                  {
                    ...plan,
                    expenses: plan.expenses.map((entry) =>
                      entry.cardId === id ? { ...entry, cardId: undefined } : entry,
                    ),
                  },
                ]),
              ),
              cards: current.cards.filter((card) => card.id !== id),
              purchases: current.purchases.filter((purchase) => purchase.cardId !== id),
            }));
            setEditing(null);
          }}
        />
      ) : null}

      {owing ? (
        <PayableDialog
          people={people}
          today={today}
          onClose={() => setOwing(false)}
          onSave={(payable) => {
            setPayables((list) => [payable, ...list]);
            setOwing(false);
          }}
        />
      ) : null}

      {launch ? (
        <LaunchDialog
          cards={cards}
          people={people}
          today={today}
          initialCardId={launch.cardId ?? cards[0]?.id}
          onClose={() => {
            setLaunch(null);
            onLaunchOpenChange?.(false);
          }}
          onLaunch={(purchase) => setPurchases((list) => [...list, purchase])}
        />
      ) : null}
    </div>
  );
}

function CardTile({
  card,
  purchases,
  months,
  today,
  onEdit,
  onLaunch,
  onTogglePaid,
}: {
  card: Card;
  purchases: Purchase[];
  months: Months;
  today: SimpleDate;
  onEdit: () => void;
  onLaunch: () => void;
  onTogglePaid: (billKey: string, paid: boolean) => void;
}) {
  const color = CARD_COLORS[card.color];
  const used = usedLimit(card, purchases, months, today);
  const available = round2(card.limit - used);
  const share = card.limit > 0 ? Math.min(1, used / card.limit) : used > 0 ? 1 : 0;
  const bill = nextBill(card, purchases, months, today);
  const days = daysBetween(today, bill.due);
  const urgent = bill.total > 0 && days <= 3;
  const landing = billMonthFor(card, today);

  return (
    <article className="flex flex-col overflow-hidden rounded-[28px] border border-line bg-surface shadow-sm">
      <div className="flex items-start justify-between gap-3 p-5 text-white" style={{ background: color.bg }}>
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold">{card.name}</p>
          <p className="text-sm text-white/75">
            Fecha dia {card.closingDay} · vence dia {card.dueDay}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Editar ${card.name}`}
          className="size-11 shrink-0 text-white hover:bg-white/15 hover:text-white"
          onClick={onEdit}
        >
          <Pencil />
        </Button>
      </div>

      <div className="flex flex-1 flex-col gap-4 p-5">
        <div>
          <p className="text-sm text-mist">Você deve neste cartão</p>
          <p className="mt-1 text-[2rem] leading-none font-semibold tracking-tight tabular-nums">
            {formatMoney(used)}
          </p>
          <p className="mt-1 text-sm text-mist">
            Disponível {formatMoney(available)}
          </p>
          <div
            className="mt-3 h-2 overflow-hidden rounded-full bg-line"
            role="meter"
            aria-label={`Limite usado do ${card.name}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(share * 100)}
          >
            <div className="h-full rounded-full" style={{ width: `${share * 100}%`, background: color.bg }} />
          </div>
          <p className="mt-2 flex justify-between text-sm text-mist">
            <span>Usado {formatMoney(used)}</span>
            <span>Limite {formatMoney(card.limit)}</span>
          </p>
        </div>

        <div className={cn("rounded-2xl p-4", urgent ? "bg-warn" : "bg-soft")}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm text-mist">Próxima fatura de {MONTHS[bill.month - 1]}</p>
              <p className="mt-1 text-xl font-semibold tabular-nums">{formatMoney(bill.total)}</p>
            </div>
            <p
              className={cn(
                "flex items-center gap-1 text-sm font-medium",
                urgent ? "text-amber" : "text-mist",
              )}
            >
              {urgent ? <AlarmClock className="size-4" aria-hidden /> : null}
              {dueLabel(today, bill.due)}
            </p>
          </div>
          <p className="mt-1 text-sm text-mist">
            Dia {bill.due.day} de {MONTHS[bill.due.month - 1]}
            {bill.items.length > 0
              ? ` · ${bill.items.length} ${bill.items.length === 1 ? "lançamento" : "lançamentos"}`
              : ""}
          </p>
          {bill.fixedTotal > 0 ? (
            <p className="mt-1 text-sm text-mist">
              Inclui {formatMoney(bill.fixedTotal)} de gastos fixos:{" "}
              {bill.items
                .filter((item) => item.fixed)
                .map((item) => item.purchase.description)
                .join(", ")}
              .
            </p>
          ) : null}
          {bill.total > 0 ? (
            <Button
              type="button"
              variant="outline"
              className="mt-3 h-10 w-full rounded-full border-line bg-surface"
              onClick={() => onTogglePaid(bill.key, true)}
            >
              Já paguei essa fatura
            </Button>
          ) : null}
        </div>

        <p className="text-sm text-mist">
          Compras de hoje caem na fatura de {MONTHS[landing.month - 1]}.
          {card.paidBills.length > 0 ? (
            <>
              {" "}
              <button
                type="button"
                className="underline underline-offset-2 hover:text-ink"
                onClick={() => onTogglePaid(card.paidBills[card.paidBills.length - 1], false)}
              >
                Desfazer último pagamento
              </button>
            </>
          ) : null}
        </p>

        <Button type="button" className="mt-auto h-11 rounded-full" onClick={onLaunch}>
          <Zap aria-hidden />
          Lançar no {card.name}
        </Button>
      </div>
    </article>
  );
}

function PurchaseList({
  cards,
  purchases,
  onDelete,
  onSettle,
}: {
  cards: Card[];
  purchases: Purchase[];
  onDelete: (id: string) => void;
  onSettle: (id: string, settled: boolean) => void;
}) {
  const [filter, setFilter] = useState<string>("all");
  const [confirming, setConfirming] = useState<string | null>(null);

  const shown = purchases
    .filter((purchase) =>
      filter === "all" ? true : filter === "lent" ? purchase.person !== "" : purchase.cardId === filter,
    )
    .sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1));

  const chips = [
    { id: "all", label: "Todos" },
    { id: "lent", label: "Emprestados" },
    ...cards.map((card) => ({ id: card.id, label: card.name })),
  ];
  const total = round2(shown.reduce((sum, purchase) => sum + purchase.amount, 0));

  return (
    <section className="rounded-[28px] border border-line bg-surface p-4 shadow-sm sm:p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold tracking-tight">Lançamentos</h2>
        <p className="text-lg font-semibold tabular-nums">{formatMoney(total)}</p>
      </div>
      <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1">
        {chips.map((chip) => (
          <button
            key={chip.id}
            type="button"
            onClick={() => setFilter(chip.id)}
            className={cn(
              "h-9 shrink-0 rounded-full border px-4 text-sm font-medium",
              filter === chip.id
                ? "border-forest bg-forest text-white"
                : "border-line bg-surface text-ink hover:bg-mint",
            )}
          >
            {chip.label}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className="mt-4 border-t border-line py-5 text-sm text-mist">
          {purchases.length === 0
            ? "Nenhum lançamento ainda. Use “Lançar gasto” a cada compra no cartão."
            : "Nada nesse filtro."}
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-line border-t border-line">
          {shown.map((purchase) => {
            const card = cardById(cards, purchase.cardId);
            const lent = purchase.person !== "";
            return (
              <li
                key={purchase.id}
                className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-3 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto]"
              >
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ background: card ? CARD_COLORS[card.color].bg : "#9aa8a1" }}
                  aria-hidden
                />
                <div className="min-w-0">
                  <p className="truncate font-medium">{purchase.description}</p>
                  <p className="flex flex-wrap items-center gap-x-2 text-sm text-mist">
                    <span>{shortDate(purchase.date)}</span>
                    <span>· {card?.name ?? "cartão removido"}</span>
                    {purchase.installments > 1 ? (
                      <span>
                        · {purchase.installments}x de{" "}
                        {formatMoney(Math.floor((purchase.amount * 100) / purchase.installments) / 100)}
                      </span>
                    ) : null}
                    {lent ? (
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-xs font-medium",
                          purchase.settled ? "bg-mint text-forest" : "bg-warn text-amber",
                        )}
                      >
                        {purchase.settled ? `${purchase.person} pagou` : `${purchase.person} deve`}
                      </span>
                    ) : null}
                  </p>
                </div>
                <p className="font-semibold tabular-nums">{formatMoney(purchase.amount)}</p>
                {confirming === purchase.id ? (
                  <div className="col-span-2 col-start-2 flex justify-end gap-1 sm:col-span-1 sm:col-start-auto">
                    <Button
                      type="button"
                      size="sm"
                      className="h-9 rounded-full bg-clay px-3 text-white hover:bg-clay/90"
                      onClick={() => {
                        onDelete(purchase.id);
                        setConfirming(null);
                      }}
                    >
                      Excluir
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-9 rounded-full px-3"
                      onClick={() => setConfirming(null)}
                    >
                      Não
                    </Button>
                  </div>
                ) : (
                  <div className="col-span-2 col-start-2 -my-1 flex items-center justify-end gap-1 sm:col-span-1 sm:col-start-auto sm:my-0">
                    {lent ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-9 rounded-full border-line px-3"
                        onClick={() => onSettle(purchase.id, !purchase.settled)}
                      >
                        {purchase.settled ? "Desfazer" : "Recebi"}
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Excluir ${purchase.description}`}
                      className="size-11 text-mist hover:bg-transparent hover:text-clay"
                      onClick={() => setConfirming(purchase.id)}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function PayableDialog({
  people,
  today,
  onClose,
  onSave,
}: {
  people: string[];
  today: SimpleDate;
  onClose: () => void;
  onSave: (payable: Payable) => void;
}) {
  const formId = useId();
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [person, setPerson] = useState("");
  const [typingPerson, setTypingPerson] = useState(false);
  const [date, setDate] = useState(dateKey(today));
  const [error, setError] = useState<string | null>(null);
  const parsed = parseMoney(amount);
  const parsedDate = parseDateKey(date);

  function submit(event: { preventDefault: () => void }) {
    event.preventDefault();
    const who = person.trim().slice(0, 40);
    if (!who) {
      setError("Diz pra quem você deve.");
      return;
    }
    if (parsed === null || parsed <= 0) {
      setError("Coloca o valor.");
      return;
    }
    if (!parsedDate) {
      setError("A data não ficou certa.");
      return;
    }
    onSave({
      id: crypto.randomUUID(),
      person: who,
      description: description.trim().slice(0, 60),
      amount: parsed,
      date: dateKey(parsedDate),
      settled: false,
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="rounded-3xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Quem você deve</DialogTitle>
          <DialogDescription>Anota o valor e a pessoa. Quando pagar, marca na lista.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor={`${formId}-amount`}>Valor</Label>
            <div className="flex items-center rounded-2xl border border-input px-4 focus-within:border-forest">
              <span className="text-lg font-semibold text-mist">R$</span>
              <input
                id={`${formId}-amount`}
                autoFocus
                inputMode="decimal"
                value={amount}
                placeholder="0,00"
                className="h-12 w-full bg-transparent pl-2 text-lg font-semibold outline-none"
                onChange={(event) => setAmount(event.target.value)}
              />
            </div>
          </div>
          <div className="grid gap-2">
            <Label>Pra quem</Label>
            <div className="flex flex-wrap gap-2">
              {people.map((name) => (
                <Chip
                  key={name}
                  active={!typingPerson && person === name}
                  onClick={() => {
                    setTypingPerson(false);
                    setPerson(name);
                  }}
                >
                  {name}
                </Chip>
              ))}
              <Chip
                active={typingPerson || (person !== "" && !people.includes(person))}
                onClick={() => {
                  setTypingPerson(true);
                  setPerson("");
                }}
              >
                Outra pessoa
              </Chip>
            </div>
            {typingPerson || (person !== "" && !people.includes(person)) ? (
              <Input
                value={person}
                placeholder="Nome"
                className="h-11 rounded-xl"
                maxLength={40}
                onChange={(event) => setPerson(event.target.value)}
              />
            ) : null}
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${formId}-desc`}>Sobre o quê (opcional)</Label>
            <Input
              id={`${formId}-desc`}
              value={description}
              placeholder="Empréstimo, jantar, boleto..."
              className="h-11 rounded-xl"
              maxLength={60}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${formId}-date`}>Data</Label>
            <Input
              id={`${formId}-date`}
              type="date"
              value={date}
              className="h-11 rounded-xl"
              onChange={(event) => setDate(event.target.value)}
            />
          </div>
          {error ? (
            <p role="alert" className="text-sm text-clay">
              {error}
            </p>
          ) : null}
          <Button type="submit" className="h-12 rounded-full text-base">
            Salvar dívida
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function LaunchDialog({
  cards,
  people,
  today,
  initialCardId,
  onClose,
  onLaunch,
}: {
  cards: Card[];
  people: string[];
  today: SimpleDate;
  initialCardId?: string;
  onClose: () => void;
  onLaunch: (purchase: Purchase) => void;
}) {
  const formId = useId();
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [cardId, setCardId] = useState(initialCardId ?? "");
  const [person, setPerson] = useState("");
  const [typingPerson, setTypingPerson] = useState(false);
  const [installments, setInstallments] = useState(1);
  const [date, setDate] = useState(dateKey(today));
  const [error, setError] = useState<string | null>(null);
  const [launched, setLaunched] = useState<string | null>(null);

  const parsed = parseMoney(amount);
  const card = cardById(cards, cardId);
  const parsedDate = parseDateKey(date);
  const landing = card && parsedDate ? billMonthFor(card, parsedDate) : null;

  function submit(event: { preventDefault: () => void }, keepOpen: boolean) {
    event.preventDefault();
    if (parsed === null || parsed <= 0) {
      setError("Coloca o valor da compra.");
      return;
    }
    if (!card) {
      setError("Escolhe o cartão.");
      return;
    }
    if (!parsedDate) {
      setError("A data não ficou certa.");
      return;
    }
    const who = person.trim().slice(0, 40);
    const label = description.trim().slice(0, 60) || (who ? `Emprestado pra ${who}` : "Compra");
    onLaunch({
      id: crypto.randomUUID(),
      cardId: card.id,
      description: label,
      amount: parsed,
      installments,
      date: dateKey(parsedDate),
      person: who,
      settled: false,
    });
    if (!keepOpen) {
      onClose();
      return;
    }
    setLaunched(`${label} · ${formatMoney(parsed)} lançado no ${card.name}.`);
    setAmount("");
    setDescription("");
    setInstallments(1);
    setError(null);
    document.getElementById(`${formId}-amount`)?.focus();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-3xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Lançar gasto no cartão</DialogTitle>
          <DialogDescription>Valor e cartão já bastam. O resto é opcional.</DialogDescription>
        </DialogHeader>
        <form id={formId} onSubmit={(event) => submit(event, false)} className="grid gap-5">
          <div className="grid gap-2">
            <Label htmlFor={`${formId}-amount`}>Valor</Label>
            <div className="flex items-center rounded-2xl border border-input px-4 focus-within:border-forest">
              <span className="text-lg font-semibold text-mist">R$</span>
              <input
                id={`${formId}-amount`}
                autoFocus
                inputMode="decimal"
                autoComplete="off"
                placeholder="0,00"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                className="h-14 w-full bg-transparent px-2 text-2xl font-semibold tabular-nums outline-none"
              />
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor={`${formId}-description`}>O que foi</Label>
            <Input
              className="h-11 rounded-xl text-base"
              id={`${formId}-description`}
              value={description}
              maxLength={60}
              autoComplete="off"
              placeholder="Mercado, iFood, passagem…"
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>

          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">Cartão</legend>
            <div className="flex flex-wrap gap-2">
              {cards.map((item) => (
                <Chip
                  key={item.id}
                  active={item.id === cardId}
                  onClick={() => setCardId(item.id)}
                  dot={CARD_COLORS[item.color].bg}
                >
                  {item.name}
                </Chip>
              ))}
            </div>
          </fieldset>

          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">Pra quem</legend>
            <div className="flex flex-wrap gap-2">
              <Chip
                active={!typingPerson && person === ""}
                onClick={() => {
                  setPerson("");
                  setTypingPerson(false);
                }}
              >
                Pra mim
              </Chip>
              {people.map((name) => (
                <Chip
                  key={name}
                  active={!typingPerson && person === name}
                  onClick={() => {
                    setPerson(name);
                    setTypingPerson(false);
                  }}
                >
                  {name}
                </Chip>
              ))}
              <Chip
                active={typingPerson}
                onClick={() => {
                  setPerson("");
                  setTypingPerson(true);
                }}
              >
                <Plus className="size-3.5" aria-hidden />
                Outra pessoa
              </Chip>
            </div>
            {typingPerson ? (
              <Input
                className="h-11 rounded-xl text-base"
                autoFocus
                aria-label="Nome de quem pegou emprestado"
                value={person}
                maxLength={40}
                autoComplete="off"
                placeholder="Nome de quem pegou emprestado"
                onChange={(event) => setPerson(event.target.value)}
              />
            ) : null}
          </fieldset>

          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">Parcelas</legend>
            <div className="flex flex-wrap gap-2">
              {INSTALLMENT_CHOICES.map((count) => (
                <Chip key={count} active={installments === count} onClick={() => setInstallments(count)}>
                  {count === 1 ? "À vista" : `${count}x`}
                </Chip>
              ))}
            </div>
            {installments > 1 && parsed ? (
              <p className="text-sm text-mist">
                {installments}x de {formatMoney(Math.floor((parsed * 100) / installments) / 100)}
              </p>
            ) : null}
          </fieldset>

          <div className="grid gap-2">
            <Label htmlFor={`${formId}-date`}>Data da compra</Label>
            <Input
              className="h-11 rounded-xl text-base"
              id={`${formId}-date`}
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
            {landing ? (
              <p className="text-sm text-mist">
                Cai na fatura de {MONTHS[landing.month - 1]}
                {installments > 1 ? " (primeira parcela)" : ""}.
              </p>
            ) : null}
          </div>

          {error ? (
            <p role="alert" className="text-sm text-clay">
              {error}
            </p>
          ) : null}
          {launched && !error ? (
            <p role="status" className="text-sm text-forest">
              {launched}
            </p>
          ) : null}

          <div className="grid gap-2 sm:grid-cols-2">
            <Button
              type="button"
              variant="outline"
              className="h-11 rounded-full"
              onClick={(event) => submit(event, true)}
            >
              Lançar e fazer outro
            </Button>
            <Button type="submit" className="h-11 rounded-full">
              Lançar
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CardDialog({
  card,
  purchaseCount,
  onClose,
  onSave,
  onDelete,
}: {
  card: Card | null;
  purchaseCount: number;
  onClose: () => void;
  onSave: (card: Card) => void;
  onDelete: (id: string) => void;
}) {
  const formId = useId();
  const [name, setName] = useState(card?.name ?? "");
  const [limit, setLimit] = useState(card ? formatEditable(card.limit) : "");
  const [dueDay, setDueDay] = useState(card ? String(card.dueDay) : "10");
  const [closingDay, setClosingDay] = useState(card ? String(card.closingDay) : "3");
  const [closingTouched, setClosingTouched] = useState(Boolean(card));
  const [color, setColor] = useState<CardColor>(card?.color ?? "roxo");
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  function submit(event: { preventDefault: () => void }) {
    event.preventDefault();
    const parsedLimit = parseMoney(limit);
    const due = Number(dueDay);
    const closing = Number(closingDay);
    if (!name.trim()) {
      setError("Dá um nome pro cartão.");
      return;
    }
    if (parsedLimit === null || parsedLimit <= 0) {
      setError("O limite precisa ser maior que zero.");
      return;
    }
    if (!Number.isInteger(due) || due < 1 || due > 31) {
      setError("O vencimento fica entre 1 e 31.");
      return;
    }
    if (!Number.isInteger(closing) || closing < 1 || closing > 31 || closing === due) {
      setError("O fechamento fica entre 1 e 31 e não pode ser o mesmo dia do vencimento.");
      return;
    }
    onSave({
      id: card?.id ?? crypto.randomUUID(),
      name: name.trim().slice(0, 30),
      limit: parsedLimit,
      dueDay: due,
      closingDay: closing,
      color,
      paidBills: card?.paidBills ?? [],
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-3xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{card ? `Editar ${card.name}` : "Novo cartão"}</DialogTitle>
          <DialogDescription>
            O fechamento decide em qual fatura cada compra cai. No app do banco ele aparece como
            “melhor dia de compra”.
          </DialogDescription>
        </DialogHeader>
        <form id={formId} onSubmit={submit} className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor={`${formId}-name`}>Nome</Label>
            <Input
              className="h-11 rounded-xl text-base"
              id={`${formId}-name`}
              autoFocus={!card}
              value={name}
              maxLength={30}
              autoComplete="off"
              placeholder="Nubank"
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${formId}-limit`}>Limite</Label>
            <Input
              className="h-11 rounded-xl text-base"
              id={`${formId}-limit`}
              inputMode="decimal"
              value={limit}
              autoComplete="off"
              placeholder="2.000,00"
              onChange={(event) => setLimit(event.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor={`${formId}-due`}>Vence dia</Label>
              <Input
                className="h-11 rounded-xl text-base"
                id={`${formId}-due`}
                inputMode="numeric"
                value={dueDay}
                autoComplete="off"
                onChange={(event) => {
                  const value = event.target.value.replace(/\D/g, "").slice(0, 2);
                  setDueDay(value);
                  const due = Number(value);
                  if (!closingTouched && due >= 1 && due <= 31) {
                    setClosingDay(String(suggestedClosingDay(due)));
                  }
                }}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor={`${formId}-closing`}>Fecha dia</Label>
              <Input
                className="h-11 rounded-xl text-base"
                id={`${formId}-closing`}
                inputMode="numeric"
                value={closingDay}
                autoComplete="off"
                onChange={(event) => {
                  setClosingTouched(true);
                  setClosingDay(event.target.value.replace(/\D/g, "").slice(0, 2));
                }}
              />
            </div>
          </div>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Cor</legend>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(CARD_COLORS) as CardColor[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-label={CARD_COLORS[key].label}
                  aria-pressed={color === key}
                  onClick={() => setColor(key)}
                  className={cn(
                    "size-11 rounded-full ring-offset-2 transition",
                    color === key && "ring-2 ring-ink",
                  )}
                  style={{ background: CARD_COLORS[key].bg }}
                />
              ))}
            </div>
          </fieldset>
          {error ? (
            <p role="alert" className="text-sm text-clay">
              {error}
            </p>
          ) : null}
          <Button type="submit" className="h-11 rounded-full">
            {card ? "Salvar" : "Cadastrar cartão"}
          </Button>
          {card ? (
            confirmDelete ? (
              <div className="rounded-2xl bg-danger-soft p-4 text-sm">
                <p className="text-clay">
                  {purchaseCount > 0
                    ? `Sai o cartão e ${purchaseCount === 1 ? "o lançamento dele" : `os ${purchaseCount} lançamentos dele`}.`
                    : "O cartão sai da lista."}
                </p>
                <div className="mt-3 flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-full"
                    onClick={() => setConfirmDelete(false)}
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="button"
                    className="rounded-full bg-clay text-white hover:bg-clay/90"
                    onClick={() => onDelete(card.id)}
                  >
                    Excluir cartão
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                type="button"
                variant="ghost"
                className="h-10 rounded-full text-clay hover:bg-danger-soft hover:text-clay"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 aria-hidden />
                Excluir cartão
              </Button>
            )
          ) : null}
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Chip({
  active,
  onClick,
  dot,
  children,
}: {
  active: boolean;
  onClick: () => void;
  dot?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition",
        active ? "border-forest bg-forest text-white" : "border-line bg-surface text-ink hover:bg-mint",
      )}
    >
      {dot ? (
        <span
          className={cn("size-2.5 rounded-full", active && "ring-2 ring-white/70")}
          style={{ background: dot }}
          aria-hidden
        />
      ) : null}
      {children}
    </button>
  );
}
