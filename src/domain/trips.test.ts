import { createTestDb } from "../test-db";
import { migrate } from "../db/migrate";
import { TripRepo } from "./trips";

const paris = { providerId: "osm:N1", name: "Paris", lat: 48.85, lon: 2.35, category: "city", address: "France" };
const rome = { providerId: null, name: "Rome", lat: 41.9, lon: 12.5, category: null, address: null };

async function setup() {
  const db = await createTestDb();
  return { db, repo: new TripRepo(db) };
}

describe("TripRepo", () => {
  it("creates and lists trips, rejecting bad input", async () => {
    const { repo } = await setup();
    await repo.createTrip({ title: "  Italy  ", startDate: "2027-05-01" });
    expect((await repo.listTrips()).map((t) => t.title)).toEqual(["Italy"]);
    await expect(repo.createTrip({ title: "  ", startDate: "2027-05-01" })).rejects.toThrow(/title/i);
    await expect(repo.createTrip({ title: "x", startDate: "May 1" })).rejects.toThrow(/date/i);
  });

  it("soft-deletes trips", async () => {
    const { repo } = await setup();
    const t = await repo.createTrip({ title: "Gone", startDate: "2027-05-01" });
    await repo.deleteTrip(t.id);
    expect(await repo.listTrips()).toEqual([]);
  });

  it("keeps stops ordered, supports nights edits, removal and reorder", async () => {
    const { repo } = await setup();
    const t = await repo.createTrip({ title: "T", startDate: "2027-05-01" });
    const a = await repo.addStop(t.id, paris, 3);
    const b = await repo.addStop(t.id, rome, 2);
    expect((await repo.listStops(t.id)).map((s) => s.place.name)).toEqual(["Paris", "Rome"]);
    await repo.setNights(a.id, 5);
    await repo.reorderStops(t.id, [b.id, a.id]);
    const stops = await repo.listStops(t.id);
    expect(stops.map((s) => [s.place.name, s.nights])).toEqual([["Rome", 2], ["Paris", 5]]);
    await repo.removeStop(b.id);
    expect((await repo.listStops(t.id)).map((s) => s.place.name)).toEqual(["Paris"]);
  });

  it("validates nights and coordinates", async () => {
    const { repo } = await setup();
    const t = await repo.createTrip({ title: "T", startDate: "2027-05-01" });
    await expect(repo.addStop(t.id, paris, -1)).rejects.toThrow(/nights/i);
    await expect(repo.addStop(t.id, paris, 1.5)).rejects.toThrow(/nights/i);
    await expect(repo.addStop(t.id, { ...paris, lat: 91 }, 1)).rejects.toThrow(/coordinates/i);
  });

  it("stores plan items per day in order and validates time", async () => {
    const { repo } = await setup();
    const t = await repo.createTrip({ title: "T", startDate: "2027-05-01" });
    await repo.addPlanItem(t.id, "2027-05-02", "Louvre", "09:30");
    await repo.addPlanItem(t.id, "2027-05-02", "Dinner");
    const items = await repo.listPlanItems(t.id);
    expect(items.map((i) => [i.title, i.position])).toEqual([["Louvre", 0], ["Dinner", 1]]);
    await expect(repo.addPlanItem(t.id, "2027-05-02", "x", "25:00")).rejects.toThrow(/time/i);
    await repo.removePlanItem(items[0].id);
    expect(await repo.listPlanItems(t.id)).toHaveLength(1);
  });

  it("survives a restart: migrating an already-migrated database is a no-op", async () => {
    const { db, repo } = await setup();
    await repo.createTrip({ title: "Keep", startDate: "2027-05-01" });
    await migrate(db);
    expect(await repo.listTrips()).toHaveLength(1);
  });
});
