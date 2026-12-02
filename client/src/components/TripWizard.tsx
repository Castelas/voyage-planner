import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Stepper } from "@/components/Stepper";
import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { formatDateRange } from "@/lib/format";

interface TripWizardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onTripCreated: (tripId: number) => void;
}

const STEPS = ["Para onde?", "Quando?", "Quem vai?"] as const;

function addDays(iso: string, days: number) {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function TripWizard({ open, onOpenChange, onTripCreated }: TripWizardProps) {
  const [step, setStep] = useState(0);
  const [location, setLocation] = useState("");
  const [tripName, setTripName] = useState("");
  const [startDate, setStartDate] = useState("");
  const [numDays, setNumDays] = useState(5);
  const [travelers, setTravelers] = useState(2);
  const [description, setDescription] = useState("");

  const createTripMutation = trpc.trips.create.useMutation({
    onSuccess: (trip) => {
      if (!trip?.id) return;
      handleClose();
      onTripCreated(trip.id);
    },
    onError: () => toast.error("Não foi possível criar a viagem"),
  });

  const handleClose = () => {
    setStep(0);
    setLocation("");
    setTripName("");
    setStartDate("");
    setNumDays(5);
    setTravelers(2);
    setDescription("");
    onOpenChange(false);
  };

  const canAdvance = step !== 0 || location.trim().length > 0 || tripName.trim().length > 0;

  const next = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAdvance) {
      toast.error("Falta o destino.");
      return;
    }
    if (step < STEPS.length - 1) {
      setStep(step + 1);
      return;
    }
    createTripMutation.mutate({
      name: tripName.trim() || location.trim(),
      location: location.trim() || undefined,
      description: description.trim() || undefined,
      startDate: startDate || undefined,
      numDays,
      travelers,
    });
  };

  const range = startDate ? formatDateRange(startDate, addDays(startDate, numDays - 1)) : null;

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && handleClose()}>
      <DialogContent showCloseButton={false} className="max-w-md gap-0 p-0" aria-describedby={undefined}>
        <div className="band-ink grain px-6 pt-5 pb-6">
          <div className="flex gap-1.5" aria-hidden="true">
            {STEPS.map((label, i) => (
              <span key={label} className={cn("h-1 flex-1", i <= step ? "bg-on-ink" : "bg-rule-on-ink")} />
            ))}
          </div>
          <p className="visually-hidden">
            Passo {step + 1} de {STEPS.length}
          </p>
          <DialogHeader className="mt-5 text-left">
            <DialogTitle className="text-2xl text-on-ink">{STEPS[step]}</DialogTitle>
          </DialogHeader>
        </div>

        <form onSubmit={next} className="space-y-6 p-6">
          {step === 0 && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="trip-location">Destino</Label>
                <Input
                  id="trip-location"
                  autoFocus
                  placeholder="Sicília, Itália"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="trip-name">Nome da viagem</Label>
                <Input
                  id="trip-name"
                  placeholder={location.trim() ? `Férias em ${location.split(",")[0]}` : "Férias de verão"}
                  value={tripName}
                  onChange={(e) => setTripName(e.target.value)}
                />
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="trip-start">Data de ida</Label>
                <Input id="trip-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </div>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <span className="text-sm font-semibold text-ink-2">Dias</span>
                  {range && <p className="small-print mt-0.5">{range}</p>}
                </div>
                <Stepper value={numDays} min={1} max={30} onChange={setNumDays} label="dias" />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <span className="text-sm font-semibold text-ink-2">Viajantes</span>
                <Stepper value={travelers} min={1} max={20} onChange={setTravelers} label="viajantes" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="trip-description">Descrição (opcional)</Label>
                <Input
                  id="trip-description"
                  placeholder="Praias, cannoli e vulcões"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
            </div>
          )}

          <div className="flex gap-3">
            <Button variant="outline" className="flex-1" onClick={() => (step === 0 ? handleClose() : setStep(step - 1))}>
              {step === 0 ? (
                "Cancelar"
              ) : (
                <>
                  <ArrowLeft /> Voltar
                </>
              )}
            </Button>
            <Button type="submit" className="flex-1" disabled={createTripMutation.isPending}>
              {createTripMutation.isPending ? (
                <Loader2 className="motion-safe:animate-spin" />
              ) : step < STEPS.length - 1 ? (
                <>
                  Próximo <ArrowRight />
                </>
              ) : (
                "Criar viagem"
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
