import { createTestDb } from "../test-db";
import { ExtrasRepo } from "../domain/extras";
import { TripRepo } from "../domain/trips";
import { bindSyncUser, syncOnce, type Remote } from "./engine";
import type { Row } from "./tables";

/** In-memory stand-in for the cloud: same last-write-wins rule and seq numbering as the SQL triggers. */
class FakeRemote implements Remote {
  tables = new Map<string, Map<string, Row & { seq: number }>>();
  seq = 0;
  failNextPush = false;
  pushes = 0;
  async push(table: string, rows: Row[]) {
    if (this.failNextPush) {
      this.failNextPush = false;
      throw new Error("offline");
    }
    const t = this.tables.get(table) ?? new Map();
    this.tables.set(table, t);
    for (const r of rows) {
      this.pushes++;
      const old = t.get(String(r.id));
      if (old && Number(r.updated_at) < Number(old.updated_at)) continue;
      t.set(String(r.id), { ...r, seq: ++this.seq });
    }
  }
  async pull(table: string, afterSeq: number, limit: number) {
    return [...(this.tables.get(table)?.values() ?? [])].filter((r) => r.seq > afterSeq).sort((a, b) => a.seq - b.seq).slice(0, limit);
  }
}

async function device() {
  const db = await createTestDb();
  await bindSyncUser(db, "u1");
  return { db, trips: new TripRepo(db), extras: new ExtrasRepo(db) };
}

const place = { providerId: null, name: "Lisbon", lat: 38.7, lon: -9.1, category: null, address: null };

