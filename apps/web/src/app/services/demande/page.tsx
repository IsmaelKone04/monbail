'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useMemo, useState } from 'react';
import { Commune, type ServiceRequestView, type ServiceType } from '@monbail/domain';
import { Alert, Button, Card, Field, Input, Select } from '@/components/ui';
import { RequireAuth } from '@/components/require-auth';
import {
  EstimationApercu,
  ServiceCritereFields,
  emptyServiceForm,
  estimationDepuisForm,
  type ServiceForm,
} from '@/components/service-estimateur';
import { ApiError, useSession } from '@/lib/session';
import { COMMUNE_LABEL, SERVICE_TYPE_LABEL } from '@/lib/labels';

function formFromParams(params: URLSearchParams): ServiceForm {
  const type: ServiceType = params.get('type') === 'MENAGE' ? 'MENAGE' : 'DEMENAGEMENT';
  const base = emptyServiceForm(type);
  return {
    ...base,
    surfaceM2: params.get('surfaceM2') ?? '',
    nombrePieces: params.get('nombrePieces') ?? '',
    distance: (params.get('distance') as ServiceForm['distance']) || base.distance,
    etagesSansAscenseur: params.get('etagesSansAscenseur') ?? '0',
    emballage: params.get('emballage') === '1',
    menageApprofondi: params.get('menageApprofondi') === '1',
    vitres: params.get('vitres') === '1',
  };
}

function DemandeInner() {
  const params = useSearchParams();
  const router = useRouter();
  const { authFetch } = useSession();

  const [form, setForm] = useState<ServiceForm>(() => formFromParams(params));
  const [commune, setCommune] = useState('');
  const [communeDepart, setCommuneDepart] = useState('');
  const [quartier, setQuartier] = useState('');
  const [adresse, setAdresse] = useState('');
  const [dateSouhaitee, setDateSouhaitee] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof ServiceForm>(key: K, value: ServiceForm[K]): void =>
    setForm((f) => ({ ...f, [key]: value }));
  const estimation = useMemo(() => estimationDepuisForm(form), [form]);
  const escrowId = params.get('escrowId') ?? undefined;

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    if (!estimation) {
      setError('Renseignez la surface et le nombre de pièces.');
      return;
    }
    setBusy(true);
    try {
      const created = await authFetch<ServiceRequestView>('/services/demandes', {
        method: 'POST',
        body: JSON.stringify({
          type: form.type,
          surfaceM2: Number(form.surfaceM2),
          nombrePieces: Number(form.nombrePieces),
          commune,
          quartier: quartier.trim() || undefined,
          adresse: adresse.trim() || undefined,
          notes: notes.trim() || undefined,
          dateSouhaitee: dateSouhaitee || undefined,
          escrowId,
          ...(form.type === 'DEMENAGEMENT'
            ? {
                communeDepart: communeDepart || undefined,
                distance: form.distance,
                etagesSansAscenseur: Number(form.etagesSansAscenseur) || 0,
                emballage: form.emballage,
              }
            : {
                menageApprofondi: form.menageApprofondi,
                vitres: form.vitres,
              }),
        }),
      });
      router.push(`/compte/services/${created.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Envoi impossible');
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-2xl space-y-5 px-5 py-8">
      <Link href="/services" className="text-sm text-brand hover:underline">
        ← Déménagement & ménage
      </Link>
      <h1 className="text-2xl font-bold">Demande de {SERVICE_TYPE_LABEL[form.type].toLowerCase()}</h1>

      <form onSubmit={submit} className="space-y-5">
        <Card className="space-y-3">
          <div className="flex gap-2">
            {(['DEMENAGEMENT', 'MENAGE'] as ServiceType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setForm(emptyServiceForm(t))}
                className={
                  form.type === t
                    ? 'rounded-lg bg-brand px-3 py-1.5 text-sm font-semibold text-white'
                    : 'rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50'
                }
              >
                {SERVICE_TYPE_LABEL[t]}
              </button>
            ))}
          </div>
          <ServiceCritereFields form={form} set={set} />
        </Card>

        <Card className="space-y-3">
          <h2 className="font-semibold text-slate-800">
            {form.type === 'DEMENAGEMENT' ? 'Adresse d’arrivée' : 'Adresse de l’intervention'}
          </h2>
          {form.type === 'DEMENAGEMENT' && (
            <Field label="Commune de départ">
              <Select value={communeDepart} onChange={(e) => setCommuneDepart(e.target.value)} required>
                <option value="">Choisir…</option>
                {Object.values(Commune).map((c) => (
                  <option key={c} value={c}>
                    {COMMUNE_LABEL[c]}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field label={form.type === 'DEMENAGEMENT' ? 'Commune d’arrivée' : 'Commune'}>
            <Select value={commune} onChange={(e) => setCommune(e.target.value)} required>
              <option value="">Choisir…</option>
              {Object.values(Commune).map((c) => (
                <option key={c} value={c}>
                  {COMMUNE_LABEL[c]}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Quartier (facultatif)">
              <Input value={quartier} onChange={(e) => setQuartier(e.target.value)} maxLength={80} />
            </Field>
            <Field label="Date souhaitée (facultatif)">
              <Input
                type="date"
                value={dateSouhaitee}
                onChange={(e) => setDateSouhaitee(e.target.value)}
              />
            </Field>
          </div>
          <Field label="Adresse / repère (facultatif)">
            <Input value={adresse} onChange={(e) => setAdresse(e.target.value)} maxLength={160} />
          </Field>
          <Field label="Précisions (facultatif)" hint="Ascenseur, accès camion, objets volumineux…">
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              maxLength={2000}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
            />
          </Field>
        </Card>

        <EstimationApercu estimation={estimation} />

        {error && <Alert tone="error">{error}</Alert>}
        <Button type="submit" loading={busy}>
          Envoyer ma demande
        </Button>
        <p className="text-xs text-slate-500">
          L’équipe monbail vous recontacte pour qualifier la demande et vous transmettre un devis
          ferme. Vous restez libre de refuser.
        </p>
      </form>
    </main>
  );
}

export default function ServiceDemandePage() {
  return (
    <RequireAuth>
      <Suspense
        fallback={
          <main className="mx-auto max-w-2xl px-5 py-8 text-sm text-slate-400">Chargement…</main>
        }
      >
        <DemandeInner />
      </Suspense>
    </RequireAuth>
  );
}
