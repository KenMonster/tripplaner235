import { useState, useMemo } from "react";
import { useParams, useLocation } from "wouter";
import { ArrowLeft, Plus, Trash2, DollarSign, X, Target, TrendingUp, Calendar, Tag, BarChart3, ChevronDown, ChevronUp } from "lucide-react";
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

const categoryLabels: Record<BudgetCategory, string> = {
  transportation: "Di chuyển",
  accommodation: "Lưu trú",
  food: "Ăn uống",
  attractions: "Tham quan",
  shopping: "Mua sắm",
  miscellaneous: "Khác",
};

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
  description: z.string().min(1, "Vui lòng nhập mô tả"),
  amount: z.coerce.number().positive("Số tiền phải lớn hơn 0"),
  dayNumber: z.coerce.number().int().positive().optional().or(z.literal("")),
});

type BudgetFormData = z.infer<typeof budgetSchema>;

function SectionHeader({ icon: Icon, title, count }: { icon: React.ElementType; title: string; count?: number }) {
  return (
    <div className="flex items-center gap-2 mb-4">
      <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center">
        <Icon className="w-4 h-4 text-primary" />
      </div>
      <h2 className="text-sm font-semibold text-foreground">{title}</h2>
      {count !== undefined && (
        <span className="text-xs text-muted-foreground bg-muted px-1.5 py-0.5 rounded-full">{count}</span>
      )}
    </div>
  );
}

function BarRow({ label, labelColor, amount, pct, symbol, sublabel }: {
  label: string;
  labelColor?: string;
  amount: number;
  pct: number;
  symbol: string;
  sublabel?: string;
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <div className="flex items-center gap-2 min-w-0">
          {labelColor ? (
            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: labelColor }} />
          ) : null}
          <span className="text-sm text-foreground font-medium truncate">{label}</span>
          {sublabel && <span className="text-xs text-muted-foreground">{sublabel}</span>}
        </div>
        <span className="text-sm font-semibold text-foreground shrink-0 ml-3">{fmtCost(amount, symbol)}</span>
      </div>
      <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
        <div
          className="h-full rounded-full bg-primary transition-all duration-500"
          style={{ width: `${Math.min(100, pct)}%` }}
        />
      </div>
    </div>
  );
}

