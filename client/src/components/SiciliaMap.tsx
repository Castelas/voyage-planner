/// <reference types="@types/google.maps" />
import { useEffect, useRef, useCallback } from "react";
import { MapView } from "@/components/Map";
import type { RouterOutputs } from "@/lib/trpc";
import type { CityMarker } from "@shared/cities";

type Attraction = RouterOutputs["attractions"]["listByTrip"][number];
type Point = { lat: number | null; lng: number | null };

interface SiciliaMapProps {
  attractions: Attraction[];
  selectedAttractionId?: number | null;
  /** Stops of the selected day, in visiting order. */
  selectedDayAttractions?: Attraction[];
  /** Hotel of the selected day: stays highlighted while other pins are dimmed. */
  selectedDayAccommodationId?: number | null;
  directionsPolyline?: string | null;
  /** The itinerary's cities, numbered with the first day there. */
  cityMarkers?: CityMarker[];
  /** City to city in day order, drawn as a dashed straight line. */
  cityPath?: { lat: number; lng: number }[];
  onAttractionClick?: (attraction: Attraction) => void;
  className?: string;
}

const DEFAULT_CENTER = { lat: 37.6, lng: 14.0 };
// Stable empties, so a map without cities does not redraw on every render.
const NO_CITIES: CityMarker[] = [];
const NO_PATH: { lat: number; lng: number }[] = [];

export function pinTone(attraction: Pick<Attraction, "type" | "status">, isSelected = false) {
  if (isSelected) return "pin--selected";
  if (attraction.type === "accommodation") return "pin--lodging";
  return attraction.status === "confirmed" ? "pin--confirmed" : "pin--idea";
}

export function pinGlyph(attraction: Pick<Attraction, "type" | "status">, stopNumber?: number) {
  if (stopNumber) return String(stopNumber);
  if (attraction.type === "accommodation") return "H";
  return attraction.status === "confirmed" ? "✓" : "★";
}

// Google Maps takes the route colour as a string it can paint, so the token is converted from OKLCH.
function tokenAsHex(name: string) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const m = /oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)/i.exec(value);
  if (!m) return value;
  const L = m[2] ? Number(m[1]) / 100 : Number(m[1]);
  const C = Number(m[3]);
  const h = (Number(m[4]) * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const mm = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const channel = (x: number) => {
    const v = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
    return Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, "0");
  };
  return `#${channel(4.0767416621 * l - 3.3077115913 * mm + 0.2309699292 * s)}${channel(
    -1.2684380046 * l + 2.6097574011 * mm - 0.3413193965 * s
  )}${channel(-0.0041960863 * l - 0.7034186147 * mm + 1.707614701 * s)}`;
}

