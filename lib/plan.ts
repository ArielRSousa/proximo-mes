import {
  isCard,
  isPayable,
  isPurchase,
  type Bill,
  type Card,
  type Payable,
  type Purchase,
} from "@/lib/cards";
import { round2 } from "@/lib/money";

export type Entry = {
  id: string;
  name: string;
  amount: number;
  day: number;
  cardId?: string;
  seriesId?: string;
  installment?: number;
  installments?: number;
};

export type MonthPlan = {
  incomes: Entry[];
  expenses: Entry[];
  reserve: number;
};

export type Ledger = {
  months: Record<string, MonthPlan>;
  cards: Card[];
  purchases: Purchase[];
  payables: Payable[];
};

export type Summary = {
  income: number;
  fixed: number;
  cards: number;
  reserve: number;
  free: number;
  fixedShare: number;
  reserveShare: number;
};

export type Beat = {
  id: string;
  day: number;
  kind: "income" | "expense" | "card";
  name: string;
  amount: number;
  balance: number;
};

export type Movement = {
  beats: Beat[];
  dipped: boolean;
  lowest: number;
};

export const MONTHS = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
] as const;

const STORAGE_KEY = "proximo-mes.v1";

export function todayInSaoPaulo(date: Date): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(date);
  const pick = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return { year: pick("year"), month: pick("month"), day: pick("day") };
}

