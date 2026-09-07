'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  LEGAL,
  plafondsLegauxApplicables,
  updateListingSchema,
  type MyListing,
} from '@monbail/domain';
import { PrixSuggere } from '@/components/prix-suggere';
import { RequireAuth } from '@/components/require-auth';
import { Alert, Button, Card, Field, Input } from '@/components/ui';
import { formatXOF } from '@/lib/labels';
import { ApiError, useSession } from '@/lib/session';

function ModifierInner() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { authFetch } = useSession();

  const { data: listing, isLoading } = useQuery({
    queryKey: ['listings', 'mine', params.id],
    queryFn: () => authFetch<MyListing>(`/listings/mine/${params.id}`),
  });

  const [form, setForm] = useState({
    titre: '',
    description: '',
    reperes: '',
    adresseDeclaree: '',
    loyerMensuel: '',
    avanceDemandee: '',
    cautionDemandee: '',
    prixVente: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!listing) return;
    setForm({
      titre: listing.titre,
      description: listing.description,
      reperes: listing.reperes ?? '',
      adresseDeclaree: listing.adresseDeclaree,
      loyerMensuel: listing.loyerMensuel != null ? String(listing.loyerMensuel) : '',
      avanceDemandee: listing.avanceDemandee != null ? String(listing.avanceDemandee) : '',
      cautionDemandee: listing.cautionDemandee != null ? String(listing.cautionDemandee) : '',
      prixVente: listing.prixVente != null ? String(listing.prixVente) : '',
    });
  }, [listing]);

  if (isLoading) {
    return <main className="mx-auto max-w-2xl px-5 py-12 text-sm text-slate-500">Chargement…</main>;
  }
  if (!listing) {
    return (
      <main className="mx-auto max-w-2xl px-5 py-12">
        <Alert tone="error">Annonce introuvable.</Alert>
      </main>
    );
  }
  if (!listing.modifiable) {
    return (
      <main className="mx-auto max-w-2xl space-y-4 px-5 py-12">
        <Alert tone="warning">
          Cette annonce n’est pas modifiable dans son état actuel ({listing.status}).
        </Alert>
        <Link href="/compte/annonces" className="text-sm text-brand hover:underline">
          ← Mes annonces
        </Link>
      </main>
    );
  }

  const isLocation = listing.transactionType === 'LOCATION';
  const plafondsOk = plafondsLegauxApplicables(listing.transactionType, listing.type);
  const plafond = (Number(form.loyerMensuel) || 0) * LEGAL.MAX_AVANCE_MOIS;

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    const payload = {
      titre: form.titre,
      description: form.description,
      reperes: form.reperes || null,
      adresseDeclaree: form.adresseDeclaree,
      ...(isLocation
        ? {
            loyerMensuel: Number(form.loyerMensuel),
            avanceDemandee: Number(form.avanceDemandee),
            cautionDemandee: Number(form.cautionDemandee),
          }
        : { prixVente: Number(form.prixVente) }),
    };
    const parsed = updateListingSchema.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Formulaire invalide');
      return;
    }
    setBusy(true);
    try {
      await authFetch(`/listings/${params.id}`, {
        method: 'PATCH',
        body: JSON.stringify(parsed.data),
      });
      queryClient.invalidateQueries({ queryKey: ['listings'] });
      router.push('/compte/annonces');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Enregistrement impossible');
    } finally {
      setBusy(false);
    }
  }

  const upd = <K extends keyof typeof form>(k: K, v: string): void =>
    setForm((p) => ({ ...p, [k]: v }));

  return (
    <main className="mx-auto max-w-2xl space-y-5 px-5 py-8">
      <div>
        <Link href="/compte/annonces" className="text-sm text-brand hover:underline">
          ← Mes annonces
        </Link>
        <h1 className="mt-1 text-2xl font-bold">Modifier l’annonce</h1>
        <p className="text-sm text-slate-600">
          Pour changer le type, la localisation ou les photos, retirez l’annonce et publiez-en une
          nouvelle.
        </p>
      </div>

      <form onSubmit={submit} className="space-y-4">
        {error && <Alert tone="error">{error}</Alert>}
        <Card className="space-y-3">
          <Field label="Titre">
            <Input value={form.titre} onChange={(e) => upd('titre', e.target.value)} />
          </Field>
          <Field label="Description">
            <textarea
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
              rows={4}
              value={form.description}
              onChange={(e) => upd('description', e.target.value)}
            />
          </Field>
          <Field label="Adresse déclarée">
            <Input value={form.adresseDeclaree} onChange={(e) => upd('adresseDeclaree', e.target.value)} />
          </Field>
          <Field label="Repères">
            <Input value={form.reperes} onChange={(e) => upd('reperes', e.target.value)} />
          </Field>
        </Card>

        <Card className="space-y-3">
          <PrixSuggere
            transactionType={listing.transactionType}
            type={listing.type}
            commune={listing.commune}
            quartier={listing.quartier}
            surfaceM2={listing.surfaceM2}
            montantSaisi={
              isLocation ? Number(form.loyerMensuel) || 0 : Number(form.prixVente) || 0
            }
            onUse={(montant) =>
              upd(isLocation ? 'loyerMensuel' : 'prixVente', String(montant))
            }
          />
        </Card>

        {isLocation ? (
          <Card className="grid gap-3 sm:grid-cols-3">
            <Field label="Loyer (FCFA)">
              <Input type="number" value={form.loyerMensuel} onChange={(e) => upd('loyerMensuel', e.target.value)} />
            </Field>
            <Field label="Avance (FCFA)" hint={plafondsOk ? `Max ${formatXOF(plafond)}` : 'Montant libre'}>
              <Input type="number" value={form.avanceDemandee} onChange={(e) => upd('avanceDemandee', e.target.value)} />
            </Field>
            <Field label="Caution (FCFA)" hint={plafondsOk ? `Max ${formatXOF(plafond)}` : 'Montant libre'}>
              <Input type="number" value={form.cautionDemandee} onChange={(e) => upd('cautionDemandee', e.target.value)} />
            </Field>
          </Card>
        ) : (
          <Card>
            <Field label="Prix de vente (FCFA)">
              <Input type="number" value={form.prixVente} onChange={(e) => upd('prixVente', e.target.value)} />
            </Field>
          </Card>
        )}

        <Button type="submit" loading={busy}>
          Enregistrer
        </Button>
      </form>
    </main>
  );
}

export default function ModifierAnnoncePage() {
  return (
    <RequireAuth>
      <ModifierInner />
    </RequireAuth>
  );
}
