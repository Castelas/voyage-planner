import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { BedDouble, ChevronRight, Loader2, MapPin, PenLine, Plus, Search, Sparkles, Star } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type Kind = "attraction" | "accommodation";

interface AddAttractionDialogProps {
  open: boolean;
  onClose: () => void;
  onAdded: () => void;
  tripId: number;
  kind?: Kind;
  near?: string | null;
}

type PlaceResult = {
  placeId: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  rating?: number;
  category?: string;
};

const COPY: Record<Kind, { title: string; subtitle: string; search: string; name: string; add: string }> = {
  attraction: {
    title: "Nova atração",
    subtitle: "Busque um lugar ou adicione do seu jeito. Ela entra como ideia.",
    search: "Ex: Teatro Massimo, praia, museu…",
    name: "Nome da atração",
    add: "Adicionar como ideia",
  },
  accommodation: {
    title: "Novo alojamento",
    subtitle: "Hotel, Airbnb, pousada… Ele aparece em azul no mapa.",
    search: "Ex: hotel em Palermo",
    name: "Nome do alojamento",
    add: "Adicionar alojamento",
  },
};

export function AddAttractionDialog({
  open,
  onClose,
  onAdded,
  tripId,
  kind = "attraction",
  near,
}: AddAttractionDialogProps) {
  const copy = COPY[kind];
  const [mode, setMode] = useState<"search" | "manual">("search");
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedPlace, setSelectedPlace] = useState<PlaceResult | null>(null);
  const [manualName, setManualName] = useState("");
  const [manualAddress, setManualAddress] = useState("");
  const [manualNotes, setManualNotes] = useState("");
  const [manualPhone, setManualPhone] = useState("");

  const { data: searchResults, isFetching } = trpc.attractions.searchPlaces.useQuery(
    { query: searchQuery, near: near || undefined },
    { enabled: searchQuery.length > 2 }
  );

  const createMutation = trpc.attractions.create.useMutation({
    onSuccess: (created) => {
      toast.success(kind === "accommodation" ? "Alojamento adicionado" : "Atração adicionada", {
        description: created?.name,
      });
      onAdded();
      handleClose();
    },
    onError: (err) => toast.error("Não foi possível adicionar", { description: err.message }),
  });

  const handleClose = () => {
    setMode("search");
    setSearchInput("");
    setSearchQuery("");
    setSelectedPlace(null);
    setManualName("");
    setManualAddress("");
    setManualNotes("");
    setManualPhone("");
    onClose();
  };

  const handleSearch = () => {
    const query = searchInput.trim();
    if (query.length > 2) {
      setSelectedPlace(null);
      setSearchQuery(query);
    }
  };

  const addPlace = () => {
    if (!selectedPlace) return;
    createMutation.mutate({
      tripId,
      type: kind,
      name: selectedPlace.name,
      address: selectedPlace.address,
      lat: selectedPlace.lat,
      lng: selectedPlace.lng,
      placeId: selectedPlace.placeId,
      rating: selectedPlace.rating,
      category: selectedPlace.category,
    });
  };

  const addManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualName.trim()) return;
    createMutation.mutate({
      tripId,
      type: kind,
      name: manualName.trim(),
      address: manualAddress.trim() || undefined,
      description: manualNotes.trim() || undefined,
      phoneNumber: manualPhone.trim() || undefined,
    });
  };

  const noResults = !!searchQuery && !isFetching && searchResults?.length === 0;

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && handleClose()}>
      <DialogContent className="max-w-lg gap-5 rounded-3xl p-6">
        <DialogHeader className="flex-row items-center gap-3 space-y-0 text-left">
          <div
            className={cn(
              "grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-md",
              kind === "accommodation"
                ? "from-blue-500 to-indigo-600 shadow-blue-500/25"
                : "from-violet-500 to-fuchsia-500 shadow-violet-500/25"
            )}
          >
            {kind === "accommodation" ? <BedDouble className="size-5" /> : <Sparkles className="size-5" />}
          </div>
          <div>
            <DialogTitle className="font-display text-xl">{copy.title}</DialogTitle>
            <DialogDescription>{copy.subtitle}</DialogDescription>
          </div>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-1 rounded-2xl bg-secondary p-1">
          {(
            [
              ["search", "Buscar lugar", Search],
              ["manual", "Adicionar manualmente", PenLine],
            ] as const
          ).map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              onClick={() => setMode(value)}
              className={cn(
                "inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold transition-all",
                mode === value ? "bg-white text-primary shadow-sm" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className="size-4" />
              {label}
            </button>
          ))}
        </div>

        {mode === "search" ? (
          <div className="space-y-3">
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                handleSearch();
              }}
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  autoFocus
                  placeholder={copy.search}
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  className="h-11 rounded-xl pl-9"
                />
              </div>
              <Button type="submit" className="h-11 rounded-xl px-4" disabled={isFetching || searchInput.trim().length < 3}>
                {isFetching ? <Loader2 className="animate-spin" /> : "Buscar"}
              </Button>
            </form>
            {near && (
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <MapPin className="size-3" /> Buscando perto de {near}
              </p>
            )}

            {searchResults && searchResults.length > 0 && !selectedPlace && (
              <ul className="scrollbar-thin max-h-72 space-y-2 overflow-y-auto pr-1">
                {searchResults.map((place) => (
                  <li key={place.placeId}>
                    <button
                      type="button"
                      onClick={() => setSelectedPlace(place)}
                      className="group flex w-full items-center gap-3 rounded-2xl border bg-card p-3 text-left transition-all hover:border-primary/40 hover:bg-violet-50/60"
                    >
                      <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-violet-100 text-violet-700">
                        <MapPin className="size-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{place.name}</p>
                        <p className="truncate text-xs text-muted-foreground">{place.address}</p>
                      </div>
                      {place.rating != null && (
                        <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-amber-600">
                          <Star className="size-3.5" fill="currentColor" />
                          {place.rating.toFixed(1)}
                        </span>
                      )}
                      <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {noResults && (
              <div className="rounded-2xl border border-dashed p-5 text-center">
                <p className="text-sm font-medium">Nada encontrado para “{searchQuery}”.</p>
                <p className="mt-0.5 text-xs text-muted-foreground">Tente outro termo ou adicione do seu jeito.</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-3 rounded-xl"
                  onClick={() => {
                    setManualName(searchQuery);
                    setMode("manual");
                  }}
                >
                  <PenLine /> Adicionar “{searchQuery}” manualmente
                </Button>
              </div>
            )}

            {selectedPlace && (
              <div className="space-y-3 rounded-2xl border-2 border-primary/30 bg-violet-50/60 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-display text-base font-bold">{selectedPlace.name}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{selectedPlace.address}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedPlace(null)}
                    className="shrink-0 text-xs font-semibold text-primary hover:underline"
                  >
                    Trocar
                  </button>
                </div>
                <Button onClick={addPlace} disabled={createMutation.isPending} className="h-11 w-full rounded-xl">
                  {createMutation.isPending ? <Loader2 className="animate-spin" /> : <Plus />}
                  {copy.add}
                </Button>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={addManual} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="place-name">{copy.name}</Label>
              <Input
                id="place-name"
                autoFocus
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                className="h-11 rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="place-address">Endereço</Label>
              <Input
                id="place-address"
                placeholder="Rua, cidade…"
                value={manualAddress}
                onChange={(e) => setManualAddress(e.target.value)}
                className="h-11 rounded-xl"
              />
            </div>
            {kind === "accommodation" ? (
              <div className="space-y-1.5">
                <Label htmlFor="place-phone">Telefone</Label>
                <Input
                  id="place-phone"
                  placeholder="+39 091 123 4567"
                  value={manualPhone}
                  onChange={(e) => setManualPhone(e.target.value)}
                  className="h-11 rounded-xl"
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="place-notes">Notas</Label>
                <Textarea
                  id="place-notes"
                  placeholder="Horários, dicas, por que vale a visita…"
                  value={manualNotes}
                  onChange={(e) => setManualNotes(e.target.value)}
                  rows={3}
                  className="rounded-xl"
                />
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              Lugares adicionados manualmente não têm coordenadas, então não aparecem no mapa.
            </p>
            <Button
              type="submit"
              disabled={createMutation.isPending || !manualName.trim()}
              className="h-11 w-full rounded-xl"
            >
              {createMutation.isPending ? <Loader2 className="animate-spin" /> : <Plus />}
              {kind === "accommodation" ? "Adicionar alojamento" : "Adicionar atração"}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
