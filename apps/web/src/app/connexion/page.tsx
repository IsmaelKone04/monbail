'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { loginSchema } from '@monbail/domain';
import { Alert, Button, Card, Field, Input, Spinner } from '@/components/ui';
import { ApiError, useSession } from '@/lib/session';

function LoginForm() {
  const { login } = useSession();
  const router = useRouter();
  const params = useSearchParams();
  const suite = params.get('suite') || '/compte';

  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    const parsed = loginSchema.safeParse({ phone, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Formulaire invalide');
      return;
    }
    setLoading(true);
    try {
      await login(parsed.data);
      router.push(suite);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Connexion impossible');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-md px-5 py-16 sm:py-24">
      <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-faint">Votre compte</p>
      <h1 className="mt-1.5 text-2xl font-medium tracking-tight text-ink">Se connecter</h1>
      <p className="mt-2 text-sm text-muted">
        Pas encore de compte ?{' '}
        <Link href="/inscription" className="font-medium text-brand hover:underline">
          Créer un compte
        </Link>
      </p>

      <Card className="mt-8">
        <form onSubmit={onSubmit} className="space-y-4">
          {error && <Alert tone="error">{error}</Alert>}
          <Field label="Numéro de téléphone">
            <Input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="07 01 02 03 04"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </Field>
          <Field label="Mot de passe">
            <Input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <div className="text-right">
            <Link
              href="/mot-de-passe-oublie"
              className="text-xs font-medium text-muted hover:text-ink hover:underline"
            >
              Mot de passe oublié ?
            </Link>
          </div>
          <Button type="submit" variant="brand" loading={loading} className="w-full">
            Se connecter
          </Button>
        </form>
      </Card>
    </main>
  );
}

export default function ConnexionPage() {
  return (
    <Suspense
      fallback={
        <div className="grid place-items-center py-32">
          <Spinner />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
