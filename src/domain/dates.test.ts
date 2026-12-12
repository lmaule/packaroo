import { addDays, formatDate, formatRange, stopArrivals, tripDays } from "./dates";

describe("dates", () => {
  it("adds days across month and leap-year boundaries", () => {
    expect(addDays("2028-02-28", 2)).toBe("2028-03-01");
    expect(addDays("2027-12-31", 1)).toBe("2028-01-01");
  });
  it("rejects invalid dates", () => {
    expect(() => addDays("nope", 1)).toThrow();
    expect(() => addDays("2027-13-40", 1)).toThrow();
  });
  it("chains stop arrivals by nights", () => {
    const m = stopArrivals("2027-05-01", [{ id: "a", nights: 3 }, { id: "b", nights: 0 }, { id: "c", nights: 2 }]);
    expect([...m.values()]).toEqual(["2027-05-01", "2027-05-04", "2027-05-04"]);
  });
  it("lists every day, giving the departure day to the last stop", () => {
    const days = tripDays("2027-05-01", [{ id: "a", nights: 2 }, { id: "b", nights: 1 }]);
    expect(days).toEqual([
      { date: "2027-05-01", stopId: "a" },
      { date: "2027-05-02", stopId: "a" },
      { date: "2027-05-03", stopId: "b" },
      { date: "2027-05-04", stopId: "b" },
    ]);
  });
  it("returns no days without stops", () => {
    expect(tripDays("2027-05-01", [])).toEqual([]);
  });
  it("formats friendly dates", () => {
    expect(formatDate("2027-08-01", "en-GB")).toBe("Sun 1 Aug");
    expect(formatRange("2027-08-01", "2027-08-05", "en-GB")).toBe("1 Aug – 5 Aug");
    expect(formatRange("2027-08-01", "2027-08-01", "en-GB")).toBe("1 Aug");
  });
});
