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

/** Each city once, first spelling kept, for suggestions. */
export function distinctCities(cities: (string | null | undefined)[]): string[] {
  const seen: string[] = [];
  for (const city of cities) {
    const name = city?.trim();
    if (name && !seen.some((s) => sameCity(s, name))) seen.push(name);
  }
  return seen;
}
