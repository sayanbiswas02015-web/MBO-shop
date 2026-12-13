"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, Crosshair, MapPin, Search, X } from "lucide-react";
import "leaflet/dist/leaflet.css";
import {
  OVER_30KM_MIN_ORDER_VALUE,
  STORE_ORIGIN,
  StoreOriginConfig,
  haversineKm,
} from "@/data/delivery-radius";
import { INDIAN_STATES_SHIPPING } from "@/data/shipping";

export interface SelectedMapLocation {
  lat: number;
  lng: number;
  addressLine: string;
  city: string;
  state: string;
  pinCode: string;
  distanceKm: number;
  eligible: boolean;
}

interface DeliveryMapPickerProps {
  open: boolean;
  onClose: () => void;
  initialCoords?: { lat: number; lng: number } | null;
  orderSubtotal?: number;
  mode?: "delivery" | "store";
  storeOrigin?: StoreOriginConfig | null;
  onConfirmLocation: (loc: SelectedMapLocation) => void;
}

interface NominatimAddress {
  house_number?: string;
  road?: string;
  neighbourhood?: string;
  suburb?: string;
  village?: string;
  town?: string;
  city?: string;
  state_district?: string;
  county?: string;
  state?: string;
  postcode?: string;
}

function matchIndianState(rawState?: string): string {
  const clean = (rawState || "").trim().toLowerCase();
  if (!clean) return "West Bengal";
  const found = INDIAN_STATES_SHIPPING.find(
    (s) => s.name.toLowerCase() === clean || clean.includes(s.name.toLowerCase())
  );
  return found ? found.name : "West Bengal";
}

function formatShortAddress(addr?: NominatimAddress, displayName?: string): {
  addressLine: string;
  city: string;
  state: string;
  pinCode: string;
} {
  if (!addr) {
    return {
      addressLine: (displayName || "").split(",").slice(0, 3).join(", ").trim(),
      city: "",
      state: "West Bengal",
      pinCode: "",
    };
  }
  const streetParts = [
    addr.house_number,
    addr.road,
    addr.neighbourhood,
    addr.suburb,
  ].filter(Boolean);
  const addressLine =
    streetParts.join(", ").trim() ||
    (displayName || "").split(",").slice(0, 3).join(", ").trim();
  const city =
    addr.city || addr.town || addr.village || addr.county || addr.state_district || "";
  const state = matchIndianState(addr.state);
  const rawPin = (addr.postcode || "").replace(/\D/g, "");
  const pinCode = /^[1-9]\d{5}$/.test(rawPin) ? rawPin : "";
  return { addressLine, city, state, pinCode };
}

