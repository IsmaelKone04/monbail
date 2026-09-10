import { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useSession } from '@/lib/session';
import { useTabBarInset } from '@/lib/tab-bar';
import { spacing } from '@/theme';
import { Button, Loader, PageHeader, Screen } from './ui';

/**
 * Enveloppe les onglets qui exigent une session. Anonyme → invite à se
 * connecter ; en cours de chargement → indicateur ; connecté → contenu.
 */
export function AuthGate({ children, message }: { children: ReactNode; message?: string }) {
  const { status } = useSession();
  const bottomInset = useTabBarInset();

  if (status === 'loading') {
    return (
      <Screen scroll={false}>
        <Loader label="Chargement…" />
      </Screen>
    );
  }

  if (status === 'anonymous') {
    return (
      <Screen>
        <View style={[styles.wrap, { paddingBottom: bottomInset }]}>
          <PageHeader
            eyebrow="Connexion requise"
            title="Se connecter à monbail"
            description={
              message ?? 'Connectez-vous pour accéder à cette partie de monbail.'
            }
          />
          <View style={styles.actions}>
            <Button title="Se connecter" onPress={() => router.push('/connexion')} />
            <Button
              title="Créer un compte"
              variant="secondary"
              onPress={() => router.push('/inscription')}
            />
          </View>
        </View>
      </Screen>
    );
  }

  return <>{children}</>;
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xl, paddingTop: spacing.sm },
  actions: { gap: spacing.sm },
});
