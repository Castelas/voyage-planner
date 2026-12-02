import { useMemo, useState } from "react";
import { trpc } from "@/lib/trpc";
import type { RouterOutputs } from "@/lib/trpc";
import { CURRENCIES, EXPENSE_CATEGORIES, type Currency, type ExpenseCategory } from "@shared/const";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Stepper } from "@/components/Stepper";
import {
  AlertTriangle,
  BedDouble,
  Check,
  Package,
  Settings2,
  ShoppingBag,
  Ticket,
  Trash2,
  TrainFront,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { currencySymbol, formatMoney, parseMoneyInput } from "@/lib/format";

type Trip = NonNullable<RouterOutputs["trips"]["get"]>;
type Expense = RouterOutputs["budget"]["listExpenses"][number];

const CATEGORY_META: Record<ExpenseCategory, { label: string; icon: LucideIcon }> = {
  accommodation: { label: "Hotel", icon: BedDouble },
  transport: { label: "Transporte", icon: TrainFront },
  food: { label: "Comida", icon: UtensilsCrossed },
  activities: { label: "Passeios", icon: Ticket },
  shopping: { label: "Compras", icon: ShoppingBag },
  other: { label: "Outros", icon: Package },
};

const CURRENCY_LABELS: Record<Currency, string> = {
  EUR: "Euro (€)",
  BRL: "Real (R$)",
  USD: "Dólar (US$)",
  GBP: "Libra (£)",
};

function categoryKey(category: string): ExpenseCategory {
  return (EXPENSE_CATEGORIES as readonly string[]).includes(category) ? (category as ExpenseCategory) : "other";
}

export function BudgetPanel({ trip }: { trip: Trip }) {
  const utils = trpc.useUtils();
  const currency = trip.currency || "EUR";
  const money = (value: number) => formatMoney(value, currency);
  const [editingSettings, setEditingSettings] = useState(false);

  const { data: expenses = [], isLoading } = trpc.budget.listExpenses.useQuery({ tripId: trip.id });

  const totals = useMemo(() => {
    const paid = expenses.filter((e) => e.isPaid).reduce((sum, e) => sum + e.amount, 0);
    const planned = expenses.filter((e) => !e.isPaid).reduce((sum, e) => sum + e.amount, 0);
    const byCategory = EXPENSE_CATEGORIES.map((category) => {
      const items = expenses.filter((e) => categoryKey(e.category) === category);
      return {
        category,
        amount: items.reduce((sum, e) => sum + e.amount, 0),
        paid: items.filter((e) => e.isPaid).reduce((sum, e) => sum + e.amount, 0),
      };
    })
      .filter((row) => row.amount > 0)
      .sort((a, b) => b.amount - a.amount);
    return { paid, planned, total: paid + planned, byCategory };
  }, [expenses]);

  const refresh = () => utils.budget.listExpenses.invalidate({ tripId: trip.id });

  return (
    <div className="pb-6">
      <BudgetSummary trip={trip} totals={totals} money={money} onOpenSettings={() => setEditingSettings((v) => !v)} />

      {editingSettings && <BudgetSettings trip={trip} onDone={() => setEditingSettings(false)} />}

      {totals.byCategory.length > 0 && (
        <section className="px-4 pt-6">
          <h2>Por categoria</h2>
          <ul className="mt-3 space-y-3">
            {totals.byCategory.map((row) => {
              const meta = CATEGORY_META[row.category];
              const share = totals.total > 0 ? row.amount / totals.total : 0;
              return (
                <Tooltip key={row.category}>
                  <TooltipTrigger asChild>
                    <li tabIndex={0} className="cursor-default">
                      <div className="flex items-baseline gap-3 text-sm">
                        <span className="flex-1">{meta.label}</span>
                        <span className="font-semibold tabular-nums">{money(row.amount)}</span>
                        <span className="small-print w-10 text-right tabular-nums">{Math.round(share * 100)}%</span>
                      </div>
                      <div className="mt-1.5 h-1.5 bg-paper-3">
                        <div className="h-full bg-ink" style={{ width: `${Math.max(share * 100, 1)}%` }} />
                      </div>
                    </li>
                  </TooltipTrigger>
                  <TooltipContent side="top">
                    {money(row.paid)} pago, {money(row.amount - row.paid)} previsto
                  </TooltipContent>
                </Tooltip>
              );
            })}
          </ul>
        </section>
      )}

      <AddExpenseForm tripId={trip.id} currency={currency} onAdded={refresh} />

      <section className="pt-8">
        <div className="flex items-baseline justify-between px-4">
          <h2>Despesas</h2>
          {expenses.length > 0 && <span className="small-print tabular-nums">{expenses.length}</span>}
        </div>
        {isLoading ? (
          <div className="mt-3 space-y-px border-y border-rule">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-14 bg-paper-2 motion-safe:animate-pulse" />
            ))}
          </div>
        ) : expenses.length === 0 ? (
          <p className="mt-3 border-y border-rule px-4 py-6 text-ink-2">Nenhuma despesa ainda.</p>
        ) : (
          <ul className="mt-3 divide-y divide-rule border-y border-rule">
            {expenses.map((expense) => (
              <ExpenseRow key={expense.id} expense={expense} currency={currency} onChanged={refresh} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function BudgetSummary({
  trip,
  totals,
  money,
  onOpenSettings,
}: {
  trip: Trip;
  totals: { paid: number; planned: number; total: number };
  money: (value: number) => string;
  onOpenSettings: () => void;
}) {
  const budget = trip.budget;
  const travelers = trip.travelers || 1;
  const scale = budget ? Math.max(budget, totals.total) : 0;
  const remaining = budget != null ? budget - totals.total : null;
  const status = remaining == null ? null : remaining < 0 ? "over" : budget && totals.total / budget >= 0.9 ? "near" : "ok";
  const paidFill = status === "over" ? "bg-error-on-ink" : status === "near" ? "bg-gold" : "bg-on-ink";
  const plannedFill = status === "over" ? "bg-error-on-ink" : status === "near" ? "bg-gold-2" : "bg-on-ink-2";

  return (
    <section className="band-ink grain px-4 py-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-on-ink-2">Total da viagem</p>
          <p className="mt-1 text-3xl font-semibold leading-none tabular-nums">{money(totals.total)}</p>
          <p className="mt-2 text-sm text-on-ink-2">{budget != null ? `de ${money(budget)}` : "Sem orçamento definido"}</p>
        </div>
        <Button variant="band" size="icon" aria-label="Configurar orçamento" onClick={onOpenSettings}>
          <Settings2 />
        </Button>
      </div>

      {budget != null ? (
        <>
          <div
            className="mt-4 flex h-2 gap-0.5 bg-ink-2"
            role="meter"
            aria-label="Uso do orçamento"
            aria-valuemin={0}
            aria-valuemax={budget}
            aria-valuenow={totals.total}
          >
            {totals.paid > 0 && <div className={paidFill} style={{ width: `${(totals.paid / scale) * 100}%` }} />}
            {totals.planned > 0 && <div className={plannedFill} style={{ width: `${(totals.planned / scale) * 100}%` }} />}
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold">
            {status === "over" ? (
              <>
                <AlertTriangle className="size-4 text-error-on-ink" aria-hidden="true" />
                {money(-remaining!)} acima do orçamento
              </>
            ) : status === "near" ? (
              <>
                <AlertTriangle className="size-4 text-gold" aria-hidden="true" />
                Restam {money(remaining!)}
              </>
            ) : (
              <>
                <Check className="size-4" aria-hidden="true" />
                Restam {money(remaining!)}
              </>
            )}
          </p>
        </>
      ) : (
        <Button variant="outline" className="mt-4 border-on-ink text-on-ink hover:bg-ink-2" onClick={onOpenSettings}>
          Definir orçamento
        </Button>
      )}

      <dl className="mt-5 grid grid-cols-3 divide-x divide-rule-on-ink border-t border-rule-on-ink pt-3">
        <div className="pr-3">
          <dt className="text-xs text-on-ink-2">
            Pago
            {budget != null && <span className={cn("mt-1 block h-[3px] w-6", paidFill)} aria-hidden="true" />}
          </dt>
          <dd className="mt-0.5 font-semibold tabular-nums">{money(totals.paid)}</dd>
        </div>
        <div className="px-3">
          <dt className="text-xs text-on-ink-2">
            Previsto
            {budget != null && <span className={cn("mt-1 block h-[3px] w-6", plannedFill)} aria-hidden="true" />}
          </dt>
          <dd className="mt-0.5 font-semibold tabular-nums">{money(totals.planned)}</dd>
        </div>
        <div className="pl-3">
          <dt className="text-xs text-on-ink-2">{travelers > 1 ? `Por pessoa (${travelers})` : "Por pessoa"}</dt>
          <dd className="mt-0.5 font-semibold tabular-nums">{money(totals.total / travelers)}</dd>
        </div>
      </dl>
    </section>
  );
}

function BudgetSettings({ trip, onDone }: { trip: Trip; onDone: () => void }) {
  const utils = trpc.useUtils();
  const [budgetInput, setBudgetInput] = useState(trip.budget != null ? String(trip.budget).replace(".", ",") : "");
  const [currency, setCurrency] = useState<Currency>((trip.currency as Currency) || "EUR");
  const [travelers, setTravelers] = useState(trip.travelers || 1);

  const updateMutation = trpc.trips.update.useMutation({
    onSuccess: (updated) => {
      if (updated) utils.trips.get.setData({ tripId: trip.id }, updated);
      utils.trips.list.invalidate();
      onDone();
    },
    onError: () => toast.error("Não foi possível salvar o orçamento"),
  });

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const budget = budgetInput.trim() ? parseMoneyInput(budgetInput) : null;
    if (budgetInput.trim() && budget == null) {
      toast.error("Valor inválido. Use o formato 2.500,00.");
      return;
    }
    updateMutation.mutate({ tripId: trip.id, budget, currency, travelers });
  };

  return (
    <form onSubmit={save} className="space-y-4 border-b border-rule bg-paper-2 px-4 py-5">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="budget-total">Orçamento total</Label>
          <MoneyInput id="budget-total" currency={currency} value={budgetInput} onChange={setBudgetInput} placeholder="2.500,00" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="budget-currency">Moeda</Label>
          <Select value={currency} onValueChange={(v) => setCurrency(v as Currency)}>
            <SelectTrigger id="budget-currency" className="w-[8.5rem]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CURRENCIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {CURRENCY_LABELS[c]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-sm font-semibold text-ink-2">Viajantes</span>
        <Stepper value={travelers} min={1} max={50} onChange={setTravelers} label="viajantes" />
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" variant="outline" disabled={updateMutation.isPending}>
          Salvar
        </Button>
      </div>
    </form>
  );
}

function AddExpenseForm({ tripId, currency, onAdded }: { tripId: number; currency: string; onAdded: () => void }) {
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<ExpenseCategory>("accommodation");
  const [isPaid, setIsPaid] = useState(false);

  const addMutation = trpc.budget.addExpense.useMutation({
    onSuccess: () => {
      setTitle("");
      setAmount("");
      setIsPaid(false);
      onAdded();
    },
    onError: () => toast.error("Não foi possível adicionar a despesa"),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const value = parseMoneyInput(amount);
    if (!title.trim()) {
      toast.error("Falta a descrição.");
      return;
    }
    if (value == null || value <= 0) {
      toast.error("O valor precisa ser maior que zero.");
      return;
    }
    addMutation.mutate({ tripId, title: title.trim(), amount: value, category, isPaid });
  };

  return (
    <form onSubmit={submit} className="space-y-3 px-4 pt-8">
      <h2>Nova despesa</h2>
      <div className="flex gap-2">
        <Input
          aria-label="Descrição da despesa"
          placeholder="Hotel em Palermo"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="flex-1"
        />
        <MoneyInput aria-label="Valor" currency={currency} value={amount} onChange={setAmount} placeholder="0,00" className="w-32" />
      </div>
      <div className="flex items-center gap-4">
        <Select value={category} onValueChange={(v) => setCategory(v as ExpenseCategory)}>
          <SelectTrigger aria-label="Categoria" className="min-w-0 flex-1">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {EXPENSE_CATEGORIES.map((c) => (
              <SelectItem key={c} value={c}>
                {CATEGORY_META[c].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <label className="flex shrink-0 items-center gap-2 text-sm font-semibold text-ink-2">
          <Switch checked={isPaid} onCheckedChange={setIsPaid} aria-label="Já pago" />
          Pago
        </label>
      </div>
      <Button type="submit" className="w-full" disabled={addMutation.isPending}>
        Adicionar
      </Button>
    </form>
  );
}

function ExpenseRow({ expense, currency, onChanged }: { expense: Expense; currency: string; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<ExpenseCategory>("other");
  const meta = CATEGORY_META[categoryKey(expense.category)];

  const startEditing = () => {
    setTitle(expense.title);
    setAmount(String(expense.amount).replace(".", ","));
    setCategory(categoryKey(expense.category));
    setEditing(true);
  };

  const updateMutation = trpc.budget.updateExpense.useMutation({
    onSuccess: () => {
      setEditing(false);
      onChanged();
    },
    onError: () => toast.error("Não foi possível salvar"),
  });
  const deleteMutation = trpc.budget.deleteExpense.useMutation({
    onSuccess: onChanged,
    onError: () => toast.error("Não foi possível remover"),
  });

  if (editing) {
    const save = (e: React.FormEvent) => {
      e.preventDefault();
      const value = parseMoneyInput(amount);
      if (!title.trim() || value == null || value <= 0) {
        toast.error("Preencha a descrição e um valor maior que zero.");
        return;
      }
      updateMutation.mutate({ id: expense.id, title: title.trim(), amount: value, category });
    };
    return (
      <li className="bg-paper-2 px-4 py-3">
        <form onSubmit={save} className="space-y-2">
          <Input aria-label="Descrição" value={title} onChange={(e) => setTitle(e.target.value)} />
          <div className="flex gap-2">
            <MoneyInput aria-label="Valor" currency={currency} value={amount} onChange={setAmount} className="flex-1" />
            <Select value={category} onValueChange={(v) => setCategory(v as ExpenseCategory)}>
              <SelectTrigger aria-label="Categoria" className="w-[9.5rem]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {EXPENSE_CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {CATEGORY_META[c].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between">
            <Button
              variant="ghost"
              size="sm"
              className="text-error hover:text-error"
              onClick={() => deleteMutation.mutate({ id: expense.id })}
              disabled={deleteMutation.isPending}
            >
              <Trash2 /> Excluir
            </Button>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
                Cancelar
              </Button>
              <Button type="submit" variant="outline" size="sm" disabled={updateMutation.isPending}>
                Salvar
              </Button>
            </div>
          </div>
        </form>
      </li>
    );
  }

  return (
    <li className="flex items-start gap-3 px-4 py-2.5 transition-colors duration-(--dur-micro) hover:bg-paper-2">
      <button type="button" onClick={startEditing} className="flex min-w-0 flex-1 items-start gap-3 text-left" aria-label={`Editar ${expense.title}`}>
        <meta.icon className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-sm font-semibold">{expense.title}</span>
          <span className="small-print">{meta.label}</span>
        </span>
      </button>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className="text-sm font-semibold tabular-nums">{formatMoney(expense.amount, currency)}</span>
        <Button
          variant={expense.isPaid ? "ghost" : "outline"}
          size="sm"
          aria-pressed={expense.isPaid}
          onClick={() => updateMutation.mutate({ id: expense.id, isPaid: !expense.isPaid })}
        >
          {expense.isPaid ? (
            <>
              <Check className="text-confirmed" /> Pago
            </>
          ) : (
            "Marcar pago"
          )}
        </Button>
      </div>
    </li>
  );
}

function MoneyInput({
  value,
  onChange,
  currency,
  className,
  ...props
}: {
  value: string;
  onChange: (value: string) => void;
  currency: string;
  className?: string;
} & Omit<React.ComponentProps<"input">, "value" | "onChange">) {
  return (
    <div className={cn("relative", className)}>
      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-ink-3">{currencySymbol(currency)}</span>
      <Input
        {...props}
        inputMode="decimal"
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="pl-9 text-right font-semibold tabular-nums"
      />
    </div>
  );
}
