// Arrival flights bring the group to the destination; departure flights take it away.
// A direction can hold connections, kept in the order they are flown (`position`).

export type FlightDirection = "arrival" | "departure";

type FlightTimes = {
  direction: FlightDirection;
  position: number;
  departureDate: string | null;
  departureTime: string | null;
  arrivalDate: string | null;
  arrivalTime: string | null;
};

export function flightsFor<T extends FlightTimes>(flights: T[], direction: FlightDirection): T[] {
  return flights.filter((flight) => flight.direction === direction).sort((a, b) => a.position - b.position);
}

/**
 * Where the trip starts and ends: the last arrival flight lands on one day and the first
 * departure flight takes off on another. Dated trips match by date only, so a landing the
 * evening before day 1 marks no day; undated trips use the first and the last day.
 */
export function flightDays<T extends FlightTimes>(days: { id: number; date: string | null }[], flights: T[]) {
  const arrivals = flightsFor(flights, "arrival");
  const landing = arrivals[arrivals.length - 1];
  const takeoff = flightsFor(flights, "departure")[0];
  const dated = days.some((day) => day.date);
  const dayOn = (date: string | null | undefined, fallback: { id: number } | undefined) =>
    dated ? days.find((day) => date && day.date === date)?.id : fallback?.id;
  return {
    landing,
    takeoff,
    arrivalDayId: landing ? dayOn(landing.arrivalDate ?? landing.departureDate, days[0]) : undefined,
    departureDayId: takeoff ? dayOn(takeoff.departureDate, days[days.length - 1]) : undefined,
  };
}
