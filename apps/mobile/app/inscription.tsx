import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { registerSchema } from '@monbail/domain';
import { Body, Button, ErrorNote, Field, Input, Screen, Title } from '@/components/ui';
import { ApiError, useSession } from '@/lib/session';
import { colors, font, radius, spacing } from '@/theme';

const ROLES = [
  { value: 'LOCATAIRE', label: 'Je cherche à louer / acheter' },
  { value: 'PROPRIETAIRE', label: 'J’ai un bien à proposer' },
] as const;

export default function InscriptionScreen() {
  const { register } = useSession();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'LOCATAIRE' | 'PROPRIETAIRE'>('LOCATAIRE');
  const [cgu, setCgu] = useState(false);
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [champErreurs, setChampErreurs] = useState<Record<string, string>>({});

  async function soumettre() {
    setErreur(null);
    setChampErreurs({});
    const parsed = registerSchema.safeParse({
      fullName: fullName.trim(),
      phone: phone.trim(),
      email: email.trim() ? email.trim() : undefined,
      password,
      role,
      acceptCGU: cgu,
    });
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
      await register(parsed.data);
      router.replace('/(tabs)');
    } catch (e) {
      if (e instanceof ApiError) setErreur(e.message);
      else setErreur('Inscription impossible. Vérifiez votre réseau.');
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
        <Title>Créer un compte</Title>
        <Body muted>
          Le dépôt des pièces d’identité (KYC) et la publication d’annonces se poursuivent ensuite
          sur le site.
        </Body>

        <Field label="Nom complet" error={champErreurs.fullName}>
          <Input placeholder="Prénom Nom" value={fullName} onChangeText={setFullName} />
        </Field>

        <Field label="Téléphone" error={champErreurs.phone} hint="Format : +225 07 00 00 00 00">
          <Input
            placeholder="+2250700000000"
            keyboardType="phone-pad"
            autoCapitalize="none"
            value={phone}
            onChangeText={setPhone}
          />
        </Field>

        <Field label="E-mail (facultatif)" error={champErreurs.email}>
          <Input
            placeholder="vous@exemple.ci"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            value={email}
            onChangeText={setEmail}
          />
        </Field>

        <Field
          label="Mot de passe"
          error={champErreurs.password}
          hint="12 caractères minimum, avec majuscule, minuscule et chiffre."
        >
          <Input
            placeholder="Mot de passe"
            secureTextEntry
            autoCapitalize="none"
            value={password}
            onChangeText={setPassword}
          />
        </Field>

        <Field label="Vous êtes" error={champErreurs.role}>
          <View style={styles.roles}>
            {ROLES.map((r) => (
              <Pressable
                key={r.value}
                onPress={() => setRole(r.value)}
                style={[styles.role, role === r.value && styles.roleActive]}
              >
                <Text style={[styles.roleText, role === r.value && styles.roleTextActive]}>
                  {r.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </Field>

        <Pressable style={styles.cgu} onPress={() => setCgu((v) => !v)}>
          <View style={[styles.checkbox, cgu && styles.checkboxOn]}>
            {cgu ? <Text style={styles.checkboxMark}>✓</Text> : null}
          </View>
          <Text style={styles.cguText}>J’accepte les conditions générales d’utilisation.</Text>
        </Pressable>
        {champErreurs.acceptCGU ? <ErrorNote message={champErreurs.acceptCGU} /> : null}

        {erreur ? <ErrorNote message={erreur} /> : null}

        <Button title="Créer mon compte" onPress={soumettre} loading={busy} />
        <Button title="J’ai déjà un compte" variant="ghost" onPress={() => router.replace('/connexion')} />
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  roles: { gap: spacing.sm },
  role: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: radius.sm,
    padding: spacing.md,
    backgroundColor: colors.surface,
  },
  roleActive: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  roleText: { fontSize: font.body, color: colors.textSoft },
  roleTextActive: { color: colors.brand, fontWeight: '600' },
  cgu: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  checkboxOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  checkboxMark: { color: '#fff', fontSize: font.small, fontWeight: '700' },
  cguText: { flexShrink: 1, fontSize: font.small, color: colors.textSoft },
});
