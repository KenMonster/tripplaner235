import { useEffect, useRef, useCallback, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { Map as MapIcon } from "lucide-react";
import type { SavedPlace, ItineraryItem } from "@workspace/api-client-react";
import { getTagIcon } from "@/lib/tag-icons";

mapboxgl.accessToken = import.meta.env.VITE_MAPBOX_TOKEN;

interface MapViewProps {
  onMapReady?: (map: mapboxgl.Map) => void;
  savedPlaces?: SavedPlace[];
  itineraryItems?: ItineraryItem[];
  selectedPlace?: SavedPlace | null;
  onPlaceMarkerClick?: (place: SavedPlace) => void;
  onItineraryMarkerClick?: (item: ItineraryItem) => void;
  routeMode?: "driving" | "walking" | "cycling" | "transit";
  showRoute?: boolean;
  onMapClick?: (coords: { lng: number; lat: number }) => void;
  clickPinCoords?: { lng: number; lat: number } | null;
}

export default function MapView({
  onMapReady,
  savedPlaces = [],
  itineraryItems = [],
  selectedPlace,
  onPlaceMarkerClick,
  onItineraryMarkerClick,
  routeMode = "driving",
  showRoute = false,
  onMapClick,
  clickPinCoords,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markersRef = useRef<mapboxgl.Marker[]>([]);
  const routeMarkersRef = useRef<mapboxgl.Marker[]>([]);
  const clickPinRef = useRef<mapboxgl.Marker | null>(null);
  const onItineraryMarkerClickRef = useRef(onItineraryMarkerClick);
  const onMapClickRef = useRef(onMapClick);
  const [webGLError, setWebGLError] = useState(false);
  const [mapLoaded, setMapLoaded] = useState(false);

  useEffect(() => { onItineraryMarkerClickRef.current = onItineraryMarkerClick; }, [onItineraryMarkerClick]);
  useEffect(() => { onMapClickRef.current = onMapClick; }, [onMapClick]);

  const clearMarkers = useCallback(() => {
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];
  }, []);

  const clearRouteMarkers = useCallback(() => {
    routeMarkersRef.current.forEach((m) => m.remove());
    routeMarkersRef.current = [];
  }, []);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    if (!mapboxgl.supported()) {
      setWebGLError(true);
      return;
    }

    let map: mapboxgl.Map;
    try {
      map = new mapboxgl.Map({
        container: containerRef.current,
        style: "mapbox://styles/mapbox/streets-v12",
        center: [0, 20],
        zoom: 1.8,
        attributionControl: false,
        failIfMajorPerformanceCaveat: false,
      });
    } catch {
      setWebGLError(true);
      return;
    }

    map.addControl(new mapboxgl.NavigationControl(), "top-right");

    map.on("load", () => {
      mapRef.current = map;
      setMapLoaded(true);
      onMapReady?.(map);
    });

    map.on("click", (e) => {
      onMapClickRef.current?.({ lng: e.lngLat.lng, lat: e.lngLat.lat });
    });

    map.on("error", () => {});

    return () => {
      clearMarkers();
      clearRouteMarkers();
      map.remove();
      mapRef.current = null;
      setMapLoaded(false);
    };
  }, []);

  // Saved place markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;
    clearMarkers();

    savedPlaces.forEach((place) => {
      const el = document.createElement("div");
      el.className = "place-marker primary";
      const marker = new mapboxgl.Marker({ element: el, anchor: "bottom" })
        .setLngLat([place.longitude, place.latitude])
        .addTo(map);
      el.addEventListener("click", () => onPlaceMarkerClick?.(place));
      markersRef.current.push(marker);
    });
  }, [mapLoaded, savedPlaces, clearMarkers, onPlaceMarkerClick]);

  // Fly to selected place
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedPlace) return;
    map.flyTo({
      center: [selectedPlace.longitude, selectedPlace.latitude],
      zoom: 14,
      duration: 1200,
    });
  }, [selectedPlace]);

  // Click-to-pin: show/move/remove a drop pin
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!clickPinCoords) {
      clickPinRef.current?.remove();
      clickPinRef.current = null;
      return;
    }
    if (clickPinRef.current) {
      clickPinRef.current.setLngLat([clickPinCoords.lng, clickPinCoords.lat]);
    } else {
      const el = document.createElement("div");
      el.className = "click-pin-marker";
      clickPinRef.current = new mapboxgl.Marker({ element: el, anchor: "bottom" })
        .setLngLat([clickPinCoords.lng, clickPinCoords.lat])
        .addTo(map);
    }
    map.flyTo({ center: [clickPinCoords.lng, clickPinCoords.lat], zoom: Math.max(map.getZoom(), 12), duration: 600 });
  }, [clickPinCoords]);

  // Route + numbered markers for itinerary
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;
    clearRouteMarkers();

    // Remove old route layer/source
    if (map.getLayer("route-line")) map.removeLayer("route-line");
    if (map.getSource("route")) map.removeSource("route");

    const placesWithCoords = itineraryItems
      .filter((item) => item.place?.latitude && item.place?.longitude)
      .sort((a, b) => a.position - b.position);

    if (placesWithCoords.length === 0) return;

    // Add emoji markers
    placesWithCoords.forEach((item, idx) => {
      if (!item.place) return;
      const firstTag = item.place.tags?.[0];
      const icon = firstTag ? getTagIcon(firstTag) : null;
      const el = document.createElement("div");
      if (icon) {
        el.className = "emoji-marker";
        el.textContent = icon;
      } else {
        el.className = "numbered-marker";
        el.textContent = String(idx + 1);
      }
      el.title = item.place.name ?? "";
      el.style.cursor = "pointer";
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        onItineraryMarkerClickRef.current?.(item);
      });
      const marker = new mapboxgl.Marker({ element: el })
        .setLngLat([item.place.longitude, item.place.latitude])
        .addTo(map);
      routeMarkersRef.current.push(marker);
    });

    // Fit bounds
    if (placesWithCoords.length >= 2) {
      const bounds = new mapboxgl.LngLatBounds();
      placesWithCoords.forEach((item) => {
        if (item.place) bounds.extend([item.place.longitude, item.place.latitude]);
      });
      map.fitBounds(bounds, { padding: 80, duration: 800 });
    } else if (placesWithCoords[0]?.place) {
      map.flyTo({
        center: [placesWithCoords[0].place.longitude, placesWithCoords[0].place.latitude],
        zoom: 13,
      });
    }

    // Fetch route if 2+ places
    if (!showRoute || placesWithCoords.length < 2) return;

    const drawRoute = (geometry: unknown, color: string, dashArray?: number[]) => {
      if (!map.loaded()) return;
      if (map.getLayer("route-line")) map.removeLayer("route-line");
      if (map.getSource("route")) map.removeSource("route");
      map.addSource("route", {
        type: "geojson",
        data: { type: "Feature", properties: {}, geometry } as GeoJSON.Feature,
      });
      map.addLayer({
        id: "route-line",
        type: "line",
        source: "route",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": color,
          "line-width": 4,
          "line-opacity": 0.85,
          ...(dashArray ? { "line-dasharray": dashArray } : {}),
        },
      });
    };

    if (routeMode === "transit") {
      // OpenRouteService – public-transit approximation (wheelchair-accessible walking segments)
      const orsKey = import.meta.env.VITE_ORS_API_KEY;
      const coordinates = placesWithCoords.map((item) => [item.place!.longitude, item.place!.latitude]);
      fetch("https://api.openrouteservice.org/v2/directions/driving-car/geojson", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: orsKey,
        },
        body: JSON.stringify({ coordinates }),
      })
        .then((r) => r.json())
        .then((data) => {
          const geometry = data?.features?.[0]?.geometry;
          if (!geometry) return;
          drawRoute(geometry, "hsl(150, 60%, 35%)", [3, 3]);
        })
        .catch(() => {});
    } else {
      // Mapbox Directions
      const coords = placesWithCoords
        .map((item) => `${item.place!.longitude},${item.place!.latitude}`)
        .join(";");
      const token = import.meta.env.VITE_MAPBOX_TOKEN;
      const profile = routeMode === "cycling" ? "cycling" : routeMode === "walking" ? "walking" : "driving";
      const url = `https://api.mapbox.com/directions/v5/mapbox/${profile}/${coords}?geometries=geojson&overview=full&access_token=${token}`;

      fetch(url)
        .then((r) => r.json())
        .then((data) => {
          const route = data?.routes?.[0];
          if (!route) return;
          drawRoute(route.geometry, "hsl(214, 80%, 32%)");
        })
        .catch(() => {});
    }
  }, [mapLoaded, itineraryItems, routeMode, showRoute, clearRouteMarkers]);

  if (webGLError) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-muted/20" data-testid="map-container">
        <MapIcon className="w-12 h-12 text-muted-foreground/40 mb-4" />
        <p className="text-sm font-medium text-foreground mb-1">Map unavailable</p>
        <p className="text-xs text-muted-foreground text-center max-w-xs">
          WebGL is required for map rendering. Enable hardware acceleration in your browser settings.
        </p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`w-full h-full${onMapClick ? " cursor-crosshair" : ""}`}
      data-testid="map-container"
    />
  );
}
