import { distanceKm } from "./geocode";

interface Point {
  lat: number;
  lon: number;
}

export function pathKm(points: Point[]): number {
  let km = 0;
  for (let i = 1; i < points.length; i++) km += distanceKm(points[i - 1], points[i]);
  return km;
}

/**
 * Orders points to shorten the straight-line route, keeping the first point where it is (the trip's start).
 * Nearest neighbour followed by 2-opt improvement. Returns indexes into the input.
 */
export function shortestOrder(points: Point[]): number[] {
  const n = points.length;
  if (n <= 2) return points.map((_, i) => i);
  const order = [0];
  const left = new Set(Array.from({ length: n - 1 }, (_, i) => i + 1));
  while (left.size) {
    const last = points[order[order.length - 1]];
    let best = -1;
    let bestD = Infinity;
    for (const i of left) {
      const d = distanceKm(last, points[i]);
      if (d < bestD) { bestD = d; best = i; }
    }
    order.push(best);
    left.delete(best);
  }
  let improved = true;
  while (improved) {
    improved = false;
    for (let i = 1; i < n - 1; i++) {
      for (let j = i + 1; j < n; j++) {
        const candidate = [...order.slice(0, i), ...order.slice(i, j + 1).reverse(), ...order.slice(j + 1)];
        if (pathKm(candidate.map((k) => points[k])) < pathKm(order.map((k) => points[k])) - 1e-9) {
          order.splice(0, n, ...candidate);
          improved = true;
        }
      }
    }
  }
  return order;
}
