import { useState } from "react";
import { trpc } from "@/lib/trpc";
import type { RouterOutputs } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CalendarDays, LogOut, MapPin, Plane, Plus, Sun, Trash2, Users } from "lucide-react";
import { TripWizard } from "./TripWizard";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { formatDateRange, pluralize, tripCountdown, tripGradient } from "@/lib/format";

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
      toast.success("Viagem excluída");
      setTripToDelete(null);
      utils.trips.list.invalidate();
    },
    onError: () => toast.error("Não foi possível excluir a viagem"),
  });

  const firstName = userName?.split(" ")[0];

  return (
    <div className="min-h-dvh bg-background">
      <header className="relative overflow-hidden bg-gradient-to-br from-violet-700 via-purple-600 to-fuchsia-500 text-white">
        <div className="bg-dots absolute inset-0 opacity-60" />
        <div className="absolute -right-24 -top-24 size-96 rounded-full bg-fuchsia-300/25 blur-3xl" />
        <div className="absolute -bottom-32 left-10 size-80 rounded-full bg-indigo-400/30 blur-3xl" />
        <div className="relative mx-auto max-w-6xl px-4 pb-28 pt-5 sm:px-6">
          <nav className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="grid size-10 place-items-center rounded-2xl bg-white/15 backdrop-blur">
                <Plane className="size-5" />
              </span>
              <span className="font-display text-lg font-extrabold tracking-tight">Voyage Planner</span>
            </div>
            <Button
              variant="ghost"
              onClick={onLogout}
              className="rounded-xl text-white hover:bg-white/15 hover:text-white"
            >
              <LogOut /> Sair
            </Button>
          </nav>
          <h1 className="mt-12 max-w-4xl text-3xl font-extrabold leading-tight sm:text-5xl">
            {firstName ? `Olá, ${firstName}!` : "Olá!"} Para onde vamos?
          </h1>
          <p className="mt-3 max-w-xl text-base text-white/80 sm:text-lg">
            Escolha uma viagem para continuar planejando ou comece uma nova aventura.
          </p>
        </div>
      </header>

      <main className="relative mx-auto -mt-20 max-w-6xl px-4 pb-16 sm:px-6">
        {isLoading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-60 animate-pulse rounded-3xl bg-card shadow-soft" />
            ))}
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <button
              type="button"
              onClick={() => setShowWizard(true)}
              className="group flex min-h-60 flex-col items-center justify-center rounded-3xl border-2 border-dashed border-violet-300 bg-card p-6 text-center shadow-soft transition-all hover:-translate-y-1 hover:border-primary hover:shadow-xl"
            >
              <span className="grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white shadow-lg shadow-violet-500/30 transition-transform group-hover:scale-110">
                <Plus className="size-7" />
              </span>
              <span className="mt-4 font-display text-lg font-bold">Nova viagem</span>
              <span className="mt-1 text-sm text-muted-foreground">Destino, datas e pronto: em 3 passos</span>
            </button>

            {trips.map((trip) => (
              <TripCard
                key={trip.id}
                trip={trip}
                onOpen={() => onSelectTrip(trip.id)}
                onDelete={() => setTripToDelete(trip)}
              />
            ))}
          </div>
        )}

        {!isLoading && trips.length === 0 && (
          <p className="mt-8 text-center text-sm text-muted-foreground">
            Você ainda não tem viagens. Que tal começar pela próxima?
          </p>
        )}
      </main>

      <TripWizard open={showWizard} onOpenChange={setShowWizard} onTripCreated={onSelectTrip} />

      <Dialog open={tripToDelete !== null} onOpenChange={(open) => !open && setTripToDelete(null)}>
        <DialogContent className="max-w-sm rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">Excluir “{tripToDelete?.name}”?</DialogTitle>
            <DialogDescription>
              Atrações, roteiro, orçamento e mala desta viagem serão apagados. Não dá para desfazer.
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-3 pt-2">
            <Button variant="outline" onClick={() => setTripToDelete(null)} className="h-11 flex-1 rounded-xl">
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={() => tripToDelete && deleteTripMutation.mutate({ tripId: tripToDelete.id })}
              disabled={deleteTripMutation.isPending}
              className="h-11 flex-1 rounded-xl"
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

  return (
    <article
      onClick={onOpen}
      className="group relative flex min-h-60 cursor-pointer flex-col overflow-hidden rounded-3xl bg-card shadow-soft transition-all hover:-translate-y-1 hover:shadow-xl"
    >
      <div className={cn("relative h-32 overflow-hidden bg-gradient-to-br p-4 text-white", tripGradient(trip.id))}>
        <div className="bg-dots absolute inset-0 opacity-50" />
        <Plane className="absolute -bottom-6 -right-4 size-32 -rotate-12 text-white/15 transition-transform duration-500 group-hover:-translate-y-2 group-hover:translate-x-2" />
        <div className="relative flex items-start justify-between gap-2">
          <span
            className={cn(
              "rounded-full px-2.5 py-1 text-xs font-semibold backdrop-blur",
              countdown?.tone === "now" ? "bg-emerald-400/90 text-emerald-950" : "bg-white/20"
            )}
          >
            {countdown?.label ?? "Datas a definir"}
          </span>
          <button
            type="button"
            aria-label={`Excluir ${trip.name}`}
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="grid size-8 place-items-center rounded-full bg-black/15 text-white/90 transition-all hover:bg-red-500 sm:opacity-0 sm:group-hover:opacity-100"
          >
            <Trash2 className="size-4" />
          </button>
        </div>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h2 className="text-xl font-bold leading-snug">{trip.name}</h2>
        {trip.location && (
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
            <MapPin className="size-4 shrink-0 text-primary" />
            <span className="truncate">{trip.location}</span>
          </p>
        )}
        {trip.description && <p className="mt-1 line-clamp-1 text-sm text-muted-foreground">{trip.description}</p>}
        <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-4 text-xs font-medium text-muted-foreground">
          {range && (
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="size-3.5" /> {range}
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <Sun className="size-3.5" /> {pluralize(trip.numDays ?? 5, "dia", "dias")}
          </span>
          {trip.travelers > 1 && (
            <span className="inline-flex items-center gap-1">
              <Users className="size-3.5" /> {trip.travelers} pessoas
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
