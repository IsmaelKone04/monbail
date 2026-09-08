'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  Commune,
  PropertyType,
  RENT_MIN,
  type BudgetAssistantInput,
  type ListingSummary,
} from '@monbail/domain';
import { ListingCard } from '@/components/listing-card';
import {
  Alert,
  Button,
  Card,
  CardTitle,
  Container,
  Field,
  Input,
  PageHeader,
  Select,
} from '@/components/ui';
import { ApiError } from '@/lib/api';
import { useAffordability, useBudgetAssistant } from '@/lib/queries';
import { useSession } from '@/lib/session';
import { COMMUNE_LABEL, PROPERTY_TYPE_LABEL, formatXOF } from '@/lib/labels';

interface FormState {
  budget: string;
  revenuMensuel: string;
  commune: Commune | '';
  quartier: string;
  type: PropertyType | '';
  nombrePiecesMin: string;
  meuble: boolean;
}

const EMPTY: FormState = {
  budget: '',
  revenuMensuel: '',
  commune: '',
  quartier: '',
  type: '',
  nombrePiecesMin: '',
  meuble: false,
};

function toAssistantParams(f: FormState): Partial<BudgetAssistantInput> {
  return {
    budget: f.budget ? Number(f.budget) : undefined,
    commune: f.commune || undefined,
    quartier: f.quartier.trim() || undefined,
    type: f.type || undefined,
    nombrePiecesMin: f.nombrePiecesMin ? Number(f.nombrePiecesMin) : undefined,
    meuble: f.meuble || undefined,
  };
}

function Grid({ items }: { items: ListingSummary[] }) {
  return (
    <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((l) => (
        <ListingCard key={l.id} listing={l} />
      ))}
    </div>
  );
}

