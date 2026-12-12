import { useCallback, useEffect, useState } from "react";
import { CURRENCIES, EXPENSE_CATEGORIES, ExtrasRepo, formatMinor, parseAmount, totalsByCategory } from "../domain/extras";
import type { Expense, ExpenseCategory } from "../domain/extras";
import type { Trip, TripRepo } from "../domain/trips";

export function BudgetPanel({ repo, trip }: { repo: TripRepo; trip: Trip }) {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState(trip.homeCurrency);
  const [rate, setRate] = useState("1");
  const [category, setCategory] = useState<ExpenseCategory>("food");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => new ExtrasRepo(repo.db).listExpenses(trip.id).then(setExpenses), [repo, trip.id]);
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
      <h3 className="font-bold">Budget</h3>
      <p className="text-sm">Total spent: <strong>{formatMinor(total, home)}</strong></p>
      {Object.keys(byCategory).length > 0 && (
        <ul className="text-sm text-ink-soft">
          {EXPENSE_CATEGORIES.filter((c) => byCategory[c]).map((c) => <li key={c}>{c}: {formatMinor(byCategory[c]!, home)}</li>)}
        </ul>
      )}
      <ul className="flex flex-col gap-1">
        {expenses.map((x) => (
          <li key={x.id} className="flex items-center justify-between text-sm">
            <span>{x.description} <span className="text-ink-soft">({x.category})</span></span>
            <span className="flex items-center">
              {formatMinor(x.amountMinor, x.currency)}
              <button type="button" aria-label={`Remove expense ${x.description}`} onClick={async () => { await new ExtrasRepo(repo.db).removeExpense(x.id); load(); }} className="px-2 text-ink-soft">✕</button>
            </span>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="grid grid-cols-2 gap-2 text-sm">
        <label className="col-span-2 flex flex-col gap-1 font-semibold">Expense
          <input value={description} onChange={(e) => setDescription(e.target.value)} className="rounded-lg border border-ink-soft/40 px-2 py-1 font-normal" /></label>
        <label className="flex flex-col gap-1 font-semibold">Amount
          <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="rounded-lg border border-ink-soft/40 px-2 py-1 font-normal" /></label>
        <label className="flex flex-col gap-1 font-semibold">Currency
          <input list="currency-codes" value={currency} maxLength={3} onChange={(e) => setCurrency(e.target.value.toUpperCase())} className="rounded-lg border border-ink-soft/40 px-2 py-1 font-normal" /></label>
        <datalist id="currency-codes">{CURRENCIES.map((c) => <option key={c} value={c} />)}</datalist>
        {!sameCurrency && (
          <label className="col-span-2 flex flex-col gap-1 font-semibold">Rate: 1 {currency || "?"} in {home}
            <input inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} className="rounded-lg border border-ink-soft/40 px-2 py-1 font-normal" /></label>
        )}
        <label className="flex flex-col gap-1 font-semibold">Category
          <select value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)} className="rounded-lg border border-ink-soft/40 px-2 py-1 font-normal">
            {EXPENSE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select></label>
        <button type="submit" className="self-end rounded-xl bg-accent px-3 py-2 font-semibold text-on-accent">Add expense</button>
        {error && <p role="alert" className="col-span-2 font-semibold text-accent">{error}</p>}
      </form>
    </section>
  );
}
