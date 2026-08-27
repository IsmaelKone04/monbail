'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  Commune,
  PropertyType,
  budgetRange,
  type SearchListingsInput,
} from '@monbail/domain';
import { ListingCard } from '@/components/listing-card';
import { Alert, Button, Field, Input, Select } from '@/components/ui';
import { useListingSearch } from '@/lib/queries';
import { COMMUNE_LABEL, PROPERTY_TYPE_LABEL, formatXOF } from '@/lib/labels';

type Filters = Partial<SearchListingsInput>;

export default function AnnoncesPage() {
  const [filters, setFilters] = useState<Filters>({ tri: 'RECENT', page: 1 });
  const { data, isLoading, error } = useListingSearch(filters);

  function set<K extends keyof Filters>(key: K, value: Filters[K]): void {
    setFilters((prev) => ({ ...prev, [key]: value, page: 1 }));
  }

  const fourchette = filters.budget ? budgetRange(Number(filters.budget)) : null;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <main className="mx-auto max-w-5xl px-5 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Annonces</h1>
        <div className="flex gap-4 text-sm font-medium">
          <Link href="/assistant-budget" className="text-brand hover:underline">
            Assistant budget
          </Link>
          <Link href="/compte/annonces/nouvelle" className="text-brand hover:underline">
            Publier une annonce
          </Link>
        </div>
      </div>

      <div className="mt-4 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Commune">
          <Select
            value={filters.commune ?? ''}
            onChange={(e) => set('commune', (e.target.value || undefined) as Commune | undefined)}
          >
            <option value="">Toutes</option>
            {Object.values(Commune).map((c) => (
              <option key={c} value={c}>
                {COMMUNE_LABEL[c]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Type de bien">
          <Select
            value={filters.type ?? ''}
            onChange={(e) => set('type', (e.target.value || undefined) as PropertyType | undefined)}
          >
            <option value="">Tous</option>
            {Object.values(PropertyType).map((t) => (
              <option key={t} value={t}>
                {PROPERTY_TYPE_LABEL[t]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Budget mensuel (FCFA)" hint={fourchette ? `Recherche ${formatXOF(fourchette.min)} – ${formatXOF(fourchette.max)}` : 'Fourchette ± 10 %'}>
          <Input
            type="number"
            inputMode="numeric"
            placeholder="Ex. 100000"
            value={filters.budget ?? ''}
            onChange={(e) => set('budget', e.target.value ? Number(e.target.value) : undefined)}
          />
        </Field>
        <Field label="Trier par">
          <Select
            value={filters.tri ?? 'RECENT'}
            onChange={(e) => set('tri', e.target.value as Filters['tri'])}
          >
            <option value="RECENT">Plus récentes</option>
            <option value="PRIX_ASC">Prix croissant</option>
            <option value="PRIX_DESC">Prix décroissant</option>
          </Select>
        </Field>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={filters.meuble ?? false}
            onChange={(e) => set('meuble', e.target.checked || undefined)}
          />
          Meublé uniquement
        </label>
      </div>

      {isLoading && <p className="mt-8 text-sm text-slate-500">Chargement…</p>}
      {error && <Alert tone="error">Impossible de charger les annonces.</Alert>}

      {data && data.items.length === 0 && (
        <Alert tone="info">Aucune annonce ne correspond à ces critères pour le moment.</Alert>
      )}

      {data && data.items.length > 0 && (
        <>
          <p className="mt-6 text-sm text-slate-500">{data.total} annonce(s)</p>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.items.map((l) => (
              <ListingCard key={l.id} listing={l} />
            ))}
          </div>
          {totalPages > 1 && (
            <div className="mt-6 flex items-center justify-center gap-3">
              <Button
                variant="secondary"
                disabled={(filters.page ?? 1) <= 1}
                onClick={() => setFilters((p) => ({ ...p, page: (p.page ?? 1) - 1 }))}
              >
                Précédent
              </Button>
              <span className="text-sm text-slate-500">
                Page {filters.page ?? 1} / {totalPages}
              </span>
              <Button
                variant="secondary"
                disabled={(filters.page ?? 1) >= totalPages}
                onClick={() => setFilters((p) => ({ ...p, page: (p.page ?? 1) + 1 }))}
              >
                Suivant
              </Button>
            </div>
          )}
        </>
      )}
    </main>
  );
}
