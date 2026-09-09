'use client';

import Link from 'next/link';
import { FormulaireAnnonce } from '@/components/annonce/formulaire-annonce';
import { RequireAuth } from '@/components/require-auth';
import { Alert, PageHeader } from '@/components/ui';
import { useSession } from '@/lib/session';

function NouvelleAnnonceInner() {
  const { user } = useSession();
  const kycOk = user?.kycStatus === 'VERIFIE';

  return (
    <div className="max-w-2xl space-y-5">
      <Link href="/compte/annonces" className="text-sm text-brand hover:underline">
        ← Mes annonces
      </Link>
      <PageHeader
        eyebrow="Votre compte"
        title="Publier une annonce"
        description="Le formulaire s’adapte à la nature du bien. L’annonce passe en modération avant d’être visible ; les photos sont filigranées automatiquement."
      />

      {!kycOk && (
        <Alert tone="warning">
          Votre identité doit être vérifiée pour publier.{' '}
          <Link href="/compte/verification" className="font-medium underline">
            Vérifier maintenant
          </Link>
          .
        </Alert>
      )}

      <FormulaireAnnonce peutPublier={kycOk} />
    </div>
  );
}

export default function NouvelleAnnoncePage() {
  return (
    <RequireAuth roles={['PROPRIETAIRE', 'GESTIONNAIRE']}>
      <NouvelleAnnonceInner />
    </RequireAuth>
  );
}
