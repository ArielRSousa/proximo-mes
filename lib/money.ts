export type MoneyStyle = "always" | "auto";

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatMoney(value: number, style: MoneyStyle = "always"): string {
  const negative = value < 0;
  const cents = Math.round(Math.abs(value) * 100);
  const whole = Math.floor(cents / 100);
  const frac = cents % 100;
  const showFrac = style === "always" || frac !== 0;
  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const body = showFrac ? `${grouped},${String(frac).padStart(2, "0")}` : grouped;
  return `${negative ? "−" : ""}R$\u00A0${body}`;
}

export function formatEditable(value: number): string {
  const cents = Math.round(Math.abs(value) * 100);
  const whole = Math.floor(cents / 100);
  const frac = cents % 100;
  return frac === 0 ? String(whole) : `${whole},${String(frac).padStart(2, "0")}`;
}

export function parseMoney(raw: string): number | null {
  const trimmed = raw.trim().replace(/\s/g, "").replace(/^R\$/i, "");
  if (!trimmed) return null;

  let normalized = trimmed;
  if (trimmed.includes(",")) {
    normalized = trimmed.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(trimmed)) {
    normalized = trimmed.replace(/\./g, "");
  }

  const value = Number(normalized);
  if (!Number.isFinite(value) || value < 0) return null;
  return round2(value);
}
