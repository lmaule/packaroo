import { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Feature } from "geojson";
import type { Stop } from "../domain/trips";

export const STOP_COLORS = ["#C2410C", "#B45309", "#9A3412", "#BE123C", "#7C2D12", "#A16207", "#9F1239", "#78350F"];

const style: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      maxzoom: 19,
      attribution: "© OpenStreetMap contributors",
    },
  },
  // Warm the standard tiles toward the Sunset palette.
  layers: [{ id: "osm", type: "raster", source: "osm", paint: { "raster-saturation": -0.35, "raster-hue-rotate": 18, "raster-brightness-min": 0.1 } }],
};

export function MapView({ stops, selectedId }: { stops: Stop[]; selectedId: string | null }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const markers = useRef<maplibregl.Marker[]>([]);

  useEffect(() => {
    if (!el.current) return;
    const m = new maplibregl.Map({ container: el.current, style, center: [10, 30], zoom: 1.6, attributionControl: { compact: true } });
    map.current = m;
    return () => m.remove();
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    markers.current.forEach((k) => k.remove());
    markers.current = stops.map((s, i) => {
      const pin = document.createElement("div");
      pin.textContent = String(i + 1);
      pin.setAttribute("aria-hidden", "true");
      pin.className =
        "grid h-8 w-8 place-items-center rounded-full border-2 border-white text-sm font-bold text-white shadow-md " +
        (s.id === selectedId ? "scale-125" : "");
      pin.style.background = STOP_COLORS[i % STOP_COLORS.length];
      return new maplibregl.Marker({ element: pin }).setLngLat([s.place.lon, s.place.lat]).addTo(m);
    });
    const coords = stops.map((s) => [s.place.lon, s.place.lat] as [number, number]);
    const draw = () => {
      const data: Feature = { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords } };
      const src = m.getSource("route") as maplibregl.GeoJSONSource | undefined;
      if (src) src.setData(data);
      else {
        m.addSource("route", { type: "geojson", data });
        m.addLayer({ id: "route", type: "line", source: "route", paint: { "line-color": "#C2410C", "line-width": 3, "line-dasharray": [2, 1.5] } });
      }
    };
    if (m.isStyleLoaded()) draw();
    else m.once("load", draw);
    if (coords.length > 0) {
      const b = coords.reduce((acc, c) => acc.extend(c), new maplibregl.LngLatBounds(coords[0], coords[0]));
      m.fitBounds(b, { padding: { top: 80, bottom: 80, left: 440, right: 80 }, maxZoom: 9, duration: 600 });
    }
  }, [stops, selectedId]);

  return <div ref={el} className="absolute inset-0 bg-water" role="img" aria-label="Map of the trip route" />;
}
