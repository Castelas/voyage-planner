import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TRPCClientError } from "@trpc/client";
import { trpc } from "@/lib/trpc";
import type { RouterOutputs } from "@/lib/trpc";
import { SiciliaMap } from "@/components/SiciliaMap";
import { ItineraryPanelV2, stopsForDay } from "@/components/ItineraryPanelV2";
import { AccommodationsPanel } from "@/components/AccommodationsPanel";
import { AddAttractionDialog } from "@/components/AddAttractionDialog";
import { AttractionCard } from "@/components/AttractionCard";
import { BudgetPanel } from "@/components/BudgetPanel";
import { PackingPanel } from "@/components/PackingPanel";
import { SharingDialog } from "@/components/SharingDialog";
import { TripSelector } from "@/components/TripSelector";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/_core/hooks/useAuth";
import { useIsMobile } from "@/hooks/useMobile";
import { getLoginUrl } from "@/const";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Layers,
  List,
  Loader2,
  LogIn,
  LogOut,
  Map as MapIcon,
  Plus,
  Search,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { formatDateRange, formatDistance, pluralize, todayIso, tripCountdown } from "@/lib/format";
import { cityMap } from "@shared/cities";
import { attractionLayer, readHiddenLayers, storeHiddenLayers, type MapLayer } from "@/lib/mapLayers";

type Attraction = RouterOutputs["attractions"]["listByTrip"][number];
type Trip = NonNullable<RouterOutputs["trips"]["get"]>;
type Filter = "all" | "idea" | "confirmed" | "favorites";

const VIEWS = ["attractions", "itinerary", "accommodations", "budget", "packing"] as const;
type View = (typeof VIEWS)[number];

const TABS: { id: View; label: string }[] = [
  { id: "attractions", label: "Atrações" },
  { id: "itinerary", label: "Roteiro" },
  { id: "accommodations", label: "Hotéis" },
  { id: "budget", label: "Orçamento" },
  { id: "packing", label: "Mala" },
];

const TRIP_STORAGE_KEY = "selectedTripId";

