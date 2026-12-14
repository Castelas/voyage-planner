import { useState } from "react";
import { trpc } from "@/lib/trpc";
import type { RouterOutputs } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { pinGlyph, pinTone } from "@/components/SiciliaMap";
import { CitiesDialog } from "@/components/CitiesDialog";
import { FlightsDialog } from "@/components/FlightsDialog";
import {
  BedDouble,
  ChevronDown,
  ChevronRight,
  MapPin,
  Plane,
  PlaneLanding,
  PlaneTakeoff,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { formatDayDate, formatDistance, formatDuration, pluralize } from "@/lib/format";
import { cityRuns, formatDayRange } from "@shared/cities";
import { flightAirport, flightDays, flightsFor, flightWhen, type FlightDirection } from "@shared/flights";

type Day = RouterOutputs["itinerary"]["getDays"][number];
type Attraction = RouterOutputs["attractions"]["listByTrip"][number];
type ScheduleEntry = RouterOutputs["itinerary"]["getSchedule"][number];
type Flight = RouterOutputs["flights"]["list"][number];

export type DayStop = { entryId: number; time: string | null; attraction: Attraction };

export function stopsForDay(dayId: number, schedule: ScheduleEntry[], attractions: Attraction[]): DayStop[] {
  const byId = new Map(attractions.map((a) => [a.id, a]));
  return schedule
    .filter((entry) => entry.dayId === dayId && byId.has(entry.attractionId))
    .map((entry) => ({ entryId: entry.id, time: entry.time, attraction: byId.get(entry.attractionId)! }))
    .sort((a, b) => (a.time ?? "99:99").localeCompare(b.time ?? "99:99") || a.entryId - b.entryId);
}

interface ItineraryPanelV2Props {
  days: Day[];
  attractions: Attraction[];
  schedule: ScheduleEntry[];
  selectedDayId: number | null;
  onSelectDay: (dayId: number | null) => void;
  tripId: number;
  route?: { distanceMeters: number; durationSeconds: number } | null;
  loading?: boolean;
}

export function ItineraryPanelV2({
  days,
  attractions,
  schedule,
  selectedDayId,
  onSelectDay,
  tripId,
  route,
  loading = false,
}: ItineraryPanelV2Props) {
  const [newStopTime, setNewStopTime] = useState<Record<number, string>>({});
  const [citiesOpen, setCitiesOpen] = useState(false);
  const [flightsOpen, setFlightsOpen] = useState(false);
  const utils = trpc.useUtils();
  const { data: flights = [] } = trpc.flights.list.useQuery({ tripId });

  const refreshSchedule = () => utils.itinerary.getSchedule.invalidate({ tripId });

  const assignMutation = trpc.itinerary.assignToDay.useMutation({
    onSuccess: refreshSchedule,
    onError: () => toast.error("Não foi possível salvar a parada"),
  });
  const removeMutation = trpc.itinerary.removeFromDay.useMutation({
    onSuccess: refreshSchedule,
    onError: () => toast.error("Não foi possível remover a parada"),
  });
  const updateDayMutation = trpc.itinerary.updateDay.useMutation({
    onSuccess: () => utils.itinerary.getDays.invalidate({ tripId }),
    onError: () => toast.error("Não foi possível salvar o horário"),
  });

  const sightseeing = attractions.filter((a) => a.type !== "accommodation");
  const accommodationsById = new Map(attractions.filter((a) => a.type === "accommodation").map((a) => [a.id, a]));
  const dayOfAttraction = new Map(schedule.map((entry) => [entry.attractionId, entry.dayId]));
  const dayLabel = (dayId: number) => {
    const day = days.find((d) => d.id === dayId);
    return day ? day.label || `Dia ${day.dayNumber}` : "";
  };

  if (loading) {
    return (
      <div className="space-y-px border-b border-rule">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-16 bg-paper-2 motion-safe:animate-pulse" />
        ))}
      </div>
    );
  }

  if (days.length === 0) {
    return <p className="px-4 py-10 text-ink-2">Nenhum dia nesta viagem.</p>;
  }

  const legs = cityRuns(days);
  const { landing, takeoff, arrivalDayId, departureDayId } = flightDays(days, flights);
  const arrivals = flightsFor(flights, "arrival");
  const departures = flightsFor(flights, "departure");

  return (
    <>
      <div className="flex items-center gap-3 border-b border-rule px-4 py-3">
        {legs.length > 0 && (
          <ol aria-label="Cidades da viagem" className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            {legs.map((leg, i) => (
              <li key={`${leg.firstDay}-${leg.city}`} className="flex items-center gap-2">
                {i > 0 && <ChevronRight className="size-3.5 text-ink-3" aria-hidden="true" />}
                <span>
                  <span className="font-semibold">{leg.city}</span>{" "}
                  <span className="small-print whitespace-nowrap">{formatDayRange(leg.firstDay, leg.lastDay)}</span>
                </span>
              </li>
            ))}
          </ol>
        )}
        <span className="ml-auto flex shrink-0 gap-2">
          <Button variant="outline" size="sm" onClick={() => setCitiesOpen(true)}>
            <MapPin /> {legs.length > 0 ? "Cidades" : "Definir cidades"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setFlightsOpen(true)}>
            <Plane /> Voos
          </Button>
        </span>
      </div>
      <CitiesDialog tripId={tripId} days={days} open={citiesOpen} onOpenChange={setCitiesOpen} />
      <FlightsDialog tripId={tripId} flights={flights} open={flightsOpen} onOpenChange={setFlightsOpen} />
      {arrivals.length > 0 && <FlightCard direction="arrival" flights={arrivals} onEdit={() => setFlightsOpen(true)} />}
      <ol className="divide-y divide-rule border-b border-rule">
        {days.map((day) => {
          const stops = stopsForDay(day.id, schedule, attractions);
          const isOpen = selectedDayId === day.id;
          const accommodation = day.accommodationId ? accommodationsById.get(day.accommodationId) : undefined;
          const unscheduled = sightseeing.filter((a) => !dayOfAttraction.has(a.id));
          const elsewhere = sightseeing.filter((a) => dayOfAttraction.has(a.id) && dayOfAttraction.get(a.id) !== day.id);
          const name = day.label || `Dia ${day.dayNumber}`;

          return (
            <li key={day.id} className={cn(isOpen && "bg-paper-2")}>
              <button
                type="button"
                aria-expanded={isOpen}
                aria-label={`Abrir ${name}`}
                onClick={() => onSelectDay(isOpen ? null : day.id)}
                className="flex w-full items-center gap-4 px-4 py-3 text-left transition-colors duration-(--dur-micro) hover:bg-paper-2"
              >
                <span className="w-8 shrink-0 text-2xl font-semibold tabular-nums text-ink">{day.dayNumber}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-ink">
                    {day.date ? formatDayDate(day.date) : name}
                  </span>
                  <span className="small-print flex flex-wrap gap-x-3">
                    {day.city && (
                      <span className="inline-flex min-w-0 items-center gap-1 text-ink-2">
                        <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{day.city}</span>
                      </span>
                    )}
                    {day.id === arrivalDayId && (
                      <span className="inline-flex items-center gap-1 text-ink-2">
                        <PlaneLanding className="size-3.5 shrink-0" aria-hidden="true" />
                        {landing?.arrivalTime ? `chega ${landing.arrivalTime}` : "chegada"}
                      </span>
                    )}
                    {day.id === departureDayId && (
                      <span className="inline-flex items-center gap-1 text-ink-2">
                        <PlaneTakeoff className="size-3.5 shrink-0" aria-hidden="true" />
                        {takeoff?.departureTime ? `parte ${takeoff.departureTime}` : "partida"}
                      </span>
                    )}
                    <span>{stops.length > 0 ? pluralize(stops.length, "parada", "paradas") : "Dia livre"}</span>
                    {accommodation && (
                      <span className="inline-flex min-w-0 items-center gap-1">
                        <BedDouble className="size-3.5 shrink-0 text-lodging" aria-hidden="true" />
                        <span className="truncate">{accommodation.name}</span>
                      </span>
                    )}
                  </span>
                </span>
                <ChevronDown
                  className={cn("size-5 shrink-0 text-ink-3 transition-transform duration-(--dur-short)", isOpen && "rotate-180")}
                  aria-hidden="true"
                />
              </button>

              {isOpen && (
                <div className="space-y-4 px-4 pb-4 pl-16">
                  {route && stops.length > 1 && (
                    <p className="small-print">
                      {formatDistance(route.distanceMeters)} de carro, {formatDuration(route.durationSeconds)}
                    </p>
                  )}

                  {stops.length === 0 ? (
                    <p className="text-sm text-ink-3">Nenhuma parada.</p>
                  ) : (
                    <ol className="divide-y divide-rule border-y border-rule">
                      {stops.map((stop, i) => (
                        <li key={stop.entryId} className="flex items-center gap-3 py-2">
                          <span className={cn("pin pin--sm", pinTone(stop.attraction))} aria-hidden="true">
                            <span>{pinGlyph(stop.attraction, i + 1)}</span>
                          </span>
                          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{stop.attraction.name}</span>
                          <Input
                            type="time"
                            aria-label={`Horário de ${stop.attraction.name}`}
                            defaultValue={stop.time ?? ""}
                            onBlur={(e) => {
                              const time = e.target.value || undefined;
                              if ((time ?? null) === stop.time) return;
                              assignMutation.mutate({ attractionId: stop.attraction.id, dayId: day.id, time });
                            }}
                            className="h-8 w-[5.5rem] px-1.5 tabular-nums [&::-webkit-calendar-picker-indicator]:hidden"
                          />
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Tirar ${stop.attraction.name} do dia`}
                            onClick={() => removeMutation.mutate({ attractionId: stop.attraction.id })}
                          >
                            <X />
                          </Button>
                        </li>
                      ))}
                    </ol>
                  )}

                  {sightseeing.length > 0 && (
                    <div className="flex gap-2">
                      <Select
                        value=""
                        onValueChange={(value) => {
                          assignMutation.mutate({
                            attractionId: Number(value),
                            dayId: day.id,
                            time: newStopTime[day.id] || undefined,
                          });
                          setNewStopTime((prev) => ({ ...prev, [day.id]: "" }));
                        }}
                      >
                        <SelectTrigger className="min-w-0 flex-1" aria-label="Adicionar parada">
                          <SelectValue placeholder="Adicionar parada" />
                        </SelectTrigger>
                        <SelectContent>
                          {unscheduled.length > 0 && (
                            <SelectGroup>
                              <SelectLabel>Sem dia</SelectLabel>
                              {unscheduled.map((a) => (
                                <SelectItem key={a.id} value={String(a.id)}>
                                  {a.name}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          )}
                          {elsewhere.length > 0 && (
                            <SelectGroup>
                              <SelectLabel>Em outro dia</SelectLabel>
                              {elsewhere.map((a) => (
                                <SelectItem key={a.id} value={String(a.id)}>
                                  {a.name} ({dayLabel(dayOfAttraction.get(a.id)!)})
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          )}
                          {unscheduled.length === 0 && elsewhere.length === 0 && (
                            <p className="px-2 py-3 text-sm text-ink-3">Todas já estão neste dia.</p>
                          )}
                        </SelectContent>
                      </Select>
                      <Input
                        type="time"
                        aria-label="Horário da nova parada"
                        value={newStopTime[day.id] ?? ""}
                        onChange={(e) => setNewStopTime((prev) => ({ ...prev, [day.id]: e.target.value }))}
                        className="w-[7.5rem]"
                      />
                    </div>
                  )}

                  <div className="flex items-center gap-2 text-sm text-ink-3">
                    <span>Das</span>
                    <Input
                      type="time"
                      aria-label="Início do dia"
                      defaultValue={day.startTime ?? ""}
                      onBlur={(e) =>
                        e.target.value !== (day.startTime ?? "") &&
                        updateDayMutation.mutate({ dayId: day.id, startTime: e.target.value })
                      }
                      className="h-8 w-[7.5rem]"
                    />
                    <span>às</span>
                    <Input
                      type="time"
                      aria-label="Fim do dia"
                      defaultValue={day.endTime ?? ""}
                      onBlur={(e) =>
                        e.target.value !== (day.endTime ?? "") &&
                        updateDayMutation.mutate({ dayId: day.id, endTime: e.target.value })
                      }
                      className="h-8 w-[7.5rem]"
                    />
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {departures.length > 0 && (
        <FlightCard direction="departure" flights={departures} onEdit={() => setFlightsOpen(true)} />
      )}
    </>
  );
}

// Opens the airport in Google Maps (the app on phones), for directions.
function mapsLink(name: string | null, address: string, placeId: string | null) {
  const params = new URLSearchParams({ api: "1", query: [name, address].filter(Boolean).join(", ") });
  if (placeId) params.set("query_place_id", placeId);
  return `https://www.google.com/maps/search/?${params}`;
}

function FlightCard({ direction, flights, onEdit }: { direction: FlightDirection; flights: Flight[]; onEdit: () => void }) {
  const Icon = direction === "arrival" ? PlaneLanding : PlaneTakeoff;
  const title = direction === "arrival" ? "Chegada" : "Partida";
  return (
    <section aria-label={title} className="flex gap-3 border-b border-rule bg-paper-2 px-4 py-3">
      <Icon className="mt-0.5 size-5 shrink-0 text-ink-2" aria-hidden="true" />
      <div className="min-w-0 flex-1 space-y-2">
        <p className="small-print">{title}</p>
        {flights.map((flight) => {
          const airport = flightAirport(flight);
          const when = flightWhen(flight);
          const details = [
            when.date && formatDayDate(when.date),
            when.time,
            [flight.airline, flight.flightNumber].filter(Boolean).join(" "),
          ].filter(Boolean);
          return (
            <div key={flight.id} className="text-sm">
              <p className="font-semibold">{airport ?? "Aeroporto a definir"}</p>
              {flight.airportAddress && (
                <a
                  href={mapsLink(airport, flight.airportAddress, flight.airportPlaceId)}
                  target="_blank"
                  rel="noreferrer"
                  className="small-print block underline-offset-2 hover:underline"
                >
                  {flight.airportAddress}
                </a>
              )}
              {details.length > 0 && (
                <p className="small-print flex flex-wrap gap-x-3">
                  {details.map((detail) => (
                    <span key={detail}>{detail}</span>
                  ))}
                </p>
              )}
            </div>
          );
        })}
      </div>
      <Button variant="ghost" size="sm" onClick={onEdit} aria-label={`Editar ${title.toLowerCase()}`}>
        Editar
      </Button>
    </section>
  );
}
