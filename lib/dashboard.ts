import {
  billsDueIn,
  debts,
  iOwe,
  knownPeople,
  nextBill,
  usedLimit,
  type Bill,
  type Payable,
  type Purchase,
  type SimpleDate,
} from "@/lib/cards";
import { round2 } from "@/lib/money";
import {
  MONTHS,
  emptyPlan,
  hasContent,
  monthKey,
  monthPhrase,
  shiftMonth,
  summarize,
  type Ledger,
  type MonthPlan,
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

function billsForMonth(ledger: Ledger, year: number, month: number, today: SimpleDate): Bill[] {
  const due = billsDueIn(ledger.cards, ledger.purchases, ledger.months, year, month, today);
  if (year !== today.year || month !== today.month) return due;
  const upcoming = ledger.cards
    .map((card) => nextBill(card, ledger.purchases, ledger.months, today))
    .filter(
      (bill) =>
        bill.total > 0 && !due.some((monthBill) => monthBill.card.id === bill.card.id && monthBill.key === bill.key),
    );
  return [...due, ...upcoming];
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
  bill: number;
  lent: number;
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
      bill: purchaseTotal,
      lent: purchaseTotal,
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
      spent: round2(fixed + purchaseTotal),
      fixed,
      cards: purchaseTotal,
      bill: purchaseTotal,
      lent: 0,
      reserve,
      owe: 0,
    };
  }

  const bills = billsForMonth(ledger, year, month, today);
  const summary = summarize(plan, bills);
  const personalCards = round2(
    monthPurchases.filter((purchase) => purchase.person.trim() === "").reduce((sum, purchase) => sum + purchase.amount, 0),
  );
  const lent = round2(
    monthPurchases.filter((purchase) => purchase.person.trim() !== "").reduce((sum, purchase) => sum + purchase.amount, 0),
  );
  return {
    income: summary.income,
    spent: round2(summary.fixed + personalCards),
    fixed: summary.fixed,
    cards: personalCards,
    bill: summary.cards,
    lent,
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
            { id: "fixed", label: "Gastos", amount: totals.fixed, kind: "fixed" as const },
            {
              id: "cards",
              label: "Meus no cartão",
              amount: totals.cards,
              kind: "card" as const,
            },
            { id: "reserve", label: "Reserva", amount: totals.reserve, kind: "reserve" as const },
            ...(filter.kind === "all"
              ? [
                  { id: "lent", label: "Emprestado", amount: totals.lent, kind: "lent" as const },
                  { id: "owe", label: "Você deve", amount: totals.owe, kind: "owe" as const },
                ]
              : []),
          ] satisfies SpendBucket[]
        ).filter((bucket) => bucket.amount > 0);

  const history: MonthBar[] = [];
  for (let offset = 11; offset >= 0; offset -= 1) {
    const point = shiftMonth(year, month, -offset);
    const pointTotals = monthSpend(ledger, point.year, point.month, today, filter);
    history.push({
      key: monthKey(point.year, point.month),
      year: point.year,
      month: point.month,
      label: MONTHS[point.month - 1].slice(0, 3),
      spent: round2(pointTotals.spent + (filter.kind === "all" ? pointTotals.lent : 0)),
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
        detail: entry.cardId
          ? `Gasto · ${cardName(ledger, entry.cardId)}`
          : (entry.installments ?? 1) > 1
            ? `Parcela ${entry.installment} de ${entry.installments}`
            : "Gasto",
        amount: entry.amount,
        kind: "fixed",
        person: "",
      });
    }
  }

  if (filter.kind === "all") {
    const bills = billsForMonth(ledger, year, month, today);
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
      ? round2(totals.income - totals.fixed - totals.bill - totals.reserve - totals.owe)
      : filter.kind === "mine"
        ? round2(totals.income - totals.spent - totals.reserve)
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

export type PersonYear = {
  name: string;
  lent: number;
  open: number;
  paid: number;
};

export type OutlookMonth = {
  key: string;
  year: number;
  month: number;
  label: string;
  phrase: string;
  income: number;
  committed: number;
  cards: number;
  free: number;
  carried: boolean;
};

export type BiSnapshot = {
  spentMonth: number;
  incomeMonth: number;
  freeMonth: number;
  cardDebt: number;
  theyOwe: number;
  youOwe: number;
  lentYear: number;
  openLent: number;
  history: MonthBar[];
  outlook: OutlookMonth[];
  freer: { phrase: string; free: number; gain: number } | null;
  people: PersonYear[];
  openPeople: { name: string; amount: number }[];
  owePeople: { name: string; amount: number }[];
  cardDebts: { name: string; amount: number }[];
};

function planOnOrBefore(ledger: Ledger, year: number, month: number): { plan: MonthPlan; carried: boolean } {
  const exact = ledger.months[monthKey(year, month)];
  if (exact && hasContent(exact)) return { plan: exact, carried: false };
  for (let back = 1; back <= 18; back += 1) {
    const point = shiftMonth(year, month, -back);
    const plan = ledger.months[monthKey(point.year, point.month)];
    if (plan && hasContent(plan)) return { plan, carried: true };
  }
  return { plan: exact ?? emptyPlan(), carried: false };
}

function inLastYear(date: string, today: SimpleDate): boolean {
  const start = shiftMonth(today.year, today.month, -11);
  const startKey = `${start.year}-${String(start.month).padStart(2, "0")}-01`;
  const endKey = `${today.year}-${String(today.month).padStart(2, "0")}-31`;
  return date >= startKey && date <= endKey;
}

export function buildBi(ledger: Ledger, year: number, month: number, today: SimpleDate): BiSnapshot {
  const monthSnap = buildDashboard(ledger, year, month, today, { kind: "all" });
  const cardDebts = ledger.cards
    .map((card) => ({
      name: card.name,
      amount: usedLimit(card, ledger.purchases, ledger.months, today),
    }))
    .filter((card) => card.amount > 0)
    .sort((a, b) => b.amount - a.amount);
  const cardDebt = round2(cardDebts.reduce((sum, card) => sum + card.amount, 0));
  const openPeople = debts(ledger.purchases).map((debt) => ({ name: debt.person, amount: debt.total }));
  const theyOwe = round2(openPeople.reduce((sum, person) => sum + person.amount, 0));
  const owePeople = iOwe(ledger.payables ?? []).map((group) => ({ name: group.person, amount: group.total }));
  const youOwe = round2(owePeople.reduce((sum, person) => sum + person.amount, 0));

  const yearPurchases = ledger.purchases.filter(
    (purchase) => purchase.person.trim() !== "" && inLastYear(purchase.date, today),
  );
  const byPerson = new Map<string, PersonYear>();
  for (const purchase of yearPurchases) {
    const key = purchase.person.trim().toLocaleLowerCase("pt-BR");
    const current = byPerson.get(key) ?? { name: purchase.person.trim(), lent: 0, open: 0, paid: 0 };
    current.lent = round2(current.lent + purchase.amount);
    if (purchase.settled) current.paid = round2(current.paid + purchase.amount);
    else current.open = round2(current.open + purchase.amount);
    byPerson.set(key, current);
  }
  const people = [...byPerson.values()].sort((a, b) => b.lent - a.lent);
  const lentYear = round2(people.reduce((sum, person) => sum + person.lent, 0));
  const openLent = round2(people.reduce((sum, person) => sum + person.open, 0));

  const outlook: OutlookMonth[] = [];
  for (let ahead = 0; ahead < 6; ahead += 1) {
    const point = ahead === 0 ? { year, month } : shiftMonth(year, month, ahead);
    const exact = ledger.months[monthKey(point.year, point.month)] ?? emptyPlan();
    const { plan, carried } =
      ahead === 0 ? { plan: exact, carried: false } : planOnOrBefore(ledger, point.year, point.month);
    const income = round2(plan.incomes.reduce((sum, entry) => sum + entry.amount, 0));
    const fixed = round2(plan.expenses.reduce((sum, entry) => sum + entry.amount, 0));
    const reserve = round2(Math.max(0, plan.reserve));
    const cards = round2(
      billsForMonth(ledger, point.year, point.month, today).reduce(
        (sum, bill) => sum + bill.total - bill.fixedTotal,
        0,
      ),
    );
    const owe = round2(
      (ledger.payables ?? [])
        .filter((payable) => !payable.settled && inMonth(payable.date, point.year, point.month))
        .reduce((sum, payable) => sum + payable.amount, 0),
    );
    const committed = round2(fixed + cards + reserve + owe);
    outlook.push({
      key: monthKey(point.year, point.month),
      year: point.year,
      month: point.month,
      label: MONTHS[point.month - 1].slice(0, 3),
      phrase: monthPhrase(point.year, point.month),
      income,
      committed,
      cards,
      free: round2(income - committed),
      carried,
    });
  }

  const currentFree = outlook[0]?.free ?? monthSnap.free;
  const later = outlook.slice(1);
  const better = later
    .filter((item) => item.free > currentFree)
    .sort((a, b) => b.free - a.free)[0];
  const freer = better
    ? { phrase: better.phrase, free: better.free, gain: round2(better.free - currentFree) }
    : null;

  return {
    spentMonth: monthSnap.spent,
    incomeMonth: monthSnap.income,
    freeMonth: monthSnap.free,
    cardDebt,
    theyOwe,
    youOwe,
    lentYear,
    openLent,
    history: monthSnap.history,
    outlook,
    freer,
    people,
    openPeople,
    owePeople,
    cardDebts,
  };
}
