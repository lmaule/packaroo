import type { StyleSpecification } from "maplibre-gl";
import type { Theme } from "./theme";

export const STYLE_URL = "https://tiles.openfreemap.org/styles/positron";

interface Palette {
  land: string; water: string; park: string; building: string; road: string; text: string; halo: string;
}
export const PALETTES: Record<Theme, Palette> = {
  light: { land: "#F8EEE6", water: "#D9E6EE", park: "#F2E4D2", building: "#F0DFD2", road: "#FFFFFF", text: "#6F5446", halo: "#F8EEE6" },
  dark: { land: "#1B120E", water: "#22303A", park: "#221610", building: "#241812", road: "#3A2A22", text: "#CDB3A3", halo: "#1B120E" },
};

/** Plain peach background, used when the map tiles cannot be loaded (offline). The route and pins still draw on top. */
export function offlineStyle(theme: Theme): StyleSpecification {
  return { version: 8, sources: {}, layers: [{ id: "background", type: "background", paint: { "background-color": PALETTES[theme].land } }] };
}

type Layer = { id: string; type: string; "source-layer"?: string; paint?: Record<string, unknown>; layout?: Record<string, unknown> };

/** Recolours a vector basemap style into the Sunset palette. Unknown layers are left alone rather than guessed at. */
export function warmStyle(style: StyleSpecification, theme: Theme): StyleSpecification {
  const p = PALETTES[theme];
  const layers = (style.layers as Layer[]).map((l) => {
    const sl = l["source-layer"] ?? "";
    const id = l.id.toLowerCase();
    const paint = { ...(l.paint ?? {}) };
    if (l.type === "background") paint["background-color"] = p.land;
    else if (l.type === "fill") {
      if (sl === "water" || id.includes("water")) paint["fill-color"] = p.water;
      else if (sl === "park" || sl === "landcover" || id.includes("park") || id.includes("wood") || id.includes("grass")) paint["fill-color"] = p.park;
      else if (sl === "building" || id.includes("building")) paint["fill-color"] = p.building;
      else paint["fill-color"] = p.land;
    } else if (l.type === "line") {
      if (sl === "waterway" || id.includes("waterway")) paint["line-color"] = p.water;
      else if (sl === "transportation" || /road|street|highway|bridge|tunnel|path|motorway|link|service/.test(id)) paint["line-color"] = p.road;
    } else if (l.type === "symbol") {
      paint["text-color"] = p.text;
      paint["text-halo-color"] = p.halo;
    }
    return { ...l, paint } as unknown as StyleSpecification["layers"][number];
  });
  return { ...style, layers };
}

export async function loadStyle(theme: Theme, signal?: AbortSignal): Promise<StyleSpecification> {
  try {
    const res = await fetch(STYLE_URL, { signal });
    if (!res.ok) throw new Error(String(res.status));
    return warmStyle((await res.json()) as StyleSpecification, theme);
  } catch {
    return offlineStyle(theme);
  }
}
