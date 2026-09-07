'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { ServiceType } from '@monbail/domain';
import { Badge, Button, Card } from '@/components/ui';
import {
  EstimationApercu,
  ServiceCritereFields,
  emptyServiceForm,
  estimationDepuisForm,
  type ServiceForm,
} from '@/components/service-estimateur';
import { useServiceOffres, useServiceProviders } from '@/lib/queries';
import { COMMUNE_LABEL, SERVICE_TYPE_LABEL, formatXOF } from '@/lib/labels';

function critereQueryString(form: ServiceForm): string {
  const q = new URLSearchParams({ type: form.type });
  if (form.surfaceM2) q.set('surfaceM2', form.surfaceM2);
  if (form.nombrePieces) q.set('nombrePieces', form.nombrePieces);
  if (form.type === 'DEMENAGEMENT') {
    q.set('distance', form.distance);
    if (form.etagesSansAscenseur && form.etagesSansAscenseur !== '0') {
      q.set('etagesSansAscenseur', form.etagesSansAscenseur);
    }
    if (form.emballage) q.set('emballage', '1');
  } else {
    if (form.menageApprofondi) q.set('menageApprofondi', '1');
    if (form.vitres) q.set('vitres', '1');
  }
  return q.toString();
}

export default function ServicesPage() {
  const { data: offres } = useServiceOffres();
  const [form, setForm] = useState<ServiceForm>(() => emptyServiceForm('DEMENAGEMENT'));
  const set = <K extends keyof ServiceForm>(key: K, value: ServiceForm[K]): void =>
    setForm((f) => ({ ...f, [key]: value }));

  const estimation = useMemo(() => estimationDepuisForm(form), [form]);
  const { data: prestataires } = useServiceProviders(form.type);

  return (
    <main className="mx-auto max-w-4xl space-y-8 px-5 py-8">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold">Déménagement & ménage</h1>
        <p className="max-w-2xl text-sm text-slate-600">
          Vous venez de sécuriser un logement sur monbail ? Confiez le déménagement de vos biens
          et la remise en état de votre nouvelle demeure à des prestataires référencés. Estimation
          transparente, pas d’intermédiaire opaque.
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2">
        {(offres ?? []).map((o) => (
          <Card key={o.type} className="space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">{o.titre}</h2>
              <Badge tone="brand">dès {formatXOF(o.aPartirDe)}</Badge>
            </div>
            <p className="text-sm text-slate-600">{o.description}</p>
            <ul className="space-y-1 text-xs text-slate-500">
              {o.inclus.map((i) => (
                <li key={i}>• {i}</li>
              ))}
            </ul>
          </Card>
        ))}
      </div>

      <Card className="space-y-4">
        <h2 className="font-semibold">Estimer ma prestation</h2>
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

        <div className="grid gap-5 md:grid-cols-2">
          <ServiceCritereFields form={form} set={set} />
          <div className="space-y-3">
            <EstimationApercu estimation={estimation} />
            <Link href={`/services/demande?${critereQueryString(form)}`}>
              <Button className="w-full">Déposer une demande</Button>
            </Link>
          </div>
        </div>
      </Card>

      <section className="space-y-3">
        <h2 className="font-semibold">
          Prestataires référencés — {SERVICE_TYPE_LABEL[form.type].toLowerCase()}
        </h2>
        {(prestataires ?? []).length === 0 ? (
          <p className="text-sm text-slate-500">
            Aucun prestataire publié pour l’instant. Déposez tout de même votre demande : l’équipe
            monbail vous rappelle pour la qualifier.
          </p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {(prestataires ?? []).map((p) => (
              <Card key={p.id} className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{p.nom}</p>
                  <p className="text-xs text-slate-500">
                    {p.communes.map((c) => COMMUNE_LABEL[c]).join(', ')}
                  </p>
                </div>
                {p.noteMoyenne != null && (
                  <Badge tone="success">
                    {p.noteMoyenne.toFixed(1)} ★ ({p.nbAvis})
                  </Badge>
                )}
              </Card>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
