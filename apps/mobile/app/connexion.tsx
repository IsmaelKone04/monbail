import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { loginSchema } from '@monbail/domain';
import { Button, ErrorNote, Field, Input, PageHeader, Screen } from '@/components/ui';
import { ApiError, useSession } from '@/lib/session';

export default function ConnexionScreen() {
  const { login } = useSession();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [champErreurs, setChampErreurs] = useState<Record<string, string>>({});

  async function soumettre() {
    setErreur(null);
    setChampErreurs({});
    const parsed = loginSchema.safeParse({ phone: phone.trim(), password });
    if (!parsed.success) {
      const map: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? '');
        if (key && !map[key]) map[key] = issue.message;
      }
      setChampErreurs(map);
      return;
    }
    setBusy(true);
    try {
      await login(parsed.data);
      if (router.canGoBack()) router.back();
      else router.replace('/(tabs)');
    } catch (e) {
      if (e instanceof ApiError) setErreur(e.message);
      else setErreur('Connexion impossible. Vérifiez votre réseau.');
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
        <PageHeader
          eyebrow="Connexion"
          title="Se connecter"
          description="Numéro de téléphone et mot de passe de votre compte monbail."
        />

        <Field label="Téléphone" error={champErreurs.phone} hint="Format : +225 07 00 00 00 00">
          <Input
            placeholder="+2250700000000"
            keyboardType="phone-pad"
            autoCapitalize="none"
            autoComplete="tel"
            value={phone}
            onChangeText={setPhone}
          />
        </Field>

        <Field label="Mot de passe" error={champErreurs.password}>
          <Input
            placeholder="Votre mot de passe"
            secureTextEntry
            autoCapitalize="none"
            value={password}
            onChangeText={setPassword}
          />
        </Field>

        {erreur ? <ErrorNote message={erreur} /> : null}

        <Button title="Se connecter" onPress={soumettre} loading={busy} />
        <Button
          title="Mot de passe oublié ?"
          variant="ghost"
          onPress={() => router.push('/mot-de-passe-oublie')}
        />
        <Button
          title="Créer un compte"
          variant="ghost"
          onPress={() => router.replace('/inscription')}
        />
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
