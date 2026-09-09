'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { SupportTicketPriority, SupportTicketStatus, type SupportTicketView } from '@monbail/domain';
import { RequireAuth } from '@/components/require-auth';
import {
  Alert,
  Badge,
  Button,
  Card,
  Field,
  PageHeader,
  Select,
  Spinner,
  Textarea,
} from '@/components/ui';
import { cn } from '@/lib/cn';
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
          <p className="font-semibold text-ink">{data.sujet}</p>
          <p className="text-xs text-faint">
            {data.reference} · {SUPPORT_CATEGORY_LABEL[data.categorie]} · {data.demandeurNom}
            {data.entityType && ` · ${data.entityType} ${data.entityId?.slice(0, 8)}`}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <Badge tone={SUPPORT_STATUS_TONE[data.status]}>{SUPPORT_STATUS_LABEL[data.status]}</Badge>
          <span className="text-xs text-faint">{SUPPORT_PRIORITY_LABEL[data.priorite]}</span>
        </div>
      </div>

      <div className="max-h-72 space-y-2 overflow-y-auto rounded-sm bg-sunken p-3">
        {data.messages.map((m) => (
          <div
            key={m.id}
            className={
              m.interne
                ? 'rounded-sm bg-premium-wash px-3 py-2 text-sm text-premium ring-1 ring-inset ring-premium/20'
                : m.fromAgent
                  ? 'rounded-sm bg-surface px-3 py-2 text-sm text-ink shadow-xs'
                  : 'rounded-sm bg-brand-light px-3 py-2 text-sm text-brand-dark'
            }
          >
            <p className="whitespace-pre-wrap break-words">{m.corps}</p>
            <span className="mt-1 block text-[10px] text-faint">
              {m.interne && '🔒 note interne · '}
              {m.auteur ?? 'Usager'} · {formatChatTime(m.createdAt)}
            </span>
          </div>
        ))}
      </div>

      {error && <Alert tone="error">{error}</Alert>}
      <form onSubmit={submit} className="space-y-2">
        <Textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={3}
          maxLength={5000}
          placeholder="Réponse ou note interne…"
        />
        <label className="flex items-center gap-2 text-xs text-muted">
          <input
            type="checkbox"
            className="h-4 w-4 rounded-[5px] border-ink/20 text-brand focus:ring-brand/30"
            checked={interne}
            onChange={(e) => setInterne(e.target.checked)}
          />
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
        <Button type="submit" variant="brand" loading={busy}>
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
    <div className="space-y-5">
      <PageHeader eyebrow="Administration" title="Support" />

      <Select value={filter} onChange={(e) => setFilter(e.target.value)} className="max-w-xs">
        <option value="">Tous les statuts</option>
        {Object.values(SupportTicketStatus).map((s) => (
          <option key={s} value={s}>
            {SUPPORT_STATUS_LABEL[s]}
          </option>
        ))}
      </Select>

      {isLoading && (
        <div className="grid place-items-center py-24">
          <Spinner />
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_1.3fr]">
        <div className="space-y-2">
          {data?.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSelected(t.id)}
              className={cn(
                'w-full rounded-lg p-3 text-left ring-1 ring-inset transition-colors duration-fast ease-out',
                selected === t.id
                  ? 'bg-brand-light ring-brand/20'
                  : 'bg-surface ring-ink/[0.06] hover:bg-sunken',
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-ink">{t.sujet}</p>
                  <p className="text-xs text-faint">
                    {t.reference} · {t.demandeurNom}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <Badge tone={SUPPORT_STATUS_TONE[t.status]}>
                    {SUPPORT_STATUS_LABEL[t.status]}
                  </Badge>
                  {t.priorite === 'URGENTE' && <Badge tone="danger">Urgent</Badge>}
                </div>
              </div>
            </button>
          ))}
          {!isLoading && (data?.length ?? 0) === 0 && (
            <p className="text-sm text-faint">Aucun ticket.</p>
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
              <p className="text-sm text-muted">Sélectionnez un ticket.</p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AdminSupportPage() {
  return (
    <RequireAuth roles={['ADMIN']}>
      <Content />
    </RequireAuth>
  );
}
