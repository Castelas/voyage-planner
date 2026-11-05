import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Stepper } from "@/components/Stepper";
import { ArrowLeft, ArrowRight, CalendarDays, Loader2, MapPin, Users } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { formatDateRange } from "@/lib/format";

interface TripWizardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onTripCreated: (tripId: number) => void;
}

const STEPS = [
  { title: "Para onde vamos?", subtitle: "Escolha o destino e dê um nome à viagem.", icon: MapPin },
  { title: "Quando?", subtitle: "Com a data, cada dia do roteiro ganha o seu dia da semana.", icon: CalendarDays },
  { title: "Quem vai?", subtitle: "Usamos isso para dividir o orçamento por pessoa.", icon: Users },
] as const;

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
      toast.success("Viagem criada!", { description: "Agora é só adicionar os lugares que você quer conhecer." });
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
      toast.error("Conte para onde você vai");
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

  const current = STEPS[step];
  const range = startDate ? formatDateRange(startDate, addDays(startDate, numDays - 1)) : null;

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && handleClose()}>
      <DialogContent showCloseButton={false} className="max-w-md overflow-hidden rounded-3xl p-0">
        <div className="relative overflow-hidden bg-gradient-to-br from-violet-600 via-purple-600 to-fuchsia-500 px-6 pb-6 pt-7 text-white">
          <div className="bg-dots absolute inset-0 opacity-50" />
          <div className="relative">
            <div className="mb-5 flex items-center gap-2">
              {STEPS.map((s, i) => (
                <div key={s.title} className="flex flex-1 items-center gap-2">
                  <span
                    className={cn(
                      "grid size-8 shrink-0 place-items-center rounded-full transition-all",
                      i <= step ? "bg-white text-violet-700" : "bg-white/20 text-white/70"
                    )}
                  >
                    <s.icon className="size-4" />
                  </span>
                  {i < STEPS.length - 1 && (
                    <span className={cn("h-0.5 flex-1 rounded-full", i < step ? "bg-white" : "bg-white/25")} />
                  )}
                </div>
              ))}
            </div>
            <DialogHeader className="text-left">
              <DialogTitle className="font-display text-2xl font-extrabold">{current.title}</DialogTitle>
              <DialogDescription className="text-white/80">{current.subtitle}</DialogDescription>
            </DialogHeader>
          </div>
        </div>

        <form onSubmit={next} className="space-y-5 px-6 pb-6">
          <div key={step} className="space-y-4 animate-in fade-in slide-in-from-right-2">
            {step === 0 && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="trip-location">Destino</Label>
                  <div className="relative">
                    <MapPin className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-primary" />
                    <Input
                      id="trip-location"
                      autoFocus
                      placeholder="Ex: Sicília, Itália"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      className="h-11 rounded-xl pl-9"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="trip-name">Nome da viagem</Label>
                  <Input
                    id="trip-name"
                    placeholder={location.trim() ? `Ex: Férias em ${location.split(",")[0]}` : "Ex: Férias de verão"}
                    value={tripName}
                    onChange={(e) => setTripName(e.target.value)}
                    className="h-11 rounded-xl"
                  />
                  <p className="text-xs text-muted-foreground">Se deixar em branco, usamos o destino.</p>
                </div>
              </>
            )}

            {step === 1 && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="trip-start">Data de ida</Label>
                  <Input
                    id="trip-start"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="h-11 rounded-xl"
                  />
                </div>
                <div className="flex items-center justify-between gap-4 rounded-2xl bg-secondary/70 p-4">
                  <div>
                    <Label>Quantos dias?</Label>
                    <p className="mt-0.5 text-xs text-muted-foreground">{range ?? "Datas podem ficar para depois"}</p>
                  </div>
                  <Stepper value={numDays} min={1} max={30} onChange={setNumDays} label="dias" />
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <div className="flex items-center justify-between gap-4 rounded-2xl bg-secondary/70 p-4">
                  <div>
                    <Label>Viajantes</Label>
                    <p className="mt-0.5 text-xs text-muted-foreground">Contando com você</p>
                  </div>
                  <Stepper value={travelers} min={1} max={20} onChange={setTravelers} label="viajantes" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="trip-description">Uma frase sobre a viagem (opcional)</Label>
                  <Input
                    id="trip-description"
                    placeholder="Ex: Praias, cannoli e vulcões"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="h-11 rounded-xl"
                  />
                </div>
              </>
            )}
          </div>

          <div className="flex gap-3">
            <Button
              type="button"
              variant="outline"
              className="h-11 flex-1 rounded-xl"
              onClick={() => (step === 0 ? handleClose() : setStep(step - 1))}
            >
              {step === 0 ? (
                "Cancelar"
              ) : (
                <>
                  <ArrowLeft /> Voltar
                </>
              )}
            </Button>
            <Button type="submit" className="h-11 flex-1 rounded-xl" disabled={createTripMutation.isPending}>
              {createTripMutation.isPending ? (
                <Loader2 className="animate-spin" />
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
