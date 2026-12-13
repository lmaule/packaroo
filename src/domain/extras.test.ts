import { createTestDb } from "../test-db";
import { TripRepo } from "./trips";
import { ExtrasRepo, PACKING_DEFAULTS, parseAmount, totalsByCategory } from "./extras";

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

describe("packing and bookings", () => {
  it("keeps packing order, toggles and removes items", async () => {
    const { extras, trip } = await setup();
    await extras.addPacking(trip.id, "Passport");
    await extras.addPacking(trip.id, "Charger");
    let list = await extras.listPacking(trip.id);
    expect(list.map((i) => [i.label, i.checked])).toEqual([["Passport", false], ["Charger", false]]);
    await extras.setPacked(list[0].id, true);
    await extras.removePacking(list[1].id);
    list = await extras.listPacking(trip.id);
    expect(list).toHaveLength(1);
    expect(list[0].checked).toBe(true);
    await expect(extras.addPacking(trip.id, "  ")).rejects.toThrow(/title/i);
  });

  it("seeds default categories, adds custom ones and deletes any of them with their items", async () => {
    const { extras, trip } = await setup();
    await extras.seedPackingDefaults(trip.id);
    let cats = await extras.listPackingCategories(trip.id);
    expect(cats.map((c) => c.name)).toEqual(PACKING_DEFAULTS.map((d) => d.name));
    const total = PACKING_DEFAULTS.reduce((n, d) => n + d.items.length, 0);
    expect(await extras.listPacking(trip.id)).toHaveLength(total);

    const beach = await extras.addPackingCategory(trip.id, " Beach ", "beach");
    await extras.addPacking(trip.id, "Snorkel", beach.id);
    await expect(extras.addPackingCategory(trip.id, "beach", "beach")).rejects.toThrow(/already/i);
    await expect(extras.addPackingCategory(trip.id, "  ", "beach")).rejects.toThrow(/title/i);
    await expect(extras.addPackingCategory(trip.id, "X", "nope" as never)).rejects.toThrow(/icon/i);

    await extras.removePackingCategory(trip.id, cats[0].id); // a default
    await extras.removePackingCategory(trip.id, beach.id); // a custom one
    cats = await extras.listPackingCategories(trip.id);
    expect(cats.map((c) => c.name)).not.toContain("Clothing");
    expect(cats.map((c) => c.name)).not.toContain("Beach");
    const left = await extras.listPacking(trip.id);
    expect(left).toHaveLength(total - PACKING_DEFAULTS[0].items.length);
    expect(left.some((i) => i.label === "Snorkel")).toBe(false);
    // A deleted default can be added back.
    await extras.addPackingCategory(trip.id, "Clothing", "clothing", PACKING_DEFAULTS[0].items);
    expect(await extras.listPacking(trip.id)).toHaveLength(total);
  });

  it("keeps items without a category and removes them as the Other group", async () => {
    const { extras, trip } = await setup();
    await extras.addPacking(trip.id, "Umbrella");
    expect((await extras.listPacking(trip.id))[0].categoryId).toBeNull();
    await extras.removePackingCategory(trip.id, null);
    expect(await extras.listPacking(trip.id)).toEqual([]);
  });

  it("lists bookings by date with undated last and validates input", async () => {
    const { extras, trip } = await setup();
    await extras.addBooking(trip.id, { kind: "stay", title: "Hotel", date: null, confirmation: "" });
    await extras.addBooking(trip.id, { kind: "flight", title: "LHR-CDG", date: "2027-05-01", confirmation: " ABC123 " });
    const list = await extras.listBookings(trip.id);
    expect(list.map((b) => b.title)).toEqual(["LHR-CDG", "Hotel"]);
    expect(list[0].confirmation).toBe("ABC123");
    await expect(extras.addBooking(trip.id, { kind: "stay", title: "x", date: "May", confirmation: "" })).rejects.toThrow(/date/i);
    await expect(extras.addBooking(trip.id, { kind: "boat" as never, title: "x", date: null, confirmation: "" })).rejects.toThrow(/type/i);
    await extras.removeBooking(list[0].id);
    expect(await extras.listBookings(trip.id)).toHaveLength(1);
  });
});
