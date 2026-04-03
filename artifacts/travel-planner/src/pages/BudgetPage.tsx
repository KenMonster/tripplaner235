import { useState } from "react";
import { useParams, useLocation } from "wouter";
import { ArrowLeft, Plus, Trash2, DollarSign, X } from "lucide-react";
import { fmtCost } from "@/lib/utils";
import { useCurrency } from "@/context/CurrencyContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  useGetTrip,
  useGetTripBudget,
  useListBudgetItems,
  useCreateBudgetItem,
  useDeleteBudgetItem,
  getGetTripBudgetQueryKey,
  getListBudgetItemsQueryKey,
  getGetTripQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { format, parseISO } from "date-fns";

type BudgetCategory = "transportation" | "accommodation" | "food" | "attractions" | "shopping" | "miscellaneous";
const CATEGORIES: BudgetCategory[] = ["transportation", "accommodation", "food", "attractions", "shopping", "miscellaneous"];

const categoryColors: Record<BudgetCategory, string> = {
  transportation: "bg-blue-100 text-blue-800",
  accommodation: "bg-purple-100 text-purple-800",
  food: "bg-orange-100 text-orange-800",
  attractions: "bg-green-100 text-green-800",
  shopping: "bg-pink-100 text-pink-800",
  miscellaneous: "bg-gray-100 text-gray-800",
};

const categoryBarColors: Record<BudgetCategory, string> = {
  transportation: "bg-blue-500",
  accommodation: "bg-purple-500",
  food: "bg-orange-500",
  attractions: "bg-green-500",
  shopping: "bg-pink-500",
  miscellaneous: "bg-gray-400",
};

const budgetSchema = z.object({
  category: z.enum(["transportation", "accommodation", "food", "attractions", "shopping", "miscellaneous"]),
  description: z.string().min(1, "Description required"),
  amount: z.coerce.number().positive("Amount must be positive"),
  dayNumber: z.coerce.number().int().positive().optional().or(z.literal("")),
});

type BudgetFormData = z.infer<typeof budgetSchema>;

