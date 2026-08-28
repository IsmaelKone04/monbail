'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Alert, Card } from '@/components/ui';
import { Markdown } from '@/components/markdown';
import { useHelpArticle } from '@/lib/queries';
import { HELP_CATEGORY_LABEL } from '@/lib/labels';

export default function ArticlePage() {
  const params = useParams<{ slug: string }>();
  const { data, isLoading, error } = useHelpArticle(params.slug);

  return (
    <main className="mx-auto max-w-2xl space-y-5 px-5 py-8">
      <Link href="/aide" className="text-sm text-brand hover:underline">
        ← Centre d’aide
      </Link>

      {error && <Alert tone="error">Article introuvable.</Alert>}
      {isLoading && <p className="text-sm text-slate-400">Chargement…</p>}

      {data && (
        <article className="space-y-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-brand">
              {HELP_CATEGORY_LABEL[data.categorie]}
            </p>
            <h1 className="mt-1 text-2xl font-bold">{data.titre}</h1>
          </div>
          <Card>
            <Markdown source={data.corps} />
          </Card>
          <Card className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-600">Cet article n’a pas répondu à votre question ?</p>
            <Link href="/aide/contact" className="text-sm font-semibold text-brand hover:underline">
              Contacter le support →
            </Link>
          </Card>
        </article>
      )}
    </main>
  );
}
