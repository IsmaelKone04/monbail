'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  MobileMoneyOperator,
  kycSubmitSchema,
  type KycDossier,
} from '@monbail/domain';
import { RequireAuth } from '@/components/require-auth';
import { Alert, Badge, Button, Card, Field, Input, Select } from '@/components/ui';
import { useAccount, useKycDossier } from '@/lib/queries';
import { DOC_LABEL, KYC_LABEL, KYC_TONE, formatDate } from '@/lib/labels';
import { ApiError, useSession } from '@/lib/session';
import { uploadFile } from '@/lib/upload';

type DocSlot = { key: 'CNI_RECTO' | 'CNI_VERSO' | 'SELFIE'; label: string; hint: string };

const SLOTS: DocSlot[] = [
  { key: 'CNI_RECTO', label: 'CNI — recto', hint: 'Face avant de votre carte nationale d’identité' },
  { key: 'CNI_VERSO', label: 'CNI — verso', hint: 'Face arrière' },
  { key: 'SELFIE', label: 'Selfie', hint: 'Photo de votre visage, tête nue, bien éclairée' },
];

const MM_OPERATORS = Object.values(MobileMoneyOperator);

function DossierRecap({ dossier }: { dossier: KycDossier }) {
  return (
    <div className="space-y-4">
      <Card>
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-700">Statut du dossier</h2>
          <Badge tone={KYC_TONE[dossier.status]}>{KYC_LABEL[dossier.status]}</Badge>
        </div>
        {dossier.status === 'EN_COURS' && (
          <p className="mt-2 text-sm text-slate-600">
            Notre équipe examine vos pièces. Vous serez notifié dès la décision.
          </p>
        )}
        {dossier.status === 'VERIFIE' && (
          <p className="mt-2 text-sm text-slate-600">
            Identité vérifiée. Vous pouvez publier une annonce et engager un séquestre.
          </p>
        )}
        {dossier.submittedAt && (
          <p className="mt-2 text-xs text-slate-500">
            Soumis le {formatDate(dossier.submittedAt)}
          </p>
        )}
      </Card>

      <Card>
        <h2 className="text-sm font-semibold text-slate-700">Pièces transmises</h2>
        <ul className="mt-3 divide-y text-sm">
          {dossier.documents.map((doc) => (
            <li key={doc.id} className="flex items-center justify-between py-2">
              <span>{DOC_LABEL[doc.type] ?? doc.type}</span>
              <span className="flex items-center gap-2">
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
                <Badge
                  tone={
                    doc.status === 'VALIDE'
                      ? 'success'
                      : doc.status === 'REJETE'
                        ? 'danger'
                        : 'warning'
                  }
                >
                  {doc.status}
                </Badge>
              </span>
            </li>
          ))}
        </ul>
        {dossier.mobileMoney && (
          <p className="mt-3 text-xs text-slate-500">
            Mobile Money : {dossier.mobileMoney.operator} · {dossier.mobileMoney.phone} ·{' '}
            {dossier.mobileMoney.accountName}
            {dossier.mobileMoney.verifiedAt ? ' (vérifié)' : ''}
          </p>
        )}
      </Card>
    </div>
  );
}

