import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { CalendarDays, Check, CheckCircle2, Heart, Lightbulb, MapPin, Star, Trash2 } from "lucide-react";
import type { RouterOutputs } from "@/lib/trpc";

type Attraction = RouterOutputs["attractions"]["listByTrip"][number];

interface AttractionCardProps {
  attraction: Attraction;
  dayLabel?: string;
  isSelected?: boolean;
  onSelect?: () => void;
  onToggleStatus?: () => void;
  onVote?: () => void;
  onDelete?: () => void;
}

export function AttractionCard({
  attraction,
  dayLabel,
  isSelected,
  onSelect,
  onToggleStatus,
  onVote,
  onDelete,
}: AttractionCardProps) {
  const isConfirmed = attraction.status === "confirmed";
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    if (!confirmingDelete) return;
    const timer = setTimeout(() => setConfirmingDelete(false), 3000);
    return () => clearTimeout(timer);
  }, [confirmingDelete]);

  return (
    <article
      id={`attraction-${attraction.id}`}
      onClick={onSelect}
      className={cn(
        "group relative flex cursor-pointer gap-3 rounded-2xl border bg-card p-3 shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md",
        isSelected && "border-primary/40 ring-2 ring-primary/50"
      )}
    >
      <div
        className={cn(
          "relative grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-gradient-to-br text-white",
          isConfirmed ? "from-emerald-400 to-teal-600" : "from-amber-300 to-orange-500"
        )}
      >
        {attraction.photoUrl ? (
          <img
            src={attraction.photoUrl}
            alt=""
            className="absolute inset-0 size-full object-cover"
            onError={(e) => ((e.target as HTMLImageElement).style.display = "none")}
          />
        ) : isConfirmed ? (
          <CheckCircle2 className="size-7" />
        ) : (
          <Lightbulb className="size-7" />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <h3 className="line-clamp-2 flex-1 font-sans text-[15px] font-semibold leading-snug">
            {attraction.name}
          </h3>
          {onVote && (
            <button
              type="button"
              aria-label={attraction.userVoted ? "Remover dos favoritos" : "Favoritar"}
              onClick={(e) => {
                e.stopPropagation();
                onVote();
              }}
              className={cn(
                "-mr-1 -mt-1 grid size-8 shrink-0 place-items-center rounded-full transition-colors",
                attraction.userVoted
                  ? "text-rose-500 hover:bg-rose-50"
                  : "text-muted-foreground/60 hover:bg-rose-50 hover:text-rose-500"
              )}
            >
              <Heart className="size-[18px]" fill={attraction.userVoted ? "currentColor" : "none"} />
            </button>
          )}
        </div>

        {attraction.address && (
          <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground">
            <MapPin className="size-3 shrink-0" />
            <span className="truncate">{attraction.address}</span>
          </p>
        )}

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {onToggleStatus &&
            (isConfirmed ? (
              <button
                type="button"
                title="Voltar para ideia"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleStatus();
                }}
                className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-200"
              >
                <Check className="size-3.5" />
                Confirmada
              </button>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleStatus();
                }}
                className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-700 transition-colors hover:border-emerald-500 hover:bg-emerald-50"
              >
                <Check className="size-3.5" />
                Confirmar
              </button>
            ))}

          {dayLabel && (
            <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-1 text-xs font-semibold text-violet-700">
              <CalendarDays className="size-3.5" />
              {dayLabel}
            </span>
          )}

          {attraction.rating != null && (
            <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-amber-600">
              <Star className="size-3.5" fill="currentColor" />
              {attraction.rating.toFixed(1)}
            </span>
          )}

          {onDelete && (
            <button
              type="button"
              aria-label="Remover atração"
              onClick={(e) => {
                e.stopPropagation();
                if (confirmingDelete) onDelete();
                else setConfirmingDelete(true);
              }}
              className={cn(
                "ml-auto inline-flex h-7 items-center gap-1 rounded-full px-2 text-xs font-semibold transition-colors",
                confirmingDelete
                  ? "bg-red-500 text-white hover:bg-red-600"
                  : "text-muted-foreground/70 hover:bg-red-50 hover:text-red-600"
              )}
            >
              <Trash2 className="size-3.5" />
              {confirmingDelete && "Remover?"}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
