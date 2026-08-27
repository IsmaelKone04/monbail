'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { resumeCriteresRecherche, type SavedSearchResults } from '@monbail/domain';
import { ListingCard } from '@/components/listing-card';
import { RequireAuth } from '@/components/require-auth';
import { Alert } from '@/components/ui';
import { useSession } from '@/lib/session';

function Inner({ id }: { id: string }) {
  const { authFetch } = useSession();
  const { data, isLoading, error } = useQuery({
    queryKey: ['recherche', 'sauvegardees', id, 'resultats'],
    queryFn: () => authFetch<SavedSearchResults>(`/recherche/sauvegardees/${id}/resultats`),
  });

  return (
    <main className="mx-auto max-w-5xl px-5 py-8">
      <Link href="/compte/recherches" className="text-sm text-brand hover:underline">
        ← Mes recherches
      </Link>

      {isLoading && <p className="mt-6 text-sm text-slate-500">Chargement…</p>}
      {error && <Alert tone="error">Recherche introuvable.</Alert>}

      {data && (
        <>
          <h1 className="mt-2 text-2xl font-bold">{data.recherche.label}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {resumeCriteresRecherche(data.recherche.criteres)}
          </p>
          <p className="mt-4 text-sm text-slate-600">{data.items.length} annonce(s) aujourd’hui</p>
          {data.items.length > 0 ? (
            <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {data.items.map((l) => (
                <ListingCard key={l.id} listing={l} />
              ))}
            </div>
          ) : (
            <Alert tone="info">Aucune annonce ne correspond pour le moment.</Alert>
          )}
        </>
      )}
    </main>
  );
}

export default function RechercheResultatsPage() {
  const params = useParams<{ id: string }>();
  return (
    <RequireAuth>
      <Inner id={params.id} />
    </RequireAuth>
  );
}
