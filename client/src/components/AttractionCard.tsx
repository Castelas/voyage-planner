import { useEffect, useState } from "react";
import { Check, Heart, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { pinGlyph, pinTone } from "@/components/SiciliaMap";
import { cn } from "@/lib/utils";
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
    <li
      id={`attraction-${attraction.id}`}
      className={cn(
        "flex items-start gap-2 px-4 py-3 transition-colors duration-(--dur-micro) hover:bg-paper-2",
        isSelected && "bg-paper-2"
      )}
    >
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={isSelected}
        className="flex min-w-0 flex-1 items-start gap-3 text-left"
      >
        <span className={cn("pin pin--sm mt-1", pinTone(attraction))} aria-hidden="true">
          <span>{pinGlyph(attraction)}</span>
        </span>
        <span className="min-w-0">
          <span className="line-clamp-2 font-semibold text-ink">{attraction.name}</span>
          {attraction.address && <span className="block truncate text-sm text-ink-3">{attraction.address}</span>}
          {(dayLabel || attraction.rating != null) && (
            <span className="small-print mt-1 flex gap-3">
              {dayLabel && <span>{dayLabel}</span>}
              {attraction.rating != null && <span className="tabular-nums">★ {attraction.rating.toFixed(1)}</span>}
            </span>
          )}
        </span>
      </button>

      <div className="flex shrink-0 items-center gap-1">
        {onToggleStatus &&
          (isConfirmed ? (
            <Button variant="ghost" size="sm" onClick={onToggleStatus} title="Voltar para ideia">
              <Check className="text-confirmed" />
              <span className="max-sm:sr-only">Confirmada</span>
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={onToggleStatus}>
              Confirmar
            </Button>
          ))}
        {onVote && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-pressed={attraction.userVoted}
            aria-label={attraction.userVoted ? "Remover dos favoritos" : "Favoritar"}
            onClick={onVote}
          >
            <Heart className={cn(attraction.userVoted && "fill-signal text-signal")} />
          </Button>
        )}
        {onDelete &&
          (confirmingDelete ? (
            <Button variant="destructive" size="sm" onClick={onDelete}>
              Remover
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Remover ${attraction.name}`}
              onClick={() => setConfirmingDelete(true)}
            >
              <Trash2 />
            </Button>
          ))}
      </div>
    </li>
  );
}
