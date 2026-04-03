import React, { useState, useRef, useCallback, useEffect } from "react";
import mapboxgl from "mapbox-gl";
import { useParams, useLocation } from "wouter";
import { ArrowLeft, Plus, Trash2, GripVertical, DollarSign, Clock, MapPin, MousePointerClick, Tag as TagIcon, PanelLeftClose, PanelLeftOpen, Share2, Link2, ChevronLeft, ChevronRight, Search, X, Loader2 } from "lucide-react";
import { fmtCost } from "@/lib/utils";
import { getTagIcon } from "@/lib/tag-icons";
import { Button } from "@/components/ui/button";
import MapView from "@/components/MapView";
import ShareModal from "@/components/ShareModal";
import {
  useGetTrip,
  useListSavedPlaces,
  useCreateItineraryItem,
  useDeleteItineraryItem,
  useReorderItineraryItems,
  useCreateSavedPlace,
  getGetTripQueryKey,
  getListSavedPlacesQueryKey,
  useListTags,
  useSetPlaceTags,
  useUpdateSavedPlace,
  getListTagsQueryKey,
} from "@workspace/api-client-react";
import type { ItineraryItem, SavedPlace, Tag } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { format, parseISO } from "date-fns";
import { useCurrency } from "@/context/CurrencyContext";


interface GeocodingFeature {
  id: string;
  place_name: string;
  text: string;
  center: [number, number];
}

type RouteMode = "driving" | "walking" | "cycling" | "transit";

