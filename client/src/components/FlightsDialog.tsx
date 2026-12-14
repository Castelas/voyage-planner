import { useEffect, useId, useState } from "react";
import { trpc } from "@/lib/trpc";
import type { RouterOutputs } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PlaneLanding, PlaneTakeoff, Plus } from "lucide-react";
import { toast } from "sonner";
import { flightAirport, flightsFor, flightWhen, type FlightDirection } from "@shared/flights";

type Flight = RouterOutputs["flights"]["list"][number];
type AirportResult = RouterOutputs["flights"]["searchAirports"]["airports"][number];
type Airport = { name: string; address: string | null; lat: number | null; lng: number | null; placeId: string | null };
type Side = { airport: Airport | null; date: string; time: string; airline: string; flightNumber: string };

const SIDES = [
  { direction: "arrival", title: "Chegada", Icon: PlaneLanding },
  { direction: "departure", title: "Partida", Icon: PlaneTakeoff },
] as const;

// The flight that matters on each side: the one that lands at the destination, the one that leaves it.
function sideFrom(flights: Flight[], direction: FlightDirection): Side {
  const list = flightsFor(flights, direction);
  const flight = direction === "arrival" ? list[list.length - 1] : list[0];
  if (!flight) return { airport: null, date: "", time: "", airline: "", flightNumber: "" };
  const name = flightAirport(flight);
  const when = flightWhen(flight);
  return {
    airport: name
      ? { name, address: flight.airportAddress, lat: flight.airportLat, lng: flight.airportLng, placeId: flight.airportPlaceId }
      : null,
    date: when.date ?? "",
    time: when.time ?? "",
    airline: flight.airline ?? "",
    flightNumber: flight.flightNumber ?? "",
  };
}

