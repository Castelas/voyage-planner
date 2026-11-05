const moneyFormatters = new Map<string, Intl.NumberFormat>();

export function formatMoney(amount: number, currency = "EUR", options: { compact?: boolean } = {}) {
  const key = `${currency}-${options.compact ? "c" : "f"}`;
  let formatter = moneyFormatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency,
      maximumFractionDigits: options.compact ? 0 : 2,
      minimumFractionDigits: options.compact ? 0 : 2,
    });
    moneyFormatters.set(key, formatter);
  }
  return formatter.format(amount);
}

export function currencySymbol(currency = "EUR") {
  return (
    new Intl.NumberFormat("pt-BR", { style: "currency", currency })
      .formatToParts(0)
      .find((part) => part.type === "currency")?.value ?? currency
  );
}

/**
 * Accepts "1.234,56", "412,35", "1234.56" or "1,234.56". A lone separator followed by
 * exactly three digits ("1.500") is read as thousands, which is how pt-BR users type it.
 */
export function parseMoneyInput(raw: string): number | null {
  const value = raw.trim().replace(/[^\d.,]/g, "");
  if (!/\d/.test(value)) return null;
  const lastSep = Math.max(value.lastIndexOf(","), value.lastIndexOf("."));
  let normalized = value;
  if (lastSep !== -1) {
    const decimals = value.slice(lastSep + 1);
    const hasBoth = value.includes(",") && value.includes(".");
    normalized =
      !hasBoth && decimals.length === 3
        ? value.replace(/[.,]/g, "")
        : `${value.slice(0, lastSep).replace(/[.,]/g, "")}.${decimals}`;
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) / 100 : null;
}

export function parseIsoDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function todayIso() {
  const now = new Date();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${m}-${d}`;
}

const stripDot = (s: string) => s.replace(".", "");

export function formatDayDate(iso: string) {
  const date = parseIsoDate(iso);
  const weekday = stripDot(date.toLocaleDateString("pt-BR", { weekday: "short" }));
  const month = stripDot(date.toLocaleDateString("pt-BR", { month: "short" }));
  return `${weekday}, ${date.getDate()} ${month}`;
}

export function formatDateRange(start?: string | null, end?: string | null) {
  if (!start) return null;
  const s = parseIsoDate(start);
  const month = (d: Date) => stripDot(d.toLocaleDateString("pt-BR", { month: "short" }));
  const year = (d: Date) => (d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : "");
  if (!end || end === start) return `${s.getDate()} ${month(s)}${year(s)}`;
  const e = parseIsoDate(end);
  if (s.getMonth() === e.getMonth() && s.getFullYear() === e.getFullYear()) {
    return `${s.getDate()}–${e.getDate()} ${month(e)}${year(e)}`;
  }
  return `${s.getDate()} ${month(s)}${s.getFullYear() !== e.getFullYear() ? year(s) : ""} – ${e.getDate()} ${month(e)}${year(e)}`;
}

export type Countdown = { label: string; tone: "upcoming" | "soon" | "now" | "past" };

export function tripCountdown(start?: string | null, end?: string | null): Countdown | null {
  if (!start) return null;
  const today = parseIsoDate(todayIso()).getTime();
  const startDay = parseIsoDate(start).getTime();
  const endDay = parseIsoDate(end || start).getTime();
  const days = Math.round((startDay - today) / 86_400_000);
  if (today > endDay) return { label: "Viagem concluída", tone: "past" };
  if (days <= 0) return { label: "Em andamento", tone: "now" };
  if (days === 1) return { label: "É amanhã!", tone: "soon" };
  return { label: `Faltam ${days} dias`, tone: days <= 14 ? "soon" : "upcoming" };
}

const TRIP_GRADIENTS = [
  "from-violet-600 via-purple-600 to-fuchsia-500",
  "from-indigo-600 via-violet-600 to-purple-500",
  "from-fuchsia-600 via-purple-600 to-pink-500",
  "from-purple-700 via-violet-600 to-sky-500",
  "from-violet-700 via-fuchsia-600 to-orange-400",
  "from-purple-600 via-indigo-500 to-cyan-500",
];

export function tripGradient(tripId: number) {
  return TRIP_GRADIENTS[tripId % TRIP_GRADIENTS.length];
}

export function pluralize(count: number, singular: string, plural: string) {
  return `${count} ${count === 1 ? singular : plural}`;
}
