import { createTestDb } from "../test-db";
import { TripRepo } from "./trips";
import { ExtrasRepo, computeBalances, settleUp, type Expense, type Member } from "./extras";

const members: Member[] = [{ userId: "a", email: "a@x" }, { userId: "b", email: "b@x" }, { userId: "c", email: "c@x" }];
const exp = (paidBy: string | null, homeMinor: number): Expense => ({ id: "e", tripId: "t", description: "x", category: "food", amountMinor: homeMinor, currency: "USD", rate: 1, homeMinor, paidBy });

describe("balances", () => {
  it("splits equally and shares always add up", () => {
    const net = computeBalances([exp("a", 1000)], members);
    expect(Object.values(net).reduce((x, y) => x + y, 0)).toBe(0);
    expect(net.a).toBe(1000 - 334);
    expect(net.b + net.c).toBe(-666);
  });
  it("ignores expenses with no payer", () => {
    expect(computeBalances([exp(null, 500)], members)).toEqual({ a: 0, b: 0, c: 0 });
  });
  it("settles with the fewest sensible payments", () => {
    const t = settleUp(computeBalances([exp("a", 3000)], members));
    expect(t).toEqual([{ from: "b", to: "a", minor: 1000 }, { from: "c", to: "a", minor: 1000 }]);
    expect(settleUp({ a: 0, b: 0 })).toEqual([]);
  });
});

describe("votes", () => {
  it("toggles one vote per person and counts distinct people", async () => {
    const db = await createTestDb();
    const trip = await new TripRepo(db).createTrip({ title: "T", startDate: "2027-05-01" });
    const x = new ExtrasRepo(db);
    const idea = await x.addIdea(trip.id, "Beach");
    await x.toggleVote(trip.id, idea.id, "a");
    await x.toggleVote(trip.id, idea.id, "b");
    expect((await x.listIdeas(trip.id))[0].votes.sort()).toEqual(["a", "b"]);
    await x.toggleVote(trip.id, idea.id, "a");
    expect((await x.listIdeas(trip.id))[0].votes).toEqual(["b"]);
    await x.toggleVote(trip.id, idea.id, "a");
    expect((await x.listIdeas(trip.id))[0].votes.sort()).toEqual(["a", "b"]);
  });
});
