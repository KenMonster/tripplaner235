import { useState, useMemo } from "react";
import { useParams, useLocation } from "wouter";
import {
  ArrowLeft, Plus, Trash2, DollarSign, X, MapPin, Tag,
  Calendar, Clock, ChevronDown, ChevronUp, TrendingUp,
} from "lucide-react";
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
import type { SavedPlace } from "@workspace/api-client-react";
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

const budgetSchema = z.object({
  category: z.enum(["transportation", "accommodation", "food", "attractions", "shopping", "miscellaneous"]),
  description: z.string().min(1, "Vui lòng nhập mô tả"),
  amount: z.coerce.number().positive("Số tiền phải lớn hơn 0"),
  dayNumber: z.coerce.number().int().positive().optional().or(z.literal("")),
});

type BudgetFormData = z.infer<typeof budgetSchema>;

function getItemCost(item: { estimatedCost?: number | null; place?: { estimatedCost?: number | null } | null }): number {
  return item.estimatedCost ?? item.place?.estimatedCost ?? 0;
}

function getItemDuration(item: { estimatedDuration?: number | null }): number {
  return item.estimatedDuration ?? 0;
}

export default function BudgetPage() {
  const { id } = useParams<{ id: string }>();
  const tripId = Number(id);
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { symbol } = useCurrency();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [showBudgetItems, setShowBudgetItems] = useState(false);

  const queryOptions = { staleTime: 0, refetchOnMount: true as const, refetchOnWindowFocus: true };

  const { data: trip } = useGetTrip(tripId, {
    query: { enabled: !!tripId, queryKey: getGetTripQueryKey(tripId), ...queryOptions },
  });
  const { data: budget } = useGetTripBudget(tripId, {
    query: { enabled: !!tripId, queryKey: getGetTripBudgetQueryKey(tripId), ...queryOptions },
  });
  const { data: budgetItems = [] } = useListBudgetItems(tripId, {
    query: { enabled: !!tripId, queryKey: getListBudgetItemsQueryKey(tripId), ...queryOptions },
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

  async function handleDeleteBudgetItem(itemId: number) {
    await deleteMutation.mutateAsync({ tripId, itemId });
    queryClient.invalidateQueries({ queryKey: getGetTripBudgetQueryKey(tripId) });
    queryClient.invalidateQueries({ queryKey: getListBudgetItemsQueryKey(tripId) });
    toast({ title: "Đã xóa khoản chi" });
  }

  const allItineraryItems = useMemo(() => {
    if (!trip?.days) return [];
    return trip.days.flatMap((day) =>
      day.items.map((item) => ({ ...item, dayNumber: day.dayNumber, date: day.date }))
    );
  }, [trip]);

  const itineraryCost = useMemo(
    () => allItineraryItems.reduce((sum, item) => sum + getItemCost(item), 0),
    [allItineraryItems]
  );
  const actualCost = budget?.totalBudget ?? 0;
  const grandTotal = itineraryCost + actualCost;
  const totalPlaces = allItineraryItems.length;
  const avgPerDay = trip?.totalDays ? grandTotal / trip.totalDays : 0;
  const totalDurationMins = allItineraryItems.reduce((sum, item) => sum + getItemDuration(item), 0);

  const placesWithCost = useMemo(
    () => allItineraryItems.filter((item) => getItemCost(item) > 0),
    [allItineraryItems]
  );

  const perDayData = useMemo(() => {
    if (!trip?.days) return [];
    const budgetDailyMap: Record<number, number> = {};
    (budget?.dailyTotals ?? []).forEach(({ dayNumber, total }) => {
      budgetDailyMap[dayNumber] = total;
    });
    return trip.days.map((day) => {
      const itineraryCostDay = day.items.reduce((sum, item) => sum + getItemCost(item), 0);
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
  const peakDay = perDayData.reduce((best, d) => (d.total > best.total ? d : best), perDayData[0] ?? { total: 0, dayNumber: 0 });

  const perTagData = useMemo(() => {
    const tagMap = new Map<number, { id: number; name: string; color: string; total: number; count: number }>();
    let noTagTotal = 0;
    let noTagCount = 0;
    for (const item of allItineraryItems) {
      const cost = getItemCost(item);
      const tags = (item.place as SavedPlace & { tags?: { id: number; name: string; color: string }[] })?.tags ?? [];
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
    const result = Array.from(tagMap.values()).sort((a, b) => b.total - a.total);
    if (noTagTotal > 0 || noTagCount > 0) {
      result.push({ id: -1, name: "Chưa có nhãn", color: "#94a3b8", total: noTagTotal, count: noTagCount });
    }
    return result;
  }, [allItineraryItems]);

  const maxTagCost = Math.max(...perTagData.map((t) => t.total), 1);

  const placesByDay = useMemo(() => {
    if (!trip?.days) return [];
    return trip.days
      .map((day) => ({
        ...day,
        items: day.items.filter((item) => getItemCost(item) > 0),
      }))
      .filter((day) => day.items.length > 0);
  }, [trip]);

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
                {trip?.name ?? "Chuyến đi"} — Tổng quan chi phí
              </h1>
              {trip && (
                <p className="text-muted-foreground text-sm mt-0.5">
                  {format(parseISO(trip.startDate), "dd/MM/yyyy")} — {format(parseISO(trip.endDate), "dd/MM/yyyy")} · {trip.totalDays} ngày
                </p>
              )}
            </div>
            <Button onClick={() => { setShowForm(true); setShowBudgetItems(true); }} data-testid="button-add-budget-item">
              <Plus className="w-4 h-4 mr-2" />
              Thêm khoản chi
            </Button>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {/* Total estimated */}
          <div className="bg-primary text-primary-foreground rounded-xl p-4 col-span-2 sm:col-span-1">
            <p className="text-primary-foreground/70 text-xs font-medium mb-1">Tổng dự kiến</p>
            <p className="text-2xl font-bold">{fmtCost(grandTotal, symbol)}</p>
            <p className="text-primary-foreground/60 text-xs mt-1">
              lịch trình {fmtCost(itineraryCost, symbol)} + thực tế {fmtCost(actualCost, symbol)}
            </p>
          </div>

          {/* Places count */}
          <div className="bg-card border border-border rounded-xl p-4">
            <div className="flex items-center gap-1.5 mb-1">
              <MapPin className="w-3.5 h-3.5 text-primary" />
              <p className="text-muted-foreground text-xs font-medium">Địa điểm</p>
            </div>
            <p className="text-2xl font-bold text-foreground">{totalPlaces}</p>
            <p className="text-muted-foreground text-xs mt-1">trong lịch trình</p>
          </div>

          {/* Avg per day */}
          <div className="bg-card border border-border rounded-xl p-4">
            <div className="flex items-center gap-1.5 mb-1">
              <Calendar className="w-3.5 h-3.5 text-primary" />
              <p className="text-muted-foreground text-xs font-medium">TB/ngày</p>
            </div>
            <p className="text-2xl font-bold text-foreground">{fmtCost(avgPerDay, symbol)}</p>
            <p className="text-muted-foreground text-xs mt-1">bình quân mỗi ngày</p>
          </div>

          {/* Peak day OR duration */}
          {totalDurationMins > 0 ? (
            <div className="bg-card border border-border rounded-xl p-4">
              <div className="flex items-center gap-1.5 mb-1">
                <Clock className="w-3.5 h-3.5 text-primary" />
                <p className="text-muted-foreground text-xs font-medium">Thời gian</p>
              </div>
              <p className="text-2xl font-bold text-foreground">
                {totalDurationMins >= 60 ? `${Math.round(totalDurationMins / 60)}h` : `${totalDurationMins}m`}
              </p>
              <p className="text-muted-foreground text-xs mt-1">tổng ước tính</p>
            </div>
          ) : (
            <div className="bg-card border border-border rounded-xl p-4">
              <div className="flex items-center gap-1.5 mb-1">
                <TrendingUp className="w-3.5 h-3.5 text-primary" />
                <p className="text-muted-foreground text-xs font-medium">Ngày tốn nhất</p>
              </div>
              <p className="text-xl font-bold text-foreground">
                {peakDay?.total > 0 ? fmtCost(peakDay.total, symbol) : "—"}
              </p>
              <p className="text-muted-foreground text-xs mt-1">
                {peakDay?.total > 0 ? `Ngày ${peakDay.dayNumber}` : "chưa có dữ liệu"}
              </p>
            </div>
          )}
        </div>

        {/* Per-day breakdown */}
        {perDayData.length > 0 && (
          <div className="bg-card border border-border rounded-xl p-5">
            <div className="flex items-center gap-2 mb-4">
              <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center">
                <Calendar className="w-4 h-4 text-primary" />
              </div>
              <h2 className="text-sm font-semibold text-foreground">Chi phí theo từng ngày</h2>
            </div>
            <div className="space-y-4">
              {perDayData.map((day) => (
                <div key={day.dayNumber}>
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-foreground">Ngày {day.dayNumber}</span>
                      <span className="text-xs text-muted-foreground">{format(parseISO(day.date), "dd/MM")}</span>
                      {day.placesCount > 0 && (
                        <span className="text-xs text-muted-foreground bg-muted px-1.5 py-0.5 rounded-full">
                          {day.placesCount} địa điểm
                        </span>
                      )}
                    </div>
                    <span className="text-sm font-semibold text-foreground">{fmtCost(day.total, symbol)}</span>
                  </div>
                  <div className="w-full h-3 bg-muted rounded-full overflow-hidden flex">
                    {day.itineraryCost > 0 && (
                      <div
                        className="h-full bg-primary/60 transition-all duration-500"
                        style={{ width: `${(day.itineraryCost / maxDayCost) * 100}%` }}
                        title={`Lịch trình: ${fmtCost(day.itineraryCost, symbol)}`}
                      />
                    )}
                    {day.budgetCost > 0 && (
                      <div
                        className="h-full bg-primary transition-all duration-500"
                        style={{ width: `${(day.budgetCost / maxDayCost) * 100}%` }}
                        title={`Thực tế: ${fmtCost(day.budgetCost, symbol)}`}
                      />
                    )}
                  </div>
                  {(day.itineraryCost > 0 || day.budgetCost > 0) && (
                    <div className="flex gap-3 mt-1.5">
                      {day.itineraryCost > 0 && (
                        <span className="flex items-center gap-1 text-xs text-muted-foreground">
                          <span className="w-2 h-2 rounded-full bg-primary/60 inline-block" />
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
            <div className="flex items-center gap-2 mb-4">
              <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center">
                <Tag className="w-4 h-4 text-primary" />
              </div>
              <h2 className="text-sm font-semibold text-foreground">Chi phí theo nhãn</h2>
              <span className="text-xs text-muted-foreground bg-muted px-1.5 py-0.5 rounded-full">{perTagData.length}</span>
            </div>
            <div className="space-y-3">
              {perTagData.map((tag) => (
                <div key={tag.id}>
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: tag.color }} />
                      <span className="text-sm text-foreground font-medium truncate">{tag.name}</span>
                      <span className="text-xs text-muted-foreground shrink-0">{tag.count} địa điểm</span>
                    </div>
                    <span className="text-sm font-semibold text-foreground shrink-0 ml-3">{fmtCost(tag.total, symbol)}</span>
                  </div>
                  <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${(tag.total / maxTagCost) * 100}%`, backgroundColor: tag.color, opacity: 0.8 }}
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

        {/* Places with prices - grouped by day */}
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <div className="flex items-center gap-2 p-5 border-b border-border">
            <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center">
              <MapPin className="w-4 h-4 text-primary" />
            </div>
            <h2 className="text-sm font-semibold text-foreground">Địa điểm có chi phí</h2>
            <span className="text-xs text-muted-foreground bg-muted px-1.5 py-0.5 rounded-full">{placesWithCost.length}</span>
            {placesWithCost.length > 0 && (
              <span className="ml-auto text-sm font-semibold text-primary">{fmtCost(itineraryCost, symbol)}</span>
            )}
          </div>

          {placesByDay.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <MapPin className="w-8 h-8 text-muted-foreground/30 mb-2" />
              <p className="text-sm font-medium text-foreground">Chưa có địa điểm nào có chi phí</p>
              <p className="text-xs text-muted-foreground mt-1">
                Vào lịch trình và nhập chi phí cho từng địa điểm
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {placesByDay.map((day) => (
                <div key={day.dayNumber}>
                  <div className="flex items-center justify-between px-5 py-2.5 bg-muted/40">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-foreground">Ngày {day.dayNumber}</span>
                      <span className="text-xs text-muted-foreground">{format(parseISO(day.date), "dd/MM")}</span>
                    </div>
                    <span className="text-xs font-semibold text-foreground">
                      {fmtCost(day.items.reduce((s, i) => s + getItemCost(i), 0), symbol)}
                    </span>
                  </div>
                  {day.items.map((item) => {
                    const place = item.place as SavedPlace & { tags?: { id: number; name: string; color: string }[] };
                    const cost = getItemCost(item);
                    return (
                      <div key={item.id} className="flex items-center justify-between px-5 py-3 hover:bg-muted/20 transition-colors">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center text-xs font-semibold text-primary shrink-0">
                            {item.position}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-foreground truncate">
                              {item.customName ?? place?.name ?? "Địa điểm"}
                            </p>
                            {place?.tags && place.tags.length > 0 && (
                              <div className="flex gap-1 mt-0.5 flex-wrap">
                                {place.tags.map((tag) => (
                                  <span
                                    key={tag.id}
                                    className="text-[10px] px-1.5 py-0.5 rounded-full font-medium text-white"
                                    style={{ backgroundColor: tag.color }}
                                  >
                                    {tag.name}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                        <span className="text-sm font-semibold text-foreground shrink-0 ml-3">{fmtCost(cost, symbol)}</span>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Extra budget items (collapsible) */}
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <button
            className="w-full flex items-center justify-between p-5 hover:bg-muted/30 transition-colors"
            onClick={() => setShowBudgetItems(!showBudgetItems)}
          >
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center">
                <DollarSign className="w-4 h-4 text-primary" />
              </div>
              <span className="text-sm font-semibold text-foreground">
                Khoản chi bổ sung ({budgetItems.length})
              </span>
              {budgetItems.length > 0 && (
                <span className="text-xs text-muted-foreground bg-muted px-1.5 py-0.5 rounded-full">
                  {fmtCost(actualCost, symbol)}
                </span>
              )}
            </div>
            {showBudgetItems ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
          </button>

          {showBudgetItems && (
            <div className="border-t border-border">
              {/* Form */}
              {showForm ? (
                <div className="p-5 border-b border-border">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-sm font-semibold">Thêm khoản chi</span>
                    <button onClick={() => setShowForm(false)} className="text-muted-foreground hover:text-foreground p-1">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3">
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
                          <FormControl><Input placeholder="Vé máy bay, khách sạn..." {...field} data-testid="input-budget-description" /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <FormField control={form.control} name="dayNumber" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Ngày (tuỳ chọn)</FormLabel>
                          <FormControl>
                            <Input type="number" min={1} max={trip?.totalDays}
                              placeholder={`1–${trip?.totalDays ?? "?"}, để trống nếu áp dụng cả chuyến`}
                              {...field} data-testid="input-budget-day" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <div className="flex gap-3 pt-1">
                        <Button type="button" variant="outline" size="sm" className="flex-1" onClick={() => setShowForm(false)}>Huỷ</Button>
                        <Button type="submit" size="sm" className="flex-1" disabled={createMutation.isPending} data-testid="button-submit-budget-item">
                          {createMutation.isPending ? "Đang thêm..." : "Thêm"}
                        </Button>
                      </div>
                    </form>
                  </Form>
                </div>
              ) : (
                <div className="px-5 py-3 border-b border-border">
                  <button
                    className="flex items-center gap-2 text-sm text-primary hover:text-primary/80 font-medium transition-colors"
                    onClick={() => setShowForm(true)}
                  >
                    <Plus className="w-4 h-4" />
                    Thêm khoản chi mới
                  </button>
                </div>
              )}

              {/* Items list */}
              {budgetItems.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <DollarSign className="w-7 h-7 text-muted-foreground/30 mb-2" />
                  <p className="text-sm text-muted-foreground">Chưa có khoản chi bổ sung</p>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {budgetItems.map((item) => (
                    <div key={item.id} className="flex items-center justify-between px-5 py-3 hover:bg-muted/20 transition-colors" data-testid={`budget-item-${item.id}`}>
                      <div className="flex items-center gap-3 min-w-0">
                        <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium shrink-0 ${categoryColors[item.category as BudgetCategory] ?? "bg-muted text-muted-foreground"}`}>
                          {categoryLabels[item.category as BudgetCategory] ?? item.category}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">{item.description}</p>
                          {item.dayNumber && <p className="text-xs text-muted-foreground">Ngày {item.dayNumber}</p>}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-sm font-semibold text-foreground">{fmtCost(item.amount, symbol)}</span>
                        <button
                          className="p-1.5 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
                          onClick={() => handleDeleteBudgetItem(item.id)}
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
          )}
        </div>

      </div>
    </div>
  );
}
