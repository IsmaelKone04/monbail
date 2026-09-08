'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { ServiceType } from '@monbail/domain';
import { Badge, Button, Card, CardTitle, Container, PageHeader } from '@/components/ui';
import { cn } from '@/lib/cn';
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

function TypeToggle({
  value,
  onChange,
}: {
  value: ServiceType;
  onChange: (t: ServiceType) => void;
}) {
  return (
    <div className="inline-flex rounded-full bg-sunken p-1 text-sm">
      {(['DEMENAGEMENT', 'MENAGE'] as ServiceType[]).map((t) => (
        <button
          key={t}
          type="button"
          onClick={() => onChange(t)}
          className={cn(
            'rounded-full px-4 py-1.5 font-medium transition-[background-color,color,box-shadow] duration-fast ease-out',
            value === t ? 'bg-surface text-ink shadow-xs' : 'text-muted hover:text-ink',
          )}
        >
          {SERVICE_TYPE_LABEL[t]}
        </button>
      ))}
    </div>
  );
}

export default function ServicesPage() {
  const { data: offres } = useServiceOffres();
  const [form, setForm] = useState<ServiceForm>(() => emptyServiceForm('DEMENAGEMENT'));
  const set = <K extends keyof ServiceForm>(key: K, value: ServiceForm[K]): void =>
    setForm((f) => ({ ...f, [key]: value }));

  const estimation = useMemo(() => estimationDepuisForm(form), [form]);
  const { data: prestataires } = useServiceProviders(form.type);

  return (
    <main className="py-10 sm:py-14">
      <Container className="space-y-10">
        <PageHeader
          eyebrow="Après votre séquestre"
          title="Déménagement & ménage"
          description="Vous venez de sécuriser un logement sur monbail ? Confiez le déménagement de vos biens et la remise en état de votre nouvelle demeure à des prestataires référencés. Estimation transparente, pas d’intermédiaire opaque."
        />

        <div className="grid gap-4 sm:grid-cols-2">
          {(offres ?? []).map((o) => (
            <Card key={o.type} className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <CardTitle>{o.titre}</CardTitle>
                <Badge tone="brand">dès {formatXOF(o.aPartirDe)}</Badge>
              </div>
              <p className="text-sm leading-relaxed text-muted">{o.description}</p>
              <ul className="space-y-1 text-xs text-faint">
                {o.inclus.map((i) => (
                  <li key={i}>• {i}</li>
                ))}
              </ul>
            </Card>
          ))}
        </div>

        <Card className="space-y-5">
          <CardTitle>Estimer ma prestation</CardTitle>
          <TypeToggle value={form.type} onChange={(t) => setForm(emptyServiceForm(t))} />

          <div className="grid gap-6 md:grid-cols-2">
            <ServiceCritereFields form={form} set={set} />
            <div className="space-y-3">
              <EstimationApercu estimation={estimation} />
              <Button asChild variant="brand" className="w-full">
                <Link href={`/services/demande?${critereQueryString(form)}`}>Déposer une demande</Link>
              </Button>
            </div>
          </div>
        </Card>

        <section className="space-y-3">
          <h2 className="text-sm font-semibold tracking-tight text-ink">
            Prestataires référencés — {SERVICE_TYPE_LABEL[form.type].toLowerCase()}
          </h2>
          {(prestataires ?? []).length === 0 ? (
            <p className="text-sm text-muted">
              Aucun prestataire publié pour l’instant. Déposez tout de même votre demande : l’équipe
              monbail vous rappelle pour la qualifier.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {(prestataires ?? []).map((p) => (
                <Card key={p.id} className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-ink">{p.nom}</p>
                    <p className="text-xs text-faint">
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
      </Container>
    </main>
  );
}
