'use client';

import Link from 'next/link';
import type { HelpArticleCategory } from '@monbail/domain';
import { Alert, Card } from '@/components/ui';
import { useHelpArticles } from '@/lib/queries';
import { HELP_CATEGORY_LABEL } from '@/lib/labels';

const ORDRE: HelpArticleCategory[] = [
  'DEMARRAGE',
  'SEQUESTRE_PAIEMENT',
  'SECURITE_FRAUDE',
  'ANNONCES',
  'LITIGES',
  'COMPTE_KYC',
];

export default function AidePage() {
  const { data, isLoading, error } = useHelpArticles();

  const parCategorie = new Map<HelpArticleCategory, typeof data>();
  for (const a of data ?? []) {
    const arr = parCategorie.get(a.categorie) ?? [];
    arr!.push(a);
    parCategorie.set(a.categorie, arr);
  }

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-5 py-8">
      <div>
        <h1 className="text-2xl font-bold">Centre d’aide</h1>
        <p className="mt-1 text-sm text-slate-500">
          Comment fonctionne le séquestre, comment repérer une arnaque, vérifier une annonce…
        </p>
      </div>

      <Card className="flex flex-wrap items-center justify-between gap-3 bg-brand-light">
        <p className="text-sm text-brand-dark">
          Vous n’avez pas trouvé votre réponse ? Notre équipe répond vite.
        </p>
        <Link
          href="/aide/contact"
          className="rounded-lg bg-brand px-3 py-2 text-sm font-semibold text-white hover:bg-brand-dark"
        >
          Contacter le support
        </Link>
      </Card>

      {error && <Alert tone="error">Impossible de charger le centre d’aide.</Alert>}
      {isLoading && <p className="text-sm text-slate-400">Chargement…</p>}

      {ORDRE.filter((c) => parCategorie.has(c)).map((cat) => (
        <section key={cat} className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
            {HELP_CATEGORY_LABEL[cat]}
          </h2>
          <div className="space-y-2">
            {parCategorie.get(cat)!.map((a) => (
              <Link key={a.slug} href={`/aide/${a.slug}`}>
                <Card className="transition hover:border-brand">
                  <p className="font-semibold">{a.titre}</p>
                  <p className="mt-1 text-sm text-slate-500">{a.resume}</p>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
