import { vi } from "vitest";
import { parseActivities, resolveActivities } from "./day";
import type { NewPlace } from "../domain/trips";

const at = (name: string, lat: number, lon: number): NewPlace => ({ providerId: null, name, lat, lon, category: null, address: null });
const kyoto = { lat: 35.01, lon: 135.77 };

describe("parseActivities", () => {
  it("keeps valid times, drops bad ones, and defaults the title", () => {
    const out = parseActivities('{"activities":[{"query":"Kinkaku-ji","time":"09:30"},{"query":"Nishiki Market","time":"9am","title":"Lunch"},{"title":"no query"}]}');
    expect(out).toEqual([
      { title: "Kinkaku-ji", query: "Kinkaku-ji", time: "09:30", why: "" },
      { title: "Lunch", query: "Nishiki Market", time: null, why: "" },
    ]);
  });
  it("rejects unreadable or empty replies", () => {
    expect(() => parseActivities("nope")).toThrow(/day plan/);
    expect(() => parseActivities('{"activities":[]}')).toThrow(/usable/);
  });
});

describe("resolveActivities", () => {
  it("rejects a same-named place in another country", async () => {
    const search = vi.fn(async (q: string) => (q === "Temple" ? [at("Temple, Texas", 31.1, -97.3), at("Temple, Kyoto", 35.02, 135.75)] : q === "Far" ? [at("Far away", 48.8, 2.3)] : []));
    const out = await resolveActivities(
      [{ title: "a", query: "Temple", time: null, why: "" }, { title: "b", query: "Far", time: null, why: "" }, { title: "c", query: "Nothing", time: null, why: "" }],
      kyoto, search,
    );
    expect(out.map((d) => d.place?.name ?? null)).toEqual(["Temple, Kyoto", null, null]);
  });
});
