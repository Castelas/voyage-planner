import { useState } from "react";
import { trpc } from "@/lib/trpc";
import type { RouterOutputs } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { formatDayDate } from "@/lib/format";
import { distinctCities, propagateCity } from "@shared/cities";

type Day = RouterOutputs["itinerary"]["getDays"][number];

interface CitiesDialogProps {
  tripId: number;
  days: Day[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CitiesDialog({ tripId, days, open, onOpenChange }: CitiesDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader className="text-left">
          <DialogTitle>Cidades</DialogTitle>
          <DialogDescription>Os dias seguintes com a mesma cidade mudam junto.</DialogDescription>
        </DialogHeader>
        {/* Mounted only while open, so every opening starts from the saved cities. */}
        <CitiesForm tripId={tripId} days={days} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function CitiesForm({ tripId, days, onDone }: { tripId: number; days: Day[]; onDone: () => void }) {
  const utils = trpc.useUtils();
  const [cities, setCities] = useState(() => days.map((day) => day.city ?? ""));
  const suggestions = distinctCities(days.map((day) => day.city));

  const save = trpc.itinerary.setCities.useMutation({
    onSuccess: (updated) => {
      utils.itinerary.getDays.setData({ tripId }, updated);
      // New city names are looked up for the map on the next read.
      utils.itinerary.cityPlaces.invalidate({ tripId });
      onDone();
    },
    onError: () => toast.error("Não foi possível salvar as cidades"),
  });

  const changes = days
    .map((day, i) => ({ dayId: day.id, city: cities[i].trim(), before: day.city ?? "" }))
    .filter((row) => row.city !== row.before)
    .map(({ dayId, city }) => ({ dayId, city }));

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (changes.length === 0) onDone();
        else save.mutate({ tripId, days: changes });
      }}
      className="space-y-4"
    >
      <ol className="max-h-[55dvh] divide-y divide-rule overflow-y-auto border-y border-rule">
        {days.map((day, i) => (
          <li key={day.id} className="flex items-center gap-3 py-2 pr-1">
            <span className="w-24 shrink-0">
              <span className="block text-sm font-semibold">Dia {day.dayNumber}</span>
              {day.date && <span className="small-print block">{formatDayDate(day.date)}</span>}
            </span>
            <Input
              list="trip-cities"
              autoComplete="off"
              maxLength={120}
              aria-label={`Cidade do dia ${day.dayNumber}`}
              value={cities[i]}
              onChange={(e) => setCities((current) => propagateCity(current, i, e.target.value))}
              className="min-w-0 flex-1"
            />
          </li>
        ))}
      </ol>
      <datalist id="trip-cities">
        {suggestions.map((city) => (
          <option key={city} value={city} />
        ))}
      </datalist>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" disabled={save.isPending} aria-busy={save.isPending}>
          Salvar
        </Button>
      </div>
    </form>
  );
}
