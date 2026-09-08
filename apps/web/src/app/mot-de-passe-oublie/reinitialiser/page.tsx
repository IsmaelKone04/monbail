'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { resetPasswordSchema } from '@monbail/domain';
import { Alert, Button, Card, Field, Input } from '@/components/ui';
import { API_URL, ApiError, readApiError } from '@/lib/api';

function Formulaire() {
  const params = useSearchParams();
  const resetToken = params.get('token') ?? '';

  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [fait, setFait] = useState(false);

  async function onSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setErreur(null);
    if (!resetToken) {
      setErreur('Lien incomplet. Relancez la procédure « mot de passe oublié ».');
      return;
    }
    if (password !== confirmation) {
      setErreur('Les deux mots de passe ne correspondent pas.');
      return;
    }
    const parsed = resetPasswordSchema.safeParse({ resetToken, password });
    if (!parsed.success) {
      setErreur(parsed.error.issues[0]?.message ?? 'Mot de passe invalide');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/auth/mot-de-passe/reinitialiser`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });
      if (!res.ok) throw await readApiError(res);
      setFait(true);
    } catch (err) {
      setErreur(err instanceof ApiError ? err.message : 'Réinitialisation impossible.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-md px-5 py-12">
      <h1 className="text-2xl font-bold">Nouveau mot de passe</h1>
      <Card className="mt-6">
        {fait ? (
          <div className="space-y-4">
            <Alert tone="success">
              Votre mot de passe a été réinitialisé et toutes vos sessions ont été déconnectées.
            </Alert>
            <Link href="/connexion">
              <Button className="w-full">Se connecter</Button>
            </Link>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            {erreur && <Alert tone="error">{erreur}</Alert>}
            {!resetToken && (
              <Alert tone="warning">
                Ce lien est incomplet ou a expiré.{' '}
                <Link href="/mot-de-passe-oublie" className="font-medium underline">
                  Recommencer
                </Link>
              </Alert>
            )}
            <Field
              label="Nouveau mot de passe"
              hint="8 caractères minimum, avec une lettre et un chiffre"
            >
              <Input
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(ev) => setPassword(ev.target.value)}
              />
            </Field>
            <Field label="Confirmer le mot de passe">
              <Input
                type="password"
                autoComplete="new-password"
                value={confirmation}
                onChange={(ev) => setConfirmation(ev.target.value)}
              />
            </Field>
            <Button type="submit" loading={loading} className="w-full" disabled={!resetToken}>
              Réinitialiser mon mot de passe
            </Button>
          </form>
        )}
      </Card>
    </main>
  );
}

export default function ReinitialiserMotDePassePage() {
  return (
    <Suspense fallback={<div className="px-5 py-12 text-sm text-slate-500">Chargement…</div>}>
      <Formulaire />
    </Suspense>
  );
}
