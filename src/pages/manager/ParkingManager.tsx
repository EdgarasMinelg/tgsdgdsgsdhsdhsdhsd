// ────────────────────────────────────────────────────────────────
// src/pages/manager/ParkingManager.tsx
// ────────────────────────────────────────────────────────────────
import 'leaflet/dist/leaflet.css';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  useMapEvents,
  useMap,
} from 'react-leaflet';
import L from 'leaflet';
import { supabase } from '../../lib/supabase';
import { Button } from '../../components/ui/Button';
import { toast } from 'react-hot-toast';
import {
  Car,
  MapPin,
  Plus,
  Search,
  Navigation,
  Shield,
  Building2,
  X,
  Eye,
  Trash2,
} from 'lucide-react';
import type { Database } from '../../lib/database.types';

/* -----------------------------
   Types
----------------------------- */
type Spot = Database['public']['Tables']['parking_spots']['Row'];

interface LatLng {
  lat: number;
  lng: number;
}

/* -----------------------------
   Theme & Utilities (match UsersList)
----------------------------- */
const STYLE_ID = 'manager-parking-animations';

const getRootTheme = () => {
  if (typeof document === 'undefined') {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'light';
  }
  const root = document.documentElement;
  if (root.classList.contains('dark')) return 'dark';
  if (root.getAttribute('data-theme') === 'dark' || (root as any).dataset?.theme === 'dark') return 'dark';
  if (root.classList.contains('light')) return 'light';
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
};

const useThemeSync = () => {
  const [theme, setTheme] = useState(() => getRootTheme());

  useEffect(() => {
    if (typeof document === 'undefined') return;

    const sync = () => {
      const next = getRootTheme();
      setTheme((prev) => (prev === next ? prev : next));
    };

    sync();

    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme'],
    });

    const media =
      typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;
    const onMedia = () => sync();
    media?.addEventListener('change', onMedia);

    const onStorage = (event: StorageEvent) => {
      if (event.key === 'hero-theme' || event.key === 'bento-theme') sync();
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', onStorage);
    }

    return () => {
      observer.disconnect();
      media?.removeEventListener('change', onMedia);
      if (typeof window !== 'undefined') {
        window.removeEventListener('storage', onStorage);
      }
    };
  }, []);

  return [theme] as const;
};

/* -----------------------------
   Palette-aware UI (match UsersList)
----------------------------- */
function StatsCard({
  title,
  value,
  icon,
  onClick,
  className = '',
  palette,
}: {
  title: string;
  value: string;
  icon: React.ReactNode;
  onClick?: () => void;
  className?: string;
  palette: any;
}) {
  return (
    <div
      onClick={onClick}
      className={`rounded-3xl border p-6 cursor-pointer transition hover:shadow-xl ${palette.border} ${palette.card} ${className}`}
    >
      <div className="flex items-start justify-between">
        <div>
          <p className={`text-sm mb-2 ${palette.subtle}`}>{title}</p>
          <h3 className="text-3xl font-bold">{value}</h3>
        </div>
        <div className="p-3 rounded-xl bg-white/5">{icon}</div>
      </div>
    </div>
  );
}

function FormInput({
  label,
  type = 'text',
  value,
  onChange,
  placeholder,
  required = false,
  palette,
}: {
  label: string;
  type?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  palette: any;
}) {
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium">
        {label} {required && <span className="text-red-400">*</span>}
      </label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        className={`w-full px-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 focus:border-transparent transition border ${palette.border} bg-transparent text-current placeholder-white/60 dark:placeholder-white/60`}
      />
    </div>
  );
}

