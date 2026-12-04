import { useEffect, useRef } from 'react';
import L from 'leaflet';

export interface MapMarkerItem {
  id: string;
  complaintCode?: string;
  title: string;
  category?: string;
  status?: string;
  priority?: string;
  latitude: number;
  longitude: number;
  publicAreaLabel?: string;
}

interface CivicMapProps {
  markers?: MapMarkerItem[];
  center?: [number, number];
  zoom?: number;
  heightClass?: string;
  selectable?: boolean;
  selectedPosition?: [number, number] | null;
  onSelectPosition?: (lat: number, lng: number) => void;
  showHotspots?: boolean;
  onMarkerClick?: (item: MapMarkerItem) => void;
}

const CATEGORY_COLORS: Record<string, string> = {
  Potholes: '#D97706',
  'Road Damage': '#B45309',
  'Garbage Accumulation': '#4D7C0F',
  'Water Leakage': '#0284C7',
  'Blocked Drainage': '#0F766E',
  'Broken Streetlights': '#334155',
  'Damaged Footpaths': '#57534E',
  'Other Infrastructure Damage': '#146C43',
};

export function CivicMap({
  markers = [],
  center = [28.6139, 77.209],
  zoom = 12,
  heightClass = 'h-80',
  selectable = false,
  selectedPosition = null,
  onSelectPosition,
  showHotspots = false,
  onMarkerClick,
}: CivicMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const selectedMarkerRef = useRef<L.CircleMarker | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center,
      zoom,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handleClick = (e: L.LeafletMouseEvent) => {
      if (selectable && onSelectPosition) {
        onSelectPosition(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
      }
    };

    map.on('click', handleClick);
    return () => {
      map.off('click', handleClick);
    };
  }, [selectable, onSelectPosition]);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (showHotspots && markers.length >= 2) {
      markers.forEach((m) => {
        L.circle([m.latitude, m.longitude], {
          radius: 260,
          color: '#146C43',
          fillColor: '#146C43',
          fillOpacity: 0.08,
          weight: 1,
          dashArray: '4 4',
        }).addTo(group);
      });
    }

    markers.forEach((m) => {
      const color = CATEGORY_COLORS[m.category || ''] || '#146C43';
      const circle = L.circleMarker([m.latitude, m.longitude], {
        radius: 8,
        fillColor: color,
        color: '#111413',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.9,
      });

      const safePopup = `
        <div style="min-width:190px;font-family:'Plus Jakarta Sans',sans-serif;">
          <div style="font-family:'JetBrains Mono',monospace;font-size:11px;color:#57534E;">${m.complaintCode || ''}</div>
          <div style="font-weight:700;font-size:13px;color:#111413;margin:3px 0;">${m.title.replace(/</g, '&lt;')}</div>
          <div style="font-size:11px;color:#3F3F46;">${m.category || 'Issue'} · ${m.status || ''}</div>
          <div style="font-size:11px;color:#146C43;font-weight:600;margin-top:4px;">Area: ${(m.publicAreaLabel || 'Community Zone').replace(/</g, '&lt;')}</div>
        </div>
      `;
      circle.bindPopup(safePopup);
      if (onMarkerClick) {
        circle.on('click', () => onMarkerClick(m));
      }
      circle.addTo(group);
    });

    if (!selectable && markers.length > 0 && !selectedPosition) {
      const bounds = L.latLngBounds(markers.map((m) => [m.latitude, m.longitude] as [number, number]));
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [32, 32], maxZoom: 14 });
      }
    }
  }, [markers, showHotspots, selectable, selectedPosition, onMarkerClick]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (selectedMarkerRef.current) {
      selectedMarkerRef.current.remove();
      selectedMarkerRef.current = null;
    }

    if (selectedPosition) {
      selectedMarkerRef.current = L.circleMarker(selectedPosition, {
        radius: 10,
        fillColor: '#146C43',
        color: '#FFFFFF',
        weight: 3,
        fillOpacity: 1,
      }).addTo(map);
      map.setView(selectedPosition, Math.max(map.getZoom(), 14));
    }
  }, [selectedPosition]);

  return (
    <div className={`relative w-full overflow-hidden rounded-lg border border-black/10 bg-stone-200 ${heightClass}`}>
      <div ref={containerRef} className="h-full w-full" />
      {selectable && (
        <div className="pointer-events-none absolute bottom-3 left-3 z-[400] rounded-md border border-black/15 bg-white/95 px-2.5 py-1 text-[11px] font-medium text-[#111413] shadow-sm">
          Click anywhere on the map to pin exact issue coordinates
        </div>
      )}
    </div>
  );
}
