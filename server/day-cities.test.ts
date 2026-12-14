import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { appRouter } from "./routers";
import { getUserByEmail } from "./db";
import type { TrpcContext } from "./_core/context";
import { ENV } from "./_core/env";
import { cityKey, cityMap, cityRuns, distinctCities, formatDayRange, propagateCity } from "@shared/cities";

describe("cities on the map", () => {
  const puebla = { nameKey: "puebla", address: "Puebla, Pue., México", lat: 19.04, lng: -98.2 };
  const oaxaca = { nameKey: "oaxaca", address: "Oaxaca de Juárez, Oax., México", lat: 17.07, lng: -96.72 };

  it("numbers each city with its first day and joins them in day order", () => {
    const days = [1, 2, 3, 4, 5, 6, 7].map((dayNumber) => ({
      dayNumber,
      city: dayNumber <= 3 ? "Puebla" : dayNumber <= 6 ? "Oaxaca" : "Lugar sem mapa",
    }));
    const { markers, path } = cityMap(days, [puebla, oaxaca, { nameKey: "lugar sem mapa", address: null, lat: null, lng: null }]);
    expect(markers.map((m) => [m.city, m.label, m.ranges])).toEqual([
      ["Puebla", 1, ["dias 1 a 3"]],
      ["Oaxaca", 4, ["dias 4 a 6"]],
    ]);
    expect(path).toEqual([
      { lat: 19.04, lng: -98.2 },
      { lat: 17.07, lng: -96.72 },
    ]);
  });

  it("keeps the first day of a city visited twice and draws the way back", () => {
    const days = ["Puebla", "Puebla", "Oaxaca", "PUEBLA"].map((city, i) => ({ dayNumber: i + 1, city }));
    const { markers, path } = cityMap(days, [puebla, oaxaca]);
    expect(markers.map((m) => [m.city, m.label, m.ranges])).toEqual([
      ["Puebla", 1, ["dias 1 e 2", "dia 4"]],
      ["Oaxaca", 3, ["dia 3"]],
    ]);
    expect(path).toHaveLength(3);
    expect(cityMap([{ dayNumber: 1, city: "Puebla" }], [puebla]).path).toEqual([]);
    expect(cityKey("  Málaga ")).toBe("malaga");
  });
});

describe("locating cities", () => {
  afterEach(() => {
    ENV.googleMapsApiKey = "";
    vi.restoreAllMocks();
  });

  it("does nothing without a Google key", async () => {
    const owner = await account("Ari");
    const { tripId, days } = await tripWithDays(owner, 1);
    await owner.caller.itinerary.setCities({ tripId, days: [{ dayId: days[0].id, city: "Puebla" }] });
    const fetchMock = vi.spyOn(globalThis, "fetch");
    expect(await owner.caller.itinerary.cityPlaces({ tripId })).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("looks each city up once, with the trip's country, and retries only failed requests", async () => {
    const owner = await account("Mel");
    const trip = await owner.caller.trips.create({ name: "México", location: "Centro, México", numDays: 4 });
    const days = await owner.caller.itinerary.getDays({ tripId: trip!.id });
    await owner.caller.itinerary.setCities({
      tripId: trip!.id,
      days: ["Puebla", "Puebla", "Lugar Nenhum", "Erro"].map((city, i) => ({ dayId: days[i].id, city })),
    });

    ENV.googleMapsApiKey = "test-key";
    const queries: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      const body = JSON.parse(String((init as RequestInit).body));
      queries.push(`${body.textQuery}${body.includedType ? ` [${body.includedType}]` : ""}`);
      if (body.textQuery.startsWith("Erro")) return new Response("API not enabled", { status: 403 });
      const places = body.textQuery === "Puebla, México"
        ? [{ id: "p-puebla", formattedAddress: "Puebla, Pue., México", location: { latitude: 19.04, longitude: -98.2 } }]
        : [];
      return new Response(JSON.stringify({ places }), { status: 200 });
    });
    vi.spyOn(console, "error").mockImplementation(() => {});

    const places = await owner.caller.itinerary.cityPlaces({ tripId: trip!.id });
    expect(places).toEqual(
      expect.arrayContaining([
        { nameKey: "puebla", address: "Puebla, Pue., México", lat: 19.04, lng: -98.2 },
        { nameKey: "lugar nenhum", address: null, lat: null, lng: null },
      ])
    );
    expect(places).toHaveLength(2);
    expect(queries).toContain("Puebla, México [locality]");
    expect(queries.filter((q) => q.startsWith("Lugar Nenhum"))).toEqual([
      "Lugar Nenhum, México [locality]",
      "Lugar Nenhum [locality]",
      "Lugar Nenhum, México",
      "Lugar Nenhum",
    ]);

    queries.length = 0;
    await owner.caller.itinerary.cityPlaces({ tripId: trip!.id });
    expect(queries.every((q) => q.startsWith("Erro"))).toBe(true);
    expect(queries.length).toBeGreaterThan(0);
  });
});

