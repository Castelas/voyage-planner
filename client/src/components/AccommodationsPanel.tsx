import { useEffect, useState } from "react";
import { trpc } from "@/lib/trpc";
import type { RouterOutputs } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BedDouble, MapPin, Phone, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { formatDayDate, pluralize } from "@/lib/format";

type Day = RouterOutputs["itinerary"]["getDays"][number];
type Attraction = RouterOutputs["attractions"]["listByTrip"][number];

interface AccommodationsPanelProps {
  tripId: number;
  days: Day[];
  attractions: Attraction[];
  selectedAttractionId: number | null;
  onSelect: (id: number) => void;
  onAdd: () => void;
}

const NONE = "none";

export function AccommodationsPanel({
  tripId,
  days,
  attractions,
  selectedAttractionId,
  onSelect,
  onAdd,
}: AccommodationsPanelProps) {
  const utils = trpc.useUtils();
  const accommodations = attractions.filter((a) => a.type === "accommodation");
  const coveredDays = days.filter((d) => d.accommodationId != null).length;
  const percent = days.length ? Math.round((coveredDays / days.length) * 100) : 0;

  const updateDayMutation = trpc.itinerary.updateDay.useMutation({
    onSuccess: () => utils.itinerary.getDays.invalidate({ tripId }),
    onError: () => toast.error("Não foi possível salvar"),
  });

  const deleteMutation = trpc.attractions.delete.useMutation({
    onSuccess: () => {
      utils.attractions.listByTrip.invalidate({ tripId });
      utils.itinerary.getDays.invalidate({ tripId });
      toast.success("Alojamento removido");
    },
  });

  return (
    <div className="space-y-5 p-4">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-blue-500 via-indigo-500 to-violet-600 p-5 text-white shadow-lg shadow-indigo-500/20">
        <div className="bg-dots absolute inset-0 opacity-60" />
        <div className="absolute -right-10 -top-12 size-40 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex items-center gap-4">
          <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/20 backdrop-blur">
            <BedDouble className="size-6" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold">Onde vocês vão dormir</h2>
            <p className="text-sm text-white/80">
              {coveredDays} de {pluralize(days.length, "dia", "dias")} com alojamento definido
            </p>
          </div>
        </div>
        <div
          className="relative mt-4 h-2 overflow-hidden rounded-full bg-white/25"
          role="meter"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-label="Dias com alojamento"
        >
          <div className="h-full rounded-full bg-white transition-all duration-500" style={{ width: `${percent}%` }} />
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold">Seus alojamentos</h3>
          <Button size="sm" onClick={onAdd} className="rounded-xl">
            <Plus /> Adicionar
          </Button>
        </div>

        {accommodations.length === 0 ? (
          <button
            type="button"
            onClick={onAdd}
            className="w-full rounded-2xl border-2 border-dashed border-blue-200 bg-blue-50/50 p-6 text-center transition-colors hover:border-blue-400 hover:bg-blue-50"
          >
            <BedDouble className="mx-auto mb-2 size-8 text-blue-400" />
            <p className="text-sm font-semibold">Nenhum alojamento ainda</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Busque seu hotel ou Airbnb e ele aparece em azul no mapa.
            </p>
          </button>
        ) : (
          <ul className="space-y-2">
            {accommodations.map((acc) => (
              <AccommodationCard
                key={acc.id}
                accommodation={acc}
                nights={days.filter((d) => d.accommodationId === acc.id).length}
                isSelected={selectedAttractionId === acc.id}
                onSelect={() => onSelect(acc.id)}
                onDelete={() => deleteMutation.mutate({ id: acc.id })}
              />
            ))}
          </ul>
        )}
      </section>

      {days.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-base font-bold">Dia a dia</h3>
          <ul className="space-y-2">
            {days.map((day) => (
              <li key={day.id} className="flex items-center gap-3 rounded-2xl border bg-card p-2.5 pl-3 shadow-soft">
                <span
                  className={cn(
                    "grid size-9 shrink-0 place-items-center rounded-full font-display text-sm font-extrabold",
                    day.accommodationId ? "bg-blue-500 text-white" : "bg-blue-50 text-blue-400"
                  )}
                >
                  {day.dayNumber}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{day.label || `Dia ${day.dayNumber}`}</p>
                  {day.date && <p className="text-xs text-muted-foreground">{formatDayDate(day.date)}</p>}
                </div>
                <Select
                  value={day.accommodationId ? String(day.accommodationId) : NONE}
                  disabled={accommodations.length === 0}
                  onValueChange={(value) =>
                    updateDayMutation.mutate({
                      dayId: day.id,
                      accommodationId: value === NONE ? null : Number(value),
                    })
                  }
                >
                  <SelectTrigger className="h-9 w-[46%] rounded-xl text-xs">
                    <SelectValue placeholder="Escolher" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Sem alojamento</SelectItem>
                    {accommodations.map((acc) => (
                      <SelectItem key={acc.id} value={String(acc.id)}>
                        {acc.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function AccommodationCard({
  accommodation,
  nights,
  isSelected,
  onSelect,
  onDelete,
}: {
  accommodation: Attraction;
  nights: number;
  isSelected: boolean;
  onSelect: () => void;
  onDelete: () => void;
}) {
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!confirming) return;
    const timer = setTimeout(() => setConfirming(false), 3000);
    return () => clearTimeout(timer);
  }, [confirming]);

  return (
    <li
      id={`attraction-${accommodation.id}`}
      onClick={onSelect}
      className={cn(
        "flex cursor-pointer items-start gap-3 rounded-2xl border bg-card p-3 shadow-soft transition-all hover:-translate-y-0.5 hover:shadow-md",
        isSelected && "border-blue-300 ring-2 ring-blue-400/60"
      )}
    >
      <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-blue-400 to-indigo-600 text-white">
        <BedDouble className="size-6" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold">{accommodation.name}</p>
        {accommodation.address && (
          <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
            <MapPin className="size-3 shrink-0" />
            <span className="truncate">{accommodation.address}</span>
          </p>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span
            className={cn(
              "rounded-full px-2.5 py-1 text-xs font-semibold",
              nights > 0 ? "bg-blue-100 text-blue-700" : "bg-muted text-muted-foreground"
            )}
          >
            {nights > 0 ? pluralize(nights, "dia", "dias") : "Nenhum dia ainda"}
          </span>
          {accommodation.phoneNumber && (
            <a
              href={`tel:${accommodation.phoneNumber.replace(/\s/g, "")}`}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50"
            >
              <Phone className="size-3" />
              {accommodation.phoneNumber}
            </a>
          )}
          <button
            type="button"
            aria-label="Remover alojamento"
            onClick={(e) => {
              e.stopPropagation();
              if (confirming) onDelete();
              else setConfirming(true);
            }}
            className={cn(
              "ml-auto inline-flex h-7 items-center gap-1 rounded-full px-2 text-xs font-semibold transition-colors",
              confirming ? "bg-red-500 text-white" : "text-muted-foreground/70 hover:bg-red-50 hover:text-red-600"
            )}
          >
            <Trash2 className="size-3.5" />
            {confirming && "Remover?"}
          </button>
        </div>
      </div>
    </li>
  );
}
