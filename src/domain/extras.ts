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
  /** Distinct people who voted for it. */
  votes: string[];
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
  /** User id of whoever paid, or null when not recorded (such expenses stay out of the balances). */
  paidBy: string | null;
}
export interface Member {
  userId: string;
  email: string;
}

/** Net position per person in home-currency minor units: positive means they are owed money. Every member shares each expense equally. */
export function computeBalances(expenses: Expense[], members: Member[]): Record<string, number> {
  const net: Record<string, number> = Object.fromEntries(members.map((m) => [m.userId, 0]));
  const ids = members.map((m) => m.userId);
  if (!ids.length) return net;
  for (const e of expenses) {
    if (!e.paidBy || !(e.paidBy in net)) continue;
    // Spread the remainder one minor unit at a time so shares always add up to the total.
    const base = Math.floor(e.homeMinor / ids.length);
    let extra = e.homeMinor - base * ids.length;
    net[e.paidBy] += e.homeMinor;
    for (const id of [...ids].sort()) {
      net[id] -= base + (extra-- > 0 ? 1 : 0);
    }
  }
  return net;
}

export interface Transfer {
  from: string;
  to: string;
  minor: number;
}

/** A short list of payments that settles everyone up: the biggest debtor pays the biggest creditor first. */
export function settleUp(net: Record<string, number>): Transfer[] {
  const owes = Object.entries(net).filter(([, v]) => v < 0).map(([id, v]) => ({ id, v: -v })).sort((a, b) => b.v - a.v);
  const owed = Object.entries(net).filter(([, v]) => v > 0).map(([id, v]) => ({ id, v })).sort((a, b) => b.v - a.v);
  const out: Transfer[] = [];
  let i = 0;
  let j = 0;
  while (i < owes.length && j < owed.length) {
    const minor = Math.min(owes[i].v, owed[j].v);
    out.push({ from: owes[i].id, to: owed[j].id, minor });
    owes[i].v -= minor;
    owed[j].v -= minor;
    if (owes[i].v === 0) i++;
    if (owed[j].v === 0) j++;
  }
  return out;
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
}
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
    const votes = await this.db.select<{ idea_id: string; user_id: string }>(
      "SELECT idea_id, user_id FROM idea_vote WHERE trip_id = ? AND deleted = 0",
      [tripId],
    );
    return rows.map((r) => ({
      id: r.id, tripId: r.trip_id, title: r.title, notes: r.notes,
      votes: [...new Set(votes.filter((v) => v.idea_id === r.id).map((v) => v.user_id))],
    }));
  }

  /** Adds or withdraws `userId`'s vote for an idea. */
  async toggleVote(tripId: string, ideaId: string, userId: string): Promise<void> {
    const rows = await this.db.select<{ id: string; deleted: number }>("SELECT id, deleted FROM idea_vote WHERE idea_id = ? AND user_id = ?", [ideaId, userId]);
    const active = rows.filter((r) => r.deleted === 0);
    if (active.length) {
      for (const r of active) await this.db.execute("UPDATE idea_vote SET deleted = 1, updated_at = ? WHERE id = ?", [now(), r.id]);
    } else if (rows.length) {
      await this.db.execute("UPDATE idea_vote SET deleted = 0, updated_at = ? WHERE id = ?", [now(), rows[0].id]);
    } else {
      await this.db.execute("INSERT INTO idea_vote (id, trip_id, idea_id, user_id, updated_at) VALUES (?, ?, ?, ?, ?)", [crypto.randomUUID(), tripId, ideaId, userId, now()]);
    }
  }

  async listMembers(tripId: string): Promise<Member[]> {
    const rows = await this.db.select<{ user_id: string; email: string }>("SELECT user_id, email FROM member WHERE trip_id = ? ORDER BY email", [tripId]);
    return rows.map((r) => ({ userId: r.user_id, email: r.email }));
  }

  async addIdea(tripId: string, title: string, notes = ""): Promise<Idea> {
    const clean = validateTitle(title);
    const id = crypto.randomUUID();
    await this.db.execute("INSERT INTO idea (id, trip_id, title, notes, updated_at) VALUES (?, ?, ?, ?, ?)", [id, tripId, clean, notes, now()]);
    return { id, tripId, title: clean, notes, votes: [] };
  }

  async removeIdea(id: string): Promise<void> {
    await this.db.execute("UPDATE idea SET deleted = 1, updated_at = ? WHERE id = ?", [now(), id]);
  }

  async listExpenses(tripId: string): Promise<Expense[]> {
    const rows = await this.db.select<{
      id: string; trip_id: string; description: string; category: ExpenseCategory; amount_minor: number; currency: string; rate: number; home_minor: number; paid_by: string | null;
    }>(
      "SELECT id, trip_id, description, category, amount_minor, currency, rate, home_minor, paid_by FROM expense WHERE trip_id = ? AND deleted = 0 ORDER BY rowid",
      [tripId],
    );
    return rows.map((r) => ({
      id: r.id, tripId: r.trip_id, description: r.description, category: r.category,
      amountMinor: r.amount_minor, currency: r.currency, rate: r.rate, homeMinor: r.home_minor, paidBy: r.paid_by,
    }));
  }

  /** `rate` converts one unit of `currency` into the trip's home currency; it is stored so old totals never shift. */
  async addExpense(
    tripId: string,
    input: { description: string; category: ExpenseCategory; amountMinor: number; currency: string; rate: number; paidBy?: string | null },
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
      "INSERT INTO expense (id, trip_id, description, category, amount_minor, currency, rate, home_minor, paid_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [id, tripId, description, input.category, input.amountMinor, currency, input.rate, homeMinor, input.paidBy ?? null, now()],
    );
    return { id, tripId, description, category: input.category, amountMinor: input.amountMinor, currency, rate: input.rate, homeMinor, paidBy: input.paidBy ?? null };
  }

  async removeExpense(id: string): Promise<void> {
    await this.db.execute("UPDATE expense SET deleted = 1, updated_at = ? WHERE id = ?", [now(), id]);
  }

  async listPacking(tripId: string): Promise<PackingItem[]> {
    const rows = await this.db.select<{ id: string; trip_id: string; label: string; checked: number }>(
      "SELECT id, trip_id, label, checked FROM packing_item WHERE trip_id = ? AND deleted = 0 ORDER BY rowid",
      [tripId],
    );
    return rows.map((r) => ({ id: r.id, tripId: r.trip_id, label: r.label, checked: r.checked === 1 }));
  }

  async addPacking(tripId: string, label: string): Promise<void> {
    const clean = validateTitle(label);
    await this.db.execute("INSERT INTO packing_item (id, trip_id, label, updated_at) VALUES (?, ?, ?, ?)", [crypto.randomUUID(), tripId, clean, now()]);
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
