import {
  billsDueIn,
  knownPeople,
  type Payable,
  type Purchase,
  type SimpleDate,
} from "@/lib/cards";
import { round2 } from "@/lib/money";
import {
  MONTHS,
  emptyPlan,
  monthKey,
  monthPhrase,
  shiftMonth,
  summarize,
  type Ledger,
} from "@/lib/plan";

export type SpendBucket = {
  id: string;
  label: string;
  amount: number;
  kind: "fixed" | "card" | "reserve" | "lent" | "owe";
};

export type MonthBar = {
  key: string;
  year: number;
  month: number;
  label: string;
  spent: number;
  income: number;
};

export type Activity = {
  id: string;
  day: number;
  title: string;
  detail: string;
  amount: number;
  kind: "fixed" | "purchase" | "bill" | "income" | "payable";
  person: string;
};

export type DashboardFilter =
  | { kind: "all" }
  | { kind: "mine" }
  | { kind: "person"; name: string };

export type DashboardSnapshot = {
  phrase: string;
  filter: DashboardFilter;
  income: number;
  spent: number;
  free: number;
  fixed: number;
  cards: number;
  reserve: number;
  buckets: SpendBucket[];
  history: MonthBar[];
  activities: Activity[];
  people: string[];
};

function cardName(ledger: Ledger, cardId: string): string {
  return ledger.cards.find((card) => card.id === cardId)?.name ?? "Cartão";
}

function samePerson(a: string, b: string): boolean {
  return a.trim().toLocaleLowerCase("pt-BR") === b.trim().toLocaleLowerCase("pt-BR");
}

function inMonth(date: string, year: number, month: number): boolean {
  return date.startsWith(`${year}-${String(month).padStart(2, "0")}`);
}

function purchasesInMonth(purchases: Purchase[], year: number, month: number): Purchase[] {
  return purchases.filter((purchase) => inMonth(purchase.date, year, month));
}

function payablesInMonth(payables: Payable[], year: number, month: number): Payable[] {
  return payables.filter((payable) => inMonth(payable.date, year, month));
}

function matchesFilter(purchase: Purchase, filter: DashboardFilter): boolean {
  if (filter.kind === "all") return true;
  if (filter.kind === "mine") return purchase.person.trim() === "";
  return samePerson(purchase.person, filter.name);
}

function monthSpend(
  ledger: Ledger,
  year: number,
  month: number,
  today: SimpleDate,
  filter: DashboardFilter,
): {
  income: number;
  spent: number;
  fixed: number;
  cards: number;
  reserve: number;
  owe: number;
} {
  const plan = ledger.months[monthKey(year, month)] ?? emptyPlan();
  const payables = ledger.payables ?? [];
  const monthPurchases = purchasesInMonth(ledger.purchases, year, month).filter((purchase) =>
    matchesFilter(purchase, filter),
  );
  const purchaseTotal = round2(monthPurchases.reduce((sum, purchase) => sum + purchase.amount, 0));
  const monthPayables = payablesInMonth(payables, year, month).filter((payable) => {
    if (filter.kind === "all") return !payable.settled;
    if (filter.kind === "mine") return false;
    return !payable.settled && samePerson(payable.person, filter.name);
  });
  const oweTotal = round2(monthPayables.reduce((sum, payable) => sum + payable.amount, 0));

  if (filter.kind === "person") {
    return {
      income: 0,
      spent: round2(purchaseTotal + oweTotal),
      fixed: 0,
      cards: purchaseTotal,
      reserve: 0,
      owe: oweTotal,
    };
  }

  if (filter.kind === "mine") {
    const fixed = round2(plan.expenses.reduce((sum, entry) => sum + entry.amount, 0));
    const reserve = round2(Math.max(0, plan.reserve));
    const income = round2(plan.incomes.reduce((sum, entry) => sum + entry.amount, 0));
    return {
      income,
      spent: round2(fixed + purchaseTotal + reserve),
      fixed,
      cards: purchaseTotal,
      reserve,
      owe: 0,
    };
  }

  const bills = billsDueIn(ledger.cards, ledger.purchases, ledger.months, year, month, today);
  const summary = summarize(plan, bills);
  return {
    income: summary.income,
    spent: round2(summary.fixed + summary.cards + summary.reserve + oweTotal),
    fixed: summary.fixed,
    cards: summary.cards,
    reserve: summary.reserve,
    owe: oweTotal,
  };
}

