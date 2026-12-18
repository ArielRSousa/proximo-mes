import { round2 } from "@/lib/money";
import { clampDay, monthKey, shiftMonth, type MonthPlan } from "@/lib/plan";

export const CARD_COLORS = {
  roxo: { label: "Roxo", bg: "#5b2a86", soft: "#efe7f6" },
  laranja: { label: "Laranja", bg: "#c2561b", soft: "#fbeadf" },
  azul: { label: "Azul", bg: "#1f4f8f", soft: "#e4ecf7" },
  verde: { label: "Verde", bg: "#1b4636", soft: "#e8f3ec" },
  vermelho: { label: "Vermelho", bg: "#a3262e", soft: "#f8e4e5" },
  grafite: { label: "Grafite", bg: "#2f3437", soft: "#e9ebec" },
} as const;

export type CardColor = keyof typeof CARD_COLORS;

export type Card = {
  id: string;
  name: string;
  limit: number;
  closingDay: number;
  dueDay: number;
  color: CardColor;
  paidBills: string[];
};

export type Purchase = {
  id: string;
  cardId: string;
  description: string;
  amount: number;
  installments: number;
  date: string;
  person: string;
  settled: boolean;
};

export type SimpleDate = { year: number; month: number; day: number };

export type Months = Record<string, MonthPlan>;

export type Installment = {
  purchase: Purchase;
  fixed: boolean;
  index: number;
  count: number;
  amount: number;
  year: number;
  month: number;
};

export type Bill = {
  card: Card;
  year: number;
  month: number;
  key: string;
  due: SimpleDate;
  items: Installment[];
  total: number;
  fixedTotal: number;
  paid: boolean;
};

export type Debt = {
  person: string;
  total: number;
  items: Purchase[];
};

/** Money you owe someone — not tied to a card purchase. */
export type Payable = {
  id: string;
  person: string;
  description: string;
  amount: number;
  date: string;
  settled: boolean;
};

export type OwedGroup = {
  person: string;
  total: number;
  items: Payable[];
};

export function dateKey(date: SimpleDate): string {
  return `${monthKey(date.year, date.month)}-${String(date.day).padStart(2, "0")}`;
}

export function parseDateKey(raw: string): SimpleDate | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day: clampDay(day, year, month) };
}

function serial(date: SimpleDate): number {
  return Date.UTC(date.year, date.month - 1, date.day) / 86_400_000;
}

export function daysBetween(from: SimpleDate, to: SimpleDate): number {
  return Math.round(serial(to) - serial(from));
}

export function dueDate(card: Card, year: number, month: number): SimpleDate {
  return { year, month, day: clampDay(card.dueDay, year, month) };
}

export function suggestedClosingDay(dueDay: number): number {
  const day = dueDay - 7;
  return day >= 1 ? day : day + 30;
}

/** Month whose bill receives a purchase made on `date`. Purchases on the closing day go to the next bill. */
export function billMonthFor(card: Card, date: SimpleDate): { year: number; month: number } {
  const closesOn = clampDay(card.closingDay, date.year, date.month);
  const closing =
    date.day >= closesOn ? shiftMonth(date.year, date.month, 1) : { year: date.year, month: date.month };
  return card.dueDay > card.closingDay ? closing : shiftMonth(closing.year, closing.month, 1);
}

export function installmentsOf(card: Card, purchase: Purchase): Installment[] {
  const date = parseDateKey(purchase.date);
  if (!date) return [];
  const count = Math.max(1, Math.round(purchase.installments));
  const cents = Math.round(purchase.amount * 100);
  const each = Math.floor(cents / count);
  const first = billMonthFor(card, date);
  return Array.from({ length: count }, (_, index) => {
    const { year, month } = shiftMonth(first.year, first.month, index);
    const share = index === count - 1 ? cents - each * (count - 1) : each;
    return { purchase, fixed: false, index, count, amount: share / 100, year, month };
  });
}

/** Fixed expenses of a month assigned to the card are charged on that month's bill. */
function fixedCharges(card: Card, months: Months): Installment[] {
  return Object.entries(months).flatMap(([key, plan]) => {
    const [year, month] = key.split("-").map(Number);
    return plan.expenses
      .filter((entry) => entry.cardId === card.id)
      .map((entry) => ({
        purchase: {
          id: entry.id,
          cardId: card.id,
          description: entry.name,
          amount: entry.amount,
          installments: 1,
          date: dateKey({ year, month, day: 1 }),
          person: "",
          settled: false,
        },
        fixed: true,
        index: 0,
        count: 1,
        amount: entry.amount,
        year,
        month,
      }));
  });
}

function chargesOf(card: Card, purchases: Purchase[], months: Months): Installment[] {
  return [
    ...purchases
      .filter((purchase) => purchase.cardId === card.id)
      .flatMap((purchase) => installmentsOf(card, purchase)),
    ...fixedCharges(card, months),
  ];
}

function isPaid(card: Card, year: number, month: number, today: SimpleDate): boolean {
  const key = monthKey(year, month);
  return card.paidBills.includes(key) || daysBetween(today, dueDate(card, year, month)) < 0;
}

