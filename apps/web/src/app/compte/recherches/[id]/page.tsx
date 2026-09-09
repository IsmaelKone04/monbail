'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { resumeCriteresRecherche, type SavedSearchResults } from '@monbail/domain';
import { ListingCard } from '@/components/listing-card';
import { RequireAuth } from '@/components/require-auth';
import { Alert, Spinner } from '@/components/ui';
import { useSession } from '@/lib/session';

function Inner({ id }: { id: string }) {
  const { authFetch } = useSession();
  const { data, isLoading, error } = useQuery({
    queryKey: ['recherche', 'sauvegardees', id, 'resultats'],
    queryFn: () => authFetch<SavedSearchResults>(`/recherche/sauvegardees/${id}/resultats`),
  });

  return (
    <div className="space-y-5">
      <Link href="/compte/recherches" className="text-sm text-brand hover:underline">
        ← Mes recherches
      </Link>

      {isLoading && (
        <div className="grid place-items-center py-24">
          <Spinner />
        </div>
      )}
      {error && <Alert tone="error">Recherche introuvable.</Alert>}

      {data && (
        <>
          <div className="space-y-1">
            <h1 className="text-2xl font-medium tracking-tight text-ink sm:text-[28px]">
              {data.recherche.label}
            </h1>
            <p className="text-sm text-muted">{resumeCriteresRecherche(data.recherche.criteres)}</p>
          </div>
          <p className="text-sm text-muted">
            <span className="tabular font-medium text-ink">{data.items.length}</span> annonce(s)
            aujourd’hui
          </p>
          {data.items.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {data.items.map((l) => (
                <ListingCard key={l.id} listing={l} />
              ))}
            </div>
          ) : (
            <Alert tone="info">Aucune annonce ne correspond pour le moment.</Alert>
          )}
        </>
      )}
    </div>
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
