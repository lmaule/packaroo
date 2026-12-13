import { SlideDelete } from "./SlideDelete";
import { useCallback, useEffect, useState } from "react";
import { CURRENCIES, EXPENSE_CATEGORIES, ExtrasRepo, formatMinor, parseAmount, totalsByCategory } from "../domain/extras";
import type { Expense, ExpenseCategory } from "../domain/extras";
import type { Trip, TripRepo } from "../domain/trips";

const CATEGORY_STYLE: Record<ExpenseCategory, { label: string; icon: string; color: string }> = {
  stay: { label: "Stay", icon: "🛏️", color: "#F3C98B" },
  transport: { label: "Transport", icon: "✈️", color: "#ffffff" },
  food: { label: "Food", icon: "🍜", color: "#A9CBEA" },
  activities: { label: "Activities", icon: "🎟️", color: "#D9B8E8" },
  shopping: { label: "Shopping", icon: "🛍️", color: "#F4A7A0" },
  other: { label: "Other", icon: "📌", color: "#C9D3C4" },
};

export function BudgetPanel({ repo, trip, version }: { version?: number; repo: TripRepo; trip: Trip }) {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState(trip.homeCurrency);
  const [rate, setRate] = useState("1");
  const [category, setCategory] = useState<ExpenseCategory>("food");
  const [error, setError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const load = useCallback(() => new ExtrasRepo(repo.db).listExpenses(trip.id).then(setExpenses), [repo, trip.id, version]);
  useEffect(() => {
    load();
  }, [load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    try {
      const r = Number(rate);
      await new ExtrasRepo(repo.db).addExpense(trip.id, { description, category, amountMinor: parseAmount(amount), currency, rate: r });
      setDescription("");
      setAmount("");
      setFormOpen(false);
      setError(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add the expense.");
    }
  }

  const home = trip.homeCurrency;
  const { total, byCategory } = totalsByCategory(expenses);
  const shown = EXPENSE_CATEGORIES.filter((c) => byCategory[c]);
  const counts = expenses.reduce<Partial<Record<ExpenseCategory, number>>>((m, x) => ({ ...m, [x.category]: (m[x.category] ?? 0) + 1 }), {});
  const percent = (c: ExpenseCategory) => (total > 0 ? Math.round((byCategory[c]! / total) * 100) : 0);
  const sameCurrency = currency.trim().toUpperCase() === home;

  return (
    <section aria-label="Budget" className="flex flex-col gap-2">
      <h2 className="mb-1 text-[22px] font-bold leading-tight">Budget</h2>
      <div className="rounded-2xl bg-accent p-4 text-on-accent">
        <p className="text-sm font-semibold opacity-85">Total spent</p>
        <p data-testid="total-spent" className="text-[32px] font-extrabold leading-tight">{formatMinor(total, home)}</p>
        {total > 0 && (
          <div className="mt-3 flex h-3 gap-px overflow-hidden rounded-full bg-white/25" role="img"
            aria-label={shown.map((c) => `${CATEGORY_STYLE[c].label} ${percent(c)}%`).join(", ")}>
            {shown.map((c) => <i key={c} style={{ width: `${(byCategory[c]! / total) * 100}%`, background: CATEGORY_STYLE[c].color }} />)}
          </div>
        )}
      </div>
      {shown.length > 0 && (
        <ul aria-label="Spending by category">
          {shown.map((c) => (
            <li key={c} className="border-t border-line py-2 first:border-t-0">
              <div className="flex items-center gap-3">
                <span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-xl text-lg" style={{ background: CATEGORY_STYLE[c].color + "66" }}>{CATEGORY_STYLE[c].icon}</span>
                <span className="flex-1 font-bold">{CATEGORY_STYLE[c].label}
                  <small className="block text-xs font-semibold text-ink-soft">{percent(c)}% · {counts[c]} {counts[c] === 1 ? "expense" : "expenses"}</small></span>
                <span className="font-extrabold">{formatMinor(byCategory[c]!, home)}</span>
              </div>
              <ul className="mt-1 pl-12">
                {expenses.filter((x) => x.category === c).map((x) => (
                  <li key={x.id}>
                    <SlideDelete label={`Remove expense ${x.description}`} onDelete={async () => { await new ExtrasRepo(repo.db).removeExpense(x.id); load(); }}>
                      <div className="flex items-center justify-between px-1 py-1.5 text-sm">
                        <span>{x.description}</span>
                        <span>{formatMinor(x.amountMinor, x.currency)}</span>
                      </div>
                    </SlideDelete>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
      {!formOpen && <button type="button" className="btn btn-primary" onClick={() => setFormOpen(true)}>+ Add expense</button>}
      {formOpen && <form onSubmit={add} className="grid grid-cols-2 gap-2 text-sm">
        <label className="col-span-2 label">Expense
          <input autoFocus value={description} onChange={(e) => setDescription(e.target.value)} className="field" /></label>
        <label className="label">Amount
          <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="field" /></label>
        <label className="label">Currency
          <input list="currency-codes" value={currency} maxLength={3} onChange={(e) => setCurrency(e.target.value.toUpperCase())} className="field" /></label>
        <datalist id="currency-codes">{CURRENCIES.map((c) => <option key={c} value={c} />)}</datalist>
        {!sameCurrency && (
          <label className="col-span-2 label">Rate: 1 {currency || "?"} in {home}
            <input inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} className="field" /></label>
        )}
        <label className="label">Category
          <select value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)} className="field">
            {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_STYLE[c].label}</option>)}
          </select></label>
        <button type="submit" className="btn btn-primary self-end">Add expense</button>
        {error && <p role="alert" className="col-span-2 font-semibold text-accent">{error}</p>}
      </form>}
    </section>
  );
}
