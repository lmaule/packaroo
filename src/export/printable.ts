import { formatDate, tripDays } from "../domain/dates";
import type { Booking } from "../domain/extras";
import type { PlanItem, Stop, Trip } from "../domain/trips";

export function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** A self-contained, print-friendly itinerary page. Printing it to PDF is how the trip is exported as a PDF. */
export function buildPrintableHtml(trip: Trip, stops: Stop[], items: PlanItem[], bookings: Booking[]): string {
  const byId = new Map(stops.map((s) => [s.id, s]));
  const days = tripDays(trip.startDate, stops);
  const body = days.length
    ? days
        .map((d, n) => {
          const list = items.filter((i) => i.date === d.date).sort((a, b) => (a.startTime ?? "99").localeCompare(b.startTime ?? "99") || a.position - b.position);
          const where = d.stopId ? byId.get(d.stopId)?.place.name ?? "" : "";
          const dated = bookings.filter((b) => b.date === d.date);
          return `<section><h2>Day ${n + 1} · ${esc(formatDate(d.date))}${where ? ` · ${esc(where)}` : ""}</h2><ul>${
            list.map((i) => `<li>${i.startTime ? `<b>${esc(i.startTime)}</b> ` : ""}${esc(i.title)}${i.notes ? `<br><small>${esc(i.notes)}</small>` : ""}</li>`).join("") +
            dated.map((b) => `<li><b>${esc(b.kind)}</b> ${esc(b.title)}${b.confirmation ? ` <small>Ref ${esc(b.confirmation)}</small>` : ""}</li>`).join("") ||
            "<li><small>Nothing planned</small></li>"
          }</ul></section>`;
        })
        .join("")
    : "<p>No stops yet.</p>";
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(trip.title)}</title><style>
body{font:14px/1.5 system-ui,sans-serif;color:#1c1917;margin:32px}h1{margin:0 0 4px}h2{font-size:15px;margin:18px 0 4px;border-bottom:1px solid #d6d3d1}
ul{margin:0;padding-left:18px}li{margin:3px 0}small{color:#57534e}section{break-inside:avoid}</style></head>
<body><h1>${esc(trip.title)}</h1><small>Starts ${esc(formatDate(trip.startDate))}</small>${body}</body></html>`;
}

/** Opens the system print dialog (which offers "Save as PDF") for an HTML page, using a hidden frame. */
export function printHtml(html: string): void {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0";
  frame.srcdoc = html;
  frame.onload = () => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    setTimeout(() => frame.remove(), 60_000);
  };
  document.body.appendChild(frame);
}

/** Saves text as a file through the browser download mechanism of the webview. */
export function downloadText(name: string, text: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