interface FlightsDialogProps {
  tripId: number;
  flights: Flight[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function FlightsDialog({ tripId, flights, open, onOpenChange }: FlightsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader className="text-left">
          <DialogTitle>Voos</DialogTitle>
          <DialogDescription className="sr-only">Aeroporto de chegada e de partida</DialogDescription>
        </DialogHeader>
        {/* Mounted only while open, so every opening starts from the saved flights. */}
        <FlightsForm tripId={tripId} flights={flights} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function FlightsForm({ tripId, flights, onDone }: { tripId: number; flights: Flight[]; onDone: () => void }) {
  const utils = trpc.useUtils();
  const [sides, setSides] = useState(() => ({
    arrival: sideFrom(flights, "arrival"),
    departure: sideFrom(flights, "departure"),
  }));

  const save = trpc.flights.save.useMutation({
    onSuccess: (saved) => {
      utils.flights.list.setData({ tripId }, saved);
      onDone();
    },
    onError: () => toast.error("Não foi possível salvar os voos"),
  });

  const submit = () =>
    save.mutate({
      tripId,
      flights: SIDES.map(({ direction }) => {
        const side = sides[direction];
        const when =
          direction === "arrival"
            ? { arrivalDate: side.date, arrivalTime: side.time }
            : { departureDate: side.date, departureTime: side.time };
        return {
          direction,
          airportName: side.airport?.name ?? "",
          airportAddress: side.airport?.address ?? "",
          airportLat: side.airport?.lat ?? null,
          airportLng: side.airport?.lng ?? null,
          airportPlaceId: side.airport?.placeId ?? null,
          airline: side.airline,
          flightNumber: side.flightNumber,
          ...when,
        };
      }),
    });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="space-y-6"
    >
      {SIDES.map(({ direction, title, Icon }) => (
        <FlightSide
          key={direction}
          title={title}
          Icon={Icon}
          side={sides[direction]}
          onChange={(patch) => setSides((current) => ({ ...current, [direction]: { ...current[direction], ...patch } }))}
        />
      ))}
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

function FlightSide({
  title,
  Icon,
  side,
  onChange,
}: {
  title: string;
  Icon: typeof PlaneLanding;
  side: Side;
  onChange: (patch: Partial<Side>) => void;
}) {
  const id = useId();
  const [showDetails, setShowDetails] = useState(Boolean(side.date || side.time || side.airline || side.flightNumber));

  return (
    <section aria-labelledby={`${id}-title`} className="space-y-3">
      <h3 id={`${id}-title`} className="text-lg">
        {title}
      </h3>
      {side.airport ? (
        <div className="flex items-start gap-3 border border-rule bg-paper px-3 py-2.5">
          <Icon className="mt-0.5 size-5 shrink-0 text-ink-2" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{side.airport.name}</span>
            {side.airport.address && <span className="small-print block">{side.airport.address}</span>}
          </span>
          <Button variant="ghost" size="sm" onClick={() => onChange({ airport: null })}>
            Trocar
          </Button>
        </div>
      ) : (
        <AirportSearch id={`${id}-airport`} onPick={(airport) => onChange({ airport })} />
      )}

      {showDetails ? (
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label htmlFor={`${id}-date`}>Dia</Label>
            <Input id={`${id}-date`} type="date" value={side.date} onChange={(e) => onChange({ date: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${id}-time`}>Hora</Label>
            <Input id={`${id}-time`} type="time" value={side.time} onChange={(e) => onChange({ time: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${id}-airline`}>Companhia</Label>
            <Input
              id={`${id}-airline`}
              maxLength={80}
              value={side.airline}
              onChange={(e) => onChange({ airline: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${id}-number`}>Nº do voo</Label>
            <Input
              id={`${id}-number`}
              maxLength={20}
              autoComplete="off"
              value={side.flightNumber}
              onChange={(e) => onChange({ flightNumber: e.target.value })}
              className="uppercase"
            />
          </div>
        </div>
      ) : (
        <Button variant="link" size="sm" className="px-0" onClick={() => setShowDetails(true)}>
          <Plus /> Adicionar detalhes
        </Button>
      )}
    </section>
  );
}

function useDebounced<T>(value: T, ms: number) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

function AirportSearch({ id, onPick }: { id: string; onPick: (airport: Airport) => void }) {
  const [text, setText] = useState("");
  const typed = text.trim();
  const query = useDebounced(typed, 350);
  const search = trpc.flights.searchAirports.useQuery(
    { query },
    { enabled: query.length >= 2, staleTime: 5 * 60_000, placeholderData: (previous) => previous }
  );
  const airports = typed.length >= 2 ? search.data?.airports ?? [] : [];
  // Enter takes the first airport only once the list answers what is typed now, not an older search.
  const settled = query === typed && !search.isPlaceholderData && !search.isFetching;

  const pick = (airport: AirportResult) =>
    onPick({ name: airport.name, address: airport.address || null, lat: airport.lat, lng: airport.lng, placeId: airport.placeId });
  // Without a matching airport, the typed name is kept as it is.
  const pickTyped = () => typed && onPick({ name: typed, address: null, lat: null, lng: null, placeId: null });

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>Cidade ou aeroporto</Label>
      <Input
        id={id}
        value={text}
        autoComplete="off"
        maxLength={80}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          if (settled && airports[0]) pick(airports[0]);
          else pickTyped();
        }}
      />
      {typed.length >= 2 && (
        <ul aria-label="Aeroportos" className="divide-y divide-rule border border-rule bg-paper">
          {airports.map((airport) => (
            <li key={airport.placeId}>
              <button
                type="button"
                onClick={() => pick(airport)}
                className="block w-full px-3 py-2 text-left transition-colors duration-(--dur-micro) hover:bg-paper-3"
              >
                <span className="block text-sm font-semibold">{airport.name}</span>
                <span className="small-print block">{airport.address}</span>
              </button>
            </li>
          ))}
          {search.isFetching && airports.length === 0 && <li className="small-print px-3 py-2">Buscando aeroportos…</li>}
          <li>
            <button
              type="button"
              onClick={pickTyped}
              className="block w-full px-3 py-2 text-left text-sm text-ink-2 transition-colors duration-(--dur-micro) hover:bg-paper-3"
            >
              Usar “{typed}”
            </button>
          </li>
        </ul>
      )}
      {search.data?.available === false && (
        <p className="small-print">As sugestões de aeroporto aparecem quando a chave do Google Maps estiver no site.</p>
      )}
    </div>
  );
}
