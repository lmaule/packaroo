import { createTestDb } from "../test-db";
import { ExtrasRepo } from "../domain/extras";
import { TripRepo } from "../domain/trips";
import { buildBackup, parseBackup, restoreBackup } from "./backup";
import { buildIcs, fold, icsText } from "./calendar";
import { buildPrintableHtml } from "./printable";

const place = { providerId: null, name: "Lisbon", lat: 38.7, lon: -9.1, category: null, address: null };

async function seeded() {
  const db = await createTestDb();
  const trips = new TripRepo(db);
  const extras = new ExtrasRepo(db);
  const trip = await trips.createTrip({ title: "Portugal <3", startDate: "2027-05-01" });
  const stop = await trips.addStop(trip.id, place, 2);
  await trips.addPlanItem(trip.id, "2027-05-01", "Tram; 28", "09:30");
  return { db, trips, extras, trip, stop };
}

describe("backup", () => {
  it("round-trips into an empty database", async () => {
    const { db, trip } = await seeded();
    const text = JSON.stringify(await buildBackup(db));
    const fresh = await createTestDb();
    const n = await restoreBackup(fresh, parseBackup(text));
    expect(n).toBeGreaterThan(0);
    expect((await new TripRepo(fresh).listTrips()).map((t) => t.id)).toEqual([trip.id]);
    expect(await new TripRepo(fresh).listStops(trip.id)).toHaveLength(1);
  });

  it("never overwrites newer local work", async () => {
    const { db, trips, trip } = await seeded();
    const backup = await buildBackup(db);
    await db.execute("UPDATE trip SET title = 'Newer', updated_at = updated_at + 10 WHERE id = ?", [trip.id]);
    expect(await restoreBackup(db, backup)).toBe(0);
    expect((await trips.listTrips())[0].title).toBe("Newer");
  });

  it("rejects files that are not backups", () => {
    expect(() => parseBackup("nope")).toThrow(/not a Packaroo backup/);
    expect(() => parseBackup('{"format":"other"}')).toThrow(/not a Packaroo backup/);
    expect(() => parseBackup('{"format":"packaroo-backup","version":99,"tables":{}}')).toThrow(/newer version/);
  });
});

describe("calendar", () => {
  it("escapes text and folds long lines", () => {
    expect(icsText("a,b;c\nd")).toBe("a\\,b\;c\\nd");
    const folded = fold("X:" + "é".repeat(80));
    for (const l of folded.split("\r\n")) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
  });

  it("builds stay, timed and all-day events", async () => {
    const { trips, extras, trip } = await seeded();
    await trips.addPlanItem(trip.id, "2027-05-02", "Museum");
    await extras.addBooking(trip.id, { kind: "stay", title: "Hotel", date: "2027-05-01", confirmation: "ABC" });
    const ics = buildIcs(trip, await trips.listStops(trip.id), await trips.listPlanItems(trip.id), await extras.listBookings(trip.id), new Date("2027-01-01T00:00:00Z"));
    expect(ics).toContain("SUMMARY:Stay in Lisbon");
    expect(ics).toContain("DTSTART;VALUE=DATE:20270501\r\nDTEND;VALUE=DATE:20270503");
    expect(ics).toContain("DTSTART:20270501T093000");
    expect(ics).toContain("SUMMARY:Tram\; 28");
    expect(ics).toContain("DTSTART;VALUE=DATE:20270502\r\nDTEND;VALUE=DATE:20270503");
    expect(ics).toContain("DESCRIPTION:Confirmation: ABC");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
});

describe("printable itinerary", () => {
  it("escapes HTML and lists each day", async () => {
    const { trips, trip } = await seeded();
    const html = buildPrintableHtml(trip, await trips.listStops(trip.id), await trips.listPlanItems(trip.id), []);
    expect(html).toContain("Portugal &lt;3");
    expect(html).toContain("Day 1");
    expect(html).toContain("Tram; 28");
    expect(html).not.toContain("<3");
  });
});