describe("city legs", () => {
  it("fills the empty days after the one typed, and moves a whole leg when one day changes", () => {
    let cities = ["", "", "", "", ""];
    cities = propagateCity(cities, 0, "Sevilha");
    expect(cities).toEqual(["Sevilha", "Sevilha", "Sevilha", "Sevilha", "Sevilha"]);
    cities = propagateCity(cities, 2, "Málaga");
    expect(cities).toEqual(["Sevilha", "Sevilha", "Málaga", "Málaga", "Málaga"]);
    cities = propagateCity(cities, 4, "Granada");
    expect(cities).toEqual(["Sevilha", "Sevilha", "Málaga", "Málaga", "Granada"]);
    // Typing letter by letter keeps the leg together.
    cities = propagateCity(cities, 2, "Málag");
    cities = propagateCity(cities, 2, "Málaga ");
    expect(cities).toEqual(["Sevilha", "Sevilha", "Málaga ", "Málaga ", "Granada"]);
  });

  it("summarises legs in day order and treats accents and case as the same city", () => {
    const days = [
      { dayNumber: 3, city: "malaga" },
      { dayNumber: 1, city: "Sevilha" },
      { dayNumber: 2, city: "Sevilha" },
      { dayNumber: 4, city: "Málaga" },
      { dayNumber: 5, city: null },
      { dayNumber: 6, city: "Sevilha" },
    ];
    expect(cityRuns(days)).toEqual([
      { city: "Sevilha", firstDay: 1, lastDay: 2 },
      { city: "malaga", firstDay: 3, lastDay: 4 },
      { city: "Sevilha", firstDay: 6, lastDay: 6 },
    ]);
    expect([formatDayRange(1, 2), formatDayRange(3, 5), formatDayRange(6, 6)]).toEqual([
      "dias 1 e 2",
      "dias 3 a 5",
      "dia 6",
    ]);
    expect(distinctCities(["Sevilha", " sevilha", null, "Málaga", ""])).toEqual(["Sevilha", "Málaga"]);
  });
});

const req = { protocol: "https", headers: {} } as TrpcContext["req"];

async function account(name: string) {
  const email = `${name.toLowerCase()}-${randomUUID().slice(0, 8)}@example.com`;
  const res = { cookie: () => {} } as unknown as TrpcContext["res"];
  await appRouter.createCaller({ user: null, req, res }).auth.register({ name, email, password: "senha-secreta" });
  const user = await getUserByEmail(email);
  return { email, caller: appRouter.createCaller({ user: user!, req, res: {} as TrpcContext["res"] }) };
}

async function tripWithDays(owner: Awaited<ReturnType<typeof account>>, numDays = 4) {
  const trip = await owner.caller.trips.create({ name: "Andaluzia", startDate: "2027-04-10", numDays });
  const days = await owner.caller.itinerary.getDays({ tripId: trip!.id });
  return { tripId: trip!.id, days };
}

describe("day cities", () => {
  it("saves a city per day, tidied up, and clears it with an empty name", async () => {
    const owner = await account("Lia");
    const { tripId, days } = await tripWithDays(owner);

    const saved = await owner.caller.itinerary.setCities({
      tripId,
      days: [
        { dayId: days[0].id, city: "Sevilha" },
        { dayId: days[1].id, city: "  Sevilha " },
        { dayId: days[2].id, city: "Costa  del   Sol" },
      ],
    });
    expect(saved.map((d) => d.city)).toEqual(["Sevilha", "Sevilha", "Costa del Sol", null]);

    await owner.caller.itinerary.setCities({ tripId, days: [{ dayId: days[2].id, city: "  " }] });
    const after = await owner.caller.itinerary.getDays({ tripId });
    expect(after.map((d) => d.city)).toEqual(["Sevilha", "Sevilha", null, null]);
  });

  it("refuses a day from another trip and changes nothing", async () => {
    const owner = await account("Rui");
    const first = await tripWithDays(owner);
    const second = await tripWithDays(owner);

    await expect(
      owner.caller.itinerary.setCities({
        tripId: first.tripId,
        days: [
          { dayId: first.days[0].id, city: "Granada" },
          { dayId: second.days[0].id, city: "Granada" },
        ],
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect((await owner.caller.itinerary.getDays({ tripId: first.tripId }))[0].city).toBeNull();
  });

  it("lets people in the trip set cities and keeps everyone else out", async () => {
    const owner = await account("Eva");
    const friend = await account("Leo");
    const outsider = await account("Ivo");
    const { tripId, days } = await tripWithDays(owner, 2);
    await owner.caller.sharing.invite({ tripId, email: friend.email });

    await friend.caller.itinerary.setCities({ tripId, days: [{ dayId: days[1].id, city: "Málaga" }] });
    expect((await owner.caller.itinerary.getDays({ tripId }))[1].city).toBe("Málaga");

    await expect(
      outsider.caller.itinerary.setCities({ tripId, days: [{ dayId: days[0].id, city: "Cádiz" }] })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      owner.caller.itinerary.setCities({ tripId, days: [{ dayId: days[0].id, city: "x".repeat(121) }] })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});