export function buildDashboard(
  ledger: Ledger,
  year: number,
  month: number,
  today: SimpleDate,
  filter: DashboardFilter = { kind: "all" },
): DashboardSnapshot {
  const plan = ledger.months[monthKey(year, month)] ?? emptyPlan();
  const payables = ledger.payables ?? [];
  const people = knownPeople(ledger.purchases, payables);
  const totals = monthSpend(ledger, year, month, today, filter);
  const monthPurchases = purchasesInMonth(ledger.purchases, year, month).filter((purchase) =>
    matchesFilter(purchase, filter),
  );
  const monthPayables = payablesInMonth(payables, year, month).filter((payable) => {
    if (filter.kind === "mine" || payable.settled) return false;
    if (filter.kind === "person") return samePerson(payable.person, filter.name);
    return true;
  });

  const buckets: SpendBucket[] =
    filter.kind === "person"
      ? (
          [
            {
              id: "lent",
              label: `${filter.name} te deve`,
              amount: totals.cards,
              kind: "lent" as const,
            },
            {
              id: "owe",
              label: `Você deve ${filter.name}`,
              amount: totals.owe,
              kind: "owe" as const,
            },
          ] satisfies SpendBucket[]
        ).filter((bucket) => bucket.amount > 0)
      : (
          [
            { id: "fixed", label: "Gastos fixos", amount: totals.fixed, kind: "fixed" as const },
            {
              id: "cards",
              label: filter.kind === "mine" ? "Meus no cartão" : "Faturas do cartão",
              amount: totals.cards,
              kind: "card" as const,
            },
            { id: "reserve", label: "Reserva", amount: totals.reserve, kind: "reserve" as const },
            ...(filter.kind === "all"
              ? [{ id: "owe", label: "Você deve", amount: totals.owe, kind: "owe" as const }]
              : []),
          ] satisfies SpendBucket[]
        ).filter((bucket) => bucket.amount > 0);

  const history: MonthBar[] = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const point = shiftMonth(year, month, -offset);
    const pointTotals = monthSpend(ledger, point.year, point.month, today, filter);
    history.push({
      key: monthKey(point.year, point.month),
      year: point.year,
      month: point.month,
      label: MONTHS[point.month - 1].slice(0, 3),
      spent: pointTotals.spent,
      income: pointTotals.income,
    });
  }

  const activities: Activity[] = [];

  if (filter.kind === "all" || filter.kind === "mine") {
    for (const entry of plan.incomes) {
      activities.push({
        id: `income-${entry.id}`,
        day: entry.day,
        title: entry.name,
        detail: "Renda",
        amount: entry.amount,
        kind: "income",
        person: "",
      });
    }
    for (const entry of plan.expenses) {
      activities.push({
        id: `expense-${entry.id}`,
        day: entry.day,
        title: entry.name,
        detail: entry.cardId ? `Fixo · ${cardName(ledger, entry.cardId)}` : "Gasto fixo",
        amount: entry.amount,
        kind: "fixed",
        person: "",
      });
    }
  }

  if (filter.kind === "all") {
    const bills = billsDueIn(ledger.cards, ledger.purchases, ledger.months, year, month, today);
    for (const bill of bills) {
      activities.push({
        id: `bill-${bill.key}`,
        day: bill.due.day,
        title: `Fatura ${bill.card.name}`,
        detail: bill.paid ? "Paga" : "A pagar",
        amount: bill.total,
        kind: "bill",
        person: "",
      });
    }
  }

  for (const purchase of monthPurchases) {
    activities.push({
      id: `purchase-${purchase.id}`,
      day: Number(purchase.date.slice(8, 10)),
      title: purchase.description || "Lançamento no cartão",
      detail: purchase.person
        ? `${cardName(ledger, purchase.cardId)} · ${purchase.person}`
        : cardName(ledger, purchase.cardId),
      amount: purchase.amount,
      kind: "purchase",
      person: purchase.person,
    });
  }

  for (const payable of monthPayables) {
    activities.push({
      id: `payable-${payable.id}`,
      day: Number(payable.date.slice(8, 10)),
      title: payable.description || `Deve pra ${payable.person}`,
      detail: `Você deve · ${payable.person}`,
      amount: payable.amount,
      kind: "payable",
      person: payable.person,
    });
  }

  activities.sort((a, b) => b.day - a.day || a.title.localeCompare(b.title, "pt-BR"));

  const free =
    filter.kind === "all"
      ? round2(totals.income - totals.fixed - totals.cards - totals.reserve - totals.owe)
      : filter.kind === "mine"
        ? round2(totals.income - totals.spent)
        : 0;

  return {
    phrase: monthPhrase(year, month),
    filter,
    income: totals.income,
    spent: totals.spent,
    free,
    fixed: totals.fixed,
    cards: totals.cards,
    reserve: totals.reserve,
    buckets,
    history,
    activities,
    people,
  };
}
