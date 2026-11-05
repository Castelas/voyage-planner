import { useCallback, useEffect, useMemo, useState } from "react";
import { trpc } from "@/lib/trpc";
import type { RouterOutputs } from "@/lib/trpc";
import { SiciliaMap, MARKER_COLORS } from "@/components/SiciliaMap";
import { ItineraryPanelV2, stopsForDay } from "@/components/ItineraryPanelV2";
import { AccommodationsPanel } from "@/components/AccommodationsPanel";
import { AddAttractionDialog } from "@/components/AddAttractionDialog";
import { AttractionCard } from "@/components/AttractionCard";
import { BudgetPanel } from "@/components/BudgetPanel";
import { PackingPanel } from "@/components/PackingPanel";
import { TripSelector } from "@/components/TripSelector";
import { ProgressRing } from "@/components/ProgressRing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/_core/hooks/useAuth";
import { useIsMobile } from "@/hooks/useMobile";
import { getLoginUrl } from "@/const";
import {
  ArrowLeft,
  ArrowRight,
  BedDouble,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Heart,
  Lightbulb,
  List,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Luggage,
  Map as MapIcon,
  MapPin,
  MapPinned,
  Plane,
  Plus,
  Route,
  Search,
  Sun,
  Wallet,
  X,
  CheckCircle2,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { formatDateRange, pluralize, tripCountdown, tripGradient } from "@/lib/format";

type Attraction = RouterOutputs["attractions"]["listByTrip"][number];
type Trip = NonNullable<RouterOutputs["trips"]["get"]>;
type View = "attractions" | "itinerary" | "accommodations" | "budget" | "packing";
type Filter = "all" | "idea" | "confirmed" | "favorites";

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
    // Storage can be unavailable (private mode); the app works without it.
  }
}

export default function HomePage() {
  const { user, loading, logout } = useAuth();
  const [selectedTripId, setSelectedTripId] = useState<number | null>(readStoredTripId);

  const selectTrip = useCallback((tripId: number | null) => {
    storeTripId(tripId);
    setSelectedTripId(tripId);
  }, []);

  if (loading) return <SplashScreen />;
  if (!user) return <LoginPage />;
  if (!selectedTripId) {
    return <TripSelector onSelectTrip={selectTrip} onLogout={logout} userName={user.name} />;
  }
  return (
    <TripWorkspace key={selectedTripId} tripId={selectedTripId} onExit={() => selectTrip(null)} onLogout={logout} />
  );
}

function SplashScreen() {
  return (
    <div className="grid min-h-dvh place-items-center bg-background">
      <div className="flex flex-col items-center gap-4">
        <span className="grid size-16 animate-pulse place-items-center rounded-3xl bg-gradient-to-br from-violet-600 to-fuchsia-500 text-white shadow-xl shadow-violet-500/30">
          <Plane className="size-8" />
        </span>
        <p className="text-sm font-medium text-muted-foreground">Preparando sua viagem…</p>
      </div>
    </div>
  );
}

const FEATURES: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: MapPinned, title: "Mapa interativo", text: "Ideias e confirmadas em cores" },
  { icon: Route, title: "Roteiro por dia", text: "Paradas, horários e rota" },
  { icon: Wallet, title: "Orçamento", text: "Total e valor por pessoa" },
  { icon: Luggage, title: "Mala", text: "Checklist para não esquecer nada" },
];

