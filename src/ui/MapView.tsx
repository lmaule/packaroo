import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
// maplibre 6 ships its worker as a separate file; bundlers cannot find it on their own, so hand it over explicitly.
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import type { Feature } from "geojson";
import type { Stop } from "../domain/trips";
import { loadStyle } from "./mapStyle";
import type { Theme } from "./theme";

maplibregl.setWorkerUrl(workerUrl);

export function MapView({ stops, selectedId, theme }: { stops: Stop[]; selectedId: string | null; theme: Theme }) {
  const el = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<maplibregl.Map | null>(null);
  const markers = useRef<maplibregl.Marker[]>([]);
  const fitted = useRef("");

  useEffect(() => {
    const ctl = new AbortController();
    let created: maplibregl.Map | null = null;
    loadStyle(theme, ctl.signal).then((style) => {
      if (ctl.signal.aborted || !el.current) return;
      created = new maplibregl.Map({ container: el.current, style, center: [10, 30], zoom: 1.6, attributionControl: { compact: true } });
      created.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
      created.on("load", () => setMap(created));
    });
    return () => {
      ctl.abort();
      setMap(null);
      fitted.current = "";
      created?.remove();
    };
  }, [theme]);

  useEffect(() => {
    if (!map) return;
    markers.current.forEach((k) => k.remove());
    markers.current = stops.map((s, i) => {
      const pin = document.createElement("div");
      pin.textContent = String(i + 1);
      pin.setAttribute("aria-hidden", "true");
      pin.style.cssText =
        "display:grid;place-items:center;width:30px;height:30px;border-radius:999px;border:2px solid #fff;color:#fff;font:700 13px var(--font-sans);box-shadow:0 2px 8px rgba(31,51,38,.35);transition:transform .15s;background:#3F7D58;" +
        (s.id === selectedId ? "transform:scale(1.25);" : "");
      return new maplibregl.Marker({ element: pin }).setLngLat([s.place.lon, s.place.lat]).addTo(map);
    });
    const coords = stops.map((s) => [s.place.lon, s.place.lat] as [number, number]);
    const data: Feature = { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords } };
    const src = map.getSource("route") as maplibregl.GeoJSONSource | undefined;
    if (src) src.setData(data);
    else {
      map.addSource("route", { type: "geojson", data });
      map.addLayer({
        id: "route",
        type: "line",
        source: "route",
        layout: { "line-cap": "round" },
        paint: { "line-color": "#3F7D58", "line-width": 3, "line-dasharray": [1, 2] },
      });
    }
    // Refit only when the stops themselves change, so a zoom or pan is not undone by selecting a stop or a sync reload.
    const fitKey = coords.join(";");
    if (coords.length > 0 && fitKey !== fitted.current) {
      fitted.current = fitKey;
      const b = coords.reduce((acc, c) => acc.extend(c), new maplibregl.LngLatBounds(coords[0], coords[0]));
      map.fitBounds(b, { padding: { top: 100, bottom: 100, left: 460, right: 100 }, maxZoom: 9, duration: 600 });
    }
  }, [map, stops, selectedId]);

  // maplibre styles its container as position:relative, so the absolute wrapper must be a separate element.
  return (
    <div className="absolute inset-0 bg-water" role="img" aria-label="Map of the trip route">
      <div ref={el} style={{ width: "100%", height: "100%" }} />
    </div>
  );
}
