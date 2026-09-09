'use client';

import Link from 'next/link';
import { RequireAuth } from '@/components/require-auth';
import { Alert, Badge, Button, Card, CardTitle, Spinner } from '@/components/ui';
import { useAccount } from '@/lib/queries';
import { KYC_LABEL, KYC_TONE, ORG_LABEL, ROLE_LABEL, formatDate } from '@/lib/labels';

function Raccourci({ href, titre, texte }: { href: string; titre: string; texte: string }) {
  return (
    <Link
      href={href}
      className="group bg-surface p-5 transition-colors duration-fast ease-out hover:bg-sunken"
    >
      <p className="text-sm font-medium tracking-tight text-ink">{titre}</p>
      <p className="mt-1 text-[13px] text-muted">{texte}</p>
    </Link>
  );
}

function AccountView() {
  const { data: account, isLoading, error } = useAccount();

  if (isLoading) {
    return (
      <div className="grid place-items-center py-32">
        <Spinner />
      </div>
    );
  }
  if (error || !account) {
    return <Alert tone="error">Impossible de charger votre compte.</Alert>;
  }

  const canRunAgency = account.role === 'PROPRIETAIRE' || account.role === 'GESTIONNAIRE';
  const kycVerifie = account.kycStatus === 'VERIFIE';

  return (
    <div className="space-y-8">
      <div className="space-y-1.5">
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-faint">Votre compte</p>
        <h1 className="text-2xl font-medium tracking-tight text-ink sm:text-[28px]">
          {account.fullName}
        </h1>
        <p className="text-sm text-muted">
          {ROLE_LABEL[account.role]} · membre depuis {formatDate(account.memberSince)}
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <Badge tone={KYC_TONE[account.kycStatus]}>{KYC_LABEL[account.kycStatus]}</Badge>
          {account.mobileMoneyVerified && <Badge tone="brand">Mobile Money vérifié</Badge>}
          {account.monbailScore != null && (
            <Badge tone="neutral">Score monbail {account.monbailScore}/100</Badge>
          )}
          {account.badges.includes('AGENCE_AGREEE') && <Badge tone="success">Agence agréée</Badge>}
        </div>
      </div>

      <Card className="space-y-3">
        <div className="flex items-start justify-between gap-4">
          <div>
            <CardTitle>Vérification d’identité (KYC)</CardTitle>
            <p className="mt-1 text-sm text-muted">
              {kycVerifie
                ? 'Votre identité est vérifiée : vous pouvez publier une annonce et engager un séquestre.'
                : account.kycStatus === 'EN_COURS'
                  ? 'Votre dossier est en cours d’examen par notre équipe.'
                  : account.kycStatus === 'REJETE'
                    ? `Dossier rejeté${account.kycRejectionReason ? ` : ${account.kycRejectionReason}` : ''}. Vous pouvez soumettre à nouveau.`
                    : 'Vérifiez votre identité pour débloquer la publication d’annonces et le séquestre.'}
            </p>
          </div>
          <Badge tone={KYC_TONE[account.kycStatus]}>{KYC_LABEL[account.kycStatus]}</Badge>
        </div>
        {!kycVerifie && account.kycStatus !== 'EN_COURS' && (
          <Button asChild variant="brand" size="sm">
            <Link href="/compte/verification">Vérifier mon identité</Link>
          </Button>
        )}
        {account.kycStatus === 'EN_COURS' && (
          <Link
            href="/compte/verification"
            className="text-sm font-medium text-brand hover:underline"
          >
            Voir mon dossier
          </Link>
        )}
      </Card>

      <Card className="space-y-3">
        <CardTitle>Coordonnées</CardTitle>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted">Téléphone</dt>
            <dd className="font-medium text-ink">{account.phone}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted">E-mail</dt>
            <dd className="font-medium text-ink">{account.email ?? '—'}</dd>
          </div>
        </dl>
        <Link href="/compte/profil" className="text-sm font-medium text-brand hover:underline">
          Modifier mes informations
        </Link>
      </Card>

      {canRunAgency && (
        <Card className="space-y-3">
          <CardTitle>Agence immobilière</CardTitle>
          <p className="text-sm text-muted">
            {account.organisationId
              ? `Vous gérez une agence (${ORG_LABEL[account.role === 'GESTIONNAIRE' ? 'AGREEE' : 'EN_ATTENTE']}).`
              : 'Vous représentez une agence agréée ? Déposez une demande d’agrément.'}
          </p>
          <Button asChild variant="secondary" size="sm">
            <Link href="/compte/agence">
              {account.organisationId ? 'Gérer mon agence' : 'Demander un agrément'}
            </Link>
          </Button>
        </Card>
      )}

      <div>
        <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.14em] text-faint">
          Accès rapides
        </p>
        <div className="grid gap-px overflow-hidden rounded-lg bg-ink/[0.06] ring-1 ring-inset ring-ink/[0.06] sm:grid-cols-2">
          {canRunAgency && (
            <Raccourci
              href="/compte/annonces"
              titre="Mes annonces"
              texte="Publier, suivre la modération, promouvoir"
            />
          )}
          <Raccourci
            href="/compte/sequestres"
            titre="Séquestres"
            texte="Vos dépôts sous séquestre et leur avancement"
          />
          <Raccourci
            href="/compte/reservations"
            titre="Réservations"
            texte="Vos séjours courte durée"
          />
          <Raccourci
            href="/compte/recherches"
            titre="Recherches & alertes"
            texte="Soyez prévenu des nouvelles annonces"
          />
          <Raccourci href="/compte/recus" titre="Reçus" texte="Historique de vos paiements" />
          <Raccourci
            href="/compte/services"
            titre="Déménagement & ménage"
            texte="Estimez et réservez une prestation"
          />
          <Raccourci href="/compte/score" titre="monbail Score" texte="Votre réputation portable" />
          <Raccourci href="/compte/support" titre="Support" texte="Vos demandes d’assistance" />
        </div>
      </div>
    </div>
  );
}

export default function ComptePage() {
  return (
    <RequireAuth>
      <AccountView />
    </RequireAuth>
  );
}