export default function TripDetailPage() {
  const { id } = useParams<{ id: string }>();
  const tripId = Number(id);
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [activeDay, setActiveDay] = useState(1);
  const [routeMode, setRouteMode] = useState<RouteMode>("driving");
  const [showAddPlace, setShowAddPlace] = useState(false);
  const [draggedItem, setDraggedItem] = useState<number | null>(null);
  const [dragOverItem, setDragOverItem] = useState<number | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<number | null>(null);
  const [clickPinCoords, setClickPinCoords] = useState<{ lng: number; lat: number } | null>(null);
  const [previewFeature, setPreviewFeature] = useState<GeocodingFeature | null>(null);
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [formName, setFormName] = useState("");
  const [formCost, setFormCost] = useState("");
  const [formTagIds, setFormTagIds] = useState<number[]>([]);
  const [filterTagIds, setFilterTagIds] = useState<Set<number>>(new Set());
  const [editingPlace, setEditingPlace] = useState<SavedPlace | null>(null);
  const [editFormTagIds, setEditFormTagIds] = useState<number[]>([]);
  const [editFormCost, setEditFormCost] = useState("");
  const [isReverseGeocoding, setIsReverseGeocoding] = useState(false);
  const [isQuickAdding, setIsQuickAdding] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showImportInput, setShowImportInput] = useState(false);
  const [importUrl, setImportUrl] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [searchResults, setSearchResults] = useState<GeocodingFeature[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const { symbol } = useCurrency();
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const itemRefsMap = useRef<Map<number, HTMLDivElement>>(new Map());
  const hasAutoFlownRef = useRef(false);
  const dayScrollRef = useRef<HTMLDivElement>(null);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleItemClick = useCallback((item: ItineraryItem) => {
    if (!item.place?.longitude || !item.place?.latitude) return;
    setSelectedItemId(item.id);
    mapRef.current?.flyTo({
      center: [item.place.longitude, item.place.latitude],
      zoom: 15,
      duration: 900,
    });
    const place = item.place as SavedPlace;
    setEditingPlace(place);
    setEditFormTagIds(place.tags?.map((t) => t.id) ?? []);
    setEditFormCost(place.estimatedCost != null ? String(place.estimatedCost) : "");
    // Dismiss any active map-click preview
    setClickPinCoords(null);
    setPreviewFeature(null);
    setShowSaveForm(false);
  }, []);

  const handleMarkerClick = useCallback((item: ItineraryItem) => {
    setSelectedItemId(item.id);
    // Scroll into view in sidebar (if visible)
    const el = itemRefsMap.current.get(item.id);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    // Open edit card
    const place = item.place as SavedPlace;
    if (place) {
      setEditingPlace(place);
      setEditFormTagIds(place.tags?.map((t) => t.id) ?? []);
      setEditFormCost(place.estimatedCost != null ? String(place.estimatedCost) : "");
      setClickPinCoords(null);
      setPreviewFeature(null);
      setShowSaveForm(false);
    }
  }, []);

  const handleMapClick = useCallback(async ({ lng, lat }: { lng: number; lat: number }) => {
    setClickPinCoords({ lng, lat });
    setPreviewFeature(null);
    setIsReverseGeocoding(true);
    setEditingPlace(null);
    setEditFormTagIds([]);
    setEditFormCost("");
    try {
      const token = import.meta.env.VITE_MAPBOX_TOKEN;
      const res = await fetch(
        `https://api.mapbox.com/geocoding/v5/mapbox.places/${lng},${lat}.json?access_token=${token}&limit=1`
      );
      const data = await res.json();
      const feature = data.features?.[0];
      setPreviewFeature(feature ?? {
        id: `pin-${lng}-${lat}`,
        place_name: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        text: "Vị trí đã chọn",
        center: [lng, lat] as [number, number],
      });
    } catch {
      toast({ title: "Không thể tải thông tin địa điểm", variant: "destructive" });
      setClickPinCoords(null);
    } finally {
      setIsReverseGeocoding(false);
    }
  }, [toast]);

  const dismissPin = useCallback(() => {
    setClickPinCoords(null);
    setPreviewFeature(null);
    setShowSaveForm(false);
    setFormName("");
    setFormCost("");
    setFormTagIds([]);
  }, []);

  const { data: trip, isLoading } = useGetTrip(tripId, {
    query: { enabled: !!tripId, queryKey: getGetTripQueryKey(tripId) },
  });
  const { data: savedPlaces = [] } = useListSavedPlaces();
  const createItemMutation = useCreateItineraryItem();
  const deleteItemMutation = useDeleteItineraryItem();
  const reorderMutation = useReorderItineraryItems();
  const createPlaceMutation = useCreateSavedPlace();
  const { data: allTags = [] } = useListTags();
  const setPlaceTagsMutation = useSetPlaceTags();
  const updatePlaceMutation = useUpdateSavedPlace();

  const handleMapDoubleClick = useCallback(async ({ lng, lat }: { lng: number; lat: number }) => {
    if (isQuickAdding) return;
    setIsQuickAdding(true);
    setClickPinCoords(null);
    setPreviewFeature(null);
    try {
      const token = import.meta.env.VITE_MAPBOX_TOKEN;
      const res = await fetch(
        `https://api.mapbox.com/geocoding/v5/mapbox.places/${lng},${lat}.json?access_token=${token}&limit=1`
      );
      const data = await res.json();
      const feature = data.features?.[0];
      const name: string = feature?.text ?? `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
      const address: string = feature?.place_name ?? `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
      const place = await createPlaceMutation.mutateAsync({
        data: { name, address, latitude: lat, longitude: lng, estimatedCost: null, note: null, estimatedDuration: null, priority: null, openingHours: null },
      });
      if (place?.id) {
        await createItemMutation.mutateAsync({ tripId, dayNumber: activeDay, data: { savedPlaceId: place.id } });
        queryClient.invalidateQueries({ queryKey: getGetTripQueryKey(tripId) });
        queryClient.invalidateQueries({ queryKey: getListSavedPlacesQueryKey() });
        toast({ title: `Đã thêm "${name}" vào Day ${activeDay}` });
      }
    } catch {
      toast({ title: "Không thể thêm địa điểm", variant: "destructive" });
    } finally {
      setIsQuickAdding(false);
    }
  }, [isQuickAdding, createPlaceMutation, createItemMutation, tripId, activeDay, queryClient, toast]);

  const handleMarkerDoubleClick = useCallback(async (item: ItineraryItem) => {
    try {
      await deleteItemMutation.mutateAsync({ tripId, itemId: item.id });
      queryClient.invalidateQueries({ queryKey: getGetTripQueryKey(tripId) });
      if (selectedItemId === item.id) setSelectedItemId(null);
      toast({ title: `Đã xóa "${item.place?.name ?? "địa điểm"}" khỏi lịch trình` });
    } catch {
      toast({ title: "Không thể xóa địa điểm", variant: "destructive" });
    }
  }, [deleteItemMutation, tripId, queryClient, selectedItemId, toast]);

  const handleSaveFromMap = useCallback(async () => {
    if (!previewFeature) return;
    try {
      const place = await createPlaceMutation.mutateAsync({
        data: {
          name: formName || previewFeature.text,
          address: previewFeature.place_name,
          latitude: previewFeature.center[1],
          longitude: previewFeature.center[0],
          estimatedCost: formCost !== "" ? Number(formCost) : null,
          note: null,
          estimatedDuration: null,
          priority: null,
          openingHours: null,
        },
      });
      if (place?.id) {
        if (formTagIds.length > 0) {
          await setPlaceTagsMutation.mutateAsync({ placeId: place.id, tagIds: formTagIds });
        }
        await createItemMutation.mutateAsync({
          tripId,
          dayNumber: activeDay,
          data: { savedPlaceId: place.id },
        });
        queryClient.invalidateQueries({ queryKey: getGetTripQueryKey(tripId) });
        queryClient.invalidateQueries({ queryKey: getListSavedPlacesQueryKey() });
      }
      dismissPin();
      toast({ title: "Đã lưu và thêm vào lịch trình!", description: `Thêm vào Day ${activeDay} thành công.` });
    } catch {
      toast({ title: "Lỗi khi lưu địa điểm", variant: "destructive" });
    }
  }, [previewFeature, formName, formCost, formTagIds, createPlaceMutation, setPlaceTagsMutation, createItemMutation, tripId, activeDay, queryClient, dismissPin, toast]);

  const dismissEdit = useCallback(() => {
    setEditingPlace(null);
    setEditFormTagIds([]);
    setEditFormCost("");
  }, []);

  const handleSaveEdit = useCallback(async () => {
    if (!editingPlace) return;
    try {
      await updatePlaceMutation.mutateAsync({
        id: editingPlace.id,
        data: { estimatedCost: editFormCost !== "" ? Number(editFormCost) : null },
      });
      await setPlaceTagsMutation.mutateAsync({ placeId: editingPlace.id, tagIds: editFormTagIds });
      queryClient.invalidateQueries({ queryKey: getGetTripQueryKey(tripId) });
      queryClient.invalidateQueries({ queryKey: getListSavedPlacesQueryKey() });
      dismissEdit();
      toast({ title: "Đã cập nhật địa điểm!" });
    } catch {
      toast({ title: "Lỗi khi cập nhật", variant: "destructive" });
    }
  }, [editingPlace, editFormCost, editFormTagIds, updatePlaceMutation, setPlaceTagsMutation, queryClient, tripId, dismissEdit, toast]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const timer = setTimeout(() => { map.resize(); }, 310);
    return () => clearTimeout(timer);
  }, [sidebarOpen]);

  useEffect(() => {
    if (!mapReady || !trip || hasAutoFlownRef.current) return;
    const map = mapRef.current;
    if (!map) return;
    const allItems = (trip.days ?? []).flatMap((d) => d.items ?? []);
    const coords = allItems
      .filter((i) => i.place?.latitude && i.place?.longitude)
      .map((i) => [i.place!.longitude!, i.place!.latitude!] as [number, number]);
    if (coords.length === 0) return;
    hasAutoFlownRef.current = true;
    if (coords.length === 1) {
      map.flyTo({ center: coords[0], zoom: 13, duration: 1200 });
    } else {
      const bounds = coords.reduce(
        (b, c) => b.extend(c),
        new mapboxgl.LngLatBounds(coords[0], coords[0])
      );
      map.fitBounds(bounds, { padding: 80, maxZoom: 14, duration: 1200 });
    }
  }, [mapReady, trip]);

  async function handleImportGoogleMaps(e: React.FormEvent) {
    e.preventDefault();
    const url = importUrl.trim();
    if (!url) return;
    setIsImporting(true);
    try {
      const base = import.meta.env.BASE_URL.replace(/\/$/, "");
      const res = await fetch(`${base}/api/resolve-maps-link`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: data.error ?? "Không thể xử lý link", variant: "destructive" });
        return;
      }
      const { lat, lng, name } = data as { lat: number; lng: number; name: string | null };
      setEditingPlace(null);
      setShowSaveForm(false);
      setClickPinCoords({ lng, lat });
      setPreviewFeature({
        id: `gmaps-${lng}-${lat}`,
        text: name ?? "Địa điểm Google Maps",
        place_name: name ? `${name} (Google Maps)` : `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        center: [lng, lat] as [number, number],
      } as GeocodingFeature);
      setIsReverseGeocoding(false);
      mapRef.current?.flyTo({ center: [lng, lat], zoom: 15, duration: 1000 });
      setImportUrl("");
      setShowImportInput(false);
    } catch {
      toast({ title: "Lỗi kết nối, vui lòng thử lại", variant: "destructive" });
    } finally {
      setIsImporting(false);
    }
  }

  function handleUnifiedSearchInput(value: string) {
    setSearchInput(value);
    setShowSearchResults(false);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    if (!value.trim()) { setSearchResults([]); setIsSearching(false); return; }
    if (/^https?:\/\//i.test(value.trim())) { setIsSearching(false); return; }
    setIsSearching(true);
    searchTimerRef.current = setTimeout(async () => {
      try {
        const token = import.meta.env.VITE_MAPBOX_TOKEN;
        const res = await fetch(
          `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(value.trim())}.json?access_token=${token}&limit=5`
        );
        const data = await res.json();
        setSearchResults(data.features ?? []);
        setShowSearchResults(true);
      } catch { setSearchResults([]); }
      finally { setIsSearching(false); }
    }, 400);
  }

  function handleSearchResultClick(feature: GeocodingFeature) {
    setShowSearchResults(false);
    setSearchInput("");
    setSearchResults([]);
    const [lng, lat] = feature.center;
    setClickPinCoords({ lng, lat });
    setPreviewFeature(feature);
    setEditingPlace(null);
    setEditFormTagIds([]);
    setEditFormCost("");
    setShowSaveForm(false);
    mapRef.current?.flyTo({ center: [lng, lat], zoom: 15, duration: 900 });
  }

  async function handleImportFromSearchInput() {
    const url = searchInput.trim();
    if (!url) return;
    setIsImporting(true);
    try {
      const base = import.meta.env.BASE_URL.replace(/\/$/, "");
      const res = await fetch(`${base}/api/resolve-maps-link`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = await res.json();
      if (!res.ok) { toast({ title: data.error ?? "Không thể xử lý link", variant: "destructive" }); return; }
      const { lat, lng, name } = data as { lat: number; lng: number; name: string | null };
      setEditingPlace(null);
      setShowSaveForm(false);
      setClickPinCoords({ lng, lat });
      setPreviewFeature({
        id: `gmaps-${lng}-${lat}`,
        text: name ?? "Địa điểm Google Maps",
        place_name: name ? `${name} (Google Maps)` : `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        center: [lng, lat] as [number, number],
      } as GeocodingFeature);
      setIsReverseGeocoding(false);
      mapRef.current?.flyTo({ center: [lng, lat], zoom: 15, duration: 1000 });
      setSearchInput("");
      setShowSearchResults(false);
    } catch {
      toast({ title: "Lỗi kết nối, vui lòng thử lại", variant: "destructive" });
    } finally {
      setIsImporting(false);
    }
  }

  const currentDay = trip?.days?.find((d) => d.dayNumber === activeDay);
  const allCurrentItems: ItineraryItem[] = currentDay?.items ?? [];
  const currentItems: ItineraryItem[] = filterTagIds.size === 0
    ? allCurrentItems
    : allCurrentItems.filter((item) => {
        const placeTags = item.place?.tags ?? [];
        return placeTags.some((t) => filterTagIds.has(t.id));
      });

  const totalDuration = allCurrentItems.reduce((sum, item) => sum + (item.estimatedDuration ?? item.place?.estimatedDuration ?? 0), 0);
  const totalCost = allCurrentItems.reduce((sum, item) => sum + (item.estimatedCost ?? item.place?.estimatedCost ?? 0), 0);

  function toggleFilterTag(tagId: number) {
    setFilterTagIds((prev) => {
      const next = new Set(prev);
      if (next.has(tagId)) next.delete(tagId); else next.add(tagId);
      return next;
    });
  }

  async function handleAddPlace(place: SavedPlace) {
    await createItemMutation.mutateAsync({
      tripId,
      dayNumber: activeDay,
      data: { savedPlaceId: place.id },
    });
    queryClient.invalidateQueries({ queryKey: getGetTripQueryKey(tripId) });
    setShowAddPlace(false);
    toast({ title: `${place.name} added to Day ${activeDay}` });
  }

  async function handleRemoveItem(itemId: number) {
    await deleteItemMutation.mutateAsync({ tripId, itemId });
    queryClient.invalidateQueries({ queryKey: getGetTripQueryKey(tripId) });
  }

  function handleDragStart(itemId: number) {
    setDraggedItem(itemId);
  }

  function handleDragOver(e: React.DragEvent, itemId: number) {
    e.preventDefault();
    setDragOverItem(itemId);
  }

  async function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    if (draggedItem == null || dragOverItem == null || draggedItem === dragOverItem) {
      setDraggedItem(null);
      setDragOverItem(null);
      return;
    }
    const ids = currentItems.map((i) => i.id);
    const fromIdx = ids.indexOf(draggedItem);
    const toIdx = ids.indexOf(dragOverItem);
    const newIds = [...ids];
    newIds.splice(fromIdx, 1);
    newIds.splice(toIdx, 0, draggedItem);

    setDraggedItem(null);
    setDragOverItem(null);

    await reorderMutation.mutateAsync({ tripId, dayNumber: activeDay, data: { itemIds: newIds } });
    queryClient.invalidateQueries({ queryKey: getGetTripQueryKey(tripId) });
  }

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">Loading trip...</p>
        </div>
      </div>
    );
  }

  if (!trip) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center">
          <p className="text-muted-foreground">Trip not found</p>
          <Button variant="outline" className="mt-4" onClick={() => setLocation("/trips")}>
            Back to Trips
          </Button>
        </div>
      </div>
    );
  }

  const days = trip.days ?? [];
  const addedPlaceIds = new Set(currentItems.map((i) => i.savedPlaceId).filter(Boolean));

  return (
    <div className="flex h-full w-full overflow-hidden">
      {/* Left panel */}
      <div className={`flex flex-col bg-sidebar border-r border-sidebar-border shadow-sm z-10 overflow-hidden transition-all duration-300 ease-in-out ${sidebarOpen ? "w-[400px] min-w-[400px]" : "w-0 min-w-0"}`}>
        {/* Header */}
        <div className="p-4 border-b border-border">
          <div className="flex items-center justify-between gap-2 mb-3">
            <button
              className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
              onClick={() => setLocation("/trips")}
              data-testid="button-back-trips"
            >
              <ArrowLeft className="w-4 h-4" />
              My Trips
            </button>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setLocation(`/trips/${tripId}/budget`)}
                className="px-2 py-1 rounded text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors flex items-center gap-1"
                data-testid="button-view-budget"
                title="Tổng quan"
              >
                <DollarSign className="w-3.5 h-3.5" />
                Tổng quan
              </button>
              <button
                onClick={() => setShowShareModal(true)}
                className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                title="Chia sẻ"
              >
                <Share2 className="w-4 h-4" />
              </button>
              <button
                onClick={() => setSidebarOpen(false)}
                className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shrink-0"
                title="Thu gọn"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            </div>
          </div>
          <h1 className="text-lg font-bold text-foreground">{trip.name}</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {format(parseISO(trip.startDate), "MMM d")} — {format(parseISO(trip.endDate), "MMM d, yyyy")} · {trip.totalDays} days
          </p>

          {/* Unified search bar */}
          <div className="relative mt-3">
            <div className="flex items-center gap-2 border border-border rounded-lg px-3 py-2 bg-background focus-within:ring-1 focus-within:ring-primary focus-within:border-primary transition-all">
              {isSearching ? (
                <Loader2 className="w-3.5 h-3.5 text-muted-foreground animate-spin shrink-0" />
              ) : /^https?:\/\//i.test(searchInput.trim()) ? (
                <Link2 className="w-3.5 h-3.5 text-[#4285f4] shrink-0" />
              ) : (
                <Search className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
              )}
              <input
                type="text"
                value={searchInput}
                onChange={(e) => handleUnifiedSearchInput(e.target.value)}
                onFocus={() => { if (searchResults.length > 0) setShowSearchResults(true); }}
                onBlur={() => setTimeout(() => setShowSearchResults(false), 150)}
                placeholder="Tìm địa điểm hoặc dán link Google Maps..."
                className="flex-1 text-xs bg-transparent outline-none text-foreground placeholder:text-muted-foreground/60"
              />
              {searchInput && (
                <button onClick={() => { setSearchInput(""); setSearchResults([]); setShowSearchResults(false); }} className="text-muted-foreground hover:text-foreground transition-colors">
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* URL import action */}
            {/^https?:\/\//i.test(searchInput.trim()) && (
              <div className="mt-1.5 flex gap-1.5">
                <button
                  onClick={handleImportFromSearchInput}
                  disabled={isImporting}
                  className="flex-1 bg-[#4285f4] text-white text-xs font-medium py-2 rounded-lg hover:bg-[#3367d6] transition-colors disabled:opacity-60 flex items-center justify-center gap-1.5"
                >
                  {isImporting ? <><Loader2 className="w-3 h-3 animate-spin" />Đang tải...</> : <><Link2 className="w-3 h-3" />Nhập từ Google Maps</>}
                </button>
              </div>
            )}

            {/* Search results dropdown */}
            {showSearchResults && searchResults.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-card border border-border rounded-lg shadow-lg z-20 overflow-hidden">
                {searchResults.map((feature) => (
                  <button
                    key={feature.id}
                    onMouseDown={() => handleSearchResultClick(feature)}
                    className="w-full text-left flex items-start gap-2.5 px-3 py-2.5 hover:bg-muted/70 transition-colors border-b border-border/50 last:border-0"
                  >
                    <MapPin className="w-3.5 h-3.5 text-primary mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-foreground truncate">{feature.text}</p>
                      <p className="text-[10px] text-muted-foreground truncate mt-0.5">{feature.place_name}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Day blocks */}
        <div className="flex items-center gap-1 px-2 py-2 border-b border-border">
          <button
            onClick={() => dayScrollRef.current?.scrollBy({ left: -120, behavior: "smooth" })}
            className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div ref={dayScrollRef} className="flex gap-1.5 overflow-x-auto scrollbar-hide flex-1">
            {days.map((day) => (
              <button
                key={day.dayNumber}
                onClick={() => { setActiveDay(day.dayNumber); setSelectedItemId(null); }}
                data-testid={`tab-day-${day.dayNumber}`}
                className={`flex flex-col items-center px-3 py-1.5 rounded-lg text-xs font-medium transition-all shrink-0 ${
                  activeDay === day.dayNumber
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <span className="font-semibold">Day {day.dayNumber}</span>
                <span className={`text-[10px] mt-0.5 ${activeDay === day.dayNumber ? "opacity-80" : "opacity-60"}`}>
                  {format(parseISO(day.date), "dd/MM")}
                </span>
              </button>
            ))}
          </div>
          <button
            onClick={() => dayScrollRef.current?.scrollBy({ left: 120, behavior: "smooth" })}
            className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shrink-0"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Day summary */}
        {currentItems.length > 0 && (
          <div className="flex gap-4 px-4 py-2.5 border-b border-border bg-muted/40">
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <MapPin className="w-3.5 h-3.5 text-primary" />
              {currentItems.length} place{currentItems.length !== 1 ? "s" : ""}
            </span>
            {totalDuration > 0 && (
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <Clock className="w-3.5 h-3.5" />
                {Math.floor(totalDuration / 60)}h {totalDuration % 60}m
              </span>
            )}
            {totalCost > 0 && (
              <span className="text-xs text-muted-foreground">
                {fmtCost(totalCost, symbol)}
              </span>
            )}
          </div>
        )}

        {/* Tag filter bar — only shown if tags exist */}
        {allTags.length > 0 && (
          <div className="px-3 py-2 border-b border-border bg-background/50 flex flex-wrap gap-1.5 items-center">
            <TagIcon className="w-3 h-3 text-muted-foreground shrink-0" />
            {allTags.map((tag) => {
              const active = filterTagIds.has(tag.id);
              return (
                <button
                  key={tag.id}
                  onClick={() => toggleFilterTag(tag.id)}
                  style={active
                    ? { background: tag.color, color: "#fff", borderColor: tag.color }
                    : { background: tag.color + "20", color: tag.color, borderColor: tag.color + "50" }
                  }
                  className="text-[10px] font-medium px-2 py-0.5 rounded-full border transition-all"
                >
                  {tag.name}
                </button>
              );
            })}
            {filterTagIds.size > 0 && (
              <button
                onClick={() => setFilterTagIds(new Set())}
                className="text-[10px] text-muted-foreground hover:text-foreground ml-auto"
              >
                Bỏ lọc
              </button>
            )}
          </div>
        )}

        {/* Itinerary list — timeline layout */}
        <div className="flex-1 overflow-y-auto px-3 pt-3 pb-2">
          {currentItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <MapPin className="w-10 h-10 text-muted-foreground/30 mb-3" />
              <p className="text-sm font-medium text-foreground">Chưa có địa điểm cho Day {activeDay}</p>
              <p className="text-xs text-muted-foreground mt-1">Double-click bản đồ để thêm nhanh</p>
            </div>
          ) : (
            <>
              {(() => {
                // Compute cumulative start times from 8:00 AM
                let mins = 8 * 60;
                const startTimes = currentItems.map((item) => {
                  const h = Math.floor(mins / 60) % 24;
                  const m = mins % 60;
                  const label = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
                  mins += item.estimatedDuration ?? item.place?.estimatedDuration ?? 60;
                  return label;
                });

                return currentItems.map((item, idx) => {
                  const isSelected = selectedItemId === item.id;
                  const isDragOver = dragOverItem === item.id;
                  const firstTag = item.place?.tags?.[0];
                  const accentColor = firstTag?.color ?? "hsl(214 80% 32%)";
                  const icon = firstTag ? getTagIcon(firstTag) : null;
                  const isLast = idx === currentItems.length - 1;

                  return (
                    <div
                      key={item.id}
                      ref={(el) => { if (el) itemRefsMap.current.set(item.id, el); else itemRefsMap.current.delete(item.id); }}
                      className="flex items-stretch gap-0"
                      data-testid={`itinerary-item-${item.id}`}
                    >
                      {/* Time + vertical line column */}
                      <div className="flex flex-col items-end w-12 shrink-0 select-none">
                        <span className="text-[11px] font-semibold text-muted-foreground leading-none pt-2.5 pr-1">
                          {startTimes[idx]}
                        </span>
                        {!isLast && (
                          <div className="flex-1 w-px bg-border/60 mt-1 mr-[3px]" />
                        )}
                      </div>

                      {/* Dot */}
                      <div className="flex flex-col items-center shrink-0 w-4">
                        <div
                          className="w-2.5 h-2.5 rounded-full border-2 bg-background mt-2 z-10 shrink-0"
                          style={{ borderColor: accentColor }}
                        />
                        {!isLast && (
                          <div className="flex-1 w-px bg-border/60 mt-0.5" />
                        )}
                      </div>

                      {/* Event card */}
                      <div
                        draggable
                        onDragStart={() => handleDragStart(item.id)}
                        onDragOver={(e) => handleDragOver(e, item.id)}
                        onDrop={handleDrop}
                        onDragEnd={() => { setDraggedItem(null); setDragOverItem(null); }}
                        onClick={() => handleItemClick(item)}
                        className={`flex-1 ml-2 mb-2.5 rounded-lg border-l-[3px] bg-card border border-border shadow-sm cursor-pointer transition-all ${
                          isSelected
                            ? "ring-2 ring-primary/20 bg-primary/5 shadow-md border-border"
                            : isDragOver
                            ? "bg-primary/5 border-primary/40"
                            : "hover:shadow-md hover:border-border cursor-grab active:cursor-grabbing"
                        }`}
                        style={{ borderLeftColor: accentColor }}
                      >
                        <div className="flex items-start gap-2 px-2.5 pt-2 pb-2">
                          <GripVertical className="w-3.5 h-3.5 text-muted-foreground/40 mt-0.5 shrink-0" />
                          {/* Icon */}
                          <span className="w-6 h-6 rounded-full flex items-center justify-center text-sm bg-white border border-border shadow-sm shrink-0 mt-0.5"
                            style={icon ? {} : { background: accentColor }}>
                            {icon ?? <span className="text-[10px] font-bold text-white">{idx + 1}</span>}
                          </span>
                          {/* Content */}
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-foreground leading-snug truncate">{item.place?.name ?? item.customName ?? "Địa điểm"}</p>
                            {(item.place?.tags?.length ?? 0) > 0 && (
                              <div className="flex flex-wrap gap-1 mt-1">
                                {item.place!.tags!.map((tag) => (
                                  <span
                                    key={tag.id}
                                    style={{ background: tag.color + "22", color: tag.color, borderColor: tag.color + "55" }}
                                    className="text-[10px] font-medium px-1.5 py-px rounded-full border leading-tight"
                                  >
                                    {tag.name}
                                  </span>
                                ))}
                              </div>
                            )}
                            <div className="flex flex-wrap gap-2.5 mt-1">
                              {(item.estimatedDuration ?? item.place?.estimatedDuration) != null && (
                                <span className="text-[11px] text-muted-foreground flex items-center gap-0.5">
                                  <Clock className="w-3 h-3" />
                                  {item.estimatedDuration ?? item.place?.estimatedDuration}min
                                </span>
                              )}
                              {(item.estimatedCost ?? item.place?.estimatedCost) != null && (
                                <span className="text-[11px] text-muted-foreground font-medium">
                                  {fmtCost(item.estimatedCost ?? item.place?.estimatedCost, symbol)}
                                </span>
                              )}
                            </div>
                            {isSelected && item.place?.latitude && (
                              <p className="text-[10px] text-primary mt-1 flex items-center gap-0.5 font-medium">
                                <MapPin className="w-3 h-3" />
                                Đang xem trên bản đồ
                              </p>
                            )}
                          </div>
                          {/* Delete */}
                          <button
                            className="p-1 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors shrink-0"
                            onClick={(e) => { e.stopPropagation(); handleRemoveItem(item.id); }}
                            data-testid={`button-remove-item-${item.id}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                });
              })()}

              <div className="flex items-center gap-0 mt-1">
                <div className="w-12 shrink-0" />
                <div className="w-4 shrink-0" />
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1 ml-2 border-dashed"
                  onClick={() => setShowAddPlace(true)}
                  data-testid="button-add-place"
                >
                  <Plus className="w-4 h-4 mr-1.5" />
                  Thêm từ danh sách đã lưu
                </Button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Map */}
      <div className="flex-1 relative">
        {/* Open sidebar button — only shown when collapsed */}
        {!sidebarOpen && (
          <button
            onClick={() => setSidebarOpen(true)}
            className="absolute top-3 left-3 z-20 bg-card border border-border shadow-md rounded-md p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-all"
            title="Mở rộng"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        )}

        <MapView
          onMapReady={(map) => { mapRef.current = map; setMapReady(true); }}
          itineraryItems={currentItems}
          routeMode={routeMode}
          showRoute={currentItems.length >= 2}
          onItineraryMarkerClick={handleMarkerClick}
          onItineraryMarkerDoubleClick={handleMarkerDoubleClick}
          onMapClick={handleMapClick}
          onMapDoubleClick={handleMapDoubleClick}
          clickPinCoords={clickPinCoords}
        />

        {/* Quick-adding loading overlay */}
        {isQuickAdding && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-card border border-border shadow-lg text-sm px-4 py-2 rounded-full flex items-center gap-2 z-10">
            <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            Đang thêm địa điểm...
          </div>
        )}

        {/* Click-to-save hint — only when no pin and not loading */}
        {!clickPinCoords && !isReverseGeocoding && !isQuickAdding && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-black/60 backdrop-blur-sm text-white text-xs px-3 py-1.5 rounded-full flex items-center gap-2 pointer-events-none">
            <MousePointerClick className="w-3.5 h-3.5 shrink-0" />
            <span>Click để ghim · Double-click để thêm nhanh · Double-click marker để xóa</span>
          </div>
        )}

        {/* Reverse geocoding loading */}
        {isReverseGeocoding && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-card border border-border shadow-lg text-sm px-4 py-2 rounded-full flex items-center gap-2">
            <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            Đang tải thông tin...
          </div>
        )}

        {/* Edit panel for existing itinerary place — bottom-right of map */}
        {editingPlace && !previewFeature && !isReverseGeocoding && (
          <div className="absolute bottom-4 right-4 bg-card border border-border rounded-xl shadow-xl overflow-hidden animate-in slide-in-from-bottom-2 duration-200" style={{ width: "300px" }}>
            <div className="flex items-start justify-between gap-2 px-3.5 pt-3.5 pb-1">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-foreground leading-snug line-clamp-1">{editingPlace.name}</p>
                <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">{editingPlace.address}</p>
              </div>
              <button
                onClick={dismissEdit}
                className="shrink-0 p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors mt-0.5"
              >
                <Plus className="w-3.5 h-3.5 rotate-45" />
              </button>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); handleSaveEdit(); }} className="px-3.5 pb-3.5 pt-2 space-y-2.5 border-t border-border mt-1">
              {/* Tags */}
              {allTags.length > 0 && (
                <div>
                  <label className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide">Tag</label>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {allTags.map((tag) => {
                      const selected = editFormTagIds.includes(tag.id);
                      return (
                        <button
                          key={tag.id}
                          type="button"
                          onClick={() => setEditFormTagIds((prev) =>
                            selected ? prev.filter((id) => id !== tag.id) : [...prev, tag.id]
                          )}
                          style={selected
                            ? { background: tag.color, color: "#fff", borderColor: tag.color }
                            : { background: tag.color + "20", color: tag.color, borderColor: tag.color + "50" }
                          }
                          className="text-[11px] font-medium px-2 py-0.5 rounded-full border transition-all"
                        >
                          {tag.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {/* Estimated cost */}
              <div>
                <label className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide">Chi phí dự kiến ({symbol})</label>
                <div className="relative mt-1">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">{symbol}</span>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={editFormCost}
                    onChange={(e) => setEditFormCost(e.target.value)}
                    className="w-full text-sm border border-border rounded-md pl-7 pr-2.5 py-1.5 bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>
              </div>
              {/* Buttons */}
              <div className="flex gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={dismissEdit}
                  className="flex-1 text-sm border border-border rounded-lg py-1.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                >
                  Quay lại
                </button>
                <button
                  type="submit"
                  disabled={updatePlaceMutation.isPending || setPlaceTagsMutation.isPending}
                  className="flex-1 bg-primary text-primary-foreground text-sm font-medium py-1.5 rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-60 flex items-center justify-center gap-1"
                >
                  {(updatePlaceMutation.isPending || setPlaceTagsMutation.isPending) ? (
                    <><div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />Đang lưu...</>
                  ) : "Lưu ngay"}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Place preview card — bottom-right of map */}
        {previewFeature && !isReverseGeocoding && (
          <div className="absolute bottom-4 right-4 w-76 bg-card border border-border rounded-xl shadow-xl overflow-hidden animate-in slide-in-from-bottom-2 duration-200" style={{ width: "300px" }}>
            {/* Header */}
            <div className="flex items-start justify-between gap-2 px-3.5 pt-3.5 pb-1">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-foreground leading-snug line-clamp-1">
                  {previewFeature.text}
                </p>
                <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
                  {previewFeature.place_name}
                </p>
              </div>
              <button
                onClick={dismissPin}
                className="shrink-0 p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors mt-0.5"
              >
                <Plus className="w-3.5 h-3.5 rotate-45" />
              </button>
            </div>

            {!showSaveForm ? (
              /* Preview mode */
              <div className="px-3.5 pb-3.5 pt-2">
                <button
                  onClick={() => {
                    setFormName(previewFeature.text);
                    setFormCost("");
                    setFormTagIds([]);
                    setShowSaveForm(true);
                  }}
                  className="w-full bg-primary text-primary-foreground text-sm font-medium py-2 rounded-lg hover:bg-primary/90 transition-colors flex items-center justify-center gap-1.5"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  Lưu địa điểm
                </button>
              </div>
            ) : (
              /* Inline save form */
              <form onSubmit={(e) => { e.preventDefault(); handleSaveFromMap(); }} className="px-3.5 pb-3.5 pt-2 space-y-2.5 border-t border-border mt-1">
                {/* Name */}
                <div>
                  <label className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide">Tên</label>
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    className="mt-1 w-full text-sm border border-border rounded-md px-2.5 py-1.5 bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>
                {/* Tags */}
                {allTags.length > 0 && (
                  <div>
                    <label className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide">Tag</label>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {allTags.map((tag) => {
                        const selected = formTagIds.includes(tag.id);
                        return (
                          <button
                            key={tag.id}
                            type="button"
                            onClick={() => setFormTagIds((prev) =>
                              selected ? prev.filter((id) => id !== tag.id) : [...prev, tag.id]
                            )}
                            style={selected
                              ? { background: tag.color, color: "#fff", borderColor: tag.color }
                              : { background: tag.color + "20", color: tag.color, borderColor: tag.color + "50" }
                            }
                            className="text-[11px] font-medium px-2 py-0.5 rounded-full border transition-all"
                          >
                            {tag.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                {allTags.length === 0 && (
                  <p className="text-[11px] text-muted-foreground italic">Chưa có tag nào. Tạo tag trong Cài đặt.</p>
                )}
                {/* Estimated cost */}
                <div>
                  <label className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide">Chi phí dự kiến ({symbol})</label>
                  <div className="relative mt-1">
                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">{symbol}</span>
                    <input
                      type="number"
                      min="0"
                      placeholder="0"
                      value={formCost}
                      onChange={(e) => setFormCost(e.target.value)}
                      className="w-full text-sm border border-border rounded-md pl-7 pr-2.5 py-1.5 bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>
                </div>
                {/* Buttons */}
                <div className="flex gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setShowSaveForm(false)}
                    className="flex-1 text-sm border border-border rounded-lg py-1.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                  >
                    Quay lại
                  </button>
                  <button
                    type="submit"
                    disabled={createPlaceMutation.isPending || createItemMutation.isPending || setPlaceTagsMutation.isPending}
                    className="flex-1 bg-primary text-primary-foreground text-sm font-medium py-1.5 rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-60 flex items-center justify-center gap-1"
                  >
                    {(createPlaceMutation.isPending || createItemMutation.isPending) ? (
                      <><div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />Đang lưu...</>
                    ) : "Lưu ngay"}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>

      {/* Add place modal */}
      {showAddPlace && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-card border border-border rounded-xl shadow-xl w-full max-w-md mx-4 max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between p-5 border-b border-border">
              <h2 className="text-base font-semibold">Add to Day {activeDay}</h2>
              <button onClick={() => setShowAddPlace(false)} className="text-muted-foreground hover:text-foreground p-1">
                <Plus className="w-4 h-4 rotate-45" />
              </button>
            </div>
            <div className="overflow-y-auto p-3 space-y-2 flex-1">
              {savedPlaces.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground text-sm">
                  No saved places. Search and save places on the Explore page first.
                </div>
              ) : (
                savedPlaces.map((place) => {
                  const alreadyAdded = addedPlaceIds.has(place.id);
                  return (
                    <button
                      key={place.id}
                      disabled={alreadyAdded}
                      className={`w-full text-left flex items-start gap-3 p-3 rounded-lg border transition-all ${
                        alreadyAdded
                          ? "border-border opacity-50 cursor-not-allowed bg-muted/30"
                          : "border-border hover:border-primary hover:bg-primary/5 cursor-pointer"
                      }`}
                      onClick={() => !alreadyAdded && handleAddPlace(place)}
                      data-testid={`button-add-place-${place.id}`}
                    >
                      <MapPin className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                      <div>
                        <p className="text-sm font-medium text-foreground">{place.name}</p>
                        <p className="text-xs text-muted-foreground truncate">{place.address}</p>
                        {alreadyAdded && <p className="text-xs text-primary mt-0.5">Already added</p>}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Share modal */}
      {showShareModal && (
        <ShareModal
          tripId={tripId}
          tripName={trip.name}
          onClose={() => setShowShareModal(false)}
        />
      )}

    </div>
  );
}
