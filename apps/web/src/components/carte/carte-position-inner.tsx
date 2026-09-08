'use client';

import 'leaflet/dist/leaflet.css';
import { useEffect } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { ABIDJAN_CENTER, type GeoPoint } from '@monbail/domain';

/** Repère SVG inline — évite les images de marqueur Leaflet cassées par le bundler. */
const PIN = L.divIcon({
  className: 'mb-carte-pin',
  html: `<svg width="30" height="42" viewBox="0 0 30 42" xmlns="http://www.w3.org/2000/svg">
    <path d="M15 0C6.7 0 0 6.7 0 15c0 10.5 13.4 25.6 14 26.2a1.3 1.3 0 0 0 2 0C16.6 40.6 30 25.5 30 15 30 6.7 23.3 0 15 0z" fill="#0f766e"/>
    <circle cx="15" cy="15" r="6" fill="#fff"/>
  </svg>`,
  iconSize: [30, 42],
  iconAnchor: [15, 42],
});

const round6 = (n: number): number => Math.round(n * 1e6) / 1e6;

function ClicPourPoser({ onChange }: { onChange: (g: GeoPoint) => void }) {
  useMapEvents({
    click: (e) => onChange({ lat: round6(e.latlng.lat), lng: round6(e.latlng.lng) }),
  });
  return null;
}

/** Recentre la carte quand la cible change (choix de commune, « Ma position », lien collé). */
function Recentrer({ cible }: { cible: { point: GeoPoint; zoom: number; cle: number } }) {
  const map = useMap();
  useEffect(() => {
    map.setView([cible.point.lat, cible.point.lng], cible.zoom);
  }, [cible.cle, cible.point.lat, cible.point.lng, cible.zoom, map]);
  return null;
}

export interface CartePositionInnerProps {
  value: GeoPoint | null;
  onChange: (geo: GeoPoint) => void;
  /** Cible de recentrage : incrémenter `cle` force le déplacement de la vue. */
  recentrage: { point: GeoPoint; zoom: number; cle: number };
}

export default function CartePositionInner({
  value,
  onChange,
  recentrage,
}: CartePositionInnerProps) {
  const centre = value ?? recentrage.point ?? ABIDJAN_CENTER;

  return (
    <MapContainer
      center={[centre.lat, centre.lng]}
      zoom={value ? 16 : 13}
      scrollWheelZoom={false}
      className="h-64 w-full rounded-lg"
      style={{ zIndex: 0 }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <ClicPourPoser onChange={onChange} />
      <Recentrer cible={recentrage} />
      {value && (
        <Marker
          position={[value.lat, value.lng]}
          icon={PIN}
          draggable
          eventHandlers={{
            dragend: (e) => {
              const p = e.target.getLatLng();
              onChange({ lat: round6(p.lat), lng: round6(p.lng) });
            },
          }}
        />
      )}
    </MapContainer>
  );
}
