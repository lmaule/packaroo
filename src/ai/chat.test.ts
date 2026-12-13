import { vi } from "vitest";
import { askAboutTrip, recentMessages, summarizeTrip } from "./chat";
import type { Stop, Trip } from "../domain/trips";

const trip: Trip = { id: "t", title: "Japan", startDate: "2027-04-01", homeCurrency: "USD" };
const stop = (id: string, name: string, nights: number, position: number): Stop => ({ id, tripId: "t", nights, position, place: { id: "p" + id, providerId: null, name, lat: 0, lon: 0, category: null, address: null } });

describe("summarizeTrip", () => {
  it("lists stops with dates, plans and bookings but never confirmation codes", () => {
    const text = summarizeTrip(trip, [stop("a", "Tokyo", 3, 0), stop("b", "Kyoto", 2, 1)],
      [{ id: "i", tripId: "t", date: "2027-04-02", title: "teamLab", startTime: "10:00", notes: "", position: 0, done: false }],
      [{ id: "b", tripId: "t", kind: "stay", title: "Hotel Gracery", date: "2027-04-01", confirmation: "SECRET123" }]);
    expect(text).toContain("Stop: Tokyo, 2027-04-01 to 2027-04-04, 3 nights");
    expect(text).toContain("Stop: Kyoto, 2027-04-04 to 2027-04-06, 2 nights");
    expect(text).toContain("Plan 2027-04-02 10:00: teamLab");
    expect(text).toContain("Hotel Gracery");
    expect(text).not.toContain("SECRET123");
  });
});

describe("recentMessages", () => {
  it("keeps the latest turns and starts with the user", () => {
    const h = Array.from({ length: 20 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: String(i) }) as const);
    const out = recentMessages([...h]);
    expect(out.length).toBeLessThanOrEqual(12);
    expect(out[0].role).toBe("user");
    expect(out.at(-1)?.content).toBe("19");
  });
});

describe("askAboutTrip", () => {
  it("sends the trip in the system prompt and returns the answer", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ content: [{ type: "text", text: "Go early." }] })));
    const out = await askAboutTrip("k", "Trip: Japan", [{ role: "user", content: "When to visit teamLab?" }], f as unknown as typeof fetch);
    expect(out).toBe("Go early.");
    const body = JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.system).toContain("Trip: Japan");
    expect(body.messages).toEqual([{ role: "user", content: "When to visit teamLab?" }]);
  });
});