export default function AssistantBudgetPage() {
  const { status, authFetch } = useSession();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [applied, setApplied] = useState<FormState | null>(null);

  const budgetOk = applied != null && Number(applied.budget) >= RENT_MIN;
  const revenuOk = applied != null && Number(applied.revenuMensuel) > 0;

  const assistant = useBudgetAssistant(applied ? toAssistantParams(applied) : {}, budgetOk);
  const afford = useAffordability(
    applied
      ? {
          revenuMensuel: applied.revenuMensuel ? Number(applied.revenuMensuel) : undefined,
          commune: applied.commune || undefined,
          type: applied.type || undefined,
        }
      : {},
    revenuOk,
  );

  const [saveOpen, setSaveOpen] = useState(false);
  const [label, setLabel] = useState('');
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function set<K extends keyof FormState>(key: K, value: FormState[K]): void {
    setForm((p) => ({ ...p, [key]: value }));
  }

  function onSubmit(e: React.FormEvent): void {
    e.preventDefault();
    setSaveMsg(null);
    setSaveOpen(false);
    setApplied(form);
  }

  async function saveSearch(): Promise<void> {
    if (!applied) return;
    setSaving(true);
    setSaveMsg(null);
    try {
      const p = toAssistantParams(applied);
      await authFetch('/recherche/sauvegardees', {
        method: 'POST',
        body: JSON.stringify({
          label: label.trim() || `Budget ${formatXOF(Number(applied.budget))}`,
          criteres: p,
          alertesActives: true,
        }),
      });
      setSaveMsg('Recherche sauvegardée. Vous serez alerté des nouvelles annonces.');
      setSaveOpen(false);
      setLabel('');
    } catch (err) {
      setSaveMsg(err instanceof ApiError ? err.message : 'Échec de la sauvegarde.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="py-10 sm:py-14">
      <Container>
        <PageHeader
          eyebrow="Budget intelligent"
          title="Assistant budget"
          description="Indiquez votre budget : monbail sépare les biens dans vos moyens et ceux à ± 10 %. Ajoutez votre revenu mensuel pour un conseil sur la règle du tiers et la colocation."
        />

        <form
          onSubmit={onSubmit}
          className="mt-8 grid gap-4 rounded-lg bg-surface p-5 shadow-sm ring-1 ring-inset ring-ink/[0.06] sm:grid-cols-2 lg:grid-cols-3"
        >
          <Field label="Budget mensuel (FCFA)" hint="Obligatoire — au moins 15 000">
            <Input
              type="number"
              inputMode="numeric"
              required
              placeholder="Ex. 100000"
              value={form.budget}
              onChange={(e) => set('budget', e.target.value)}
            />
          </Field>
          <Field label="Revenu mensuel (FCFA)" hint="Optionnel — pour le conseil de solvabilité">
            <Input
              type="number"
              inputMode="numeric"
              placeholder="Ex. 300000"
              value={form.revenuMensuel}
              onChange={(e) => set('revenuMensuel', e.target.value)}
            />
          </Field>
          <Field label="Commune">
            <Select value={form.commune} onChange={(e) => set('commune', e.target.value as Commune | '')}>
              <option value="">Toutes</option>
              {Object.values(Commune).map((c) => (
                <option key={c} value={c}>
                  {COMMUNE_LABEL[c]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Quartier">
            <Input
              placeholder="Ex. Angré"
              value={form.quartier}
              onChange={(e) => set('quartier', e.target.value)}
            />
          </Field>
          <Field label="Type de bien">
            <Select value={form.type} onChange={(e) => set('type', e.target.value as PropertyType | '')}>
              <option value="">Tous</option>
              {Object.values(PropertyType).map((t) => (
                <option key={t} value={t}>
                  {PROPERTY_TYPE_LABEL[t]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Pièces minimum">
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              placeholder="Ex. 2"
              value={form.nombrePiecesMin}
              onChange={(e) => set('nombrePiecesMin', e.target.value)}
            />
          </Field>
          <label className="flex items-center gap-2.5 text-sm text-muted">
            <input
              type="checkbox"
              className="h-4 w-4 rounded-[5px] border-ink/20 text-brand focus:ring-brand/30"
              checked={form.meuble}
              onChange={(e) => set('meuble', e.target.checked)}
            />
            Meublé uniquement
          </label>
          <div className="sm:col-span-2 lg:col-span-3">
            <Button type="submit" variant="brand">
              Lancer l’assistant
            </Button>
          </div>
        </form>

        {applied && !budgetOk && (
          <div className="mt-6">
            <Alert tone="warning">Renseignez un budget d’au moins {formatXOF(RENT_MIN)}.</Alert>
          </div>
        )}

        {revenuOk && afford.data && (
          <Card className="mt-6">
            <CardTitle>Conseil de solvabilité</CardTitle>
            <p className="mt-2 text-sm leading-relaxed text-muted">{afford.data.message}</p>
            <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-[13px] text-muted">Loyer soutenable (seul)</dt>
                <dd className="tabular mt-0.5 text-lg font-semibold tracking-tight text-ink-strong">
                  {formatXOF(afford.data.loyerSoutenableSeul)}
                </dd>
              </div>
              <div>
                <dt className="text-[13px] text-muted">À deux</dt>
                <dd className="tabular mt-0.5 text-lg font-semibold tracking-tight text-ink-strong">
                  {formatXOF(afford.data.budgetParTaille[1] ?? 0)}
                </dd>
              </div>
              <div>
                <dt className="text-[13px] text-muted">
                  Loyer médian de la zone
                  {afford.data.echantillonZone > 0 ? ` (${afford.data.echantillonZone} relevés)` : ''}
                </dt>
                <dd className="tabular mt-0.5 text-lg font-semibold tracking-tight text-ink-strong">
                  {afford.data.loyerMedianZone > 0
                    ? formatXOF(afford.data.loyerMedianZone)
                    : 'donnée insuffisante'}
                </dd>
              </div>
            </dl>
            {afford.data.colocationSuggeree && (
              <p className="mt-4 rounded-sm bg-premium-wash px-3 py-2 text-xs text-premium">
                La colocation est recommandée pour cette zone. Filtrez sur « Chambre en colocation »
                dans les annonces.
              </p>
            )}
          </Card>
        )}

        {budgetOk && assistant.isLoading && (
          <p className="mt-8 text-sm text-faint">Recherche en cours…</p>
        )}
        {budgetOk && assistant.error && (
          <div className="mt-6">
            <Alert tone="error">
              {assistant.error instanceof ApiError
                ? assistant.error.message
                : 'Impossible de lancer l’assistant.'}
            </Alert>
          </div>
        )}

        {budgetOk && assistant.data && (
          <section className="mt-10 space-y-10">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted">
                Fourchette de recherche : {formatXOF(assistant.data.fourchette.min)} –{' '}
                {formatXOF(assistant.data.fourchette.max)}
              </p>
              {status === 'authenticated' ? (
                <Button variant="secondary" size="sm" type="button" onClick={() => setSaveOpen((o) => !o)}>
                  Sauvegarder cette recherche
                </Button>
              ) : (
                <Link
                  href="/connexion?suite=/assistant-budget"
                  className="text-sm font-medium text-brand hover:underline"
                >
                  Se connecter pour sauvegarder et être alerté
                </Link>
              )}
            </div>

            {saveOpen && (
              <div className="flex flex-wrap items-end gap-3 rounded-lg bg-sunken p-4">
                <Field label="Nom de la recherche">
                  <Input
                    value={label}
                    placeholder="Ex. 2 pièces Cocody < 120 000"
                    onChange={(e) => setLabel(e.target.value)}
                  />
                </Field>
                <Button type="button" variant="brand" onClick={saveSearch} loading={saving}>
                  Enregistrer
                </Button>
              </div>
            )}
            {saveMsg && (
              <Alert tone={saveMsg.startsWith('Recherche') ? 'success' : 'error'}>{saveMsg}</Alert>
            )}

            <div>
              <h2 className="text-lg font-medium tracking-tight text-ink">
                Dans votre budget ·{' '}
                <span className="tabular font-semibold">{assistant.data.totalExactes}</span>
              </h2>
              {assistant.data.exactes.length > 0 ? (
                <Grid items={assistant.data.exactes} />
              ) : (
                <div className="mt-3">
                  <Alert tone="info">
                    Aucune annonce publiée à ce niveau de loyer pour l’instant.
                  </Alert>
                </div>
              )}
            </div>

            <div>
              <h2 className="text-lg font-medium tracking-tight text-ink">
                Un peu au-dessus (± 10 %) ·{' '}
                <span className="tabular font-semibold">{assistant.data.totalApprochantes}</span>
              </h2>
              {assistant.data.approchantes.length > 0 ? (
                <Grid items={assistant.data.approchantes} />
              ) : (
                <p className="mt-2 text-sm text-faint">Rien juste au-dessus de votre budget.</p>
              )}
            </div>
          </section>
        )}
      </Container>
    </main>
  );
}