function LoginPage() {
  const hasOAuth = !!import.meta.env.VITE_OAUTH_PORTAL_URL;
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSimpleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/auth/simple-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (res.ok) {
        window.location.reload();
        return;
      }
      setError(res.status === 401 ? "Senha incorreta. Tente de novo." : "Não foi possível entrar agora.");
    } catch {
      setError("Sem conexão com o servidor.");
    }
    setSubmitting(false);
  };

  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden overflow-hidden bg-gradient-to-br from-violet-700 via-purple-600 to-fuchsia-500 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="bg-dots absolute inset-0 opacity-60" />
        <div className="absolute -right-32 -top-32 size-[28rem] rounded-full bg-fuchsia-300/30 blur-3xl" />
        <div className="absolute -bottom-40 -left-20 size-[26rem] rounded-full bg-indigo-400/40 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-2xl bg-white/15 backdrop-blur">
            <Plane className="size-6" />
          </span>
          <span className="font-display text-xl font-extrabold">Voyage Planner</span>
        </div>
        <div className="relative max-w-lg">
          <h1 className="text-5xl font-extrabold leading-[1.05]">
            Planeje a viagem.
            <br />
            Viva a aventura.
          </h1>
          <p className="mt-5 text-lg text-white/80">
            Os lugares que vocês querem conhecer, o roteiro de cada dia, o orçamento e a mala, tudo no mesmo
            lugar.
          </p>
        </div>
        <div className="relative grid max-w-lg grid-cols-2 gap-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur">
              <f.icon className="size-5" />
              <p className="mt-2 font-display font-bold">{f.title}</p>
              <p className="text-sm text-white/75">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="relative flex items-center justify-center overflow-hidden p-6">
        <div className="absolute -right-24 -top-24 size-72 rounded-full bg-violet-200/60 blur-3xl lg:hidden" />
        <div className="absolute -bottom-24 -left-24 size-72 rounded-full bg-fuchsia-200/60 blur-3xl lg:hidden" />
        <div className="relative w-full max-w-sm">
          <span className="mb-8 grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-violet-600 to-fuchsia-500 text-white shadow-xl shadow-violet-500/30 lg:hidden">
            <Plane className="size-7" />
          </span>
          <h2 className="text-3xl font-extrabold">Bem-vindo de volta</h2>
          <p className="mt-2 text-muted-foreground">Entre para continuar planejando a próxima viagem.</p>

          {hasOAuth ? (
            <Button asChild className="mt-8 h-12 w-full rounded-xl text-base">
              <a href={getLoginUrl()}>
                <LogIn /> Entrar
              </a>
            </Button>
          ) : (
            <form onSubmit={handleSimpleLogin} className="mt-8 space-y-4">
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="password"
                  autoFocus
                  aria-label="Senha de acesso"
                  placeholder="Senha de acesso"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="h-12 rounded-xl bg-card pl-10 text-base"
                />
              </div>
              {error && <p className="text-sm font-medium text-red-600">{error}</p>}
              <Button
                type="submit"
                disabled={submitting}
                className="h-12 w-full rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-500 text-base shadow-lg shadow-violet-500/25 hover:opacity-95"
              >
                {submitting ? <Loader2 className="animate-spin" /> : <>Entrar <ArrowRight /></>}
              </Button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}

const TABS: { id: View; label: string; icon: LucideIcon }[] = [
  { id: "attractions", label: "Atrações", icon: MapPinned },
  { id: "itinerary", label: "Roteiro", icon: Route },
  { id: "accommodations", label: "Hotéis", icon: BedDouble },
  { id: "budget", label: "Orçamento", icon: Wallet },
  { id: "packing", label: "Mala", icon: Luggage },
];

function TripWorkspace({ tripId, onExit, onLogout }: { tripId: number; onExit: () => void; onLogout: () => void }) {
  const utils = trpc.useUtils();
  const isMobile = useIsMobile();
  const [view, setView] = useState<View>("attractions");
  const [mobileView, setMobileView] = useState<"panel" | "map">("panel");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [addKind, setAddKind] = useState<"attraction" | "accommodation" | null>(null);
  const [selectedAttractionId, setSelectedAttractionId] = useState<number | null>(null);
  const [selectedDayId, setSelectedDayId] = useState<number | null>(null);

  const tripQuery = trpc.trips.get.useQuery({ tripId }, { retry: false });
  const { data: attractions = [], isLoading: attractionsLoading } = trpc.attractions.listByTrip.useQuery({ tripId });
  const { data: days = [] } = trpc.itinerary.getDays.useQuery({ tripId });
  const { data: schedule = [] } = trpc.itinerary.getSchedule.useQuery({ tripId });

  useEffect(() => {
    if (tripQuery.error) {
      toast.error("Essa viagem não existe mais");
      onExit();
    }
  }, [tripQuery.error, onExit]);

  const listKey = { tripId };
  const patchAttraction = (id: number, patch: Partial<Attraction>) =>
    utils.attractions.listByTrip.setData(listKey, (old) => old?.map((a) => (a.id === id ? { ...a, ...patch } : a)));

  const statusMutation = trpc.attractions.update.useMutation({
    onMutate: ({ id, status }) => {
      const previous = utils.attractions.listByTrip.getData(listKey);
      patchAttraction(id, { status });
      return { previous };
    },
    onSuccess: (_data, { status }) => {
      if (status === "confirmed") toast.success("Confirmada! O marcador ficou verde no mapa.");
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
      toast.success("Atração removida");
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
      toast.success("Roteiro baixado");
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

  const selectedDayAttractions = useMemo(
    () => (selectedDayId ? stopsForDay(selectedDayId, schedule, attractions).map((s) => s.attraction) : []),
    [selectedDayId, schedule, attractions]
  );
  const waypoints = useMemo(
    () =>
      selectedDayAttractions
        .filter((a) => a.lat != null && a.lng != null)
        .map((a) => ({ lat: a.lat!, lng: a.lng!, name: a.name })),
    [selectedDayAttractions]
  );
  const { data: directions } = trpc.itinerary.getDirections.useQuery(
    { waypoints },
    { enabled: waypoints.length > 1 }
  );
  const route = waypoints.length > 1 ? directions : null;
  const selectedDay = days.find((d) => d.id === selectedDayId);

  const handleMarkerClick = useCallback((attraction: Attraction) => {
    setSelectedAttractionId(attraction.id);
    requestAnimationFrame(() =>
      document.getElementById(`attraction-${attraction.id}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" })
    );
  }, []);

  const trip = tripQuery.data;
  if (!trip) return <SplashScreen />;

  const showMap = !isMobile || mobileView === "map";

  return (
    <div className="flex h-dvh flex-col bg-background">
      <TripHeader
        trip={trip}
        stats={stats}
        onExit={onExit}
        onLogout={onLogout}
        onExport={() => exportMutation.mutate({ tripId })}
        exporting={exportMutation.isPending}
      />

      <div className="flex min-h-0 flex-1">
        <aside
          className={cn(
            "min-h-0 w-full flex-col border-r bg-background md:flex md:w-[420px] md:shrink-0",
            mobileView === "map" ? "hidden" : "flex",
            !sidebarOpen && "md:hidden"
          )}
        >
          <nav className="border-b bg-background/95 px-3 py-2.5 backdrop-blur">
            <div className="grid grid-cols-5 gap-1 rounded-2xl bg-secondary p-1">
              {TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setView(tab.id)}
                  aria-current={view === tab.id ? "page" : undefined}
                  className={cn(
                    "flex flex-col items-center gap-0.5 rounded-xl px-1 py-2 text-[11px] font-semibold transition-all",
                    view === tab.id
                      ? "bg-card text-primary shadow-sm"
                      : "text-muted-foreground hover:bg-card/60 hover:text-foreground"
                  )}
                >
                  <tab.icon className="size-[18px]" />
                  <span className="max-w-full truncate">{tab.label}</span>
                </button>
              ))}
            </div>
          </nav>

          <div key={view} className="scrollbar-thin min-h-0 flex-1 overflow-y-auto pb-24 animate-in fade-in md:pb-6">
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
              />
            )}
            {view === "accommodations" && (
              <AccommodationsPanel
                tripId={tripId}
                days={days}
                attractions={attractions}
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
              attractions={attractions}
              selectedAttractionId={selectedAttractionId}
              selectedDayAttractions={selectedDayAttractions}
              selectedDayAccommodationId={selectedDay?.accommodationId}
              directionsPolyline={route?.polyline}
              onAttractionClick={handleMarkerClick}
            />
          )}

          <button
            type="button"
            onClick={() => setSidebarOpen((open) => !open)}
            aria-label={sidebarOpen ? "Esconder painel" : "Mostrar painel"}
            className="absolute left-3 top-3 z-10 hidden size-10 place-items-center rounded-xl bg-card/95 shadow-soft backdrop-blur transition-colors hover:bg-card md:grid"
          >
            {sidebarOpen ? <ChevronLeft className="size-5" /> : <ChevronRight className="size-5" />}
          </button>

          {selectedDay && (
            <div className="absolute left-1/2 top-3 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full bg-violet-700/95 py-1.5 pl-4 pr-1.5 text-sm font-semibold text-white shadow-lg backdrop-blur">
              <CalendarDays className="size-4" />
              <span className="whitespace-nowrap">
                {selectedDay.label || `Dia ${selectedDay.dayNumber}`} ·{" "}
                {pluralize(selectedDayAttractions.length, "parada", "paradas")}
                {route && ` · ${route.totalDistance}`}
              </span>
              <button
                type="button"
                aria-label="Fechar rota do dia"
                onClick={() => setSelectedDayId(null)}
                className="grid size-7 place-items-center rounded-full bg-white/15 hover:bg-white/25"
              >
                <X className="size-4" />
              </button>
            </div>
          )}

          <MapLegend showRoute={!!route} />
        </main>
      </div>

      <button
        type="button"
        onClick={() => setMobileView((v) => (v === "map" ? "panel" : "map"))}
        className="fixed bottom-5 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full bg-foreground px-5 py-3 text-sm font-semibold text-background shadow-xl transition-transform active:scale-95 md:hidden"
      >
        {mobileView === "map" ? (
          <>
            <List className="size-4" /> Ver lista
          </>
        ) : (
          <>
            <MapIcon className="size-4" /> Ver mapa
          </>
        )}
      </button>

      <AddAttractionDialog
        open={addKind !== null}
        kind={addKind ?? "attraction"}
        onClose={() => setAddKind(null)}
        onAdded={() => utils.attractions.listByTrip.invalidate(listKey)}
        tripId={tripId}
        near={trip.location}
      />
    </div>
  );
}

function TripHeader({
  trip,
  stats,
  onExit,
  onLogout,
  onExport,
  exporting,
}: {
  trip: Trip;
  stats: { ideas: number; confirmed: number; favorites: number; total: number };
  onExit: () => void;
  onLogout: () => void;
  onExport: () => void;
  exporting: boolean;
}) {
  const countdown = tripCountdown(trip.startDate, trip.endDate);
  const range = formatDateRange(trip.startDate, trip.endDate);
  const confirmedShare = stats.total ? stats.confirmed / stats.total : 0;

  return (
    <header className={cn("relative shrink-0 overflow-hidden bg-gradient-to-br text-white", tripGradient(trip.id))}>
      <div className="bg-dots absolute inset-0 opacity-50" />
      <div className="absolute -right-16 -top-28 size-80 rounded-full bg-white/10 blur-3xl" />
      <div className="relative px-4 py-3 md:px-6 md:py-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onExit}
            className="-ml-2 inline-flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-sm font-medium text-white/85 transition-colors hover:bg-white/10 hover:text-white"
          >
            <ArrowLeft className="size-4" /> Minhas viagens
          </button>
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="ghost"
              onClick={onExport}
              disabled={exporting}
              className="rounded-xl bg-white/10 text-white hover:bg-white/20 hover:text-white"
            >
              {exporting ? <Loader2 className="animate-spin" /> : <Download />}
              <span className="hidden sm:inline">Exportar roteiro</span>
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={onLogout}
              aria-label="Sair"
              className="rounded-xl text-white hover:bg-white/15 hover:text-white"
            >
              <LogOut />
            </Button>
          </div>
        </div>

        <div className="mt-2 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h1 className="truncate text-xl font-extrabold md:text-3xl">{trip.name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/85 md:gap-x-4 md:text-sm">
              {trip.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-4" /> {trip.location}
                </span>
              )}
              {range && (
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="size-4" /> {range}
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <Sun className="size-4" /> {pluralize(trip.numDays ?? 5, "dia", "dias")}
              </span>
              {countdown && (
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                    countdown.tone === "now" ? "bg-emerald-400 text-emerald-950" : "bg-white/20"
                  )}
                >
                  {countdown.label}
                </span>
              )}
            </div>
          </div>

          <div className="hidden items-center gap-2 md:flex">
            <HeaderStat icon={Lightbulb} value={stats.ideas} label="ideias" />
            <HeaderStat icon={CheckCircle2} value={stats.confirmed} label="confirmadas" />
            <HeaderStat icon={Heart} value={stats.favorites} label="favoritas" />
            {stats.total > 0 && (
              <div className="flex items-center gap-2 rounded-2xl bg-white/15 py-1 pl-1 pr-3 backdrop-blur">
                <ProgressRing value={confirmedShare} size={40} stroke={4} label="Atrações confirmadas">
                  <span className="text-[10px] font-bold tabular-nums">{Math.round(confirmedShare * 100)}%</span>
                </ProgressRing>
                <span className="text-[11px] font-medium leading-tight text-white/80">
                  do plano
                  <br />
                  confirmado
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

function HeaderStat({ icon: Icon, value, label }: { icon: LucideIcon; value: number; label: string }) {
  return (
    <div className="rounded-2xl bg-white/15 px-3 py-1.5 backdrop-blur">
      <p className="flex items-center gap-1 font-display text-lg font-extrabold leading-none tabular-nums">
        <Icon className="size-4 opacity-80" />
        {value}
      </p>
      <p className="mt-0.5 text-[11px] font-medium text-white/75">{label}</p>
    </div>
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
    <div className="space-y-4 p-4">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Buscar atração"
            placeholder="Buscar nas suas atrações"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-11 rounded-xl bg-card pl-9"
          />
        </div>
        <Button onClick={onAdd} className="h-11 rounded-xl px-4 shadow-md shadow-violet-500/20">
          <Plus /> Adicionar
        </Button>
      </div>

      <div className="scrollbar-thin -mx-4 flex gap-1.5 overflow-x-auto px-4 pb-0.5">
        {filters.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all",
              filter === f.id
                ? "border-primary bg-primary text-primary-foreground shadow-sm"
                : "bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"
            )}
          >
            {f.label}
            <span
              className={cn(
                "rounded-full px-1.5 text-[10px] tabular-nums",
                filter === f.id ? "bg-white/20" : "bg-muted"
              )}
            >
              {f.count}
            </span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
      ) : attractions.length === 0 ? (
        <div className="rounded-3xl border-2 border-dashed border-violet-200 bg-violet-50/50 p-8 text-center">
          <div className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white shadow-lg shadow-violet-500/25">
            <MapPinned className="size-7" />
          </div>
          <h3 className="text-lg font-bold">Comece pelos lugares dos sonhos</h3>
          <p className="mx-auto mt-1 max-w-xs text-sm text-muted-foreground">
            Adicione museus, praias e restaurantes como ideias. Quando decidirem, é só confirmar.
          </p>
          <Button onClick={onAdd} className="mt-5 h-11 rounded-xl">
            <Plus /> Adicionar primeira atração
          </Button>
        </div>
      ) : visible.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Nenhuma atração neste filtro.</p>
      ) : (
        <div className="space-y-3">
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
        </div>
      )}
    </div>
  );
}

function MapLegend({ showRoute }: { showRoute: boolean }) {
  const items = [
    { label: "Ideia", color: MARKER_COLORS.idea },
    { label: "Confirmada", color: MARKER_COLORS.confirmed },
    { label: "Alojamento", color: MARKER_COLORS.accommodation },
  ];
  return (
    <div className="absolute bottom-4 left-3 z-10 hidden rounded-2xl bg-card/95 px-3.5 py-2.5 text-xs shadow-soft backdrop-blur md:block">
      <ul className="space-y-1.5">
        {items.map((item) => (
          <li key={item.label} className="flex items-center gap-2 font-medium">
            <span className="size-3 rounded-full ring-2 ring-white" style={{ background: item.color }} />
            {item.label}
          </li>
        ))}
        {showRoute && (
          <li className="flex items-center gap-2 font-medium">
            <span className="h-1 w-3 rounded-full" style={{ background: MARKER_COLORS.selected }} />
            Rota do dia
          </li>
        )}
      </ul>
    </div>
  );
}
