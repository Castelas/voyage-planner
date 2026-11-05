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
  Plus,
  Receipt,
  Settings2,
  ShoppingBag,
  Ticket,
  Trash2,
  TrainFront,
  Users,
  UtensilsCrossed,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { currencySymbol, formatMoney, parseMoneyInput } from "@/lib/format";

type Trip = NonNullable<RouterOutputs["trips"]["get"]>;
type Expense = RouterOutputs["budget"]["listExpenses"][number];

const CATEGORY_META: Record<ExpenseCategory, { label: string; icon: LucideIcon; tint: string }> = {
  accommodation: { label: "Hotel", icon: BedDouble, tint: "bg-blue-100 text-blue-700" },
  transport: { label: "Transporte", icon: TrainFront, tint: "bg-teal-100 text-teal-700" },
  food: { label: "Comida", icon: UtensilsCrossed, tint: "bg-orange-100 text-orange-700" },
  activities: { label: "Passeios", icon: Ticket, tint: "bg-violet-100 text-violet-700" },
  shopping: { label: "Compras", icon: ShoppingBag, tint: "bg-pink-100 text-pink-700" },
  other: { label: "Outros", icon: Package, tint: "bg-slate-100 text-slate-700" },
};

const CURRENCY_LABELS: Record<Currency, string> = {
  EUR: "Euro (€)",
  BRL: "Real (R$)",
  USD: "Dólar (US$)",
  GBP: "Libra (£)",
};

