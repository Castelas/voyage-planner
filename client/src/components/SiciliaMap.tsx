/// <reference types="@types/google.maps" />
import { useEffect, useRef, useCallback } from "react";
import { MapView } from "@/components/Map";
import type { RouterOutputs } from "@/lib/trpc";

type Attraction = RouterOutputs["attractions"]["listByTrip"][number];

interface SiciliaMapProps {
  attractions: Attraction[];
  selectedAttractionId?: number | null;
  /** Stops of the selected day, in visiting order. */
  selectedDayAttractions?: Attraction[];
  /** Hotel of the selected day: stays highlighted while other pins are dimmed. */
  selectedDayAccommodationId?: number | null;
  directionsPolyline?: string | null;
  onAttractionClick?: (attraction: Attraction) => void;
  className?: string;
}

export const MARKER_COLORS = {
  idea: "#f59e0b",
  confirmed: "#10b981",
  accommodation: "#3b82f6",
  selected: "#7c3aed",
} as const;

const DEFAULT_CENTER = { lat: 37.6, lng: 14.0 };

function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!
  );
}

function markerColor(attraction: Attraction, isSelected: boolean) {
  if (isSelected) return MARKER_COLORS.selected;
  if (attraction.type === "accommodation") return MARKER_COLORS.accommodation;
  return attraction.status === "confirmed" ? MARKER_COLORS.confirmed : MARKER_COLORS.idea;
}

function markerGlyph(attraction: Attraction, stopNumber?: number) {
  if (stopNumber) return String(stopNumber);
  if (attraction.type === "accommodation") return "H";
  return attraction.status === "confirmed" ? "✓" : "★";
}

function createMarkerContent(
  attraction: Attraction,
  { isSelected, stopNumber, dimmed }: { isSelected: boolean; stopNumber?: number; dimmed: boolean }
) {
  const color = markerColor(attraction, isSelected);
  const scale = isSelected ? 1.25 : stopNumber ? 1.1 : 1;
  const div = document.createElement("div");
  div.innerHTML = `
    <div style="display:flex;flex-direction:column;align-items:center;cursor:pointer;
      transform:scale(${scale});transform-origin:bottom center;transition:transform .2s,opacity .2s;
      opacity:${dimmed ? 0.4 : 1};">
      <div style="width:34px;height:34px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);
        background:${color};border:2.5px solid #fff;box-shadow:0 6px 14px -4px rgba(46,16,101,.45);
        display:flex;align-items:center;justify-content:center;">
        <div style="transform:rotate(45deg);color:#fff;font:700 14px 'Plus Jakarta Sans',Inter,sans-serif;">
          ${markerGlyph(attraction, stopNumber)}
        </div>
      </div>
    </div>`;
  return div;
}

function infoWindowHtml(attraction: Attraction) {
  const status =
    attraction.type === "accommodation"
      ? { label: "Alojamento", color: MARKER_COLORS.accommodation }
      : attraction.status === "confirmed"
        ? { label: "Confirmada", color: MARKER_COLORS.confirmed }
        : { label: "Ideia", color: MARKER_COLORS.idea };
  const description = attraction.description
    ? escapeHtml(
        attraction.description.length > 110
          ? `${attraction.description.slice(0, 110)}…`
          : attraction.description
      )
    : "";
  return `
    <div style="font-family:Inter,sans-serif;padding:4px 2px;max-width:230px;color:#2e1065;">
      <div style="display:inline-flex;align-items:center;gap:6px;font-size:11px;font-weight:600;color:#6b6380;margin-bottom:4px;">
        <span style="width:8px;height:8px;border-radius:999px;background:${status.color}"></span>${status.label}
      </div>
      <div style="font:700 15px 'Plus Jakarta Sans',Inter,sans-serif;margin-bottom:4px;">${escapeHtml(attraction.name)}</div>
      ${attraction.address ? `<div style="font-size:12px;color:#6b6380;margin-bottom:4px;">${escapeHtml(attraction.address)}</div>` : ""}
      ${attraction.rating ? `<div style="font-size:12px;color:#b45309;font-weight:600;">★ ${attraction.rating.toFixed(1)}</div>` : ""}
      ${description ? `<div style="font-size:12px;color:#3f3a4f;margin-top:6px;">${description}</div>` : ""}
    </div>`;
}

export function SiciliaMap({
  attractions,
  selectedAttractionId,
  selectedDayAttractions,
  selectedDayAccommodationId,
  directionsPolyline,
  onAttractionClick,
  className,
}: SiciliaMapProps) {
  const mapRef = useRef<google.maps.Map | null>(null);
  const markersRef = useRef<Map<number, google.maps.marker.AdvancedMarkerElement>>(new Map());
  const infoWindowRef = useRef<google.maps.InfoWindow | null>(null);
  const polylineRef = useRef<google.maps.Polyline | null>(null);
  const hasFittedRef = useRef(false);
  const latestRef = useRef({ attractions, onAttractionClick });
  latestRef.current = { attractions, onAttractionClick };

  const fitTo = useCallback((points: Attraction[]) => {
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
      const existing = markersRef.current.get(attraction.id);

      if (existing) {
        existing.content = content;
        existing.position = position;
        existing.zIndex = isSelected || stopNumber ? 10 : 1;
        return;
      }

      const marker = new window.google.maps.marker.AdvancedMarkerElement({
        map,
        position,
        title: attraction.name,
        content,
        zIndex: isSelected || stopNumber ? 10 : 1,
      });
      marker.addListener("click", () => {
        const latest = latestRef.current.attractions.find((a) => a.id === attraction.id);
        if (!latest) return;
        latestRef.current.onAttractionClick?.(latest);
        if (!infoWindowRef.current) {
          infoWindowRef.current = new window.google!.maps.InfoWindow();
        }
        infoWindowRef.current.setContent(infoWindowHtml(latest));
        infoWindowRef.current.open({ map: mapRef.current, anchor: marker });
      });
      markersRef.current.set(attraction.id, marker);
    });

    if (!hasFittedRef.current && attractions.some((a) => a.lat != null)) {
      hasFittedRef.current = true;
      fitTo(attractions);
    }
  }, [attractions, selectedAttractionId, selectedDayAttractions, selectedDayAccommodationId, fitTo]);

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
      strokeColor: MARKER_COLORS.selected,
      strokeOpacity: 0.85,
      strokeWeight: 5,
      map,
    });
  }, [directionsPolyline, selectedDayAttractions]);

  const handleMapReady = useCallback(
    (map: google.maps.Map) => {
      mapRef.current = map;
      updateMarkers();
      drawRoute();
    },
    [updateMarkers, drawRoute]
  );

  useEffect(() => {
    updateMarkers();
  }, [updateMarkers]);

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
    return () => {
      markers.forEach((marker) => (marker.map = null));
      markers.clear();
      polylineRef.current?.setMap(null);
    };
  }, []);

  return (
    <MapView
      className={className}
      initialCenter={DEFAULT_CENTER}
      initialZoom={8}
      onMapReady={handleMapReady}
    />
  );
}
