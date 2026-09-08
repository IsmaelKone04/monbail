'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Alert, Card, Container } from '@/components/ui';
import { Markdown } from '@/components/markdown';
import { useHelpArticle } from '@/lib/queries';
import { HELP_CATEGORY_LABEL } from '@/lib/labels';

export default function ArticlePage() {
  const params = useParams<{ slug: string }>();
  const { data, isLoading, error } = useHelpArticle(params.slug);

  return (
    <main className="py-10 sm:py-14">
      <Container size="narrow" className="space-y-5">
        <Link href="/aide" className="text-sm font-medium text-brand hover:underline">
          ← Centre d’aide
        </Link>

        {error && <Alert tone="error">Article introuvable.</Alert>}
        {isLoading && <p className="text-sm text-faint">Chargement…</p>}

        {data && (
          <article className="space-y-5">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-brand">
                {HELP_CATEGORY_LABEL[data.categorie]}
              </p>
              <h1 className="mt-1.5 text-2xl font-medium tracking-tight text-ink sm:text-[28px]">
                {data.titre}
              </h1>
            </div>
            <Card>
              <Markdown source={data.corps} />
            </Card>
            <Card className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted">Cet article n’a pas répondu à votre question ?</p>
              <Link
                href="/aide/contact"
                className="text-sm font-medium text-brand hover:underline"
              >
                Contacter le support →
              </Link>
            </Card>
          </article>
        )}
      </Container>
    </main>
  );
}