export default function DeliveryMapPicker({
  open,
  onClose,
  initialCoords,
  orderSubtotal = 0,
  mode = "delivery",
  storeOrigin,
  onConfirmLocation,
}: DeliveryMapPickerProps) {
  const isStoreMode = mode === "store";
  const effectiveStoreLat =
    storeOrigin && Number.isFinite(storeOrigin.lat) ? storeOrigin.lat : STORE_ORIGIN.lat;
  const effectiveStoreLng =
    storeOrigin && Number.isFinite(storeOrigin.lng) ? storeOrigin.lng : STORE_ORIGIN.lng;
  const effectiveMaxRadius =
    storeOrigin && Number.isFinite(storeOrigin.maxRadiusKm) && (storeOrigin.maxRadiusKm ?? 0) > 0
      ? Number(storeOrigin.maxRadiusKm)
      : STORE_ORIGIN.maxRadiusKm;

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<import("leaflet").Map | null>(null);
  const pinMarkerRef = useRef<import("leaflet").Marker | null>(null);
  const radiusCircleRef = useRef<import("leaflet").Circle | null>(null);

  const [coords, setCoords] = useState<{ lat: number; lng: number }>(
    initialCoords || { lat: effectiveStoreLat, lng: effectiveStoreLng }
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [mapError, setMapError] = useState("");
  const [resolved, setResolved] = useState<{
    addressLine: string;
    city: string;
    state: string;
    pinCode: string;
  }>({
    addressLine: "",
    city: "Kanchrapara",
    state: "West Bengal",
    pinCode: "743145",
  });

  const reverseGeocode = useCallback(async (lat: number, lng: number) => {
    setGeocoding(true);
    setMapError("");
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
          lat
        )}&lon=${encodeURIComponent(lng)}&addressdetails=1`,
        { headers: { Accept: "application/json" } }
      );
      if (!res.ok) return;
      const data = (await res.json()) as {
        display_name?: string;
        address?: NominatimAddress;
      };
      setResolved(formatShortAddress(data.address, data.display_name));
    } catch {
      // Keep coordinates valid even if reverse geocoder is unreachable
    } finally {
      setGeocoding(false);
    }
  }, []);

  const updatePinPosition = useCallback(
    (lat: number, lng: number, panMap = true) => {
      const roundedLat = Number(lat.toFixed(6));
      const roundedLng = Number(lng.toFixed(6));
      setCoords({ lat: roundedLat, lng: roundedLng });
      if (pinMarkerRef.current) {
        pinMarkerRef.current.setLatLng([roundedLat, roundedLng]);
      }
      if (isStoreMode && radiusCircleRef.current) {
        radiusCircleRef.current.setLatLng([roundedLat, roundedLng]);
      }
      if (panMap && mapInstanceRef.current) {
        mapInstanceRef.current.setView([roundedLat, roundedLng], Math.max(mapInstanceRef.current.getZoom(), 14));
      }
      void reverseGeocode(roundedLat, roundedLng);
    },
    [isStoreMode, reverseGeocode]
  );

  useEffect(() => {
    if (!open || !mapContainerRef.current) return;

    let cancelled = false;
    const startCoords = initialCoords || { lat: effectiveStoreLat, lng: effectiveStoreLng };
    setCoords(startCoords);

    (async () => {
      const L = await import("leaflet");
      if (cancelled || !mapContainerRef.current) return;

      const map = L.map(mapContainerRef.current, {
        center: [startCoords.lat, startCoords.lng],
        zoom: 13,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(map);

      // Delivery Radius Circle centered on MBO Store
      const radiusCircle = L.circle(
        isStoreMode
          ? [startCoords.lat, startCoords.lng]
          : [effectiveStoreLat, effectiveStoreLng],
        {
          radius: effectiveMaxRadius * 1000,
          color: "#1E3A8A",
          weight: 2,
          fillColor: "#3B82F6",
          fillOpacity: 0.08,
        }
      ).addTo(map);
      radiusCircleRef.current = radiusCircle;

      if (!isStoreMode) {
        // MBO Store Origin Pin
        const storeIcon = L.divIcon({
          className: "mbo-store-pin",
          html: `<div style="background:#0F172A;color:#fff;padding:3px 7px;border-radius:9999px;font-size:10px;font-weight:800;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35);white-space:nowrap;">MBO Store</div>`,
          iconSize: [70, 24],
          iconAnchor: [35, 12],
        });
        L.marker([effectiveStoreLat, effectiveStoreLng], { icon: storeIcon }).addTo(map);
      }

      // Draggable Pin (Store origin pin in store mode, customer delivery pin in delivery mode)
      const activeIcon = L.divIcon({
        className: isStoreMode ? "mbo-store-pin-draggable" : "mbo-delivery-pin",
        html: isStoreMode
          ? `<div style="display:flex;flex-direction:column;align-items:center;"><div style="background:#1E3A8A;color:#fff;padding:3px 8px;border-radius:9999px;font-size:10px;font-weight:800;border:2px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,.38);white-space:nowrap;">MBO Store</div><div style="width:10px;height:10px;margin-top:2px;border-radius:9999px;background:#1E3A8A;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35);"></div></div>`
          : `<div style="width:28px;height:28px;border-radius:9999px 9999px 9999px 0;background:#DC2626;border:3px solid #fff;transform:rotate(-45deg);box-shadow:0 3px 10px rgba(0,0,0,.4);"></div>`,
        iconSize: isStoreMode ? [78, 36] : [28, 28],
        iconAnchor: isStoreMode ? [39, 32] : [14, 28],
      });

      const marker = L.marker([startCoords.lat, startCoords.lng], {
        draggable: true,
        icon: activeIcon,
      }).addTo(map);

      marker.on("dragend", () => {
        const pos = marker.getLatLng();
        updatePinPosition(pos.lat, pos.lng, false);
      });

      map.on("click", (ev: import("leaflet").LeafletMouseEvent) => {
        updatePinPosition(ev.latlng.lat, ev.latlng.lng, false);
      });

      mapInstanceRef.current = map;
      pinMarkerRef.current = marker;

      setTimeout(() => {
        if (!cancelled) map.invalidateSize();
      }, 150);

      void reverseGeocode(startCoords.lat, startCoords.lng);
    })();

    return () => {
      cancelled = true;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
      pinMarkerRef.current = null;
      radiusCircleRef.current = null;
    };
  }, [
    effectiveMaxRadius,
    effectiveStoreLat,
    effectiveStoreLng,
    initialCoords,
    isStoreMode,
    open,
    reverseGeocode,
    updatePinPosition,
  ]);

  const handleSearchPlace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    setMapError("");
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=in&limit=1&q=${encodeURIComponent(
          searchQuery.trim()
        )}`,
        { headers: { Accept: "application/json" } }
      );
      if (!res.ok) {
        setMapError("Location search is temporarily unavailable. Click directly on the map.");
        return;
      }
      const list = (await res.json()) as { lat: string; lon: string }[];
      if (!list || list.length === 0) {
        setMapError("Location not found. Try a nearby town/locality or click directly on the map.");
        return;
      }
      updatePinPosition(Number(list[0].lat), Number(list[0].lon), true);
    } catch {
      setMapError("Could not search location. Please click directly on the map.");
    } finally {
      setSearching(false);
    }
  };

  const handleUseCurrentGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setMapError("GPS location is not supported by your browser.");
      return;
    }
    setLocating(true);
    setMapError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        updatePinPosition(pos.coords.latitude, pos.coords.longitude, true);
      },
      (err) => {
        setLocating(false);
        setMapError(
          err.code === 1
            ? "Location permission denied. Click directly on the map to drop your delivery pin."
            : "Could not read GPS location. Please click on the map to place your pin."
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  if (!open) return null;

  const distanceKm = isStoreMode
    ? 0
    : haversineKm(effectiveStoreLat, effectiveStoreLng, coords.lat, coords.lng);
  const withinRadius = isStoreMode || distanceKm <= effectiveMaxRadius;
  const shortfall = withinRadius ? 0 : Math.max(0, OVER_30KM_MIN_ORDER_VALUE - Math.round(orderSubtotal));
  const eligible = isStoreMode || withinRadius || shortfall === 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-5">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-[#F5F7FA] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <MapPin className={`h-5 w-5 ${isStoreMode ? "text-[#1E3A8A]" : "text-[#DC2626]"}`} />
            <div>
              <h3 className="font-[family-name:var(--font-outfit)] text-base font-extrabold text-[#0F172A]">
                {isStoreMode ? "Select Store Location on Map" : "Select Delivery Location on Map"}
              </h3>
              <p className="text-[11px] text-slate-500">
                {isStoreMode
                  ? "Click anywhere on the map or drag the MBO Store pin to set your store's origin coordinates and delivery zone center."
                  : "Click anywhere on the map or drag the red pin to mark your exact delivery address."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close map picker"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 hover:text-[#111111]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Search & GPS Controls */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3 bg-white">
          <form onSubmit={handleSearchPlace} className="flex flex-1 min-w-[200px] gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search locality, landmark, or PIN (e.g. Kalyani, Halisahar)..."
                className="w-full rounded-lg border border-slate-300 py-2 pl-8 pr-3 text-xs outline-none focus:border-[#0F172A]"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="rounded-lg bg-[#0F172A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#1E3A8A] disabled:opacity-50"
            >
              {searching ? "Searching..." : "Search"}
            </button>
          </form>

          <button
            type="button"
            disabled={locating}
            onClick={handleUseCurrentGps}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E3A8A] bg-blue-50 px-3 py-2 text-xs font-bold text-[#1E3A8A] hover:bg-blue-100 disabled:opacity-50"
          >
            <Crosshair className="h-3.5 w-3.5" />
            {locating ? "Locating..." : "Use My GPS Location"}
          </button>
        </div>

        {mapError && (
          <div className="bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-800 border-b border-amber-200">
            {mapError}
          </div>
        )}

        {/* Map Canvas */}
        <div ref={mapContainerRef} className="h-[320px] w-full sm:h-[380px] z-0" />

        {/* Selected Address Summary & Confirm */}
        <div className="border-t border-slate-200 bg-[#F8FAFC] px-5 py-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2 text-xs">
            <div className="space-y-0.5 min-w-0 flex-1">
              <div className="font-bold text-[#0F172A]">
                {geocoding
                  ? "Detecting address for pinned location..."
                  : resolved.addressLine || `${coords.lat}, ${coords.lng}`}
              </div>
              <div className="text-[11px] text-slate-600">
                {[resolved.city, resolved.state, resolved.pinCode].filter(Boolean).join(", ") ||
                  "Coordinates ready"}
                {" · "}
                <span className="font-mono text-slate-500">
                  ({coords.lat.toFixed(5)}, {coords.lng.toFixed(5)})
                </span>
              </div>
            </div>

            <span
              className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-extrabold ${
                isStoreMode
                  ? "bg-blue-100 text-[#1E3A8A]"
                  : withinRadius
                  ? "bg-emerald-100 text-[#16A34A]"
                  : shortfall === 0
                  ? "bg-blue-100 text-[#1E3A8A]"
                  : "bg-amber-100 text-amber-900"
              }`}
            >
              {isStoreMode
                ? `Store Origin · ${effectiveMaxRadius} km Radius Preview`
                : `${distanceKm} km from MBO (${
                    withinRadius
                      ? `Within ${effectiveMaxRadius} km Zone`
                      : shortfall === 0
                      ? `Over ${effectiveMaxRadius} km · ₹${OVER_30KM_MIN_ORDER_VALUE} Min Met`
                      : `Over ${effectiveMaxRadius} km · Add ₹${shortfall} more for ₹${OVER_30KM_MIN_ORDER_VALUE} min`
                  })`}
            </span>
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onConfirmLocation({
                  lat: coords.lat,
                  lng: coords.lng,
                  addressLine: resolved.addressLine,
                  city: resolved.city,
                  state: resolved.state,
                  pinCode: resolved.pinCode,
                  distanceKm,
                  eligible,
                });
                onClose();
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-5 py-2 text-xs font-extrabold text-white ${
                isStoreMode
                  ? "bg-[#1E3A8A] hover:bg-[#0F172A]"
                  : "bg-[#16A34A] hover:bg-[#15803D]"
              }`}
            >
              <Check className="h-4 w-4" />
              {isStoreMode ? "Save Store Location" : "Confirm Map Location"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
