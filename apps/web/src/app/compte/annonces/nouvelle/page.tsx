'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  CANCELLATION_POLICY_LABEL,
  CancellationPolicy,
  Commune,
  LEGAL,
  LISTING_PHOTO_MAX,
  LISTING_PHOTO_MIN,
  PropertyCategory,
  PropertyType,
  categorieDeType,
  courteDureeApplicable,
  createListingSchema,
  meubleApplicable,
  plafondsLegauxApplicables,
  regleDeType,
  typesDeCategorie,
  type MyListing,
} from '@monbail/domain';
import { CartePosition } from '@/components/carte/carte-position';
import { PrixSuggere } from '@/components/prix-suggere';
import { RequireAuth } from '@/components/require-auth';
import { Alert, Button, Card, Field, Input, Select } from '@/components/ui';
import {
  COMMUNE_LABEL,
  PROPERTY_CATEGORY_LABEL,
  PROPERTY_TYPE_LABEL,
  formatXOF,
} from '@/lib/labels';
import { ApiError, useSession } from '@/lib/session';
import { uploadFile } from '@/lib/upload';

function NouvelleAnnonceInner() {
  const { user, authFetch } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [f, setF] = useState({
    transactionType: 'LOCATION' as 'LOCATION' | 'VENTE' | 'COURTE_DUREE',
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
    prixVente: '',
    indivision: false,
    zoneNonDesservie: false,
    compteurCie: '',
    compteurSodeci: '',
    referenceFonciere: '',
    // Meublé courte durée
    cdTarifJournee: '',
    cdTarifDemiJournee: '',
    cdSejourMinNuits: '1',
    cdSejourMaxNuits: '',
    cdSejourProlongeSeuilNuits: '',
    cdSejourProlongeRemisePct: '',
    cdCapaciteVoyageurs: '2',
    cdHeureArriveeDebut: '14:00',
    cdHeureArriveeFin: '21:00',
    cdHeureDepart: '11:00',
    cdAnimaux: false,
    cdFumeur: false,
    cdMineurs: true,
    cdFetes: false,
    cdRegles: '',
    cdPolitique: CancellationPolicy.MODEREE as string,
  });
  const [photos, setPhotos] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = <K extends keyof typeof f>(key: K, value: (typeof f)[K]): void =>
    setF((prev) => ({ ...prev, [key]: value }));

  const isLocation = f.transactionType === 'LOCATION';
  const isVente = f.transactionType === 'VENTE';
  const isCourteDuree = f.transactionType === 'COURTE_DUREE';
  const propertyType = f.type as PropertyType;
  const categorie = categorieDeType(propertyType);
  const regle = regleDeType(propertyType);
  const meubleOk = meubleApplicable(f.transactionType, propertyType);
  const plafondsOk = plafondsLegauxApplicables(f.transactionType, propertyType);

  const loyer = Number(f.loyerMensuel) || 0;
  const plafond = loyer * LEGAL.MAX_AVANCE_MOIS;
  const kycOk = user?.kycStatus === 'VERIFIE';

  /** Bascule du type de transaction : nettoie les champs devenus hors sujet. */
  function setTransaction(next: 'LOCATION' | 'VENTE' | 'COURTE_DUREE'): void {
    setF((prev) => {
      const habitationOk = courteDureeApplicable(prev.type as PropertyType);
      return {
        ...prev,
        transactionType: next,
        // La courte durée exige un logement et est toujours meublée.
        type: next === 'COURTE_DUREE' && !habitationOk ? PropertyType.STUDIO : prev.type,
        meuble: next === 'COURTE_DUREE' ? true : next === 'VENTE' ? false : prev.meuble,
        loyerMensuel: next === 'LOCATION' ? prev.loyerMensuel : '',
        avanceDemandee: next === 'LOCATION' ? prev.avanceDemandee : '',
        cautionDemandee: next === 'LOCATION' ? prev.cautionDemandee : '',
        prixVente: next === 'VENTE' ? prev.prixVente : '',
      };
    });
  }

  function setType(next: string): void {
    const cat = categorieDeType(next as PropertyType);
    setF((prev) => ({
      ...prev,
      type: next,
      meuble: meubleApplicable(prev.transactionType, next as PropertyType) ? prev.meuble : false,
      nombrePieces: cat === PropertyCategory.TERRAIN ? '' : prev.nombrePieces || '1',
    }));
  }

  const geo =
    f.lat !== '' && f.lng !== '' && !Number.isNaN(Number(f.lat)) && !Number.isNaN(Number(f.lng))
      ? { lat: Number(f.lat), lng: Number(f.lng) }
      : null;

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
      if (!geo) {
        setError('Placez le bien sur la carte (ou collez un lien Google Maps).');
        return;
      }
      setProgress('Envoi de l’annonce…');
      const payload = {
        transactionType: f.transactionType,
        titre: f.titre,
        description: f.description,
        type: f.type,
        commune: f.commune,
        quartier: f.quartier,
        adresseDeclaree: f.adresseDeclaree,
        reperes: f.reperes || undefined,
        geo,
        surfaceM2: Number(f.surfaceM2),
        nombrePieces: regle.piecesRequises || f.nombrePieces ? Number(f.nombrePieces) : undefined,
        meuble: isCourteDuree ? true : meubleOk ? f.meuble : false,
        loyerMensuel: isLocation ? Number(f.loyerMensuel) : undefined,
        avanceDemandee: isLocation ? Number(f.avanceDemandee || 0) : undefined,
        cautionDemandee: isLocation ? Number(f.cautionDemandee || 0) : undefined,
        prixVente: isVente ? Number(f.prixVente) : undefined,
        courteDuree: isCourteDuree
          ? {
              tarifJournee: Number(f.cdTarifJournee),
              tarifDemiJournee: f.cdTarifDemiJournee ? Number(f.cdTarifDemiJournee) : undefined,
              sejourProlongeSeuilNuits: f.cdSejourProlongeSeuilNuits
                ? Number(f.cdSejourProlongeSeuilNuits)
                : undefined,
              sejourProlongeRemisePct: f.cdSejourProlongeRemisePct
                ? Number(f.cdSejourProlongeRemisePct)
                : undefined,
              sejourMinNuits: Number(f.cdSejourMinNuits || 1),
              sejourMaxNuits: f.cdSejourMaxNuits ? Number(f.cdSejourMaxNuits) : undefined,
              capaciteVoyageurs: Number(f.cdCapaciteVoyageurs || 1),
              heureArriveeDebut: f.cdHeureArriveeDebut,
              heureArriveeFin: f.cdHeureArriveeFin,
              heureDepart: f.cdHeureDepart,
              animauxAutorises: f.cdAnimaux,
              fumeurAutorise: f.cdFumeur,
              mineursAutorises: f.cdMineurs,
              fetesAutorisees: f.cdFetes,
              reglesComplementaires: f.cdRegles || undefined,
              politiqueAnnulation: f.cdPolitique,
            }
          : undefined,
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
          <Field label="Type de transaction">
            <div className="inline-flex flex-wrap gap-1 rounded-lg border border-slate-200 p-1 text-sm">
              {(
                [
                  ['LOCATION', 'Location'],
                  ['VENTE', 'Vente'],
                  ['COURTE_DUREE', 'Meublé courte durée'],
                ] as const
              ).map(([t, label]) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTransaction(t)}
                  className={`rounded-md px-4 py-1.5 font-medium transition ${
                    f.transactionType === t ? 'bg-brand text-white' : 'text-slate-600'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {isCourteDuree && (
              <p className="mt-1.5 text-xs text-slate-500">
                Fonctionnement de type hôtel : tarif à la journée, règlement intérieur, heures
                d’arrivée / départ, <strong>sans caution</strong>.
              </p>
            )}
          </Field>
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
              <Select value={f.type} onChange={(e) => setType(e.target.value)}>
                {(isCourteDuree
                  ? [PropertyCategory.HABITATION]
                  : Object.values(PropertyCategory)
                ).map((cat) => (
                  <optgroup key={cat} label={PROPERTY_CATEGORY_LABEL[cat]}>
                    {typesDeCategorie(cat).map((t) => (
                      <option key={t} value={t}>
                        {PROPERTY_TYPE_LABEL[t]}
                      </option>
                    ))}
                  </optgroup>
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
          <Field
            label="Position sur la carte"
            hint="Placez le bien précisément — sert à la recherche et à la détection des doublons"
          >
            <CartePosition
              value={geo}
              commune={f.commune as Commune}
              onChange={(g) => setF((prev) => ({ ...prev, lat: String(g.lat), lng: String(g.lng) }))}
            />
          </Field>
        </Card>

        <Card className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field
              label="Surface (m²)"
              hint={`Entre ${regle.surfaceMin} et ${regle.surfaceMax} m²`}
            >
              <Input type="number" value={f.surfaceM2} onChange={(e) => set('surfaceM2', e.target.value)} />
            </Field>
            {categorie !== PropertyCategory.TERRAIN && (
              <Field label={regle.piecesRequises ? 'Nombre de pièces' : 'Nombre de pièces (facultatif)'}>
                <Input type="number" value={f.nombrePieces} onChange={(e) => set('nombrePieces', e.target.value)} />
              </Field>
            )}
            {meubleOk && !isCourteDuree && (
              <label className="flex items-center gap-2 pt-6 text-sm text-slate-700">
                <input type="checkbox" checked={f.meuble} onChange={(e) => set('meuble', e.target.checked)} />
                Meublé
              </label>
            )}
          </div>

          {!isCourteDuree && (
            <PrixSuggere
              transactionType={f.transactionType}
              type={f.type}
              commune={f.commune}
              quartier={f.quartier}
              surfaceM2={Number(f.surfaceM2) || 0}
              montantSaisi={isLocation ? Number(f.loyerMensuel) || 0 : Number(f.prixVente) || 0}
              onUse={(montant) => set(isLocation ? 'loyerMensuel' : 'prixVente', String(montant))}
            />
          )}

          {isLocation ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Loyer mensuel (FCFA)">
                <Input type="number" value={f.loyerMensuel} onChange={(e) => set('loyerMensuel', e.target.value)} />
              </Field>
              <Field
                label="Avance (FCFA)"
                hint={
                  plafondsOk
                    ? loyer > 0
                      ? `Max légal : ${formatXOF(plafond)}`
                      : `Max ${LEGAL.MAX_AVANCE_MOIS} mois`
                    : 'Bail commercial : montant libre'
                }
                error={
                  plafondsOk && loyer > 0 && Number(f.avanceDemandee) > plafond
                    ? 'Dépasse le plafond légal'
                    : undefined
                }
              >
                <Input type="number" value={f.avanceDemandee} onChange={(e) => set('avanceDemandee', e.target.value)} />
              </Field>
              <Field
                label="Caution (FCFA)"
                hint={
                  plafondsOk
                    ? loyer > 0
                      ? `Max légal : ${formatXOF(plafond)}`
                      : `Max ${LEGAL.MAX_CAUTION_MOIS} mois`
                    : 'Bail commercial : montant libre'
                }
                error={
                  plafondsOk && loyer > 0 && Number(f.cautionDemandee) > plafond
                    ? 'Dépasse le plafond légal'
                    : undefined
                }
              >
                <Input type="number" value={f.cautionDemandee} onChange={(e) => set('cautionDemandee', e.target.value)} />
              </Field>
            </div>
          ) : isVente ? (
            <Field
              label="Prix de vente (FCFA)"
              hint="Une référence foncière (ACD, lettre d’attribution, titre foncier) est obligatoire pour une vente."
            >
              <Input type="number" value={f.prixVente} onChange={(e) => set('prixVente', e.target.value)} />
            </Field>
          ) : null}

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={f.indivision} onChange={(e) => set('indivision', e.target.checked)} />
            Bien détenu en indivision (succession)
          </label>
        </Card>

        {isCourteDuree && (
          <Card className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-700">Conditions du séjour</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Tarif / nuitée (FCFA)">
                <Input
                  type="number"
                  value={f.cdTarifJournee}
                  onChange={(e) => set('cdTarifJournee', e.target.value)}
                />
              </Field>
              <Field label="Tarif demi-journée (facultatif)">
                <Input
                  type="number"
                  value={f.cdTarifDemiJournee}
                  onChange={(e) => set('cdTarifDemiJournee', e.target.value)}
                />
              </Field>
              <Field label="Capacité (voyageurs)">
                <Input
                  type="number"
                  value={f.cdCapaciteVoyageurs}
                  onChange={(e) => set('cdCapaciteVoyageurs', e.target.value)}
                />
              </Field>
              <Field label="Séjour min. (nuits)">
                <Input
                  type="number"
                  value={f.cdSejourMinNuits}
                  onChange={(e) => set('cdSejourMinNuits', e.target.value)}
                />
              </Field>
              <Field label="Séjour max. (nuits, facultatif)">
                <Input
                  type="number"
                  value={f.cdSejourMaxNuits}
                  onChange={(e) => set('cdSejourMaxNuits', e.target.value)}
                />
              </Field>
              <div />
              <Field label="Séjour prolongé — seuil (nuits)" hint="Remise dès ce nombre de nuits">
                <Input
                  type="number"
                  value={f.cdSejourProlongeSeuilNuits}
                  onChange={(e) => set('cdSejourProlongeSeuilNuits', e.target.value)}
                />
              </Field>
              <Field label="Séjour prolongé — remise (%)">
                <Input
                  type="number"
                  value={f.cdSejourProlongeRemisePct}
                  onChange={(e) => set('cdSejourProlongeRemisePct', e.target.value)}
                />
              </Field>
              <div />
              <Field label="Arrivée à partir de">
                <Input
                  type="time"
                  value={f.cdHeureArriveeDebut}
                  onChange={(e) => set('cdHeureArriveeDebut', e.target.value)}
                />
              </Field>
              <Field label="Arrivée jusqu’à">
                <Input
                  type="time"
                  value={f.cdHeureArriveeFin}
                  onChange={(e) => set('cdHeureArriveeFin', e.target.value)}
                />
              </Field>
              <Field label="Départ avant">
                <Input
                  type="time"
                  value={f.cdHeureDepart}
                  onChange={(e) => set('cdHeureDepart', e.target.value)}
                />
              </Field>
            </div>

            <fieldset className="space-y-1.5">
              <legend className="text-xs font-medium text-slate-600">Règlement intérieur</legend>
              {(
                [
                  ['cdAnimaux', 'Animaux acceptés'],
                  ['cdFumeur', 'Fumeur autorisé'],
                  ['cdMineurs', 'Mineurs acceptés'],
                  ['cdFetes', 'Fêtes / événements autorisés'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={f[key] as boolean}
                    onChange={(e) => set(key, e.target.checked)}
                  />
                  {label}
                </label>
              ))}
            </fieldset>

            <Field label="Règles complémentaires (facultatif)">
              <textarea
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
                rows={3}
                value={f.cdRegles}
                onChange={(e) => set('cdRegles', e.target.value)}
                placeholder="Silence après 22 h, pas de visiteurs supplémentaires…"
              />
            </Field>

            <Field label="Politique d’annulation">
              <Select value={f.cdPolitique} onChange={(e) => set('cdPolitique', e.target.value)}>
                {Object.values(CancellationPolicy).map((p) => (
                  <option key={p} value={p}>
                    {CANCELLATION_POLICY_LABEL[p]}
                  </option>
                ))}
              </Select>
            </Field>
          </Card>
        )}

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
            <p className="text-xs text-slate-500">
              {isVente
                ? 'Pour une vente, la référence foncière est obligatoire.'
                : 'Renseignez au moins un identifiant.'}
            </p>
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