export default function BudgetPage() {
  const { id } = useParams<{ id: string }>();
  const tripId = Number(id);
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { symbol } = useCurrency();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [showItems, setShowItems] = useState(false);

  const budgetKey = `wandr_budget_target_${tripId}`;
  const [targetInput, setTargetInput] = useState(() => localStorage.getItem(budgetKey) ?? "");
  const targetBudget = parseFloat(targetInput) || 0;

  function handleTargetChange(val: string) {
    setTargetInput(val);
    localStorage.setItem(budgetKey, val);
  }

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
    toast({ title: "Đã thêm khoản chi" });
    setShowForm(false);
    form.reset({ category: "transportation", description: "", amount: "" as unknown as number, dayNumber: "" });
  }

  async function handleDelete(itemId: number) {
    await deleteMutation.mutateAsync({ tripId, itemId });
    queryClient.invalidateQueries({ queryKey: getGetTripBudgetQueryKey(tripId) });
    queryClient.invalidateQueries({ queryKey: getListBudgetItemsQueryKey(tripId) });
    toast({ title: "Đã xóa khoản chi" });
  }

  const itineraryCost = budget?.placesCost ?? 0;
  const actualCost = budget?.totalBudget ?? 0;
  const grandTotal = itineraryCost + actualCost;
  const remaining = targetBudget > 0 ? targetBudget - grandTotal : null;
  const spentPct = targetBudget > 0 ? Math.min(100, (grandTotal / targetBudget) * 100) : 0;

  const perDayData = useMemo(() => {
    if (!trip?.days) return [];
    const budgetDailyMap: Record<number, number> = {};
    (budget?.dailyTotals ?? []).forEach(({ dayNumber, total }) => {
      budgetDailyMap[dayNumber] = total;
    });

    return trip.days.map((day) => {
      const itineraryCostDay = day.items.reduce((sum, item) => sum + (item.estimatedCost ?? 0), 0);
      const budgetCostDay = budgetDailyMap[day.dayNumber] ?? 0;
      return {
        dayNumber: day.dayNumber,
        date: day.date,
        itineraryCost: itineraryCostDay,
        budgetCost: budgetCostDay,
        total: itineraryCostDay + budgetCostDay,
        placesCount: day.items.length,
      };
    });
  }, [trip, budget]);

  const maxDayCost = Math.max(...perDayData.map((d) => d.total), 1);

  const perTagData = useMemo(() => {
    if (!trip?.days) return [];
    const tagMap = new Map<number, { id: number; name: string; color: string; total: number; count: number }>();
    let noTagTotal = 0;
    let noTagCount = 0;

    for (const day of trip.days) {
      for (const item of day.items) {
        const cost = item.estimatedCost ?? 0;
        const tags = (item.place as { tags?: { id: number; name: string; color: string }[] })?.tags ?? [];
        if (tags.length === 0) {
          noTagTotal += cost;
          noTagCount++;
        } else {
          for (const tag of tags) {
            const existing = tagMap.get(tag.id);
            if (existing) {
              existing.total += cost;
              existing.count++;
            } else {
              tagMap.set(tag.id, { id: tag.id, name: tag.name, color: tag.color, total: cost, count: 1 });
            }
          }
        }
      }
    }

    const result = Array.from(tagMap.values()).sort((a, b) => b.total - a.total);
    if (noTagTotal > 0 || noTagCount > 0) {
      result.push({ id: -1, name: "Chưa phân loại", color: "#94a3b8", total: noTagTotal, count: noTagCount });
    }
    return result;
  }, [trip]);

  const maxTagCost = Math.max(...perTagData.map((t) => t.total), 1);

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">

        {/* Header */}
        <div>
          <button
            className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-3 transition-colors"
            onClick={() => setLocation(`/trips/${tripId}`)}
            data-testid="button-back-trip"
          >
            <ArrowLeft className="w-4 h-4" />
            Quay lại lịch trình
          </button>
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <h1 className="text-2xl font-bold text-foreground">
                {trip?.name ?? "Chuyến đi"} — Tổng quan
              </h1>
              {trip && (
                <p className="text-muted-foreground text-sm mt-0.5">
                  {format(parseISO(trip.startDate), "dd/MM/yyyy")} — {format(parseISO(trip.endDate), "dd/MM/yyyy")} · {trip.totalDays} ngày
                </p>
              )}
            </div>
            <Button onClick={() => setShowForm(!showForm)} data-testid="button-add-budget-item">
              <Plus className="w-4 h-4 mr-2" />
              Thêm khoản chi
            </Button>
          </div>
        </div>

        {/* Budget target */}
        <div className="bg-card border border-border rounded-xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <Target className="w-4 h-4 text-primary" />
            <span className="text-sm font-semibold text-foreground">Dự trù kinh phí</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative flex-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">{symbol}</span>
              <Input
                type="number"
                placeholder="Nhập ngân sách mục tiêu..."
                value={targetInput}
                onChange={(e) => handleTargetChange(e.target.value)}
                className="pl-8"
              />
            </div>
            {targetBudget > 0 && (
              <div className="text-sm shrink-0">
                {remaining !== null && remaining >= 0 ? (
                  <span className="text-green-600 font-semibold">Còn lại {fmtCost(remaining, symbol)}</span>
                ) : remaining !== null ? (
                  <span className="text-red-500 font-semibold">Vượt {fmtCost(Math.abs(remaining), symbol)}</span>
                ) : null}
              </div>
            )}
          </div>
          {targetBudget > 0 && (
            <div className="mt-3">
              <div className="flex justify-between text-xs text-muted-foreground mb-1.5">
                <span>Đã chi {fmtCost(grandTotal, symbol)}</span>
                <span>{spentPct.toFixed(0)}% ngân sách</span>
              </div>
              <div className="w-full h-3 bg-muted rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${spentPct >= 100 ? "bg-red-500" : spentPct >= 80 ? "bg-amber-500" : "bg-primary"}`}
                  style={{ width: `${spentPct}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Summary cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-primary text-primary-foreground rounded-xl p-4">
            <p className="text-primary-foreground/70 text-xs font-medium mb-1">Dự tính lịch trình</p>
            <p className="text-xl font-bold">{fmtCost(itineraryCost, symbol)}</p>
            <p className="text-primary-foreground/60 text-xs mt-0.5">từ địa điểm</p>
          </div>
          <div className="bg-card border border-border rounded-xl p-4">
            <p className="text-muted-foreground text-xs font-medium mb-1">Chi phí thực tế</p>
            <p className="text-xl font-bold text-foreground">{fmtCost(actualCost, symbol)}</p>
            <p className="text-muted-foreground text-xs mt-0.5">{budgetItems.length} khoản</p>
          </div>
          <div className="bg-card border border-border rounded-xl p-4">
            <p className="text-muted-foreground text-xs font-medium mb-1">Tổng cộng</p>
            <p className="text-xl font-bold text-foreground">{fmtCost(grandTotal, symbol)}</p>
            <p className="text-muted-foreground text-xs mt-0.5">toàn chuyến đi</p>
          </div>
          <div className={`rounded-xl p-4 border ${targetBudget > 0 ? (remaining !== null && remaining < 0 ? "bg-red-50 border-red-200" : "bg-green-50 border-green-200") : "bg-card border-border"}`}>
            <p className={`text-xs font-medium mb-1 ${targetBudget > 0 ? (remaining !== null && remaining < 0 ? "text-red-600" : "text-green-600") : "text-muted-foreground"}`}>
              {targetBudget > 0 ? (remaining !== null && remaining < 0 ? "Vượt ngân sách" : "Còn lại") : "Trung bình/ngày"}
            </p>
            <p className={`text-xl font-bold ${targetBudget > 0 ? (remaining !== null && remaining < 0 ? "text-red-600" : "text-green-700") : "text-foreground"}`}>
              {targetBudget > 0 && remaining !== null
                ? fmtCost(Math.abs(remaining), symbol)
                : fmtCost(trip?.totalDays ? grandTotal / trip.totalDays : 0, symbol)}
            </p>
            <p className={`text-xs mt-0.5 ${targetBudget > 0 ? (remaining !== null && remaining < 0 ? "text-red-500" : "text-green-600") : "text-muted-foreground"}`}>
              {targetBudget > 0 ? `mục tiêu ${fmtCost(targetBudget, symbol)}` : "bình quân mỗi ngày"}
            </p>
          </div>
        </div>

        {/* Per-day breakdown */}
        {perDayData.length > 0 && (
          <div className="bg-card border border-border rounded-xl p-5">
            <SectionHeader icon={Calendar} title="Chi phí theo từng ngày" />
            <div className="space-y-4">
              {perDayData.map((day) => (
                <div key={day.dayNumber}>
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-foreground">Ngày {day.dayNumber}</span>
                      <span className="text-xs text-muted-foreground">
                        {format(parseISO(day.date), "dd/MM")}
                      </span>
                      {day.placesCount > 0 && (
                        <span className="text-xs text-muted-foreground bg-muted px-1.5 py-0.5 rounded-full">
                          {day.placesCount} địa điểm
                        </span>
                      )}
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-semibold text-foreground">{fmtCost(day.total, symbol)}</span>
                    </div>
                  </div>
                  <div className="w-full h-3 bg-muted rounded-full overflow-hidden flex gap-0.5">
                    {day.itineraryCost > 0 && (
                      <div
                        className="h-full bg-primary/70 rounded-l-full transition-all duration-500"
                        style={{ width: `${(day.itineraryCost / maxDayCost) * 100}%` }}
                        title={`Lịch trình: ${fmtCost(day.itineraryCost, symbol)}`}
                      />
                    )}
                    {day.budgetCost > 0 && (
                      <div
                        className="h-full bg-primary rounded-r-full transition-all duration-500"
                        style={{ width: `${(day.budgetCost / maxDayCost) * 100}%` }}
                        title={`Thực tế: ${fmtCost(day.budgetCost, symbol)}`}
                      />
                    )}
                  </div>
                  {(day.itineraryCost > 0 || day.budgetCost > 0) && (
                    <div className="flex gap-3 mt-1">
                      {day.itineraryCost > 0 && (
                        <span className="flex items-center gap-1 text-xs text-muted-foreground">
                          <span className="w-2 h-2 rounded-full bg-primary/70 inline-block" />
                          Lịch trình {fmtCost(day.itineraryCost, symbol)}
                        </span>
                      )}
                      {day.budgetCost > 0 && (
                        <span className="flex items-center gap-1 text-xs text-muted-foreground">
                          <span className="w-2 h-2 rounded-full bg-primary inline-block" />
                          Thực tế {fmtCost(day.budgetCost, symbol)}
                        </span>
                      )}
                    </div>
                  )}
                  {day.total === 0 && (
                    <p className="text-xs text-muted-foreground mt-1">Chưa có chi phí</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Per-tag breakdown */}
        {perTagData.length > 0 && (
          <div className="bg-card border border-border rounded-xl p-5">
            <SectionHeader icon={Tag} title="Chi phí theo nhãn" count={perTagData.length} />
            <div className="space-y-3">
              {perTagData.map((tag) => (
                <div key={tag.id}>
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: tag.color }}
                      />
                      <span className="text-sm text-foreground font-medium truncate">{tag.name}</span>
                      <span className="text-xs text-muted-foreground shrink-0">{tag.count} địa điểm</span>
                    </div>
                    <span className="text-sm font-semibold text-foreground shrink-0 ml-3">{fmtCost(tag.total, symbol)}</span>
                  </div>
                  <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${(tag.total / maxTagCost) * 100}%`,
                        backgroundColor: tag.color,
                        opacity: 0.8,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
            {itineraryCost === 0 && (
              <p className="text-xs text-muted-foreground mt-3 text-center">
                Thêm chi phí cho địa điểm trong lịch trình để xem phân bổ theo nhãn
              </p>
            )}
          </div>
        )}

        {/* Category breakdown */}
        {budget && Object.keys(budget.categoryTotals).some((c) => (budget.categoryTotals[c] ?? 0) > 0) && (
          <div className="bg-card border border-border rounded-xl p-5">
            <SectionHeader icon={BarChart3} title="Chi phí theo danh mục" />
            <div className="space-y-3">
              {CATEGORIES.filter((c) => (budget.categoryTotals[c] ?? 0) > 0).map((cat) => {
                const amount = budget.categoryTotals[cat] ?? 0;
                const pct = actualCost > 0 ? (amount / actualCost) * 100 : 0;
                return (
                  <div key={cat} data-testid={`category-${cat}`}>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${categoryColors[cat]}`}>
                        {categoryLabels[cat]}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">{pct.toFixed(0)}%</span>
                        <span className="text-sm font-semibold text-foreground">{fmtCost(amount, symbol)}</span>
                      </div>
                    </div>
                    <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${categoryBarColors[cat]}`}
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
          <div className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
            <div className="flex items-center justify-between p-5 border-b border-border">
              <h2 className="text-base font-semibold">Thêm khoản chi</h2>
              <button onClick={() => setShowForm(false)} className="text-muted-foreground hover:text-foreground p-1">
                <X className="w-4 h-4" />
              </button>
            </div>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="p-5 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <FormField control={form.control} name="category" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Danh mục</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-budget-category">
                            <SelectValue placeholder="Chọn danh mục" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {CATEGORIES.map((c) => (
                            <SelectItem key={c} value={c}>{categoryLabels[c]}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="amount" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Số tiền ({symbol})</FormLabel>
                      <FormControl><Input type="number" step="0.01" placeholder="0.00" {...field} data-testid="input-budget-amount" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>
                <FormField control={form.control} name="description" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Mô tả</FormLabel>
                    <FormControl><Input placeholder="Vé máy bay, khách sạn, bữa tối..." {...field} data-testid="input-budget-description" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="dayNumber" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Ngày (tuỳ chọn)</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={1}
                        max={trip?.totalDays}
                        placeholder={`Để trống nếu áp dụng cả chuyến (1–${trip?.totalDays ?? "?"})`}
                        {...field}
                        data-testid="input-budget-day"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <div className="flex gap-3 pt-2">
                  <Button type="button" variant="outline" className="flex-1" onClick={() => setShowForm(false)}>Huỷ</Button>
                  <Button type="submit" className="flex-1" disabled={createMutation.isPending} data-testid="button-submit-budget-item">
                    {createMutation.isPending ? "Đang thêm..." : "Thêm khoản chi"}
                  </Button>
                </div>
              </form>
            </Form>
          </div>
        )}

        {/* Budget items list */}
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <button
            className="w-full flex items-center justify-between p-5 hover:bg-muted/30 transition-colors"
            onClick={() => setShowItems(!showItems)}
          >
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-primary" />
              <span className="text-sm font-semibold text-foreground">
                Danh sách khoản chi ({budgetItems.length})
              </span>
              {budgetItems.length > 0 && (
                <span className="text-xs text-muted-foreground bg-muted px-1.5 py-0.5 rounded-full">
                  {fmtCost(actualCost, symbol)}
                </span>
              )}
            </div>
            {showItems ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
          </button>

          {showItems && (
            <>
              {budgetItems.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-center border-t border-border">
                  <DollarSign className="w-8 h-8 text-muted-foreground/30 mb-2" />
                  <p className="text-sm font-medium text-foreground">Chưa có khoản chi nào</p>
                  <p className="text-xs text-muted-foreground mt-1">Nhấn "Thêm khoản chi" để bắt đầu ghi lại</p>
                </div>
              ) : (
                <div className="divide-y divide-border border-t border-border">
                  {budgetItems.map((item) => (
                    <div key={item.id} className="flex items-center justify-between px-5 py-3 hover:bg-muted/30 transition-colors" data-testid={`budget-item-${item.id}`}>
                      <div className="flex items-center gap-3 min-w-0">
                        <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium shrink-0 ${categoryColors[item.category as BudgetCategory] ?? "bg-muted text-muted-foreground"}`}>
                          {categoryLabels[item.category as BudgetCategory] ?? item.category}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">{item.description}</p>
                          {item.dayNumber && (
                            <p className="text-xs text-muted-foreground">Ngày {item.dayNumber}</p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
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
            </>
          )}
        </div>

      </div>
    </div>
  );
}
