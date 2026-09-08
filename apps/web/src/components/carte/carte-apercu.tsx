'use client';

import dynamic from 'next/dynamic';
import { googleMapsSearchUrl, type GeoPoint } from '@monbail/domain';

const CarteApercuInner = dynamic(() => import('./carte-apercu-inner'), {
  ssr: false,
  loading: () => (
    <div className="flex h-56 w-full items-center justify-center rounded-lg bg-slate-100 text-sm text-slate-400">
      Chargement de la carte…
    </div>
  ),
});

/** Mini-carte en lecture seule + lien « ouvrir dans Google Maps ». */
export function CarteApercu({ geo }: { geo: GeoPoint }) {
  return (
    <div className="space-y-2">
      <CarteApercuInner geo={geo} />
      <a
        href={googleMapsSearchUrl(geo)}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-block text-sm font-medium text-brand hover:underline"
      >
        Ouvrir dans Google Maps ↗
      </a>
    </div>
  );
}
