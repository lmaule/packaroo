import { createTestDb } from "../test-db";
import { TripRepo } from "./trips";
import { ExtrasRepo, parseAmount, totalsByCategory } from "./extras";

async function setup() {
  const db = await createTestDb();
  const trips = new TripRepo(db);
  const trip = await trips.createTrip({ title: "T", startDate: "2027-05-01" });
  return { extras: new ExtrasRepo(db), trip };
}

describe("parseAmount", () => {
  it("parses decimals into minor units", () => {
    expect(parseAmount("12.50")).toBe(1250);
    expect(parseAmount(" 7,5 ")).toBe(750);
    expect(parseAmount("3")).toBe(300);
  });
  it("rejects bad input", () => {
    for (const bad of ["", "abc", "-4", "0", "1.234", "1e3"]) expect(() => parseAmount(bad)).toThrow();
  });
});

describe("ExtrasRepo", () => {
  it("adds and removes ideas, rejecting empty titles", async () => {
    const { extras, trip } = await setup();
    const i = await extras.addIdea(trip.id, " Eiffel Tower ");
    expect((await extras.listIdeas(trip.id)).map((x) => x.title)).toEqual(["Eiffel Tower"]);
    await extras.removeIdea(i.id);
    expect(await extras.listIdeas(trip.id)).toEqual([]);
    await expect(extras.addIdea(trip.id, " ")).rejects.toThrow(/title/i);
  });

  it("converts expenses to home currency and totals by category", async () => {
    const { extras, trip } = await setup();
    await extras.addExpense(trip.id, { description: "Hotel", category: "stay", amountMinor: 10000, currency: "eur", rate: 1.1 });
    await extras.addExpense(trip.id, { description: "Taxi", category: "transport", amountMinor: 2000, currency: "USD", rate: 1 });
    await extras.addExpense(trip.id, { description: "Hotel 2", category: "stay", amountMinor: 5000, currency: "EUR", rate: 1.1 });
    const list = await extras.listExpenses(trip.id);
    expect(list[0]).toMatchObject({ currency: "EUR", homeMinor: 11000 });
    expect(totalsByCategory(list)).toEqual({ total: 18500, byCategory: { stay: 16500, transport: 2000 } });
  });

  it("validates expense fields", async () => {
    const { extras, trip } = await setup();
    const ok = { description: "x", category: "food" as const, amountMinor: 100, currency: "USD", rate: 1 };
    await expect(extras.addExpense(trip.id, { ...ok, currency: "dollars" })).rejects.toThrow(/currency/i);
    await expect(extras.addExpense(trip.id, { ...ok, rate: 0 })).rejects.toThrow(/rate/i);
    await expect(extras.addExpense(trip.id, { ...ok, amountMinor: 0 })).rejects.toThrow(/amount/i);
    await expect(extras.addExpense(trip.id, { ...ok, category: "bogus" as never })).rejects.toThrow(/category/i);
  });
});
