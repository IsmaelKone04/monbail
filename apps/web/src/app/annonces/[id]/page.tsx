'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { ListingReportMotif, listingReportSchema, type Listing } from '@monbail/domain';
import { CarteApercu } from '@/components/carte/carte-apercu';
import { Alert, Badge, Button, Card, Field, Input, Select } from '@/components/ui';
import { useListing } from '@/lib/queries';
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

function EscrowStart({ listing }: { listing: Listing }) {
  const { status, user, authFetch } = useSession();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
            {listing.transactionType === 'VENTE' ? (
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
