'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyResetOtpSchema,
  type PasswordResetChannel,
} from '@monbail/domain';
import { Alert, Button, Card, Field, Input } from '@/components/ui';
import { cn } from '@/lib/cn';
import { API_URL, ApiError, readApiError } from '@/lib/api';

type Etape = 'demande' | 'otp' | 'email' | 'motDePasse' | 'termine';

async function post(path: string, body: unknown): Promise<Response> {
  return fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export default function MotDePasseOubliePage() {
  const [etape, setEtape] = useState<Etape>('demande');
  const [canal, setCanal] = useState<PasswordResetChannel>('SMS');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function demander(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setErreur(null);
    const parsed = forgotPasswordSchema.safeParse({ identifiant: phone, canal });
    if (!parsed.success) {
      setErreur(parsed.error.issues[0]?.message ?? 'Numéro invalide');
      return;
    }
    setLoading(true);
    try {
      const res = await post('/auth/mot-de-passe/oublie', parsed.data);
      if (!res.ok) throw await readApiError(res);
      setEtape(canal === 'SMS' ? 'otp' : 'email');
    } catch (err) {
      setErreur(err instanceof ApiError ? err.message : 'Envoi impossible, réessayez.');
    } finally {
      setLoading(false);
    }
  }

  async function verifierCode(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setErreur(null);
    const parsed = verifyResetOtpSchema.safeParse({ identifiant: phone, code });
    if (!parsed.success) {
      setErreur(parsed.error.issues[0]?.message ?? 'Code invalide');
      return;
    }
    setLoading(true);
    try {
      const res = await post('/auth/mot-de-passe/otp', parsed.data);
      if (!res.ok) throw await readApiError(res);
      const { resetToken: token } = (await res.json()) as { resetToken: string };
      setResetToken(token);
      setEtape('motDePasse');
    } catch (err) {
      setErreur(err instanceof ApiError ? err.message : 'Vérification impossible.');
    } finally {
      setLoading(false);
    }
  }

  async function definirMotDePasse(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setErreur(null);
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
      const res = await post('/auth/mot-de-passe/reinitialiser', parsed.data);
      if (!res.ok) throw await readApiError(res);
      setEtape('termine');
    } catch (err) {
      setErreur(err instanceof ApiError ? err.message : 'Réinitialisation impossible.');
    } finally {
      setLoading(false);
    }
  }

  const canaux: Array<{ value: PasswordResetChannel; titre: string; detail: string }> = [
    { value: 'SMS', titre: 'Par SMS', detail: 'Code à 6 chiffres' },
    { value: 'EMAIL', titre: 'Par e-mail', detail: 'Lien de réinitialisation' },
  ];

  return (
    <main className="mx-auto w-full max-w-md px-5 py-16 sm:py-24">
      <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-faint">Récupération</p>
      <h1 className="mt-1.5 text-2xl font-medium tracking-tight text-ink">Mot de passe oublié</h1>
      <p className="mt-2 text-sm text-muted">
        Retour à la{' '}
        <Link href="/connexion" className="font-medium text-brand hover:underline">
          connexion
        </Link>
      </p>

      <Card className="mt-8">
        {etape === 'demande' && (
          <form onSubmit={demander} className="space-y-4">
            {erreur && <Alert tone="error">{erreur}</Alert>}
            <Field label="Numéro de téléphone du compte" hint="Format : +225 07 00 00 00 00">
              <Input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="07 01 02 03 04"
                value={phone}
                onChange={(ev) => setPhone(ev.target.value)}
              />
            </Field>
            <fieldset className="space-y-2">
              <legend className="mb-1 text-[13px] font-medium text-ink">
                Comment recevoir les instructions ?
              </legend>
              <div className="grid grid-cols-2 gap-2">
                {canaux.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => setCanal(c.value)}
                    className={cn(
                      'rounded-sm px-3 py-2.5 text-left ring-1 ring-inset transition-[background-color,box-shadow] duration-fast ease-out',
                      canal === c.value
                        ? 'bg-brand-light ring-brand/25'
                        : 'bg-surface ring-ink/[0.09] hover:ring-ink/[0.16]',
                    )}
                  >
                    <span
                      className={cn(
                        'block text-sm font-medium',
                        canal === c.value ? 'text-brand-dark' : 'text-ink',
                      )}
                    >
                      {c.titre}
                    </span>
                    <span className="block text-xs text-muted">{c.detail}</span>
                  </button>
                ))}
              </div>
            </fieldset>
            <Button type="submit" variant="brand" loading={loading} className="w-full">
              Envoyer les instructions
            </Button>
          </form>
        )}

        {etape === 'otp' && (
          <form onSubmit={verifierCode} className="space-y-4">
            {erreur && <Alert tone="error">{erreur}</Alert>}
            <Alert tone="info">
              Si un compte correspond à ce numéro, un code à 6 chiffres vient d’être envoyé par SMS.
            </Alert>
            <Field label="Code reçu par SMS">
              <Input
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="123456"
                className="tabular tracking-[0.3em]"
                value={code}
                onChange={(ev) => setCode(ev.target.value)}
              />
            </Field>
            <Button type="submit" variant="brand" loading={loading} className="w-full">
              Valider le code
            </Button>
            <button
              type="button"
              className="w-full text-xs text-muted hover:text-ink hover:underline"
              onClick={() => {
                setCode('');
                setErreur(null);
                setEtape('demande');
              }}
            >
              Je n’ai rien reçu — recommencer
            </button>
          </form>
        )}

        {etape === 'email' && (
          <Alert tone="success">
            Si un compte est associé à ce numéro et qu’une adresse e-mail y est renseignée, un lien
            de réinitialisation vient d’être envoyé. Il est valable 30 minutes.
          </Alert>
        )}

        {etape === 'motDePasse' && (
          <form onSubmit={definirMotDePasse} className="space-y-4">
            {erreur && <Alert tone="error">{erreur}</Alert>}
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
            <Button type="submit" variant="brand" loading={loading} className="w-full">
              Réinitialiser mon mot de passe
            </Button>
          </form>
        )}

        {etape === 'termine' && (
          <div className="space-y-4">
            <Alert tone="success">
              Votre mot de passe a été réinitialisé et toutes vos sessions ont été déconnectées.
            </Alert>
            <Button asChild variant="brand" className="w-full">
              <Link href="/connexion">Se connecter</Link>
            </Button>
          </div>
        )}
      </Card>
    </main>
  );
}
