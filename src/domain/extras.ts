import type { Db } from "../db/types";
import { validateTitle } from "./trips";

export const CURRENCIES = ["USD", "EUR", "GBP", "JPY", "CAD", "AUD", "CHF", "CNY", "INR", "MXN", "NZD", "SEK", "NOK", "DKK", "PLN", "CZK", "HUF", "TRY", "THB", "SGD", "HKD", "KRW", "BRL", "ZAR", "AED"] as const;

export const EXPENSE_CATEGORIES = ["stay", "transport", "food", "activities", "shopping", "other"] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export interface Idea {
  id: string;
  tripId: string;
  title: string;
  notes: string;
}
export interface Expense {
  id: string;
  tripId: string;
  description: string;
  category: ExpenseCategory;
  amountMinor: number;
  currency: string;
  rate: number;
  homeMinor: number;
}

/** Parses a user-typed decimal amount like "12.50" into minor units (cents). Rejects anything else. */
export function parseAmount(text: string): number {
  const t = text.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) throw new Error("Enter an amount like 12.50.");
  const minor = Math.round(Number(t) * 100);
  if (minor <= 0) throw new Error("The amount must be more than zero.");
  return minor;
}

export function formatMinor(minor: number, currency: string): string {
  return new Intl.NumberFormat("en", { style: "currency", currency }).format(minor / 100);
}

export function totalsByCategory(expenses: Expense[]): { total: number; byCategory: Partial<Record<ExpenseCategory, number>> } {
  const byCategory: Partial<Record<ExpenseCategory, number>> = {};
  let total = 0;
  for (const e of expenses) {
    total += e.homeMinor;
    byCategory[e.category] = (byCategory[e.category] ?? 0) + e.homeMinor;
  }
  return { total, byCategory };
}

export const BOOKING_KINDS = ["stay", "flight", "train", "tour", "other"] as const;
export type BookingKind = (typeof BOOKING_KINDS)[number];
export interface PackingItem {
  id: string;
  tripId: string;
  label: string;
  checked: boolean;
  /** null for items made before categories existed. */
  categoryId: string | null;
}
export const PACKING_ICONS = ["clothing", "toiletries", "essentials", "electronics", "health", "extras", "beach", "outdoors"] as const;
export type PackingIcon = (typeof PACKING_ICONS)[number];
export interface PackingCategory {
  id: string;
  tripId: string;
  name: string;
  icon: PackingIcon;
  position: number;
}

/** The starter lists a new trip begins with. Any of them can be deleted, and a deleted one can be added back. */
export const PACKING_DEFAULTS: { name: string; icon: PackingIcon; items: string[] }[] = [
  { name: "Clothing", icon: "clothing", items: ["T-shirts", "Underwear", "Socks", "Light rain jacket", "Swimwear", "Sandals", "Long trousers", "Sun hat", "Sleepwear"] },
  { name: "Toiletries", icon: "toiletries", items: ["Toothbrush and toothpaste", "Deodorant", "Shampoo", "Sunscreen", "Razor", "Hairbrush", "Travel towel"] },
  { name: "Essentials", icon: "essentials", items: ["Passport", "Wallet and cards", "Travel insurance details", "Phone", "Keys", "Local currency"] },
  { name: "Electronics", icon: "electronics", items: ["Phone charger", "Power bank", "Universal adaptor", "Headphones", "Camera"] },
  { name: "Health", icon: "health", items: ["Prescription medicines", "Painkillers", "Plasters", "Insect repellent"] },
  { name: "Extras", icon: "extras", items: ["Daypack", "Reusable water bottle", "Book", "Padlock"] },
];
export interface Booking {
  id: string;
  tripId: string;
  kind: BookingKind;
  title: string;
  date: string | null;
  confirmation: string;
}

const now = () => Date.now();

export class ExtrasRepo {
  constructor(private db: Db) {}

