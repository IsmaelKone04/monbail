'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { SupportTicketCategory, type SupportTicketView } from '@monbail/domain';
import { Alert, Button, Card, Field, Input, Select } from '@/components/ui';
import { useSupportContact } from '@/lib/queries';
import { ApiError, useSession } from '@/lib/session';
import { SUPPORT_CATEGORY_LABEL } from '@/lib/labels';

function waLink(number: string): string {
  return `https://wa.me/${number.replace(/[^\d]/g, '')}`;
}

function ContactInner() {
  const { data: contact } = useSupportContact();
  const { status, authFetch } = useSession();
  const router = useRouter();
  const params = useSearchParams();

  const [sujet, setSujet] = useState('');
  const [categorie, setCategorie] = useState<string>(
    params.get('categorie') ?? SupportTicketCategory.AUTRE,
  );
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const ticket = await authFetch<SupportTicketView>('/support/tickets', {
        method: 'POST',
        body: JSON.stringify({
          sujet,
          categorie,
          message,
          entityType: params.get('entityType') ?? undefined,
          entityId: params.get('entityId') ?? undefined,
        }),
      });
      router.push(`/compte/support/${ticket.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Envoi impossible');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-2xl space-y-5 px-5 py-8">
      <Link href="/aide" className="text-sm text-brand hover:underline">
        ← Centre d’aide
      </Link>
      <h1 className="text-2xl font-bold">Contacter le support</h1>

      {contact && (
        <Card className="space-y-2">
          <p className="text-sm font-semibold text-slate-700">Réponse rapide</p>
          <div className="flex flex-wrap gap-3 text-sm">
            <a
              href={waLink(contact.whatsapp)}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg bg-emerald-600 px-3 py-2 font-semibold text-white hover:bg-emerald-700"
            >
              WhatsApp {contact.whatsapp}
            </a>
            <a
              href={`tel:${contact.telephone}`}
              className="rounded-lg border border-slate-300 px-3 py-2 font-medium text-slate-700 hover:bg-slate-50"
            >
              Appeler {contact.telephone}
            </a>
            <a
              href={`mailto:${contact.email}`}
              className="rounded-lg border border-slate-300 px-3 py-2 font-medium text-slate-700 hover:bg-slate-50"
            >
              {contact.email}
            </a>
          </div>
        </Card>
      )}

      {status !== 'authenticated' ? (
        <Alert tone="info">
          <Link href="/connexion" className="font-semibold text-brand hover:underline">
            Connectez-vous
          </Link>{' '}
          pour ouvrir un ticket et suivre son avancement, ou utilisez WhatsApp ci-dessus.
        </Alert>
      ) : (
        <Card>
          <h2 className="mb-3 font-semibold text-slate-800">Ouvrir un ticket</h2>
          <form onSubmit={submit} className="space-y-3">
            <Field label="Sujet">
              <Input
                value={sujet}
                onChange={(e) => setSujet(e.target.value)}
                minLength={5}
                maxLength={160}
                required
              />
            </Field>
            <Field label="Catégorie">
              <Select value={categorie} onChange={(e) => setCategorie(e.target.value)}>
                {Object.entries(SUPPORT_CATEGORY_LABEL).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Votre message">
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={6}
                minLength={10}
                maxLength={5000}
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
              />
            </Field>
            {error && <Alert tone="error">{error}</Alert>}
            <Button type="submit" loading={busy}>
              Envoyer
            </Button>
          </form>
        </Card>
      )}
    </main>
  );
}

export default function ContactPage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-2xl px-5 py-8 text-sm text-slate-400">Chargement…</main>}>
      <ContactInner />
    </Suspense>
  );
}
