'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Commune,
  LEGAL,
  LISTING_PHOTO_MAX,
  LISTING_PHOTO_MIN,
  PropertyType,
  createListingSchema,
  type MyListing,
} from '@monbail/domain';
import { RequireAuth } from '@/components/require-auth';
import { Alert, Button, Card, Field, Input, Select } from '@/components/ui';
import { COMMUNE_LABEL, PROPERTY_TYPE_LABEL, formatXOF } from '@/lib/labels';
import { ApiError, useSession } from '@/lib/session';
import { uploadFile } from '@/lib/upload';

function NouvelleAnnonceInner() {
  const { user, authFetch } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [f, setF] = useState({
    titre: '',
    description: '',
    type: PropertyType.STUDIO as string,
    commune: Commune.COCODY as string,
    quartier: '',
    adresseDeclaree: '',
    reperes: '',
    lat: '',
    lng: '',
    surfaceM2: '',
    nombrePieces: '1',
    meuble: false,
    loyerMensuel: '',
    avanceDemandee: '',
    cautionDemandee: '',
    indivision: false,
    zoneNonDesservie: false,
    compteurCie: '',
    compteurSodeci: '',
    referenceFonciere: '',
  });
  const [photos, setPhotos] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = <K extends keyof typeof f>(key: K, value: (typeof f)[K]): void =>
    setF((prev) => ({ ...prev, [key]: value }));

  const loyer = Number(f.loyerMensuel) || 0;
  const plafond = loyer * LEGAL.MAX_AVANCE_MOIS;
  const kycOk = user?.kycStatus === 'VERIFIE';

  const geoloc = (): void => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      set('lat', pos.coords.latitude.toFixed(6));
      set('lng', pos.coords.longitude.toFixed(6));
    });
  };

  const disabled = useMemo(
    () => photos.length < LISTING_PHOTO_MIN || photos.length > LISTING_PHOTO_MAX || !kycOk,
    [photos.length, kycOk],
  );

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const keys: string[] = [];
      for (let i = 0; i < photos.length; i += 1) {
        setProgress(`Téléversement photo ${i + 1}/${photos.length}…`);
        keys.push(await uploadFile(authFetch, photos[i] as File, 'LISTING_PHOTO'));
      }
      setProgress('Envoi de l’annonce…');
      const payload = {
        titre: f.titre,
        description: f.description,
        type: f.type,
        commune: f.commune,
        quartier: f.quartier,
        adresseDeclaree: f.adresseDeclaree,
        reperes: f.reperes || undefined,
        geo: { lat: Number(f.lat), lng: Number(f.lng) },
        surfaceM2: Number(f.surfaceM2),
        nombrePieces: Number(f.nombrePieces),
        meuble: f.meuble,
        loyerMensuel: Number(f.loyerMensuel),
        avanceDemandee: Number(f.avanceDemandee),
        cautionDemandee: Number(f.cautionDemandee),
        indivision: f.indivision,
        zoneNonDesservie: f.zoneNonDesservie,
        compteurCie: f.compteurCie || undefined,
        compteurSodeci: f.compteurSodeci || undefined,
        referenceFonciere: f.referenceFonciere || undefined,
        photos: keys,
      };
      const parsed = createListingSchema.safeParse(payload);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        setError(`${issue?.message ?? 'Formulaire invalide'}`);
        return;
      }
      await authFetch<MyListing>('/listings', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      queryClient.invalidateQueries({ queryKey: ['listings', 'mine'] });
      router.push('/compte/annonces');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : (err as Error).message);
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  return (
    <main className="mx-auto max-w-2xl space-y-5 px-5 py-8">
      <div>
        <Link href="/compte/annonces" className="text-sm text-brand hover:underline">
          ← Mes annonces
        </Link>
        <h1 className="mt-1 text-2xl font-bold">Publier une annonce</h1>
        <p className="text-sm text-slate-600">
          Elle passe en modération avant d’être visible. Les photos sont filigranées automatiquement.
        </p>
      </div>

      {!kycOk && (
        <Alert tone="warning">
          Votre identité doit être vérifiée pour publier.{' '}
          <Link href="/compte/verification" className="font-medium underline">
            Vérifier maintenant
          </Link>
          .
        </Alert>
      )}

      <form onSubmit={submit} className="space-y-5">
        {error && <Alert tone="error">{error}</Alert>}

        <Card className="space-y-3">
          <Field label="Titre">
            <Input value={f.titre} onChange={(e) => set('titre', e.target.value)} placeholder="Studio meublé à Cocody Angré" />
          </Field>
          <Field label="Description">
            <textarea
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
              rows={4}
              value={f.description}
              onChange={(e) => set('description', e.target.value)}
              placeholder="État du bien, équipements, charges, environnement…"
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Type de bien">
              <Select value={f.type} onChange={(e) => set('type', e.target.value)}>
                {Object.values(PropertyType).map((t) => (
                  <option key={t} value={t}>
                    {PROPERTY_TYPE_LABEL[t]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Commune">
              <Select value={f.commune} onChange={(e) => set('commune', e.target.value)}>
                {Object.values(Commune).map((c) => (
                  <option key={c} value={c}>
                    {COMMUNE_LABEL[c]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Quartier">
              <Input value={f.quartier} onChange={(e) => set('quartier', e.target.value)} />
            </Field>
            <Field label="Repères (facultatif)">
              <Input value={f.reperes} onChange={(e) => set('reperes', e.target.value)} placeholder="Après la pharmacie X" />
            </Field>
          </div>
          <Field label="Adresse déclarée" hint="Îlot / lot / rue — indispensable">
            <Input value={f.adresseDeclaree} onChange={(e) => set('adresseDeclaree', e.target.value)} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <Field label="Latitude">
              <Input value={f.lat} onChange={(e) => set('lat', e.target.value)} placeholder="5.397" />
            </Field>
            <Field label="Longitude">
              <Input value={f.lng} onChange={(e) => set('lng', e.target.value)} placeholder="-3.983" />
            </Field>
            <Button type="button" variant="secondary" onClick={geoloc}>
              Ma position
            </Button>
          </div>
        </Card>

        <Card className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Surface (m²)">
              <Input type="number" value={f.surfaceM2} onChange={(e) => set('surfaceM2', e.target.value)} />
            </Field>
            <Field label="Nombre de pièces">
              <Input type="number" value={f.nombrePieces} onChange={(e) => set('nombrePieces', e.target.value)} />
            </Field>
            <label className="flex items-center gap-2 pt-6 text-sm text-slate-700">
              <input type="checkbox" checked={f.meuble} onChange={(e) => set('meuble', e.target.checked)} />
              Meublé
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Loyer mensuel (FCFA)">
              <Input type="number" value={f.loyerMensuel} onChange={(e) => set('loyerMensuel', e.target.value)} />
            </Field>
            <Field
              label="Avance (FCFA)"
              hint={loyer > 0 ? `Max légal : ${formatXOF(plafond)}` : `Max ${LEGAL.MAX_AVANCE_MOIS} mois`}
              error={
                Number(f.avanceDemandee) > plafond && loyer > 0
                  ? 'Dépasse le plafond légal'
                  : undefined
              }
            >
              <Input type="number" value={f.avanceDemandee} onChange={(e) => set('avanceDemandee', e.target.value)} />
            </Field>
            <Field
              label="Caution (FCFA)"
              hint={loyer > 0 ? `Max légal : ${formatXOF(plafond)}` : `Max ${LEGAL.MAX_CAUTION_MOIS} mois`}
              error={
                Number(f.cautionDemandee) > plafond && loyer > 0
                  ? 'Dépasse le plafond légal'
                  : undefined
              }
            >
              <Input type="number" value={f.cautionDemandee} onChange={(e) => set('cautionDemandee', e.target.value)} />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={f.indivision} onChange={(e) => set('indivision', e.target.checked)} />
            Bien détenu en indivision (succession)
          </label>
        </Card>

        <Card className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-700">Rattachement du bien</h2>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={f.zoneNonDesservie}
              onChange={(e) => set('zoneNonDesservie', e.target.checked)}
            />
            Quartier non encore desservi par la CIE/SODECI (aucun compteur)
          </label>
          {f.zoneNonDesservie ? (
            <Alert tone="info">
              L’annonce sera acceptée sur la base de l’adresse et de la position GPS. Elle restera au
              niveau « non vérifiée » jusqu’à une visite terrain. Une référence foncière reste
              recommandée si vous en avez une.
            </Alert>
          ) : (
            <p className="text-xs text-slate-500">Renseignez au moins un identifiant.</p>
          )}
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Compteur CIE">
              <Input value={f.compteurCie} onChange={(e) => set('compteurCie', e.target.value)} />
            </Field>
            <Field label="Compteur SODECI">
              <Input value={f.compteurSodeci} onChange={(e) => set('compteurSodeci', e.target.value)} />
            </Field>
            <Field label="Référence foncière">
              <Input
                value={f.referenceFonciere}
                onChange={(e) => set('referenceFonciere', e.target.value)}
                placeholder="Lot, ACD, titre foncier…"
              />
            </Field>
          </div>
        </Card>

        <Card className="space-y-2">
          <Field
            label={`Photos (${LISTING_PHOTO_MIN} à ${LISTING_PHOTO_MAX})`}
            hint="JPEG, PNG ou WebP. Elles seront filigranées avant publication."
          >
            <Input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setPhotos(Array.from(e.target.files ?? []))}
            />
          </Field>
          <p className="text-xs text-slate-500">{photos.length} photo(s) sélectionnée(s)</p>
        </Card>

        {progress && <p className="text-sm text-slate-500">{progress}</p>}
        <Button type="submit" loading={busy} disabled={disabled}>
          Envoyer en modération
        </Button>
      </form>
    </main>
  );
}

export default function NouvelleAnnoncePage() {
  return (
    <RequireAuth roles={['PROPRIETAIRE', 'GESTIONNAIRE']}>
      <NouvelleAnnonceInner />
    </RequireAuth>
  );
}