export default function BudgetPage() {
  const { id } = useParams<{ id: string }>();
  const tripId = Number(id);
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { symbol } = useCurrency();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);

  const { data: trip } = useGetTrip(tripId, {
    query: { enabled: !!tripId, queryKey: getGetTripQueryKey(tripId) },
  });
  const { data: budget } = useGetTripBudget(tripId, {
    query: { enabled: !!tripId, queryKey: getGetTripBudgetQueryKey(tripId) },
  });
  const { data: budgetItems = [] } = useListBudgetItems(tripId, {
    query: { enabled: !!tripId, queryKey: getListBudgetItemsQueryKey(tripId) },
  });

  const createMutation = useCreateBudgetItem();
  const deleteMutation = useDeleteBudgetItem();

  const form = useForm<BudgetFormData>({
    resolver: zodResolver(budgetSchema),
    defaultValues: { category: "transportation", description: "", amount: "" as unknown as number, dayNumber: "" },
  });

  async function onSubmit(data: BudgetFormData) {
    await createMutation.mutateAsync({
      tripId,
      data: {
        category: data.category,
        description: data.description,
        amount: Number(data.amount),
        dayNumber: data.dayNumber !== "" ? Number(data.dayNumber) : null,
      },
    });
    queryClient.invalidateQueries({ queryKey: getGetTripBudgetQueryKey(tripId) });
    queryClient.invalidateQueries({ queryKey: getListBudgetItemsQueryKey(tripId) });
    toast({ title: "Budget item added" });
    setShowForm(false);
    form.reset({ category: "transportation", description: "", amount: "" as unknown as number, dayNumber: "" });
  }

  async function handleDelete(itemId: number) {
    await deleteMutation.mutateAsync({ tripId, itemId });
    queryClient.invalidateQueries({ queryKey: getGetTripBudgetQueryKey(tripId) });
    queryClient.invalidateQueries({ queryKey: getListBudgetItemsQueryKey(tripId) });
    toast({ title: "Item removed" });
  }

  const totalBudget = budget?.totalBudget ?? 0;
  const placesCost = budget?.placesCost ?? 0;
  const grandTotal = totalBudget + placesCost;

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-8">
        <button
          className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-3 transition-colors"
          onClick={() => setLocation(`/trips/${tripId}`)}
          data-testid="button-back-trip"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Itinerary
        </button>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">
              {trip?.name ?? "Trip"} — Budget
            </h1>
            {trip && (
              <p className="text-muted-foreground text-sm mt-1">
                {format(parseISO(trip.startDate), "MMM d")} — {format(parseISO(trip.endDate), "MMM d, yyyy")}
              </p>
            )}
          </div>
          <Button onClick={() => setShowForm(true)} data-testid="button-add-budget-item">
            <Plus className="w-4 h-4 mr-2" />
            Add Item
          </Button>
        </div>
      </div>

      {/* Total summary */}
      <div className="grid grid-cols-3 gap-4 mb-8">
        <div className="bg-primary text-primary-foreground rounded-xl p-4">
          <p className="text-primary-foreground/70 text-xs font-medium mb-1">Total Budget</p>
          <p className="text-2xl font-bold">{fmtCost(totalBudget, symbol)}</p>
        </div>
        <div className="bg-card border border-border rounded-xl p-4">
          <p className="text-muted-foreground text-xs font-medium mb-1">Places Est.</p>
          <p className="text-2xl font-bold text-foreground">{fmtCost(placesCost, symbol)}</p>
        </div>
        <div className="bg-card border border-border rounded-xl p-4">
          <p className="text-muted-foreground text-xs font-medium mb-1">Grand Total</p>
          <p className="text-2xl font-bold text-foreground">{fmtCost(grandTotal, symbol)}</p>
        </div>
      </div>

      {/* Category breakdown */}
      {budget && Object.keys(budget.categoryTotals).length > 0 && (
        <div className="bg-card border border-border rounded-xl p-5 mb-6">
          <h2 className="text-sm font-semibold text-foreground mb-4">By Category</h2>
          <div className="space-y-3">
            {(CATEGORIES as string[]).filter((c) => (budget.categoryTotals[c] ?? 0) > 0).map((cat) => {
              const amount = budget.categoryTotals[cat] ?? 0;
              const pct = totalBudget > 0 ? (amount / totalBudget) * 100 : 0;
              return (
                <div key={cat} data-testid={`category-${cat}`}>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${categoryColors[cat as BudgetCategory] ?? "bg-muted text-muted-foreground"}`}>
                      {cat.charAt(0).toUpperCase() + cat.slice(1)}
                    </span>
                    <span className="text-sm font-semibold text-foreground">{fmtCost(amount, symbol)}</span>
                  </div>
                  <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${categoryBarColors[cat as BudgetCategory] ?? "bg-primary"}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Add item form */}
      {showForm && (
        <div className="bg-card border border-border rounded-xl shadow-sm mb-6 overflow-hidden">
          <div className="flex items-center justify-between p-5 border-b border-border">
            <h2 className="text-base font-semibold">Add Budget Item</h2>
            <button onClick={() => setShowForm(false)} className="text-muted-foreground hover:text-foreground p-1">
              <X className="w-4 h-4" />
            </button>
          </div>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <FormField control={form.control} name="category" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Category</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger data-testid="select-budget-category">
                          <SelectValue placeholder="Category" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {CATEGORIES.map((c) => (
                          <SelectItem key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="amount" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Amount ($)</FormLabel>
                    <FormControl><Input type="number" step="0.01" placeholder="0.00" {...field} data-testid="input-budget-amount" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>
              <FormField control={form.control} name="description" render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl><Input placeholder="Flight tickets, hotel, etc." {...field} data-testid="input-budget-description" /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="dayNumber" render={({ field }) => (
                <FormItem>
                  <FormLabel>Day (optional)</FormLabel>
                  <FormControl><Input type="number" min={1} max={trip?.totalDays} placeholder="Leave blank for trip-wide" {...field} data-testid="input-budget-day" /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <div className="flex gap-3 pt-2">
                <Button type="button" variant="outline" className="flex-1" onClick={() => setShowForm(false)}>Cancel</Button>
                <Button type="submit" className="flex-1" disabled={createMutation.isPending} data-testid="button-submit-budget-item">
                  {createMutation.isPending ? "Adding..." : "Add Item"}
                </Button>
              </div>
            </form>
          </Form>
        </div>
      )}

      {/* Budget items list */}
      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <div className="p-5 border-b border-border">
          <h2 className="text-sm font-semibold text-foreground">All Items ({budgetItems.length})</h2>
        </div>
        {budgetItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <DollarSign className="w-10 h-10 text-muted-foreground/30 mb-3" />
            <p className="text-sm font-medium text-foreground">No budget items yet</p>
            <p className="text-xs text-muted-foreground mt-1">Track your trip expenses by adding items above</p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {budgetItems.map((item) => (
              <div key={item.id} className="flex items-center justify-between px-5 py-3 hover:bg-muted/30 transition-colors" data-testid={`budget-item-${item.id}`}>
                <div className="flex items-center gap-3">
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${categoryColors[item.category as BudgetCategory] ?? "bg-muted text-muted-foreground"}`}>
                    {item.category}
                  </span>
                  <div>
                    <p className="text-sm font-medium text-foreground">{item.description}</p>
                    {item.dayNumber && (
                      <p className="text-xs text-muted-foreground">Day {item.dayNumber}</p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold text-foreground">{fmtCost(item.amount, symbol)}</span>
                  <button
                    className="p-1.5 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
                    onClick={() => handleDelete(item.id)}
                    data-testid={`button-delete-budget-item-${item.id}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Daily breakdown */}
      {budget && budget.dailyTotals.length > 0 && (
        <div className="bg-card border border-border rounded-xl p-5 mt-6">
          <h2 className="text-sm font-semibold text-foreground mb-4">Daily Breakdown</h2>
          <div className="space-y-2">
            {budget.dailyTotals.sort((a, b) => a.dayNumber - b.dayNumber).map(({ dayNumber, total }) => (
              <div key={dayNumber} className="flex items-center justify-between py-1.5 border-b border-border last:border-0">
                <span className="text-sm text-muted-foreground">Day {dayNumber}</span>
                <span className="text-sm font-semibold text-foreground">${total.toFixed(2)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
