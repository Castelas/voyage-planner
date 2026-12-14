import { useEffect, useState } from "react";
import { trpc } from "@/lib/trpc";
import type { RouterOutputs } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Phone, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { formatDayDate, pluralize } from "@/lib/format";

type Day = RouterOutputs["itinerary"]["getDays"][number];
type Attraction = RouterOutputs["attractions"]["listByTrip"][number];

interface AccommodationsPanelProps {
  tripId: number;
  days: Day[];
  attractions: Attraction[];
  loading?: boolean;
  selectedAttractionId: number | null;
  onSelect: (id: number) => void;
  onAdd: () => void;
}

const NONE = "none";

export function AccommodationsPanel({
  tripId,
  days,
  attractions,
  loading = false,
  selectedAttractionId,
  onSelect,
  onAdd,
}: AccommodationsPanelProps) {
  const utils = trpc.useUtils();
  const accommodations = attractions.filter((a) => a.type === "accommodation");
  const coveredDays = days.filter((d) => d.accommodationId != null).length;

  const updateDayMutation = trpc.itinerary.updateDay.useMutation({
    onSuccess: () => utils.itinerary.getDays.invalidate({ tripId }),
    onError: () => toast.error("Não foi possível salvar"),
  });

  const deleteMutation = trpc.attractions.delete.useMutation({
    onSuccess: () => {
      utils.attractions.listByTrip.invalidate({ tripId });
      utils.itinerary.getDays.invalidate({ tripId });
    },
    onError: () => toast.error("Não foi possível remover"),
  });

  return (
    <div className="pb-6">
      <div className="flex items-center justify-between gap-4 px-4 pt-4 pb-3">
        <p className="text-sm text-ink-2">
          {loading ? "" : `${coveredDays} de ${pluralize(days.length, "dia", "dias")} com hotel`}
        </p>
        <Button onClick={onAdd}>
          <Plus /> Adicionar
        </Button>
      </div>

      {loading ? (
        <div className="space-y-px border-y border-rule">
          {[0, 1].map((i) => (
            <div key={i} className="h-16 bg-paper-2 motion-safe:animate-pulse" />
          ))}
        </div>
      ) : accommodations.length === 0 ? (
        <p className="border-y border-rule px-4 py-6 text-ink-2">Nenhum hotel ainda.</p>
      ) : (
        <ul className="divide-y divide-rule border-y border-rule">
          {accommodations.map((acc) => (
            <AccommodationRow
              key={acc.id}
              accommodation={acc}
              days={days.filter((d) => d.accommodationId === acc.id).length}
              isSelected={selectedAttractionId === acc.id}
              onSelect={() => onSelect(acc.id)}
              onDelete={() => deleteMutation.mutate({ id: acc.id })}
            />
          ))}
        </ul>
      )}

      {!loading && days.length > 0 && (
        <section className="mt-8">
          <h2 className="px-4 pb-3">Dia a dia</h2>
          <ul className="divide-y divide-rule border-y border-rule">
            {days.map((day) => (
              <li key={day.id} className="flex items-center gap-4 px-4 py-2">
                <span className="w-8 shrink-0 text-xl font-semibold tabular-nums">{day.dayNumber}</span>
                <span className="min-w-0 flex-1 text-sm text-ink-2">
                  <span className="block">{day.date ? formatDayDate(day.date) : day.label || `Dia ${day.dayNumber}`}</span>
                  {day.city && <span className="small-print block truncate">{day.city}</span>}
                </span>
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
                  <SelectTrigger size="sm" className="w-[52%]" aria-label={`Hotel do dia ${day.dayNumber}`}>
                    <SelectValue placeholder="Escolher" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Sem hotel</SelectItem>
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

function AccommodationRow({
  accommodation,
  days,
  isSelected,
  onSelect,
  onDelete,
}: {
  accommodation: Attraction;
  days: number;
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
      className={cn(
        "flex items-start gap-2 px-4 py-3 transition-colors duration-(--dur-micro) hover:bg-paper-2",
        isSelected && "bg-paper-2"
      )}
    >
      <span className="pin pin--sm pin--lodging mt-1" aria-hidden="true">
        <span>H</span>
      </span>
      <div className="min-w-0 flex-1">
        <button type="button" onClick={onSelect} aria-pressed={isSelected} className="block w-full text-left">
          <span className="line-clamp-2 font-semibold text-ink">{accommodation.name}</span>
          {accommodation.address && <span className="block truncate text-sm text-ink-3">{accommodation.address}</span>}
        </button>
        <p className="small-print mt-1 flex flex-wrap items-center gap-x-3">
          <span>{days > 0 ? pluralize(days, "dia", "dias") : "Nenhum dia"}</span>
          {accommodation.phoneNumber && (
            <a
              href={`tel:${accommodation.phoneNumber.replace(/\s/g, "")}`}
              className="inline-flex items-center gap-1 underline decoration-1 underline-offset-2 hover:text-ink"
            >
              <Phone className="size-3" aria-hidden="true" />
              {accommodation.phoneNumber}
            </a>
          )}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {confirming ? (
          <Button variant="destructive" size="sm" onClick={onDelete}>
            Remover
          </Button>
        ) : (
          <Button variant="ghost" size="icon-sm" aria-label={`Remover ${accommodation.name}`} onClick={() => setConfirming(true)}>
            <Trash2 />
          </Button>
        )}
      </div>
    </li>
  );
}
