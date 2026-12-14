import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { appRouter } from "./routers";
import { getUserByEmail } from "./db";
import { ENV } from "./_core/env";
import type { TrpcContext } from "./_core/context";
import { flightDays } from "@shared/flights";

const req = { protocol: "https", headers: {} } as TrpcContext["req"];

async function account(name: string) {
  const email = `${name.toLowerCase()}-${randomUUID().slice(0, 8)}@example.com`;
  const res = { cookie: () => {} } as unknown as TrpcContext["res"];
  await appRouter.createCaller({ user: null, req, res }).auth.register({ name, email, password: "senha-secreta" });
  const user = await getUserByEmail(email);
  return { email, caller: appRouter.createCaller({ user: user!, req, res: {} as TrpcContext["res"] }) };
}

const sevilla = {
  direction: "arrival" as const,
  airportName: "Aeroporto de Sevilha",
  airportAddress: "Autopista A-4, km 532, Sevilha, Espanha",
  airportLat: 37.418,
  airportLng: -5.8931,
  airportPlaceId: "place-svq",
};

describe("flights", () => {
  it("saves an airport per side, details only when given, and drops blank ones", async () => {
    const owner = await account("Bea");
    const trip = await owner.caller.trips.create({ name: "Espanha", startDate: "2027-04-10", numDays: 6 });
    const saved = await owner.caller.flights.save({
      tripId: trip!.id,
      flights: [
        { ...sevilla, arrivalDate: "2027-04-10", arrivalTime: "14:20", airline: " TAP ", flightNumber: "tp 1102" },
        { direction: "departure", airportName: "Granada", arrivalDate: "", departureTime: "" },
        { direction: "departure", airportName: "", airline: "  " },
      ],
    });

    expect(saved).toHaveLength(2);
    expect(saved.find((f) => f.direction === "arrival")).toMatchObject({
      airportName: "Aeroporto de Sevilha",
      airportLat: 37.418,
      arrivalTime: "14:20",
      airline: "TAP",
      flightNumber: "TP 1102",
    });
    expect(saved.find((f) => f.direction === "departure")).toMatchObject({
      airportName: "Granada",
      airportAddress: null,
      departureDate: null,
      departureTime: null,
    });

    const replaced = await owner.caller.flights.save({ tripId: trip!.id, flights: [sevilla] });
    expect(replaced).toHaveLength(1);
  });

  it("refuses bad dates and times, and keeps outsiders out", async () => {
    const owner = await account("Gil");
    const outsider = await account("Noa");
    const trip = await owner.caller.trips.create({ name: "Portugal" });
    const bad = { code: "BAD_REQUEST" };
    await expect(
      owner.caller.flights.save({ tripId: trip!.id, flights: [{ ...sevilla, arrivalDate: "10/04/2027" }] })
    ).rejects.toMatchObject(bad);
    await expect(
      owner.caller.flights.save({ tripId: trip!.id, flights: [{ ...sevilla, arrivalTime: "25:00" }] })
    ).rejects.toMatchObject(bad);
    await expect(outsider.caller.flights.list({ tripId: trip!.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(outsider.caller.flights.save({ tripId: trip!.id, flights: [sevilla] })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("puts the landing and the takeoff on the right itinerary days", () => {
    const days = [
      { id: 1, date: "2027-04-10" },
      { id: 2, date: "2027-04-11" },
      { id: 3, date: "2027-04-12" },
    ];
    const flight = (direction: "arrival" | "departure", times: Record<string, string> = {}) => ({
      direction,
      position: 0,
      departureDate: null,
      departureTime: null,
      arrivalDate: null,
      arrivalTime: null,
      ...times,
    });

    // No date: the first and the last day.
    expect(flightDays(days, [flight("arrival"), flight("departure")])).toMatchObject({ arrivalDayId: 1, departureDayId: 3 });
    // A date: that day, or none when it falls outside the trip.
    const dated = flightDays(days, [
      flight("arrival", { arrivalDate: "2027-04-11", arrivalTime: "14:20" }),
      flight("departure", { departureDate: "2027-04-14" }),
    ]);
    expect(dated).toMatchObject({ arrivalDayId: 2, departureDayId: undefined });
    expect(dated.landing?.arrivalTime).toBe("14:20");
    // Undated trips use the first and the last day whatever the flight date.
    const undated = days.map((d) => ({ ...d, date: null }));
    expect(flightDays(undated, [flight("arrival", { arrivalDate: "2027-04-11" })]).arrivalDayId).toBe(1);
  });
});

describe("airport search", () => {
  afterEach(() => {
    ENV.googleMapsApiKey = "";
    vi.restoreAllMocks();
  });

  it("says it is unavailable without a Google key", async () => {
    const { caller } = await account("Ana");
    ENV.googleMapsApiKey = "";
    expect(await caller.flights.searchAirports({ query: "Sevilha" })).toEqual({ available: false, airports: [] });
  });

  it("asks Places for airports only, in Portuguese, and keeps name, address and position", async () => {
    const { caller } = await account("Teo");
    ENV.googleMapsApiKey = "test-key";
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          places: [
            {
              id: "place-svq",
              displayName: { text: "Aeroporto de Sevilha" },
              formattedAddress: "Autopista A-4, km 532, Sevilha, Espanha",
              location: { latitude: 37.418, longitude: -5.8931 },
            },
            { id: "no-location", displayName: { text: "Sem posição" } },
          ],
        }),
        { status: 200 }
      )
    );

    const result = await caller.flights.searchAirports({ query: " Sevilha " });
    expect(result).toEqual({
      available: true,
      airports: [
        {
          placeId: "place-svq",
          name: "Aeroporto de Sevilha",
          address: "Autopista A-4, km 532, Sevilha, Espanha",
          lat: 37.418,
          lng: -5.8931,
        },
      ],
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://places.googleapis.com/v1/places:searchText");
    expect(JSON.parse(init.body as string)).toMatchObject({
      textQuery: "aeroporto Sevilha",
      includedType: "airport",
      strictTypeFiltering: true,
      languageCode: "pt-BR",
    });
    expect((init.headers as Record<string, string>)["X-Goog-Api-Key"]).toBe("test-key");
  });
});
