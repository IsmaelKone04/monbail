'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { updateProfileSchema, type Account } from '@monbail/domain';
import { RequireAuth } from '@/components/require-auth';
import { Alert, Button, Card, Field, Input, PageHeader } from '@/components/ui';
import { useAccount } from '@/lib/queries';
import { ApiError, useSession } from '@/lib/session';

function ProfilForm() {
  const { authFetch } = useSession();
  const { data: account } = useAccount();
  const queryClient = useQueryClient();
  const router = useRouter();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (account) {
      setFullName(account.fullName);
      setEmail(account.email ?? '');
    }
  }, [account]);

  async function onSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setDone(false);
    const payload = {
      fullName: fullName.trim() === account?.fullName ? undefined : fullName,
      email:
        email.trim() === (account?.email ?? '') ? undefined : email.trim() === '' ? null : email,
    };
    const parsed = updateProfileSchema.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Aucune modification');
      return;
    }
    setLoading(true);
    try {
      const updated = await authFetch<Account>('/users/me', {
        method: 'PATCH',
        body: JSON.stringify(parsed.data),
      });
      queryClient.setQueryData(['account'], updated);
      setDone(true);
      setTimeout(() => router.push('/compte'), 600);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Enregistrement impossible');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-md space-y-6">
      <PageHeader eyebrow="Votre compte" title="Mes informations" />
      <Card>
        <form onSubmit={onSubmit} className="space-y-4">
          {error && <Alert tone="error">{error}</Alert>}
          {done && <Alert tone="success">Modifications enregistrées.</Alert>}
          <Field label="Nom complet">
            <Input value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </Field>
          <Field label="E-mail">
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <div className="flex gap-2">
            <Button type="submit" variant="brand" loading={loading}>
              Enregistrer
            </Button>
            <Button type="button" variant="ghost" onClick={() => router.push('/compte')}>
              Annuler
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

export default function ProfilPage() {
  return (
    <RequireAuth>
      <ProfilForm />
    </RequireAuth>
  );
}
