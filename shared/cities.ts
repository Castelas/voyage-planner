// Cities per itinerary day: a trip is a few legs ("Sevilha, dias 1 e 2", "Málaga, dias 3 a 5").

/** Same city regardless of case, accents or stray spaces ("malaga " matches "Málaga"). */
export function sameCity(a: string | null | undefined, b: string | null | undefined) {
  return (a ?? "").trim().localeCompare((b ?? "").trim(), "pt-BR", { sensitivity: "base" }) === 0;
}

export type CityRun = { city: string; firstDay: number; lastDay: number };

/** Consecutive days in the same city, in day order; days without a city break a run. */
export function cityRuns(days: { dayNumber: number; city: string | null }[]): CityRun[] {
  const runs: CityRun[] = [];
  for (const day of [...days].sort((a, b) => a.dayNumber - b.dayNumber)) {
    if (!day.city) continue;
    const last = runs[runs.length - 1];
    if (last && last.lastDay === day.dayNumber - 1 && sameCity(last.city, day.city)) last.lastDay = day.dayNumber;
    else runs.push({ city: day.city, firstDay: day.dayNumber, lastDay: day.dayNumber });
  }
  return runs;
}

/** "dia 3", "dias 1 e 2", "dias 3 a 5" */
export function formatDayRange(firstDay: number, lastDay: number) {
  if (firstDay === lastDay) return `dia ${firstDay}`;
  return lastDay === firstDay + 1 ? `dias ${firstDay} e ${lastDay}` : `dias ${firstDay} a ${lastDay}`;
}

/**
 * Sets one day's city and carries the change on to the days right after it that had the same
 * city, so typing "Sevilha" on day 1 fills the empty days after it, and changing day 3 to
 * "Málaga" moves that whole leg while days 1 and 2 stay in Sevilha.
 */
export function propagateCity(cities: string[], index: number, value: string): string[] {
  const next = [...cities];
  const previous = cities[index];
  next[index] = value;
  for (let i = index + 1; i < cities.length && sameCity(cities[i], previous); i++) next[i] = value;
  return next;
}

/** One key for "Málaga", "malaga " and "MALAGA", to store and find a city's place. */
export function cityKey(name: string) {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export type CityPlace = { nameKey: string; address: string | null; lat: number | null; lng: number | null };
export type CityMarker = {
  key: string;
  city: string;
  /** The first day the trip reaches the city. */
  label: number;
  /** "dias 1 a 3", plus later stays in the same city. */
  ranges: string[];
  address: string | null;
  lat: number;
  lng: number;
};

/**
 * What the map draws for the cities: one marker per city, numbered with the first day there, and
 * the points of the dashed line that follows the trip from city to city in day order. Cities not
 * found on the map are left out.
 */
export function cityMap(days: { dayNumber: number; city: string | null }[], places: CityPlace[]) {
  const located = new Map(places.filter((p) => p.lat != null && p.lng != null).map((p) => [p.nameKey, p]));
  const legs = cityRuns(days).flatMap((run) => {
    const place = located.get(cityKey(run.city));
    return place ? [{ ...run, key: place.nameKey, address: place.address, lat: place.lat!, lng: place.lng! }] : [];
  });

  const markers = new Map<string, CityMarker>();
  for (const leg of legs) {
    const range = formatDayRange(leg.firstDay, leg.lastDay);
    const marker = markers.get(leg.key);
    if (marker) marker.ranges.push(range);
    else
      markers.set(leg.key, {
        key: leg.key,
        city: leg.city,
        label: leg.firstDay,
        ranges: [range],
        address: leg.address,
        lat: leg.lat,
        lng: leg.lng,
      });
  }
  const path = legs
    .filter((leg, i) => i === 0 || leg.key !== legs[i - 1].key)
    .map((leg) => ({ lat: leg.lat, lng: leg.lng }));
  return { markers: Array.from(markers.values()), path: path.length > 1 ? path : [] };
}

/** Each city once, first spelling kept, for suggestions. */
export function distinctCities(cities: (string | null | undefined)[]): string[] {
  const seen: string[] = [];
  for (const city of cities) {
    const name = city?.trim();
    if (name && !seen.some((s) => sameCity(s, name))) seen.push(name);
  }
  return seen;
}
