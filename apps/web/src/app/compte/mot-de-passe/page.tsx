'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { changePasswordSchema } from '@monbail/domain';
import { RequireAuth } from '@/components/require-auth';
import { Alert, Button, Card, Field, Input, PageHeader } from '@/components/ui';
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
    <div className="max-w-md space-y-6">
      <PageHeader
        eyebrow="Sécurité"
        title="Changer mon mot de passe"
        description="Par sécurité, toutes vos sessions seront fermées après le changement."
      />
      <Card>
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
          <Button type="submit" variant="brand" loading={loading}>
            Mettre à jour
          </Button>
        </form>
      </Card>
    </div>
  );
}

export default function MotDePassePage() {
  return (
    <RequireAuth>
      <ChangePasswordForm />
    </RequireAuth>
  );
}
