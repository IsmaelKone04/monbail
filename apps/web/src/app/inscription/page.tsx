'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { registerSchema } from '@monbail/domain';
import { Alert, Button, Card, Field, Input } from '@/components/ui';
import { cn } from '@/lib/cn';
import { ApiError, useSession } from '@/lib/session';

type Role = 'LOCATAIRE' | 'PROPRIETAIRE';

export default function InscriptionPage() {
  const { register } = useSession();
  const router = useRouter();

  const [role, setRole] = useState<Role>('LOCATAIRE');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [acceptCGU, setAcceptCGU] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    const parsed = registerSchema.safeParse({
      role,
      fullName,
      phone,
      email: email.trim() === '' ? undefined : email,
      password,
      acceptCGU,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Formulaire invalide');
      return;
    }
    setLoading(true);
    try {
      await register(parsed.data);
      router.push('/compte');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Inscription impossible');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-md px-5 py-16 sm:py-20">
      <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-faint">Rejoindre monbail</p>
      <h1 className="mt-1.5 text-2xl font-medium tracking-tight text-ink">Créer un compte</h1>
      <p className="mt-2 text-sm text-muted">
        Déjà inscrit ?{' '}
        <Link href="/connexion" className="font-medium text-brand hover:underline">
          Se connecter
        </Link>
      </p>

      <Card className="mt-8">
        <form onSubmit={onSubmit} className="space-y-4">
          {error && <Alert tone="error">{error}</Alert>}

          <div className="grid grid-cols-2 gap-2">
            {(['LOCATAIRE', 'PROPRIETAIRE'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRole(r)}
                className={cn(
                  'rounded-sm px-3 py-2.5 text-sm font-medium ring-1 ring-inset transition-[background-color,box-shadow,color] duration-fast ease-out',
                  role === r
                    ? 'bg-brand-light text-brand-dark ring-brand/25'
                    : 'bg-surface text-muted ring-ink/[0.09] hover:text-ink hover:ring-ink/[0.16]',
                )}
              >
                {r === 'LOCATAIRE' ? 'Je cherche à louer' : 'Je mets en location'}
              </button>
            ))}
          </div>

          <Field label="Nom complet">
            <Input
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </Field>
          <Field label="Numéro de téléphone" hint="Il restera masqué dans les annonces et le chat.">
            <Input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="07 01 02 03 04"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </Field>
          <Field label="E-mail (facultatif)">
            <Input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field label="Mot de passe" hint="8 caractères minimum, au moins une lettre et un chiffre.">
            <Input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>

          <label className="flex items-start gap-2.5 text-sm text-muted">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 rounded-[5px] border-ink/20 text-brand focus:ring-brand/30"
              checked={acceptCGU}
              onChange={(e) => setAcceptCGU(e.target.checked)}
            />
            <span>
              J’accepte les conditions générales d’utilisation et la politique de protection des
              données de monbail.
            </span>
          </label>

          <Button type="submit" variant="brand" loading={loading} className="w-full">
            Créer mon compte
          </Button>
        </form>
      </Card>
    </main>
  );
}