describe("syncOnce", () => {
  it("copies a whole trip from one device to another", async () => {
    const cloud = new FakeRemote();
    const a = await device();
    const b = await device();
    const trip = await a.trips.createTrip({ title: "Portugal", startDate: "2027-05-01" });
    const s1 = await a.trips.addStop(trip.id, place, 2);
    const s2 = await a.trips.addStop(trip.id, { ...place, name: "Porto" }, 3);
    await a.trips.setLeg(trip.id, s1.id, s2.id, "train", null);
    await a.extras.addIdea(trip.id, "Pastel de nata");
    await a.extras.addExpense(trip.id, { description: "Hotel", category: "stay", amountMinor: 10000, currency: "EUR", rate: 1.1 });
    await syncOnce(a.db, cloud);
    await syncOnce(b.db, cloud);
    const [got] = await b.trips.listTrips();
    expect(got.title).toBe("Portugal");
    expect((await b.trips.listStops(trip.id)).map((s) => s.place.name)).toEqual(["Lisbon", "Porto"]);
    expect((await b.extras.listIdeas(trip.id)).map((i) => i.title)).toEqual(["Pastel de nata"]);
    expect((await b.extras.listExpenses(trip.id))[0].homeMinor).toBe(11000);
    expect(await b.trips.listLegs(trip.id)).toHaveLength(1);
  });

  it("propagates edits and deletions both ways", async () => {
    const cloud = new FakeRemote();
    const a = await device();
    const b = await device();
    const trip = await a.trips.createTrip({ title: "Trip", startDate: "2027-05-01" });
    const idea = await a.extras.addIdea(trip.id, "Museum");
    await syncOnce(a.db, cloud);
    await syncOnce(b.db, cloud);
    await b.extras.removeIdea(idea.id);
    await a.extras.addIdea(trip.id, "Beach");
    await syncOnce(b.db, cloud);
    await syncOnce(a.db, cloud);
    await syncOnce(b.db, cloud);
    expect((await a.extras.listIdeas(trip.id)).map((i) => i.title)).toEqual(["Beach"]);
    expect((await b.extras.listIdeas(trip.id)).map((i) => i.title)).toEqual(["Beach"]);
  });

  it("keeps the newer write when two devices edit the same row", async () => {
    const cloud = new FakeRemote();
    const a = await device();
    const b = await device();
    const trip = await a.trips.createTrip({ title: "Old", startDate: "2027-05-01" });
    await syncOnce(a.db, cloud);
    await syncOnce(b.db, cloud);
    await a.db.execute("UPDATE trip SET title = 'From A', updated_at = updated_at + 1000 WHERE id = ?", [trip.id]);
    await b.db.execute("UPDATE trip SET title = 'From B', updated_at = updated_at + 2000 WHERE id = ?", [trip.id]);
    await syncOnce(b.db, cloud);
    await syncOnce(a.db, cloud);
    await syncOnce(b.db, cloud);
    expect((await a.trips.listTrips())[0].title).toBe("From B");
    expect((await b.trips.listTrips())[0].title).toBe("From B");
  });

  it("does not overwrite a newer local edit with an older cloud copy", async () => {
    const cloud = new FakeRemote();
    const a = await device();
    const trip = await a.trips.createTrip({ title: "One", startDate: "2027-05-01" });
    await syncOnce(a.db, cloud);
    await a.db.execute("UPDATE trip SET title = 'Local', updated_at = updated_at + 5000 WHERE id = ?", [trip.id]);
    cloud.failNextPush = true;
    await expect(syncOnce(a.db, cloud)).rejects.toThrow("offline");
    expect((await a.trips.listTrips())[0].title).toBe("Local");
    await syncOnce(a.db, cloud);
    expect(cloud.tables.get("trip")!.get(trip.id)!.title).toBe("Local");
  });

  it("retries edits made offline once the cloud is reachable", async () => {
    const cloud = new FakeRemote();
    const a = await device();
    const trip = await a.trips.createTrip({ title: "T", startDate: "2027-05-01" });
    cloud.failNextPush = true;
    await expect(syncOnce(a.db, cloud)).rejects.toThrow();
    expect(cloud.tables.size).toBe(0);
    const r = await syncOnce(a.db, cloud);
    expect(r.pushed).toBeGreaterThan(0);
    expect(cloud.tables.get("trip")!.has(trip.id)).toBe(true);
  });

  it("settles: a second sync with no changes pushes nothing", async () => {
    const cloud = new FakeRemote();
    const a = await device();
    await a.trips.createTrip({ title: "T", startDate: "2027-05-01" });
    await syncOnce(a.db, cloud);
    const before = cloud.pushes;
    expect(await syncOnce(a.db, cloud)).toEqual({ pushed: 0, pulled: 0 });
    expect(cloud.pushes).toBe(before);
  });

  it("resets cursors when a different account signs in", async () => {
    const cloud = new FakeRemote();
    const a = await device();
    await a.trips.createTrip({ title: "T", startDate: "2027-05-01" });
    await syncOnce(a.db, cloud);
    await bindSyncUser(a.db, "u2");
    const other = new FakeRemote();
    expect((await syncOnce(a.db, other)).pushed).toBeGreaterThan(0);
  });

  it("lets the newer leg win when two devices add one for the same pair of stops", async () => {
    const cloud = new FakeRemote();
    const a = await device();
    const b = await device();
    const trip = await a.trips.createTrip({ title: "T", startDate: "2027-05-01" });
    const s1 = await a.trips.addStop(trip.id, place, 1);
    const s2 = await a.trips.addStop(trip.id, { ...place, name: "Porto" }, 1);
    await syncOnce(a.db, cloud);
    await syncOnce(b.db, cloud);
    await a.trips.setLeg(trip.id, s1.id, s2.id, "train", null);
    await new Promise((r) => setTimeout(r, 5));
    await b.trips.setLeg(trip.id, s1.id, s2.id, "bus", null);
    await syncOnce(a.db, cloud);
    await syncOnce(b.db, cloud);
    await syncOnce(a.db, cloud);
    expect((await a.trips.listLegs(trip.id)).map((l) => l.mode)).toEqual(["bus"]);
    expect((await b.trips.listLegs(trip.id)).map((l) => l.mode)).toEqual(["bus"]);
  });

  it("syncs votes and who paid", async () => {
    const cloud = new FakeRemote();
    const a = await device();
    const b = await device();
    const trip = await a.trips.createTrip({ title: "T", startDate: "2027-05-01" });
    const idea = await a.extras.addIdea(trip.id, "Beach");
    await a.extras.toggleVote(trip.id, idea.id, "ua");
    await a.extras.addExpense(trip.id, { description: "Dinner", category: "food", amountMinor: 5000, currency: "USD", rate: 1, paidBy: "ua" });
    await syncOnce(a.db, cloud);
    await syncOnce(b.db, cloud);
    await b.extras.toggleVote(trip.id, idea.id, "ub");
    await syncOnce(b.db, cloud);
    await syncOnce(a.db, cloud);
    expect((await a.extras.listIdeas(trip.id))[0].votes.sort()).toEqual(["ua", "ub"]);
    expect((await b.extras.listExpenses(trip.id))[0].paidBy).toBe("ua");
  });
});
