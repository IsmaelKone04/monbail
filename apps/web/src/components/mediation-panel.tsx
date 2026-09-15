'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { MediationThread } from '@monbail/domain';
import { Alert, Badge, Button, Card, CardTitle, Textarea } from '@/components/ui';
import { useMediation } from '@/lib/queries';
import { useSession } from '@/lib/session';
import { DISPUTE_STATUS_LABEL, formatChatTime } from '@/lib/labels';

/**
 * Fil de médiation d'un litige de séquestre. Utilisé côté parties
 * (`/compte/sequestres/[id]`, `/compte/sequestres/location-vente/[id]`) et côté
 * médiateur (`/admin/sequestres`). `basePath` sélectionne le flux côté partie —
 * la route admin est générique (le service détecte le flux par l'id).
 */
export function MediationPanel({
  escrowId,
  admin = false,
  basePath = '/escrow',
}: {
  escrowId: string;
  admin?: boolean;
  basePath?: string;
}) {
  const { authFetch } = useSession();
  const qc = useQueryClient();
  const { data, isLoading, error } = useMediation(escrowId, admin, basePath);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  async function send(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!message.trim()) return;
    setBusy(true);
    setSendError(null);
    try {
      await authFetch<MediationThread>(
        admin ? `/admin/escrow/litiges/${escrowId}/mediation` : `${basePath}/${escrowId}/mediation`,
        { method: 'POST', body: JSON.stringify({ message }) },
      );
      setMessage('');
      await qc.invalidateQueries({ queryKey: ['mediation'] });
    } catch {
      setSendError('Envoi impossible');
    } finally {
      setBusy(false);
    }
  }

  if (error) return null; // pas de litige sur ce séquestre
  if (isLoading || !data) {
    return <p className="text-sm text-faint">Chargement de la médiation…</p>;
  }

  const clos = data.status === 'CLOS';

  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <CardTitle>Médiation du litige</CardTitle>
        <Badge tone={clos ? 'neutral' : 'warning'}>{DISPUTE_STATUS_LABEL[data.status]}</Badge>
      </div>
      <p className="text-xs text-faint">
        Ouvert par {data.ouvertPar} · {data.motif}
      </p>

      {data.decision && (
        <Alert tone="info">
          Décision : <strong>{data.decision}</strong>
          {data.motivation && ` — ${data.motivation}`}
        </Alert>
      )}

      <div className="max-h-64 space-y-2 overflow-y-auto rounded-sm bg-sunken p-3">
        {data.messages.length === 0 && (
          <p className="text-xs text-faint">Aucun message. Décrivez la situation posément.</p>
        )}
        {data.messages.map((m) => (
          <div
            key={m.id}
            className={
              m.fromMediateur
                ? 'rounded-sm bg-brand-light px-3 py-2 text-sm text-brand-dark ring-1 ring-inset ring-brand/15'
                : 'rounded-sm bg-surface px-3 py-2 text-sm text-ink shadow-xs'
            }
          >
            <p className="whitespace-pre-wrap break-words">{m.corps}</p>
            <span className="mt-1 block text-[10px] text-faint">
              {m.fromMediateur ? '⚖️ ' : ''}
              {m.auteur} · {formatChatTime(m.createdAt)}
            </span>
          </div>
        ))}
      </div>

      {clos ? (
        <p className="text-xs text-faint">Le litige est clos, le fil est en lecture seule.</p>
      ) : (
        <form onSubmit={send} className="space-y-2">
          {sendError && <p className="text-xs font-medium text-critical">{sendError}</p>}
          <Textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={3}
            maxLength={4000}
            placeholder={admin ? 'Message du médiateur…' : 'Votre message…'}
          />
          <Button type="submit" variant="brand" loading={busy} disabled={!message.trim()}>
            Envoyer
          </Button>
        </form>
      )}
    </Card>
  );
}
