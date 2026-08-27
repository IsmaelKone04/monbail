'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { changePasswordSchema } from '@monbail/domain';
import { RequireAuth } from '@/components/require-auth';
import { Alert, Button, Card, Field, Input } from '@/components/ui';
import { ApiError, useSession } from '@/lib/session';

function ChangePasswordForm() {
  const { authFetch, logout } = useSession();
  const router = useRouter();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    const parsed = changePasswordSchema.safeParse({ currentPassword, newPassword });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Formulaire invalide');
      return;
    }
    setLoading(true);
    try {
      await authFetch('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      // Toutes les sessions sont révoquées côté API : on redemande une connexion.
      await logout();
      router.push('/connexion');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Changement impossible');
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-md px-5 py-10">
      <h1 className="text-2xl font-bold">Changer mon mot de passe</h1>
      <p className="mt-1 text-sm text-slate-600">
        Par sécurité, toutes vos sessions seront fermées après le changement.
      </p>
      <Card className="mt-6">
        <form onSubmit={onSubmit} className="space-y-4">
          {error && <Alert tone="error">{error}</Alert>}
          <Field label="Mot de passe actuel">
            <Input
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </Field>
          <Field
            label="Nouveau mot de passe"
            hint="8 caractères minimum, au moins une lettre et un chiffre."
          >
            <Input
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </Field>
          <Button type="submit" loading={loading}>
            Mettre à jour
          </Button>
        </form>
      </Card>
    </main>
  );
}

export default function MotDePassePage() {
  return (
    <RequireAuth>
      <ChangePasswordForm />
    </RequireAuth>
  );
}
