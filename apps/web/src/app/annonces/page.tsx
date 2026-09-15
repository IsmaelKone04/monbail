'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  Commune,
  PropertyCategory,
  TransactionType,
  budgetRange,
  typesDeCategorie,
  type SearchListingsInput,
} from '@monbail/domain';
import { ListingCard } from '@/components/listing-card';
import { Alert, Button, Container, Field, Input, PageHeader, Select, Skeleton } from '@/components/ui';
import { cn } from '@/lib/cn';
import { useListingSearch } from '@/lib/queries';
import {
  COMMUNE_LABEL,
  PROPERTY_CATEGORY_LABEL,
  PROPERTY_TYPE_LABEL,
  formatXOF,
} from '@/lib/labels';

type Filters = Partial<SearchListingsInput>;

const TRANSACTION_TABS: Array<{ value: TransactionType | undefined; label: string }> = [
  { value: undefined, label: 'Tout' },
  { value: 'LOCATION', label: 'Location' },
  { value: 'VENTE', label: 'Vente' },
  { value: 'LOCATION_VENTE', label: 'Location-vente' },
];

export default function AnnoncesPage() {
  const [filters, setFilters] = useState<Filters>({ tri: 'RECENT', page: 1 });
  const { data, isLoading, error } = useListingSearch(filters);

  function set<K extends keyof Filters>(key: K, value: Filters[K]): void {
    setFilters((prev) => ({ ...prev, [key]: value, page: 1 }));
  }

  const isVente = filters.transactionType === 'VENTE';
  const fourchette =
    !isVente && filters.budget ? budgetRange(Number(filters.budget)) : null;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <main className="py-10 sm:py-14">
      <Container>
        <PageHeader
          eyebrow="Particulier à particulier"
          title="Annonces"
          description="Chaque bien affiche son niveau de vérification. Réservation et paiement passent toujours par le séquestre monbail."
          actions={
            <>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/assistant-budget">Assistant budget</Link>
              </Button>
              <Button variant="brand" size="sm" asChild>
                <Link href="/compte/annonces/nouvelle">Publier une annonce</Link>
              </Button>
            </>
          }
        />

        <div className="mt-8 inline-flex rounded-full bg-sunken p-1 text-sm">
          {TRANSACTION_TABS.map((tab) => (
            <button
              key={tab.label}
              type="button"
              onClick={() =>
                setFilters((prev) => ({
                  ...prev,
                  transactionType: tab.value,
                  budget: tab.value === 'VENTE' ? undefined : prev.budget,
                  prixMax: tab.value === 'VENTE' ? prev.prixMax : undefined,
                  meuble: tab.value === 'VENTE' ? undefined : prev.meuble,
                  page: 1,
                }))
              }
              className={cn(
                'rounded-full px-4 py-1.5 font-medium transition-[background-color,color,box-shadow] duration-fast ease-out',
                filters.transactionType === tab.value
                  ? 'bg-surface text-ink shadow-xs'
                  : 'text-muted hover:text-ink',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="mt-4 grid gap-4 rounded-lg bg-surface p-5 shadow-sm ring-1 ring-inset ring-ink/[0.06] sm:grid-cols-2 lg:grid-cols-4">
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
              onChange={(e) => set('type', (e.target.value || undefined) as Filters['type'])}
            >
              <option value="">Tous</option>
              {Object.values(PropertyCategory).map((cat) => (
                <optgroup key={cat} label={PROPERTY_CATEGORY_LABEL[cat]}>
                  {typesDeCategorie(cat).map((t) => (
                    <option key={t} value={t}>
                      {PROPERTY_TYPE_LABEL[t]}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
          </Field>
          {isVente ? (
            <Field label="Prix maximum (FCFA)" hint="Filtre sur le prix de vente affiché">
              <Input
                type="number"
                inputMode="numeric"
                placeholder="Ex. 30000000"
                value={filters.prixMax ?? ''}
                onChange={(e) => set('prixMax', e.target.value ? Number(e.target.value) : undefined)}
              />
            </Field>
          ) : (
            <Field
              label="Budget mensuel (FCFA)"
              hint={
                fourchette
                  ? `Recherche ${formatXOF(fourchette.min)} – ${formatXOF(fourchette.max)}`
                  : 'Fourchette ± 10 %'
              }
            >
              <Input
                type="number"
                inputMode="numeric"
                placeholder="Ex. 100000"
                value={filters.budget ?? ''}
                onChange={(e) => set('budget', e.target.value ? Number(e.target.value) : undefined)}
              />
            </Field>
          )}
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
          {!isVente && (
            <label className="flex items-center gap-2.5 text-sm text-muted">
              <input
                type="checkbox"
                className="h-4 w-4 rounded-[5px] border-ink/20 text-brand focus:ring-brand/30"
                checked={filters.meuble ?? false}
                onChange={(e) => set('meuble', e.target.checked || undefined)}
              />
              Meublé uniquement
            </label>
          )}
        </div>

        {isLoading && (
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-72 rounded-lg" />
            ))}
          </div>
        )}
        {error && (
          <div className="mt-8">
            <Alert tone="error">Impossible de charger les annonces.</Alert>
          </div>
        )}

        {data && data.items.length === 0 && (
          <div className="mt-8">
            <Alert tone="info">Aucune annonce ne correspond à ces critères pour le moment.</Alert>
          </div>
        )}

        {data && data.items.length > 0 && (
          <>
            <p className="mt-8 text-[13px] text-muted">
              <span className="tabular font-medium text-ink">{data.total}</span> annonce(s)
            </p>
            <div className="mt-3 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {data.items.map((l) => (
                <ListingCard key={l.id} listing={l} />
              ))}
            </div>
            {totalPages > 1 && (
              <div className="mt-8 flex items-center justify-center gap-4">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={(filters.page ?? 1) <= 1}
                  onClick={() => setFilters((p) => ({ ...p, page: (p.page ?? 1) - 1 }))}
                >
                  Précédent
                </Button>
                <span className="tabular text-[13px] text-muted">
                  Page {filters.page ?? 1} / {totalPages}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={(filters.page ?? 1) >= totalPages}
                  onClick={() => setFilters((p) => ({ ...p, page: (p.page ?? 1) + 1 }))}
                >
                  Suivant
                </Button>
              </div>
            )}
          </>
        )}
      </Container>
    </main>
  );
}
