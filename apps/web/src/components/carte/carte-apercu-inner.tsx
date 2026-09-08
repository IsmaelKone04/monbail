'use client';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { MapContainer, Marker, TileLayer } from 'react-leaflet';
import type { GeoPoint } from '@monbail/domain';

const PIN = L.divIcon({
  className: 'mb-carte-pin',
  html: `<svg width="30" height="42" viewBox="0 0 30 42" xmlns="http://www.w3.org/2000/svg">
    <path d="M15 0C6.7 0 0 6.7 0 15c0 10.5 13.4 25.6 14 26.2a1.3 1.3 0 0 0 2 0C16.6 40.6 30 25.5 30 15 30 6.7 23.3 0 15 0z" fill="#15803D"/>
    <circle cx="15" cy="15" r="6" fill="#fff"/>
  </svg>`,
  iconSize: [30, 42],
  iconAnchor: [15, 42],
});

export default function CarteApercuInner({ geo }: { geo: GeoPoint }) {
  return (
    <MapContainer
      center={[geo.lat, geo.lng]}
      zoom={15}
      scrollWheelZoom={false}
      dragging={false}
      doubleClickZoom={false}
      className="h-56 w-full rounded-lg"
      style={{ zIndex: 0 }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Marker position={[geo.lat, geo.lng]} icon={PIN} />
    </MapContainer>
  );
}