function FormSelect({
  label,
  value,
  onChange,
  options,
  required = false,
  palette,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  required?: boolean;
  palette: any;
}) {
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium">
        {label} {required && <span className="text-red-400">*</span>}
      </label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        className={`w-full px-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 focus:border-transparent transition border ${palette.border} bg-transparent text-current`}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} className="text-black">
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function ParkingSpotCard({
  spot,
  distance,
  onView,
  onDelete,
  onDirections,
  palette,
}: {
  spot: Spot;
  distance?: number;
  onView: () => void;
  onDelete: () => void;
  onDirections: () => void;
  palette: any;
}) {
  const distanceKm = distance ? (distance / 1000).toFixed(2) : null;

  const typeBadge = (type: string) => {
    switch (type) {
      case 'public':
        return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
      case 'permit':
        return 'bg-amber-500/15 text-amber-400 border-amber-500/30';
      case 'private':
        return 'bg-red-500/15 text-red-400 border-red-500/30';
      default:
        return 'bg-white/10 text-white border-white/20';
    }
  };

  return (
    <div className={`rounded-2xl p-6 border transition hover:shadow-lg group ${palette.border} ${palette.card}`}>
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center space-x-4 min-w-0 flex-1">
          <div className="p-3 rounded-xl bg-white/5 flex-shrink-0">
            <Car className="h-6 w-6" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-semibold truncate">{spot.name}</h3>
            {spot.address && (
              <div className={`flex items-center space-x-2 text-sm ${palette.subtle} mt-1`}>
                <MapPin className="h-4 w-4 flex-shrink-0" />
                <span className="break-words">{spot.address}</span>
              </div>
            )}
            {distanceKm && <p className={`text-xs mt-1 ${palette.subtle}`}>{distanceKm} km away</p>}
          </div>
        </div>
      </div>

      <div className="space-y-3 mb-4">
        <div className="flex items-center justify-between">
          <span className={`text-sm ${palette.subtle}`}>Type</span>
          <span className={`px-3 py-1 rounded-full text-xs font-medium border ${typeBadge(spot.type)}`}>
            {spot.type.charAt(0).toUpperCase() + spot.type.slice(1)}
          </span>
        </div>

        {spot.notes && (
          <div className="space-y-1">
            <span className={`text-sm ${palette.subtle}`}>Notes</span>
            <p className="text-sm bg-white/5 rounded-lg p-2">{spot.notes}</p>
          </div>
        )}
      </div>

      <div className={`flex space-x-2 pt-4 border-t ${palette.border}`}>
        <Button
          variant="ghost"
          size="sm"
          onClick={onView}
          className="flex-1 hover:bg-white/5"
          leftIcon={<Eye size={16} />}
        >
          View
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={onDirections}
          className="flex-1 hover:bg-white/5"
          leftIcon={<Navigation size={16} />}
        >
          Directions
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={onDelete}
          className="flex-1 text-red-400 hover:text-red-300 hover:bg-red-500/10"
          leftIcon={<Trash2 size={16} />}
        >
          Delete
        </Button>
      </div>
    </div>
  );
}

/* -----------------------------
   Leaflet helpers
----------------------------- */
const LocationSelector = ({ onClick }: { onClick: (ll: LatLng) => void }) => {
  useMapEvents({
    click(e) {
      onClick({ lat: e.latlng.lat, lng: e.latlng.lng });
    },
  });
  return null;
};

const RecenterMap = ({ position }: { position: LatLng | null }) => {
  const map = useMap();
  useEffect(() => {
    if (position) {
      map.setView([position.lat, position.lng], 14, { animate: true });
      map.invalidateSize();
    }
  }, [position, map]);
  return null;
};

/* -----------------------------
   Utility: Haversine distance (m)
----------------------------- */
function getDistanceMeters(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const hav =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(hav), Math.sqrt(1 - hav));
}

