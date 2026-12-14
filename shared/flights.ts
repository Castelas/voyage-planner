// Arrival flights bring the group to the destination; departure flights take it away.
// What matters on each side is the airport there and, if given, the day and time:
// when an arrival lands, when a departure takes off.

export type FlightDirection = "arrival" | "departure";

type FlightLike = {
  direction: FlightDirection;
  position: number;
  departureDate: string | null;
  departureTime: string | null;
  arrivalDate: string | null;
  arrivalTime: string | null;
  fromAirport?: string | null;
  toAirport?: string | null;
  airportName?: string | null;
};

export function flightsFor<T extends FlightLike>(flights: T[], direction: FlightDirection): T[] {
  return flights.filter((flight) => flight.direction === direction).sort((a, b) => a.position - b.position);
}

/** The airport at the destination end; older entries kept it in the route fields. */
export function flightAirport(flight: FlightLike) {
  return flight.airportName ?? (flight.direction === "arrival" ? flight.toAirport : flight.fromAirport) ?? null;
}

/** When the flight lands (arrival) or takes off (departure), each part optional. */
export function flightWhen(flight: FlightLike) {
  return flight.direction === "arrival"
    ? { date: flight.arrivalDate ?? flight.departureDate, time: flight.arrivalTime }
    : { date: flight.departureDate, time: flight.departureTime };
}

/**
 * The itinerary days the landing and the takeoff fall on. A flight without a date belongs to the
 * first or the last day; a dated one on a dated trip only to the day with that date, so a landing
 * the evening before day 1 marks no day.
 */
export function flightDays<T extends FlightLike>(days: { id: number; date: string | null }[], flights: T[]) {
  const arrivals = flightsFor(flights, "arrival");
  const landing = arrivals[arrivals.length - 1];
  const takeoff = flightsFor(flights, "departure")[0];
  const dated = days.some((day) => day.date);
  const dayOf = (flight: T | undefined, fallback: { id: number } | undefined) => {
    if (!flight) return undefined;
    const { date } = flightWhen(flight);
    return date && dated ? days.find((day) => day.date === date)?.id : fallback?.id;
  };
  return {
    landing,
    takeoff,
    arrivalDayId: dayOf(landing, days[0]),
    departureDayId: dayOf(takeoff, days[days.length - 1]),
  };
}
