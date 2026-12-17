import { billsDueIn, type Purchase, type SimpleDate } from "@/lib/cards";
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
  kind: "fixed" | "card" | "reserve";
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
  kind: "fixed" | "purchase" | "bill" | "income";
};

export type DashboardSnapshot = {
  phrase: string;
  income: number;
  spent: number;
  free: number;
  fixed: number;
  cards: number;
  reserve: number;
  buckets: SpendBucket[];
  history: MonthBar[];
  activities: Activity[];
};

function cardName(ledger: Ledger, cardId: string): string {
  return ledger.cards.find((card) => card.id === cardId)?.name ?? "Cartão";
}

function monthSpend(
  ledger: Ledger,
  year: number,
  month: number,
  today: SimpleDate,
): { income: number; spent: number; fixed: number; cards: number; reserve: number } {
  const plan = ledger.months[monthKey(year, month)] ?? emptyPlan();
  const bills = billsDueIn(ledger.cards, ledger.purchases, ledger.months, year, month, today);
  const summary = summarize(plan, bills);
  return {
    income: summary.income,
    spent: round2(summary.fixed + summary.cards + summary.reserve),
    fixed: summary.fixed,
    cards: summary.cards,
    reserve: summary.reserve,
  };
}

function purchasesInMonth(purchases: Purchase[], year: number, month: number): Purchase[] {
  const prefix = `${year}-${String(month).padStart(2, "0")}`;
  return purchases.filter((purchase) => purchase.date.startsWith(prefix));
}

export function buildDashboard(
  ledger: Ledger,
  year: number,
  month: number,
  today: SimpleDate,
): DashboardSnapshot {
  const plan = ledger.months[monthKey(year, month)] ?? emptyPlan();
  const bills = billsDueIn(ledger.cards, ledger.purchases, ledger.months, year, month, today);
  const summary = summarize(plan, bills);
  const spent = round2(summary.fixed + summary.cards + summary.reserve);

  const buckets: SpendBucket[] = (
    [
      { id: "fixed", label: "Gastos fixos", amount: summary.fixed, kind: "fixed" },
      { id: "cards", label: "Faturas do cartão", amount: summary.cards, kind: "card" },
      { id: "reserve", label: "Reserva", amount: summary.reserve, kind: "reserve" },
    ] satisfies SpendBucket[]
  ).filter((bucket) => bucket.amount > 0);

  const history: MonthBar[] = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const point = shiftMonth(year, month, -offset);
    const totals = monthSpend(ledger, point.year, point.month, today);
    history.push({
      key: monthKey(point.year, point.month),
      year: point.year,
      month: point.month,
      label: MONTHS[point.month - 1].slice(0, 3),
      spent: totals.spent,
      income: totals.income,
    });
  }

  const activities: Activity[] = [
    ...plan.incomes.map((entry) => ({
      id: `income-${entry.id}`,
      day: entry.day,
      title: entry.name,
      detail: "Renda",
      amount: entry.amount,
      kind: "income" as const,
    })),
    ...plan.expenses.map((entry) => ({
      id: `expense-${entry.id}`,
      day: entry.day,
      title: entry.name,
      detail: entry.cardId ? `Fixo · ${cardName(ledger, entry.cardId)}` : "Gasto fixo",
      amount: entry.amount,
      kind: "fixed" as const,
    })),
    ...bills.map((bill) => ({
      id: `bill-${bill.key}`,
      day: bill.due.day,
      title: `Fatura ${bill.card.name}`,
      detail: bill.paid ? "Paga" : "A pagar",
      amount: bill.total,
      kind: "bill" as const,
    })),
    ...purchasesInMonth(ledger.purchases, year, month).map((purchase) => ({
      id: `purchase-${purchase.id}`,
      day: Number(purchase.date.slice(8, 10)),
      title: purchase.description || "Lançamento no cartão",
      detail: purchase.person
        ? `${cardName(ledger, purchase.cardId)} · ${purchase.person}`
        : cardName(ledger, purchase.cardId),
      amount: purchase.amount,
      kind: "purchase" as const,
    })),
  ].sort((a, b) => b.day - a.day || a.title.localeCompare(b.title, "pt-BR"));

  return {
    phrase: monthPhrase(year, month),
    income: summary.income,
    spent,
    free: summary.free,
    fixed: summary.fixed,
    cards: summary.cards,
    reserve: summary.reserve,
    buckets,
    history,
    activities,
  };
}
