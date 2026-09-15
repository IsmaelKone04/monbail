'use client';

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
  NATURES_DE_BIEN,
  PropertyCategory,
  PropertyType,
  categorieDeType,
  createListingSchema,
  natureBienAutorisee,
  plandeSaisieAnnonce,
  typesDeCategorie,
  type MyListing,
  type TransactionType,
} from '@monbail/domain';
import { CartePosition } from '@/components/carte/carte-position';
import { PrixSuggere } from '@/components/prix-suggere';
import { Alert, Button, Card, CardTitle, Field, Input, Select, Textarea } from '@/components/ui';
import { cn } from '@/lib/cn';
import { COMMUNE_LABEL, PROPERTY_CATEGORY_LABEL, PROPERTY_TYPE_LABEL, formatXOF } from '@/lib/labels';
import { ApiError, useSession } from '@/lib/session';
import { uploadFile } from '@/lib/upload';

type Transaction = 'LOCATION' | 'VENTE' | 'COURTE_DUREE' | 'LOCATION_VENTE';

const ETAT_INITIAL = {
  transactionType: 'LOCATION' as Transaction,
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
  prixConvenu: '',
  partAchatPourcentage: '30',
  dureeOptionMois: '36',
  indivision: false,
  zoneNonDesservie: false,
  compteurCie: '',
  compteurSodeci: '',
  referenceFonciere: '',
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
};

type Etat = typeof ETAT_INITIAL;

const CATEGORIES: PropertyCategory[] = [
  PropertyCategory.HABITATION,
  PropertyCategory.TERRAIN,
  PropertyCategory.COMMERCE,
];

const TRANSACTIONS: { cle: Transaction; label: string }[] = [
  { cle: 'LOCATION', label: 'Louer' },
  { cle: 'VENTE', label: 'Vendre' },
  { cle: 'COURTE_DUREE', label: 'Courte durée' },
  { cle: 'LOCATION_VENTE', label: 'Louer avec option d’achat' },
];

const CHECKBOX = 'h-4 w-4 shrink-0 rounded-[5px] border-ink/20 text-brand focus:ring-brand/30';

