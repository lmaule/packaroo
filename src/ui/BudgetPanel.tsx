import { useCallback, useEffect, useState } from "react";
import { CURRENCIES, EXPENSE_CATEGORIES, ExtrasRepo, formatMinor, parseAmount, totalsByCategory } from "../domain/extras";
import type { Expense, ExpenseCategory } from "../domain/extras";
import type { Trip, TripRepo } from "../domain/trips";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function BudgetPanel({ repo, trip, version }: { version?: number; repo: TripRepo; trip: Trip }) {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState(trip.homeCurrency);
  const [rate, setRate] = useState("1");
  const [category, setCategory] = useState<ExpenseCategory>("food");
  const [error, setError] = useState<string | null>(null);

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
      setError(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add the expense.");
    }
  }

  const home = trip.homeCurrency;
  const { total, byCategory } = totalsByCategory(expenses);
  const sameCurrency = currency.trim().toUpperCase() === home;

  return (
    <section aria-label="Budget" className="flex flex-col gap-2">
      <h2 className="mb-1 text-[22px] font-bold leading-tight">Budget</h2>
      <p className="text-sm">Total spent: <strong>{formatMinor(total, home)}</strong></p>
      {Object.keys(byCategory).length > 0 && (
        <ul className="text-sm text-ink-soft">
          {EXPENSE_CATEGORIES.filter((c) => byCategory[c]).map((c) => <li key={c}>{cap(c)}: {formatMinor(byCategory[c]!, home)}</li>)}
        </ul>
      )}
      <ul className="flex flex-col gap-1">
        {expenses.map((x) => (
          <li key={x.id} className="flex items-center justify-between text-sm">
            <span>{x.description} <span className="text-ink-soft">({cap(x.category)})</span></span>
            <span className="flex items-center">
              {formatMinor(x.amountMinor, x.currency)}
              <button type="button" aria-label={`Remove expense ${x.description}`} onClick={async () => { await new ExtrasRepo(repo.db).removeExpense(x.id); load(); }} className="btn btn-quiet">✕</button>
            </span>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="grid grid-cols-2 gap-2 text-sm">
        <label className="col-span-2 label">Expense
          <input value={description} onChange={(e) => setDescription(e.target.value)} className="field" /></label>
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
            {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{cap(c)}</option>)}
          </select></label>
        <button type="submit" className="btn btn-primary self-end">Add expense</button>
        {error && <p role="alert" className="col-span-2 font-semibold text-accent">{error}</p>}
      </form>
    </section>
  );
}
