import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import {
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyResetOtpSchema,
} from '@monbail/domain';
import { Alert, Body, Button, ErrorNote, Field, Input, PageHeader, Screen } from '@/components/ui';
import { API_URL, ApiError, readApiError } from '@/lib/api';

type Etape = 'demande' | 'otp' | 'motDePasse' | 'termine';

async function post(path: string, body: unknown): Promise<Response> {
  return fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(body),
  });
}

const TITRES: Record<Etape, string> = {
  demande: 'Mot de passe oublié',
  otp: 'Vérifier le code',
  motDePasse: 'Nouveau mot de passe',
  termine: 'Mot de passe réinitialisé',
};

export default function MotDePasseOublieScreen() {
  const [etape, setEtape] = useState<Etape>('demande');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function demander() {
    setErreur(null);
    const parsed = forgotPasswordSchema.safeParse({ identifiant: phone.trim(), canal: 'SMS' });
    if (!parsed.success) {
      setErreur(parsed.error.issues[0]?.message ?? 'Numéro invalide');
      return;
    }
    setBusy(true);
    try {
      const res = await post('/auth/mot-de-passe/oublie', parsed.data);
      if (!res.ok) throw await readApiError(res);
      setEtape('otp');
    } catch (e) {
      setErreur(e instanceof ApiError ? e.message : 'Envoi impossible. Vérifiez votre réseau.');
    } finally {
      setBusy(false);
    }
  }

  async function verifierCode() {
    setErreur(null);
    const parsed = verifyResetOtpSchema.safeParse({ identifiant: phone.trim(), code: code.trim() });
    if (!parsed.success) {
      setErreur(parsed.error.issues[0]?.message ?? 'Code invalide');
      return;
    }
    setBusy(true);
    try {
      const res = await post('/auth/mot-de-passe/otp', parsed.data);
      if (!res.ok) throw await readApiError(res);
      const { resetToken: token } = (await res.json()) as { resetToken: string };
      setResetToken(token);
      setEtape('motDePasse');
    } catch (e) {
      setErreur(e instanceof ApiError ? e.message : 'Vérification impossible.');
    } finally {
      setBusy(false);
    }
  }

  async function definirMotDePasse() {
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
    setBusy(true);
    try {
      const res = await post('/auth/mot-de-passe/reinitialiser', parsed.data);
      if (!res.ok) throw await readApiError(res);
      setEtape('termine');
    } catch (e) {
      setErreur(e instanceof ApiError ? e.message : 'Réinitialisation impossible.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Screen>
        <PageHeader eyebrow="Sécurité" title={TITRES[etape]} />

        {etape === 'demande' && (
          <>
            <Body muted>
              Saisissez le numéro de votre compte : vous recevrez un code à 6 chiffres par SMS.
            </Body>
            <Field label="Téléphone" hint="Format : +225 07 00 00 00 00">
              <Input
                placeholder="+2250700000000"
                keyboardType="phone-pad"
                autoCapitalize="none"
                autoComplete="tel"
                value={phone}
                onChangeText={setPhone}
              />
            </Field>
            {erreur ? <ErrorNote message={erreur} /> : null}
            <Button title="Recevoir un code" onPress={demander} loading={busy} />
          </>
        )}

        {etape === 'otp' && (
          <>
            <Alert tone="brand">
              Si un compte correspond à ce numéro, un code à 6 chiffres vient d’être envoyé par SMS.
            </Alert>
            <Field label="Code reçu par SMS">
              <Input
                placeholder="123456"
                keyboardType="number-pad"
                maxLength={6}
                autoComplete="one-time-code"
                value={code}
                onChangeText={setCode}
              />
            </Field>
            {erreur ? <ErrorNote message={erreur} /> : null}
            <Button title="Valider le code" onPress={verifierCode} loading={busy} />
            <Button
              title="Je n’ai rien reçu — recommencer"
              variant="ghost"
              onPress={() => {
                setCode('');
                setErreur(null);
                setEtape('demande');
              }}
            />
          </>
        )}

        {etape === 'motDePasse' && (
          <>
            <Field
              label="Nouveau mot de passe"
              hint="8 caractères minimum, avec une lettre et un chiffre"
            >
              <Input
                placeholder="Nouveau mot de passe"
                secureTextEntry
                autoCapitalize="none"
                value={password}
                onChangeText={setPassword}
              />
            </Field>
            <Field label="Confirmer le mot de passe">
              <Input
                placeholder="Confirmer"
                secureTextEntry
                autoCapitalize="none"
                value={confirmation}
                onChangeText={setConfirmation}
              />
            </Field>
            {erreur ? <ErrorNote message={erreur} /> : null}
            <Button title="Réinitialiser mon mot de passe" onPress={definirMotDePasse} loading={busy} />
          </>
        )}

        {etape === 'termine' && (
          <>
            <Alert tone="success" title="Mot de passe réinitialisé">
              Toutes vos sessions ont été déconnectées. Connectez-vous avec votre nouveau mot de
              passe.
            </Alert>
            <Button title="Se connecter" onPress={() => router.replace('/connexion')} />
          </>
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
