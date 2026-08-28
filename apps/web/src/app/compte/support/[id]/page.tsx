'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { SupportTicketView } from '@monbail/domain';
import { Alert, Badge, Button, Card } from '@/components/ui';
import { RequireAuth } from '@/components/require-auth';
import { useTicket } from '@/lib/queries';
import { useSession } from '@/lib/session';
import {
  SUPPORT_CATEGORY_LABEL,
  SUPPORT_STATUS_LABEL,
  SUPPORT_STATUS_TONE,
  formatChatTime,
} from '@/lib/labels';

function Content({ id }: { id: string }) {
  const { authFetch } = useSession();
  const qc = useQueryClient();
  const { data, isLoading, error } = useTicket(id);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  async function reply(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!message.trim()) return;
    setBusy(true);
    setSendError(null);
    try {
      await authFetch<SupportTicketView>(`/support/tickets/${id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ message }),
      });
      setMessage('');
      await qc.invalidateQueries({ queryKey: ['support', 'ticket', id] });
    } catch {
      setSendError('Envoi impossible');
    } finally {
      setBusy(false);
    }
  }

  if (error) {
    return (
      <main className="mx-auto max-w-2xl px-5 py-8">
        <Alert tone="error">Ticket introuvable.</Alert>
      </main>
    );
  }

  const ferme = data?.status === 'FERME';

  return (
    <main className="mx-auto max-w-2xl space-y-4 px-5 py-8">
      <Link href="/compte/support" className="text-sm text-brand hover:underline">
        ← Mes demandes
      </Link>
      {isLoading && <p className="text-sm text-slate-400">Chargement…</p>}

      {data && (
        <>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold">{data.sujet}</h1>
              <p className="text-xs text-slate-500">
                {data.reference} · {SUPPORT_CATEGORY_LABEL[data.categorie]}
              </p>
            </div>
            <Badge tone={SUPPORT_STATUS_TONE[data.status]}>{SUPPORT_STATUS_LABEL[data.status]}</Badge>
          </div>

          <div className="space-y-2">
            {data.messages.map((m) => (
              <div key={m.id} className={m.fromAgent ? 'flex justify-start' : 'flex justify-end'}>
                <div
                  className={
                    m.fromAgent
                      ? 'max-w-[85%] rounded-2xl rounded-bl-sm bg-slate-100 px-3.5 py-2 text-sm'
                      : 'max-w-[85%] rounded-2xl rounded-br-sm bg-brand px-3.5 py-2 text-sm text-white'
                  }
                >
                  <p className="whitespace-pre-wrap break-words">{m.corps}</p>
                  <span
                    className={
                      m.fromAgent
                        ? 'mt-1 block text-[10px] text-slate-400'
                        : 'mt-1 block text-right text-[10px] text-white/70'
                    }
                  >
                    {m.auteur ?? 'Vous'} · {formatChatTime(m.createdAt)}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {ferme ? (
            <Alert tone="info">Ce ticket est fermé. Ouvrez-en un nouveau si besoin.</Alert>
          ) : (
            <Card className="p-3">
              {sendError && <p className="mb-2 text-xs font-medium text-red-600">{sendError}</p>}
              <form onSubmit={reply} className="flex items-end gap-2">
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  rows={2}
                  maxLength={5000}
                  placeholder="Votre réponse…"
                  className="flex-1 resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
                />
                <Button type="submit" loading={busy} disabled={!message.trim()}>
                  Envoyer
                </Button>
              </form>
            </Card>
          )}
        </>
      )}
    </main>
  );
}

export default function TicketPage() {
  const params = useParams<{ id: string }>();
  return (
    <RequireAuth>
      <Content id={params.id} />
    </RequireAuth>
  );
}
