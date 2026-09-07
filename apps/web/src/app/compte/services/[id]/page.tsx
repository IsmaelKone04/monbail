'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { ServiceRequestView } from '@monbail/domain';
import { Alert, Badge, Button, Card } from '@/components/ui';
import { RequireAuth } from '@/components/require-auth';
import { useServiceRequest } from '@/lib/queries';
import { ApiError, useSession } from '@/lib/session';
import {
  COMMUNE_LABEL,
  SERVICE_DISTANCE_LABEL,
  SERVICE_REQUEST_STATUS_LABEL,
  SERVICE_REQUEST_STATUS_TONE,
  SERVICE_TYPE_LABEL,
  formatDate,
  formatXOF,
} from '@/lib/labels';

const ETAPES: Array<ServiceRequestView['status']> = [
  'NOUVELLE',
  'EN_QUALIFICATION',
  'DEVIS_ENVOYE',
  'PLANIFIEE',
  'REALISEE',
];

function Content({ id }: { id: string }) {
  const { authFetch } = useSession();
  const qc = useQueryClient();
  const { data, isLoading, error } = useServiceRequest(id);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [note, setNote] = useState(5);
  const [commentaire, setCommentaire] = useState('');

  async function refresh(): Promise<void> {
    await qc.invalidateQueries({ queryKey: ['services', 'demande', id] });
    await qc.invalidateQueries({ queryKey: ['services', 'mine'] });
  }

  async function cancel(): Promise<void> {
    setBusy(true);
    setActionError(null);
    try {
      await authFetch<ServiceRequestView>(`/services/demandes/${id}/annuler`, { method: 'POST' });
      await refresh();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Action impossible');
    } finally {
      setBusy(false);
    }
  }

  async function rate(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setBusy(true);
    setActionError(null);
    try {
      await authFetch<ServiceRequestView>(`/services/demandes/${id}/avis`, {
        method: 'POST',
        body: JSON.stringify({ note, commentaire: commentaire.trim() || undefined }),
      });
      await refresh();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Envoi impossible');
    } finally {
      setBusy(false);
    }
  }

  if (error) {
    return (
      <main className="mx-auto max-w-2xl px-5 py-8">
        <Alert tone="error">Demande introuvable.</Alert>
      </main>
    );
  }

  const annulable =
    data && ['NOUVELLE', 'EN_QUALIFICATION', 'DEVIS_ENVOYE', 'PLANIFIEE'].includes(data.status);
  const etapeActuelle = data ? ETAPES.indexOf(data.status) : -1;

  return (
    <main className="mx-auto max-w-2xl space-y-4 px-5 py-8">
      <Link href="/compte/services" className="text-sm text-brand hover:underline">
        ← Mes demandes de service
      </Link>
      {isLoading && <p className="text-sm text-slate-400">Chargement…</p>}

      {data && (
        <>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold">
                {SERVICE_TYPE_LABEL[data.type]} · {data.reference}
              </h1>
              <p className="text-xs text-slate-500">Déposée le {formatDate(data.createdAt)}</p>
            </div>
            <Badge tone={SERVICE_REQUEST_STATUS_TONE[data.status]}>
              {SERVICE_REQUEST_STATUS_LABEL[data.status]}
            </Badge>
          </div>

          {data.status !== 'ANNULEE' && (
            <Card>
              <ol className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                {ETAPES.map((et, i) => (
                  <li
                    key={et}
                    className={
                      i <= etapeActuelle ? 'font-semibold text-brand' : 'text-slate-400'
                    }
                  >
                    {i <= etapeActuelle ? '● ' : '○ '}
                    {SERVICE_REQUEST_STATUS_LABEL[et]}
                  </li>
                ))}
              </ol>
            </Card>
          )}

          <Card className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">
                {data.montantDevis != null ? 'Devis ferme' : 'Estimation indicative'}
              </span>
              <span className="font-semibold">
                {formatXOF(data.montantDevis ?? data.montantEstime)}
              </span>
            </div>
            {data.montantDevis == null && (
              <p className="text-xs text-slate-500">
                Fourchette {formatXOF(data.fourchetteBasse)} – {formatXOF(data.fourchetteHaute)}
              </p>
            )}
            {data.dateProgrammee && (
              <div className="flex justify-between">
                <span className="text-slate-500">Intervention prévue</span>
                <span className="font-medium">{formatDate(data.dateProgrammee)}</span>
              </div>
            )}
            {data.prestataireNom && (
              <div className="flex justify-between">
                <span className="text-slate-500">Prestataire</span>
                <span className="font-medium">
                  {data.prestataireNom}
                  {data.prestataireTelephone ? ` · ${data.prestataireTelephone}` : ''}
                </span>
              </div>
            )}
          </Card>

          {data.messagePrestataire && (
            <Alert tone="info">{data.messagePrestataire}</Alert>
          )}

          <Card className="space-y-1.5 text-sm">
            <p className="font-semibold text-slate-700">Détails de la demande</p>
            <p className="text-slate-600">
              {data.type === 'DEMENAGEMENT' && data.communeDepart
                ? `De ${COMMUNE_LABEL[data.communeDepart]} vers ${COMMUNE_LABEL[data.commune]}`
                : COMMUNE_LABEL[data.commune]}
              {data.quartier ? ` · ${data.quartier}` : ''}
            </p>
            <p className="text-slate-600">
              {data.surfaceM2} m² · {data.nombrePieces} pièce(s)
            </p>
            {data.type === 'DEMENAGEMENT' && data.distance && (
              <p className="text-slate-600">{SERVICE_DISTANCE_LABEL[data.distance]}</p>
            )}
            <ul className="mt-1 space-y-0.5 text-xs text-slate-500">
              {data.hypotheses.map((h) => (
                <li key={h}>• {h}</li>
              ))}
            </ul>
            {data.notes && <p className="mt-1 text-xs text-slate-500">« {data.notes} »</p>}
          </Card>

          {actionError && <Alert tone="error">{actionError}</Alert>}

          {annulable && (
            <Button variant="danger" onClick={cancel} loading={busy}>
              Annuler ma demande
            </Button>
          )}

          {data.status === 'REALISEE' && data.note == null && (
            <Card className="space-y-3">
              <p className="font-semibold text-slate-800">Noter la prestation</p>
              <form onSubmit={rate} className="space-y-3">
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setNote(n)}
                      className={n <= note ? 'text-2xl text-amber-500' : 'text-2xl text-slate-300'}
                      aria-label={`${n} étoile(s)`}
                    >
                      ★
                    </button>
                  ))}
                </div>
                <textarea
                  value={commentaire}
                  onChange={(e) => setCommentaire(e.target.value)}
                  rows={2}
                  maxLength={1000}
                  placeholder="Votre commentaire (facultatif)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
                />
                <Button type="submit" loading={busy}>
                  Envoyer mon avis
                </Button>
              </form>
            </Card>
          )}

          {data.note != null && (
            <Card className="text-sm">
              <p className="font-semibold text-slate-700">Votre avis</p>
              <p className="text-amber-500">{'★'.repeat(data.note)}{'☆'.repeat(5 - data.note)}</p>
              {data.commentaire && <p className="mt-1 text-slate-600">« {data.commentaire} »</p>}
            </Card>
          )}
        </>
      )}
    </main>
  );
}

export default function ServiceRequestPage() {
  const params = useParams<{ id: string }>();
  return (
    <RequireAuth>
      <Content id={params.id} />
    </RequireAuth>
  );
}