function VerificationInner() {
  const { authFetch } = useSession();
  const { data: account } = useAccount();
  const { data: dossier, isLoading } = useKycDossier();
  const queryClient = useQueryClient();
  const router = useRouter();

  const [files, setFiles] = useState<Partial<Record<DocSlot['key'], File>>>({});
  const [operator, setOperator] = useState<string>(MobileMoneyOperator.WAVE);
  const [mmPhone, setMmPhone] = useState('');
  const [accountName, setAccountName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const readOnly = dossier?.status === 'EN_COURS' || dossier?.status === 'VERIFIE';
  const allFilesReady = useMemo(() => SLOTS.every((s) => files[s.key] instanceof File), [files]);

  async function onSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    if (!allFilesReady) {
      setError('Ajoutez les trois pièces demandées.');
      return;
    }
    setSubmitting(true);
    try {
      const documents: { type: DocSlot['key']; storageKey: string }[] = [];
      for (const slot of SLOTS) {
        setProgress(`Téléversement : ${slot.label}…`);
        const storageKey = await uploadFile(authFetch, files[slot.key] as File, 'KYC');
        documents.push({ type: slot.key, storageKey });
      }
      setProgress('Envoi du dossier…');
      const payload = {
        documents,
        mobileMoney: { operator, phone: mmPhone, accountName },
      };
      const parsed = kycSubmitSchema.safeParse(payload);
      if (!parsed.success) {
        setError(parsed.error.issues[0]?.message ?? 'Formulaire invalide');
        return;
      }
      const updated = await authFetch<KycDossier>('/kyc/submit', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      queryClient.setQueryData(['kyc', 'me'], updated);
      queryClient.invalidateQueries({ queryKey: ['account'] });
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : (err as Error).message);
    } finally {
      setSubmitting(false);
      setProgress(null);
    }
  }

  if (isLoading) {
    return <p className="mx-auto max-w-2xl px-5 py-12 text-sm text-slate-500">Chargement…</p>;
  }

  return (
    <main className="mx-auto max-w-2xl space-y-6 px-5 py-10">
      <div>
        <h1 className="text-2xl font-bold">Vérification d’identité</h1>
        <p className="mt-1 text-sm text-slate-600">
          Elle protège tout le monde : un faux bailleur ne passe pas la vérification. Vos pièces
          sont chiffrées et ne servent jamais à l’entraînement de nos modèles.
        </p>
      </div>

      {dossier && (readOnly || dossier.documents.length > 0) && <DossierRecap dossier={dossier} />}

      {!readOnly && (
        <Card>
          {dossier?.status === 'REJETE' && dossier.rejectionReason && (
            <Alert tone="error">
              Dossier précédent rejeté : {dossier.rejectionReason}. Corrigez puis renvoyez.
            </Alert>
          )}
          <form onSubmit={onSubmit} className="mt-2 space-y-5">
            {error && <Alert tone="error">{error}</Alert>}

            <div className="space-y-3">
              {SLOTS.map((slot) => (
                <Field key={slot.key} label={slot.label} hint={slot.hint}>
                  <Input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={(e) =>
                      setFiles((prev) => ({ ...prev, [slot.key]: e.target.files?.[0] }))
                    }
                  />
                </Field>
              ))}
            </div>

            <div className="rounded-lg bg-slate-50 p-4">
              <h3 className="text-sm font-semibold text-slate-700">Compte Mobile Money</h3>
              <p className="mt-1 text-xs text-slate-500">
                Le nom du compte doit correspondre à votre CNI. Il servira à recevoir/verser les
                fonds du séquestre.
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Opérateur">
                  <Select value={operator} onChange={(e) => setOperator(e.target.value)}>
                    {MM_OPERATORS.map((op) => (
                      <option key={op} value={op}>
                        {op}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Numéro Mobile Money">
                  <Input
                    type="tel"
                    inputMode="tel"
                    placeholder="07 01 02 03 04"
                    value={mmPhone}
                    onChange={(e) => setMmPhone(e.target.value)}
                  />
                </Field>
              </div>
              <div className="mt-3">
                <Field label="Nom du titulaire du compte">
                  <Input
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    placeholder="Tel qu’enregistré chez l’opérateur"
                  />
                </Field>
              </div>
            </div>

            {progress && <p className="text-sm text-slate-500">{progress}</p>}
            <Button type="submit" loading={submitting}>
              {dossier?.status === 'REJETE' ? 'Renvoyer mon dossier' : 'Soumettre pour vérification'}
            </Button>
          </form>
        </Card>
      )}

      {account?.kycStatus === 'VERIFIE' && (
        <Alert tone="success">Votre compte est vérifié — rien de plus à faire ici.</Alert>
      )}
    </main>
  );
}

export default function VerificationPage() {
  return (
    <RequireAuth>
      <VerificationInner />
    </RequireAuth>
  );
}
