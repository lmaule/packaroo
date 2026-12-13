import { pathKm, shortestOrder } from "./optimize";

const p = (lat: number, lon: number) => ({ lat, lon });

describe("shortestOrder", () => {
  it("keeps the first stop and untangles a zig-zag", () => {
    // Points on a line from the start, given out of order.
    const pts = [p(0, 0), p(0, 3), p(0, 1), p(0, 2)];
    const order = shortestOrder(pts);
    expect(order[0]).toBe(0);
    expect(order).toEqual([0, 2, 3, 1]);
  });
  it("never makes the route longer", () => {
    const pts = [p(48.85, 2.35), p(41.9, 12.5), p(52.5, 13.4), p(45.4, 9.2), p(50.8, 4.35), p(40.4, -3.7)];
    const order = shortestOrder(pts);
    expect([...order].sort()).toEqual([0, 1, 2, 3, 4, 5]);
    expect(pathKm(order.map((i) => pts[i]))).toBeLessThanOrEqual(pathKm(pts));
  });
  it("leaves tiny trips alone", () => {
    expect(shortestOrder([])).toEqual([]);
    expect(shortestOrder([p(1, 1), p(2, 2)])).toEqual([0, 1]);
  });
});
