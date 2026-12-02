import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { Loader2, Plus, Search } from "lucide-react";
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

const COPY: Record<Kind, { title: string; search: string; name: string }> = {
  attraction: { title: "Nova atração", search: "Teatro Massimo, praia, museu", name: "Nome" },
  accommodation: { title: "Novo hotel", search: "Hotel em Palermo", name: "Nome do hotel" },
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
    onSuccess: () => {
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
      <DialogContent className="max-w-lg" aria-describedby={undefined}>
        <DialogHeader className="text-left">
          <DialogTitle>{copy.title}</DialogTitle>
        </DialogHeader>

        <div role="group" aria-label="Como adicionar" className="-mt-2 flex gap-6 border-b border-rule">
          {(
            [
              ["search", "Buscar"],
              ["manual", "Manual"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              onClick={() => setMode(value)}
              className={cn(
                "-mb-px border-b-2 py-2 text-sm font-semibold transition-colors duration-(--dur-micro)",
                mode === value ? "border-signal text-ink" : "border-transparent text-ink-3 hover:text-ink"
              )}
            >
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
              <Input
                autoFocus
                aria-label="Buscar lugar"
                placeholder={copy.search}
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="flex-1"
              />
              <Button type="submit" variant="outline" disabled={isFetching || searchInput.trim().length < 3}>
                {isFetching ? <Loader2 className="motion-safe:animate-spin" /> : <Search />}
                Buscar
              </Button>
            </form>

            {searchResults && searchResults.length > 0 && !selectedPlace && (
              <ul className="max-h-72 divide-y divide-rule overflow-y-auto border-y border-rule">
                {searchResults.map((place) => (
                  <li key={place.placeId}>
                    <button
                      type="button"
                      onClick={() => setSelectedPlace(place)}
                      className="flex w-full items-baseline gap-3 px-1 py-2.5 text-left transition-colors duration-(--dur-micro) hover:bg-paper-3"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{place.name}</span>
                        <span className="block truncate text-sm text-ink-3">{place.address}</span>
                      </span>
                      {place.rating != null && (
                        <span className="small-print tabular-nums">★ {place.rating.toFixed(1)}</span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {noResults && (
              <div className="border-y border-rule py-4">
                <p className="text-sm text-ink-2">Nada encontrado.</p>
                <Button
                  variant="link"
                  size="sm"
                  className="mt-1 px-0"
                  onClick={() => {
                    setManualName(searchQuery);
                    setMode("manual");
                  }}
                >
                  Adicionar manualmente
                </Button>
              </div>
            )}

            {selectedPlace && (
              <div className="space-y-3 border-y border-rule py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{selectedPlace.name}</p>
                    <p className="text-sm text-ink-3">{selectedPlace.address}</p>
                  </div>
                  <Button variant="link" size="sm" className="px-0" onClick={() => setSelectedPlace(null)}>
                    Trocar
                  </Button>
                </div>
                <Button onClick={addPlace} disabled={createMutation.isPending} className="w-full">
                  {createMutation.isPending ? <Loader2 className="motion-safe:animate-spin" /> : <Plus />}
                  Adicionar
                </Button>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={addManual} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="place-name">{copy.name}</Label>
              <Input id="place-name" autoFocus value={manualName} onChange={(e) => setManualName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="place-address">Endereço</Label>
              <Input id="place-address" value={manualAddress} onChange={(e) => setManualAddress(e.target.value)} />
            </div>
            {kind === "accommodation" ? (
              <div className="space-y-1.5">
                <Label htmlFor="place-phone">Telefone</Label>
                <Input id="place-phone" type="tel" value={manualPhone} onChange={(e) => setManualPhone(e.target.value)} />
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="place-notes">Notas</Label>
                <Textarea id="place-notes" value={manualNotes} onChange={(e) => setManualNotes(e.target.value)} rows={3} />
              </div>
            )}
            <Button type="submit" disabled={createMutation.isPending || !manualName.trim()} className="w-full">
              {createMutation.isPending ? <Loader2 className="motion-safe:animate-spin" /> : <Plus />}
              Adicionar
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
