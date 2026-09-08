'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  CANCELLATION_POLICY_LABEL,
  ListingReportMotif,
  createReservationSchema,
  listingReportSchema,
  nuitsEntre,
  type DevisSejourView,
  type Listing,
} from '@monbail/domain';
import { CarteApercu } from '@/components/carte/carte-apercu';
import { Alert, Badge, Button, Card, Field, Input, Select } from '@/components/ui';
import { apiPost } from '@/lib/api';
import { useListing, useListingAvailability } from '@/lib/queries';
import {
  COMMUNE_LABEL,
  PROPERTY_TYPE_LABEL,
  REPORT_MOTIF_LABEL,
  TRANSACTION_TYPE_LABEL,
  VERIF_LABEL,
  formatXOF,
  montantAnnonce,
} from '@/lib/labels';
import { ApiError, useSession } from '@/lib/session';

const RATTACHEMENT_LABEL: Record<string, string> = {
  COMPTEUR_CIE: 'Compteur CIE au dossier',
  COMPTEUR_SODECI: 'Compteur SODECI au dossier',
  REFERENCE_FONCIERE: 'Référence foncière au dossier',
};

function Gallery({ photos }: { photos: { id: string; url: string | null }[] }) {
  const ready = photos.filter((p) => p.url);
  const [active, setActive] = useState(0);
  if (ready.length === 0) {
    return (
      <div className="flex aspect-video items-center justify-center rounded-xl bg-slate-100 text-sm text-slate-400">
        Photos en cours de filigranage — revenez dans un instant.
      </div>
    );
  }
  return (
    <div>
      <div className="relative aspect-video overflow-hidden rounded-xl bg-slate-100">
        <Image
          src={ready[active]?.url ?? ''}
          alt=""
          fill
          priority
          sizes="(max-width: 1024px) 100vw, 640px"
          className="object-cover"
        />
      </div>
      {ready.length > 1 && (
        <div className="mt-2 flex gap-2 overflow-x-auto">
          {ready.map((p, i) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setActive(i)}
              className={`relative h-16 w-24 flex-shrink-0 overflow-hidden rounded border-2 ${
                i === active ? 'border-brand' : 'border-transparent'
              }`}
            >
              <Image src={p.url ?? ''} alt="" fill sizes="96px" className="object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function formatJour(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

/** Panneau de réservation d'un logement meublé courte durée (dates + devis). */
function ReserverSejour({ listing }: { listing: Listing }) {
  const cd = listing.courteDuree;
  const { status, user, authFetch } = useSession();
  const router = useRouter();
  const { data: dispo } = useListingAvailability(listing.id);
  const [arrivee, setArrivee] = useState('');
  const [depart, setDepart] = useState('');
  const [voyageurs, setVoyageurs] = useState(1);
  const [devis, setDevis] = useState<DevisSejourView | null>(null);
  const [devisBusy, setDevisBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!cd) return null;

  const nuits = arrivee && depart ? nuitsEntre(arrivee, depart) : 0;
  const datesOk = nuits >= (cd.sejourMinNuits ?? 1);

  async function calculer(): Promise<void> {
    setError(null);
    setDevis(null);
    if (!datesOk) {
      setError(`Séjour minimum : ${cd?.sejourMinNuits ?? 1} nuit(s).`);
      return;
    }
    setDevisBusy(true);
    try {
      const d = await apiPost<DevisSejourView>('/reservations/devis', {
        listingId: listing.id,
        dateArrivee: arrivee,
        dateDepart: depart,
      });
      setDevis(d);
      if (!d.disponible) setError('Ces dates ne sont pas disponibles.');
    } catch {
      setError('Impossible de calculer le prix pour ces dates.');
    } finally {
      setDevisBusy(false);
    }
  }

  async function demander(): Promise<void> {
    setError(null);
    const parsed = createReservationSchema.safeParse({
      listingId: listing.id,
      dateArrivee: arrivee,
      dateDepart: depart,
      nbVoyageurs: voyageurs,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Formulaire invalide');
      return;
    }
    setBusy(true);
    try {
      const res = await authFetch<{ id: string }>('/reservations', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      router.push(`/compte/reservations/${res.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Impossible d’envoyer la demande');
    } finally {
      setBusy(false);
    }
  }

  const connecte = status === 'authenticated' && user;
  const estHote = connecte && user.id === listing.proprietaire.id;
  const kycOk = connecte && user.kycStatus === 'VERIFIE';

  return (
    <Card>
      <h2 className="text-sm font-semibold text-slate-700">Réserver ce séjour</h2>
      <p className="mt-1 text-xs text-slate-500">
        Fonctionnement de type hôtel : vous payez le séjour, monbail le conserve et le verse à
        l’hôte 24 h après votre arrivée. <strong>Aucune caution.</strong>
      </p>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <Field label="Arrivée">
          <Input type="date" value={arrivee} onChange={(e) => setArrivee(e.target.value)} />
        </Field>
        <Field label="Départ">
          <Input type="date" value={depart} onChange={(e) => setDepart(e.target.value)} />
        </Field>
      </div>
      <Field label="Voyageurs">
        <Select value={String(voyageurs)} onChange={(e) => setVoyageurs(Number(e.target.value))}>
          {Array.from({ length: cd.capaciteVoyageurs }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </Select>
      </Field>

      <Button variant="secondary" className="mt-2" onClick={calculer} loading={devisBusy}>
        Calculer le prix
      </Button>

      {error && (
        <div className="mt-3">
          <Alert tone="error">{error}</Alert>
        </div>
      )}

      {devis && (
        <dl className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-sm text-slate-600">
          <div className="flex justify-between">
            <dt>
              {formatXOF(devis.tarifJournee)} × {devis.nbNuits} nuit(s)
            </dt>
            <dd>{formatXOF(devis.sousTotal)}</dd>
          </div>
          {devis.remiseSejourProlonge > 0 && (
            <div className="flex justify-between text-emerald-700">
              <dt>Remise séjour prolongé</dt>
              <dd>− {formatXOF(devis.remiseSejourProlonge)}</dd>
            </div>
          )}
          <div className="flex justify-between">
            <dt>Frais de service monbail</dt>
            <dd>{formatXOF(devis.fraisService)}</dd>
          </div>
          <div className="flex justify-between font-semibold text-slate-900">
            <dt>Total à payer</dt>
            <dd>{formatXOF(devis.totalADeposer)}</dd>
          </div>
        </dl>
      )}

      {!connecte ? (
        <p className="mt-3 text-sm text-slate-600">
          <Link href="/connexion" className="text-brand hover:underline">
            Connectez-vous
          </Link>{' '}
          pour envoyer une demande de réservation.
        </p>
      ) : estHote ? null : !kycOk ? (
        <div className="mt-3">
          <Alert tone="warning">
            Vérifiez votre identité (
            <Link href="/compte/verification" className="underline">
              KYC
            </Link>
            ) pour réserver.
          </Alert>
        </div>
      ) : (
        <Button
          className="mt-3"
          onClick={demander}
          loading={busy}
          disabled={!devis || !devis.disponible}
        >
          Demander à réserver
        </Button>
      )}

      {dispo && dispo.blocks.length > 0 && (
        <div className="mt-3 text-xs text-slate-500">
          <p className="font-medium">Périodes déjà indisponibles :</p>
          <ul className="mt-1 space-y-0.5">
            {dispo.blocks.slice(0, 6).map((b) => (
              <li key={b.id}>
                {formatJour(b.dateDebut)} → {formatJour(b.dateFin)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

function EscrowStart({ listing }: { listing: Listing }) {
  const { status, user, authFetch } = useSession();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (listing.transactionType === 'COURTE_DUREE') return <ReserverSejour listing={listing} />;

  const vente = listing.transactionType === 'VENTE';
  const indisponible = listing.status !== 'PUBLIEE';

  if (status !== 'authenticated' || !user) {
    return (
      <Card>
        <h2 className="text-sm font-semibold text-slate-700">
          {vente ? 'Acheter en toute sécurité' : 'Réserver ce logement'}
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          <Link href="/connexion" className="text-brand hover:underline">
            Connectez-vous
          </Link>{' '}
          pour {vente ? 'faire une offre sécurisée' : 'réserver via séquestre'}. Votre argent est
          conservé par monbail jusqu’à la vérification.
        </p>
      </Card>
    );
  }

  if (user.id === listing.proprietaire.id) return null;

  const kycOk = user.kycStatus === 'VERIFIE';

  async function demarrer(): Promise<void> {
    setError(null);
    setBusy(true);
    try {
      const path = vente ? '/sequestre-vente' : '/escrow';
      const res = await authFetch<{ id: string }>(path, {
        method: 'POST',
        body: JSON.stringify({ listingId: listing.id }),
      });
      router.push(vente ? `/compte/sequestres/vente/${res.id}` : `/compte/sequestres/${res.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Impossible d’ouvrir le séquestre');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <h2 className="text-sm font-semibold text-slate-700">
        {vente ? 'Acheter en toute sécurité' : 'Réserver ce logement'}
      </h2>
      <p className="mt-1 text-xs text-slate-500">
        {vente
          ? 'Vous déposez des arrhes en séquestre. monbail ne les verse au vendeur qu’après l’acte notarié ; en cas d’annulation, vous êtes remboursé.'
          : 'Vous déposez l’avance et la caution en séquestre. L’avance n’est versée au bailleur qu’après confirmation de votre entrée dans les lieux.'}
      </p>
      {error && (
        <div className="mt-3">
          <Alert tone="error">{error}</Alert>
        </div>
      )}
      {indisponible ? (
        <p className="mt-3 text-sm text-slate-500">Cette annonce n’est plus disponible.</p>
      ) : !kycOk ? (
        <div className="mt-3">
          <Alert tone="warning">
            Vérifiez votre identité (
            <Link href="/compte/verification" className="underline">
              KYC
            </Link>
            ) pour pouvoir engager des fonds.
          </Alert>
        </div>
      ) : (
        <Button className="mt-3" onClick={demarrer} loading={busy}>
          {vente ? 'Faire une offre sécurisée' : 'Réserver via séquestre'}
        </Button>
      )}
    </Card>
  );
}

function ContactBailleur({ listing }: { listing: Listing }) {
  const { status, user, authFetch } = useSession();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (status !== 'authenticated' || !user) return null;
  if (user.id === listing.proprietaire.id) return null;
  if (listing.status !== 'PUBLIEE' && listing.status !== 'RESERVEE') return null;

  const kycOk = user.kycStatus === 'VERIFIE';

  async function contacter(): Promise<void> {
    setError(null);
    setBusy(true);
    try {
      const conv = await authFetch<{ id: string }>('/chat/conversations', {
        method: 'POST',
        body: JSON.stringify({ listingId: listing.id }),
      });
      router.push(`/compte/messages/${conv.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Impossible d’ouvrir la conversation');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <h2 className="text-sm font-semibold text-slate-700">Une question ?</h2>
      <p className="mt-1 text-xs text-slate-500">
        Discutez avec le bailleur dans la messagerie sécurisée. Vos coordonnées restent privées.
      </p>
      {error && (
        <div className="mt-3">
          <Alert tone="error">{error}</Alert>
        </div>
      )}
      {kycOk ? (
        <Button variant="secondary" className="mt-3" onClick={contacter} loading={busy}>
          Contacter le bailleur
        </Button>
      ) : (
        <div className="mt-3">
          <Alert tone="warning">
            Vérifiez votre identité (
            <Link href="/compte/verification" className="underline">
              KYC
            </Link>
            ) pour contacter un bailleur.
          </Alert>
        </div>
      )}
    </Card>
  );
}

function ReportForm({ listingId }: { listingId: string }) {
  const { status, authFetch } = useSession();
  const [motif, setMotif] = useState<string>(ListingReportMotif.PHOTOS_VOLEES);
  const [details, setDetails] = useState('');
  const [state, setState] = useState<'idle' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (status !== 'authenticated') {
    return (
      <p className="text-sm text-slate-500">
        <Link href="/connexion" className="text-brand hover:underline">
          Connectez-vous
        </Link>{' '}
        pour signaler cette annonce.
      </p>
    );
  }
  if (state === 'sent') {
    return <Alert tone="success">Merci. Votre signalement a été transmis à la modération.</Alert>;
  }

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    const parsed = listingReportSchema.safeParse({ motif, details });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Formulaire invalide');
      return;
    }
    setBusy(true);
    try {
      await authFetch(`/listings/${listingId}/signalements`, {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      setState('sent');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Envoi impossible');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      {error && <Alert tone="error">{error}</Alert>}
      <Field label="Motif">
        <Select value={motif} onChange={(e) => setMotif(e.target.value)}>
          {Object.values(ListingReportMotif).map((m) => (
            <option key={m} value={m}>
              {REPORT_MOTIF_LABEL[m]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Détails">
        <Input
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          placeholder="Ce que vous avez constaté (min. 10 caractères)"
        />
      </Field>
      <Button type="submit" variant="danger" loading={busy}>
        Envoyer le signalement
      </Button>
    </form>
  );
}

export default function ListingDetailPage() {
  const params = useParams<{ id: string }>();
  const { data: listing, isLoading, error } = useListing(params.id);
  const [reportOpen, setReportOpen] = useState(false);

  if (isLoading) {
    return <main className="mx-auto max-w-3xl px-5 py-12 text-sm text-slate-500">Chargement…</main>;
  }
  if (error || !listing) {
    return (
      <main className="mx-auto max-w-3xl px-5 py-12">
        <Alert tone="error">Cette annonce est introuvable ou n’est plus disponible.</Alert>
        <Link href="/annonces" className="mt-4 inline-block text-sm text-brand hover:underline">
          ← Retour aux annonces
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-5 py-8">
      <Link href="/annonces" className="text-sm text-brand hover:underline">
        ← Toutes les annonces
      </Link>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-4">
          <Gallery photos={listing.photos} />
          <div>
            <h1 className="text-2xl font-bold">{listing.titre}</h1>
            <p className="mt-1 text-sm text-slate-500">
              <span className="mr-1 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-700">
                {TRANSACTION_TYPE_LABEL[listing.transactionType]}
              </span>
              {PROPERTY_TYPE_LABEL[listing.type]} · {COMMUNE_LABEL[listing.commune]} —{' '}
              {listing.quartier}
            </p>
          </div>
          <p className="whitespace-pre-line text-sm text-slate-700">{listing.description}</p>

          <Card>
            <h2 className="text-sm font-semibold text-slate-700">Caractéristiques</h2>
            <dl className="mt-2 grid grid-cols-2 gap-y-1 text-sm text-slate-600">
              <dt>Surface</dt>
              <dd className="text-right font-medium">{listing.surfaceM2} m²</dd>
              {listing.nombrePieces != null && (
                <>
                  <dt>Pièces</dt>
                  <dd className="text-right font-medium">{listing.nombrePieces}</dd>
                </>
              )}
              {listing.categorie === 'HABITATION' && listing.transactionType === 'LOCATION' && (
                <>
                  <dt>Meublé</dt>
                  <dd className="text-right font-medium">{listing.meuble ? 'Oui' : 'Non'}</dd>
                </>
              )}
              {listing.transactionType === 'VENTE' && listing.prixVenteM2 != null && (
                <>
                  <dt>Prix au m²</dt>
                  <dd className="text-right font-medium">{formatXOF(listing.prixVenteM2)}</dd>
                </>
              )}
              {listing.transactionType === 'LOCATION' && listing.loyerM2 != null && (
                <>
                  <dt>Loyer au m²</dt>
                  <dd className="text-right font-medium">{formatXOF(listing.loyerM2)}</dd>
                </>
              )}
              <dt>Adresse déclarée</dt>
              <dd className="text-right font-medium">{listing.adresseDeclaree}</dd>
              {listing.reperes && (
                <>
                  <dt>Repères</dt>
                  <dd className="text-right font-medium">{listing.reperes}</dd>
                </>
              )}
            </dl>
          </Card>

          {listing.geo && (
            <Card>
              <h2 className="text-sm font-semibold text-slate-700">Localisation</h2>
              <p className="mt-1 mb-2 text-xs text-slate-500">
                Position déclarée par le propriétaire. Vérifiez toujours sur place avant de vous
                engager.
              </p>
              <CarteApercu geo={listing.geo} />
            </Card>
          )}

          {listing.courteDuree && (
            <Card>
              <h2 className="text-sm font-semibold text-slate-700">Règlement & séjour</h2>
              <dl className="mt-2 grid grid-cols-2 gap-y-1 text-sm text-slate-600">
                <dt>Arrivée</dt>
                <dd className="text-right font-medium">
                  {listing.courteDuree.heureArriveeDebut} – {listing.courteDuree.heureArriveeFin}
                </dd>
                <dt>Départ avant</dt>
                <dd className="text-right font-medium">{listing.courteDuree.heureDepart}</dd>
                <dt>Capacité</dt>
                <dd className="text-right font-medium">
                  {listing.courteDuree.capaciteVoyageurs} voyageur(s)
                </dd>
              </dl>
              <ul className="mt-2 space-y-0.5 text-xs text-slate-600">
                <li>{listing.courteDuree.animauxAutorises ? '✓' : '✕'} Animaux</li>
                <li>{listing.courteDuree.fumeurAutorise ? '✓' : '✕'} Fumeur</li>
                <li>{listing.courteDuree.mineursAutorises ? '✓' : '✕'} Mineurs</li>
                <li>{listing.courteDuree.fetesAutorisees ? '✓' : '✕'} Fêtes / événements</li>
              </ul>
              {listing.courteDuree.reglesComplementaires && (
                <p className="mt-2 whitespace-pre-line text-xs text-slate-600">
                  {listing.courteDuree.reglesComplementaires}
                </p>
              )}
            </Card>
          )}

          {listing.indivision && (
            <Alert tone="warning">
              Le propriétaire déclare que ce bien est détenu en indivision (succession). Exigez
              l’accord écrit de tous les héritiers avant tout versement.
            </Alert>
          )}
          {listing.zoneNonDesservie && (
            <Alert tone="warning">
              Quartier non encore desservi par la CIE/SODECI : eau et électricité par moyens
              alternatifs (forage, groupe, solaire). Vérifiez sur place avant de vous engager.
            </Alert>
          )}
        </div>

        <div className="space-y-4">
          <Card>
            <p className="text-2xl font-bold text-brand-dark">{montantAnnonce(listing)}</p>
            {listing.transactionType === 'COURTE_DUREE' && listing.courteDuree ? (
              <>
                <p className="text-xs text-slate-500">par nuitée</p>
                <dl className="mt-3 space-y-1 text-sm text-slate-600">
                  {listing.courteDuree.tarifDemiJournee != null && (
                    <div className="flex justify-between">
                      <dt>Demi-journée</dt>
                      <dd className="font-medium">
                        {formatXOF(listing.courteDuree.tarifDemiJournee)}
                      </dd>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <dt>Séjour</dt>
                    <dd className="font-medium">
                      {listing.courteDuree.sejourMinNuits} –{' '}
                      {listing.courteDuree.sejourMaxNuits ?? '∞'} nuits
                    </dd>
                  </div>
                  {listing.courteDuree.sejourProlongeRemisePct != null && (
                    <div className="flex justify-between text-emerald-700">
                      <dt>Séjour prolongé</dt>
                      <dd className="font-medium">
                        −{listing.courteDuree.sejourProlongeRemisePct}% dès{' '}
                        {listing.courteDuree.sejourProlongeSeuilNuits} nuits
                      </dd>
                    </div>
                  )}
                </dl>
                <p className="mt-2 text-xs text-slate-500">
                  Annulation :{' '}
                  {CANCELLATION_POLICY_LABEL[listing.courteDuree.politiqueAnnulation]}. Aucune
                  caution.
                </p>
              </>
            ) : listing.transactionType === 'VENTE' ? (
              <>
                <p className="text-xs text-slate-500">prix de vente</p>
                <p className="mt-3 text-xs text-slate-500">
                  Vente entre particuliers. Exigez le titre foncier ou l’ACD, faites établir l’acte
                  par un notaire, et ne versez aucune somme avant la signature.
                </p>
              </>
            ) : (
              <>
                <p className="text-xs text-slate-500">par mois</p>
                <dl className="mt-3 space-y-1 text-sm text-slate-600">
                  {listing.avanceDemandee != null && (
                    <div className="flex justify-between">
                      <dt>Avance demandée</dt>
                      <dd className="font-medium">
                        {formatXOF(listing.avanceDemandee)}
                        {listing.avanceMois != null ? ` (${listing.avanceMois} mois)` : ''}
                      </dd>
                    </div>
                  )}
                  {listing.cautionDemandee != null && (
                    <div className="flex justify-between">
                      <dt>Caution</dt>
                      <dd className="font-medium">
                        {formatXOF(listing.cautionDemandee)}
                        {listing.cautionMois != null ? ` (${listing.cautionMois} mois)` : ''}
                      </dd>
                    </div>
                  )}
                </dl>
                <p className="mt-2 text-xs text-slate-500">
                  {listing.categorie === 'HABITATION'
                    ? 'Plafonds légaux (loi n°2019-576) : avance et caution limitées à 2 mois chacune.'
                    : 'Bail commercial : les montants d’avance et de caution sont libres et négociés directement.'}
                </p>
              </>
            )}
          </Card>

          <Card>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-700">Vérification</h2>
              <Badge tone={listing.verificationLevel === 'NON_VERIFIE' ? 'neutral' : 'success'}>
                {VERIF_LABEL[listing.verificationLevel]}
              </Badge>
            </div>
            <ul className="mt-2 space-y-1 text-xs text-slate-600">
              {listing.rattachements.map((r) => (
                <li key={r}>✓ {RATTACHEMENT_LABEL[r] ?? r}</li>
              ))}
              {listing.rattachements.length === 0 && (
                <li>Aucun compteur — bien situé en zone non desservie.</li>
              )}
            </ul>
          </Card>

          <EscrowStart listing={listing} />

          <ContactBailleur listing={listing} />

          <Card>
            <h2 className="text-sm font-semibold text-slate-700">Propriétaire</h2>
            <p className="mt-1 font-medium">{listing.proprietaire.fullName}</p>
            <div className="mt-1 flex flex-wrap gap-1">
              {listing.proprietaire.badges.map((b) => (
                <Badge key={b} tone="brand">
                  {b.replace(/_/g, ' ').toLowerCase()}
                </Badge>
              ))}
              {listing.proprietaire.monbailScore != null && (
                <Badge tone="neutral">score {listing.proprietaire.monbailScore}</Badge>
              )}
            </div>
            <p className="mt-3 text-xs text-slate-500">
              La messagerie sécurisée (numéros masqués) arrive au prochain jalon. En attendant,
              n’envoyez jamais d’avance sans avoir visité le bien.
            </p>
          </Card>

          <Card>
            <button
              type="button"
              onClick={() => setReportOpen((o) => !o)}
              className="text-sm font-medium text-red-600 hover:underline"
            >
              {reportOpen ? 'Fermer' : 'Signaler cette annonce'}
            </button>
            {reportOpen && (
              <div className="mt-3">
                <ReportForm listingId={listing.id} />
              </div>
            )}
          </Card>
        </div>
      </div>
    </main>
  );
}