/* -----------------------------
   Page Component
----------------------------- */
export function ParkingManager() {
  const [theme] = useThemeSync();
  const [visible, setVisible] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);

  const [spots, setSpots] = useState<Spot[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [newSpot, setNewSpot] = useState<Omit<Spot, 'id' | 'created_at'>>({
    name: '',
    address: '',
    latitude: 0,
    longitude: 0,
    type: 'public',
    notes: '',
    added_by: null,
  });
  const [searchText, setSearchText] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchLocation, setSearchLocation] = useState<LatLng | null>(null);
  const [nearestSpots, setNearestSpots] = useState<Spot[]>([]);

  const mapRef = useRef<L.Map | null>(null);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const markerRefs = useRef<{ [key: string]: L.Marker }>({});

  // Palette (match UsersList/ManagerHome)
  const palette = useMemo(
    () =>
      theme === 'dark'
        ? {
            text: 'text-white',
            subtle: 'text-white/60',
            border: 'border-white/12',
            card: 'bg-white/6',
            accent: 'bg-white/12',
            glow: 'rgba(255,255,255,0.14)',
          }
        : {
            text: 'text-neutral-950',
            subtle: 'text-neutral-600',
            border: 'border-neutral-200/80',
            card: 'bg-neutral-100/80',
            accent: 'bg-neutral-100',
            glow: 'rgba(17,17,17,0.08)',
          },
    [theme]
  );

  /* Mount animations CSS once (match UsersList) */
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (document.getElementById(STYLE_ID)) return;

    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.innerHTML = `
      @keyframes hero3-intro {
        0% { opacity: 0; transform: translate3d(0, 64px, 0) scale(0.98); filter: blur(12px); }
        60% { filter: blur(0); }
        100% { opacity: 1; transform: translate3d(0, 0, 0) scale(1); filter: blur(0); }
      }
    `;
    document.head.appendChild(style);
    return () => {
      style.remove();
    };
  }, []);

  /* Reveal on view (match UsersList) */
  useEffect(() => {
    if (!sectionRef.current || typeof window === 'undefined') {
      setVisible(true);
      return;
    }
    const node = sectionRef.current;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
          }
        });
      },
      { threshold: 0.2 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  /* Fetch spots on mount */
  useEffect(() => {
    supabase
      .from('parking_spots')
      .select('*')
      .then(({ data, error }) => {
        if (error) toast.error('Failed to load parking spots');
        else setSpots(data || []);
      })
      .catch(() => toast.error('Failed to load parking spots'));
  }, []);

  /* Re-compute nearest 5 */
  useEffect(() => {
    if (!searchLocation) return setNearestSpots([]);
    const sorted = spots
      .map((s) => ({
        spot: s,
        distance: getDistanceMeters(searchLocation, { lat: s.latitude, lng: s.longitude }),
      }))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 5)
      .map(({ spot }) => spot);
    setNearestSpots(sorted);
  }, [searchLocation, spots]);

  /* Fix map blank & keep tiles fresh on resize/orientation/visibility */
  useEffect(() => {
    const invalidate = () => {
      if (mapRef.current && mapContainerRef.current) {
        const container = mapContainerRef.current;
        if (container.offsetWidth > 0 && container.offsetHeight > 0) {
          mapRef.current.invalidateSize();
          mapRef.current.eachLayer((layer: L.Layer) => {
            if (layer instanceof L.TileLayer) layer.redraw();
          });
        }
      }
    };
    const raf = requestAnimationFrame(() => invalidate());
    window.addEventListener('resize', invalidate);
    window.addEventListener('orientationchange', invalidate);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') invalidate();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', invalidate);
      window.removeEventListener('orientationchange', invalidate);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  /* Re-invalidate when form toggles */
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      if (mapRef.current) mapRef.current.invalidateSize();
    });
    return () => cancelAnimationFrame(raf);
  }, [showAdd]);

  /* Geocode */
  async function handleSearch() {
    if (!searchText.trim()) return toast.error('Please enter an address or postcode');
    setSearching(true);
    try {
      const r = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
          searchText.trim()
        )}&limit=1`
      );
      const [hit] = (await r.json()) as Array<{ lat: string; lon: string }>;
      if (!hit) return toast.error('Location not found');
      setSearchLocation({ lat: +hit.lat, lng: +hit.lon });
    } catch {
      toast.error('Geocoding failed');
    } finally {
      setSearching(false);
    }
  }

  /* Add new spot */
  async function handleSave() {
    if (!newSpot.name || !newSpot.latitude || !newSpot.longitude)
      return toast.error('Name and location are required');
    const { data, error } = await supabase
      .from('parking_spots')
      .insert(newSpot)
      .select('*')
      .single();
    if (error) return toast.error(error.message);
    setSpots((p) => [...p, data]);
    toast.success('Parking spot added');
    setNewSpot({
      name: '',
      address: '',
      latitude: 0,
      longitude: 0,
      type: 'public',
      notes: '',
      added_by: null,
    });
    setShowAdd(false);
  }

  /* Delete spot */
  async function handleDelete(id: string) {
    const { error } = await supabase.from('parking_spots').delete().eq('id', id);
    if (error) return toast.error('Failed to delete parking spot');
    setSpots((p) => p.filter((s) => s.id !== id));
    toast.success('Parking spot deleted');
  }

  /**
   * Open Google Maps with the given address or coordinates
   */
  function openGoogleMaps(spot: Spot) {
    let url: string;
    if (spot.address && spot.address.trim()) {
      // Use address if available
      const encoded = encodeURIComponent(spot.address.trim());
      url = `https://www.google.com/maps/search/?api=1&query=${encoded}`;
    } else {
      // Fallback to coordinates
      url = `https://www.google.com/maps/search/?api=1&query=${spot.latitude},${spot.longitude}`;
    }
    window.open(url, '_blank');
  }

  // Stats
  const totalSpots = spots.length;
  const publicSpots = spots.filter((s) => s.type === 'public').length;
  const permitSpots = spots.filter((s) => s.type === 'permit').length;
  const privateSpots = spots.filter((s) => s.type === 'private').length;

  return (
    <div className={`relative isolate min-h-screen w-full transition-colors duration-700 ${palette.text}`}>
      <section
        ref={sectionRef as any}
        className={`relative flex min-h-screen w-full flex-col gap-6 md:gap-8 px-6 py-12 transition-opacity duration-700 lg:px-16 xl:px-24 ${
          visible ? 'motion-safe:animate-[hero3-intro_1s_cubic-bezier(.22,.68,0,1)_forwards]' : 'opacity-0'
        }`}
      >
        {/* Header */}
        <header className={`rounded-3xl p-6 transition ${palette.card}`}>
          <div className="flex items-center justify-between">
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <span
                  className={`inline-flex items-center gap-2 rounded-full px-4 py-1 text-[10px] font-semibold uppercase tracking-[0.4em] ${palette.accent}`}
                >
                  <Shield className="h-4 w-4" />
                  Parking Management
                </span>
              </div>
            </div>
          </div>
        </header>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 -mt-2">
          <StatsCard title="Total Spots" value={totalSpots.toString()} icon={<Car className="h-6 w-6" />} palette={palette} />
          <StatsCard title="Public" value={publicSpots.toString()} icon={<Building2 className="h-6 w-6" />} palette={palette} />
          <StatsCard title="Permit Required" value={permitSpots.toString()} icon={<Navigation className="h-6 w-6" />} palette={palette} />
          <StatsCard title="Private" value={privateSpots.toString()} icon={<MapPin className="h-6 w-6" />} palette={palette} />
        </div>

        {/* Search & Controls */}
        <div className={`rounded-3xl border p-8 transition ${palette.border} ${palette.card}`}>
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between mb-6 space-y-4 lg:space-y-0">
            <div className="flex items-center space-x-3">
              <div className={`p-2 rounded-lg ${palette.accent}`}>
                <Search className="h-6 w-6" />
              </div>
              <h2 className="text-2xl font-bold">Location Search</h2>
            </div>

            <div className="flex flex-col sm:flex-row items-start sm:items-center space-y-3 sm:space-y-0 sm:space-x-4 w-full lg:w-auto">
              <div className="relative w-full sm:w-80">
                <Search className={`absolute left-3 top-1/2 -translate-y-1/2 ${palette.subtle}`} size={18} />
                <input
                  type="text"
                  placeholder="Enter Full Postcode..."
                  className={`pl-10 pr-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 transition border ${palette.border} bg-transparent w-full text-current placeholder-white/60 dark:placeholder-white/60`}
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                />
              </div>
              <Button variant="primary" onClick={handleSearch} disabled={searching} className="w-full sm:w-auto">
                {searching ? 'Searching...' : 'Find Location'}
              </Button>
              <Button
                variant="secondary"
                onClick={() => setShowAdd(!showAdd)}
                leftIcon={<Plus size={18} />}
                className="w-full sm:w-auto"
              >
                {showAdd ? 'Cancel' : 'Add New Parking Spot'}
              </Button>
            </div>
          </div>
        </div>

        {/* Nearest Spots */}
        {searchLocation && (
          <div className={`rounded-3xl border p-8 transition ${palette.border} ${palette.card}`}>
            <div className="flex items-center space-x-3 mb-6">
              <div className={`p-2 rounded-lg ${palette.accent}`}>
                <MapPin className="h-6 w-6" />
              </div>
              <h2 className="text-2xl font-bold">Nearest Parking Spots</h2>
            </div>

            {nearestSpots.length === 0 ? (
              <div className="text-center py-12">
                <Car className="h-16 w-16 mx-auto mb-4" />
                <h3 className="text-xl font-semibold mb-2">No parking spots nearby</h3>
                <p className={palette.subtle}>Try searching in a different area or add new parking spots.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {nearestSpots.map((spot) => {
                  const distance = getDistanceMeters(searchLocation, {
                    lat: spot.latitude,
                    lng: spot.longitude,
                  });
                  return (
                    <ParkingSpotCard
                      key={spot.id}
                      spot={spot}
                      distance={distance}
                      onView={() => {
                        mapRef.current?.setView([spot.latitude, spot.longitude], 16, { animate: true });
                        const marker = markerRefs.current[spot.id];
                        if (marker) marker.openPopup();
                      }}
                      onDirections={() => openGoogleMaps(spot)}
                      onDelete={() => handleDelete(spot.id)}
                      palette={palette}
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Add New Spot (inline form) */}
        {showAdd && (
          <div className={`rounded-3xl border p-8 transition ${palette.border} ${palette.card}`}>
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center space-x-3">
                <div className={`p-2 rounded-lg ${palette.accent}`}>
                  <Plus className="h-6 w-6" />
                </div>
                <h2 className="text-2xl font-bold">Add New Parking Spot</h2>
              </div>
              <Button
                variant="ghost"
                onClick={() => {
                  setShowAdd(false);
                  setNewSpot({
                    name: '',
                    address: '',
                    latitude: 0,
                    longitude: 0,
                    type: 'public',
                    notes: '',
                    added_by: null,
                  });
                }}
                leftIcon={<X size={18} />}
                className="hover:bg-white/5"
              >
                Cancel
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <FormInput
                  label="Spot Name"
                  value={newSpot.name}
                  onChange={(value) => setNewSpot((p) => ({ ...p, name: value }))}
                  placeholder="e.g. Main Office Parking"
                  required
                  palette={palette}
                />

                <FormInput
                  label="Address"
                  value={newSpot.address}
                  onChange={(value) => setNewSpot((p) => ({ ...p, address: value }))}
                  placeholder="e.g. 123 Example Street, City"
                  palette={palette}
                />

                <FormSelect
                  label="Parking Type"
                  value={newSpot.type}
                  onChange={(value) => setNewSpot((p) => ({ ...p, type: value as Spot['type'] }))}
                  options={[
                    { value: 'public', label: 'Public' },
                    { value: 'permit', label: 'Permit Required' },
                    { value: 'private', label: 'Private' },
                  ]}
                  required
                  palette={palette}
                />
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="block text-sm font-medium">Notes</label>
                  <textarea
                    value={newSpot.notes || ''}
                    onChange={(e) => setNewSpot((p) => ({ ...p, notes: e.target.value }))}
                    placeholder="Any special instructions or details..."
                    rows={4}
                    className={`w-full px-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 focus:border-transparent transition border ${palette.border} bg-transparent text-current placeholder-white/60 dark:placeholder-white/60 resize-none`}
                  />
                </div>

                <div className={`rounded-lg p-4 border ${palette.border} ${palette.card}`}>
                  <p className={`text-sm mb-2 ${palette.text}`}>
                    <strong>Location:</strong> Click anywhere on the map to set the parking spot location
                  </p>
                  <p className={`text-xs font-mono ${palette.subtle}`}>
                    Coordinates: {newSpot.latitude.toFixed(6)}, {newSpot.longitude.toFixed(6)}
                  </p>
                </div>

                <Button
                  variant="primary"
                  onClick={handleSave}
                  disabled={!newSpot.name || !newSpot.latitude}
                  className="w-full"
                  leftIcon={<Plus size={18} />}
                >
                  Add Parking Spot
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Map Section */}
        <div className={`rounded-3xl border p-8 transition ${palette.border} ${palette.card}`}>
          <div className="flex items-center space-x-3 mb-6">
            <div className={`p-2 rounded-lg ${palette.accent}`}>
              <Navigation className="h-6 w-6" />
            </div>
            <h2 className="text-2xl font-bold">Interactive Map</h2>
            {showAdd && (
              <div className="ml-auto">
                <div className="rounded-lg px-3 py-2 border border-amber-500/30 bg-amber-500/15">
                  <p className="text-amber-400 text-sm font-medium">
                    Click anywhere on the map to set parking spot location
                  </p>
                </div>
              </div>
            )}
          </div>

          <div
            ref={mapContainerRef}
            className="relative z-0 h-[70vh] rounded-xl overflow-hidden"
          >
            <MapContainer
              center={[51.509865, -0.118092]}
              zoom={11}
              style={{ height: '100%', width: '100%' }}
              whenCreated={(map) => {
                mapRef.current = map;
                map.scrollWheelZoom.enable();
                map.touchZoom.enable();
                setTimeout(() => map.invalidateSize(), 0);
              }}
              scrollWheelZoom={true}
              touchZoom={true}
              zoomControl={true}
            >
              <TileLayer
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                attribution='© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              />

              {/* Markers */}
              {spots.map((s) => (
                <Marker
                  key={s.id}
                  position={[s.latitude, s.longitude]}
                  icon={L.icon({
                    iconUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon.png',
                    shadowUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-shadow.png',
                    iconSize: [25, 41],
                    iconAnchor: [12, 41],
                  })}
                  ref={(ref: L.Marker | null) => {
                    if (ref) {
                      markerRefs.current[s.id] = ref;
                    }
                  }}
                >
                  <Popup>
                    {/* NOTE: Leaflet popups are light by default.
                        Keeping readable classes that look fine on both themes. */}
                    <div className="p-3 min-w-[220px]">
                      <h3 className="font-semibold mb-2"> {s.name} </h3>
                      <div className="space-y-2 text-sm">
                        <div className="flex items-center justify-between">
                          <span className="opacity-70">Type:</span>
                          <span
                            className={`px-2 py-1 rounded text-xs font-medium ${
                              s.type === 'public'
                                ? 'bg-emerald-100 text-emerald-800'
                                : s.type === 'permit'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-red-100 text-red-800'
                            }`}
                          >
                            {s.type.charAt(0).toUpperCase() + s.type.slice(1)}
                          </span>
                        </div>
                        {s.address && (
                          <div>
                            <span className="opacity-70">Address:</span>
                            <p className="mt-1">{s.address}</p>
                          </div>
                        )}
                        {s.notes && (
                          <div>
                            <span className="opacity-70">Notes:</span>
                            <p className="mt-1 italic">{s.notes}</p>
                          </div>
                        )}
                      </div>
                      <div className="mt-3 pt-3 border-t space-y-2">
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => openGoogleMaps(s)}
                          leftIcon={<Navigation size={14} />}
                          className="w-full"
                        >
                          Get Directions
                        </Button>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => handleDelete(s.id)}
                          leftIcon={<Trash2 size={14} />}
                          className="w-full bg-red-600 hover:bg-red-700"
                        >
                          Delete Spot
                        </Button>
                      </div>
                    </div>
                  </Popup>
                </Marker>
              ))}

              {searchLocation && <RecenterMap position={searchLocation} />}
              {showAdd && <LocationSelector onClick={(ll) => setNewSpot((p) => ({ ...p, latitude: ll.lat, longitude: ll.lng }))} />}
            </MapContainer>
          </div>
        </div>
      </section>
    </div>
  );
}

export default ParkingManager;