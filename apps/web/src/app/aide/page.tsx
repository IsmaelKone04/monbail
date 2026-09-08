'use client';

import Link from 'next/link';
import type { HelpArticleCategory } from '@monbail/domain';
import { Alert, Button, Card, Container, PageHeader } from '@/components/ui';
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
    <main className="py-10 sm:py-14">
      <Container size="narrow" className="space-y-6">
        <PageHeader
          eyebrow="Centre d’aide"
          title="Centre d’aide"
          description="Comment fonctionne le séquestre, comment repérer une arnaque, vérifier une annonce…"
        />

        <Card className="flex flex-wrap items-center justify-between gap-3 bg-brand-light ring-brand/15">
          <p className="text-sm text-brand-dark">
            Vous n’avez pas trouvé votre réponse ? Notre équipe répond vite.
          </p>
          <Button asChild variant="brand" size="sm">
            <Link href="/aide/contact">Contacter le support</Link>
          </Button>
        </Card>

        {error && <Alert tone="error">Impossible de charger le centre d’aide.</Alert>}
        {isLoading && <p className="text-sm text-faint">Chargement…</p>}

        {ORDRE.filter((c) => parCategorie.has(c)).map((cat) => (
          <section key={cat} className="space-y-2.5">
            <h2 className="text-[11px] font-medium uppercase tracking-[0.14em] text-faint">
              {HELP_CATEGORY_LABEL[cat]}
            </h2>
            <div className="space-y-2">
              {parCategorie.get(cat)!.map((a) => (
                <Link key={a.slug} href={`/aide/${a.slug}`} className="block">
                  <Card interactive>
                    <p className="font-medium tracking-tight text-ink">{a.titre}</p>
                    <p className="mt-1 text-sm text-muted">{a.resume}</p>
                  </Card>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </Container>
    </main>
  );
}
