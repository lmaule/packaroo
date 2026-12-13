import { nextTip } from "./tips";
import type { Leg, PlanItem, Stop } from "./trips";

const place = { id: "p", providerId: null, lat: 0, lon: 0, category: null, address: null };
const stop = (id: string, name: string, nights: number): Stop => ({ id, tripId: "t", nights, position: 0, place: { ...place, name } });
const a = stop("a", "Hanoi", 1);
const b = stop("b", "Hue", 1);
const leg: Leg = { id: "l", tripId: "t", fromStopId: "a", toStopId: "b", mode: "train", departTime: null, notes: "" };
const item = (date: string): PlanItem => ({ id: date, tripId: "t", date, title: "x", startTime: null, notes: "", position: 0, done: false });
const base = { startDate: "2027-08-01", stops: [a, b], legs: [leg], items: [], packing: [] };

describe("nextTip", () => {
  it("has nothing to say for a new empty trip", () => {
    expect(nextTip({ ...base, stops: [], legs: [] })).toBeNull();
  });
  it("asks about missing transport first", () => {
    expect(nextTip({ ...base, legs: [] })?.text).toBe("How are you getting from Hanoi to Hue?");
  });
  it("counts days with nothing planned", () => {
    expect(nextTip({ ...base, items: [item("2027-08-01")] })?.text).toBe("2 days have nothing planned yet.");
    expect(nextTip({ ...base, items: [item("2027-08-01"), item("2027-08-02")] })?.text).toBe("1 day has nothing planned yet.");
  });
  it("then reminds about packing, then goes quiet", () => {
    const items = ["2027-08-01", "2027-08-02", "2027-08-03"].map(item);
    const packing = [{ id: "1", tripId: "t", label: "Passport", checked: false, categoryId: null }];
    expect(nextTip({ ...base, items, packing })?.tab).toBe("packing");
    expect(nextTip({ ...base, items, packing: [{ ...packing[0], checked: true }] })).toBeNull();
  });
});
