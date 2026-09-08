'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { SupportTicketCategory, type SupportTicketView } from '@monbail/domain';
import {
  Alert,
  Button,
  Card,
  CardTitle,
  Field,
  Input,
  Select,
  Spinner,
  Textarea,
} from '@/components/ui';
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
    <main className="mx-auto w-full max-w-2xl space-y-5 px-5 py-10 sm:py-14">
      <Link href="/aide" className="text-sm font-medium text-brand hover:underline">
        ← Centre d’aide
      </Link>
      <h1 className="text-2xl font-medium tracking-tight text-ink">Contacter le support</h1>

      {contact && (
        <Card className="space-y-3">
          <CardTitle>Réponse rapide</CardTitle>
          <div className="flex flex-wrap gap-2 text-sm">
            <a
              href={waLink(contact.whatsapp)}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full bg-brand px-4 py-2 font-medium text-white shadow-sm transition-[transform,box-shadow] duration-fast ease-out hover:-translate-y-px hover:shadow-md hover:bg-brand-dark"
            >
              WhatsApp {contact.whatsapp}
            </a>
            <a
              href={`tel:${contact.telephone}`}
              className="rounded-full bg-surface px-4 py-2 font-medium text-ink shadow-xs ring-1 ring-inset ring-ink/[0.09] transition-[transform,box-shadow] duration-fast ease-out hover:-translate-y-px hover:shadow-sm"
            >
              Appeler {contact.telephone}
            </a>
            <a
              href={`mailto:${contact.email}`}
              className="rounded-full bg-surface px-4 py-2 font-medium text-ink shadow-xs ring-1 ring-inset ring-ink/[0.09] transition-[transform,box-shadow] duration-fast ease-out hover:-translate-y-px hover:shadow-sm"
            >
              {contact.email}
            </a>
          </div>
        </Card>
      )}

      {status !== 'authenticated' ? (
        <Alert tone="info">
          <Link href="/connexion" className="font-medium text-brand hover:underline">
            Connectez-vous
          </Link>{' '}
          pour ouvrir un ticket et suivre son avancement, ou utilisez WhatsApp ci-dessus.
        </Alert>
      ) : (
        <Card>
          <CardTitle>Ouvrir un ticket</CardTitle>
          <form onSubmit={submit} className="mt-4 space-y-3">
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
              <Textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={6}
                minLength={10}
                maxLength={5000}
                required
              />
            </Field>
            {error && <Alert tone="error">{error}</Alert>}
            <Button type="submit" variant="brand" loading={busy}>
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
    <Suspense
      fallback={
        <div className="grid place-items-center py-32">
          <Spinner />
        </div>
      }
    >
      <ContactInner />
    </Suspense>
  );
}
