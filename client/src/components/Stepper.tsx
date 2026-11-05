import { Minus, Plus } from "lucide-react";

export function Stepper({
  value,
  min,
  max,
  onChange,
  label,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  label: string;
}) {
  return (
    <div className="flex items-center gap-1 rounded-xl border bg-card p-1">
      <button
        type="button"
        aria-label={`Menos ${label}`}
        disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - 1))}
        className="grid size-8 place-items-center rounded-lg text-primary transition-colors hover:bg-violet-50 disabled:opacity-30"
      >
        <Minus className="size-4" />
      </button>
      <span className="w-8 text-center font-display text-base font-bold tabular-nums">{value}</span>
      <button
        type="button"
        aria-label={`Mais ${label}`}
        disabled={value >= max}
        onClick={() => onChange(Math.min(max, value + 1))}
        className="grid size-8 place-items-center rounded-lg text-primary transition-colors hover:bg-violet-50 disabled:opacity-30"
      >
        <Plus className="size-4" />
      </button>
    </div>
  );
}