function categoryMeta(category: string) {
  return CATEGORY_META[category as ExpenseCategory] ?? CATEGORY_META.other;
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
      const items = expenses.filter((e) => e.category === category);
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
    <div className="space-y-4 p-4">
      <BudgetHero
        trip={trip}
        totals={totals}
        money={money}
        onOpenSettings={() => setEditingSettings((v) => !v)}
      />

      {editingSettings && <BudgetSettings trip={trip} onDone={() => setEditingSettings(false)} />}

      {totals.byCategory.length > 0 && (
        <section className="rounded-3xl border bg-card p-4 shadow-soft">
          <h3 className="mb-3 text-base font-bold">Para onde vai o dinheiro</h3>
          <ul className="space-y-3">
            {totals.byCategory.map((row) => {
              const meta = categoryMeta(row.category);
              const share = totals.total > 0 ? row.amount / totals.total : 0;
              return (
                <Tooltip key={row.category}>
                  <TooltipTrigger asChild>
                    <li className="cursor-default rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring" tabIndex={0}>
                      <div className="flex items-center gap-2.5 text-sm">
                        <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg", meta.tint)}>
                          <meta.icon className="size-4" />
                        </span>
                        <span className="flex-1 font-medium">{meta.label}</span>
                        <span className="font-semibold tabular-nums">{money(row.amount)}</span>
                        <span className="w-10 text-right text-xs tabular-nums text-muted-foreground">
                          {Math.round(share * 100)}%
                        </span>
                      </div>
                      <div className="ml-[38px] mt-1.5 h-2">
                        <div
                          className="h-full rounded-r-[4px] bg-primary transition-all duration-500"
                          style={{ width: `${Math.max(share * 100, 1.5)}%` }}
                        />
                      </div>
                    </li>
                  </TooltipTrigger>
                  <TooltipContent side="top">
                    {meta.label}: {money(row.paid)} pago · {money(row.amount - row.paid)} previsto
                  </TooltipContent>
                </Tooltip>
              );
            })}
          </ul>
        </section>
      )}

      <AddExpenseForm tripId={trip.id} currency={currency} onAdded={refresh} />

      <section className="space-y-2">
        <div className="flex items-baseline justify-between px-1">
          <h3 className="text-base font-bold">Despesas</h3>
          {expenses.length > 0 && (
            <span className="text-xs text-muted-foreground">Toque numa despesa para editar</span>
          )}
        </div>
        {isLoading ? (
          <div className="h-20 animate-pulse rounded-2xl bg-muted" />
        ) : expenses.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed p-6 text-center">
            <Receipt className="mx-auto mb-2 size-8 text-violet-300" />
            <p className="text-sm font-semibold">Nenhuma despesa ainda</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Registre passagens, hotel e passeios para ver o total e quanto fica por pessoa.
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {expenses.map((expense) => (
              <ExpenseRow key={expense.id} expense={expense} currency={currency} onChanged={refresh} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function BudgetHero({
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
  const paidWidth = scale ? (totals.paid / scale) * 100 : 0;
  const plannedWidth = scale ? (totals.planned / scale) * 100 : 0;
  const remaining = budget != null ? budget - totals.total : null;
  const usage = budget ? totals.total / budget : 0;
  const status = remaining == null ? null : remaining < 0 ? "over" : usage >= 0.9 ? "near" : "ok";

  return (
    <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-violet-600 via-purple-600 to-fuchsia-500 p-5 text-white shadow-lg shadow-violet-500/25">
      <div className="bg-dots absolute inset-0 opacity-50" />
      <div className="absolute -right-12 -top-16 size-44 rounded-full bg-white/10 blur-2xl" />
      <div className="relative">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-white/75">Total da viagem</p>
            <p className="mt-1 font-display text-4xl font-extrabold tabular-nums">{money(totals.total)}</p>
            <p className="mt-1 text-sm text-white/85">
              {budget != null ? <>de {money(budget)} de orçamento</> : "Sem orçamento definido"}
            </p>
          </div>
          <button
            type="button"
            aria-label="Configurar orçamento"
            onClick={onOpenSettings}
            className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/15 transition-colors hover:bg-white/25"
          >
            <Settings2 className="size-5" />
          </button>
        </div>

        {budget != null ? (
          <>
            <div
              className="mt-4 flex h-3 gap-[2px] overflow-hidden rounded-full bg-white/20"
              role="meter"
              aria-label="Uso do orçamento"
              aria-valuemin={0}
              aria-valuemax={budget}
              aria-valuenow={totals.total}
            >
              {paidWidth > 0 && (
                <div
                  className={cn(
                    "h-full transition-all duration-500",
                    status === "over" ? "bg-rose-300" : status === "near" ? "bg-amber-200" : "bg-white"
                  )}
                  style={{ width: `${paidWidth}%` }}
                />
              )}
              {plannedWidth > 0 && (
                <div
                  className={cn(
                    "h-full transition-all duration-500",
                    status === "over" ? "bg-rose-300/60" : status === "near" ? "bg-amber-200/60" : "bg-white/55"
                  )}
                  style={{ width: `${plannedWidth}%` }}
                />
              )}
            </div>
            <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold">
              {status === "over" ? (
                <>
                  <AlertTriangle className="size-4 text-rose-200" />
                  {money(-remaining!)} acima do orçamento
                </>
              ) : status === "near" ? (
                <>
                  <AlertTriangle className="size-4 text-amber-200" />
                  Quase no limite · restam {money(remaining!)}
                </>
              ) : (
                <>
                  <Check className="size-4" />
                  Restam {money(remaining!)} para gastar
                </>
              )}
            </p>
          </>
        ) : (
          <Button
            onClick={onOpenSettings}
            className="mt-4 h-10 rounded-xl bg-white text-violet-700 hover:bg-white/90"
          >
            <Wallet /> Definir orçamento
          </Button>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          <HeroStat label="Pago" value={money(totals.paid)} swatch="bg-white" />
          <HeroStat label="Previsto" value={money(totals.planned)} swatch="bg-white/55" />
          <HeroStat
            className="col-span-2 sm:col-span-1"
            label={travelers > 1 ? `Por pessoa (${travelers})` : "Por pessoa"}
            value={money(totals.total / travelers)}
            icon={<Users className="size-3" />}
          />
        </div>
      </div>
    </section>
  );
}

function HeroStat({
  label,
  value,
  swatch,
  icon,
  className,
}: {
  label: string;
  value: string;
  swatch?: string;
  icon?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0 rounded-2xl bg-white/12 px-3 py-2 backdrop-blur-sm", className)}>
      <p className="flex items-center gap-1.5 truncate text-[11px] font-medium text-white/80">
        {swatch && <span className={cn("size-2 shrink-0 rounded-full", swatch)} />}
        {icon}
        {label}
      </p>
      <p className="truncate font-display text-sm font-bold tabular-nums">{value}</p>
    </div>
  );
}

function BudgetSettings({ trip, onDone }: { trip: Trip; onDone: () => void }) {
  const utils = trpc.useUtils();
  const [budgetInput, setBudgetInput] = useState(
    trip.budget != null ? String(trip.budget).replace(".", ",") : ""
  );
  const [currency, setCurrency] = useState<Currency>((trip.currency as Currency) || "EUR");
  const [travelers, setTravelers] = useState(trip.travelers || 1);

  const updateMutation = trpc.trips.update.useMutation({
    onSuccess: (updated) => {
      if (updated) utils.trips.get.setData({ tripId: trip.id }, updated);
      utils.trips.list.invalidate();
      toast.success("Orçamento atualizado");
      onDone();
    },
    onError: () => toast.error("Não foi possível salvar o orçamento"),
  });

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const budget = budgetInput.trim() ? parseMoneyInput(budgetInput) : null;
    if (budgetInput.trim() && budget == null) {
      toast.error("Digite um valor válido, por exemplo 2.500,00");
      return;
    }
    updateMutation.mutate({ tripId: trip.id, budget, currency, travelers });
  };

  return (
    <form
      onSubmit={save}
      className="space-y-4 rounded-3xl border-2 border-primary/20 bg-card p-4 shadow-soft animate-in fade-in slide-in-from-top-2"
    >
      <h3 className="text-base font-bold">Configurar orçamento</h3>
      <div className="grid grid-cols-[1fr_auto] gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="budget-total">Orçamento total</Label>
          <MoneyInput id="budget-total" currency={currency} value={budgetInput} onChange={setBudgetInput} placeholder="2.500,00" />
        </div>
        <div className="space-y-1.5">
          <Label>Moeda</Label>
          <Select value={currency} onValueChange={(v) => setCurrency(v as Currency)}>
            <SelectTrigger className="h-11 w-[132px] rounded-xl">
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
      <div className="flex items-center justify-between">
        <div>
          <Label>Viajantes</Label>
          <p className="text-xs text-muted-foreground">Usado para dividir o total por pessoa</p>
        </div>
        <Stepper value={travelers} min={1} max={50} onChange={setTravelers} label="viajantes" />
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" className="rounded-xl" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" className="rounded-xl" disabled={updateMutation.isPending}>
          Salvar
        </Button>
      </div>
    </form>
  );
}

function AddExpenseForm({
  tripId,
  currency,
  onAdded,
}: {
  tripId: number;
  currency: string;
  onAdded: () => void;
}) {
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
      toast.error("Dê um nome para a despesa");
      return;
    }
    if (value == null || value <= 0) {
      toast.error("Digite um valor maior que zero");
      return;
    }
    addMutation.mutate({ tripId, title: title.trim(), amount: value, category, isPaid });
  };

  return (
    <form onSubmit={submit} className="space-y-3 rounded-3xl border bg-card p-4 shadow-soft">
      <h3 className="text-base font-bold">Nova despesa</h3>
      <div className="flex gap-2">
        <Input
          aria-label="Descrição da despesa"
          placeholder="Ex: Hotel em Palermo"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="h-11 flex-1 rounded-xl"
        />
        <MoneyInput
          aria-label="Valor"
          currency={currency}
          value={amount}
          onChange={setAmount}
          placeholder="0,00"
          className="w-32"
        />
      </div>
      <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Categoria">
        {EXPENSE_CATEGORIES.map((c) => {
          const meta = CATEGORY_META[c];
          const active = c === category;
          return (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setCategory(c)}
              className={cn(
                "flex items-center gap-1.5 rounded-xl border px-2 py-2 text-xs font-semibold transition-all",
                active ? "border-primary bg-violet-50 text-primary shadow-sm" : "text-muted-foreground hover:border-primary/40"
              )}
            >
              <span className={cn("grid size-6 shrink-0 place-items-center rounded-lg", meta.tint)}>
                <meta.icon className="size-3.5" />
              </span>
              <span className="truncate">{meta.label}</span>
            </button>
          );
        })}
      </div>
      <div className="flex items-center justify-between gap-3">
        <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
          <Switch checked={isPaid} onCheckedChange={setIsPaid} />
          Já está pago
        </label>
        <Button type="submit" className="h-10 rounded-xl" disabled={addMutation.isPending}>
          <Plus /> Adicionar
        </Button>
      </div>
    </form>
  );
}

function ExpenseRow({
  expense,
  currency,
  onChanged,
}: {
  expense: Expense;
  currency: string;
  onChanged: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<ExpenseCategory>("other");
  const meta = categoryMeta(expense.category);

  const startEditing = () => {
    setTitle(expense.title);
    setAmount(String(expense.amount).replace(".", ","));
    setCategory(categoryMetaKey(expense.category));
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
    onSuccess: () => {
      toast.success("Despesa removida", { description: expense.title });
      onChanged();
    },
    onError: () => toast.error("Não foi possível remover"),
  });

  if (editing) {
    const save = (e: React.FormEvent) => {
      e.preventDefault();
      const value = parseMoneyInput(amount);
      if (!title.trim() || value == null || value <= 0) {
        toast.error("Preencha a descrição e um valor maior que zero");
        return;
      }
      updateMutation.mutate({ id: expense.id, title: title.trim(), amount: value, category });
    };
    return (
      <li>
        <form onSubmit={save} className="space-y-2 rounded-2xl border-2 border-primary/30 bg-violet-50/60 p-3">
          <Input aria-label="Descrição" value={title} onChange={(e) => setTitle(e.target.value)} className="h-10 rounded-xl bg-card" />
          <div className="flex gap-2">
            <MoneyInput aria-label="Valor" currency={currency} value={amount} onChange={setAmount} className="flex-1" />
            <Select value={category} onValueChange={(v) => setCategory(v as ExpenseCategory)}>
              <SelectTrigger className="h-11 w-[140px] rounded-xl bg-card">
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
              type="button"
              variant="ghost"
              size="sm"
              className="rounded-xl text-red-600 hover:bg-red-50 hover:text-red-700"
              onClick={() => deleteMutation.mutate({ id: expense.id })}
              disabled={deleteMutation.isPending}
            >
              <Trash2 /> Excluir
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" className="rounded-xl bg-card" onClick={() => setEditing(false)}>
                Cancelar
              </Button>
              <Button type="submit" size="sm" className="rounded-xl" disabled={updateMutation.isPending}>
                Salvar
              </Button>
            </div>
          </div>
        </form>
      </li>
    );
  }

  return (
    <li
      onClick={startEditing}
      className="flex cursor-pointer items-center gap-3 rounded-2xl border bg-card p-3 shadow-soft transition-all hover:-translate-y-0.5 hover:shadow-md"
    >
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", meta.tint)}>
        <meta.icon className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{expense.title}</p>
        <p className="text-xs text-muted-foreground">{meta.label}</p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <p className="font-display text-[15px] font-bold tabular-nums">{formatMoney(expense.amount, currency)}</p>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            updateMutation.mutate({ id: expense.id, isPaid: !expense.isPaid });
          }}
          className={cn(
            "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold transition-colors",
            expense.isPaid
              ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-200"
              : "border border-amber-300 text-amber-700 hover:bg-amber-50"
          )}
        >
          {expense.isPaid ? <Check className="size-3" /> : null}
          {expense.isPaid ? "Pago" : "Previsto"}
        </button>
      </div>
    </li>
  );
}

function categoryMetaKey(category: string): ExpenseCategory {
  return (EXPENSE_CATEGORIES as readonly string[]).includes(category) ? (category as ExpenseCategory) : "other";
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
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-foreground">
        {currencySymbol(currency)}
      </span>
      <Input
        {...props}
        inputMode="decimal"
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 rounded-xl pl-10 text-right font-semibold tabular-nums"
      />
    </div>
  );
}
