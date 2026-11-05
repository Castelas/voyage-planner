export const COOKIE_NAME = "app_session_id";
export const ONE_YEAR_MS = 1000 * 60 * 60 * 24 * 365;
export const AXIOS_TIMEOUT_MS = 30_000;
export const UNAUTHED_ERR_MSG = 'Please login (10001)';
export const NOT_ADMIN_ERR_MSG = 'You do not have required permission (10002)';

export const EXPENSE_CATEGORIES = [
  "accommodation",
  "transport",
  "food",
  "activities",
  "shopping",
  "other",
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const PACKING_CATEGORIES = [
  "documents",
  "clothes",
  "toiletries",
  "electronics",
  "health",
  "other",
] as const;
export type PackingCategory = (typeof PACKING_CATEGORIES)[number];

export const CURRENCIES = ["EUR", "BRL", "USD", "GBP"] as const;
export type Currency = (typeof CURRENCIES)[number];
