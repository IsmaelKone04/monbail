'use client';

import { useEffect } from 'react';
import { Container } from '@/components/ui';

export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <Container size="narrow" className="py-32 text-center">
      <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-faint">Erreur</p>
      <h1 className="mt-4 text-3xl font-medium tracking-tight text-ink">Un souci est survenu</h1>
      <p className="mx-auto mt-3 max-w-sm text-sm text-muted">
        La page n’a pas pu s’afficher. Réessayez dans un instant.
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-8 inline-flex h-11 items-center rounded-full bg-ink px-5 text-sm font-medium text-surface shadow-sm transition-[transform,box-shadow] duration-fast ease-out hover:-translate-y-px hover:shadow-md"
      >
        Réessayer
      </button>
    </Container>
  );
}
