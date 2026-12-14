import { useState } from "react";
import { trpc } from "@/lib/trpc";
import type { RouterOutputs } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { flightsFor, type FlightDirection } from "@shared/flights";

type Flight = RouterOutputs["flights"]["list"][number];

const FIELDS = [
  "flightNumber",
  "airline",
  "fromAirport",
  "toAirport",
  "departureDate",
  "departureTime",
  "arrivalDate",
  "arrivalTime",
  "bookingCode",
] as const;
type Field = (typeof FIELDS)[number];
type Draft = { key: number; direction: FlightDirection } & Record<Field, string>;

let nextKey = 0;
function draft(direction: FlightDirection, values: Partial<Record<Field, string | null>> = {}): Draft {
  const fields = Object.fromEntries(FIELDS.map((field) => [field, values[field] ?? ""])) as Record<Field, string>;
  return { key: nextKey++, direction, ...fields };
}

const SECTIONS: { direction: FlightDirection; one: string; many: string }[] = [
  { direction: "arrival", one: "Voo de chegada", many: "Voos de chegada" },
  { direction: "departure", one: "Voo de partida", many: "Voos de partida" },
];

interface FlightsDialogProps {
  tripId: number;
  flights: Flight[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function FlightsDialog({ tripId, flights, open, onOpenChange }: FlightsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader className="text-left">
          <DialogTitle>Voos</DialogTitle>
          <DialogDescription>Horários no fuso de cada aeroporto.</DialogDescription>
        </DialogHeader>
        {/* Mounted only while open, so every opening starts from the saved flights. */}
        <FlightsForm tripId={tripId} flights={flights} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function FlightsForm({ tripId, flights, onDone }: { tripId: number; flights: Flight[]; onDone: () => void }) {
  const utils = trpc.useUtils();
  // Each direction opens with its saved flights, or one empty form to fill in.
  const [drafts, setDrafts] = useState<Draft[]>(() =>
    SECTIONS.flatMap(({ direction }) => {
      const saved = flightsFor(flights, direction);
      return saved.length > 0 ? saved.map((flight) => draft(direction, flight)) : [draft(direction)];
    })
  );

  const save = trpc.flights.save.useMutation({
    onSuccess: (saved) => {
      utils.flights.list.setData({ tripId }, saved);
      onDone();
    },
    onError: () => toast.error("Não foi possível salvar os voos"),
  });

  const update = (key: number, field: Field, value: string) =>
    setDrafts((current) =>
      current.map((d) => {
        if (d.key !== key) return d;
        const next = { ...d, [field]: value };
        // Most flights land the day they leave; the arrival date follows until it is set.
        if (field === "departureDate" && (!d.arrivalDate || d.arrivalDate === d.departureDate)) next.arrivalDate = value;
        return next;
      })
    );

  // A connection starts where the previous flight landed.
  const addFlight = (direction: FlightDirection) =>
    setDrafts((current) => {
      const previous = current.filter((d) => d.direction === direction).at(-1);
      return [
        ...current,
        draft(direction, previous && {
          fromAirport: previous.toAirport,
          departureDate: previous.arrivalDate || previous.departureDate,
          arrivalDate: previous.arrivalDate || previous.departureDate,
        }),
      ];
    });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({ tripId, flights: drafts.map(({ key: _key, ...flight }) => flight) });
      }}
      className="space-y-6"
    >
      {SECTIONS.map(({ direction, one, many }) => {
        const list = drafts.filter((d) => d.direction === direction);
        return (
          <section key={direction} className="space-y-3">
            <h3 className="text-lg">{list.length > 1 ? many : one}</h3>
            {list.map((d, i) => (
              <FlightFields
                key={d.key}
                flight={d}
                label={`${one}${list.length > 1 ? ` ${i + 1}` : ""}`}
                onChange={(field, value) => update(d.key, field, value)}
                onRemove={() => setDrafts((current) => current.filter((x) => x.key !== d.key))}
              />
            ))}
            <Button variant="ghost" size="sm" onClick={() => addFlight(direction)}>
              <Plus /> {list.length > 0 ? "Conexão" : one}
            </Button>
          </section>
        );
      })}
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

function FlightFields({
  flight,
  label,
  onChange,
  onRemove,
}: {
  flight: Draft;
  label: string;
  onChange: (field: Field, value: string) => void;
  onRemove: () => void;
}) {
  const id = (field: Field) => `flight-${flight.key}-${field}`;
  const text = (field: Field, name: string, props: React.ComponentProps<typeof Input> = {}) => (
    <div className="space-y-1">
      <Label htmlFor={id(field)}>{name}</Label>
      <Input id={id(field)} value={flight[field]} onChange={(e) => onChange(field, e.target.value)} {...props} />
    </div>
  );
  const moment = (dateField: Field, timeField: Field, name: string, timeLabel: string) => (
    <div className="col-span-2 space-y-1">
      <Label htmlFor={id(dateField)}>{name}</Label>
      <div className="flex gap-2">
        <Input
          id={id(dateField)}
          type="date"
          value={flight[dateField]}
          onChange={(e) => onChange(dateField, e.target.value)}
          className="min-w-0 flex-1"
        />
        <Input
          type="time"
          aria-label={timeLabel}
          value={flight[timeField]}
          onChange={(e) => onChange(timeField, e.target.value)}
          className="w-[7.5rem]"
        />
      </div>
    </div>
  );

  return (
    <fieldset className="grid grid-cols-2 gap-x-3 gap-y-3 border-t border-rule pt-3">
      <legend className="sr-only">{label}</legend>
      {text("flightNumber", "Voo", { maxLength: 20, autoComplete: "off", className: "uppercase" })}
      {text("airline", "Companhia", { maxLength: 80 })}
      {text("fromAirport", "De", { maxLength: 80 })}
      {text("toAirport", "Para", { maxLength: 80 })}
      {moment("departureDate", "departureTime", "Sai", "Hora da saída")}
      {moment("arrivalDate", "arrivalTime", "Chega", "Hora da chegada")}
      {text("bookingCode", "Localizador", { maxLength: 20, autoComplete: "off", className: "uppercase" })}
      <div className="flex items-end justify-end">
        <Button variant="ghost" size="sm" onClick={onRemove} aria-label={`Remover ${label.toLowerCase()}`}>
          <Trash2 /> Remover
        </Button>
      </div>
    </fieldset>
  );
}
