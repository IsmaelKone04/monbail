'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { MediationThread } from '@monbail/domain';
import { Alert, Badge, Button, Card } from '@/components/ui';
import { useMediation } from '@/lib/queries';
import { useSession } from '@/lib/session';
import { DISPUTE_STATUS_LABEL, formatChatTime } from '@/lib/labels';

/**
 * Fil de médiation d'un litige de séquestre. Utilisé côté parties
 * (`/compte/sequestres/[id]`) et côté médiateur (`/admin/sequestres`).
 */
export function MediationPanel({ escrowId, admin = false }: { escrowId: string; admin?: boolean }) {
  const { authFetch } = useSession();
  const qc = useQueryClient();
  const { data, isLoading, error } = useMediation(escrowId, admin);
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
        admin
          ? `/admin/escrow/litiges/${escrowId}/mediation`
          : `/escrow/${escrowId}/mediation`,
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
    return <p className="text-sm text-slate-400">Chargement de la médiation…</p>;
  }

  const clos = data.status === 'CLOS';

  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-700">Médiation du litige</h3>
        <Badge tone={clos ? 'neutral' : 'warning'}>{DISPUTE_STATUS_LABEL[data.status]}</Badge>
      </div>
      <p className="text-xs text-slate-500">
        Ouvert par {data.ouvertPar} · {data.motif}
      </p>

      {data.decision && (
        <Alert tone="info">
          Décision : <strong>{data.decision}</strong>
          {data.motivation && ` — ${data.motivation}`}
        </Alert>
      )}

      <div className="max-h-64 space-y-2 overflow-y-auto rounded-lg bg-slate-50 p-3">
        {data.messages.length === 0 && (
          <p className="text-xs text-slate-400">Aucun message. Décrivez la situation posément.</p>
        )}
        {data.messages.map((m) => (
          <div
            key={m.id}
            className={
              m.fromMediateur
                ? 'rounded-lg border border-brand/30 bg-brand-light px-3 py-2 text-sm'
                : 'rounded-lg bg-white px-3 py-2 text-sm shadow-sm'
            }
          >
            <p className="whitespace-pre-wrap break-words">{m.corps}</p>
            <span className="mt-1 block text-[10px] text-slate-400">
              {m.fromMediateur ? '⚖️ ' : ''}
              {m.auteur} · {formatChatTime(m.createdAt)}
            </span>
          </div>
        ))}
      </div>

      {clos ? (
        <p className="text-xs text-slate-400">Le litige est clos, le fil est en lecture seule.</p>
      ) : (
        <form onSubmit={send} className="space-y-2">
          {sendError && <p className="text-xs font-medium text-red-600">{sendError}</p>}
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={3}
            maxLength={4000}
            placeholder={admin ? 'Message du médiateur…' : 'Votre message…'}
            className="w-full resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
          />
          <Button type="submit" loading={busy} disabled={!message.trim()}>
            Envoyer
          </Button>
        </form>
      )}
    </Card>
  );
}
