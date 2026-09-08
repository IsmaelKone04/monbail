'use client';

import Link from 'next/link';
import { FormulaireAnnonce } from '@/components/annonce/formulaire-annonce';
import { RequireAuth } from '@/components/require-auth';
import { Alert } from '@/components/ui';
import { useSession } from '@/lib/session';

function NouvelleAnnonceInner() {
  const { user } = useSession();
  const kycOk = user?.kycStatus === 'VERIFIE';

  return (
    <main className="mx-auto max-w-2xl space-y-5 px-5 py-8">
      <div>
        <Link href="/compte/annonces" className="text-sm text-brand hover:underline">
          ← Mes annonces
        </Link>
        <h1 className="mt-1 text-2xl font-bold">Publier une annonce</h1>
        <p className="text-sm text-slate-600">
          Le formulaire s’adapte à la nature du bien. L’annonce passe en modération avant d’être
          visible ; les photos sont filigranées automatiquement.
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

      <FormulaireAnnonce peutPublier={kycOk} />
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
