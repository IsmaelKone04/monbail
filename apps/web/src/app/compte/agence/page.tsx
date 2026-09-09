'use client';

import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { agencyOnboardingSchema, type OrganisationView } from '@monbail/domain';
import { RequireAuth } from '@/components/require-auth';
import { Alert, Badge, Button, Card, Field, Input, PageHeader, Spinner } from '@/components/ui';
import { useAccount, useMyOrganisation } from '@/lib/queries';
import { DOC_LABEL, ORG_LABEL, formatDate } from '@/lib/labels';
import { ApiError, useSession } from '@/lib/session';
import { uploadFile } from '@/lib/upload';

type DocKey = 'RCCM' | 'AGREMENT' | 'CARTE_PRO';
const DOCS: { key: DocKey; label: string }[] = [
  { key: 'RCCM', label: 'Registre du commerce (RCCM)' },
  { key: 'AGREMENT', label: 'Agrément d’agence immobilière' },
  { key: 'CARTE_PRO', label: 'Carte professionnelle' },
];

function OrganisationRecap({ org }: { org: OrganisationView }) {
  const tone =
    org.status === 'AGREEE' ? 'success' : org.status === 'REJETEE' ? 'danger' : 'warning';
  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-medium tracking-tight text-ink">{org.raisonSociale}</h2>
        <Badge tone={tone}>{ORG_LABEL[org.status]}</Badge>
      </div>
      <dl className="mt-3 space-y-1.5 text-sm">
        <div className="flex justify-between">
          <dt className="text-muted">RCCM</dt>
          <dd className="font-medium text-ink">{org.rccm}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted">Numéro d’agrément</dt>
          <dd className="font-medium text-ink">{org.numeroAgrement}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted">Déposé le</dt>
          <dd className="font-medium text-ink">{formatDate(org.createdAt)}</dd>
        </div>
      </dl>
      <ul className="mt-3 text-sm">
        {org.documents.map((doc) => (
          <li
            key={doc.id}
            className="flex items-center justify-between border-b border-ink/[0.05] py-2 last:border-0"
          >
            <span className="text-muted">{DOC_LABEL[doc.type] ?? doc.type}</span>
            {doc.viewUrl && (
              <a
                href={doc.viewUrl}
                target="_blank"
                rel="noreferrer"
                className="text-brand hover:underline"
              >
                voir
              </a>
            )}
          </li>
        ))}
      </ul>
      {org.status === 'EN_ATTENTE' && (
        <p className="mt-3 text-sm text-muted">
          Votre demande est en cours d’examen. Vous pourrez publier au nom de l’agence une fois
          l’agrément accordé.
        </p>
      )}
    </Card>
  );
}

function OnboardingForm() {
  const { authFetch } = useSession();
  const queryClient = useQueryClient();

  const [raisonSociale, setRaisonSociale] = useState('');
  const [rccm, setRccm] = useState('');
  const [numeroAgrement, setNumeroAgrement] = useState('');
  const [carteProfessionnelle, setCarteProfessionnelle] = useState('');
  const [files, setFiles] = useState<Partial<Record<DocKey, File>>>({});
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const filesReady = useMemo(() => DOCS.every((d) => files[d.key] instanceof File), [files]);

  async function onSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    if (!filesReady) {
      setError('Joignez les trois documents obligatoires.');
      return;
    }
    setSubmitting(true);
    try {
      const documents: { type: DocKey; storageKey: string }[] = [];
      for (const doc of DOCS) {
        setProgress(`Téléversement : ${doc.label}…`);
        const storageKey = await uploadFile(authFetch, files[doc.key] as File, 'ORG_DOC');
        documents.push({ type: doc.key, storageKey });
      }
      setProgress('Envoi de la demande…');
      const parsed = agencyOnboardingSchema.safeParse({
        raisonSociale,
        rccm,
        numeroAgrement,
        carteProfessionnelle,
        documents,
      });
      if (!parsed.success) {
        setError(parsed.error.issues[0]?.message ?? 'Formulaire invalide');
        return;
      }
      const org = await authFetch<OrganisationView>('/organisations/onboarding', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      queryClient.setQueryData(['organisation', 'mine'], org);
      queryClient.invalidateQueries({ queryKey: ['account'] });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : (err as Error).message);
    } finally {
      setSubmitting(false);
      setProgress(null);
    }
  }

  return (
    <Card>
      <form onSubmit={onSubmit} className="space-y-4">
        {error && <Alert tone="error">{error}</Alert>}
        <Field label="Raison sociale">
          <Input value={raisonSociale} onChange={(e) => setRaisonSociale(e.target.value)} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="RCCM">
            <Input value={rccm} onChange={(e) => setRccm(e.target.value)} />
          </Field>
          <Field label="Numéro d’agrément">
            <Input value={numeroAgrement} onChange={(e) => setNumeroAgrement(e.target.value)} />
          </Field>
        </div>
        <Field label="Carte professionnelle (numéro)">
          <Input
            value={carteProfessionnelle}
            onChange={(e) => setCarteProfessionnelle(e.target.value)}
          />
        </Field>
        <div className="space-y-3">
          {DOCS.map((doc) => (
            <Field key={doc.key} label={doc.label}>
              <Input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={(e) => setFiles((prev) => ({ ...prev, [doc.key]: e.target.files?.[0] }))}
              />
            </Field>
          ))}
        </div>
        {progress && <p className="text-sm text-muted">{progress}</p>}
        <Button type="submit" variant="brand" loading={submitting}>
          Déposer ma demande d’agrément
        </Button>
      </form>
    </Card>
  );
}

function AgenceInner() {
  const { data: account } = useAccount();
  const hasOrg = Boolean(account?.organisationId) || account?.role === 'GESTIONNAIRE';
  const { data: org, isLoading } = useMyOrganisation(Boolean(account));

  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader
        eyebrow="Votre compte"
        title="Mon agence"
        description="Les agences agréées peuvent publier au nom de propriétaires mandants, avec un niveau de vérification « mandat agence »."
      />

      {isLoading && (
        <div className="grid place-items-center py-24">
          <Spinner />
        </div>
      )}
      {org ? (
        <OrganisationRecap org={org} />
      ) : hasOrg ? (
        <Alert tone="warning">Votre dossier d’agence est introuvable — contactez le support.</Alert>
      ) : (
        <OnboardingForm />
      )}
    </div>
  );
}

export default function AgencePage() {
  return (
    <RequireAuth roles={['PROPRIETAIRE', 'GESTIONNAIRE']}>
      <AgenceInner />
    </RequireAuth>
  );
}
