'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CANCELLATION_POLICY_LABEL,
  CancellationPolicy,
  LEGAL,
  plafondsLegauxApplicables,
  updateListingSchema,
  type MyListing,
} from '@monbail/domain';
import { PrixSuggere } from '@/components/prix-suggere';
import { RequireAuth } from '@/components/require-auth';
import {
  Alert,
  Button,
  Card,
  CardTitle,
  Field,
  Input,
  PageHeader,
  Select,
  Spinner,
  Textarea,
} from '@/components/ui';
import { formatXOF } from '@/lib/labels';
import { ApiError, useSession } from '@/lib/session';

const CHECKBOX = 'h-4 w-4 shrink-0 rounded-[5px] border-ink/20 text-brand focus:ring-brand/30';

function ModifierInner() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { authFetch } = useSession();

  const { data: listing, isLoading } = useQuery({
    queryKey: ['listings', 'mine', params.id],
    queryFn: () => authFetch<MyListing>(`/listings/mine/${params.id}`),
  });

  const [form, setForm] = useState({
    titre: '',
    description: '',
    reperes: '',
    adresseDeclaree: '',
    loyerMensuel: '',
    avanceDemandee: '',
    cautionDemandee: '',
    prixVente: '',
    prixConvenu: '',
    partAchatPourcentage: '',
    dureeOptionMois: '',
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
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!listing) return;
    const cd = listing.courteDuree;
    setForm({
      titre: listing.titre,
      description: listing.description,
      reperes: listing.reperes ?? '',
      adresseDeclaree: listing.adresseDeclaree,
      loyerMensuel: listing.loyerMensuel != null ? String(listing.loyerMensuel) : '',
      avanceDemandee: listing.avanceDemandee != null ? String(listing.avanceDemandee) : '',
      cautionDemandee: listing.cautionDemandee != null ? String(listing.cautionDemandee) : '',
      prixVente: listing.prixVente != null ? String(listing.prixVente) : '',
      prixConvenu: listing.prixConvenu != null ? String(listing.prixConvenu) : '',
      partAchatPourcentage:
        listing.partAchatPourcentage != null ? String(listing.partAchatPourcentage) : '',
      dureeOptionMois: listing.dureeOptionMois != null ? String(listing.dureeOptionMois) : '',
      cdTarifJournee: cd?.tarifJournee != null ? String(cd.tarifJournee) : '',
      cdTarifDemiJournee: cd?.tarifDemiJournee != null ? String(cd.tarifDemiJournee) : '',
      cdSejourMinNuits: cd?.sejourMinNuits != null ? String(cd.sejourMinNuits) : '1',
      cdSejourMaxNuits: cd?.sejourMaxNuits != null ? String(cd.sejourMaxNuits) : '',
      cdSejourProlongeSeuilNuits:
        cd?.sejourProlongeSeuilNuits != null ? String(cd.sejourProlongeSeuilNuits) : '',
      cdSejourProlongeRemisePct:
        cd?.sejourProlongeRemisePct != null ? String(cd.sejourProlongeRemisePct) : '',
      cdCapaciteVoyageurs: cd?.capaciteVoyageurs != null ? String(cd.capaciteVoyageurs) : '2',
      cdHeureArriveeDebut: cd?.heureArriveeDebut ?? '14:00',
      cdHeureArriveeFin: cd?.heureArriveeFin ?? '21:00',
      cdHeureDepart: cd?.heureDepart ?? '11:00',
      cdAnimaux: cd?.animauxAutorises ?? false,
      cdFumeur: cd?.fumeurAutorise ?? false,
      cdMineurs: cd?.mineursAutorises ?? true,
      cdFetes: cd?.fetesAutorisees ?? false,
      cdRegles: cd?.reglesComplementaires ?? '',
      cdPolitique: cd?.politiqueAnnulation ?? CancellationPolicy.MODEREE,
    });
  }, [listing]);

  if (isLoading) {
    return (
      <div className="grid place-items-center py-32">
        <Spinner />
      </div>
    );
  }
  if (!listing) {
    return (
      <div className="max-w-2xl">
        <Alert tone="error">Annonce introuvable.</Alert>
      </div>
    );
  }
  if (!listing.modifiable) {
    return (
      <div className="max-w-2xl space-y-4">
        <Alert tone="warning">
          Cette annonce n’est pas modifiable dans son état actuel ({listing.status}).
        </Alert>
        <Link href="/compte/annonces" className="text-sm text-brand hover:underline">
          ← Mes annonces
        </Link>
      </div>
    );
  }

  const isLocation = listing.transactionType === 'LOCATION';
  const isVente = listing.transactionType === 'VENTE';
  const isCourteDuree = listing.transactionType === 'COURTE_DUREE';
  const isLocationVente = listing.transactionType === 'LOCATION_VENTE';
  const plafondsOk = plafondsLegauxApplicables(listing.transactionType, listing.type);
  const plafond = (Number(form.loyerMensuel) || 0) * LEGAL.MAX_AVANCE_MOIS;

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    const commun = {
      titre: form.titre,
      description: form.description,
      reperes: form.reperes || null,
      adresseDeclaree: form.adresseDeclaree,
    };
    const payload = isLocation
      ? {
          ...commun,
          loyerMensuel: Number(form.loyerMensuel),
          avanceDemandee: Number(form.avanceDemandee),
          cautionDemandee: Number(form.cautionDemandee),
        }
      : isLocationVente
        ? {
            ...commun,
            loyerMensuel: Number(form.loyerMensuel),
            avanceDemandee: Number(form.avanceDemandee),
            cautionDemandee: Number(form.cautionDemandee),
            prixConvenu: Number(form.prixConvenu),
            partAchatPourcentage: Number(form.partAchatPourcentage),
            dureeOptionMois: Number(form.dureeOptionMois),
          }
        : isVente
          ? { ...commun, prixVente: Number(form.prixVente) }
          : {
              ...commun,
              courteDuree: {
                tarifJournee: Number(form.cdTarifJournee),
                tarifDemiJournee: form.cdTarifDemiJournee ? Number(form.cdTarifDemiJournee) : undefined,
                sejourProlongeSeuilNuits: form.cdSejourProlongeSeuilNuits
                  ? Number(form.cdSejourProlongeSeuilNuits)
                  : undefined,
                sejourProlongeRemisePct: form.cdSejourProlongeRemisePct
                  ? Number(form.cdSejourProlongeRemisePct)
                  : undefined,
                sejourMinNuits: Number(form.cdSejourMinNuits || 1),
                sejourMaxNuits: form.cdSejourMaxNuits ? Number(form.cdSejourMaxNuits) : undefined,
                capaciteVoyageurs: Number(form.cdCapaciteVoyageurs || 1),
                heureArriveeDebut: form.cdHeureArriveeDebut,
                heureArriveeFin: form.cdHeureArriveeFin,
                heureDepart: form.cdHeureDepart,
                animauxAutorises: form.cdAnimaux,
                fumeurAutorise: form.cdFumeur,
                mineursAutorises: form.cdMineurs,
                fetesAutorisees: form.cdFetes,
                reglesComplementaires: form.cdRegles || undefined,
                politiqueAnnulation: form.cdPolitique,
              },
            };
    const parsed = updateListingSchema.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Formulaire invalide');
      return;
    }
    setBusy(true);
    try {
      await authFetch(`/listings/${params.id}`, {
        method: 'PATCH',
        body: JSON.stringify(parsed.data),
      });
      queryClient.invalidateQueries({ queryKey: ['listings'] });
      router.push('/compte/annonces');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Enregistrement impossible');
    } finally {
      setBusy(false);
    }
  }

  const upd = <K extends keyof typeof form>(k: K, v: (typeof form)[K]): void =>
    setForm((p) => ({ ...p, [k]: v }));

  return (
    <div className="max-w-2xl space-y-5">
      <Link href="/compte/annonces" className="text-sm text-brand hover:underline">
        ← Mes annonces
      </Link>
      <PageHeader
        eyebrow="Votre compte"
        title="Modifier l’annonce"
        description="Pour changer la nature du bien, la localisation ou les photos, retirez l’annonce et publiez-en une nouvelle."
      />

      <form onSubmit={submit} className="space-y-4">
        {error && <Alert tone="error">{error}</Alert>}
        <Card className="space-y-3">
          <Field label="Titre">
            <Input value={form.titre} onChange={(e) => upd('titre', e.target.value)} />
          </Field>
          <Field label="Description">
            <Textarea
              rows={4}
              value={form.description}
              onChange={(e) => upd('description', e.target.value)}
            />
          </Field>
          <Field label="Adresse déclarée">
            <Input
              value={form.adresseDeclaree}
              onChange={(e) => upd('adresseDeclaree', e.target.value)}
            />
          </Field>
          <Field label="Repères">
            <Input value={form.reperes} onChange={(e) => upd('reperes', e.target.value)} />
          </Field>
        </Card>

        {!isCourteDuree && (
          <Card>
            <PrixSuggere
              transactionType={listing.transactionType}
              type={listing.type}
              commune={listing.commune}
              quartier={listing.quartier}
              surfaceM2={listing.surfaceM2}
              montantSaisi={
                isLocation || isLocationVente ? Number(form.loyerMensuel) || 0 : Number(form.prixVente) || 0
              }
              onUse={(montant) => upd(isLocation || isLocationVente ? 'loyerMensuel' : 'prixVente', String(montant))}
            />
          </Card>
        )}

        {isLocation && (
          <Card className="grid gap-3 sm:grid-cols-3">
            <Field label="Loyer (FCFA)">
              <Input
                type="number"
                value={form.loyerMensuel}
                onChange={(e) => upd('loyerMensuel', e.target.value)}
              />
            </Field>
            <Field
              label="Avance (FCFA)"
              hint={plafondsOk ? `Max ${formatXOF(plafond)}` : 'Montant libre'}
            >
              <Input
                type="number"
                value={form.avanceDemandee}
                onChange={(e) => upd('avanceDemandee', e.target.value)}
              />
            </Field>
            <Field
              label="Caution (FCFA)"
              hint={plafondsOk ? `Max ${formatXOF(plafond)}` : 'Montant libre'}
            >
              <Input
                type="number"
                value={form.cautionDemandee}
                onChange={(e) => upd('cautionDemandee', e.target.value)}
              />
            </Field>
          </Card>
        )}

        {isVente && (
          <Card>
            <Field label="Prix de vente (FCFA)">
              <Input
                type="number"
                value={form.prixVente}
                onChange={(e) => upd('prixVente', e.target.value)}
              />
            </Field>
          </Card>
        )}

        {isLocationVente && (
          <Card className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Loyer (FCFA)">
                <Input
                  type="number"
                  value={form.loyerMensuel}
                  onChange={(e) => upd('loyerMensuel', e.target.value)}
                />
              </Field>
              <Field label="Avance (FCFA)" hint={plafondsOk ? `Max ${formatXOF(plafond)}` : 'Montant libre'}>
                <Input
                  type="number"
                  value={form.avanceDemandee}
                  onChange={(e) => upd('avanceDemandee', e.target.value)}
                />
              </Field>
              <Field label="Caution (FCFA)" hint={plafondsOk ? `Max ${formatXOF(plafond)}` : 'Montant libre'}>
                <Input
                  type="number"
                  value={form.cautionDemandee}
                  onChange={(e) => upd('cautionDemandee', e.target.value)}
                />
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Prix d’achat convenu (FCFA)">
                <Input
                  type="number"
                  value={form.prixConvenu}
                  onChange={(e) => upd('prixConvenu', e.target.value)}
                />
              </Field>
              <Field label="Part créditée / mensualité (%)">
                <Input
                  type="number"
                  min={1}
                  max={70}
                  value={form.partAchatPourcentage}
                  onChange={(e) => upd('partAchatPourcentage', e.target.value)}
                />
              </Field>
              <Field label="Durée de l’option (mois)">
                <Input
                  type="number"
                  value={form.dureeOptionMois}
                  onChange={(e) => upd('dureeOptionMois', e.target.value)}
                />
              </Field>
            </div>
          </Card>
        )}

        {isCourteDuree && (
          <Card className="space-y-3">
            <CardTitle>Conditions du séjour</CardTitle>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Tarif / nuitée (FCFA)">
                <Input
                  type="number"
                  value={form.cdTarifJournee}
                  onChange={(e) => upd('cdTarifJournee', e.target.value)}
                />
              </Field>
              <Field label="Tarif demi-journée">
                <Input
                  type="number"
                  value={form.cdTarifDemiJournee}
                  onChange={(e) => upd('cdTarifDemiJournee', e.target.value)}
                />
              </Field>
              <Field label="Capacité (voyageurs)">
                <Input
                  type="number"
                  value={form.cdCapaciteVoyageurs}
                  onChange={(e) => upd('cdCapaciteVoyageurs', e.target.value)}
                />
              </Field>
              <Field label="Séjour min. (nuits)">
                <Input
                  type="number"
                  value={form.cdSejourMinNuits}
                  onChange={(e) => upd('cdSejourMinNuits', e.target.value)}
                />
              </Field>
              <Field label="Séjour max. (nuits)">
                <Input
                  type="number"
                  value={form.cdSejourMaxNuits}
                  onChange={(e) => upd('cdSejourMaxNuits', e.target.value)}
                />
              </Field>
              <div />
              <Field label="Séjour prolongé — seuil (nuits)">
                <Input
                  type="number"
                  value={form.cdSejourProlongeSeuilNuits}
                  onChange={(e) => upd('cdSejourProlongeSeuilNuits', e.target.value)}
                />
              </Field>
              <Field label="Séjour prolongé — remise (%)">
                <Input
                  type="number"
                  value={form.cdSejourProlongeRemisePct}
                  onChange={(e) => upd('cdSejourProlongeRemisePct', e.target.value)}
                />
              </Field>
              <div />
              <Field label="Arrivée à partir de">
                <Input
                  type="time"
                  value={form.cdHeureArriveeDebut}
                  onChange={(e) => upd('cdHeureArriveeDebut', e.target.value)}
                />
              </Field>
              <Field label="Arrivée jusqu’à">
                <Input
                  type="time"
                  value={form.cdHeureArriveeFin}
                  onChange={(e) => upd('cdHeureArriveeFin', e.target.value)}
                />
              </Field>
              <Field label="Départ avant">
                <Input
                  type="time"
                  value={form.cdHeureDepart}
                  onChange={(e) => upd('cdHeureDepart', e.target.value)}
                />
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
                    checked={form[key]}
                    onChange={(e) => upd(key, e.target.checked)}
                  />
                  {label}
                </label>
              ))}
            </fieldset>
            <Field label="Règles complémentaires">
              <Textarea
                rows={3}
                value={form.cdRegles}
                onChange={(e) => upd('cdRegles', e.target.value)}
              />
            </Field>
            <Field label="Politique d’annulation">
              <Select value={form.cdPolitique} onChange={(e) => upd('cdPolitique', e.target.value)}>
                {Object.values(CancellationPolicy).map((p) => (
                  <option key={p} value={p}>
                    {CANCELLATION_POLICY_LABEL[p]}
                  </option>
                ))}
              </Select>
            </Field>
          </Card>
        )}

        <Button type="submit" variant="brand" loading={busy}>
          Enregistrer
        </Button>
      </form>
    </div>
  );
}

export default function ModifierAnnoncePage() {
  return (
    <RequireAuth>
      <ModifierInner />
    </RequireAuth>
  );
}