function element(tag: string, className: string, text?: string) {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

function createMarkerContent(
  attraction: Attraction,
  { isSelected, stopNumber, dimmed }: { isSelected: boolean; stopNumber?: number; dimmed: boolean }
) {
  const marker = element(
    "div",
    ["marker", isSelected || stopNumber ? "marker--focus" : "", dimmed ? "marker--dim" : ""].join(" ").trim()
  );
  const pin = element("div", `pin ${pinTone(attraction, isSelected)}`);
  pin.appendChild(element("span", "", pinGlyph(attraction, stopNumber)));
  marker.appendChild(pin);
  return marker;
}

function infoWindowContent(attraction: Attraction) {
  const root = element("div", "iw");
  root.appendChild(element("div", "iw-name", attraction.name));
  const status =
    attraction.type === "accommodation" ? "Hotel" : attraction.status === "confirmed" ? "Confirmada" : "Ideia";
  root.appendChild(element("div", "iw-meta", attraction.rating ? `${status}, ★ ${attraction.rating.toFixed(1)}` : status));
  if (attraction.address) root.appendChild(element("div", "iw-meta", attraction.address));
  if (attraction.description) {
    const text = attraction.description.length > 110 ? `${attraction.description.slice(0, 110)}…` : attraction.description;
    root.appendChild(element("p", "iw-desc", text));
  }
  return root;
}

function cityInfoContent(city: CityMarker) {
  const root = element("div", "iw");
  root.appendChild(element("div", "iw-name", city.city));
  root.appendChild(element("div", "iw-meta", city.ranges.join(", ")));
  if (city.address) root.appendChild(element("div", "iw-meta", city.address));
  return root;
}

export function SiciliaMap({
  attractions,
  selectedAttractionId,
  selectedDayAttractions,
  selectedDayAccommodationId,
  directionsPolyline,
  cityMarkers = NO_CITIES,
  cityPath = NO_PATH,
  onAttractionClick,
  className,
}: SiciliaMapProps) {
  const mapRef = useRef<google.maps.Map | null>(null);
  const markersRef = useRef<Map<number, google.maps.marker.AdvancedMarkerElement>>(new Map());
  const cityMarkersRef = useRef<Map<string, google.maps.marker.AdvancedMarkerElement>>(new Map());
  const infoWindowRef = useRef<google.maps.InfoWindow | null>(null);
  const polylineRef = useRef<google.maps.Polyline | null>(null);
  const cityLineRef = useRef<google.maps.Polyline | null>(null);
  const hasFittedRef = useRef(false);
  const hasFittedCitiesRef = useRef(false);
  const latestRef = useRef({ attractions, onAttractionClick, cityMarkers });
  latestRef.current = { attractions, onAttractionClick, cityMarkers };

  const openInfo = useCallback((content: HTMLElement, anchor: google.maps.marker.AdvancedMarkerElement) => {
    if (!infoWindowRef.current) infoWindowRef.current = new window.google!.maps.InfoWindow();
    infoWindowRef.current.setContent(content);
    infoWindowRef.current.open({ map: mapRef.current, anchor });
  }, []);

  const fitTo = useCallback((points: Point[]) => {
    const map = mapRef.current;
    if (!map || !window.google) return;
    const withCoords = points.filter((a) => a.lat != null && a.lng != null);
    if (withCoords.length === 0) return;
    if (withCoords.length === 1) {
      map.setCenter({ lat: withCoords[0].lat!, lng: withCoords[0].lng! });
      map.setZoom(13);
      return;
    }
    const bounds = new window.google.maps.LatLngBounds();
    withCoords.forEach((a) => bounds.extend({ lat: a.lat!, lng: a.lng! }));
    map.fitBounds(bounds, 70);
  }, []);

  const updateMarkers = useCallback(() => {
    const map = mapRef.current;
    if (!map || !window.google) return;

    const stopNumbers = new Map((selectedDayAttractions ?? []).map((a, i) => [a.id, i + 1]));
    const hasDayFocus = stopNumbers.size > 0;
    const currentIds = new Set(attractions.map((a) => a.id));

    markersRef.current.forEach((marker, id) => {
      if (!currentIds.has(id)) {
        marker.map = null;
        markersRef.current.delete(id);
      }
    });

    attractions.forEach((attraction) => {
      if (attraction.lat == null || attraction.lng == null) return;
      const isSelected = attraction.id === selectedAttractionId;
      const stopNumber = stopNumbers.get(attraction.id);
      const isDayHotel = attraction.id === selectedDayAccommodationId;
      const content = createMarkerContent(attraction, {
        isSelected,
        stopNumber,
        dimmed: hasDayFocus && !stopNumber && !isSelected && !isDayHotel,
      });
      const position = { lat: attraction.lat, lng: attraction.lng };
      const zIndex = isSelected || stopNumber ? 10 : 1;
      const existing = markersRef.current.get(attraction.id);

      if (existing) {
        existing.content = content;
        existing.position = position;
        existing.zIndex = zIndex;
        return;
      }

      const marker = new window.google.maps.marker.AdvancedMarkerElement({
        map,
        position,
        title: attraction.name,
        content,
        zIndex,
      });
      marker.addListener("click", () => {
        const latest = latestRef.current.attractions.find((a) => a.id === attraction.id);
        if (!latest) return;
        latestRef.current.onAttractionClick?.(latest);
        openInfo(infoWindowContent(latest), marker);
      });
      markersRef.current.set(attraction.id, marker);
    });

    if (!hasFittedRef.current && attractions.some((a) => a.lat != null)) {
      hasFittedRef.current = true;
      fitTo([...attractions, ...latestRef.current.cityMarkers]);
    }
  }, [attractions, selectedAttractionId, selectedDayAttractions, selectedDayAccommodationId, fitTo, openInfo]);

  // City badges sit over the place pins (zIndex 1), which crowd a city's centre when the whole trip
  // is in view, and under the stops of the day in focus (zIndex 10).
  const updateCities = useCallback(() => {
    const map = mapRef.current;
    if (!map || !window.google) return;
    const keys = new Set(cityMarkers.map((city) => city.key));
    cityMarkersRef.current.forEach((marker, key) => {
      if (!keys.has(key)) {
        marker.map = null;
        cityMarkersRef.current.delete(key);
      }
    });
    cityMarkers.forEach((city) => {
      const content = element("div", "marker");
      content.appendChild(element("div", "city-pin", String(city.label)));
      const position = { lat: city.lat, lng: city.lng };
      const existing = cityMarkersRef.current.get(city.key);
      if (existing) {
        existing.content = content;
        existing.position = position;
        existing.title = `${city.city}, ${city.ranges.join(", ")}`;
        return;
      }
      const marker = new window.google.maps.marker.AdvancedMarkerElement({
        map,
        position,
        title: `${city.city}, ${city.ranges.join(", ")}`,
        content,
        zIndex: 5,
      });
      marker.addListener("click", () => {
        const latest = latestRef.current.cityMarkers.find((c) => c.key === city.key);
        if (latest) openInfo(cityInfoContent(latest), marker);
      });
      cityMarkersRef.current.set(city.key, marker);
    });

    cityLineRef.current?.setMap(null);
    cityLineRef.current = null;
    if (cityPath.length > 1) {
      cityLineRef.current = new window.google.maps.Polyline({
        path: cityPath,
        geodesic: false,
        strokeOpacity: 0,
        zIndex: 0,
        icons: [
          {
            icon: { path: "M 0,-1 0,1", strokeOpacity: 0.9, strokeColor: tokenAsHex("--color-signal"), scale: 3 },
            offset: "0",
            repeat: "14px",
          },
        ],
        map,
      });
    }

    // Fit once more when the cities arrive after the places, so the whole trip is in view.
    if (cityMarkers.length > 0 && !hasFittedCitiesRef.current) {
      hasFittedCitiesRef.current = true;
      hasFittedRef.current = true;
      fitTo([...latestRef.current.attractions, ...cityMarkers]);
    }
  }, [cityMarkers, cityPath, fitTo, openInfo]);

  const drawRoute = useCallback(() => {
    const map = mapRef.current;
    if (!map || !window.google) return;
    polylineRef.current?.setMap(null);
    polylineRef.current = null;
    if (!directionsPolyline || !selectedDayAttractions || selectedDayAttractions.length < 2) return;
    const path = window.google.maps.geometry?.encoding?.decodePath(directionsPolyline);
    if (!path) return;
    polylineRef.current = new window.google.maps.Polyline({
      path,
      geodesic: true,
      strokeColor: tokenAsHex("--color-signal"),
      strokeOpacity: 0.9,
      strokeWeight: 5,
      map,
    });
  }, [directionsPolyline, selectedDayAttractions]);

  const handleMapReady = useCallback(
    (map: google.maps.Map) => {
      mapRef.current = map;
      updateMarkers();
      updateCities();
      drawRoute();
    },
    [updateMarkers, updateCities, drawRoute]
  );

  useEffect(() => {
    updateMarkers();
  }, [updateMarkers]);

  useEffect(() => {
    updateCities();
  }, [updateCities]);

  useEffect(() => {
    drawRoute();
  }, [drawRoute]);

  useEffect(() => {
    if (selectedDayAttractions && selectedDayAttractions.length > 0) fitTo(selectedDayAttractions);
  }, [selectedDayAttractions, fitTo]);

  useEffect(() => {
    if (!mapRef.current || !selectedAttractionId) return;
    const attr = attractions.find((a) => a.id === selectedAttractionId);
    if (attr?.lat != null && attr?.lng != null) {
      mapRef.current.panTo({ lat: attr.lat, lng: attr.lng });
    }
  }, [selectedAttractionId, attractions]);

  useEffect(() => {
    const markers = markersRef.current;
    const cities = cityMarkersRef.current;
    return () => {
      markers.forEach((marker) => (marker.map = null));
      markers.clear();
      cities.forEach((marker) => (marker.map = null));
      cities.clear();
      polylineRef.current?.setMap(null);
      cityLineRef.current?.setMap(null);
    };
  }, []);

  return (
    <MapView className={className} initialCenter={DEFAULT_CENTER} initialZoom={8} onMapReady={handleMapReady} />
  );
}
