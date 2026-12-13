import { parsePhoton } from "./geocode";

describe("parsePhoton", () => {
  it("maps features and skips malformed ones", () => {
    const out = parsePhoton({
      features: [
        { geometry: { coordinates: [2.35, 48.85] }, properties: { name: "Paris", osm_type: "R", osm_id: 7444, country: "France", osm_value: "city" } },
        { geometry: { coordinates: [1, 2] }, properties: {} },
        { properties: { name: "No geometry" } },
      ],
    });
    expect(out).toEqual([{ providerId: "osm:R7444", name: "Paris", lon: 2.35, lat: 48.85, category: "city", address: "France" }]);
  });
  it("returns an empty list for unexpected payloads", () => {
    expect(parsePhoton(null)).toEqual([]);
    expect(parsePhoton({ features: "x" })).toEqual([]);
  });
});

describe("distanceKm", () => {
  it("measures roughly Paris to London", async () => {
    const { distanceKm } = await import("./geocode");
    const d = distanceKm({ lat: 48.8566, lon: 2.3522 }, { lat: 51.5074, lon: -0.1278 });
    expect(d).toBeGreaterThan(335);
    expect(d).toBeLessThan(350);
  });
});