export function billFor(
  card: Card,
  purchases: Purchase[],
  months: Months,
  year: number,
  month: number,
  today: SimpleDate,
): Bill {
  const items = chargesOf(card, purchases, months)
    .filter((item) => item.year === year && item.month === month)
    .sort((a, b) => (a.purchase.date < b.purchase.date ? 1 : -1));
  return {
    card,
    year,
    month,
    key: monthKey(year, month),
    due: dueDate(card, year, month),
    items,
    total: round2(items.reduce((sum, item) => sum + item.amount, 0)),
    fixedTotal: round2(items.filter((item) => item.fixed).reduce((sum, item) => sum + item.amount, 0)),
    paid: isPaid(card, year, month, today),
  };
}

/** The nearest bill not yet due and not marked as paid. */
export function nextBill(card: Card, purchases: Purchase[], months: Months, today: SimpleDate): Bill {
  let cursor = { year: today.year, month: today.month };
  if (daysBetween(today, dueDate(card, cursor.year, cursor.month)) < 0) {
    cursor = shiftMonth(cursor.year, cursor.month, 1);
  }
  for (let step = 0; step < 24; step++) {
    const bill = billFor(card, purchases, months, cursor.year, cursor.month, today);
    if (!bill.paid) return bill;
    cursor = shiftMonth(cursor.year, cursor.month, 1);
  }
  return billFor(card, purchases, months, cursor.year, cursor.month, today);
}

/** Fixed charges only hold limit on the next bill; later months are plans, not charges yet. */
export function usedLimit(card: Card, purchases: Purchase[], months: Months, today: SimpleDate): number {
  const upcoming = nextBill(card, purchases, months, today).key;
  const open = chargesOf(card, purchases, months)
    .filter((item) => !isPaid(card, item.year, item.month, today))
    .filter((item) => !item.fixed || monthKey(item.year, item.month) <= upcoming);
  return round2(open.reduce((sum, item) => sum + item.amount, 0));
}

export function billsDueIn(
  cards: Card[],
  purchases: Purchase[],
  months: Months,
  year: number,
  month: number,
  today: SimpleDate,
): Bill[] {
  return cards
    .map((card) => billFor(card, purchases, months, year, month, today))
    .filter((bill) => bill.total > 0);
}

export function debts(purchases: Purchase[]): Debt[] {
  const byPerson = new Map<string, Debt>();
  for (const purchase of purchases) {
    if (!purchase.person || purchase.settled) continue;
    const key = purchase.person.toLocaleLowerCase("pt-BR");
    const debt = byPerson.get(key) ?? { person: purchase.person, total: 0, items: [] };
    debt.total = round2(debt.total + purchase.amount);
    debt.items.push(purchase);
    byPerson.set(key, debt);
  }
  return [...byPerson.values()].sort((a, b) => b.total - a.total);
}

export function iOwe(payables: Payable[]): OwedGroup[] {
  const byPerson = new Map<string, OwedGroup>();
  for (const payable of payables) {
    if (!payable.person || payable.settled) continue;
    const key = payable.person.toLocaleLowerCase("pt-BR");
    const group = byPerson.get(key) ?? { person: payable.person, total: 0, items: [] };
    group.total = round2(group.total + payable.amount);
    group.items.push(payable);
    byPerson.set(key, group);
  }
  return [...byPerson.values()].sort((a, b) => b.total - a.total);
}

export function knownPeople(purchases: Purchase[], payables: Payable[] = []): string[] {
  const seen = new Map<string, string>();
  for (const purchase of [...purchases].reverse()) {
    if (!purchase.person) continue;
    const key = purchase.person.toLocaleLowerCase("pt-BR");
    if (!seen.has(key)) seen.set(key, purchase.person);
  }
  for (const payable of [...payables].reverse()) {
    if (!payable.person) continue;
    const key = payable.person.toLocaleLowerCase("pt-BR");
    if (!seen.has(key)) seen.set(key, payable.person);
  }
  return [...seen.values()];
}

export function isPayable(value: unknown): value is Payable {
  if (!value || typeof value !== "object") return false;
  const payable = value as Payable;
  return (
    typeof payable.id === "string" &&
    typeof payable.person === "string" &&
    payable.person.trim() !== "" &&
    typeof payable.description === "string" &&
    Number.isFinite(payable.amount) &&
    typeof payable.date === "string" &&
    parseDateKey(payable.date) !== null &&
    typeof payable.settled === "boolean"
  );
}

export function dueLabel(today: SimpleDate, due: SimpleDate): string {
  const days = daysBetween(today, due);
  if (days === 0) return "vence hoje";
  if (days === 1) return "vence amanhã";
  return `vence em ${days} dias`;
}

export function isCard(value: unknown): value is Card {
  if (!value || typeof value !== "object") return false;
  const card = value as Card;
  return (
    typeof card.id === "string" &&
    typeof card.name === "string" &&
    Number.isFinite(card.limit) &&
    Number.isInteger(card.closingDay) &&
    Number.isInteger(card.dueDay) &&
    typeof card.color === "string" &&
    card.color in CARD_COLORS &&
    Array.isArray(card.paidBills) &&
    card.paidBills.every((key) => typeof key === "string")
  );
}

export function isPurchase(value: unknown): value is Purchase {
  if (!value || typeof value !== "object") return false;
  const purchase = value as Purchase;
  return (
    typeof purchase.id === "string" &&
    typeof purchase.cardId === "string" &&
    typeof purchase.description === "string" &&
    Number.isFinite(purchase.amount) &&
    Number.isInteger(purchase.installments) &&
    typeof purchase.date === "string" &&
    parseDateKey(purchase.date) !== null &&
    typeof purchase.person === "string" &&
    typeof purchase.settled === "boolean"
  );
}
