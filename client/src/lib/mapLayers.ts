// Kinds of things on the map that the legend can hide; the choice is kept in this browser.

export const MAP_LAYERS = ["idea", "confirmed", "lodging", "cities", "legs", "route"] as const;
export type MapLayer = (typeof MAP_LAYERS)[number];

const STORAGE_KEY = "mapHiddenLayers";

export function readHiddenLayers(): Set<MapLayer> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return new Set(
      Array.isArray(saved) ? saved.filter((layer): layer is MapLayer => MAP_LAYERS.includes(layer)) : []
    );
  } catch {
    return new Set();
  }
}

export function storeHiddenLayers(hidden: Set<MapLayer>) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(hidden)));
  } catch {
    // Storage can be unavailable (private mode); the choice then lasts until the page closes.
  }
}

export function attractionLayer(attraction: { type: string; status: string }): MapLayer {
  if (attraction.type === "accommodation") return "lodging";
  return attraction.status === "confirmed" ? "confirmed" : "idea";
}
