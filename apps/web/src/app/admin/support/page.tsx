'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { SupportTicketPriority, SupportTicketStatus, type SupportTicketView } from '@monbail/domain';
import { AdminNav } from '@/components/admin-nav';
import { RequireAuth } from '@/components/require-auth';
import { Alert, Badge, Button, Card, Field, Select } from '@/components/ui';
import { useAdminTicket, useAdminTickets } from '@/lib/queries';
import { useSession } from '@/lib/session';
import {
  SUPPORT_CATEGORY_LABEL,
  SUPPORT_PRIORITY_LABEL,
  SUPPORT_STATUS_LABEL,
  SUPPORT_STATUS_TONE,
  formatChatTime,
} from '@/lib/labels';

function TicketPanel({ id, onChange }: { id: string; onChange: () => void }) {
  const { authFetch } = useSession();
  const qc = useQueryClient();
  const { data } = useAdminTicket(id, true);
  const [message, setMessage] = useState('');
  const [interne, setInterne] = useState(false);
  const [status, setStatus] = useState<string>('');
  const [priorite, setPriorite] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await authFetch<SupportTicketView>(`/admin/support/${id}`, {
        method: 'POST',
        body: JSON.stringify({
          ...(message.trim() ? { message, interne } : {}),
          ...(status ? { status } : {}),
          ...(priorite ? { priorite } : {}),
        }),
      });
      setMessage('');
      setStatus('');
      setPriorite('');
      await qc.invalidateQueries({ queryKey: ['admin', 'support', 'ticket', id] });
      onChange();
    } catch {
      setError('Mise à jour impossible');
    } finally {
      setBusy(false);
    }
  }

  if (!data) return null;

  return (
    <Card className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold">{data.sujet}</p>
          <p className="text-xs text-slate-500">
            {data.reference} · {SUPPORT_CATEGORY_LABEL[data.categorie]} · {data.demandeurNom}
            {data.entityType && ` · ${data.entityType} ${data.entityId?.slice(0, 8)}`}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <Badge tone={SUPPORT_STATUS_TONE[data.status]}>{SUPPORT_STATUS_LABEL[data.status]}</Badge>
          <span className="text-xs text-slate-400">{SUPPORT_PRIORITY_LABEL[data.priorite]}</span>
        </div>
      </div>

      <div className="max-h-72 space-y-2 overflow-y-auto rounded-lg bg-slate-50 p-3">
        {data.messages.map((m) => (
          <div
            key={m.id}
            className={
              m.interne
                ? 'rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm'
                : m.fromAgent
                  ? 'rounded-lg bg-white px-3 py-2 text-sm shadow-sm'
                  : 'rounded-lg bg-brand-light px-3 py-2 text-sm'
            }
          >
            <p className="whitespace-pre-wrap break-words">{m.corps}</p>
            <span className="mt-1 block text-[10px] text-slate-400">
              {m.interne && '🔒 note interne · '}
              {m.auteur ?? 'Usager'} · {formatChatTime(m.createdAt)}
            </span>
          </div>
        ))}
      </div>

      {error && <Alert tone="error">{error}</Alert>}
      <form onSubmit={submit} className="space-y-2">
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={3}
          maxLength={5000}
          placeholder="Réponse ou note interne…"
          className="w-full resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
        />
        <label className="flex items-center gap-2 text-xs text-slate-600">
          <input type="checkbox" checked={interne} onChange={(e) => setInterne(e.target.checked)} />
          Note interne (invisible de l’usager)
        </label>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Statut">
            <Select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">— inchangé —</option>
              {Object.values(SupportTicketStatus).map((s) => (
                <option key={s} value={s}>
                  {SUPPORT_STATUS_LABEL[s]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Priorité">
            <Select value={priorite} onChange={(e) => setPriorite(e.target.value)}>
              <option value="">— inchangée —</option>
              {Object.values(SupportTicketPriority).map((p) => (
                <option key={p} value={p}>
                  {SUPPORT_PRIORITY_LABEL[p]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Button type="submit" loading={busy}>
          Appliquer
        </Button>
      </form>
    </Card>
  );
}

function Content() {
  const { user } = useSession();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<string>('');
  const [selected, setSelected] = useState<string | null>(null);
  const { data, isLoading } = useAdminTickets(user?.role === 'ADMIN', filter || undefined);

  return (
    <main className="mx-auto max-w-4xl space-y-4 px-5 py-6">
      <h1 className="text-2xl font-bold">Administration</h1>
      <AdminNav />

      <div className="flex items-center gap-2">
        <Select value={filter} onChange={(e) => setFilter(e.target.value)} className="max-w-xs">
          <option value="">Tous les statuts</option>
          {Object.values(SupportTicketStatus).map((s) => (
            <option key={s} value={s}>
              {SUPPORT_STATUS_LABEL[s]}
            </option>
          ))}
        </Select>
      </div>

      {isLoading && <p className="text-sm text-slate-400">Chargement…</p>}

      <div className="grid gap-4 lg:grid-cols-[1fr_1.3fr]">
        <div className="space-y-2">
          {data?.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSelected(t.id)}
              className={
                selected === t.id
                  ? 'w-full rounded-xl border border-brand bg-brand-light p-3 text-left'
                  : 'w-full rounded-xl border border-slate-200 bg-white p-3 text-left hover:border-brand'
              }
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold">{t.sujet}</p>
                  <p className="text-xs text-slate-500">
                    {t.reference} · {t.demandeurNom}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <Badge tone={SUPPORT_STATUS_TONE[t.status]}>{SUPPORT_STATUS_LABEL[t.status]}</Badge>
                  {t.priorite === 'URGENTE' && <Badge tone="danger">Urgent</Badge>}
                </div>
              </div>
            </button>
          ))}
          {!isLoading && (data?.length ?? 0) === 0 && (
            <p className="text-sm text-slate-400">Aucun ticket.</p>
          )}
        </div>

        <div>
          {selected ? (
            <TicketPanel
              id={selected}
              onChange={() => {
                void qc.invalidateQueries({ queryKey: ['admin', 'support'] });
                void qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
              }}
            />
          ) : (
            <Card>
              <p className="text-sm text-slate-500">Sélectionnez un ticket.</p>
            </Card>
          )}
        </div>
      </div>
    </main>
  );
}

export default function AdminSupportPage() {
  return (
    <RequireAuth roles={['ADMIN']}>
      <Content />
    </RequireAuth>
  );
}
