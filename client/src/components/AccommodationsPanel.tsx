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
      <div className="flex items-end justify-between gap-4 px-4 pt-5 pb-3">
        <div>
          <h2>Hotéis</h2>
          <p className="small-print mt-1">
            {coveredDays} de {pluralize(days.length, "dia", "dias")} com hotel
          </p>
        </div>
        <Button onClick={onAdd}>
          <Plus /> Adicionar
        </Button>
      </div>

      {accommodations.length === 0 ? (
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

      {days.length > 0 && (
        <section className="mt-8">
          <h2 className="px-4 pb-3">Dia a dia</h2>
          <ul className="divide-y divide-rule border-y border-rule">
            {days.map((day) => (
              <li key={day.id} className="flex items-center gap-4 px-4 py-2">
                <span className="w-8 shrink-0 text-xl font-semibold tabular-nums">{day.dayNumber}</span>
                <span className="min-w-0 flex-1 text-sm text-ink-2">
                  {day.date ? formatDayDate(day.date) : day.label || `Dia ${day.dayNumber}`}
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
      <button type="button" onClick={onSelect} aria-pressed={isSelected} className="flex min-w-0 flex-1 items-start gap-3 text-left">
        <span className="pin pin--sm pin--lodging mt-1" aria-hidden="true">
          <span>H</span>
        </span>
        <span className="min-w-0">
          <span className="block truncate font-semibold text-ink">{accommodation.name}</span>
          {accommodation.address && <span className="block truncate text-sm text-ink-3">{accommodation.address}</span>}
          <span className="small-print mt-1 block">{days > 0 ? pluralize(days, "dia", "dias") : "Nenhum dia"}</span>
        </span>
      </button>
      <div className="flex shrink-0 items-center gap-1">
        {accommodation.phoneNumber && (
          <Button asChild variant="link" size="sm">
            <a href={`tel:${accommodation.phoneNumber.replace(/\s/g, "")}`}>
              <Phone aria-hidden="true" />
              {accommodation.phoneNumber}
            </a>
          </Button>
        )}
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
