import { createTestDb } from "../test-db";
import { buildRecap, countryOf, dayPlan, JournalRepo, pickDay, recapSummary, tallyCountries, upNext } from "./journal";
import { TripRepo } from "./trips";
import { bindSyncUser, syncOnce } from "../sync/engine";

const place = (name: string, address: string | null) => ({ providerId: null, name, lat: 1, lon: 2, category: null, address });

describe("pickDay", () => {
  const days = ["2027-05-01", "2027-05-02", "2027-05-03"];
  it("finds today, or clamps before and after", () => {
    expect(pickDay(days, "2027-05-02")).toMatchObject({ number: 2, total: 3, status: "during" });
    expect(pickDay(days, "2027-04-20")).toMatchObject({ date: "2027-05-01", status: "before" });
    expect(pickDay(days, "2027-06-01")).toMatchObject({ date: "2027-05-03", number: 3, status: "after" });
    expect(pickDay([], "2027-05-02")).toBeNull();
  });
});

describe("plan order and up next", () => {
  const mk = (id: string, startTime: string | null, done = false, position = 0) => ({ id, tripId: "t", date: "d", title: id, startTime, notes: "", position, done });
  it("sorts timed first, skips done, counts minutes", () => {
    const plan = dayPlan([mk("late", "15:00"), mk("none", null), mk("early", "09:30", true), mk("lunch", "12:30")], "d");
    expect(plan.map((p) => p.id)).toEqual(["early", "lunch", "late", "none"]);
    expect(upNext(plan, "12:00")).toMatchObject({ item: { id: "lunch" }, minutes: 30 });
    expect(upNext(plan, null)?.minutes).toBeNull();
    expect(upNext(plan.map((p) => ({ ...p, done: true })), "12:00")).toBeNull();
  });
});

describe("countries", () => {
  it("reads the last address part and counts trips", () => {
    expect(countryOf("Rua Augusta 1, Lisbon, Portugal")).toBe("Portugal");
    expect(countryOf("Lisbon")).toBeNull();
    expect(countryOf(null)).toBeNull();
    expect(tallyCountries([{ address: "A, Portugal", tripId: "1" }, { address: "B, Portugal", tripId: "1" }, { address: "C, Spain", tripId: "1" }, { address: "D, Portugal", tripId: "2" }]))
      .toEqual([{ country: "Portugal", trips: 2 }, { country: "Spain", trips: 1 }]);
  });
});

describe("JournalRepo", () => {
  it("saves entries with photos, validates, and deletes both", async () => {
    const db = await createTestDb();
    const trips = new TripRepo(db);
    const trip = await trips.createTrip({ title: "T", startDate: "2027-05-01" });
    const j = new JournalRepo(db);
    await expect(j.add(trip.id, "2027-05-01", "  ")).rejects.toThrow(/Write something/);
    await expect(j.add(trip.id, "bad", "x")).rejects.toThrow(/valid date/);
    const id = await j.add(trip.id, "2027-05-01", "Great day");
    await j.addPhoto(trip.id, id, "data:image/jpeg;base64,AAAA");
    await expect(j.addPhoto(trip.id, id, "https://evil/x.png")).rejects.toThrow(/not an image/);
    const [entry] = await j.list(trip.id);
    expect(entry.photoIds).toHaveLength(1);
    expect(await j.photo(entry.photoIds[0])).toContain("base64");
    await j.remove(id);
    expect(await j.list(trip.id)).toEqual([]);
    expect(await j.photo(entry.photoIds[0])).toBeNull();
  });

  it("ticks plans off and counts them in the recap", async () => {
    const db = await createTestDb();
    const trips = new TripRepo(db);
    const trip = await trips.createTrip({ title: "T", startDate: "2027-05-01" });
    await trips.addStop(trip.id, place("Lisbon", "Lisbon, Portugal"), 2);
    const a = await trips.addPlanItem(trip.id, "2027-05-01", "A");
    await trips.addPlanItem(trip.id, "2027-05-01", "B");
    await trips.setPlanItemDone(a.id, true);
    const items = await trips.listPlanItems(trip.id);
    const recap = buildRecap({ startDate: trip.startDate, stops: await trips.listStops(trip.id), items, expenses: [], entries: [] });
    expect(recap).toMatchObject({ days: 3, plansDone: 1, plansTotal: 2, countries: ["Portugal"], spentMinor: 0 });
    expect(recapSummary("T", trip.startDate, recap, (m) => `$${m / 100}`)).toContain("1 of 2 plans done");
  });

  it("syncs journal entries and done flags between devices", async () => {
    const mkRemote = () => {
      const tables = new Map<string, Map<string, Record<string, unknown>>>();
      let seq = 0;
      return {
        async push(t: string, rows: Record<string, unknown>[]) {
          const m = tables.get(t) ?? new Map();
          tables.set(t, m);
          for (const r of rows) m.set(String(r.id), { ...r, seq: ++seq });
        },
        async pull(t: string, after: number) {
          return [...(tables.get(t)?.values() ?? [])].filter((r) => (r.seq as number) > after) as never;
        },
      };
    };
    const remote = mkRemote();
    const a = await createTestDb();
    const b = await createTestDb();
    await bindSyncUser(a, "u");
    await bindSyncUser(b, "u");
    const trips = new TripRepo(a);
    const trip = await trips.createTrip({ title: "T", startDate: "2027-05-01" });
    const item = await trips.addPlanItem(trip.id, "2027-05-01", "A");
    await trips.setPlanItemDone(item.id, true);
    await new JournalRepo(a).add(trip.id, "2027-05-01", "hello");
    await syncOnce(a, remote);
    await syncOnce(b, remote);
    expect((await new TripRepo(b).listPlanItems(trip.id))[0].done).toBe(true);
    expect((await new JournalRepo(b).list(trip.id))[0].body).toBe("hello");
  });
});
