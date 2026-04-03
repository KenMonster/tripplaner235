import { useState } from "react";
import { useLocation } from "wouter";
import { Plus, Briefcase, Calendar, Trash2, ChevronRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useListTrips, useCreateTrip, useDeleteTrip, getListTripsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { format, differenceInDays, parseISO } from "date-fns";

const tripSchema = z.object({
  name: z.string().min(1, "Trip name is required"),
  startDate: z.string().min(1, "Start date is required"),
  endDate: z.string().min(1, "End date is required"),
  description: z.string().optional(),
}).refine((d) => new Date(d.endDate) >= new Date(d.startDate), {
  message: "End date must be after start date",
  path: ["endDate"],
});

type TripFormData = z.infer<typeof tripSchema>;

export default function TripsPage() {
  const [showForm, setShowForm] = useState(false);
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: trips = [], isLoading } = useListTrips();
  const createMutation = useCreateTrip();
  const deleteMutation = useDeleteTrip();

  const form = useForm<TripFormData>({
    resolver: zodResolver(tripSchema),
    defaultValues: { name: "", startDate: "", endDate: "", description: "" },
  });

  async function onSubmit(data: TripFormData) {
    await createMutation.mutateAsync({
      data: {
        name: data.name,
        startDate: data.startDate,
        endDate: data.endDate,
        description: data.description || null,
      },
    });
    queryClient.invalidateQueries({ queryKey: getListTripsQueryKey() });
    toast({ title: "Trip created!" });
    setShowForm(false);
    form.reset();
  }

  async function handleDelete(id: number, e: React.MouseEvent) {
    e.stopPropagation();
    await deleteMutation.mutateAsync({ id });
    queryClient.invalidateQueries({ queryKey: getListTripsQueryKey() });
    toast({ title: "Trip deleted" });
  }

  function getDayCount(startDate: string, endDate: string) {
    try {
      return differenceInDays(parseISO(endDate), parseISO(startDate)) + 1;
    } catch {
      return 0;
    }
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-foreground">My Trips</h1>
          <p className="text-muted-foreground text-sm mt-1">Plan and organize your travels</p>
        </div>
        <Button onClick={() => setShowForm(true)} data-testid="button-new-trip">
          <Plus className="w-4 h-4 mr-2" />
          New Trip
        </Button>
      </div>

      {/* Create trip form */}
      {showForm && (
        <div className="bg-card border border-border rounded-xl shadow-sm mb-6 overflow-hidden">
          <div className="flex items-center justify-between p-5 border-b border-border">
            <h2 className="text-base font-semibold text-foreground">Create Trip</h2>
            <button onClick={() => setShowForm(false)} className="text-muted-foreground hover:text-foreground p-1">
              <X className="w-4 h-4" />
            </button>
          </div>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="p-5 space-y-4">
              <FormField control={form.control} name="name" render={({ field }) => (
                <FormItem>
                  <FormLabel>Trip Name</FormLabel>
                  <FormControl><Input placeholder="Summer in Europe" {...field} data-testid="input-trip-name" /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <div className="grid grid-cols-2 gap-3">
                <FormField control={form.control} name="startDate" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Start Date</FormLabel>
                    <FormControl><Input type="date" {...field} data-testid="input-trip-start" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="endDate" render={({ field }) => (
                  <FormItem>
                    <FormLabel>End Date</FormLabel>
                    <FormControl><Input type="date" {...field} data-testid="input-trip-end" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>
              <FormField control={form.control} name="description" render={({ field }) => (
                <FormItem>
                  <FormLabel>Description (optional)</FormLabel>
                  <FormControl><Input placeholder="Tell us about your trip..." {...field} data-testid="input-trip-description" /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <div className="flex gap-3 pt-2">
                <Button type="button" variant="outline" className="flex-1" onClick={() => setShowForm(false)}>Cancel</Button>
                <Button type="submit" className="flex-1" disabled={createMutation.isPending} data-testid="button-submit-trip">
                  {createMutation.isPending ? "Creating..." : "Create Trip"}
                </Button>
              </div>
            </form>
          </Form>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-3">
          {[1,2,3].map(i => <div key={i} className="h-24 rounded-xl bg-muted animate-pulse" />)}
        </div>
      ) : trips.length === 0 && !showForm ? (
        <div className="text-center py-20">
          <Briefcase className="w-12 h-12 text-muted-foreground/40 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-foreground mb-2">No trips yet</h3>
          <p className="text-muted-foreground text-sm mb-6">Create your first trip to start planning your adventure</p>
          <Button onClick={() => setShowForm(true)} data-testid="button-create-first-trip">
            <Plus className="w-4 h-4 mr-2" />
            Create your first trip
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {trips.map((trip) => {
            const days = getDayCount(trip.startDate, trip.endDate);
            return (
              <div
                key={trip.id}
                className="group bg-card border border-border rounded-xl p-4 hover:shadow-md transition-all cursor-pointer flex items-center justify-between"
                onClick={() => setLocation(`/trips/${trip.id}`)}
                data-testid={`trip-card-${trip.id}`}
              >
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                    <Briefcase className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-foreground">{trip.name}</h3>
                    {trip.description && (
                      <p className="text-sm text-muted-foreground mt-0.5 line-clamp-1">{trip.description}</p>
                    )}
                    <div className="flex items-center gap-3 mt-1.5">
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Calendar className="w-3.5 h-3.5" />
                        {format(parseISO(trip.startDate), "MMM d")} — {format(parseISO(trip.endDate), "MMM d, yyyy")}
                      </span>
                      <span className="text-xs font-medium text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                        {days} {days === 1 ? "day" : "days"}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    className="p-2 rounded-lg opacity-0 group-hover:opacity-100 hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-all"
                    onClick={(e) => handleDelete(trip.id, e)}
                    data-testid={`button-delete-trip-${trip.id}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <ChevronRight className="w-5 h-5 text-muted-foreground" />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