  async listIdeas(tripId: string): Promise<Idea[]> {
    const rows = await this.db.select<{ id: string; trip_id: string; title: string; notes: string }>(
      "SELECT id, trip_id, title, notes FROM idea WHERE trip_id = ? AND deleted = 0 ORDER BY rowid",
      [tripId],
    );
    return rows.map((r) => ({ id: r.id, tripId: r.trip_id, title: r.title, notes: r.notes }));
  }

  async addIdea(tripId: string, title: string, notes = ""): Promise<Idea> {
    const clean = validateTitle(title);
    const id = crypto.randomUUID();
    await this.db.execute("INSERT INTO idea (id, trip_id, title, notes, updated_at) VALUES (?, ?, ?, ?, ?)", [id, tripId, clean, notes, now()]);
    return { id, tripId, title: clean, notes };
  }

  async removeIdea(id: string): Promise<void> {
    await this.db.execute("UPDATE idea SET deleted = 1, updated_at = ? WHERE id = ?", [now(), id]);
  }

  async listExpenses(tripId: string): Promise<Expense[]> {
    const rows = await this.db.select<{
      id: string; trip_id: string; description: string; category: ExpenseCategory; amount_minor: number; currency: string; rate: number; home_minor: number;
    }>(
      "SELECT id, trip_id, description, category, amount_minor, currency, rate, home_minor FROM expense WHERE trip_id = ? AND deleted = 0 ORDER BY rowid",
      [tripId],
    );
    return rows.map((r) => ({
      id: r.id, tripId: r.trip_id, description: r.description, category: r.category,
      amountMinor: r.amount_minor, currency: r.currency, rate: r.rate, homeMinor: r.home_minor,
    }));
  }

