import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import { getUserByEmail } from "./db";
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

const toSevilla = {
  direction: "arrival" as const,
  flightNumber: " tp  1023 ",
  airline: "TAP",
  fromAirport: "GRU",
  toAirport: "LIS",
  departureDate: "2027-04-09",
  departureTime: "22:00",
  arrivalDate: "2027-04-10",
  arrivalTime: "11:40",
  bookingCode: "abc123",
};

describe("flights", () => {
  it("saves arrival and departure flights in order, tidied, and drops blank ones", async () => {
    const owner = await account("Bea");
    const trip = await owner.caller.trips.create({ name: "Espanha", startDate: "2027-04-10", numDays: 6 });
    const saved = await owner.caller.flights.save({
      tripId: trip!.id,
      flights: [
        toSevilla,
        { direction: "arrival", flightNumber: "TP1102", fromAirport: "LIS", toAirport: "SVQ", arrivalDate: "2027-04-10", arrivalTime: "14:20" },
        { direction: "departure", flightNumber: "", airline: "  ", fromAirport: "" },
        { direction: "departure", flightNumber: "IB3456", fromAirport: "GRX", toAirport: "MAD", departureDate: "2027-04-15", departureTime: "18:05" },
      ],
    });

    expect(saved.map((f) => [f.direction, f.position, f.flightNumber])).toEqual([
      ["arrival", 0, "TP 1023"],
      ["departure", 0, "IB3456"],
      ["arrival", 1, "TP1102"],
    ]);
    expect(saved[0]).toMatchObject({ bookingCode: "ABC123", airline: "TAP", departureTime: "22:00" });
    expect(saved[2]).toMatchObject({ airline: null, departureDate: null });

    // Saving again replaces the list.
    const replaced = await owner.caller.flights.save({ tripId: trip!.id, flights: [toSevilla] });
    expect(replaced).toHaveLength(1);
    expect(await owner.caller.flights.list({ tripId: trip!.id })).toHaveLength(1);
  });

  it("refuses bad dates and times, and keeps outsiders out", async () => {
    const owner = await account("Gil");
    const outsider = await account("Noa");
    const trip = await owner.caller.trips.create({ name: "Portugal" });
    const bad = { code: "BAD_REQUEST" };
    await expect(
      owner.caller.flights.save({ tripId: trip!.id, flights: [{ ...toSevilla, departureDate: "09/04/2027" }] })
    ).rejects.toMatchObject(bad);
    await expect(
      owner.caller.flights.save({ tripId: trip!.id, flights: [{ ...toSevilla, arrivalTime: "25:00" }] })
    ).rejects.toMatchObject(bad);
    await expect(outsider.caller.flights.list({ tripId: trip!.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(outsider.caller.flights.save({ tripId: trip!.id, flights: [toSevilla] })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("puts the landing and the takeoff on the right itinerary days", () => {
    const days = [
      { id: 1, date: "2027-04-10" },
      { id: 2, date: "2027-04-11" },
      { id: 3, date: "2027-04-12" },
    ];
    const flight = (direction: "arrival" | "departure", position: number, dates: Partial<typeof toSevilla>) => ({
      direction,
      position,
      departureDate: null,
      departureTime: null,
      arrivalDate: null,
      arrivalTime: null,
      ...dates,
    });
    const legs = [
      flight("arrival", 1, { arrivalDate: "2027-04-10", arrivalTime: "14:20" }),
      flight("arrival", 0, { departureDate: "2027-04-09", arrivalDate: "2027-04-10" }),
      flight("departure", 0, { departureDate: "2027-04-12", departureTime: "18:05" }),
    ];
    const placed = flightDays(days, legs);
    expect(placed).toMatchObject({ arrivalDayId: 1, departureDayId: 3 });
    expect(placed.landing?.arrivalTime).toBe("14:20");

    // A landing the evening before day 1 marks no day on a dated trip.
    expect(flightDays(days, [flight("arrival", 0, { arrivalDate: "2027-04-09" })]).arrivalDayId).toBeUndefined();
    // Undated trips use the first and the last day.
    const undated = days.map((d) => ({ ...d, date: null }));
    expect(flightDays(undated, legs)).toMatchObject({ arrivalDayId: 1, departureDayId: 3 });
  });
});
