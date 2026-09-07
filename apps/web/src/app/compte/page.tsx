'use client';

import Link from 'next/link';
import { RequireAuth } from '@/components/require-auth';
import { Alert, Badge, Button, Card } from '@/components/ui';
import { useAccount } from '@/lib/queries';
import { KYC_LABEL, KYC_TONE, ORG_LABEL, ROLE_LABEL, formatDate } from '@/lib/labels';

function AccountView() {
  const { data: account, isLoading, error } = useAccount();

  if (isLoading) {
    return <p className="mx-auto max-w-2xl px-5 py-12 text-sm text-slate-500">Chargement…</p>;
  }
  if (error || !account) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-12">
        <Alert tone="error">Impossible de charger votre compte.</Alert>
      </div>
    );
  }

  const canRunAgency = account.role === 'PROPRIETAIRE' || account.role === 'GESTIONNAIRE';

  return (
    <main className="mx-auto max-w-2xl space-y-6 px-5 py-10">
      <div>
        <h1 className="text-2xl font-bold">{account.fullName}</h1>
        <p className="mt-1 text-sm text-slate-600">
          {ROLE_LABEL[account.role]} · membre depuis {formatDate(account.memberSince)}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge tone={KYC_TONE[account.kycStatus]}>{KYC_LABEL[account.kycStatus]}</Badge>
          {account.mobileMoneyVerified && <Badge tone="brand">Mobile Money vérifié</Badge>}
          {account.monbailScore != null && (
            <Badge tone="neutral">Score monbail {account.monbailScore}/100</Badge>
          )}
          {account.badges.includes('AGENCE_AGREEE') && <Badge tone="success">Agence agréée</Badge>}
        </div>
      </div>

      <Card>
        <h2 className="text-sm font-semibold text-slate-700">Coordonnées</h2>
        <dl className="mt-3 space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-slate-500">Téléphone</dt>
            <dd className="font-medium">{account.phone}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">E-mail</dt>
            <dd className="font-medium">{account.email ?? '—'}</dd>
          </div>
        </dl>
        <Link href="/compte/profil" className="mt-4 inline-block text-sm font-medium text-brand hover:underline">
          Modifier mes informations
        </Link>
      </Card>

      <Card>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-700">Vérification d’identité (KYC)</h2>
            <p className="mt-1 text-sm text-slate-600">
              {account.kycStatus === 'VERIFIE'
                ? 'Votre identité est vérifiée : vous pouvez publier une annonce et engager un séquestre.'
                : account.kycStatus === 'EN_COURS'
                  ? 'Votre dossier est en cours d’examen par notre équipe.'
                  : account.kycStatus === 'REJETE'
                    ? `Dossier rejeté${account.kycRejectionReason ? ` : ${account.kycRejectionReason}` : ''}. Vous pouvez soumettre à nouveau.`
                    : 'Vérifiez votre identité pour débloquer la publication d’annonces et le séquestre.'}
            </p>
          </div>
        </div>
        {account.kycStatus !== 'VERIFIE' && account.kycStatus !== 'EN_COURS' && (
          <Link href="/compte/verification" className="mt-4 inline-block">
            <Button variant="secondary">Vérifier mon identité</Button>
          </Link>
        )}
        {account.kycStatus === 'EN_COURS' && (
          <Link
            href="/compte/verification"
            className="mt-4 inline-block text-sm font-medium text-brand hover:underline"
          >
            Voir mon dossier
          </Link>
        )}
      </Card>

      <Card>
        <h2 className="text-sm font-semibold text-slate-700">Confiance & support</h2>
        <p className="mt-1 text-sm text-slate-600">
          Votre monbail Score, vos demandes de support, le centre d’aide.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/compte/score">
            <Button variant="secondary">Mon monbail Score</Button>
          </Link>
          <Link href="/compte/support">
            <Button variant="ghost">Mes demandes de support</Button>
          </Link>
          <Link href="/compte/recus">
            <Button variant="ghost">Mes reçus</Button>
          </Link>
          <Link href="/aide">
            <Button variant="ghost">Centre d’aide</Button>
          </Link>
        </div>
      </Card>

      <Card>
        <h2 className="text-sm font-semibold text-slate-700">Déménagement & ménage</h2>
        <p className="mt-1 text-sm text-slate-600">
          Estimez et réservez un déménagement ou un ménage auprès de prestataires référencés pour
          votre emménagement.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/compte/services">
            <Button variant="secondary">Mes demandes de service</Button>
          </Link>
          <Link href="/services">
            <Button variant="ghost">Estimer une prestation</Button>
          </Link>
        </div>
      </Card>

      <Card>
        <h2 className="text-sm font-semibold text-slate-700">Mes recherches & alertes</h2>
        <p className="mt-1 text-sm text-slate-600">
          Sauvegardez une recherche depuis l’assistant budget : monbail vous alerte dès qu’une
          nouvelle annonce y correspond.
        </p>
        <div className="mt-4 flex gap-2">
          <Link href="/compte/recherches">
            <Button variant="secondary">Mes recherches</Button>
          </Link>
          <Link href="/assistant-budget">
            <Button variant="ghost">Assistant budget</Button>
          </Link>
        </div>
      </Card>

      {canRunAgency && (
        <Card>
          <h2 className="text-sm font-semibold text-slate-700">Mes annonces</h2>
          <p className="mt-1 text-sm text-slate-600">
            Publiez et suivez vos biens. Chaque annonce passe en modération avant d’être visible.
          </p>
          <div className="mt-4 flex gap-2">
            <Link href="/compte/annonces">
              <Button variant="secondary">Voir mes annonces</Button>
            </Link>
            <Link href="/compte/annonces/nouvelle">
              <Button>Publier</Button>
            </Link>
          </div>
        </Card>
      )}

      {canRunAgency && (
        <Card>
          <h2 className="text-sm font-semibold text-slate-700">Agence immobilière</h2>
          <p className="mt-1 text-sm text-slate-600">
            {account.organisationId
              ? `Vous gérez une agence (${ORG_LABEL[account.role === 'GESTIONNAIRE' ? 'AGREEE' : 'EN_ATTENTE']}).`
              : 'Vous représentez une agence agréée ? Déposez une demande d’agrément.'}
          </p>
          <Link href="/compte/agence" className="mt-4 inline-block">
            <Button variant="secondary">
              {account.organisationId ? 'Gérer mon agence' : 'Demander un agrément'}
            </Button>
          </Link>
        </Card>
      )}

      <Card>
        <h2 className="text-sm font-semibold text-slate-700">Sécurité</h2>
        <Link
          href="/compte/mot-de-passe"
          className="mt-3 inline-block text-sm font-medium text-brand hover:underline"
        >
          Changer mon mot de passe
        </Link>
      </Card>
    </main>
  );
}

export default function ComptePage() {
  return (
    <RequireAuth>
      <AccountView />
    </RequireAuth>
  );
}
