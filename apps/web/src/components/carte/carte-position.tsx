'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import {
  COMMUNE_CENTROIDS,
  estEnCoteDivoire,
  geoResolveSchema,
  isShortMapLink,
  parseGeoFromText,
  type Commune,
  type GeoPoint,
  type GeoResolveResult,
} from '@monbail/domain';
import { Alert, Button, Input } from '@/components/ui';
import { ApiError, useSession } from '@/lib/session';

const CartePositionInner = dynamic(() => import('./carte-position-inner'), {
  ssr: false,
  loading: () => (
    <div className="flex h-64 w-full items-center justify-center rounded-lg bg-slate-100 text-sm text-slate-400">
      Chargement de la carte…
    </div>
  ),
});

export interface CartePositionProps {
  value: GeoPoint | null;
  onChange: (geo: GeoPoint) => void;
  /** Commune sélectionnée dans le formulaire — centre la carte au premier affichage. */
  commune: Commune;
}

/**
 * Saisie de la position d'un bien : carte cliquable + repère déplaçable, champ
 * « coller un lien Google Maps », bouton « Ma position ». Remplace les champs
 * latitude / longitude bruts, trop techniques pour la cible mobile.
 */
export function CartePosition({ value, onChange, commune }: CartePositionProps) {
  const { authFetch } = useSession();
  const [lien, setLien] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [recentrage, setRecentrage] = useState<{ point: GeoPoint; zoom: number; cle: number }>(
    () => ({ point: COMMUNE_CENTROIDS[commune], zoom: 13, cle: 0 }),
  );

  // Recentre sur la commune choisie tant qu'aucun repère n'a été posé.
  const communeRef = useRef(commune);
  useEffect(() => {
    if (communeRef.current === commune) return;
    communeRef.current = commune;
    if (!value) {
      setRecentrage((r) => ({ point: COMMUNE_CENTROIDS[commune], zoom: 13, cle: r.cle + 1 }));
    }
  }, [commune, value]);

  function poser(geo: GeoPoint, opts: { recentrer?: boolean } = {}): void {
    setErreur(null);
    onChange(geo);
    if (opts.recentrer) {
      setRecentrage((r) => ({ point: geo, zoom: 16, cle: r.cle + 1 }));
    }
    setInfo(
      estEnCoteDivoire(geo)
        ? null
        : 'La position pointée est hors de Côte d’Ivoire — vérifiez le repère.',
    );
  }

  async function coller(): Promise<void> {
    setErreur(null);
    setInfo(null);
    const parsed = geoResolveSchema.safeParse({ url: lien });
    if (!parsed.success) {
      setErreur(parsed.error.issues[0]?.message ?? 'Lien invalide');
      return;
    }

    const local = parseGeoFromText(parsed.data.url);
    if (local) {
      poser(local, { recentrer: true });
      return;
    }

    if (!isShortMapLink(parsed.data.url)) {
      setErreur(
        'Lien non reconnu. Depuis Google Maps : « Partager » → « Copier le lien », ou placez le repère à la main.',
      );
      return;
    }

    setBusy(true);
    try {
      const res = await authFetch<GeoResolveResult>('/geo/resoudre', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      poser(res.geo, { recentrer: true });
    } catch (e) {
      setErreur(
        e instanceof ApiError
          ? e.message
          : 'Impossible de résoudre ce lien. Placez le repère directement sur la carte.',
      );
    } finally {
      setBusy(false);
    }
  }

  function maPosition(): void {
    setErreur(null);
    if (!navigator.geolocation) {
      setErreur('Votre navigateur ne permet pas la géolocalisation.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => poser({ lat: pos.coords.latitude, lng: pos.coords.longitude }, { recentrer: true }),
      () => setErreur('Position non disponible. Autorisez la localisation ou placez le repère.'),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          value={lien}
          onChange={(e) => setLien(e.target.value)}
          placeholder="Coller un lien Google Maps (ou 5.3599, -3.9887)"
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void coller();
            }
          }}
        />
        <div className="flex gap-2">
          <Button type="button" variant="secondary" onClick={() => void coller()} loading={busy}>
            Localiser
          </Button>
          <Button type="button" variant="secondary" onClick={maPosition}>
            Ma position
          </Button>
        </div>
      </div>

      {erreur && <Alert tone="error">{erreur}</Alert>}
      {info && <Alert tone="warning">{info}</Alert>}

      <CartePositionInner value={value} onChange={(g) => poser(g)} recentrage={recentrage} />

      <p className="text-xs text-slate-500">
        {value
          ? `Repère posé : ${value.lat.toFixed(5)}, ${value.lng.toFixed(5)} — cliquez ou faites glisser pour ajuster.`
          : 'Cliquez sur la carte pour placer le bien, ou collez un lien Google Maps.'}
      </p>
    </div>
  );
}