function readStoredTripId() {
  try {
    const value = Number(localStorage.getItem(TRIP_STORAGE_KEY));
    return Number.isInteger(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

function storeTripId(tripId: number | null) {
  try {
    if (tripId) localStorage.setItem(TRIP_STORAGE_KEY, String(tripId));
    else localStorage.removeItem(TRIP_STORAGE_KEY);
  } catch {
    // Storage can be unavailable (private mode); the URL still carries the trip.
  }
}

function updateQuery(update: (params: URLSearchParams) => void) {
  const params = new URLSearchParams(window.location.search);
  update(params);
  const query = params.toString();
  window.history.replaceState(window.history.state, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
}

function initialTripId() {
  const fromUrl = Number(new URLSearchParams(window.location.search).get("trip"));
  return Number.isInteger(fromUrl) && fromUrl > 0 ? fromUrl : readStoredTripId();
}

function initialView(): View {
  const tab = new URLSearchParams(window.location.search).get("tab");
  return (VIEWS as readonly string[]).includes(tab ?? "") ? (tab as View) : "attractions";
}

function initialDayNumber() {
  const day = Number(new URLSearchParams(window.location.search).get("day"));
  return Number.isInteger(day) && day > 0 ? day : null;
}

export default function HomePage() {
  const { user, loading, logout } = useAuth();
  const [selectedTripId, setSelectedTripId] = useState<number | null>(initialTripId);

  const selectTrip = useCallback((tripId: number | null) => {
    storeTripId(tripId);
    updateQuery((params) => {
      if (tripId) params.set("trip", String(tripId));
      else {
        params.delete("trip");
        params.delete("tab");
      }
    });
    setSelectedTripId(tripId);
  }, []);

  // Forget the open trip on sign-out, so the next account on this browser starts from its own list.
  const handleLogout = useCallback(() => {
    selectTrip(null);
    toast.dismiss();
    void logout();
  }, [selectTrip, logout]);

  if (loading) return <SplashScreen />;
  if (!user) return <LoginPage />;
  if (!selectedTripId) {
    return <TripSelector onSelectTrip={selectTrip} onLogout={handleLogout} userName={user.name} />;
  }
  return (
    <TripWorkspace key={selectedTripId} tripId={selectedTripId} onExit={() => selectTrip(null)} onLogout={handleLogout} />
  );
}

function SplashScreen() {
  return (
    <div className="grid min-h-dvh place-items-center bg-paper">
      <span className="font-display text-2xl text-ink">Voyage Planner</span>
    </div>
  );
}

function authErrorMessage(error: unknown) {
  if (!(error instanceof TRPCClientError) || !error.data) return "Sem conexão com o servidor.";
  switch (error.data.code) {
    case "UNAUTHORIZED":
      return "E-mail ou senha incorretos.";
    case "CONFLICT":
      return "Já existe uma conta com esse e-mail.";
    case "TOO_MANY_REQUESTS":
      return "Muitas tentativas. Tente de novo em 15 minutos.";
    case "SERVICE_UNAVAILABLE":
      return "O site está sem banco de dados.";
    case "BAD_REQUEST":
      return "Confira o e-mail e a senha.";
    case "NOT_FOUND":
      // The page is newer than the server answering it: a deploy is still switching over.
      return "O site está sendo atualizado. Tente de novo em 1 minuto.";
    default:
      return "Não foi possível entrar agora.";
  }
}

function LoginPage() {
  const hasOAuth = !!import.meta.env.VITE_OAUTH_PORTAL_URL;
  const utils = trpc.useUtils();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const handlers = {
    onSuccess: () => utils.auth.me.invalidate(),
    onError: (err: unknown) => setError(authErrorMessage(err)),
  };
  const login = trpc.auth.login.useMutation(handlers);
  const register = trpc.auth.register.useMutation(handlers);
  const submitting = login.isPending || register.isPending;
  const isRegister = mode === "register";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (isRegister) register.mutate({ name, email, password });
    else login.mutate({ email, password });
  };

  return (
    <div className="grid min-h-dvh bg-paper md:grid-cols-2">
      <section className="band-ink grain flex min-h-40 flex-col justify-end p-6 md:p-12">
        <h1 className="max-w-none text-4xl text-on-ink md:text-6xl">Voyage Planner</h1>
      </section>
      <section className="flex items-center justify-center p-6">
        {hasOAuth ? (
          <Button asChild size="lg" className="w-full max-w-xs">
            <a href={getLoginUrl()}>
              <LogIn /> Entrar
            </a>
          </Button>
        ) : (
          <form onSubmit={handleSubmit} className="w-full max-w-xs space-y-4">
            <h2 className="text-2xl">{isRegister ? "Criar conta" : "Entrar"}</h2>
            {isRegister && (
              <div className="space-y-1.5">
                <Label htmlFor="name">Nome</Label>
                <Input
                  id="name"
                  name="name"
                  autoComplete="name"
                  autoFocus
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="email">E-mail</Label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                autoFocus={!isRegister}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Senha</Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete={isRegister ? "new-password" : "current-password"}
                minLength={isRegister ? 8 : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={error ? true : undefined}
                aria-describedby={isRegister ? "password-hint login-help" : "login-help"}
                required
              />
              {isRegister && (
                <p id="password-hint" className="small-print">
                  8 caracteres ou mais
                </p>
              )}
            </div>
            <p id="login-help" className="min-h-[1lh] text-sm text-error" aria-live="polite">
              {error}
            </p>
            <Button type="submit" disabled={submitting} className="w-full" aria-busy={submitting}>
              {submitting ? <Loader2 className="motion-safe:animate-spin" /> : isRegister ? "Criar conta" : "Entrar"}
            </Button>
            <Button
              variant="link"
              className="w-full"
              onClick={() => {
                setMode(isRegister ? "login" : "register");
                setError("");
              }}
            >
              {isRegister ? "Já tenho conta" : "Criar conta"}
            </Button>
          </form>
        )}
      </section>
    </div>
  );
}

function TripWorkspace({ tripId, onExit, onLogout }: { tripId: number; onExit: () => void; onLogout: () => void }) {
  const utils = trpc.useUtils();
  const isMobile = useIsMobile();
  const [view, setView] = useState<View>(initialView);
  const [mobileView, setMobileView] = useState<"panel" | "map">("panel");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [addKind, setAddKind] = useState<"attraction" | "accommodation" | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [selectedAttractionId, setSelectedAttractionId] = useState<number | null>(null);
  const [selectedDayId, setSelectedDayId] = useState<number | null>(null);

  const tripQuery = trpc.trips.get.useQuery({ tripId }, { retry: false });
  const { data: attractions = [], isLoading: attractionsLoading } = trpc.attractions.listByTrip.useQuery({ tripId });
  const { data: days = [], isLoading: daysLoading } = trpc.itinerary.getDays.useQuery({ tripId });
  // Where the itinerary's cities are; the server looks new ones up the first time they are asked for.
  const { data: cityPlaces } = trpc.itinerary.cityPlaces.useQuery(
    { tripId },
    { enabled: days.some((day) => day.city), staleTime: 60_000 }
  );
  const cities = useMemo(() => cityMap(days, cityPlaces ?? []), [days, cityPlaces]);
  const { data: schedule = [], isLoading: scheduleLoading } = trpc.itinerary.getSchedule.useQuery({ tripId });

  useEffect(() => {
    if (tripQuery.error) {
      toast.error("Viagem não encontrada");
      onExit();
    }
  }, [tripQuery.error, onExit]);

  // A day from the URL wins; otherwise Roteiro opens on the first day with stops, or the next day ahead.
  const pendingDayRef = useRef<number | null>(initialDayNumber());
  const autoOpenedRef = useRef(false);
  useEffect(() => {
    if (view !== "itinerary") {
      autoOpenedRef.current = false;
      return;
    }
    if (autoOpenedRef.current || selectedDayId != null || days.length === 0 || scheduleLoading) return;
    autoOpenedRef.current = true;
    const fromUrl = days.find((d) => d.dayNumber === pendingDayRef.current);
    pendingDayRef.current = null;
    const today = todayIso();
    const pick =
      fromUrl ??
      days.find((d) => schedule.some((entry) => entry.dayId === d.id)) ??
      days.find((d) => d.date != null && d.date >= today) ??
      days[0];
    setSelectedDayId(pick.id);
  }, [view, days, schedule, scheduleLoading, selectedDayId]);

  const selectedDay = days.find((d) => d.id === selectedDayId);
  const activeDay = view === "itinerary" ? selectedDay : undefined;

  useEffect(() => {
    updateQuery((params) => {
      params.set("trip", String(tripId));
      params.set("tab", view);
      if (activeDay) params.set("day", String(activeDay.dayNumber));
      else params.delete("day");
    });
  }, [tripId, view, activeDay]);

  const listKey = { tripId };
  const patchAttraction = (id: number, patch: Partial<Attraction>) =>
    utils.attractions.listByTrip.setData(listKey, (old) => old?.map((a) => (a.id === id ? { ...a, ...patch } : a)));

  const statusMutation = trpc.attractions.update.useMutation({
    onMutate: ({ id, status }) => {
      const previous = utils.attractions.listByTrip.getData(listKey);
      patchAttraction(id, { status });
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) utils.attractions.listByTrip.setData(listKey, context.previous);
      toast.error("Não foi possível atualizar");
    },
  });

  const voteMutation = trpc.attractions.vote.useMutation({
    onMutate: ({ attractionId }) => {
      const previous = utils.attractions.listByTrip.getData(listKey);
      const current = previous?.find((a) => a.id === attractionId);
      patchAttraction(attractionId, { userVoted: !current?.userVoted });
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) utils.attractions.listByTrip.setData(listKey, context.previous);
      toast.error("Não foi possível favoritar");
    },
  });

  const deleteMutation = trpc.attractions.delete.useMutation({
    onSuccess: () => {
      utils.attractions.listByTrip.invalidate(listKey);
      utils.itinerary.getSchedule.invalidate(listKey);
    },
    onError: () => toast.error("Não foi possível remover"),
  });

  const exportMutation = trpc.export.exportToGoogleDrive.useMutation({
    onSuccess: (data) => {
      const blob = new Blob([data.documentContent], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Roteiro - ${(tripQuery.data?.name ?? "viagem").replace(/[\\/:*?"<>|]/g, "")}.txt`;
      link.click();
      URL.revokeObjectURL(url);
    },
    onError: () => toast.error("Não foi possível exportar o roteiro"),
  });

  const sightseeing = useMemo(() => attractions.filter((a) => a.type !== "accommodation"), [attractions]);
  const stats = {
    ideas: sightseeing.filter((a) => a.status === "idea").length,
    confirmed: sightseeing.filter((a) => a.status === "confirmed").length,
    favorites: sightseeing.filter((a) => a.userVoted).length,
    total: sightseeing.length,
  };

  const dayLabelByAttraction = useMemo(() => {
    const dayById = new Map(days.map((d) => [d.id, d]));
    const labels = new Map<number, string>();
    schedule.forEach((entry) => {
      const day = dayById.get(entry.dayId);
      if (day) labels.set(entry.attractionId, day.label || `Dia ${day.dayNumber}`);
    });
    return labels;
  }, [days, schedule]);

  const activeDayId = activeDay?.id;
  const selectedDayAttractions = useMemo(
    () => (activeDayId ? stopsForDay(activeDayId, schedule, attractions).map((s) => s.attraction) : []),
    [activeDayId, schedule, attractions]
  );
  const waypoints = useMemo(
    () =>
      selectedDayAttractions
        .filter((a) => a.lat != null && a.lng != null)
        .map((a) => ({ lat: a.lat!, lng: a.lng!, name: a.name })),
    [selectedDayAttractions]
  );
  const { data: directions } = trpc.itinerary.getDirections.useQuery({ waypoints }, { enabled: waypoints.length > 1 });
  const route = waypoints.length > 1 ? directions : null;

  const [hiddenLayers, setHiddenLayers] = useState<Set<MapLayer>>(readHiddenLayers);
  const toggleLayer = useCallback((layer: MapLayer) => {
    setHiddenLayers((current) => {
      const next = new Set(current);
      if (next.has(layer)) next.delete(layer);
      else next.add(layer);
      storeHiddenLayers(next);
      return next;
    });
  }, []);
  // A hidden kind of place leaves the map, except what is in focus: the selected place, and the
  // open day's stops and hotel.
  const selectedHotelId = activeDay?.accommodationId;
  const mapAttractions = useMemo(() => {
    if (hiddenLayers.size === 0) return attractions;
    const inFocus = new Set(selectedDayAttractions.map((a) => a.id));
    if (selectedAttractionId) inFocus.add(selectedAttractionId);
    if (selectedHotelId) inFocus.add(selectedHotelId);
    return attractions.filter((a) => inFocus.has(a.id) || !hiddenLayers.has(attractionLayer(a)));
  }, [attractions, hiddenLayers, selectedDayAttractions, selectedAttractionId, selectedHotelId]);

  const handleMarkerClick = useCallback((attraction: Attraction) => {
    setSelectedAttractionId(attraction.id);
    requestAnimationFrame(() =>
      document.getElementById(`attraction-${attraction.id}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" })
    );
  }, []);

  const onTabKeyDown = (e: React.KeyboardEvent, index: number) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const next = TABS[(index + (e.key === "ArrowRight" ? 1 : -1) + TABS.length) % TABS.length];
    setView(next.id);
    document.getElementById(`tab-${next.id}`)?.focus();
  };

  const trip = tripQuery.data;
  if (!trip) return <SplashScreen />;

  const showMap = !isMobile || mobileView === "map";

  return (
    <div className="flex h-dvh flex-col bg-paper">
      <TripHeader
        trip={trip}
        onExit={onExit}
        onLogout={onLogout}
        onShare={() => setShareOpen(true)}
        onExport={() => exportMutation.mutate({ tripId })}
        exporting={exportMutation.isPending}
      />

      <div className="flex min-h-0 flex-1">
        <aside
          className={cn(
            "min-h-0 w-full flex-col border-r border-rule bg-paper md:flex md:w-[440px] md:shrink-0",
            mobileView === "map" ? "hidden" : "flex",
            !sidebarOpen && "md:hidden"
          )}
        >
          <div role="tablist" aria-label="Seções da viagem" className="flex shrink-0 gap-5 overflow-x-auto border-b border-rule px-4">
            {TABS.map((tab, index) => (
              <button
                key={tab.id}
                id={`tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={view === tab.id}
                aria-controls="trip-panel"
                tabIndex={view === tab.id ? 0 : -1}
                onKeyDown={(e) => onTabKeyDown(e, index)}
                onClick={() => setView(tab.id)}
                className={cn(
                  "-mb-px shrink-0 border-b-2 py-3 text-sm font-semibold whitespace-nowrap transition-colors duration-(--dur-micro)",
                  view === tab.id ? "border-signal text-ink" : "border-transparent text-ink-3 hover:text-ink"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div
            id="trip-panel"
            role="tabpanel"
            aria-labelledby={`tab-${view}`}
            tabIndex={0}
            className="min-h-0 flex-1 overflow-y-auto pb-24 md:pb-6"
          >
            {view === "attractions" && (
              <AttractionsView
                attractions={sightseeing}
                loading={attractionsLoading}
                stats={stats}
                dayLabelByAttraction={dayLabelByAttraction}
                selectedAttractionId={selectedAttractionId}
                onAdd={() => setAddKind("attraction")}
                onSelect={(id) => setSelectedAttractionId((current) => (current === id ? null : id))}
                onToggleStatus={(a) =>
                  statusMutation.mutate({ id: a.id, status: a.status === "confirmed" ? "idea" : "confirmed" })
                }
                onVote={(a) => voteMutation.mutate({ attractionId: a.id })}
                onDelete={(a) => deleteMutation.mutate({ id: a.id })}
              />
            )}
            {view === "itinerary" && (
              <ItineraryPanelV2
                days={days}
                attractions={attractions}
                schedule={schedule}
                selectedDayId={selectedDayId}
                onSelectDay={setSelectedDayId}
                tripId={tripId}
                route={route}
                loading={daysLoading || scheduleLoading || attractionsLoading}
              />
            )}
            {view === "accommodations" && (
              <AccommodationsPanel
                tripId={tripId}
                days={days}
                attractions={attractions}
                loading={daysLoading || attractionsLoading}
                selectedAttractionId={selectedAttractionId}
                onSelect={setSelectedAttractionId}
                onAdd={() => setAddKind("accommodation")}
              />
            )}
            {view === "budget" && <BudgetPanel trip={trip} />}
            {view === "packing" && <PackingPanel tripId={tripId} />}
          </div>
        </aside>

        <main className={cn("relative min-h-0 flex-1 md:block", mobileView === "map" ? "block" : "hidden")}>
          {showMap && (
            <SiciliaMap
              className="h-full"
              attractions={mapAttractions}
              selectedAttractionId={selectedAttractionId}
              selectedDayAttractions={selectedDayAttractions}
              selectedDayAccommodationId={activeDay?.accommodationId}
              directionsPolyline={hiddenLayers.has("route") ? null : route?.polyline}
              cityMarkers={hiddenLayers.has("cities") ? undefined : cities.markers}
              cityPath={hiddenLayers.has("legs") ? undefined : cities.path}
              onAttractionClick={handleMarkerClick}
            />
          )}

          <Button
            variant="outline"
            size="icon"
            onClick={() => setSidebarOpen((open) => !open)}
            aria-label={sidebarOpen ? "Esconder painel" : "Mostrar painel"}
            className="absolute top-3 left-3 z-10 hidden rounded-none border-ink bg-paper-2 md:inline-flex"
          >
            {sidebarOpen ? <ChevronLeft /> : <ChevronRight />}
          </Button>

          {activeDay && (
            <div className="absolute top-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-4 border-2 border-ink bg-paper-2 py-1 pr-1 pl-4 text-sm shadow-card">
              <span className="font-semibold">{activeDay.label || `Dia ${activeDay.dayNumber}`}</span>
              {activeDay.city && <span className="whitespace-nowrap">{activeDay.city}</span>}
              <span className="whitespace-nowrap text-ink-2">{pluralize(selectedDayAttractions.length, "parada", "paradas")}</span>
              {route && <span className="whitespace-nowrap text-ink-2 tabular-nums">{formatDistance(route.distanceMeters)}</span>}
              <Button variant="ghost" size="icon-sm" aria-label="Fechar rota do dia" onClick={() => setSelectedDayId(null)}>
                <X />
              </Button>
            </div>
          )}

          <MapLegend
            showRoute={!!route}
            showCities={cities.markers.length > 0}
            showLegs={cities.path.length > 1}
            hidden={hiddenLayers}
            onToggle={toggleLayer}
          />
        </main>
      </div>

      <Button
        variant="default"
        size="lg"
        onClick={() => setMobileView((v) => (v === "map" ? "panel" : "map"))}
        className="fixed bottom-5 left-1/2 z-30 -translate-x-1/2 bg-ink text-on-ink hover:bg-ink-2 md:hidden"
      >
        {mobileView === "map" ? (
          <>
            <List /> Ver lista
          </>
        ) : (
          <>
            <MapIcon /> Ver mapa
          </>
        )}
      </Button>

      <AddAttractionDialog
        open={addKind !== null}
        kind={addKind ?? "attraction"}
        onClose={() => setAddKind(null)}
        onAdded={() => utils.attractions.listByTrip.invalidate(listKey)}
        tripId={tripId}
        near={trip.location}
      />

      <SharingDialog tripId={tripId} open={shareOpen} onOpenChange={setShareOpen} onLeft={onExit} />
    </div>
  );
}

function TripHeader({
  trip,
  onExit,
  onLogout,
  onShare,
  onExport,
  exporting,
}: {
  trip: Trip;
  onExit: () => void;
  onLogout: () => void;
  onShare: () => void;
  onExport: () => void;
  exporting: boolean;
}) {
  const countdown = tripCountdown(trip.startDate, trip.endDate);
  const range = formatDateRange(trip.startDate, trip.endDate);
  const facts = [trip.location, range, pluralize(trip.numDays ?? 5, "dia", "dias")].filter(Boolean) as string[];

  return (
    <header className="band-ink grain shrink-0">
      <div className="flex h-14 items-center gap-3 px-2 md:px-4">
        <Button variant="band" size="sm" onClick={onExit} aria-label="Voltar para viagens">
          <ArrowLeft />
          <span className="hidden sm:inline">Viagens</span>
        </Button>
        <h1 className="min-w-0 truncate text-xl text-on-ink md:text-2xl">{trip.name}</h1>
        <p className="hidden min-w-0 items-center gap-4 text-sm whitespace-nowrap text-on-ink-2 lg:flex">
          {facts.map((fact) => (
            <span key={fact}>{fact}</span>
          ))}
          {countdown && <span className="text-on-ink">{countdown}</span>}
        </p>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <Button variant="band" size="sm" onClick={onShare} aria-label="Compartilhar">
            <Users />
            <span className="hidden sm:inline">Compartilhar</span>
          </Button>
          <Button variant="band" size="sm" onClick={onExport} disabled={exporting} aria-label="Exportar roteiro">
            {exporting ? <Loader2 className="motion-safe:animate-spin" /> : <Download />}
            <span className="hidden sm:inline">Exportar</span>
          </Button>
          <Button variant="band" size="icon-sm" onClick={onLogout} aria-label="Sair">
            <LogOut />
          </Button>
        </div>
      </div>
      <p className="flex gap-3 overflow-x-auto px-4 pb-3 text-xs whitespace-nowrap text-on-ink-2 lg:hidden">
        {facts.map((fact) => (
          <span key={fact}>{fact}</span>
        ))}
        {countdown && <span className="text-on-ink">{countdown}</span>}
      </p>
    </header>
  );
}

function AttractionsView({
  attractions,
  loading,
  stats,
  dayLabelByAttraction,
  selectedAttractionId,
  onAdd,
  onSelect,
  onToggleStatus,
  onVote,
  onDelete,
}: {
  attractions: Attraction[];
  loading: boolean;
  stats: { ideas: number; confirmed: number; favorites: number; total: number };
  dayLabelByAttraction: Map<number, string>;
  selectedAttractionId: number | null;
  onAdd: () => void;
  onSelect: (id: number) => void;
  onToggleStatus: (a: Attraction) => void;
  onVote: (a: Attraction) => void;
  onDelete: (a: Attraction) => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");

  const filters: { id: Filter; label: string; count: number }[] = [
    { id: "all", label: "Todas", count: stats.total },
    { id: "idea", label: "Ideias", count: stats.ideas },
    { id: "confirmed", label: "Confirmadas", count: stats.confirmed },
    { id: "favorites", label: "Favoritas", count: stats.favorites },
  ];

  const query = search.trim().toLocaleLowerCase("pt-BR");
  const visible = attractions.filter((a) => {
    if (filter === "idea" && a.status !== "idea") return false;
    if (filter === "confirmed" && a.status !== "confirmed") return false;
    if (filter === "favorites" && !a.userVoted) return false;
    return !query || a.name.toLocaleLowerCase("pt-BR").includes(query);
  });

  return (
    <div>
      <div className="flex gap-2 px-4 pt-4">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
          <Input
            type="search"
            aria-label="Buscar atração"
            placeholder="Buscar"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Button onClick={onAdd}>
          <Plus /> Adicionar
        </Button>
      </div>

      <div role="group" aria-label="Filtrar atrações" className="flex gap-4 overflow-x-auto px-4 pt-3 pb-2">
        {filters.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={cn(
              "shrink-0 border-b-2 py-1 text-sm whitespace-nowrap transition-colors duration-(--dur-micro)",
              filter === f.id ? "border-signal font-semibold text-ink" : "border-transparent text-ink-3 hover:text-ink"
            )}
          >
            {f.label} <span className="tabular-nums">{f.count}</span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-px border-y border-rule">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-16 bg-paper-2 motion-safe:animate-pulse" />
          ))}
        </div>
      ) : attractions.length === 0 ? (
        <p className="border-y border-rule px-4 py-6 text-ink-2">Nenhuma atração ainda.</p>
      ) : visible.length === 0 ? (
        <p className="border-y border-rule px-4 py-6 text-ink-2">Nada neste filtro.</p>
      ) : (
        <ul className="divide-y divide-rule border-y border-rule">
          {visible.map((attraction) => (
            <AttractionCard
              key={attraction.id}
              attraction={attraction}
              dayLabel={dayLabelByAttraction.get(attraction.id)}
              isSelected={selectedAttractionId === attraction.id}
              onSelect={() => onSelect(attraction.id)}
              onToggleStatus={() => onToggleStatus(attraction)}
              onVote={() => onVote(attraction)}
              onDelete={() => onDelete(attraction)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

const placePin = (tone: string, glyph: string) => (
  <span className={cn("pin pin--sm", tone)}>
    <span>{glyph}</span>
  </span>
);

// Each row shows or hides its kind of marker; on phones the legend opens from a small button.
function MapLegend({
  showRoute,
  showCities,
  showLegs,
  hidden,
  onToggle,
}: {
  showRoute: boolean;
  showCities: boolean;
  showLegs: boolean;
  hidden: Set<MapLayer>;
  onToggle: (layer: MapLayer) => void;
}) {
  const [open, setOpen] = useState(false);
  const items: { layer: MapLayer; label: string; symbol: React.ReactNode }[] = [
    { layer: "idea", label: "Ideia", symbol: placePin("pin--idea", "★") },
    { layer: "confirmed", label: "Confirmada", symbol: placePin("pin--confirmed", "✓") },
    { layer: "lodging", label: "Hotel", symbol: placePin("pin--lodging", "H") },
  ];
  if (showCities) {
    items.push({ layer: "cities", label: "Dia de chegada na cidade", symbol: <span className="city-pin city-pin--sm">1</span> });
  }
  if (showLegs) {
    items.push({ layer: "legs", label: "Deslocamento", symbol: <span className="w-[18px] border-t-2 border-dashed border-signal" /> });
  }
  if (showRoute) {
    items.push({ layer: "route", label: "Rota do dia", symbol: <span className="h-1 w-[18px] bg-signal" /> });
  }

  return (
    <div className="absolute bottom-24 left-3 z-10 flex flex-col items-start gap-2 md:bottom-4">
      <ul
        aria-label="Mostrar no mapa"
        className={cn("border border-rule bg-paper-2 p-1 text-xs", open ? "block" : "hidden md:block")}
      >
        {items.map(({ layer, label, symbol }) => {
          const visible = !hidden.has(layer);
          return (
            <li key={layer}>
              <button
                type="button"
                aria-pressed={visible}
                onClick={() => onToggle(layer)}
                className="flex min-h-10 w-full items-center gap-2 px-2 text-left transition-colors duration-(--dur-micro) hover:bg-paper-3 md:min-h-8"
              >
                <span className={cn("grid w-[18px] shrink-0 place-items-center", !visible && "opacity-40")} aria-hidden="true">
                  {symbol}
                </span>
                <span className={cn("flex-1", !visible && "text-ink-3 line-through")}>{label}</span>
                {visible ? (
                  <Eye className="size-3.5 shrink-0 text-ink-3" aria-hidden="true" />
                ) : (
                  <EyeOff className="size-3.5 shrink-0 text-ink-3" aria-hidden="true" />
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <Button
        variant="outline"
        size="icon"
        aria-label="Legenda do mapa"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="rounded-none border-ink bg-paper-2 md:hidden"
      >
        <Layers />
      </Button>
    </div>
  );
}
