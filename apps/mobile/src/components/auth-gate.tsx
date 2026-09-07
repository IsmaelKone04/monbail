import { type ReactNode } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useSession } from '@/lib/session';
import { Body, Button, Loader, Screen, Title } from './ui';

/**
 * Enveloppe les onglets qui exigent une session. Anonyme → invite à se
 * connecter ; en cours de chargement → indicateur ; connecté → contenu.
 */
export function AuthGate({ children, message }: { children: ReactNode; message?: string }) {
  const { status } = useSession();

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
        <View style={{ gap: 16, paddingTop: 24 }}>
          <Title>Connexion requise</Title>
          <Body muted>
            {message ?? 'Connectez-vous pour accéder à cette partie de monbail.'}
          </Body>
          <Button title="Se connecter" onPress={() => router.push('/connexion')} />
          <Button
            title="Créer un compte"
            variant="secondary"
            onPress={() => router.push('/inscription')}
          />
        </View>
      </Screen>
    );
  }

  return <>{children}</>;
}
