import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

export function Stepper({
  value,
  min,
  max,
  onChange,
  label,
  compact = false,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  /** Names the steps for assistive tech: "Menos <label>", "Mais <label>". */
  label: string;
  compact?: boolean;
}) {
  const step = cn(
    "hit grid place-items-center text-ink-2 transition-colors duration-(--dur-micro) hover:text-ink disabled:cursor-not-allowed disabled:opacity-55",
    compact ? "size-7" : "size-9"
  );
  return (
    <div className={cn("inline-flex shrink-0 items-center rounded-pill border border-input bg-paper-2", compact ? "h-7" : "h-10")}>
      <button type="button" aria-label={`Menos ${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))} className={step}>
        <Minus className="size-4" />
      </button>
      <span className={cn("text-center font-semibold tabular-nums", compact ? "w-5 text-xs" : "w-8 text-base")}>{value}</span>
      <button type="button" aria-label={`Mais ${label}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))} className={step}>
        <Plus className="size-4" />
      </button>
    </div>
  );
}