export function FormulaireAnnonce({ peutPublier = true }: { peutPublier?: boolean }) {
  const { authFetch } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [f, setF] = useState<Etat>(ETAT_INITIAL);
  const [etape, setEtape] = useState(0);
  const [photos, setPhotos] = useState<File[]>([]);
  const [video, setVideo] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = <K extends keyof Etat>(key: K, value: Etat[K]): void =>
    setF((prev) => ({ ...prev, [key]: value }));

  const propertyType = f.type as PropertyType;
  const categorie = categorieDeType(propertyType);
  const plan = useMemo(
    () => plandeSaisieAnnonce(f.transactionType as TransactionType, propertyType),
    [f.transactionType, propertyType],
  );
  const isLocation = f.transactionType === 'LOCATION';
  const isVente = f.transactionType === 'VENTE';
  const isCourteDuree = f.transactionType === 'COURTE_DUREE';
  const isLocationVente = f.transactionType === 'LOCATION_VENTE';

  const loyer = Number(f.loyerMensuel) || 0;
  const plafond = loyer * LEGAL.MAX_AVANCE_MOIS;

  const geo =
    f.lat !== '' && f.lng !== '' && !Number.isNaN(Number(f.lat)) && !Number.isNaN(Number(f.lng))
      ? { lat: Number(f.lat), lng: Number(f.lng) }
      : null;

  /** Choix d'une nature de bien (transaction + catégorie) : remet à zéro ce qui devient hors sujet. */
  function choisirNature(transaction: Transaction, cat: PropertyCategory): void {
    const nature = NATURES_DE_BIEN.find(
      (n) => n.transactionType === transaction && n.categorie === cat,
    );
    const type = nature?.typeParDefaut ?? typesDeCategorie(cat)[0] ?? PropertyType.STUDIO;
    const gardeBailleeAvanceCaution = transaction === 'LOCATION' || transaction === 'LOCATION_VENTE';
    setF((prev) => ({
      ...prev,
      transactionType: transaction,
      type,
      meuble:
        transaction === 'COURTE_DUREE' ? true : transaction === 'VENTE' || transaction === 'LOCATION_VENTE' ? false : prev.meuble,
      nombrePieces: cat === PropertyCategory.HABITATION ? prev.nombrePieces || '1' : '',
      loyerMensuel: gardeBailleeAvanceCaution ? prev.loyerMensuel : '',
      avanceDemandee: gardeBailleeAvanceCaution ? prev.avanceDemandee : '',
      cautionDemandee: gardeBailleeAvanceCaution ? prev.cautionDemandee : '',
      prixVente: transaction === 'VENTE' ? prev.prixVente : '',
      prixConvenu: transaction === 'LOCATION_VENTE' ? prev.prixConvenu : '',
      partAchatPourcentage: transaction === 'LOCATION_VENTE' ? prev.partAchatPourcentage : '30',
      dureeOptionMois: transaction === 'LOCATION_VENTE' ? prev.dureeOptionMois : '36',
    }));
  }

  function choisirType(next: string): void {
    const cat = categorieDeType(next as PropertyType);
    setF((prev) => ({
      ...prev,
      type: next,
      meuble:
        prev.transactionType === 'COURTE_DUREE'
          ? true
          : cat === PropertyCategory.HABITATION && prev.transactionType === 'LOCATION'
            ? prev.meuble
            : false,
      nombrePieces: cat === PropertyCategory.HABITATION ? prev.nombrePieces || '1' : '',
    }));
  }

  // ── Validation par étape ─────────────────────────────────────────────────

  function erreurEtape(cle: string): string | null {
    switch (cle) {
      case 'nature':
        return natureBienAutorisee(f.transactionType as TransactionType, categorie)
          ? null
          : 'Cette combinaison n’est pas proposée.';
      case 'bien': {
        if (f.titre.trim().length < 8) return 'Le titre doit faire au moins 8 caractères.';
        if (f.description.trim().length < 20) return 'Décrivez le bien en quelques phrases (20 caractères min).';
        const s = Number(f.surfaceM2);
        if (!s || s < plan.surfaceMin || s > plan.surfaceMax) {
          return `Surface ${plan.surfaceLabel} attendue entre ${plan.surfaceMin} et ${plan.surfaceMax} m².`;
        }
        if (plan.piecesRequises && (!f.nombrePieces || Number(f.nombrePieces) < 1)) {
          return 'Indiquez le nombre de pièces.';
        }
        return null;
      }
      case 'localisation':
        if (f.quartier.trim().length < 2) return 'Indiquez le quartier.';
        if (f.adresseDeclaree.trim().length < 5) return 'Adresse trop imprécise.';
        if (!geo) return 'Placez le bien sur la carte (ou collez un lien Google Maps).';
        return null;
      case 'conditions':
        if (isLocation) {
          if (!f.loyerMensuel) return 'Indiquez le loyer mensuel.';
          if (plan.plafondsLegaux && loyer > 0) {
            if (Number(f.avanceDemandee) > plafond) return 'L’avance dépasse le plafond légal (2 mois).';
            if (Number(f.cautionDemandee) > plafond) return 'La caution dépasse le plafond légal (2 mois).';
          }
          return null;
        }
        if (isVente) return f.prixVente ? null : 'Indiquez le prix de vente.';
        if (isLocationVente) {
          if (!f.loyerMensuel) return 'Indiquez la mensualité.';
          if (plan.plafondsLegaux && loyer > 0) {
            if (Number(f.avanceDemandee) > plafond) return 'L’avance dépasse le plafond légal (2 mois).';
            if (Number(f.cautionDemandee) > plafond) return 'La caution dépasse le plafond légal (2 mois).';
          }
          if (!f.prixConvenu) return 'Indiquez le prix d’achat convenu.';
          if (!f.partAchatPourcentage || Number(f.partAchatPourcentage) < 1) {
            return 'Indiquez la part de chaque mensualité créditée vers le prix d’achat.';
          }
          if (!f.dureeOptionMois || Number(f.dureeOptionMois) < 1) {
            return 'Indiquez la durée de l’option d’achat.';
          }
          return null;
        }
        if (isCourteDuree) {
          if (!f.cdTarifJournee) return 'Indiquez le tarif à la nuitée.';
          if (!f.cdCapaciteVoyageurs || Number(f.cdCapaciteVoyageurs) < 1) return 'Indiquez la capacité.';
          const seuil = f.cdSejourProlongeSeuilNuits !== '';
          const remise = f.cdSejourProlongeRemisePct !== '';
          if (seuil !== remise) return 'Renseignez le seuil ET la remise de séjour prolongé, ou aucun.';
        }
        return null;
      case 'rattachement':
        if (plan.referenceFonciereObligatoire && !f.referenceFonciere.trim()) {
          return 'Une référence foncière est obligatoire pour une vente.';
        }
        if (
          !f.zoneNonDesservie &&
          !f.compteurCie.trim() &&
          !f.compteurSodeci.trim() &&
          !f.referenceFonciere.trim()
        ) {
          return 'Renseignez au moins un rattachement, ou cochez « quartier non desservi ».';
        }
        return null;
      case 'photos':
        if (photos.length < LISTING_PHOTO_MIN) return `Ajoutez au moins ${LISTING_PHOTO_MIN} photos.`;
        if (photos.length > LISTING_PHOTO_MAX) return `${LISTING_PHOTO_MAX} photos maximum.`;
        return null;
      default:
        return null;
    }
  }

  const etapeCourante = plan.etapes[etape];
  const erreurCourante = etapeCourante ? erreurEtape(etapeCourante.cle) : null;
  const derniereEtape = etape === plan.etapes.length - 1;

  function suivant(): void {
    setError(null);
    if (erreurCourante) {
      setError(erreurCourante);
      return;
    }
    setEtape((e) => Math.min(e + 1, plan.etapes.length - 1));
  }

  function precedent(): void {
    setError(null);
    setEtape((e) => Math.max(e - 1, 0));
  }

  function construirePayload(keys: string[], videoKey: string | undefined) {
    return {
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
      nombrePieces: plan.piecesRequises || f.nombrePieces ? Number(f.nombrePieces) : undefined,
      meuble: isCourteDuree ? true : plan.meubleAutorise ? f.meuble : false,
      loyerMensuel: isLocation || isLocationVente ? Number(f.loyerMensuel) : undefined,
      avanceDemandee: isLocation || isLocationVente ? Number(f.avanceDemandee || 0) : undefined,
      cautionDemandee: isLocation || isLocationVente ? Number(f.cautionDemandee || 0) : undefined,
      prixVente: isVente ? Number(f.prixVente) : undefined,
      prixConvenu: isLocationVente ? Number(f.prixConvenu) : undefined,
      partAchatPourcentage: isLocationVente ? Number(f.partAchatPourcentage) : undefined,
      dureeOptionMois: isLocationVente ? Number(f.dureeOptionMois) : undefined,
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
      video: videoKey,
    };
  }

  async function envoyer(): Promise<void> {
    setError(null);
    // Toutes les étapes doivent être valides.
    for (const e of plan.etapes) {
      const err = erreurEtape(e.cle);
      if (err) {
        setError(err);
        setEtape(plan.etapes.findIndex((x) => x.cle === e.cle));
        return;
      }
    }
    setBusy(true);
    try {
      const keys: string[] = [];
      for (let i = 0; i < photos.length; i += 1) {
        setProgress(`Téléversement photo ${i + 1}/${photos.length}…`);
        keys.push(await uploadFile(authFetch, photos[i] as File, 'LISTING_PHOTO'));
      }
      let videoKey: string | undefined;
      if (video) {
        setProgress('Téléversement de la vidéo…');
        videoKey = await uploadFile(authFetch, video, 'LISTING_VIDEO');
      }
      setProgress('Envoi de l’annonce…');
      const parsed = createListingSchema.safeParse(construirePayload(keys, videoKey));
      if (!parsed.success) {
        setError(parsed.error.issues[0]?.message ?? 'Formulaire invalide');
        return;
      }
      await authFetch<MyListing>('/listings', { method: 'POST', body: JSON.stringify(parsed.data) });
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
    <div className="space-y-5">
      {/* Progression */}
      <ol className="flex flex-wrap gap-1.5 text-xs">
        {plan.etapes.map((e, i) => (
          <li key={e.cle}>
            <button
              type="button"
              onClick={() => i < etape && setEtape(i)}
              disabled={i > etape}
              className={cn(
                'rounded-full px-3 py-1 font-medium transition-colors duration-fast ease-out',
                i === etape
                  ? 'bg-ink text-surface'
                  : i < etape
                    ? 'bg-brand-light text-brand-dark hover:bg-brand-light/70'
                    : 'bg-sunken text-faint',
              )}
            >
              {i + 1}. {e.titre}
            </button>
          </li>
        ))}
      </ol>

      {error && <Alert tone="error">{error}</Alert>}

      <Card className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-lg font-medium tracking-tight text-ink">{etapeCourante?.titre}</h2>
          <p className="text-sm text-muted">{etapeCourante?.description}</p>
        </div>

        {etapeCourante?.cle === 'nature' && (
          <div className="space-y-4">
            <Field label="Je veux…">
              <div className="inline-flex flex-wrap gap-1 rounded-full bg-sunken p-1 text-sm">
                {TRANSACTIONS.map((t) => (
                  <button
                    key={t.cle}
                    type="button"
                    onClick={() =>
                      choisirNature(
                        t.cle,
                        t.cle === 'COURTE_DUREE' || t.cle === 'LOCATION_VENTE'
                          ? PropertyCategory.HABITATION
                          : categorie,
                      )
                    }
                    className={cn(
                      'rounded-full px-4 py-1.5 font-medium transition-colors duration-fast ease-out',
                      f.transactionType === t.cle
                        ? 'bg-surface text-ink shadow-xs'
                        : 'text-muted hover:text-ink',
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </Field>

            <Field label="Type de bien">
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map((cat) => {
                  const ok = natureBienAutorisee(f.transactionType as TransactionType, cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      disabled={!ok}
                      onClick={() => choisirNature(f.transactionType, cat)}
                      className={cn(
                        'rounded-sm px-3 py-2 text-sm font-medium ring-1 ring-inset transition-colors duration-fast ease-out',
                        categorie === cat && ok
                          ? 'bg-brand-light text-brand-dark ring-brand/25'
                          : ok
                            ? 'bg-surface text-muted ring-ink/[0.09] hover:text-ink hover:ring-ink/[0.16]'
                            : 'cursor-not-allowed bg-surface text-faint ring-ink/[0.05]',
                      )}
                    >
                      {PROPERTY_CATEGORY_LABEL[cat]}
                    </button>
                  );
                })}
              </div>
            </Field>

            <Field label="Précisez">
              <Select value={f.type} onChange={(e) => choisirType(e.target.value)}>
                {typesDeCategorie(categorie).map((t) => (
                  <option key={t} value={t}>
                    {PROPERTY_TYPE_LABEL[t]}
                  </option>
                ))}
              </Select>
            </Field>

            {isCourteDuree && (
              <Alert tone="info">
                Location meublée à la nuitée, fonctionnement de type hôtel : tarif à la journée,
                règlement intérieur, heures d’arrivée / départ, <strong>sans caution</strong>.
              </Alert>
            )}
            {isLocationVente && (
              <Alert tone="info">
                Bail classique (loyer, avance, caution) dont une part de chaque mensualité est
                créditée vers un prix d’achat convenu. Si l’option n’est pas levée à temps, cette
                part créditée <strong>reste acquise au bailleur</strong> — elle n’est pas remboursée.
              </Alert>
            )}
          </div>
        )}

        {etapeCourante?.cle === 'bien' && (
          <div className="space-y-3">
            <Field label="Titre">
              <Input
                value={f.titre}
                onChange={(e) => set('titre', e.target.value)}
                placeholder="Studio meublé à Cocody Angré"
              />
            </Field>
            <Field label="Description">
              <Textarea
                rows={4}
                value={f.description}
                onChange={(e) => set('description', e.target.value)}
                placeholder="État du bien, équipements, charges, environnement…"
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={`Surface ${plan.surfaceLabel} (m²)`} hint={`Entre ${plan.surfaceMin} et ${plan.surfaceMax} m²`}>
                <Input type="number" value={f.surfaceM2} onChange={(e) => set('surfaceM2', e.target.value)} />
              </Field>
              {plan.piecesRequises && (
                <Field label="Nombre de pièces">
                  <Input type="number" value={f.nombrePieces} onChange={(e) => set('nombrePieces', e.target.value)} />
                </Field>
              )}
              {plan.meubleAutorise && !plan.meubleForce && (
                <label className="flex items-center gap-2 pt-6 text-sm text-ink">
                  <input
                    type="checkbox"
                    className={CHECKBOX}
                    checked={f.meuble}
                    onChange={(e) => set('meuble', e.target.checked)}
                  />
                  Meublé
                </label>
              )}
            </div>
            {plan.meubleForce && (
              <p className="text-xs text-muted">La courte durée est toujours meublée.</p>
            )}
            <label className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                className={CHECKBOX}
                checked={f.indivision}
                onChange={(e) => set('indivision', e.target.checked)}
              />
              Bien détenu en indivision (succession)
            </label>
          </div>
        )}

        {etapeCourante?.cle === 'localisation' && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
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
            </div>
            <Field label="Adresse déclarée" hint="Îlot / lot / rue — indispensable">
              <Input value={f.adresseDeclaree} onChange={(e) => set('adresseDeclaree', e.target.value)} />
            </Field>
            <Field label="Repères (facultatif)">
              <Input
                value={f.reperes}
                onChange={(e) => set('reperes', e.target.value)}
                placeholder="Après la pharmacie X"
              />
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
          </div>
        )}

        {etapeCourante?.cle === 'conditions' && isLocation && (
          <div className="space-y-3">
            <PrixSuggere
              transactionType={f.transactionType}
              type={f.type}
              commune={f.commune}
              quartier={f.quartier}
              surfaceM2={Number(f.surfaceM2) || 0}
              montantSaisi={Number(f.loyerMensuel) || 0}
              onUse={(m) => set('loyerMensuel', String(m))}
            />
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Loyer mensuel (FCFA)">
                <Input type="number" value={f.loyerMensuel} onChange={(e) => set('loyerMensuel', e.target.value)} />
              </Field>
              <Field
                label="Avance (FCFA)"
                hint={
                  plan.plafondsLegaux
                    ? loyer > 0
                      ? `Max légal : ${formatXOF(plafond)}`
                      : `Max ${LEGAL.MAX_AVANCE_MOIS} mois`
                    : 'Bail commercial : montant libre'
                }
                error={
                  plan.plafondsLegaux && loyer > 0 && Number(f.avanceDemandee) > plafond
                    ? 'Dépasse le plafond légal'
                    : undefined
                }
              >
                <Input type="number" value={f.avanceDemandee} onChange={(e) => set('avanceDemandee', e.target.value)} />
              </Field>
              <Field
                label="Caution (FCFA)"
                hint={
                  plan.plafondsLegaux
                    ? loyer > 0
                      ? `Max légal : ${formatXOF(plafond)}`
                      : `Max ${LEGAL.MAX_CAUTION_MOIS} mois`
                    : 'Bail commercial : montant libre'
                }
                error={
                  plan.plafondsLegaux && loyer > 0 && Number(f.cautionDemandee) > plafond
                    ? 'Dépasse le plafond légal'
                    : undefined
                }
              >
                <Input type="number" value={f.cautionDemandee} onChange={(e) => set('cautionDemandee', e.target.value)} />
              </Field>
            </div>
          </div>
        )}

        {etapeCourante?.cle === 'conditions' && isVente && (
          <div className="space-y-3">
            <PrixSuggere
              transactionType={f.transactionType}
              type={f.type}
              commune={f.commune}
              quartier={f.quartier}
              surfaceM2={Number(f.surfaceM2) || 0}
              montantSaisi={Number(f.prixVente) || 0}
              onUse={(m) => set('prixVente', String(m))}
            />
            <Field
              label="Prix de vente (FCFA)"
              hint="La négociation se fait ensuite via la messagerie sécurisée."
            >
              <Input type="number" value={f.prixVente} onChange={(e) => set('prixVente', e.target.value)} />
            </Field>
          </div>
        )}

        {etapeCourante?.cle === 'conditions' && isLocationVente && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Loyer mensuel (FCFA)">
                <Input type="number" value={f.loyerMensuel} onChange={(e) => set('loyerMensuel', e.target.value)} />
              </Field>
              <Field
                label="Avance (FCFA)"
                hint={loyer > 0 ? `Max légal : ${formatXOF(plafond)}` : `Max ${LEGAL.MAX_AVANCE_MOIS} mois`}
                error={loyer > 0 && Number(f.avanceDemandee) > plafond ? 'Dépasse le plafond légal' : undefined}
              >
                <Input type="number" value={f.avanceDemandee} onChange={(e) => set('avanceDemandee', e.target.value)} />
              </Field>
              <Field
                label="Caution (FCFA)"
                hint={loyer > 0 ? `Max légal : ${formatXOF(plafond)}` : `Max ${LEGAL.MAX_CAUTION_MOIS} mois`}
                error={loyer > 0 && Number(f.cautionDemandee) > plafond ? 'Dépasse le plafond légal' : undefined}
              >
                <Input type="number" value={f.cautionDemandee} onChange={(e) => set('cautionDemandee', e.target.value)} />
              </Field>
            </div>
            <BlocLocationVente f={f} set={set} />
          </div>
        )}

        {etapeCourante?.cle === 'conditions' && isCourteDuree && (
          <BlocSejour f={f} set={set} />
        )}

        {etapeCourante?.cle === 'rattachement' && (
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                className={CHECKBOX}
                checked={f.zoneNonDesservie}
                onChange={(e) => set('zoneNonDesservie', e.target.checked)}
              />
              Quartier non encore desservi par la CIE/SODECI (aucun compteur)
            </label>
            {f.zoneNonDesservie ? (
              <Alert tone="info">
                L’annonce sera acceptée sur la base de l’adresse et de la position GPS. Elle restera
                au niveau « non vérifiée » jusqu’à une visite terrain.
              </Alert>
            ) : (
              <p className="text-xs text-muted">
                {plan.referenceFonciereObligatoire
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
              <Field label={`Référence foncière${plan.referenceFonciereObligatoire ? '' : ' (facultatif)'}`}>
                <Input
                  value={f.referenceFonciere}
                  onChange={(e) => set('referenceFonciere', e.target.value)}
                  placeholder="Lot, ACD, titre foncier…"
                />
              </Field>
            </div>
          </div>
        )}

        {etapeCourante?.cle === 'photos' && (
          <div className="space-y-3">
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
            <p className="text-xs text-muted">{photos.length} photo(s) sélectionnée(s)</p>
            <Field
              label="Vidéo de visite (facultative)"
              hint="MP4, MOV ou WebM, 3 minutes maximum. Elle sera filigranée avant publication."
            >
              <Input
                type="file"
                accept="video/mp4,video/quicktime,video/webm"
                onChange={(e) => setVideo(e.target.files?.[0] ?? null)}
              />
            </Field>
            {video && (
              <p className="text-xs text-muted">
                {video.name} ({(video.size / (1024 * 1024)).toFixed(1)} Mo)
              </p>
            )}
            <Recapitulatif f={f} photos={photos.length} video={Boolean(video)} plan={plan} />
            {progress && <p className="text-sm text-muted">{progress}</p>}
          </div>
        )}
      </Card>

      <div className="flex items-center justify-between">
        <Button variant="ghost" onClick={precedent} disabled={etape === 0 || busy}>
          ← Précédent
        </Button>
        {derniereEtape ? (
          <Button variant="brand" onClick={envoyer} loading={busy} disabled={!peutPublier}>
            Envoyer en modération
          </Button>
        ) : (
          <Button onClick={suivant} disabled={busy}>
            Suivant →
          </Button>
        )}
      </div>
    </div>
  );
}

// ── Sous-composants ────────────────────────────────────────────────────────

function BlocSejour({
  f,
  set,
}: {
  f: Etat;
  set: <K extends keyof Etat>(key: K, value: Etat[K]) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Tarif / nuitée (FCFA)">
          <Input type="number" value={f.cdTarifJournee} onChange={(e) => set('cdTarifJournee', e.target.value)} />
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
          <Input type="number" value={f.cdSejourMinNuits} onChange={(e) => set('cdSejourMinNuits', e.target.value)} />
        </Field>
        <Field label="Séjour max. (nuits, facultatif)">
          <Input type="number" value={f.cdSejourMaxNuits} onChange={(e) => set('cdSejourMaxNuits', e.target.value)} />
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
          <Input type="time" value={f.cdHeureArriveeDebut} onChange={(e) => set('cdHeureArriveeDebut', e.target.value)} />
        </Field>
        <Field label="Arrivée jusqu’à">
          <Input type="time" value={f.cdHeureArriveeFin} onChange={(e) => set('cdHeureArriveeFin', e.target.value)} />
        </Field>
        <Field label="Départ avant">
          <Input type="time" value={f.cdHeureDepart} onChange={(e) => set('cdHeureDepart', e.target.value)} />
        </Field>
      </div>

      <fieldset className="space-y-1.5">
        <legend className="text-xs font-medium text-muted">Règlement intérieur</legend>
        {(
          [
            ['cdAnimaux', 'Animaux acceptés'],
            ['cdFumeur', 'Fumeur autorisé'],
            ['cdMineurs', 'Mineurs acceptés'],
            ['cdFetes', 'Fêtes / événements autorisés'],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              className={CHECKBOX}
              checked={f[key]}
              onChange={(e) => set(key, e.target.checked)}
            />
            {label}
          </label>
        ))}
      </fieldset>

      <Field label="Règles complémentaires (facultatif)">
        <Textarea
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
    </div>
  );
}

function BlocLocationVente({
  f,
  set,
}: {
  f: Etat;
  set: <K extends keyof Etat>(key: K, value: Etat[K]) => void;
}) {
  const loyer = Number(f.loyerMensuel) || 0;
  const part = Number(f.partAchatPourcentage) || 0;
  const creditParEcheance = Math.round((loyer * part) / 100);
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Prix d’achat convenu (FCFA)" hint="Réglé en majeure partie chez le notaire, hors plateforme.">
          <Input type="number" value={f.prixConvenu} onChange={(e) => set('prixConvenu', e.target.value)} />
        </Field>
        <Field
          label="Part créditée / mensualité (%)"
          hint={loyer > 0 ? `Soit ${formatXOF(creditParEcheance)} par mois` : 'Part de chaque loyer créditée vers le prix'}
        >
          <Input
            type="number"
            min={1}
            max={70}
            value={f.partAchatPourcentage}
            onChange={(e) => set('partAchatPourcentage', e.target.value)}
          />
        </Field>
        <Field label="Durée de l’option (mois)" hint="Délai pour lever l’option d’achat">
          <Input type="number" value={f.dureeOptionMois} onChange={(e) => set('dureeOptionMois', e.target.value)} />
        </Field>
      </div>
      <Alert tone="warning">
        Si l’option n’est pas levée avant l’expiration du délai (ou en cas d’annulation), la part
        déjà créditée est <strong>acquise au bailleur</strong> — elle ne sera pas remboursée à
        l’acheteur-locataire.
      </Alert>
    </div>
  );
}

function Recapitulatif({
  f,
  photos,
  video,
  plan,
}: {
  f: Etat;
  photos: number;
  video: boolean;
  plan: ReturnType<typeof plandeSaisieAnnonce>;
}) {
  const type = f.type as PropertyType;
  const lignes: [string, string][] = [
    ['Nature', `${f.transactionType} · ${PROPERTY_TYPE_LABEL[type]}`],
    ['Localisation', `${COMMUNE_LABEL[f.commune as Commune]} — ${f.quartier}`],
    ['Surface', `${f.surfaceM2 || '—'} m²`],
  ];
  if (plan.piecesRequises) lignes.push(['Pièces', f.nombrePieces || '—']);
  if (f.transactionType === 'LOCATION') {
    lignes.push(['Loyer', f.loyerMensuel ? formatXOF(Number(f.loyerMensuel)) : '—']);
  } else if (f.transactionType === 'VENTE') {
    lignes.push(['Prix', f.prixVente ? formatXOF(Number(f.prixVente)) : '—']);
  } else if (f.transactionType === 'LOCATION_VENTE') {
    lignes.push(['Loyer', f.loyerMensuel ? formatXOF(Number(f.loyerMensuel)) : '—']);
    lignes.push(['Prix d’achat convenu', f.prixConvenu ? formatXOF(Number(f.prixConvenu)) : '—']);
    lignes.push(['Option d’achat', f.dureeOptionMois ? `${f.dureeOptionMois} mois` : '—']);
  } else {
    lignes.push(['Tarif / nuitée', f.cdTarifJournee ? formatXOF(Number(f.cdTarifJournee)) : '—']);
  }
  lignes.push(['Photos', String(photos)]);
  lignes.push(['Vidéo', video ? 'Oui' : 'Aucune']);

  return (
    <div className="rounded-sm bg-sunken p-4 text-sm">
      <p className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.12em] text-faint">
        Récapitulatif
      </p>
      <dl className="grid grid-cols-2 gap-y-1 text-muted">
        {lignes.map(([k, v]) => (
          <div key={k} className="contents">
            <dt>{k}</dt>
            <dd className="tabular text-right font-medium text-ink">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
