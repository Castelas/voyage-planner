import { useMemo, useState } from "react";
import { trpc } from "@/lib/trpc";
import type { RouterOutputs } from "@/lib/trpc";
import { PACKING_CATEGORIES, type PackingCategory } from "@shared/const";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ProgressRing } from "@/components/ProgressRing";
import {
  Backpack,
  Check,
  ChevronDown,
  Droplets,
  FileText,
  Luggage,
  Minus,
  Pill,
  Plus,
  RotateCcw,
  Shirt,
  Smartphone,
  Sparkles,
  X,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type PackingItem = RouterOutputs["packing"]["list"][number];

const CATEGORY_META: Record<PackingCategory, { label: string; icon: LucideIcon; tint: string }> = {
  documents: { label: "Documentos", icon: FileText, tint: "bg-amber-100 text-amber-700" },
  clothes: { label: "Roupas", icon: Shirt, tint: "bg-violet-100 text-violet-700" },
  toiletries: { label: "Higiene", icon: Droplets, tint: "bg-sky-100 text-sky-700" },
  electronics: { label: "Eletrônicos", icon: Smartphone, tint: "bg-indigo-100 text-indigo-700" },
  health: { label: "Saúde", icon: Pill, tint: "bg-rose-100 text-rose-700" },
  other: { label: "Outros", icon: Backpack, tint: "bg-slate-100 text-slate-700" },
};

const SUGGESTIONS: Record<PackingCategory, string[]> = {
  documents: [
    "Passaporte",
    "Documento de identidade",
    "Cartão de crédito",
    "Seguro viagem",
    "Reservas e passagens",
    "Carteira de motorista",
    "Dinheiro em espécie",
  ],
  clothes: [
    "Camisetas",
    "Calças e bermudas",
    "Roupa íntima",
    "Meias",
    "Pijama",
    "Casaco leve",
    "Roupa de banho",
    "Tênis confortável",
    "Chinelo",
    "Óculos de sol",
  ],
  toiletries: [
    "Escova e pasta de dente",
    "Desodorante",
    "Shampoo e condicionador",
    "Protetor solar",
    "Hidratante",
    "Kit de barbear",
  ],
  electronics: ["Carregador do celular", "Adaptador de tomada", "Power bank", "Fones de ouvido"],
  health: ["Remédios de uso contínuo", "Analgésico", "Curativos", "Repelente", "Álcool em gel"],
  other: ["Mochila de passeio", "Garrafa de água", "Cadeado para mala", "Saco para roupa suja"],
};

const ESSENTIALS: { name: string; category: PackingCategory }[] = [
  { name: "Passaporte", category: "documents" },
  { name: "Documento de identidade", category: "documents" },
  { name: "Cartão de crédito", category: "documents" },
  { name: "Seguro viagem", category: "documents" },
  { name: "Camisetas", category: "clothes" },
  { name: "Roupa íntima", category: "clothes" },
  { name: "Meias", category: "clothes" },
  { name: "Pijama", category: "clothes" },
  { name: "Tênis confortável", category: "clothes" },
  { name: "Escova e pasta de dente", category: "toiletries" },
  { name: "Desodorante", category: "toiletries" },
  { name: "Protetor solar", category: "toiletries" },
  { name: "Carregador do celular", category: "electronics" },
  { name: "Adaptador de tomada", category: "electronics" },
  { name: "Remédios de uso contínuo", category: "health" },
  { name: "Mochila de passeio", category: "other" },
];

function toCategory(category: string): PackingCategory {
  return (PACKING_CATEGORIES as readonly string[]).includes(category) ? (category as PackingCategory) : "other";
}

const normalize = (name: string) => name.trim().toLocaleLowerCase("pt-BR");

function headline(packed: number, total: number) {
  if (total === 0) return "Vamos fazer a mala?";
  if (packed === total) return "Mala pronta!";
  if (packed === 0) return "Hora de fazer a mala";
  return packed / total >= 0.5 ? "Quase lá!" : "Bom começo!";
}

export function PackingPanel({ tripId }: { tripId: number }) {
  const utils = trpc.useUtils();
  const listKey = { tripId };
  const { data: items = [], isLoading } = trpc.packing.list.useQuery(listKey);
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState<PackingCategory>("clothes");
  const [showSuggestions, setShowSuggestions] = useState(false);

  const packedCount = items.filter((i) => i.isPacked).length;
  const existingNames = useMemo(() => new Set(items.map((i) => normalize(i.name))), [items]);
  const groups = PACKING_CATEGORIES.map((category) => ({
    category,
    items: items.filter((i) => toCategory(i.category) === category),
  })).filter((g) => g.items.length > 0);

  const patchItems = (updater: (items: PackingItem[]) => PackingItem[]) =>
    utils.packing.list.setData(listKey, (old) => (old ? updater(old) : old));

  const optimistic = async (updater: (items: PackingItem[]) => PackingItem[]) => {
    await utils.packing.list.cancel(listKey);
    const previous = utils.packing.list.getData(listKey);
    patchItems(updater);
    return { previous };
  };
  const rollback = (context?: { previous?: PackingItem[] }) => {
    if (context?.previous) utils.packing.list.setData(listKey, context.previous);
    utils.packing.list.invalidate(listKey);
    toast.error("Não foi possível salvar. Tente de novo.");
  };

  const addMutation = trpc.packing.addItems.useMutation({
    onSuccess: ({ added }, { items: requested }) => {
      utils.packing.list.invalidate(listKey);
      if (requested.length > 1) toast.success(`${added} itens adicionados à mala`);
    },
    onError: () => toast.error("Não foi possível adicionar"),
  });

  const updateMutation = trpc.packing.updateItem.useMutation({
    onMutate: (input) => optimistic((list) => list.map((i) => (i.id === input.id ? { ...i, ...input } : i))),
    onError: (_err, _input, context) => rollback(context),
  });

  const removeMutation = trpc.packing.removeItem.useMutation({
    onMutate: ({ id }) => optimistic((list) => list.filter((i) => i.id !== id)),
    onError: (_err, _input, context) => rollback(context),
  });

  const setAllMutation = trpc.packing.setAllPacked.useMutation({
    onMutate: ({ isPacked }) => optimistic((list) => list.map((i) => ({ ...i, isPacked }))),
    onError: (_err, _input, context) => rollback(context),
  });

  const addCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    if (existingNames.has(normalize(name))) {
      toast.info(`“${name}” já está na lista`);
      return;
    }
    addMutation.mutate({ tripId, items: [{ name, category: newCategory }] });
    setNewName("");
  };

  const addSuggestion = (name: string, category: PackingCategory) =>
    addMutation.mutate({ tripId, items: [{ name, category }] });

  const progress = items.length ? packedCount / items.length : 0;
  const suggestionsOpen = showSuggestions || items.length === 0;

  return (
    <div className="space-y-4 p-4">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-violet-600 via-purple-600 to-fuchsia-500 p-5 text-white shadow-lg shadow-violet-500/25">
        <div className="bg-dots absolute inset-0 opacity-50" />
        <div className="absolute -bottom-16 -right-10 size-44 rounded-full bg-fuchsia-300/20 blur-2xl" />
        <div className="relative flex items-center gap-4">
          <ProgressRing value={progress} size={76} stroke={7} label="Itens na mala">
            {items.length > 0 ? (
              <span className="font-display text-lg font-extrabold tabular-nums">{Math.round(progress * 100)}%</span>
            ) : (
              <Luggage className="size-7" />
            )}
          </ProgressRing>
          <div className="min-w-0">
            <h2 className="text-xl font-extrabold">{headline(packedCount, items.length)}</h2>
            <p className="text-sm text-white/85">
              {items.length > 0
                ? `${packedCount} de ${items.length} itens já estão na mala`
                : "Monte sua lista e vá marcando o que já foi guardado."}
            </p>
          </div>
        </div>
      </section>

      <form onSubmit={addCustom} className="flex gap-2">
        <Input
          aria-label="Novo item"
          placeholder="Novo item…"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          className="h-11 min-w-0 flex-1 rounded-xl bg-card"
        />
        <Select value={newCategory} onValueChange={(v) => setNewCategory(v as PackingCategory)}>
          <SelectTrigger aria-label="Categoria" className="h-11 w-[124px] shrink-0 rounded-xl bg-card">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PACKING_CATEGORIES.map((c) => (
              <SelectItem key={c} value={c}>
                {CATEGORY_META[c].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button type="submit" size="icon" aria-label="Adicionar item" className="size-11 rounded-xl" disabled={!newName.trim()}>
          <Plus />
        </Button>
      </form>

      {isLoading ? (
        <div className="h-32 animate-pulse rounded-3xl bg-muted" />
      ) : items.length === 0 ? (
        <section className="rounded-3xl border-2 border-dashed border-violet-200 bg-violet-50/50 p-6 text-center">
          <div className="mx-auto mb-3 grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white shadow-lg shadow-violet-500/25">
            <Luggage className="size-7" />
          </div>
          <h3 className="text-base font-bold">Sua mala está vazia</h3>
          <p className="mx-auto mt-1 max-w-xs text-sm text-muted-foreground">
            Comece com uma lista de {ESSENTIALS.length} essenciais e ajuste do seu jeito.
          </p>
          <Button
            className="mt-4 h-11 rounded-xl"
            disabled={addMutation.isPending}
            onClick={() => addMutation.mutate({ tripId, items: ESSENTIALS })}
          >
            <Sparkles /> Usar lista de essenciais
          </Button>
        </section>
      ) : (
        <div className="space-y-3">
          {groups.map(({ category, items: groupItems }) => {
            const meta = CATEGORY_META[category];
            const groupPacked = groupItems.filter((i) => i.isPacked).length;
            return (
              <section key={category} className="overflow-hidden rounded-3xl border bg-card shadow-soft">
                <header className="flex items-center gap-2.5 px-4 pb-2 pt-3">
                  <span className={cn("grid size-8 place-items-center rounded-xl", meta.tint)}>
                    <meta.icon className="size-4" />
                  </span>
                  <h3 className="flex-1 text-[15px] font-bold">{meta.label}</h3>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums",
                      groupPacked === groupItems.length ? "bg-emerald-100 text-emerald-700" : "bg-muted text-muted-foreground"
                    )}
                  >
                    {groupPacked}/{groupItems.length}
                  </span>
                </header>
                <ul className="divide-y divide-border/60">
                  {groupItems.map((item) => (
                    <PackingRow
                      key={item.id}
                      item={item}
                      onToggle={() => updateMutation.mutate({ id: item.id, isPacked: !item.isPacked })}
                      onQuantity={(quantity) => updateMutation.mutate({ id: item.id, quantity })}
                      onRemove={() => removeMutation.mutate({ id: item.id })}
                    />
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      <section className="rounded-3xl border bg-card p-4 shadow-soft">
        <button
          type="button"
          onClick={() => setShowSuggestions((v) => !v)}
          disabled={items.length === 0}
          className="flex w-full items-center justify-between gap-2 text-left"
        >
          <span className="flex items-center gap-2 font-display text-[15px] font-bold">
            <Sparkles className="size-4 text-primary" />
            Sugestões para não esquecer
          </span>
          {items.length > 0 && (
            <ChevronDown className={cn("size-5 text-muted-foreground transition-transform", suggestionsOpen && "rotate-180")} />
          )}
        </button>
        {suggestionsOpen && (
          <div className="mt-3 space-y-3 animate-in fade-in">
            {PACKING_CATEGORIES.map((category) => {
              const missing = SUGGESTIONS[category].filter((name) => !existingNames.has(normalize(name)));
              if (missing.length === 0) return null;
              return (
                <div key={category}>
                  <p className="mb-1.5 text-xs font-semibold text-muted-foreground">{CATEGORY_META[category].label}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {missing.map((name) => (
                      <button
                        key={name}
                        type="button"
                        onClick={() => addSuggestion(name, category)}
                        className="inline-flex items-center gap-1 rounded-full border border-dashed border-violet-300 px-2.5 py-1 text-xs font-medium text-violet-700 transition-all hover:border-solid hover:border-primary hover:bg-violet-50"
                      >
                        <Plus className="size-3" />
                        {name}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {packedCount > 0 && (
        <Button
          variant="ghost"
          className="w-full rounded-xl text-muted-foreground"
          onClick={() => setAllMutation.mutate({ tripId, isPacked: false })}
        >
          <RotateCcw /> Desmarcar tudo para a mala da volta
        </Button>
      )}
    </div>
  );
}

function PackingRow({
  item,
  onToggle,
  onQuantity,
  onRemove,
}: {
  item: PackingItem;
  onToggle: () => void;
  onQuantity: (quantity: number) => void;
  onRemove: () => void;
}) {
  return (
    <li className="flex items-center gap-2 px-4 py-2">
      <button
        type="button"
        role="checkbox"
        aria-checked={item.isPacked}
        onClick={onToggle}
        className="flex min-w-0 flex-1 items-center gap-3 py-1 text-left"
      >
        <span
          className={cn(
            "grid size-6 shrink-0 place-items-center rounded-full border-2 transition-all duration-200",
            item.isPacked
              ? "scale-105 border-emerald-500 bg-emerald-500 text-white"
              : "border-violet-300 text-transparent hover:border-primary"
          )}
        >
          <Check className="size-3.5" strokeWidth={3} />
        </span>
        <span
          className={cn(
            "truncate text-sm transition-colors",
            item.isPacked ? "text-muted-foreground line-through decoration-2" : "font-medium"
          )}
        >
          {item.name}
        </span>
      </button>
      <div className="flex shrink-0 items-center rounded-full bg-secondary/70">
        <button
          type="button"
          aria-label={`Menos ${item.name}`}
          disabled={item.quantity <= 1}
          onClick={() => onQuantity(item.quantity - 1)}
          className="grid size-7 place-items-center rounded-full text-muted-foreground transition-colors hover:text-primary disabled:opacity-30"
        >
          <Minus className="size-3.5" />
        </button>
        <span className="w-5 text-center text-xs font-bold tabular-nums">{item.quantity}</span>
        <button
          type="button"
          aria-label={`Mais ${item.name}`}
          disabled={item.quantity >= 99}
          onClick={() => onQuantity(item.quantity + 1)}
          className="grid size-7 place-items-center rounded-full text-muted-foreground transition-colors hover:text-primary disabled:opacity-30"
        >
          <Plus className="size-3.5" />
        </button>
      </div>
      <button
        type="button"
        aria-label={`Remover ${item.name}`}
        onClick={onRemove}
        className="grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground/60 transition-colors hover:bg-red-50 hover:text-red-500"
      >
        <X className="size-4" />
      </button>
    </li>
  );
}
