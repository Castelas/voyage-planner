import { useState } from "react";
import { trpc } from "@/lib/trpc";
import type { RouterOutputs } from "@/lib/trpc";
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
import { BedDouble, ChevronDown, Clock, MapPinned, Navigation, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { formatDayDate, pluralize } from "@/lib/format";

type Day = RouterOutputs["itinerary"]["getDays"][number];
type Attraction = RouterOutputs["attractions"]["listByTrip"][number];
type ScheduleEntry = RouterOutputs["itinerary"]["getSchedule"][number];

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
  route?: { totalDistance: string; totalDuration: string } | null;
}

export function ItineraryPanelV2({
  days,
  attractions,
  schedule,
  selectedDayId,
  onSelectDay,
  tripId,
  route,
}: ItineraryPanelV2Props) {
  const [newStopTime, setNewStopTime] = useState<Record<number, string>>({});
  const utils = trpc.useUtils();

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
  const accommodationsById = new Map(
    attractions.filter((a) => a.type === "accommodation").map((a) => [a.id, a])
  );
  const dayOfAttraction = new Map(schedule.map((entry) => [entry.attractionId, entry.dayId]));
  const dayLabel = (dayId: number) => {
    const day = days.find((d) => d.id === dayId);
    return day ? day.label || `Dia ${day.dayNumber}` : "";
  };

  if (days.length === 0) {
    return <p className="p-6 text-center text-sm text-muted-foreground">Nenhum dia nesta viagem.</p>;
  }

  return (
    <div className="p-4">
      <p className="mb-4 flex items-center gap-2 text-sm text-muted-foreground">
        <MapPinned className="size-4 text-primary" />
        Abra um dia para ver as paradas e a rota no mapa.
      </p>

      <ol className="relative space-y-3">
        {days.map((day, index) => {
          const stops = stopsForDay(day.id, schedule, attractions);
          const isOpen = selectedDayId === day.id;
          const accommodation = day.accommodationId ? accommodationsById.get(day.accommodationId) : undefined;
          const unscheduled = sightseeing.filter((a) => !dayOfAttraction.has(a.id));
          const elsewhere = sightseeing.filter(
            (a) => dayOfAttraction.has(a.id) && dayOfAttraction.get(a.id) !== day.id
          );
          const mappedStops = stops.filter((s) => s.attraction.lat != null && s.attraction.lng != null);

          return (
            <li key={day.id} className="relative pl-12">
              {index < days.length - 1 && (
                <span className="absolute -bottom-3 left-[19px] top-11 w-0.5 rounded-full bg-violet-200" />
              )}
              <button
                type="button"
                aria-label={`Abrir ${day.label || `Dia ${day.dayNumber}`}`}
                onClick={() => onSelectDay(isOpen ? null : day.id)}
                className={cn(
                  "absolute left-0 top-2 grid size-10 place-items-center rounded-full font-display text-base font-extrabold transition-all",
                  isOpen
                    ? "bg-gradient-to-br from-violet-600 to-fuchsia-500 text-white shadow-lg shadow-violet-500/30"
                    : stops.length > 0
                      ? "bg-violet-200 text-violet-800"
                      : "bg-violet-100 text-violet-500"
                )}
              >
                {day.dayNumber}
              </button>

              <div
                className={cn(
                  "overflow-hidden rounded-2xl border bg-card shadow-soft transition-all",
                  isOpen && "border-primary/30 ring-2 ring-primary/20"
                )}
              >
                <button
                  type="button"
                  onClick={() => onSelectDay(isOpen ? null : day.id)}
                  className="flex w-full items-center gap-3 p-3.5 text-left"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-[15px] font-bold">
                      {day.label || `Dia ${day.dayNumber}`}
                      {day.date && (
                        <span className="ml-1.5 font-sans text-sm font-normal text-muted-foreground">
                          · {formatDayDate(day.date)}
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                      <span>{stops.length > 0 ? pluralize(stops.length, "parada", "paradas") : "Dia livre"}</span>
                      {day.startTime && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-3" />
                          {day.startTime}
                          {day.endTime && `–${day.endTime}`}
                        </span>
                      )}
                      {accommodation && (
                        <span className="inline-flex min-w-0 items-center gap-1 text-blue-600">
                          <BedDouble className="size-3 shrink-0" />
                          <span className="truncate">{accommodation.name}</span>
                        </span>
                      )}
                    </p>
                  </div>
                  <ChevronDown
                    className={cn("size-5 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-180")}
                  />
                </button>

                {isOpen && (
                  <div className="space-y-3 border-t bg-secondary/40 p-3.5 animate-in fade-in slide-in-from-top-1">
                    {mappedStops.length >= 2 ? (
                      route && (
                        <div className="flex items-center gap-2 rounded-xl bg-violet-600 px-3 py-2 text-xs font-semibold text-white">
                          <Navigation className="size-3.5" />
                          Rota de carro: {route.totalDistance} · {route.totalDuration}
                        </div>
                      )
                    ) : (
                      stops.length > 0 && (
                        <p className="text-xs text-muted-foreground">
                          Com duas paradas no mapa, a rota do dia aparece aqui.
                        </p>
                      )
                    )}

                    {stops.length === 0 ? (
                      <p className="rounded-xl border border-dashed bg-card px-3 py-4 text-center text-sm text-muted-foreground">
                        Nenhuma parada ainda. Escolha uma atração abaixo.
                      </p>
                    ) : (
                      <ol className="space-y-2">
                        {stops.map((stop, i) => (
                          <li
                            key={stop.entryId}
                            className="flex items-center gap-2.5 rounded-xl border bg-card px-2.5 py-2"
                          >
                            <span
                              className={cn(
                                "grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white",
                                stop.attraction.status === "confirmed" ? "bg-emerald-500" : "bg-amber-500"
                              )}
                            >
                              {i + 1}
                            </span>
                            <span className="min-w-0 flex-1 truncate text-sm font-medium">{stop.attraction.name}</span>
                            <input
                              type="time"
                              aria-label={`Horário de ${stop.attraction.name}`}
                              defaultValue={stop.time ?? ""}
                              onBlur={(e) => {
                                const time = e.target.value || undefined;
                                if ((time ?? null) === stop.time) return;
                                assignMutation.mutate({ attractionId: stop.attraction.id, dayId: day.id, time });
                              }}
                              className="h-7 w-[84px] rounded-lg border-0 bg-violet-50 px-1.5 text-xs font-semibold text-violet-700 outline-none focus:ring-2 focus:ring-primary/40 [&::-webkit-calendar-picker-indicator]:hidden"
                            />
                            <button
                              type="button"
                              aria-label={`Tirar ${stop.attraction.name} do dia`}
                              onClick={() => removeMutation.mutate({ attractionId: stop.attraction.id })}
                              className="grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-red-50 hover:text-red-500"
                            >
                              <X className="size-4" />
                            </button>
                          </li>
                        ))}
                      </ol>
                    )}

                    {sightseeing.length > 0 ? (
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
                          <SelectTrigger className="h-10 flex-1 rounded-xl bg-card">
                            <span className="flex items-center gap-1.5 text-muted-foreground">
                              <Plus className="size-4 text-primary" />
                              <SelectValue placeholder="Adicionar parada" />
                            </span>
                          </SelectTrigger>
                          <SelectContent>
                            {unscheduled.length > 0 && (
                              <SelectGroup>
                                <SelectLabel>Sem dia definido</SelectLabel>
                                {unscheduled.map((a) => (
                                  <SelectItem key={a.id} value={String(a.id)}>
                                    {a.name}
                                  </SelectItem>
                                ))}
                              </SelectGroup>
                            )}
                            {elsewhere.length > 0 && (
                              <SelectGroup>
                                <SelectLabel>Mover de outro dia</SelectLabel>
                                {elsewhere.map((a) => (
                                  <SelectItem key={a.id} value={String(a.id)}>
                                    {a.name} · {dayLabel(dayOfAttraction.get(a.id)!)}
                                  </SelectItem>
                                ))}
                              </SelectGroup>
                            )}
                            {unscheduled.length === 0 && elsewhere.length === 0 && (
                              <div className="px-2 py-3 text-center text-sm text-muted-foreground">
                                Todas as atrações já estão neste dia.
                              </div>
                            )}
                          </SelectContent>
                        </Select>
                        <Input
                          type="time"
                          aria-label="Horário da nova parada"
                          value={newStopTime[day.id] ?? ""}
                          onChange={(e) => setNewStopTime((prev) => ({ ...prev, [day.id]: e.target.value }))}
                          className="h-10 w-[116px] rounded-xl bg-card"
                        />
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Adicione atrações na aba Atrações para montar o dia.
                      </p>
                    )}

                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Clock className="size-3.5" />
                      <span>Dia das</span>
                      <input
                        type="time"
                        aria-label="Início do dia"
                        defaultValue={day.startTime ?? ""}
                        onBlur={(e) =>
                          e.target.value !== (day.startTime ?? "") &&
                          updateDayMutation.mutate({ dayId: day.id, startTime: e.target.value })
                        }
                        className="h-7 rounded-lg border bg-card px-1.5 text-xs outline-none focus:ring-2 focus:ring-primary/40"
                      />
                      <span>às</span>
                      <input
                        type="time"
                        aria-label="Fim do dia"
                        defaultValue={day.endTime ?? ""}
                        onBlur={(e) =>
                          e.target.value !== (day.endTime ?? "") &&
                          updateDayMutation.mutate({ dayId: day.id, endTime: e.target.value })
                        }
                        className="h-7 rounded-lg border bg-card px-1.5 text-xs outline-none focus:ring-2 focus:ring-primary/40"
                      />
                    </div>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