export function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function shiftMonth(year: number, month: number, delta: number) {
  const date = new Date(year, month - 1 + delta, 1);
  return { year: date.getFullYear(), month: date.getMonth() + 1 };
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function clampDay(day: number, year: number, month: number): number {
  const max = daysInMonth(year, month);
  if (!Number.isFinite(day)) return 1;
  return Math.min(max, Math.max(1, Math.round(day)));
}

export function monthPhrase(year: number, month: number): string {
  return `${MONTHS[month - 1]} de ${year}`;
}

export function emptyPlan(): MonthPlan {
  return { incomes: [], expenses: [], reserve: 0 };
}

export function seedLedger(): Ledger {
  return {
    months: {
      "2026-12": {
        incomes: [
          { id: "seed-income-principal", name: "Renda principal", amount: 800, day: 5 },
          { id: "seed-income-nova", name: "Nova renda", amount: 200, day: 5 },
        ],
        expenses: [
          { id: "seed-expense-fixo", name: "Compromisso", amount: 322, day: 10 },
        ],
        reserve: 100,
      },
    },
    cards: [],
    purchases: [],
    payables: [],
  };
}

export function hasContent(plan: MonthPlan): boolean {
  return plan.incomes.length > 0 || plan.expenses.length > 0 || plan.reserve > 0;
}

export function clonePlan(plan: MonthPlan): MonthPlan {
  const copy = (entry: Entry): Entry => ({ ...entry, id: crypto.randomUUID() });
  return {
    incomes: plan.incomes.map(copy),
    expenses: plan.expenses.filter((entry) => (entry.installments ?? 1) <= 1).map(copy),
    reserve: plan.reserve,
  };
}

export function installmentShare(total: number, count: number, index: number): number {
  const cents = Math.round(total * 100);
  const parts = Math.max(1, Math.round(count));
  const each = Math.floor(cents / parts);
  const share = index === parts - 1 ? cents - each * (parts - 1) : each;
  return share / 100;
}

export function summarize(plan: MonthPlan, bills: Bill[] = []): Summary {
  const income = round2(plan.incomes.reduce((sum, entry) => sum + entry.amount, 0));
  const fixed = round2(plan.expenses.reduce((sum, entry) => sum + entry.amount, 0));
  const cards = round2(bills.reduce((sum, bill) => sum + bill.total - bill.fixedTotal, 0));
  const reserve = round2(Math.max(0, plan.reserve));
  const free = round2(income - fixed - cards - reserve);
  const fixedShare = income > 0 ? fixed / income : 0;
  const reserveShare = income > 0 ? Math.max(0, Math.min(1, reserve / income)) : reserve > 0 ? 1 : 0;
  return { income, fixed, cards, reserve, free, fixedShare, reserveShare };
}

export function incomeShareLabel(summary: Summary): string {
  if (summary.income <= 0) return summary.fixed > 0 ? "sem renda" : "0% da renda";
  return `${Math.round(summary.fixedShare * 100)}% da renda`;
}

export function commitmentLabel(count: number): string {
  if (count === 0) return "Nenhum compromisso";
  if (count === 1) return "1 compromisso";
  return `${count} compromissos`;
}

export function movement(
  plan: MonthPlan,
  year: number,
  month: number,
  bills: Bill[] = [],
): Movement {
  const events = [
    ...plan.incomes.map((entry) => ({ ...entry, kind: "income" as const })),
    ...plan.expenses
      .filter((entry) => !bills.some((bill) => bill.card.id === entry.cardId))
      .map((entry) => ({ ...entry, kind: "expense" as const })),
    ...bills.map((bill) => ({
      id: `bill-${bill.card.id}-${bill.key}`,
      name: `Fatura ${bill.card.name}`,
      amount: bill.total,
      day: bill.due.day,
      kind: "card" as const,
    })),
  ]
    .map((entry) => ({ ...entry, day: clampDay(entry.day, year, month) }))
    .sort((a, b) => a.day - b.day || (a.kind === b.kind ? 0 : a.kind === "income" ? -1 : 1));

  let balance = 0;
  let lowest = 0;
  const beats: Beat[] = events.map((entry) => {
    balance = round2(balance + (entry.kind === "income" ? entry.amount : -entry.amount));
    lowest = Math.min(lowest, balance);
    return {
      id: entry.id,
      day: entry.day,
      kind: entry.kind,
      name: entry.name,
      amount: entry.amount,
      balance,
    };
  });

  return { beats, dipped: lowest < 0, lowest };
}

function isEntry(value: unknown): value is Entry {
  if (!value || typeof value !== "object") return false;
  const entry = value as Entry;
  return (
    typeof entry.id === "string" &&
    typeof entry.name === "string" &&
    typeof entry.amount === "number" &&
    Number.isFinite(entry.amount) &&
    typeof entry.day === "number" &&
    Number.isFinite(entry.day) &&
    (entry.cardId === undefined || typeof entry.cardId === "string") &&
    (entry.seriesId === undefined || typeof entry.seriesId === "string") &&
    (entry.installment === undefined || (typeof entry.installment === "number" && Number.isFinite(entry.installment))) &&
    (entry.installments === undefined || (typeof entry.installments === "number" && Number.isFinite(entry.installments)))
  );
}

function isPlan(value: unknown): value is MonthPlan {
  if (!value || typeof value !== "object") return false;
  const plan = value as MonthPlan;
  return (
    Array.isArray(plan.incomes) &&
    plan.incomes.every(isEntry) &&
    Array.isArray(plan.expenses) &&
    plan.expenses.every(isEntry) &&
    typeof plan.reserve === "number" &&
    Number.isFinite(plan.reserve)
  );
}

export function parseLedger(value: unknown): Ledger | null {
  if (!value || typeof value !== "object" || !("months" in value)) return null;
  const months = (value as Ledger).months;
  if (!months || typeof months !== "object") return null;
  for (const plan of Object.values(months)) {
    if (!isPlan(plan)) return null;
  }
  const { cards = [], purchases = [], payables = [] } = value as Partial<Ledger>;
  if (!Array.isArray(cards) || !cards.every(isCard)) return null;
  if (!Array.isArray(purchases) || !purchases.every(isPurchase)) return null;
  if (!Array.isArray(payables) || !payables.every(isPayable)) return null;
  return { months, cards, purchases, payables };
}

/** Data saved by the version of the app that kept everything in the browser. */
export function loadLocalLedger(): Ledger | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? parseLedger(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function forgetLocalLedger() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {}
}
