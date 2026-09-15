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
import {
  Alert,
  Badge,
  Button,
  Card,
  CardTitle,
  Container,
  Field,
  Input,
  Select,
  Spinner,
} from '@/components/ui';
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
      <div className="flex aspect-video items-center justify-center rounded-lg bg-sunken text-sm text-faint">
        Photos en cours de filigranage — revenez dans un instant.
      </div>
    );
  }
  return (
    <div>
      <div className="relative aspect-video overflow-hidden rounded-lg bg-sunken">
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
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {ready.map((p, i) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setActive(i)}
              className={`relative h-16 w-24 flex-shrink-0 overflow-hidden rounded-sm transition-shadow duration-fast ease-out ${
                i === active ? 'ring-2 ring-ink' : 'ring-1 ring-inset ring-ink/[0.08]'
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

function VideoTour({ video }: { video: Listing['video'] }) {
  if (!video) return null;
  if (!video.url) {
    return (
      <div className="flex aspect-video items-center justify-center rounded-lg bg-sunken text-sm text-faint">
        Vidéo de visite en cours de traitement — revenez dans un instant.
      </div>
    );
  }
  return (
    // eslint-disable-next-line jsx-a11y/media-has-caption -- vidéo de visite silencieuse, sans dialogue à sous-titrer
    <video
      controls
      preload="metadata"
      poster={video.posterUrl ?? undefined}
      className="aspect-video w-full rounded-lg bg-sunken object-cover"
    >
      <source src={video.url} type="video/mp4" />
    </video>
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
      <CardTitle>Réserver ce séjour</CardTitle>
      <p className="mt-1.5 text-xs leading-relaxed text-muted">
        Fonctionnement de type hôtel : vous payez le séjour, monbail le conserve et le verse à
        l’hôte 24 h après votre arrivée. <strong className="font-semibold text-ink">Aucune caution.</strong>
      </p>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <Field label="Arrivée">
          <Input type="date" value={arrivee} onChange={(e) => setArrivee(e.target.value)} />
        </Field>
        <Field label="Départ">
          <Input type="date" value={depart} onChange={(e) => setDepart(e.target.value)} />
        </Field>
      </div>
      <div className="mt-2">
        <Field label="Voyageurs">
          <Select value={String(voyageurs)} onChange={(e) => setVoyageurs(Number(e.target.value))}>
            {Array.from({ length: cd.capaciteVoyageurs }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <Button variant="secondary" size="sm" className="mt-3" onClick={calculer} loading={devisBusy}>
        Calculer le prix
      </Button>

      {error && (
        <div className="mt-3">
          <Alert tone="error">{error}</Alert>
        </div>
      )}

      {devis && (
        <dl className="mt-4 space-y-1.5 border-t border-ink/[0.07] pt-4 text-sm text-muted">
          <div className="flex justify-between">
            <dt>
              {formatXOF(devis.tarifJournee)} × {devis.nbNuits} nuit(s)
            </dt>
            <dd className="tabular">{formatXOF(devis.sousTotal)}</dd>
          </div>
          {devis.remiseSejourProlonge > 0 && (
            <div className="flex justify-between text-brand-dark">
              <dt>Remise séjour prolongé</dt>
              <dd className="tabular">− {formatXOF(devis.remiseSejourProlonge)}</dd>
            </div>
          )}
          <div className="flex justify-between">
            <dt>Frais de service monbail</dt>
            <dd className="tabular">{formatXOF(devis.fraisService)}</dd>
          </div>
          <div className="flex justify-between pt-1 font-semibold text-ink">
            <dt>Total à payer</dt>
            <dd className="tabular">{formatXOF(devis.totalADeposer)}</dd>
          </div>
        </dl>
      )}

      {!connecte ? (
        <p className="mt-4 text-sm text-muted">
          <Link href="/connexion" className="font-medium text-brand hover:underline">
            Connectez-vous
          </Link>{' '}
          pour envoyer une demande de réservation.
        </p>
      ) : estHote ? null : !kycOk ? (
        <div className="mt-4">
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
          variant="brand"
          className="mt-4 w-full"
          onClick={demander}
          loading={busy}
          disabled={!devis || !devis.disponible}
        >
          Demander à réserver
        </Button>
      )}

      {dispo && dispo.blocks.length > 0 && (
        <div className="mt-4 text-xs text-faint">
          <p className="font-medium text-muted">Périodes déjà indisponibles :</p>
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
  const locationVente = listing.transactionType === 'LOCATION_VENTE';
  const indisponible = listing.status !== 'PUBLIEE';

  const titre = vente ? 'Acheter en toute sécurité' : locationVente ? 'Louer avec option d’achat' : 'Réserver ce logement';
  const verbe = vente ? 'faire une offre sécurisée' : locationVente ? 'ouvrir le séquestre location-vente' : 'réserver via séquestre';

  if (status !== 'authenticated' || !user) {
    return (
      <Card>
        <CardTitle>{titre}</CardTitle>
        <p className="mt-1.5 text-sm leading-relaxed text-muted">
          <Link href="/connexion" className="font-medium text-brand hover:underline">
            Connectez-vous
          </Link>{' '}
          pour {verbe}. Votre argent est conservé par monbail jusqu’à la vérification.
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
      const path = vente ? '/sequestre-vente' : locationVente ? '/sequestre-location-vente' : '/escrow';
      const res = await authFetch<{ id: string }>(path, {
        method: 'POST',
        body: JSON.stringify({ listingId: listing.id }),
      });
      const dest = vente
        ? `/compte/sequestres/vente/${res.id}`
        : locationVente
          ? `/compte/sequestres/location-vente/${res.id}`
          : `/compte/sequestres/${res.id}`;
      router.push(dest);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Impossible d’ouvrir le séquestre');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardTitle>{titre}</CardTitle>
      <p className="mt-1.5 text-xs leading-relaxed text-muted">
        {vente
          ? 'Vous déposez des arrhes en séquestre. monbail ne les verse au vendeur qu’après l’acte notarié ; en cas d’annulation, vous êtes remboursé.'
          : locationVente
            ? 'Vous déposez l’avance et la caution en séquestre, comme un bail classique. Chaque mensualité créditera ensuite une part vers le prix d’achat convenu.'
            : 'Vous déposez l’avance et la caution en séquestre. L’avance n’est versée au bailleur qu’après confirmation de votre entrée dans les lieux.'}
      </p>
      {error && (
        <div className="mt-3">
          <Alert tone="error">{error}</Alert>
        </div>
      )}
      {indisponible ? (
        <p className="mt-3 text-sm text-faint">Cette annonce n’est plus disponible.</p>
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
        <Button variant="brand" className="mt-4 w-full" onClick={demarrer} loading={busy}>
          {vente ? 'Faire une offre sécurisée' : locationVente ? 'Ouvrir le séquestre' : 'Réserver via séquestre'}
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
      <CardTitle>Une question ?</CardTitle>
      <p className="mt-1.5 text-xs leading-relaxed text-muted">
        Discutez avec le bailleur dans la messagerie sécurisée. Vos coordonnées restent privées.
      </p>
      {error && (
        <div className="mt-3">
          <Alert tone="error">{error}</Alert>
        </div>
      )}
      {kycOk ? (
        <Button variant="secondary" size="sm" className="mt-3" onClick={contacter} loading={busy}>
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
      <p className="text-sm text-muted">
        <Link href="/connexion" className="font-medium text-brand hover:underline">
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
      <Button type="submit" variant="danger" size="sm" loading={busy}>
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
    return (
      <div className="grid place-items-center py-32">
        <Spinner />
      </div>
    );
  }
  if (error || !listing) {
    return (
      <main className="py-14">
        <Container size="narrow">
          <Alert tone="error">Cette annonce est introuvable ou n’est plus disponible.</Alert>
          <Link
            href="/annonces"
            className="mt-4 inline-block text-sm font-medium text-brand hover:underline"
          >
            ← Retour aux annonces
          </Link>
        </Container>
      </main>
    );
  }

  return (
    <main className="py-8 sm:py-12">
      <Container>
        <Link href="/annonces" className="text-sm font-medium text-brand hover:underline">
          ← Toutes les annonces
        </Link>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-5">
            <Gallery photos={listing.photos} />
            {listing.video && <VideoTour video={listing.video} />}
            <div>
              <h1 className="text-2xl font-medium tracking-tight text-ink sm:text-[28px]">
                {listing.titre}
              </h1>
              <p className="mt-2 flex flex-wrap items-center gap-x-1 text-sm text-muted">
                <Badge tone="neutral">{TRANSACTION_TYPE_LABEL[listing.transactionType]}</Badge>
                <span className="ml-1">
                  {PROPERTY_TYPE_LABEL[listing.type]} · {COMMUNE_LABEL[listing.commune]} —{' '}
                  {listing.quartier}
                </span>
              </p>
            </div>
            <p className="whitespace-pre-line text-sm leading-relaxed text-muted">
              {listing.description}
            </p>

            <Card>
              <CardTitle>Caractéristiques</CardTitle>
              <dl className="mt-3 grid grid-cols-2 gap-y-1.5 text-sm text-muted">
                <dt>Surface</dt>
                <dd className="tabular text-right font-medium text-ink">{listing.surfaceM2} m²</dd>
                {listing.nombrePieces != null && (
                  <>
                    <dt>Pièces</dt>
                    <dd className="tabular text-right font-medium text-ink">
                      {listing.nombrePieces}
                    </dd>
                  </>
                )}
                {listing.categorie === 'HABITATION' && listing.transactionType === 'LOCATION' && (
                  <>
                    <dt>Meublé</dt>
                    <dd className="text-right font-medium text-ink">
                      {listing.meuble ? 'Oui' : 'Non'}
                    </dd>
                  </>
                )}
                {listing.transactionType === 'VENTE' && listing.prixVenteM2 != null && (
                  <>
                    <dt>Prix au m²</dt>
                    <dd className="tabular text-right font-medium text-ink">
                      {formatXOF(listing.prixVenteM2)}
                    </dd>
                  </>
                )}
                {(listing.transactionType === 'LOCATION' || listing.transactionType === 'LOCATION_VENTE') &&
                  listing.loyerM2 != null && (
                    <>
                      <dt>Loyer au m²</dt>
                      <dd className="tabular text-right font-medium text-ink">
                        {formatXOF(listing.loyerM2)}
                      </dd>
                    </>
                  )}
                <dt>Adresse déclarée</dt>
                <dd className="text-right font-medium text-ink">{listing.adresseDeclaree}</dd>
                {listing.reperes && (
                  <>
                    <dt>Repères</dt>
                    <dd className="text-right font-medium text-ink">{listing.reperes}</dd>
                  </>
                )}
              </dl>
            </Card>

            {listing.geo && (
              <Card>
                <CardTitle>Localisation</CardTitle>
                <p className="mb-3 mt-1.5 text-xs text-muted">
                  Position déclarée par le propriétaire. Vérifiez toujours sur place avant de vous
                  engager.
                </p>
                <CarteApercu geo={listing.geo} />
              </Card>
            )}

            {listing.courteDuree && (
              <Card>
                <CardTitle>Règlement &amp; séjour</CardTitle>
                <dl className="mt-3 grid grid-cols-2 gap-y-1.5 text-sm text-muted">
                  <dt>Arrivée</dt>
                  <dd className="tabular text-right font-medium text-ink">
                    {listing.courteDuree.heureArriveeDebut} – {listing.courteDuree.heureArriveeFin}
                  </dd>
                  <dt>Départ avant</dt>
                  <dd className="tabular text-right font-medium text-ink">
                    {listing.courteDuree.heureDepart}
                  </dd>
                  <dt>Capacité</dt>
                  <dd className="tabular text-right font-medium text-ink">
                    {listing.courteDuree.capaciteVoyageurs} voyageur(s)
                  </dd>
                </dl>
                <ul className="mt-3 space-y-0.5 text-xs text-muted">
                  <li>{listing.courteDuree.animauxAutorises ? '✓' : '✕'} Animaux</li>
                  <li>{listing.courteDuree.fumeurAutorise ? '✓' : '✕'} Fumeur</li>
                  <li>{listing.courteDuree.mineursAutorises ? '✓' : '✕'} Mineurs</li>
                  <li>{listing.courteDuree.fetesAutorisees ? '✓' : '✕'} Fêtes / événements</li>
                </ul>
                {listing.courteDuree.reglesComplementaires && (
                  <p className="mt-3 whitespace-pre-line text-xs leading-relaxed text-muted">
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
              <p className="tabular text-2xl font-semibold tracking-tight text-ink-strong">
                {montantAnnonce(listing)}
              </p>
              {listing.transactionType === 'COURTE_DUREE' && listing.courteDuree ? (
                <>
                  <p className="text-xs text-faint">par nuitée</p>
                  <dl className="mt-4 space-y-1.5 text-sm text-muted">
                    {listing.courteDuree.tarifDemiJournee != null && (
                      <div className="flex justify-between">
                        <dt>Demi-journée</dt>
                        <dd className="tabular font-medium text-ink">
                          {formatXOF(listing.courteDuree.tarifDemiJournee)}
                        </dd>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <dt>Séjour</dt>
                      <dd className="tabular font-medium text-ink">
                        {listing.courteDuree.sejourMinNuits} –{' '}
                        {listing.courteDuree.sejourMaxNuits ?? '∞'} nuits
                      </dd>
                    </div>
                    {listing.courteDuree.sejourProlongeRemisePct != null && (
                      <div className="flex justify-between text-brand-dark">
                        <dt>Séjour prolongé</dt>
                        <dd className="tabular font-medium">
                          −{listing.courteDuree.sejourProlongeRemisePct}% dès{' '}
                          {listing.courteDuree.sejourProlongeSeuilNuits} nuits
                        </dd>
                      </div>
                    )}
                  </dl>
                  <p className="mt-3 text-xs text-faint">
                    Annulation :{' '}
                    {CANCELLATION_POLICY_LABEL[listing.courteDuree.politiqueAnnulation]}. Aucune
                    caution.
                  </p>
                </>
              ) : listing.transactionType === 'VENTE' ? (
                <>
                  <p className="text-xs text-faint">prix de vente</p>
                  <p className="mt-4 text-xs leading-relaxed text-muted">
                    Vente entre particuliers. Exigez le titre foncier ou l’ACD, faites établir l’acte
                    par un notaire, et ne versez aucune somme avant la signature.
                  </p>
                </>
              ) : listing.transactionType === 'LOCATION_VENTE' ? (
                <>
                  <p className="text-xs text-faint">par mois, option d’achat incluse</p>
                  <dl className="mt-4 space-y-1.5 text-sm text-muted">
                    {listing.avanceDemandee != null && (
                      <div className="flex justify-between">
                        <dt>Avance demandée</dt>
                        <dd className="tabular font-medium text-ink">{formatXOF(listing.avanceDemandee)}</dd>
                      </div>
                    )}
                    {listing.cautionDemandee != null && (
                      <div className="flex justify-between">
                        <dt>Caution</dt>
                        <dd className="tabular font-medium text-ink">{formatXOF(listing.cautionDemandee)}</dd>
                      </div>
                    )}
                    {listing.prixConvenu != null && (
                      <div className="flex justify-between">
                        <dt>Prix d’achat convenu</dt>
                        <dd className="tabular font-medium text-ink">{formatXOF(listing.prixConvenu)}</dd>
                      </div>
                    )}
                    {listing.partAchatPourcentage != null && (
                      <div className="flex justify-between">
                        <dt>Part créditée / mensualité</dt>
                        <dd className="tabular font-medium text-ink">{listing.partAchatPourcentage}%</dd>
                      </div>
                    )}
                    {listing.dureeOptionMois != null && (
                      <div className="flex justify-between">
                        <dt>Durée de l’option</dt>
                        <dd className="tabular font-medium text-ink">{listing.dureeOptionMois} mois</dd>
                      </div>
                    )}
                  </dl>
                  <p className="mt-3 text-xs leading-relaxed text-faint">
                    Bail classique plafonné par la loi n°2019-576. Si l’option n’est pas levée à
                    temps, la part créditée reste acquise au bailleur — elle n’est pas remboursée.
                  </p>
                </>
              ) : (
                <>
                  <p className="text-xs text-faint">par mois</p>
                  <dl className="mt-4 space-y-1.5 text-sm text-muted">
                    {listing.avanceDemandee != null && (
                      <div className="flex justify-between">
                        <dt>Avance demandée</dt>
                        <dd className="tabular font-medium text-ink">
                          {formatXOF(listing.avanceDemandee)}
                          {listing.avanceMois != null ? ` (${listing.avanceMois} mois)` : ''}
                        </dd>
                      </div>
                    )}
                    {listing.cautionDemandee != null && (
                      <div className="flex justify-between">
                        <dt>Caution</dt>
                        <dd className="tabular font-medium text-ink">
                          {formatXOF(listing.cautionDemandee)}
                          {listing.cautionMois != null ? ` (${listing.cautionMois} mois)` : ''}
                        </dd>
                      </div>
                    )}
                  </dl>
                  <p className="mt-3 text-xs leading-relaxed text-faint">
                    {listing.categorie === 'HABITATION'
                      ? 'Plafonds légaux (loi n°2019-576) : avance et caution limitées à 2 mois chacune.'
                      : 'Bail commercial : les montants d’avance et de caution sont libres et négociés directement.'}
                  </p>
                </>
              )}
            </Card>

            <Card>
              <div className="flex items-center justify-between">
                <CardTitle>Vérification</CardTitle>
                <Badge tone={listing.verificationLevel === 'NON_VERIFIE' ? 'neutral' : 'success'}>
                  {VERIF_LABEL[listing.verificationLevel]}
                </Badge>
              </div>
              <ul className="mt-3 space-y-1 text-xs text-muted">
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
              <CardTitle>Propriétaire</CardTitle>
              <p className="mt-1.5 font-medium text-ink">{listing.proprietaire.fullName}</p>
              <div className="mt-2 flex flex-wrap gap-1">
                {listing.proprietaire.badges.map((b) => (
                  <Badge key={b} tone="brand">
                    {b.replace(/_/g, ' ').toLowerCase()}
                  </Badge>
                ))}
                {listing.proprietaire.monbailScore != null && (
                  <Badge tone="neutral">score {listing.proprietaire.monbailScore}</Badge>
                )}
              </div>
              <p className="mt-3 text-xs leading-relaxed text-faint">
                Échangez toujours par la messagerie sécurisée (numéros masqués). N’envoyez jamais
                d’avance sans avoir visité le bien.
              </p>
            </Card>

            <Card>
              <button
                type="button"
                onClick={() => setReportOpen((o) => !o)}
                className="text-sm font-medium text-critical hover:underline"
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
      </Container>
    </main>
  );
}