  /** `rate` converts one unit of `currency` into the trip's home currency; it is stored so old totals never shift. */
  async addExpense(
    tripId: string,
    input: { description: string; category: ExpenseCategory; amountMinor: number; currency: string; rate: number },
  ): Promise<Expense> {
    const description = validateTitle(input.description);
    if (!EXPENSE_CATEGORIES.includes(input.category)) throw new Error("Unknown category.");
    if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0) throw new Error("The amount must be more than zero.");
    const currency = input.currency.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) throw new Error("Currency must be a 3-letter code like EUR.");
    if (!Number.isFinite(input.rate) || input.rate <= 0) throw new Error("The exchange rate must be more than zero.");
    const homeMinor = Math.round(input.amountMinor * input.rate);
    const id = crypto.randomUUID();
    await this.db.execute(
      "INSERT INTO expense (id, trip_id, description, category, amount_minor, currency, rate, home_minor, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [id, tripId, description, input.category, input.amountMinor, currency, input.rate, homeMinor, now()],
    );
    return { id, tripId, description, category: input.category, amountMinor: input.amountMinor, currency, rate: input.rate, homeMinor };
  }

  async removeExpense(id: string): Promise<void> {
    await this.db.execute("UPDATE expense SET deleted = 1, updated_at = ? WHERE id = ?", [now(), id]);
  }

  async listPacking(tripId: string): Promise<PackingItem[]> {
    const rows = await this.db.select<{ id: string; trip_id: string; label: string; checked: number; category_id: string | null }>(
      "SELECT id, trip_id, label, checked, category_id FROM packing_item WHERE trip_id = ? AND deleted = 0 ORDER BY rowid",
      [tripId],
    );
    return rows.map((r) => ({ id: r.id, tripId: r.trip_id, label: r.label, checked: r.checked === 1, categoryId: r.category_id }));
  }

  async listPackingCategories(tripId: string): Promise<PackingCategory[]> {
    const rows = await this.db.select<{ id: string; trip_id: string; name: string; icon: PackingIcon; position: number }>(
      "SELECT id, trip_id, name, icon, position FROM packing_category WHERE trip_id = ? AND deleted = 0 ORDER BY position, rowid",
      [tripId],
    );
    return rows.map((r) => ({ id: r.id, tripId: r.trip_id, name: r.name, icon: r.icon, position: r.position }));
  }

  /** Adds a category, optionally with starter items. Names must be unique within the trip, ignoring case. */
  async addPackingCategory(tripId: string, name: string, icon: PackingIcon, items: string[] = []): Promise<PackingCategory> {
    const clean = validateTitle(name);
    if (!(PACKING_ICONS as readonly string[]).includes(icon)) throw new Error("Pick one of the icons.");
    const existing = await this.listPackingCategories(tripId);
    if (existing.some((c) => c.name.toLowerCase() === clean.toLowerCase())) throw new Error(`You already have a category called ${clean}.`);
    const category = { id: crypto.randomUUID(), tripId, name: clean, icon, position: existing.reduce((m, c) => Math.max(m, c.position + 1), 0) };
    await this.db.execute("INSERT INTO packing_category (id, trip_id, name, icon, position, updated_at) VALUES (?, ?, ?, ?, ?, ?)", [
      category.id, tripId, clean, icon, category.position, now(),
    ]);
    for (const label of items) await this.addPacking(tripId, label, category.id);
    return category;
  }

  /** Gives a new trip the default categories. Call once when the trip is created. */
  async seedPackingDefaults(tripId: string): Promise<void> {
    for (const d of PACKING_DEFAULTS) await this.addPackingCategory(tripId, d.name, d.icon, d.items);
  }

  /** Removes a category and everything packed in it. A null id means the uncategorised "Other" items. */
  async removePackingCategory(tripId: string, categoryId: string | null): Promise<void> {
    const t = now();
    if (categoryId === null) {
      await this.db.execute("UPDATE packing_item SET deleted = 1, updated_at = ? WHERE trip_id = ? AND category_id IS NULL AND deleted = 0", [t, tripId]);
      return;
    }
    await this.db.execute("UPDATE packing_item SET deleted = 1, updated_at = ? WHERE trip_id = ? AND category_id = ? AND deleted = 0", [t, tripId, categoryId]);
    await this.db.execute("UPDATE packing_category SET deleted = 1, updated_at = ? WHERE id = ? AND trip_id = ?", [t, categoryId, tripId]);
  }

  async addPacking(tripId: string, label: string, categoryId: string | null = null): Promise<void> {
    const clean = validateTitle(label);
    await this.db.execute("INSERT INTO packing_item (id, trip_id, label, category_id, updated_at) VALUES (?, ?, ?, ?, ?)", [crypto.randomUUID(), tripId, clean, categoryId, now()]);
  }

  async setPacked(id: string, checked: boolean): Promise<void> {
    await this.db.execute("UPDATE packing_item SET checked = ?, updated_at = ? WHERE id = ?", [checked ? 1 : 0, now(), id]);
  }

  async removePacking(id: string): Promise<void> {
    await this.db.execute("UPDATE packing_item SET deleted = 1, updated_at = ? WHERE id = ?", [now(), id]);
  }

  async listBookings(tripId: string): Promise<Booking[]> {
    const rows = await this.db.select<{ id: string; trip_id: string; kind: BookingKind; title: string; date: string | null; confirmation: string }>(
      "SELECT id, trip_id, kind, title, date, confirmation FROM booking WHERE trip_id = ? AND deleted = 0 ORDER BY date IS NULL, date, rowid",
      [tripId],
    );
    return rows.map((r) => ({ id: r.id, tripId: r.trip_id, kind: r.kind, title: r.title, date: r.date, confirmation: r.confirmation }));
  }

  async addBooking(tripId: string, input: { kind: BookingKind; title: string; date: string | null; confirmation: string }): Promise<void> {
    const title = validateTitle(input.title);
    if (!BOOKING_KINDS.includes(input.kind)) throw new Error("Unknown booking type.");
    if (input.date !== null && !/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new Error("Pick a valid date.");
    await this.db.execute(
      "INSERT INTO booking (id, trip_id, kind, title, date, confirmation, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [crypto.randomUUID(), tripId, input.kind, title, input.date, input.confirmation.trim(), now()],
    );
  }

  async removeBooking(id: string): Promise<void> {
    await this.db.execute("UPDATE booking SET deleted = 1, updated_at = ? WHERE id = ?", [now(), id]);
  }
}
