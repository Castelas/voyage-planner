import { useMemo, useState } from "react";
import { trpc } from "@/lib/trpc";
import type { RouterOutputs } from "@/lib/trpc";
import { PACKING_CATEGORIES, type PackingCategory } from "@shared/const";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Stepper } from "@/components/Stepper";
import { ChevronDown, Plus, RotateCcw, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type PackingItem = RouterOutputs["packing"]["list"][number];

const CATEGORY_LABELS: Record<PackingCategory, string> = {
  documents: "Documentos",
  clothes: "Roupas",
  toiletries: "Higiene",
  electronics: "Eletrônicos",
  health: "Saúde",
  other: "Outros",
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
  toiletries: ["Escova e pasta de dente", "Desodorante", "Shampoo e condicionador", "Protetor solar", "Hidratante", "Kit de barbear"],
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

  const optimistic = async (updater: (items: PackingItem[]) => PackingItem[]) => {
    await utils.packing.list.cancel(listKey);
    const previous = utils.packing.list.getData(listKey);
    utils.packing.list.setData(listKey, (old) => (old ? updater(old) : old));
    return { previous };
  };
  const rollback = (context?: { previous?: PackingItem[] }) => {
    if (context?.previous) utils.packing.list.setData(listKey, context.previous);
    utils.packing.list.invalidate(listKey);
    toast.error("Não foi possível salvar. Tente de novo.");
  };

  const addMutation = trpc.packing.addItems.useMutation({
    onSuccess: () => utils.packing.list.invalidate(listKey),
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

  const allPacked = items.length > 0 && packedCount === items.length;
  const suggestionsOpen = showSuggestions || items.length === 0;

  return (
    <div className="pb-6">
      <div className="px-4 pt-5 pb-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2>Mala</h2>
          {items.length > 0 && (
            <span className="text-sm font-semibold tabular-nums text-ink-2">
              {allPacked ? "Tudo na mala" : `${packedCount} de ${items.length} na mala`}
            </span>
          )}
        </div>
        {items.length > 0 && (
          <div
            className="mt-3 h-1.5 bg-paper-3"
            role="meter"
            aria-label="Itens na mala"
            aria-valuemin={0}
            aria-valuemax={items.length}
            aria-valuenow={packedCount}
          >
            <div
              className={cn("h-full", allPacked ? "bg-confirmed" : "bg-signal")}
              style={{ width: `${(packedCount / items.length) * 100}%` }}
            />
          </div>
        )}
      </div>

      <form onSubmit={addCustom} className="flex gap-2 px-4 pb-4">
        <Input
          aria-label="Novo item"
          placeholder="Novo item"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          className="flex-1"
        />
        <Select value={newCategory} onValueChange={(v) => setNewCategory(v as PackingCategory)}>
          <SelectTrigger aria-label="Categoria" className="w-[8.5rem] shrink-0">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PACKING_CATEGORIES.map((c) => (
              <SelectItem key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button type="submit" size="icon" aria-label="Adicionar item" disabled={!newName.trim()}>
          <Plus />
        </Button>
      </form>

      {isLoading ? (
        <div className="space-y-px border-y border-rule">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-11 bg-paper-2 motion-safe:animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="border-y border-rule px-4 py-6">
          <p className="text-ink-2">Mala vazia.</p>
          <Button
            variant="outline"
            className="mt-3"
            disabled={addMutation.isPending}
            onClick={() => addMutation.mutate({ tripId, items: ESSENTIALS })}
          >
            Usar lista básica
          </Button>
        </div>
      ) : (
        groups.map(({ category, items: groupItems }) => {
          const groupPacked = groupItems.filter((i) => i.isPacked).length;
          return (
            <section key={category} className="pt-2">
              <div className="flex items-baseline justify-between px-4 py-2">
                <h3 className="font-sans text-sm font-semibold">{CATEGORY_LABELS[category]}</h3>
                <span className="small-print tabular-nums">
                  {groupPacked}/{groupItems.length}
                </span>
              </div>
              <ul className="divide-y divide-rule border-y border-rule">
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
        })
      )}

      <section className="px-4 pt-6">
        {items.length === 0 ? (
          <h2>Sugestões</h2>
        ) : (
          <h2>
            <button
              type="button"
              onClick={() => setShowSuggestions((v) => !v)}
              aria-expanded={suggestionsOpen}
              className="flex min-h-10 w-full items-center justify-between gap-2 text-left"
            >
              Sugestões
              <ChevronDown
                className={cn("size-5 text-ink-3 transition-transform duration-(--dur-short)", suggestionsOpen && "rotate-180")}
                aria-hidden="true"
              />
            </button>
          </h2>
        )}
        {suggestionsOpen && (
          <div className="mt-3 space-y-3">
            {PACKING_CATEGORIES.map((category) => {
              const missing = SUGGESTIONS[category].filter((name) => !existingNames.has(normalize(name)));
              if (missing.length === 0) return null;
              return (
                <div key={category}>
                  <p className="small-print mb-1.5">{CATEGORY_LABELS[category]}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {missing.map((name) => (
                      <button
                        key={name}
                        type="button"
                        onClick={() => addMutation.mutate({ tripId, items: [{ name, category }] })}
                        className="inline-flex items-center gap-1 border border-rule bg-paper-2 px-2 py-1 text-sm text-ink-2 transition-colors duration-(--dur-micro) hover:border-ink hover:text-ink"
                      >
                        <Plus className="size-3.5" aria-hidden="true" />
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
        <Button variant="ghost" className="mx-4 mt-4" onClick={() => setAllMutation.mutate({ tripId, isPacked: false })}>
          <RotateCcw /> Desmarcar tudo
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
  const id = `pack-${item.id}`;
  return (
    <li className="flex items-center gap-3 px-4 py-2">
      <input id={id} type="checkbox" checked={item.isPacked} onChange={onToggle} className="size-[18px] shrink-0 accent-signal" />
      <label htmlFor={id} className={cn("min-w-0 flex-1 truncate text-sm", item.isPacked && "text-ink-3 line-through")}>
        {item.name}
      </label>
      <Stepper compact value={item.quantity} min={1} max={99} onChange={onQuantity} label={item.name} />
      <Button variant="ghost" size="icon-sm" aria-label={`Remover ${item.name}`} onClick={onRemove}>
        <X />
      </Button>
    </li>
  );
}
