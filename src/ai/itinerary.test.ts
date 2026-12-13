import { vi } from "vitest";
import { buildPrompt, draftRoute, parseSuggestions, resolveSuggestions } from "./itinerary";
import type { NewPlace } from "../domain/trips";

const place = (name: string): NewPlace => ({ providerId: null, name, lat: 1, lon: 2, category: "city", address: null });

describe("parseSuggestions", () => {
  it("reads JSON inside code fences and drops malformed stops", () => {
    const text = '```json\n{"stops":[{"query":"Kyoto, Japan","nights":3.2,"why":"Temples"},{"query":"","nights":2},{"query":"X","nights":-1},{"nights":2}]}\n```';
    expect(parseSuggestions(text)).toEqual([{ query: "Kyoto, Japan", nights: 3, why: "Temples" }]);
  });
  it("rejects replies with no usable route", () => {
    expect(() => parseSuggestions("Sure! Here is a plan")).toThrow(/route/);
    expect(() => parseSuggestions('{"stops":[]}')).toThrow(/usable/);
    expect(() => parseSuggestions("{bad json}")).toThrow(/route/);
  });
  it("caps the number of stops", () => {
    const stops = Array.from({ length: 30 }, (_, i) => ({ query: `P${i}`, nights: 1 }));
    expect(parseSuggestions(JSON.stringify({ stops }))).toHaveLength(12);
  });
});

describe("resolveSuggestions", () => {
  it("keeps a place only when the map finds it, so nothing is invented", async () => {
    const search = vi.fn(async (q: string) => (q === "Atlantis" ? [] : q === "Boom" ? Promise.reject(new Error("net")) : [place(q)]));
    const out = await resolveSuggestions([{ query: "Rome, Italy", nights: 2, why: "" }, { query: "Atlantis", nights: 1, why: "" }, { query: "Boom", nights: 1, why: "" }], search);
    expect(out.map((d) => d.place?.name ?? null)).toEqual(["Rome, Italy", null, null]);
  });
});

describe("buildPrompt and draftRoute", () => {
  it("mentions existing stops and the nights", () => {
    const p = buildPrompt({ wish: "food", totalNights: 7, alreadyThere: ["Paris"] });
    expect(p).toContain("7 nights");
    expect(p).toContain("Paris");
  });
  it("goes from wishes to resolved drafts", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ content: [{ type: "text", text: '{"stops":[{"query":"Lisbon, Portugal","nights":4,"why":"Trams"}]}' }] })));
    const out = await draftRoute("k", { wish: "", totalNights: 4, alreadyThere: [] }, async (q) => [place(q)], f as unknown as typeof fetch);
    expect(out[0].place?.name).toBe("Lisbon, Portugal");
  });
});
