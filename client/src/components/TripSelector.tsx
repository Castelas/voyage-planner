import { useState } from "react";
import { trpc } from "@/lib/trpc";
import type { RouterOutputs } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LogOut, Plus, Trash2 } from "lucide-react";
import { TripWizard } from "./TripWizard";
import { toast } from "sonner";
import { formatDateRange, pluralize, tripCountdown } from "@/lib/format";

type Trip = RouterOutputs["trips"]["list"][number];

interface TripSelectorProps {
  onSelectTrip: (tripId: number) => void;
  onLogout: () => void;
  userName?: string | null;
}

export function TripSelector({ onSelectTrip, onLogout, userName }: TripSelectorProps) {
  const utils = trpc.useUtils();
  const [showWizard, setShowWizard] = useState(false);
  const [tripToDelete, setTripToDelete] = useState<Trip | null>(null);
  const { data: trips = [], isLoading } = trpc.trips.list.useQuery();

  const deleteTripMutation = trpc.trips.delete.useMutation({
    onSuccess: () => {
      setTripToDelete(null);
      utils.trips.list.invalidate();
    },
    onError: () => toast.error("Não foi possível excluir a viagem"),
  });

  return (
    <div className="min-h-dvh bg-paper">
      <header className="band-ink grain">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 md:px-6">
          <span className="font-display text-xl">Voyage Planner</span>
          <span className="flex min-w-0 items-center gap-3">
            {userName && <span className="truncate text-sm text-on-ink-2">{userName}</span>}
            <Button variant="band" size="sm" onClick={onLogout}>
              <LogOut /> Sair
            </Button>
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-10 md:px-6">
        <div className="flex items-end justify-between gap-4">
          <h1>Viagens</h1>
          <Button onClick={() => setShowWizard(true)}>
            <Plus /> Nova viagem
          </Button>
        </div>

        {isLoading ? (
          <div className="mt-8 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-44 bg-paper-3 motion-safe:animate-pulse" />
            ))}
          </div>
        ) : trips.length === 0 ? (
          <p className="mt-8 border-y border-rule py-6 text-ink-2">Nenhuma viagem ainda.</p>
        ) : (
          <ul className="mt-8 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {trips.map((trip) => (
              <TripCard key={trip.id} trip={trip} onOpen={() => onSelectTrip(trip.id)} onDelete={() => setTripToDelete(trip)} />
            ))}
          </ul>
        )}
      </main>

      <TripWizard open={showWizard} onOpenChange={setShowWizard} onTripCreated={onSelectTrip} />

      <Dialog open={tripToDelete !== null} onOpenChange={(open) => !open && setTripToDelete(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader className="text-left">
            <DialogTitle>Excluir “{tripToDelete?.name}”?</DialogTitle>
            <DialogDescription>Tudo desta viagem será apagado.</DialogDescription>
          </DialogHeader>
          <div className="flex gap-3">
            <Button variant="outline" onClick={() => setTripToDelete(null)} className="flex-1">
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={() => tripToDelete && deleteTripMutation.mutate({ tripId: tripToDelete.id })}
              disabled={deleteTripMutation.isPending}
              className="flex-1"
            >
              {deleteTripMutation.isPending ? "Excluindo…" : "Excluir"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TripCard({ trip, onOpen, onDelete }: { trip: Trip; onOpen: () => void; onDelete: () => void }) {
  const countdown = tripCountdown(trip.startDate, trip.endDate);
  const range = formatDateRange(trip.startDate, trip.endDate);
  const isOwner = trip.role === "owner";

  return (
    <li className="well relative">
      <button type="button" onClick={onOpen} className="block w-full p-6 pr-14 text-left">
        <h2 className="text-2xl">{trip.name}</h2>
        {!isOwner && trip.ownerName && <p className="small-print mt-1">de {trip.ownerName}</p>}
        {trip.location && <p className="mt-2 text-sm text-ink-2">{trip.location}</p>}
        {trip.description && <p className="mt-1 line-clamp-2 text-sm text-ink-3">{trip.description}</p>}
        <span className="small-print mt-5 flex flex-wrap gap-x-4 gap-y-1">
          {range && <span>{range}</span>}
          <span>{pluralize(trip.numDays ?? 5, "dia", "dias")}</span>
          {trip.travelers > 1 && <span>{trip.travelers} pessoas</span>}
          {countdown && <span className="text-signal">{countdown}</span>}
        </span>
      </button>
      {isOwner && (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Excluir ${trip.name}`}
          onClick={onDelete}
          className="absolute top-4 right-4"
        >
          <Trash2 />
        </Button>
      )}
    </li>
  );
}
